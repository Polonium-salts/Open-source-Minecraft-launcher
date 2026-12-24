import { StorageService } from "./services/storage.ts";
import { developerPreferences } from "./services/developer.ts";
import { InstallerService } from "./services/installer.ts";
import { HistoryService } from "./services/history.ts";
import { VersionService } from "./services/versions.ts";
import { MultiplayerService } from "./services/multiplayer.ts";
import { InstallQueueService } from "./services/installQueue.ts";
import { LibraryService } from "./services/library.ts";
import { AccountService } from "./services/accounts.ts";
import { DownloadService } from "./services/downloads.ts";
import { GameService } from "./services/game.ts";
import { Context, type ScopeStatus } from "@cordisjs/core";
import { BackendService } from "./services/backend.ts";
import { ExtensionService } from "./services/extensions.ts";
import { NotifyService } from "./services/notify.ts";
import { SettingsService } from "./services/settings.ts";
import { ThemeService } from "./services/theme.ts";

export * from "./types.ts";
export { StorageService, InstallerService, HistoryService, VersionService, InstallQueueService };
export { MultiplayerService };
export { AccountService, DownloadService, GameService, LibraryService };
export { BackendService } from "./services/backend.ts";
export { ExtensionService } from "./services/extensions.ts";
export { NotifyService, type NotifySink } from "./services/notify.ts";
export { SettingsService, type SettingsUpdater } from "./services/settings.ts";
export { ThemeService } from "./services/theme.ts";

// Stable IDs survive production minification. The same entries drive registration and the manager.
const features = [
  ["settings", SettingsService, "设置", "读取和保存启动器偏好，向其他插件同步配置变化。"],
  ["theme", ThemeService, "主题", "根据外观设置应用界面主题和配色。"],
  ["notify", NotifyService, "通知", "接收各插件的提示、警告和错误，在界面中统一显示。"],
  ["accounts", AccountService, "账户管理", "维护登录状态，处理账户切换和身份刷新。"],
  ["downloads", DownloadService, "下载器", "同步下载源、线程数与限速，汇总后台任务进度和实时速度。"],
  ["multiplayer", MultiplayerService, "联机", "安装和启停 EasyTier，维护联机状态与运行日志。"],
  ["installQueue", InstallQueueService, "安装队列", "按顺序调度安装任务，过滤重复请求并保存等待中的任务。"],
  ["downloadHistory", HistoryService, "下载历史", "保存最近 40 条安装记录和暂停任务的恢复信息。"],
  ["library", LibraryService, "版本库", "读取版本清单，扫描已安装的游戏和 Java 运行环境。"],
  ["versions", VersionService, "版本管理", "检查和补全游戏文件，删除 Java 版或基岩版实例。"],
  ["installer", InstallerService, "游戏安装", "执行 Java 版与基岩版安装，处理暂停、取消和进度更新。"],
  ["game", GameService, "游戏启动", "启动前检查文件，启动和停止游戏，跟踪游戏进程状态。"],
  ["storage", StorageService, "文件与数据管理", "统一管理启动器与游戏目录，检查读写权限，提供迁移、备份和恢复。"],
  ["extensions", ExtensionService, "扩展管理", "安装、启停和重载用户扩展，管理后台脚本与扩展日志。"],
  ["developer-preferences", developerPreferences, "开发者选项", "将开发者工具和后端控制台开关同步到桌面端。"],
] as const;

export const launcherPlugins = features.map(([, plugin]) => plugin);
const builtins = [
  ["backend", BackendService, "后端通信", "连接桌面端与原生核心，将底层事件转发给其他插件。"],
  ...features,
] as const;

// Cordis declares ScopeStatus as an ambient const enum. Keep the wire values
// here so isolated TypeScript modules can use named states without inlining it.
const scopeStates = {
  0: "pending", 1: "loading", 2: "active", 3: "failed", 4: "disposed",
} as const satisfies Record<ScopeStatus, string>;

export function listBuiltinPlugins(ctx: Context) {
  return builtins.flatMap(([id, plugin, name, description]) => {
    const scope = ctx.registry.get(plugin);
    if (!scope) return [];
    const dependencies: readonly string[] = "inject" in plugin ? plugin.inject : [];
    return [{ id, name, description, dependencies, status: scopeStates[scope.status] }];
  });
}

export function createLauncherKernel(
  api: Partial<BackendService["api"]> = {},
  plugins: readonly (typeof launcherPlugins[number])[] = launcherPlugins,
): Context {
  const ctx = new Context({ name: "launcher-root" });
  ctx.plugin(BackendService);
  if (Object.keys(api).length) ctx.backend.api = { ...ctx.backend.api, ...api };
  for (const plugin of plugins) {
    if (typeof plugin === "function") ctx.plugin(plugin);
    else ctx.plugin(plugin);
  }
  return ctx;
}

let singletonKernel: Context | null = null;
/**
 * Returns the shared Cordis kernel instance, starting all services on first access.
 */
export function getLauncherKernel(): Context {
  if (!singletonKernel) {
    singletonKernel = createLauncherKernel();
    void singletonKernel.start();
    if (typeof window !== "undefined") {
      const onPageHide = (event: PageTransitionEvent) => {
        if (!event.persisted) void stopLauncherKernel();
      };
      window.addEventListener("pagehide", onPageHide);
      singletonKernel.effect(() => () => window.removeEventListener("pagehide", onPageHide));
    }
  }
  return singletonKernel;
}

export async function stopLauncherKernel() {
  const kernel = singletonKernel;
  singletonKernel = null;
  await kernel?.stop();
}

if (import.meta.hot) import.meta.hot.dispose(() => { void stopLauncherKernel(); });
