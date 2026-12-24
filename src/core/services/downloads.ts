import { Service, type Context } from "@cordisjs/core";
import type { DownloadStats } from "../../lib/backend.ts";
import type { BackgroundDownloadTask, ContentDownloadProgress, MultiplayerInstallState } from "../../lib/types.ts";
import { getCategoryLabelForWireValue } from "../../lib/resource-catalog.ts";
import { Snapshot } from "./snapshot.ts";
import "../types.ts";

type TransferStats = DownloadStats & {
  speed?: number;
  peak: number;
  rates: Map<number, number>;
};

/** EasyTier 安装任务转换成下载管理器里的一条后台任务。 */
function toBackgroundDownloadTask(
  state: MultiplayerInstallState,
): BackgroundDownloadTask | null {
  if (!state.stage) return null;
  const finished = state.stage === "done" || state.stage === "error" || state.stage === "paused";
  if (!state.active && !finished) return null;
  const status: BackgroundDownloadTask["status"] = state.active
    ? "running"
    : state.stage === "error"
      ? "error"
      : state.stage === "paused"
        ? "paused"
        : "done";
  return {
    ...state,
    id: "easytier",
    title: "EasyTier 内核",
    status,
  };
}

function contentTask(payload: ContentDownloadProgress): BackgroundDownloadTask {
  const isDone = payload.stage === "done";
  const isError = payload.stage === "error";
  const status: BackgroundDownloadTask["status"] = isDone
    ? "done"
    : isError
      ? "error"
      : "running";

  const categoryLabel = getCategoryLabelForWireValue(payload.projectType);

  const task: BackgroundDownloadTask = {
    id: payload.id,
    title: payload.title || payload.filename,
    status,
    active: !isDone && !isError,
    stage: payload.stage,
    detail: payload.detail,
    doneBytes: payload.doneBytes,
    totalBytes: payload.totalBytes,
    speedBps: payload.speedBps,
    threads: payload.threads,
    version: categoryLabel,
    error: payload.error ?? null,
    startedAt: Date.now(),
    finishedAt: isDone || isError ? Date.now() : null,
    resumable: false,
    partialBytes: payload.doneBytes,
  };

  return task;
}

export class DownloadService extends Service {
  static inject = ["settings", "backend"];
  readonly background = new Snapshot<BackgroundDownloadTask[]>([]);
  readonly multiplayerInstall = new Snapshot<MultiplayerInstallState | null>(null);
  readonly stats = new Snapshot<TransferStats | null>(null);
  private readers = 0;
  private stopPolling?: () => void;
  private generation = 0;

  constructor(ctx: Context) { super(ctx, "downloads", true); }

  installVersion = (...args: Parameters<typeof this.ctx.backend.api.installVersion>) =>
    this.ctx.backend.api.installVersion(...args);

  installBedrockVersion = (...args: Parameters<typeof this.ctx.backend.api.installBedrockVersion>) =>
    this.ctx.backend.api.installBedrockVersion(...args);

  cancelInstall = (cleanup = false) => this.ctx.backend.api.cancelInstall(cleanup);

  clearFinished() {
    this.background.publish(this.background.read().filter(t => t.status === "running" || t.status === "paused"));
  }

  private upsert(task: BackgroundDownloadTask | null) {
    if (!task) return;
    const current = this.background.read();
    const previous = current.find(t => t.id === task.id);
    if (previous?.active && task.id !== "easytier") task.startedAt = previous.startedAt;
    this.background.publish([...current.filter(t => t.id !== task.id), task]
      .sort((a, b) => a.startedAt - b.startedAt));
  }

  private restore(root: string) {
    this.multiplayerInstall.publish(null);
    const token = ++this.generation;
    void this.ctx.backend.api.getMultiplayerInstallState(root).then(state => {
      if (this.generation !== token) return;
      this.multiplayerInstall.publish(state);
      this.upsert(toBackgroundDownloadTask(state));
    }).catch(error => console.warn("无法读取 EasyTier 安装状态", error));
  }

  protected override start() {
    const api = this.ctx.backend.api;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      const current = this.ctx.settings.current;
      void api.setDownloadPreference(current.downloadSource, current.customSourceUrl || "", current.downloadThreads)
        .catch(error => console.warn("无法同步下载设置", error));
      void api.setDownloadSpeedLimit(current.downloadSpeedLimit)
        .catch(error => console.warn("无法同步下载限速", error));
    };
    sync();
    this.restore(this.ctx.settings.current.gameRoot);
    this.ctx.on("settings/change", (next, prev) => {
      if (next.gameRoot !== prev.gameRoot) this.restore(next.gameRoot);
      if (next.downloadSource === prev.downloadSource && next.customSourceUrl === prev.customSourceUrl &&
          next.downloadThreads === prev.downloadThreads && next.downloadSpeedLimit === prev.downloadSpeedLimit) return;
      clearTimeout(timer);
      timer = setTimeout(sync, 80);
    });
    this.ctx.on("backend/content-progress", payload => this.upsert(contentTask(payload)));
    this.ctx.on("backend/multiplayer-install", state => {
      this.generation++;
      this.multiplayerInstall.publish(state);
      this.upsert(toBackgroundDownloadTask(state));
    });
    this.ctx.effect(() => () => {
      this.generation++;
      clearTimeout(timer);
      this.stopPolling?.();
      this.stopPolling = undefined;
    });
  }

  // One sampler shared by the download page and any interested plugin.
  subscribeStats = (listener: () => void) => {
    const off = this.stats.subscribe(listener);
    if (++this.readers === 1) this.stopPolling = this.poll();
    return () => {
      off();
      if (--this.readers === 0) {
        this.stopPolling?.();
        this.stopPolling = undefined;
        this.stats.publish(null);
      }
    };
  };

  private poll() {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let previous: DownloadStats | undefined;
    let previousAt = 0;
    let peak = 0;
    const sample = async () => {
      let delay = 850;
      try {
        const next = await this.ctx.backend.api.getDownloadStats();
        if (disposed) return;
        const now = performance.now();
        const seconds = Math.max(0.001, (now - previousAt) / 1000);
        const speed = previous ? Math.max(0, next.transferredBytes - previous.transferredBytes) / seconds : undefined;
        const before = new Map(previous?.activeTasks.map(t => [t.id, t.doneBytes]));
        const rates = new Map<number, number>();
        for (const task of next.activeTasks) {
          const old = before.get(task.id);
          if (old !== undefined) rates.set(task.id, Math.max(0, task.doneBytes - old) / seconds);
        }
        peak = Math.max(peak, speed ?? 0);
        if (next.activeTasks.length || speed) delay = 300;
        if (next.activeTasks.length || next.recentTasks.length || speed) {
          this.stats.publish({ ...next, speed, peak, rates });
        } else {
          this.stats.publish(null);
        }
        previous = next;
        previousAt = now;
      } catch {
        if (!disposed) this.stats.publish(null);
      } finally {
        if (!disposed) timer = setTimeout(sample, delay);
      }
    };
    void sample();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }
}
