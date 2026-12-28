import { Service, type Context } from "@cordisjs/core";
import type { DownloadHistoryRecord, InstallProgress } from "../../lib/types.ts";
import { timeNow } from "../../lib/format.ts";
import { installLabel, type InstallTask } from "./installQueue.ts";
import { Snapshot } from "./snapshot.ts";
import "../types.ts";

interface Session {
  task: InstallTask;
  stopping?: Promise<void>;
  completed?: boolean;
  threads: number;
  started: number;
  peak: number;
  progress: InstallProgress;
  interruption?: "paused" | "cancelled";
}

export class InstallerService extends Service {
  static inject = ["settings", "installQueue", "downloads", "downloadHistory", "library", "notify"];
  readonly progress = new Snapshot<InstallProgress | null>(null);
  private current?: Session;
  private disposed = false;

  constructor(ctx: Context) { super(ctx, "installer", true); }

  protected override start() {
    let detach: (() => void) | undefined;
    const attach = () => {
      detach?.();
      detach = this.ctx.settings.current.gameRoot
        ? this.ctx.installQueue.attach(task => this.execute(task)) : undefined;
    };
    this.ctx.on("backend/install-progress", progress => {
      const session = this.current;
      if (!session || session.interruption) return;
      session.progress = progress;
      session.peak = Math.max(session.peak, progress.speedBps || 0);
      this.progress.publish(progress);
    });
    this.ctx.on("settings/change", (next, prev) => {
      if (next.gameRoot !== prev.gameRoot) attach();
    });
    const shutdown = () => { void this.interrupt(false, "软件关闭自动暂停"); };
    if (typeof window !== "undefined") window.addEventListener("beforeunload", shutdown);
    this.ctx.effect(() => () => {
      detach?.();
      this.disposed = true;
      if (typeof window !== "undefined") window.removeEventListener("beforeunload", shutdown);
      shutdown();
    });
    attach();
  }

  private record(session: Session, status: DownloadHistoryRecord["status"], extra: Partial<DownloadHistoryRecord>) {
    const { task, progress, threads, started, peak } = session;
    this.ctx.downloadHistory.add({
      ...task, id: status + "-" + installLabel(task) + "-" + started,
      versionId: installLabel(task), baseVersionId: task.versionId,
      status, threads, totalFiles: progress.total || 1,
      totalBytes: progress.totalBytes || progress.downloadedBytes || task.bedrockVersionItem?.size || 0,
      downloadedBytes: progress.downloadedBytes, peakSpeedBps: peak,
      durationMs: Date.now() - started, finishedAt: timeNow(), ...extra,
    });
  }

  async interrupt(cleanup = false, reason = "用户手动暂停") {
    const session = this.current;
    if (!session || session.completed || session.interruption) return;
    session.interruption = cleanup ? "cancelled" : "paused";
    if (!cleanup) this.record(session, "paused", { pausedReason: reason });
    session.stopping = this.cancel(session, cleanup);
    await session.stopping;
  }

  private async cancel(session: Session, cleanup: boolean) {
    try {
      const stopped = await this.ctx.downloads.cancelInstall(cleanup);
      if (!stopped) {
        // Completion can win the race with a pause click. Let execute() report its result.
        if (this.current === session) {
          session.interruption = undefined;
          if (!cleanup) this.ctx.downloadHistory.remove("paused-" + installLabel(session.task) + "-" + session.started);
        }
        return;
      }
      if (!this.disposed) this.ctx.notify.send("info", cleanup ? "下载已取消" : "下载已暂停", installLabel(session.task));
    } catch (error) {
      if (this.disposed) return;
      if (this.current === session) {
        session.interruption = undefined;
        if (!cleanup) this.ctx.downloadHistory.remove("paused-" + installLabel(session.task) + "-" + session.started);
      }
      this.ctx.notify.send("error", "无法中断下载", String(error));
    }
  }

  private async execute(task: InstallTask) {
    const { gameRoot: root, downloadThreads: threads } = this.ctx.settings.current;
    const bedrock = task.bedrockVersionItem;
    const label = installLabel(task);
    const token = bedrock ? "bedrock:" + bedrock.id : "version:" + label;
    const progress: InstallProgress = {
      versionId: bedrock ? token : label, stage: "prepare", done: 0, total: 100,
      detail: "准备下载", downloadedBytes: 0, totalBytes: 0, speedBps: 0, threads, activeThreads: 1,
    };
    const session: Session = { task, threads, progress, peak: 0, started: Date.now() };
    this.current = session;
    this.progress.publish(progress);
    this.ctx.emit("installer/start", token, progress);
    let selected: string | undefined;
    try {
      if (task.edition === "bedrock" && !bedrock) throw new Error("缺少基岩版安装信息");
      if (bedrock) {
        const message = await this.ctx.downloads.installBedrockVersion(bedrock.id, bedrock.downloadUrl, root, task.apiSource, threads);
        if (session.stopping) await session.stopping;
        if (session.interruption || this.disposed) return;
        session.completed = true;
        selected = token;
        this.record(session, "completed", { totalFiles: 1 });
        this.ctx.notify.send("success", label + " 安装完成", message);
      } else {
        const result = await this.ctx.downloads.installVersion(root, task.versionId, threads,
          task.selection && { versionIsolation: this.ctx.settings.current.versionIsolation, ...task.selection });
        if (session.stopping) await session.stopping;
        if (session.interruption || this.disposed) return;
        session.completed = true;
        selected = result.versionId;
        this.record(session, "completed", { versionId: selected, totalFiles: 1 + result.libraries + result.assets });
        this.ctx.notify.send("success", selected + " 已安装", "游戏文件与附加工具安装完成。");
        await this.ctx.library.refreshInstalled(root);
      }
    } catch (error) {
      if (session.stopping) await session.stopping;
      if (session.interruption || this.disposed) return;
      this.record(session, "failed", { error: String(error) });
      this.ctx.notify.send("error", "安装 " + label + " 失败", String(error));
    } finally {
      this.current = undefined;
      this.progress.publish(null);
      if (!this.disposed) this.ctx.emit("installer/end", token, Boolean(session.interruption),
        root === this.ctx.settings.current.gameRoot ? selected : undefined);
    }
  }
}
