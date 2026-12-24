import { Service, type Context } from "@cordisjs/core";
import type { InstalledVersion, JavaInstall, SystemInfo, VersionManifest } from "../../lib/types.ts";
import { Snapshot } from "./snapshot.ts";
import "../types.ts";

interface Library {
  systemInfo: SystemInfo | null;
  installed: InstalledVersion[];
  manifest: VersionManifest | null;
  manifestLoading: boolean;
  manifestError: string | null;
  javaInstalls: JavaInstall[];
  javaDetecting: boolean;
}

export class LibraryService extends Service {
  static inject = ["backend", "settings", "notify"];
  readonly state = new Snapshot<Library>({
    systemInfo: null, installed: [], manifest: null, manifestLoading: true,
    manifestError: null, javaInstalls: [], javaDetecting: true,
  });
  private generation = { installed: 0, java: 0, manifest: 0 };
  private disposed = false;

  constructor(ctx: Context) { super(ctx, "library", true); }

  private patch(value: Partial<Library>) {
    if (!this.disposed) this.state.publish({ ...this.state.read(), ...value });
  }

  // Independent request generations keep old scans from replacing a new
  // directory's data, even if the user switches back to the original root.
  private begin(key: keyof LibraryService["generation"], root: string) {
    const token = ++this.generation[key];
    return () => !this.disposed && token === this.generation[key] && root === this.ctx.settings.current.gameRoot;
  }

  refreshManifest = async (root = this.ctx.settings.current.gameRoot, force = false) => {
    if (!root || root !== this.ctx.settings.current.gameRoot) return;
    const current = this.begin("manifest", root);
    this.patch({ manifestLoading: true, manifestError: null });
    try {
      const manifest = await this.ctx.backend.api.getVersionManifest(root, force);
      if (current()) this.patch({ manifest, manifestLoading: false });
    } catch (error) {
      if (current()) this.patch({ manifestError: String(error), manifestLoading: false });
    }
  };

  refreshInstalled = async (root = this.ctx.settings.current.gameRoot): Promise<InstalledVersion[]> => {
    if (!root || root !== this.ctx.settings.current.gameRoot) return [];
    const current = this.begin("installed", root);
    try {
      const installed = await this.ctx.backend.api.getInstalledVersions(root);
      if (!current()) return this.state.read().installed;
      this.patch({ installed });
      return installed;
    } catch (error) {
      if (current()) this.ctx.notify.send("error", "读取已安装版本失败", String(error));
      return [];
    }
  };

  detectJava = async (root: string, announce = false) => {
    if (!root || root !== this.ctx.settings.current.gameRoot) return;
    const current = this.begin("java", root);
    this.patch({ javaDetecting: true });
    try {
      const javaInstalls = await this.ctx.backend.api.detectJava(root);
      if (!current()) return;
      this.patch({ javaInstalls, javaDetecting: false });
      if (announce) this.ctx.notify.send("success", "Java 检测完成", javaInstalls.length
        ? "找到 " + javaInstalls.length + " 个运行时，最高 Java " + javaInstalls[0].major + "。"
        : "没有找到 Java，首次启动会自动下载 Temurin JRE。");
    } catch (error) {
      if (!current()) return;
      this.patch({ javaDetecting: false });
      if (announce) this.ctx.notify.send("error", "Java 检测失败", String(error));
    }
  };

  refreshJava = () => this.detectJava(this.ctx.settings.current.gameRoot, true);

  private scan(root: string) {
    this.patch({ installed: [], manifest: null, javaInstalls: [], manifestError: null,
      javaDetecting: Boolean(root), manifestLoading: Boolean(root) });
    if (!root) return;
    void this.refreshManifest(root);
    void this.refreshInstalled(root);
    void this.detectJava(root);
  }

  protected override start() {
    this.ctx.on("settings/change", (next, prev) => {
      if (next.gameRoot !== prev.gameRoot) this.scan(next.gameRoot);
    });
    this.ctx.on("versions/removed", (root, _id, edition) => {
      if (edition === "java") void this.refreshInstalled(root);
    });
    this.ctx.on("game/repaired", root => { void this.refreshInstalled(root); });
    this.ctx.on("game/exit", () => { void this.refreshInstalled(); });
    this.scan(this.ctx.settings.current.gameRoot);
    if (typeof window === "undefined") return;
    void this.ctx.backend.api.getSystemInfo().then(systemInfo => {
      if (this.disposed) return;
      this.patch({ systemInfo, javaInstalls: this.state.read().javaInstalls.length
        ? this.state.read().javaInstalls : systemInfo.javaInstalls });
      const root = this.ctx.settings.current.gameRoot;
      if (!root.trim()) this.ctx.settings.update({ gameRoot: systemInfo.defaultRoot });
    }).catch(error => {
      if (!this.disposed) this.ctx.notify.send("error", "无法读取系统信息", String(error));
    });
  }

  protected override stop() { this.disposed = true; }
}
