import { Service, type Context } from "@cordisjs/core";
import { invoke, isDesktop } from "../../lib/desktop.ts";
import { checkDirPermissions, getPathsInfo, normalizeUPath, type PathsInfo } from "../../lib/paths.ts";
import { backupAll, backupLauncher, migrateGameData, restoreBackup } from "../../lib/instances.ts";
import { Snapshot } from "./snapshot.ts";
import "../types.ts";

interface Layout {
  game: string;
  mode: "user" | "portable" | "development" | "existing";
  fallback: boolean;
}

export class StorageService extends Service {
  static inject = ["settings", "backend", "installQueue", "game", "library", "downloads", "multiplayer"];
  readonly paths = new Snapshot<PathsInfo | null>(null);
  readonly layout = new Snapshot<Layout | null>(null);
  readonly busy = new Snapshot(false);
  readonly error = new Snapshot("");
  private generation = 0;
  private closed = false;

  constructor(ctx: Context) { super(ctx, "storage", true); }

  protected override start() {
    if (!isDesktop) return;
    void invoke<Layout>("storage_layout").then(layout => {
      if (!this.closed) this.layout.publish({ ...layout, game: normalizeUPath(layout.game) });
    }).catch(error => this.error.publish(String(error)));
    this.ctx.on("settings/change", (next, prev) => {
      if (next.gameRoot !== prev.gameRoot) void this.refresh();
    });
    this.ctx.effect(() => () => { this.closed = true; this.generation++; });
    void this.refresh();
  }

  async refresh() {
    const token = ++this.generation;
    this.paths.publish(null);
    this.error.publish("");
    try {
      const info = await getPathsInfo(this.ctx.settings.current.gameRoot);
      if (token === this.generation) this.paths.publish(info);
    } catch (error) {
      if (token === this.generation) this.error.publish(String(error));
    }
  }

  open(path: string) { return this.ctx.backend.api.openFolderPath(path); }

  private requireIdle() {
    if (this.ctx.game.state.read().status !== "idle" || this.ctx.installQueue.active.read() ||
        this.ctx.multiplayer.status.read()?.running ||
        this.ctx.downloads.background.read().some(task => task.status === "running")) {
      throw new Error("请先关闭游戏和联机房间，等待下载完成后再操作");
    }
  }

  private async operation<T>(action: (root: string) => Promise<T>) {
    if (this.busy.read()) throw new Error("正在处理其他文件操作");
    this.requireIdle();
    this.busy.publish(true);
    try { return await action(this.ctx.settings.current.gameRoot); }
    finally { this.busy.publish(false); }
  }

  changeRoot(path: string, migrate = false) {
    return this.operation(async current => {
      const native = await invoke<string>("validate_game_directory", { path });
      const report = await checkDirPermissions(native);
      if (!report?.writable || report.isUnsafeSystemDir || (report.exists && !report.readable)) {
        throw new Error(report?.reason || "请选择有读写权限的游戏目录");
      }
      this.requireIdle();
      if (this.closed || this.ctx.settings.current.gameRoot !== current) throw new Error("当前目录已更改，请重试");
      const result = migrate ? await migrateGameData(native, current || undefined) : null;
      const gameRoot = normalizeUPath(result?.newRoot || native);
      if (!this.closed) {
        this.ctx.settings.update({ gameRoot });
        this.ctx.settings.flush();
      }
      return { gameRoot, copiedFiles: result?.copiedFiles };
    });
  }

  backup(dest: string, full: boolean) {
    return this.operation(root => full ? backupAll(dest, true, root) : backupLauncher(dest));
  }

  restore(zip: string) {
    return this.operation(async root => {
      const result = await restoreBackup(zip, root);
      if (!this.closed) {
        await this.ctx.settings.reload();
        await this.refresh();
        await this.ctx.library.refreshInstalled(root);
      }
      return result;
    });
  }
}
