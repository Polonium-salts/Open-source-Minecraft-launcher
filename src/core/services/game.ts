import { Service, type Context } from "@cordisjs/core";
import type { GameStatus, LaunchRequest, LauncherVisibility } from "../../lib/types.ts";
import { getCurrentWindow } from "../../lib/desktop.ts";
import { Snapshot } from "./snapshot.ts";
import "../types.ts";

type RuntimeView = Omit<GameStatus, "state"> & { status: GameStatus["state"] };

export class GameService extends Service {
  static inject = ["backend", "versions", "settings", "accounts", "notify"];
  readonly state = new Snapshot<RuntimeView>({ status: "idle" });
  private visibility: LauncherVisibility = "keep";
  private launching = false;
  private disposed = false;

  constructor(ctx: Context) { super(ctx, "game", true); }

  protected override start() {
    this.ctx.on("backend/game-status", (status) => {
      const { state, ...detail } = status;
      const previous = this.state.read();
      this.state.publish({ status: state, ...detail });
      if (state === "running" && (previous.status !== "running" ||
          (detail.pid != null && previous.pid != null && detail.pid !== previous.pid))) {
        this.ctx.emit("game/launch", status);
      }
      if (state !== "preparing") this.ctx.emit("game/progress", null);
      if (state === "running" && detail.windowVisible !== false) this.applyVisibility(this.visibility);
      if (state === "idle") this.restoreWindow();
    });
    this.ctx.on("backend/game-exit", payload => {
      this.state.publish({ status: "idle" });
      this.ctx.emit("game/progress", null);
      this.restoreWindow();
      this.ctx.emit("game/exit", payload);
    });
  }

  protected override stop() { this.disposed = true; }

  private applyVisibility(mode: LauncherVisibility) {
    if (!this.ctx.backend.api.isDesktop || mode === "keep") return;
    void getCurrentWindow()[mode]().catch(() => undefined);
  }

  private restoreWindow() {
    if (this.visibility === "hide" && this.ctx.backend.api.isDesktop) {
      const win = getCurrentWindow();
      void win.show().then(() => win.setFocus()).catch(() => undefined);
    }
    this.visibility = "keep";
  }

  stopGame = () => this.ctx.backend.api.stopGame();

  async launchBedrock(versionId?: string, root?: string, playerName?: string, visibility: LauncherVisibility = "keep") {
    const message = await this.ctx.backend.api.launchBedrock(
      versionId, root, !this.ctx.accounts.bedrockSignedIn, playerName,
    );
    if (!this.disposed) this.applyVisibility(visibility);
    return message;
  }

  private log(line: string) {
    this.ctx.emit("backend/game-log", { stream: "cobble", line });
  }

  private preparing(versionId: string, detail: string, stage = "java") {
    this.state.publish({ status: "preparing", versionId, detail, windowVisible: false });
    this.ctx.emit("game/progress", { versionId, stage, detail, done: 0, total: 0 });
  }

  private async repair({ root, versionId }: LaunchRequest, reason: string) {
    this.preparing(versionId, "正在补全依赖库与游戏文件", "files");
    this.log("开始补全 " + versionId + " 的游戏文件，" + reason);
    const result = await this.ctx.versions.repair(root, versionId);
    if (this.disposed) return;
    this.ctx.notify.send("success", "游戏文件已补全", "已检查并补齐 " + result.libraries + " 个依赖库");
    this.log(versionId + " 自动补全完成，继续启动。");
    this.preparing(versionId, "检查 Java 并启动");
  }

  async launch(request: LaunchRequest): Promise<boolean> {
    if (this.disposed || this.launching || this.state.read().status !== "idle") return false;
    this.launching = true;
    const { versionId, root } = request;
    const api = this.ctx.backend.api;
    let title = "启动失败";
    try {
      this.visibility = request.launcherVisibility ?? "keep";
      this.preparing(versionId, "正在检查游戏文件与 Java");
      this.log("准备启动 Minecraft " + versionId + "…");
      if (request.offline) this.log("离线模式可用于单人游戏和离线服务器。");
      const check = await this.ctx.versions.check(root, versionId).catch(error => {
        if (!this.disposed) this.log("启动前文件检查跳过：" + String(error));
        return null;
      });
      if (this.disposed) return false;
      if (check?.missingCount) {
        title = "自动补全游戏文件失败";
        this.ctx.notify.send("info", "检测到游戏文件缺失", "正在补全 " + check.missingCount + " 个文件");
        await this.repair(request, "启动前检查发现缺失文件");
        if (this.disposed) return false;
      }
      title = "启动失败";
      try {
        await api.launchGame(request);
      } catch (error) {
        if (this.disposed || !/游戏依赖不完整|原生库缺失|客户端 jar 为空或下载不完整/i.test(String(error))) throw error;
        title = "自动补全后启动失败";
        await this.repair(request, String(error).slice(0, 120));
        if (this.disposed) return false;
        await api.launchGame(request);
      }
      return !this.disposed;
    } catch (error) {
      if (!this.disposed) {
        this.state.publish({ status: "idle" });
        this.ctx.emit("game/progress", null);
        this.ctx.notify.send("error", title, String(error));
        this.log(title + "：" + String(error));
      }
      return false;
    } finally {
      this.launching = false;
    }
  }
}
