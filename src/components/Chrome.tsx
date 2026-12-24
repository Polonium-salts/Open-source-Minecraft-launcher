import { useEffect, useState } from "react";
import { getCurrentWindow } from "@/lib/desktop";
import {
  Boxes,
  Coffee,
  Copy,
  Download,
  House,
  Minus,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Puzzle,
  Settings2,
  Square,
  X,
} from "lucide-react";
import { cn } from "cn";
import { isDesktop } from "../lib/backend";
import { useI18n } from "../lib/i18n";
import type { GameStateName, OfflineSkinType, ViewId } from "../lib/types";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, StatusDot } from "./ui";

async function withWindow(action: (window: ReturnType<typeof getCurrentWindow>) => Promise<void>) {
  if (!isDesktop) return;
  try {
    await action(getCurrentWindow());
  } catch {
    // Window controls are best effort (for example while the window is closing).
  }
}

export function TitleBar({ demo, title }: { demo: boolean; title?: string }) {
  const { t } = useI18n();
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!isDesktop) return;
    const window = getCurrentWindow();
    let dispose: (() => void) | undefined;
    window
      .isMaximized()
      .then(setMaximized)
      .catch(() => undefined);
    window
      .onResized(() => {
        window.isMaximized().then(setMaximized).catch(() => undefined);
      })
      .then((unlisten) => {
        dispose = unlisten;
      })
      .catch(() => undefined);
    return () => dispose?.();
  }, []);

  return (
    <header className="flex items-center h-11 min-h-11 shrink-0 bg-base-200 px-3 py-0 backdrop-blur-xs">
      <div className="flex items-center gap-2.5" data-desktop-drag-region>
        <img src="/logo.png" alt="" className="size-5 shrink-0 rounded-[4px] object-contain shadow-xs [image-rendering:pixelated]" />
        <span className="font-pixel text-[11px] tracking-[0.16em] text-base-content">
          {title?.trim() || "OPEN-SOURCE MINECRAFT LAUNCHER"}
        </span>
      </div>
      <div
        className="h-full flex-1"
        data-desktop-drag-region
        onDoubleClick={() => withWindow((window) => window.toggleMaximize())}
      />
      {demo ? (
        <Badge
          variant="outline"
          className="mr-2 border-dashed text-[10px] font-normal text-muted-foreground"
          title={t("当前在浏览器中预览，不会下载或启动真实游戏")}
        >
          {t("预览模式")}
        </Badge>
      ) : null}
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon-xs"
          className="size-7 text-base-content/70 hover:text-base-content"
          aria-label={t("最小化")}
          onClick={() => withWindow((window) => window.minimize())}
        >
          <Minus />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          className="size-7 text-base-content/70 hover:text-base-content"
          aria-label={maximized ? t("还原窗口") : t("最大化")}
          onClick={() =>
            withWindow(async (window) => {
              await window.toggleMaximize();
              setMaximized(await window.isMaximized());
            })
          }
        >
          {maximized ? <Copy className="size-3.5" /> : <Square className="size-3.5" />}
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          className="size-7 text-base-content/70 hover:bg-destructive hover:text-destructive-foreground"
          aria-label={t("关闭")}
          onClick={() => withWindow((window) => window.close())}
        >
          <X />
        </Button>
      </div>
    </header>
  );
}

const NAV_ITEMS: Array<{
  id: ViewId;
  label: string;
  hint: string;
  icon: typeof House;
}> = [
  { id: "home", label: "主页", hint: "更新新闻与快速启动", icon: House },
  { id: "version-select", label: "版本选择", hint: "版本选择", icon: Boxes },
  {
    id: "multiplayer",
    label: "联机",
    hint: "无需公网 IPv6，通过共享节点分享局域网世界",
    icon: Network,
  },
  { id: "download", label: "下载", hint: "下载新的游戏版本与进入下载进度", icon: Download },
  { id: "extensions", label: "扩展", hint: "查看内置插件功能，管理用户扩展", icon: Puzzle },
  { id: "settings", label: "设置", hint: "启动器总设置", icon: Settings2 },
];

