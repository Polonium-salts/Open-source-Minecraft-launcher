import { Service, type Context } from "@cordisjs/core";
import type { BedrockVersionItem, LoaderSelection } from "../../lib/types.ts";
import "../types.ts";
import { Snapshot } from "./snapshot.ts";

const storageKey = "cobble.saved-queue";

export interface InstallTask {
  versionId: string;
  selection?: LoaderSelection;
  edition: "java" | "bedrock";
  bedrockVersionItem?: BedrockVersionItem;
  apiSource?: string;
}

export function installLabel(task: InstallTask) {
  return task.selection?.instanceName?.trim() || task.versionId;
}

function restore(): InstallTask[] {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter(task => {
      if (typeof task?.versionId !== "string" || !task.versionId.trim()) return false;
      if (task.edition === "bedrock") {
        const item = task.bedrockVersionItem;
        return typeof item?.id === "string" && typeof item.version === "string" &&
          typeof item.downloadUrl === "string";
      }
      return (!task.edition || task.edition === "java") &&
        (!task.selection || (typeof task.selection === "object" &&
          Object.values(task.selection).every(value => typeof value === "string")));
    }).map(task => ({ ...task, edition: task.edition || "java" }));
  } catch { return []; }
}

type Runner = (task: InstallTask) => Promise<void>;

export class InstallQueueService extends Service {
  readonly pending = new Snapshot<InstallTask[]>(restore());
  readonly active = new Snapshot<InstallTask | null>(null);
  private binding?: { runner: Runner };
  private completions = new Map<InstallTask, () => void>();

  constructor(ctx: Context) {
    super(ctx, "installQueue", true);
    ctx.effect(() => () => {
      this.binding = undefined;
      for (const resolve of this.completions.values()) resolve();
      this.completions.clear();
    });
  }

  private save(tasks: InstallTask[]) {
    try {
      if (tasks.length) localStorage.setItem(storageKey, JSON.stringify(tasks));
      else localStorage.removeItem(storageKey);
    } catch { /* Storage is optional in browser previews. */ }
    this.pending.publish(tasks);
  }

  enqueue(task: InstallTask) {
    const tasks = this.pending.read();
    const current = this.active.read();
    const matches = (other: InstallTask) => task.edition === other.edition &&
      (task.edition === "bedrock" ? task.bedrockVersionItem?.id === other.bedrockVersionItem?.id
        : installLabel(task) === installLabel(other));
    if ((current && matches(current)) || tasks.some(matches)) return false;
    const done = new Promise<void>(resolve => this.completions.set(task, resolve));
    this.save([...tasks, task]);
    void this.pump();
    return done;
  }

  private finish(task: InstallTask) {
    this.completions.get(task)?.();
    this.completions.delete(task);
  }

  remove(index: number) {
    const task = this.pending.read()[index];
    if (!task) return;
    this.finish(task);
    this.save(this.pending.read().filter((_, i) => i !== index));
  }

  attach(runner: Runner) {
    const binding = { runner };
    this.binding = binding;
    void this.pump();
    return () => { if (this.binding === binding) this.binding = undefined; };
  }

  private async pump() {
    while (this.binding && !this.active.read()) {
      const { runner } = this.binding;
      const [next, ...rest] = this.pending.read();
      if (!next) return;
      this.active.publish(next);
      this.save(rest);
      try {
        await runner(next);
      } catch (error) {
        console.error("安装任务失败", error);
      } finally {
        this.finish(next);
        this.active.publish(null);
      }
    }
  }
}
