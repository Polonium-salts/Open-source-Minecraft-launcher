import { useEffect, useState } from "react";
import { getCurrentWindow } from "@/lib/desktop";
import {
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
    <header className="navbar h-11 min-h-11 shrink-0 border-b border-base-300 bg-base-200/95 px-3 py-0 backdrop-blur-xs">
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
          className="size-7 text-base-content/70 hover:btn-error"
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
  {
    id: "multiplayer",
    label: "联机",
    hint: "无需公网 IPv6，通过共享节点分享局域网世界",
    icon: Network,
  },
  { id: "download", label: "下载", hint: "下载新的游戏版本与进入下载进度", icon: Download },
  { id: "extensions", label: "扩展", hint: "Chrome MV2/MV3 兼容与 Rust + JS 扩展系统", icon: Puzzle },
  { id: "settings", label: "设置", hint: "启动器总设置", icon: Settings2 },
];

export function Sidebar({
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
    <aside
      className={cn(
        "flex shrink-0 flex-col border-r border-base-300 bg-base-200 py-4 transition-[width] duration-200",
        collapsed ? "w-[72px] px-2" : "w-[232px] px-3",
      )}
    >
      {/* Collapsed, every control becomes a rounded square of the same size so
          the rail reads as one column instead of alternating wide/round rows. */}
      <button
        className={cn(
          "card card-border group flex flex-row items-center bg-base-100 text-left transition-colors hover:bg-base-300/60",
          collapsed ? "mx-auto size-12 justify-center p-0" : "w-full gap-3 p-2.5",
        )}
        onClick={() => onNavigate("settings")}
        title={
          collapsed
            ? `${signedInName || playerName} · ${t("打开启动器设置")}`
            : signedInName
              ? t("已登录正版账户 {name} · 打开启动器设置", { name: signedInName })
              : t("打开启动器设置")
        }
      >
        <div
          className={cn(
            "overflow-hidden border border-base-300 bg-base-200",
            collapsed ? "rounded-box" : "rounded-field",
          )}
        >
          <Avatar
            name={effectiveName}
            size={collapsed ? 40 : 38}
            skinType={effectiveSkinType}
            customSkinPath={customSkinPath}
            mojangSkinName={effectiveMojangName}
            skinUrl={skinUrl}
          />
        </div>
        {!collapsed ? (
          <>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate text-[13px] font-medium">
                  {signedInName || playerName}
                </span>
                <Badge
                  variant={signedInName ? "default" : "outline"}
                  className="badge-xs shrink-0 font-normal"
                >
                  {signedInName ? t("正版") : t("离线")}
                </Badge>
              </span>
            </span>
            <Settings2 className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
          </>
        ) : null}
      </button>

      {!collapsed ? (
        <p className="mb-1.5 mt-6 px-3 text-[11px] font-medium text-base-content/65">
          {t("导航")}
        </p>
      ) : (
        <div className="divider my-3 h-px" />
      )}
      <nav aria-label={t("主导航")}>
        <ul className={cn("menu menu-sm w-full gap-1 p-0", collapsed && "items-center")}>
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
              <li key={item.id} className={collapsed ? "w-12" : "w-full"}>
                <button
                  type="button"
                  className={cn(
                    "relative flex items-center text-[13px]",
                    collapsed
                      ? "size-12 justify-center p-0"
                      : "h-9 gap-2.5 px-3",
                    active && "menu-active font-medium",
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
                      "size-4 shrink-0",
                      showDownloading && !active && "text-warning",
                    )}
                  />
                  {!collapsed ? (
                    <>
                      <span className="flex-1 text-left">{t(item.label)}</span>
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

      <div className="flex-1" />

      {collapsed ? (
        <div
          className="card card-border mx-auto flex size-12 flex-col items-center justify-center gap-1 bg-base-100"
          title={javaDetail ? `${javaLabel} — ${javaDetail}` : javaLabel}
        >
          <Coffee className="size-4 text-warning" />
          <StatusDot
            tone={javaMajor ? "online" : javaDetecting ? "pending" : "warn"}
          />
        </div>
      ) : (
        <div className="card card-border bg-base-100 p-3">
          <div className="flex items-center gap-2 text-[11px] font-medium text-base-content">
            <Coffee className="size-3.5 text-warning" />
            {javaLabel}
            <StatusDot
              tone={javaMajor ? "online" : javaDetecting ? "pending" : "warn"}
              className="ml-auto"
            />
          </div>
          {javaDetail ? (
            <p
              className="mt-1.5 line-clamp-2 text-[10px] leading-4 text-base-content/65"
              title={javaPath || undefined}
            >
              {javaDetail}
            </p>
          ) : null}
        </div>
      )}

      <button
        type="button"
        className={cn(
          "btn btn-ghost btn-xs mt-2 text-[11px] font-normal text-base-content/70",
          collapsed
            ? "mx-auto size-12 justify-center p-0"
            : "h-8 justify-start gap-2 px-2.5",
        )}
        onClick={onToggleCollapsed}
        aria-label={toggleLabel}
        title={toggleLabel}
      >
        {collapsed ? (
          <PanelLeftOpen className="size-3.5" />
        ) : (
          <PanelLeftClose className="size-3.5" />
        )}
        {!collapsed ? <span>{toggleLabel}</span> : null}
      </button>

      <div
        className={cn(
          "mt-2 flex items-center gap-2 text-[10px] text-base-content/65",
          collapsed ? "justify-center" : "min-w-0 px-1",
        )}
        title={
          collapsed
            ? `Open-source-Minecraft-launcher ${launcherVersion} · ${runtimeStatus === "running" ? t("运行中") : t("空闲")}`
            : undefined
        }
      >
        <img src="/logo.png" alt="" className="size-3.5 shrink-0 rounded-[2px] object-contain" />
        {!collapsed ? (
          <>
            {/* 版本号必须单行省略：允许换行时会按字符折断，把右侧的
                运行状态挤成一字一行的竖排（“空/闲”），看起来像文字没显示。 */}
            <span
              className="min-w-0 truncate font-mono"
              title={`Open-source-Minecraft-launcher ${launcherVersion}`}
            >
              Open-source-Minecraft-launcher {launcherVersion}
            </span>
            <span className="ml-auto flex shrink-0 items-center gap-1.5 whitespace-nowrap">
              <StatusDot tone={runtimeStatus === "running" ? "live" : "muted"} />
              {runtimeStatus === "running" ? t("运行中") : t("空闲")}
            </span>
          </>
        ) : null}
      </div>
    </aside>
  );
}