export function LauncherNavigation({
  view,
  onNavigate,
  onPrefetch,
  playerName,
  installedCount,
  installingVersion,
  javaMajor,
  javaPath,
  javaDetecting,
  runtimeStatus,
  launcherVersion,
  collapsed,
  onToggleCollapsed,
  skinType,
  customSkinPath,
  mojangSkinName,
  signedInName,
  skinUrl,
  extensionsEnabled = true,
}: {
  view: ViewId;
  onNavigate: (view: ViewId) => void;
  /** Warm a lazy page chunk before the click actually happens. */
  onPrefetch?: (view: ViewId) => void;
  playerName: string;
  installedCount: number;
  installingVersion?: string | null;
  javaMajor?: number;
  javaPath?: string;
  javaDetecting: boolean;
  runtimeStatus: GameStateName;
  launcherVersion: string;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  skinType?: OfflineSkinType;
  customSkinPath?: string;
  mojangSkinName?: string;
  /** Gamertag of the signed-in Microsoft account, shared by both editions. */
  signedInName?: string | null;
  skinUrl?: string | null;
  /** Settings → Developer master switch; hides the extension entry when off. */
  extensionsEnabled?: boolean;
}) {
  const { t } = useI18n();
  const javaLabel = javaMajor
    ? `Java ${javaMajor}`
    : javaDetecting
      ? t("正在检测 Java")
      : t("Java 未检测到");
  const javaDetail = javaMajor
    ? ""
    : javaDetecting
      ? t("正在扫描本机与运行时")
      : t("首次启动会自动安装");
  const toggleLabel = collapsed ? t("展开菜单") : t("收起菜单");

  const isCustomSkin = skinType === "custom" && Boolean(customSkinPath);
  const effectiveName = signedInName || playerName;
  const effectiveSkinType: OfflineSkinType = isCustomSkin
    ? "custom"
    : signedInName
      ? skinType === "steve" || skinType === "alex"
        ? skinType
        : "mojang"
      : skinType ?? "random";

  const effectiveMojangName = signedInName
    ? skinType === "mojang" && mojangSkinName?.trim()
      ? mojangSkinName.trim()
      : signedInName
    : mojangSkinName?.trim() || playerName;

  return (
    <>
      <aside data-expanded={!collapsed} className={cn(
        "cerl-rail flex min-h-0 flex-col gap-3 overflow-hidden bg-base-200 py-3 motion-safe:transition-[width] duration-200",
        collapsed ? "w-16 px-2" : "w-56",
      )}>
        <Button variant="ghost" size="icon" className={cn("shrink-0", collapsed ? "self-center" : "ml-4")} onClick={onToggleCollapsed}
          aria-expanded={!collapsed} aria-label={toggleLabel} title={toggleLabel}>
          {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
        </Button>
        <nav className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden" aria-label={t("主导航")}>
          <ul className={cn("flex flex-col gap-1 py-1", !collapsed && "px-3")}>
          {NAV_ITEMS.filter(
            (item) => item.id !== "extensions" || extensionsEnabled,
          ).map((item) => {
            const Icon = item.icon;
            const active =
              view === item.id ||
              (item.id === "download" &&
                (view === "download-progress" || view === "version-install"));
            const showCount = item.id === "version-select" && installedCount > 0;
            const showDownloading = item.id === "download" && Boolean(installingVersion);
            return (
              <li key={item.id} className="shrink-0">
                <button
                  type="button"
                  className={cn(
                    "relative flex items-center",
                    collapsed
                      ? "mx-auto h-12 w-full justify-center p-0"
                      : "h-14 w-full gap-3 px-4 whitespace-nowrap",
                    active && "font-semibold",
                  )}
                  onClick={() => onNavigate(item.id)}
                  onPointerEnter={() => onPrefetch?.(item.id)}
                  onFocus={() => onPrefetch?.(item.id)}
                  aria-current={active ? "page" : undefined}
                  aria-label={collapsed ? t(item.label) : undefined}
                  title={
                    collapsed
                      ? `${t(item.label)} — ${t(item.hint)}`
                      : t(item.hint)
                  }
                >
                  <Icon
                    className={cn(
                      "size-5 shrink-0",
                      showDownloading && !active && "text-warning",
                    )}
                  />
                  {!collapsed ? (
                    <>
                      <span className="flex-1 truncate text-left">{t(item.label)}</span>
                      {showCount ? (
                        <Badge
                          variant={active ? "secondary" : "outline"}
                          className="h-5 min-w-5 justify-center px-1 font-mono text-[10px] font-normal"
                        >
                          {installedCount}
                        </Badge>
                      ) : null}
                      {showDownloading ? (
                        <Badge
                          variant="outline"
                          className="badge-warning badge-soft h-5 gap-1 px-1.5 text-[9px] font-normal"
                        >
                          <StatusDot tone="pending" />
                          {t("下载中")}
                        </Badge>
                      ) : null}
                    </>
                  ) : showCount || showDownloading ? (
                    <span
                      className={cn(
                        "absolute right-2 top-2 size-1.5 rounded-full",
                        showDownloading ? "animate-pulse bg-warning" : "bg-primary",
                      )}
                    />
                  ) : null}
                </button>
              </li>
            );
          })}
          </ul>
        </nav>
        <Separator />
        <button type="button" onClick={() => onNavigate("settings")}
          title={effectiveName + " · " + t("打开启动器设置")}
          aria-label={effectiveName + " · " + t("打开启动器设置")}
          className={cn("flex shrink-0 items-center gap-2 rounded-[var(--md-sys-shape-corner-small)] bg-base-100 p-1 hover:bg-base-300", collapsed ? "self-center" : "mx-3")}>
          <span className="shrink-0 overflow-hidden rounded-md">
          <Avatar
            name={effectiveName}
            size={32}
            skinType={effectiveSkinType}
            customSkinPath={customSkinPath}
            mojangSkinName={effectiveMojangName}
            skinUrl={skinUrl}
          />
          </span>
          {!collapsed && (
            <span className="flex min-w-0 flex-1 items-center justify-between gap-2 pr-2">
              <span className="max-w-28 truncate text-sm">{effectiveName}</span>
              <Badge variant={signedInName ? "default" : "outline"} className="badge-xs">
                {signedInName ? t("正版") : t("离线")}
              </Badge>
            </span>
          )}
        </button>
      </aside>
      <footer className="col-span-full row-start-2 flex h-7 shrink-0 items-center gap-2 bg-base-200 px-5 text-[11px] text-base-content/70">
        <Coffee className="size-3.5" />
        <span title={javaPath || javaDetail}>{javaLabel}</span>
        <StatusDot tone={javaMajor ? "online" : javaDetecting ? "pending" : "warn"} />
        {javaDetail && <span className="truncate">{javaDetail}</span>}
        <span className="ml-auto truncate font-mono">OSML {launcherVersion}</span>
        <StatusDot tone={runtimeStatus === "running" ? "live" : "muted"} />
        {runtimeStatus === "running" ? t("运行中") : t("空闲")}
      </footer>
    </>
  );
}
