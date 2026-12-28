import { installLabel, type InstallTask } from "./core/services/installQueue";
import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
} from "react";
import { LoaderCircle } from "lucide-react";
import { getCategoryLabelForWireValue } from "./lib/resource-catalog";
import { LauncherNavigation, TitleBar } from "./components/Chrome";
import type { DownloadFileEvent } from "./components/DownloadsView";
import { HomeView } from "./components/HomeView";
import type { LogEntry } from "./components/Console";

/**
 * Preloadable replacement for React.lazy.
 *
 * React.lazy still starts its loader on the first render even when the module
 * was already imported, so that first visit spends an extra Suspense cycle.
 * Caching the resolved component here lets a preloaded page render
 * synchronously on its first click.
 */
function createLazyView<P extends object>(
  loader: () => Promise<ComponentType<P>>,
) {
  let component: ComponentType<P> | null = null;
  let loading: Promise<void> | null = null;
  let failure: unknown = null;

  const preload = () => {
    if (!loading) {
      loading = loader().then(
        (loaded) => {
          component = loaded;
        },
        (error) => {
          // Resolve instead of rejecting so a failed hover preload does not
          // become an unhandled rejection. The retry throws `failure`.
          failure = error;
        },
      );
    }
    return loading;
  };

  function View(props: P) {
    if (failure) throw failure;
    if (!component) throw preload();
    const Loaded = component;
    return <Loaded {...props} />;
  }

  return { preload, View };
}

const downloadCatalogView = createLazyView(() =>
  import("./components/DownloadCatalogView").then((m) => m.DownloadCatalogView),
);
const downloadsView = createLazyView(() =>
  import("./components/DownloadsView").then((m) => m.DownloadsView),
);
const multiplayerView = createLazyView(() =>
  import("./components/MultiplayerView").then((m) => m.MultiplayerView),
);
const settingsView = createLazyView(() =>
  import("./components/SettingsView").then((m) => m.SettingsView),
);
const extensionsView = createLazyView(() =>
  import("./components/ExtensionsView").then((m) => m.ExtensionsView),
);
const versionInstallView = createLazyView(() =>
  import("./components/VersionInstallView").then((m) => m.VersionInstallView),
);
const versionSelectView = createLazyView(() =>
  import("./components/VersionSelectView").then((m) => m.VersionSelectView),
);
const versionSettingsView = createLazyView(() =>
  import("./components/VersionSettingsView").then((m) => m.VersionSettingsView),
);
const accountDialog = createLazyView(() =>
  import("./components/AccountDialog").then((m) => m.AccountDialog),
);

const DownloadCatalogView = downloadCatalogView.View;
const DownloadsView = downloadsView.View;
const MultiplayerView = multiplayerView.View;
const SettingsView = settingsView.View;
const ExtensionsView = extensionsView.View;
const VersionInstallView = versionInstallView.View;
const VersionSelectView = versionSelectView.View;
const VersionSettingsView = versionSettingsView.View;
const AccountDialog = accountDialog.View;

/** Same imports the views used above, wired for the startup/hover warmer. */
const VIEW_PRELOADERS: Partial<Record<ViewId, () => Promise<void>>> = {
  multiplayer: multiplayerView.preload,
  download: downloadCatalogView.preload,
  "download-progress": downloadsView.preload,
  "version-select": versionSelectView.preload,
  "version-install": versionInstallView.preload,
  "version-settings": versionSettingsView.preload,
  extensions: extensionsView.preload,
  settings: settingsView.preload,
};

function preloadView(view: ViewId) {
  void VIEW_PRELOADERS[view]?.();
}

function ViewLoading() {
  const { t } = useI18n();
  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className="relative mx-auto w-full max-w-[1360px] px-5 py-6 lg:px-8"
    >
      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
        <LoaderCircle className="size-3.5 animate-spin text-primary" />
        {t("正在载入页面…")}
      </div>
      <div className="mt-4 space-y-3">
        <div className="h-8 w-48 animate-pulse rounded-md bg-muted/35" />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="h-28 animate-pulse rounded-xl bg-muted/25" />
          <div className="h-28 animate-pulse rounded-xl bg-muted/25" />
        </div>
        <div className="h-48 animate-pulse rounded-xl bg-muted/20" />
      </div>
    </div>
  );
}
import { Toaster } from "./components/ui/sonner";
import { useCordis, useCordisEvent, useLauncherSettings, useSnapshot } from "./core/react";
import { timeNow } from "./lib/format";
import { useI18n } from "./lib/i18n";
import {
  loadVersionSettings,
  resolveVersionLaunchSettings,
  saveVersionSettings,
  type VersionLaunchSettings,
} from "./lib/versionSettings";
import { isBedrockVersionId, pickAutoVersion } from "./lib/autoVersion";
import type {
  AccountKind,
  ContentDownloadProgress,
  BedrockVersionItem,
  DownloadHistoryRecord,
  GameEdition,
  InstallProgress,
  LauncherSettings,
  LoaderSelection,
  MultiplayerInstallState,
  VersionSummary,
  ViewId,
} from "./lib/types";

const MAX_LOGS = 1500;
const MAX_FILE_EVENTS = 600;
export default function App() {
  const ctx = useCordis();
  const [settings, setSettings] = useLauncherSettings();
  const { isDesktop, readSkinAsDataUrl } = ctx.backend.api;
  const { systemInfo, manifest, manifestError, manifestLoading, installed, javaInstalls, javaDetecting } = useSnapshot(ctx.library.state);
  const { refreshManifest, refreshInstalled, refreshJava, detectJavaForRoot } = useMemo(() => ({
    refreshManifest: ctx.library.refreshManifest,
    refreshInstalled: ctx.library.refreshInstalled,
    refreshJava: ctx.library.refreshJava,
    detectJavaForRoot: ctx.library.detectJava,
  }), [ctx]);
  const [selectedVersion, setSelectedVersion] = useState("");
  const { msAccount, lsAccount, accountKind } = useSnapshot(ctx.accounts.state);
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountDialogProvider, setAccountDialogProvider] = useState<AccountKind | undefined>();
  /** The account launches actually use; `null` means the offline account. */
  const activeAccount =
    accountKind === "microsoft"
      ? msAccount?.signedIn
        ? msAccount
        : null
      : accountKind === "littleskin"
        ? lsAccount?.signedIn
          ? lsAccount
          : null
        : null;
  /** Only a Microsoft sign-in can drive the Store Bedrock client. */
  const bedrockSignedIn = ctx.accounts.bedrockSignedIn;
  const [installTarget, setInstallTarget] = useState<VersionSummary | null>(null);
  const [view, setView] = useState<ViewId>("home");
  const [settingsTab, setSettingsTab] = useState<
    "launch" | "download" | "personalization" | "about"
  >("launch");
  const queue = useMemo(() => ctx.installQueue, [ctx]);
  const activeInstall = useSnapshot(queue.active);
  const installingVersion = activeInstall ? installLabel(activeInstall) : null;
  const installQueue = useSnapshot(queue.pending);
  const [installProgress, setInstallProgress] = useState<InstallProgress | null>(() => ctx.installer.progress.read());
  const [lastInstallProgress, setLastInstallProgress] = useState<InstallProgress | null>(
    null,
  );
  const [peakSpeedBps, setPeakSpeedBps] = useState(0);
  const [speedHistory, setSpeedHistory] = useState<number[]>([]);
  const [fileEvents, setFileEvents] = useState<DownloadFileEvent[]>([]);
  const downloadHistory = useSnapshot(ctx.downloadHistory.records);
  const backgroundTasks = useSnapshot(ctx.downloads.background);
  const [launchProgress, setLaunchProgress] = useState<InstallProgress | null>(null);
  const runtime = useSnapshot(ctx.game.state);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [versionSettings, setVersionSettings] = useState(loadVersionSettings);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem("cobble.sidebar.collapsed") === "1";
    } catch {
      return false;
    }
  });

  const [edition, setEdition] = useState<GameEdition>(() => {
    try {
      const saved = localStorage.getItem("cobble.selected-edition");
      if (saved === "bedrock" || saved === "java") return saved;
    } catch {}
    return "java";
  });

  const [selectedBedrockVersion, setSelectedBedrockVersion] = useState<string>(() => {
    try {
      return localStorage.getItem("cobble.selected-bedrock") || "uwp";
    } catch {}
    return "uwp";
  });

  const handleEditionChange = (ed: GameEdition) => {
    setEdition(ed);
    try {
      localStorage.setItem("cobble.selected-edition", ed);
    } catch {}
  };

  const handleSelectBedrockVersion = (verId: string) => {
    setSelectedBedrockVersion(verId);
    try {
      localStorage.setItem("cobble.selected-bedrock", verId);
    } catch {}
  };

  const handleSelectVersion = useCallback(
    (versionId: string) => {
      setSelectedVersion(versionId);
      try {
        localStorage.setItem("cobble.selected-version", versionId);
      } catch {}
      const isBedrock =
        versionId === "uwp" ||
        versionId === "bedrock-uwp" ||
        versionId.startsWith("bedrock:") ||
        versionId.startsWith("bedrock-") ||
        versionId.includes("基岩版");
      if (isBedrock) {
        handleEditionChange("bedrock");
        if (versionId.startsWith("bedrock:")) {
          handleSelectBedrockVersion(versionId.replace(/^bedrock:/, ""));
        } else if (versionId === "uwp") {
          handleSelectBedrockVersion("uwp");
        }
      } else {
        handleEditionChange("java");
      }
    },
    [],
  );

  const settingsRef = useRef(settings);
  const versionSettingsRef = useRef(versionSettings);
  const logId = useRef(0);
  const fileEventId = useRef(0);
  const lastDetailRef = useRef("");
  const peakSpeedRef = useRef(0);
  const latestProgressRef = useRef<InstallProgress | null>(null);
  const lastRoot = useRef(settings.gameRoot);
  const detectedVersionsRef = useRef<Set<string>>(new Set());
  const hasScannedVersionsRef = useRef(false);
  const viewRef = useRef<ViewId>(view);
  const downloadNavigationRef = useRef<{
    view: ViewId;
    cancelled: boolean;
    tasks: Set<string>;
  } | null>(null);
  const contentRef = useRef<HTMLElement>(null);
  const [bgDataUrl, setBgDataUrl] = useState<string | null>(null);

  // 主页有启动器自己的右键菜单，其他区域也不再需要 WebView 的刷新/另存为菜单；
  // 输入框保留系统菜单，否则复制、粘贴都会失效。
  useEffect(() => {
    const onContextMenu = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;
      event.preventDefault();
    };
    document.addEventListener("contextmenu", onContextMenu);
    return () => document.removeEventListener("contextmenu", onContextMenu);
  }, []);

  // Warm the lazy pages shortly after startup. A first visit used to spend
  // hundreds of milliseconds fetching and evaluating the module after the
  // click; resolving the component here keeps navigation quick. Hovering a
  // nav item starts the same import earlier for impatient clicks.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      for (const preload of Object.values(VIEW_PRELOADERS)) void preload?.();
    }, 900);
    return () => window.clearTimeout(timer);
  }, []);

  // Declared before the account effects below: a failed token renewal has to
  // surface as a toast, and toasts are shared by the whole app via Cordis notify.
  const pushToast = useCallback(
    (tone: "success" | "error" | "info", title: string, detail?: string) => {
      ctx.notify.send(tone, title, detail);
    },
    [ctx],
  );

  useEffect(() => {
    let alive = true;
    if (settings.backgroundType === "custom" && settings.customBackgroundPath) {
      if (
        settings.customBackgroundPath.startsWith("data:") ||
        settings.customBackgroundPath.startsWith("http")
      ) {
        setBgDataUrl(settings.customBackgroundPath);
      } else {
        readSkinAsDataUrl(settings.customBackgroundPath)
          .then((url) => {
            if (alive) setBgDataUrl(url);
          })
          .catch(() => {
            if (alive) setBgDataUrl(null);
          });
      }
    } else {
      setBgDataUrl(null);
    }
    return () => {
      alive = false;
    };
  }, [settings.backgroundType, settings.customBackgroundPath]);

  useEffect(() => {
    const handleBeforeUnload = () => {
      saveVersionSettings(versionSettingsRef.current);
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, []);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    if (!settings.enableExtensions && view === "extensions") setView("home");
  }, [settings.enableExtensions, view]);

  useEffect(() => {
    versionSettingsRef.current = versionSettings;
    const timer = window.setTimeout(() => {
      saveVersionSettings(versionSettings);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [versionSettings]);

  useEffect(() => {
    try {
      localStorage.setItem("cobble.sidebar.collapsed", sidebarCollapsed ? "1" : "0");
    } catch {
      // Collapsing the sidebar is cosmetic; ignore storage failures.
    }
  }, [sidebarCollapsed]);

  // 下载任务由 Cordis 管理，界面在这里记录波形和文件日志。
  const applyContentProgress = useCallback((payload: ContentDownloadProgress) => {
    const categoryLabel = getCategoryLabelForWireValue(payload.projectType);
    if (payload.speedBps > 0) {
      if (payload.speedBps > peakSpeedRef.current) {
        peakSpeedRef.current = payload.speedBps;
      }
      setPeakSpeedBps((prev) => Math.max(prev, payload.speedBps));
      setSpeedHistory((prev) => [...prev.slice(-23), payload.speedBps]);
    }

    if (payload.detail) {
      const ev: DownloadFileEvent = {
        id: ++fileEventId.current,
        time: timeNow(),
        versionId: payload.title || payload.filename,
        stage: categoryLabel,
        detail: payload.detail,
        speedBps: payload.speedBps,
      };
      setFileEvents((prev) => [ev, ...prev].slice(0, MAX_FILE_EVENTS));
    }
  }, []);

  const applyBackgroundTask = useCallback((state: MultiplayerInstallState) => {
    // EasyTier 内核下载同样计入顶部实时速率、峰值与波形，否则下载页只有
    // 版本安装时顶部才有速度，其他任务进行时一直显示 0 B/s。
    if (state.speedBps > 0) {
      if (state.speedBps > peakSpeedRef.current) {
        peakSpeedRef.current = state.speedBps;
      }
      setPeakSpeedBps((prev) => Math.max(prev, state.speedBps));
      setSpeedHistory((prev) => [...prev.slice(-23), state.speedBps]);
    }
  }, []);

  const handleRetryBackgroundTask = useCallback(
    async (id: string) => {
      if (id !== "easytier") return;
      try {
        const next = await ctx.multiplayer.install(settingsRef.current.gameRoot);
        pushToast("success", "EasyTier 内核已就绪", next.version ?? undefined);
      } catch (error) {
        pushToast("error", "下载 EasyTier 失败", String(error));
      }
    },
    [pushToast],
  );

  const pendingLogsRef = useRef<LogEntry[]>([]);
  const logFlushRafRef = useRef<number | null>(null);

  const pushLog = useCallback((stream: string, line: string) => {
    const entry: LogEntry = { id: ++logId.current, stream, line, at: timeNow() };
    pendingLogsRef.current.push(entry);
    if (logFlushRafRef.current === null) {
      logFlushRafRef.current = window.requestAnimationFrame(() => {
        logFlushRafRef.current = null;
        const batch = pendingLogsRef.current;
        if (batch.length === 0) return;
        pendingLogsRef.current = [];
        setLogs((current) => {
          const combined = current.concat(batch);
          return combined.length > MAX_LOGS
            ? combined.slice(combined.length - MAX_LOGS)
            : combined;
        });
      });
    }
  }, []);

  useEffect(() => {
    if (lastRoot.current === settings.gameRoot) return;
    lastRoot.current = settings.gameRoot;
    setSelectedVersion("");
    detectedVersionsRef.current = new Set();
    hasScannedVersionsRef.current = false;
  }, [settings.gameRoot]);

  // Automatically select a detected instance. A manual pick is kept until the
  // scan finds a new version; with the setting off the launcher only fills in
  // an empty or stale selection so launching never gets stuck.
  useEffect(() => {
    const ids = new Set(installed.map((version) => version.id));
    const previous = detectedVersionsRef.current;
    const firstScan = !hasScannedVersionsRef.current;
    const newlyDetected = installed
      .filter((version) => !previous.has(version.id))
      .map((version) => version.id);

    if (installed.length === 0) {
      if (selectedVersion && isBedrockVersionId(selectedVersion)) return;
      if (!selectedVersion && manifest) {
        setSelectedVersion(manifest.latest.release);
      }
      return;
    }

    detectedVersionsRef.current = ids;
    hasScannedVersionsRef.current = true;

    // A Bedrock pick is not a Java instance; leave it alone.
    if (selectedVersion && isBedrockVersionId(selectedVersion)) return;

    const selectionValid = Boolean(selectedVersion) && ids.has(selectedVersion);
    if (!settings.autoSelectVersion) {
      if (!selectionValid) setSelectedVersion(installed[0].id);
      return;
    }

    const target = pickAutoVersion(installed, manifest, { prefer: newlyDetected });
    if (!target || target === selectedVersion) return;
    // With auto-selection on, only a fresh detection replaces a valid manual
    // pick; an invalid selection is always repaired.
    if (selectionValid && newlyDetected.length === 0) return;
    setSelectedVersion(target);
    if (!firstScan && newlyDetected.length > 0) {
      pushToast("info", "已自动选择版本", `检测到 ${target}，已设为当前实例。`);
    }
  }, [installed, manifest, selectedVersion, settings.autoSelectVersion, pushToast]);

  // Download-page navigation: starting a download opens the download manager,
  // and finishing it returns to the page the user came from. Switching pages
  // by hand during the download cancels that return trip.
  useEffect(() => {
    viewRef.current = view;
    const navigation = downloadNavigationRef.current;
    if (navigation && !navigation.cancelled && view !== "download-progress") {
      navigation.cancelled = true;
    }
  }, [view]);

  const beginDownloadNavigation = useCallback((taskId: string) => {
    const current = downloadNavigationRef.current;
    if (current && !current.cancelled) {
      current.tasks.add(taskId);
      if (viewRef.current !== "download-progress") setView("download-progress");
      return;
    }
    // Already on the download manager: there is no previous page to return to.
    if (viewRef.current === "download-progress") {
      downloadNavigationRef.current = null;
      return;
    }
    downloadNavigationRef.current = {
      view: viewRef.current,
      cancelled: false,
      tasks: new Set([taskId]),
    };
    setView("download-progress");
  }, []);

  const endDownloadNavigation = useCallback((taskId: string) => {
    const navigation = downloadNavigationRef.current;
    if (!navigation) return;
    navigation.tasks.delete(taskId);
    if (navigation.tasks.size > 0) return;
    // A queued install continues on the download manager; return once the
    // queue has drained instead of bouncing between pages.
    if (queue.pending.read().length > 0) return;
    downloadNavigationRef.current = null;
    if (!navigation.cancelled) setView(navigation.view);
  }, []);

  const abortDownloadNavigation = useCallback(() => {
    downloadNavigationRef.current = null;
  }, []);

  // Wire up backend events through the Cordis event bus in an isolated ForkScope.
  useEffect(() => {
    let progressRaf: number | null = null;
    let queuedProgress: InstallProgress | null = null;
    let queuedFileAdditions: DownloadFileEvent[] = [];
    const queuedCompletedKeys = new Set<string>();

    const flushQueuedProgress = () => {
      progressRaf = null;
      const progress = queuedProgress;
      if (!progress) return;
      queuedProgress = null;

      setInstallProgress(progress);
      setLastInstallProgress(progress);

      const speed = progress.speedBps ?? 0;
      if (speed > 0) {
        if (speed > peakSpeedRef.current) {
          peakSpeedRef.current = speed;
        }
        setPeakSpeedBps((prev) => Math.max(prev, speed));
        setSpeedHistory((prev) => [...prev.slice(-23), speed]);
      }

      const additions = queuedFileAdditions;
      queuedFileAdditions = [];
      const completedSnap = new Set(queuedCompletedKeys);
      queuedCompletedKeys.clear();

      if (additions.length > 0) {
        setFileEvents((prev) =>
          [
            ...additions,
            ...prev.filter(
              (event) =>
                event.status !== "active" ||
                !completedSnap.has(`${event.stage}:${event.detail}`),
            ),
          ].slice(0, MAX_FILE_EVENTS),
        );
      }

      if (progress.stage === "java" || progress.stage === "launch") {
        setLaunchProgress(progress);
      }
    };

    const scope = ctx.plugin({
      name: "app-events",
      apply(subCtx) {
        subCtx.effect(() => () => {
          if (progressRaf !== null) {
            window.cancelAnimationFrame(progressRaf);
            progressRaf = null;
          }
        });

        subCtx.on("installer/end", () => {
          if (progressRaf !== null) window.cancelAnimationFrame(progressRaf);
          progressRaf = null;
          queuedProgress = null;
        });

        subCtx.on("backend/install-progress", (incoming) => {
          const prev = latestProgressRef.current;
          let progress = incoming;
          if (
            prev &&
            prev.versionId === incoming.versionId &&
            incoming.stage !== "done"
          ) {
            const prevPct =
              prev.total > 0 ? Math.round((prev.done / prev.total) * 100) : 0;
            const nextPct =
              incoming.total > 0 ? Math.round((incoming.done / incoming.total) * 100) : 0;
            const clampedDone =
              incoming.total === 100
                ? Math.max(prev.total === 100 ? prev.done : prevPct, nextPct)
                : incoming.done;
            const prevTotalBytes = prev.totalBytes ?? 0;
            const nextTotalBytes = incoming.totalBytes ?? 0;
            const clampedTotalBytes = Math.max(prevTotalBytes, nextTotalBytes);
            const prevDlBytes = prev.downloadedBytes ?? 0;
            const nextDlBytes = incoming.downloadedBytes ?? 0;
            const clampedDlBytes =
              clampedTotalBytes > 0
                ? Math.min(clampedTotalBytes, Math.max(prevDlBytes, nextDlBytes))
                : Math.max(prevDlBytes, nextDlBytes);
            progress = {
              ...incoming,
              done: clampedDone,
              downloadedBytes: clampedDlBytes,
              totalBytes: clampedTotalBytes,
            };
          }
          latestProgressRef.current = progress;
          queuedProgress = progress;

          const speed = progress.speedBps ?? 0;
          const detailKey = `${progress.stage}:${progress.detail}`;
          if (progress.detail && detailKey !== lastDetailRef.current) {
            lastDetailRef.current = detailKey;
            queuedFileAdditions.unshift({
              id: ++fileEventId.current,
              time: timeNow(),
              versionId: progress.versionId,
              stage: progress.stage,
              detail: progress.detail,
              speedBps: speed,
              status: "active",
            });
          }

          if (progress.fileLogs && progress.fileLogs.length > 0) {
            for (let i = 0; i < progress.fileLogs.length; i += 1) {
              const log = progress.fileLogs[i];
              queuedCompletedKeys.add(`${log.stage}:${log.file}`);
              queuedFileAdditions.unshift({
                id: ++fileEventId.current,
                time: timeNow(),
                versionId: progress.versionId,
                stage: log.stage,
                detail: log.file,
                speedBps:
                  log.elapsedMs > 0
                    ? Math.round((log.bytes * 1000) / log.elapsedMs)
                    : 0,
                status: log.status,
                bytes: log.bytes,
                totalBytes: log.totalBytes,
                threads: log.threads,
                elapsedMs: log.elapsedMs,
                error: log.error,
              });
            }
            if (queuedFileAdditions.length > MAX_FILE_EVENTS) {
              queuedFileAdditions.length = MAX_FILE_EVENTS;
            }
          }

          if (progress.stage === "done" || progress.stage === "error") {
            if (progressRaf !== null) {
              window.cancelAnimationFrame(progressRaf);
              progressRaf = null;
            }
            flushQueuedProgress();
          } else if (progressRaf === null) {
            progressRaf = window.requestAnimationFrame(flushQueuedProgress);
          }
        });

        subCtx.on("backend/game-log", (payload) => {
          pushLog(payload.stream, payload.line);
        });

        subCtx.on("game/progress", setLaunchProgress);

        subCtx.on("backend/game-exit", (payload) => {
          if (payload.code !== null && payload.code !== 0) {
            const detail = payload.detail?.trim();
            const logPath = payload.logPath?.trim();
            const extra = [
              detail || null,
              logPath ? `启动日志：${logPath}` : null,
            ]
              .filter(Boolean)
              .join("\n");
            pushToast(
              "error",
              "[GAME_004] 游戏异常退出",
              `进程返回代码 ${payload.code}。${extra ? `\n${extra}` : "查看运行日志定位问题。"}`,
            );
            pushLog(
              "cobble",
              `游戏返回代码 ${payload.code}${logPath ? `，完整日志：${logPath}` : ""}`,
            );
          }
        });

        subCtx.on("backend/multiplayer-install", (state) => {
          applyBackgroundTask(state);
        });

        subCtx.on("backend/content-progress", (payload) => {
          applyContentProgress(payload);
          if (payload.stage === "downloading") {
            beginDownloadNavigation(`content:${payload.id}`);
          } else {
            endDownloadNavigation(`content:${payload.id}`);
          }
        });
      },
    });

    return () => {
      scope.dispose();
    };
  }, [
    applyBackgroundTask,
    applyContentProgress,
    beginDownloadNavigation,
    ctx,
    endDownloadNavigation,
    pushLog,
    pushToast,
  ]);

  const bestJava = useMemo(() => {
    if (settings.javaPath) {
      return javaInstalls.find((java) => java.path === settings.javaPath) ?? null;
    }
    return javaInstalls[0] ?? null;
  }, [javaInstalls, settings.javaPath]);

  const effectiveLaunchSettings = useMemo(
    () => resolveVersionLaunchSettings(settings, versionSettings, selectedVersion),
    [selectedVersion, settings, versionSettings],
  );
  const hasVersionOverride = Boolean(
    selectedVersion && versionSettings[selectedVersion],
  );

  const updateVersionLaunchSettings = useCallback(
    (patch: Partial<VersionLaunchSettings>) => {
      if (!selectedVersion) return;
      setVersionSettings((current) => {
        const base = resolveVersionLaunchSettings(
          settingsRef.current,
          current,
          selectedVersion,
        );
        return {
          ...current,
          [selectedVersion]: { ...base, ...patch },
        };
      });
    },
    [selectedVersion],
  );

  const resetVersionLaunchSettings = useCallback(() => {
    if (!selectedVersion) return;
    setVersionSettings((current) => {
      const next = { ...current };
      delete next[selectedVersion];
      return next;
    });
  }, [selectedVersion]);

  const openVersionSettings = useCallback((versionId: string) => {
    setSelectedVersion(versionId);
    setView("version-settings");
  }, []);

  const handleDeleteVersion = useCallback(
    async (versionId: string, edition: "java" | "bedrock") => {
      try {
        if (edition === "java") {
          await ctx.versions.remove(settings.gameRoot, versionId, edition);
          setVersionSettings((curr) => {
            const next = { ...curr };
            delete next[versionId];
            return next;
          });
          pushToast("success", "已成功删除版本", `Java 版本 ${versionId} 目录已彻底移除。`);
          if (selectedVersion === versionId) {
            setSelectedVersion("");
          }
        } else {
          await ctx.versions.remove(settings.gameRoot, versionId, edition);
          pushToast("success", "已成功删除基岩版核心", `基岩版核心 ${versionId} 目录已彻底移除。`);
          if (selectedBedrockVersion === versionId) {
            setSelectedBedrockVersion("uwp");
          }
        }
      } catch (err) {
        pushToast("error", "删除版本失败", String(err));
      }
    },
    [settings.gameRoot, selectedVersion, selectedBedrockVersion, pushToast, refreshInstalled],
  );

  useCordisEvent("installer/start", (token, progress) => {
    beginDownloadNavigation(token);
    peakSpeedRef.current = 0;
    setPeakSpeedBps(0);
    setSpeedHistory([]);
    setInstallProgress(progress);
    setLastInstallProgress(progress);
    latestProgressRef.current = progress;
    pushLog("cobble", "开始安装 " + progress.versionId);
  });

  useCordisEvent("installer/end", (token, interrupted, selected) => {
    setInstallProgress(null);
    if (selected) {
      setSelectedVersion(selected);
      if (selected.startsWith("bedrock:")) {
        const id = selected.slice(8);
        setSelectedBedrockVersion(id);
        try {
          localStorage.setItem("cobble.selected-bedrock", id);
          localStorage.setItem("cobble.selected-version", selected);
        } catch {}
      }
    }
    if (interrupted) abortDownloadNavigation();
    else endDownloadNavigation(token);
  });

  const scheduleInstall = useCallback((task: InstallTask) => {
    if (!settingsRef.current.gameRoot) {
      pushToast("error", "游戏目录为空", "请先在设置中选择游戏目录。");
      setView("settings");
      return;
    }
    const done = queue.enqueue(task);
    if (!done) {
      pushToast("info", "任务已存在", installLabel(task));
    } else if (queue.pending.read().length) {
      pushToast("info", "已加入安装队列", `${installLabel(task)} 排队第 ${queue.pending.read().length} 位。`);
    }
    return done || undefined;
  }, [queue, pushToast]);

  const handleInstall = useCallback((versionId: string, selection?: LoaderSelection) =>
    scheduleInstall({ edition: "java", versionId, selection }), [scheduleInstall]);

  const handleInstallBedrock = useCallback(async (ver: BedrockVersionItem, apiSource?: string) =>
    scheduleInstall({ edition: "bedrock", versionId: `基岩版 ${ver.version}`, bedrockVersionItem: ver, apiSource }),
    [scheduleInstall]);

  const handlePauseInstall = () => ctx.installer.interrupt();
  const handleCancelInstall = () => ctx.installer.interrupt(true);

  const handleResumeInstall = useCallback(
    async (record: DownloadHistoryRecord) => {
      ctx.downloadHistory.remove(record.id);
      if (record.edition === "bedrock" && record.bedrockVersionItem) {
        void handleInstallBedrock(record.bedrockVersionItem, record.apiSource);
      } else if (record.edition === "bedrock") {
        const rawId = record.versionId
          .replace(/^Minecraft 基岩版 /, "")
          .replace(/^基岩版 /, "")
          .replace(/^bedrock:/, "")
          .trim();
        void handleInstallBedrock(
          {
            id: rawId,
            version: rawId,
            name: record.versionId,
            releaseType: "release",
            downloadUrl: "",
            date: "",
            size: record.totalBytes || 0,
          },
          record.apiSource,
        );
      } else {
        const rawId = record.baseVersionId || record.versionId.replace(/^Minecraft /, "").trim();
        void handleInstall(rawId, record.selection);
      }
    },
    [handleInstall, handleInstallBedrock],
  );

  const handleRemoveQueueItem = useCallback((idx: number) => {
    queue.remove(idx);
    pushToast("info", "已移出队列", "已取消该任务的等待排队。");
  }, [queue, pushToast]);

  const handleRepairVersion = useCallback(
    async (versionId: string) => {
      const root = settingsRef.current.gameRoot;
      if (!root) {
        pushToast("error", "游戏目录为空", "请先在设置中选择游戏目录。");
        return;
      }
      const downloadToken = `repair:${versionId}`;
      beginDownloadNavigation(downloadToken);
      pushToast(
        "info",
        `开始补全 ${versionId}`,
        "正在检查并下载缺失的依赖库、客户端与资源文件…",
      );
      pushLog("cobble", `开始自动补全 ${versionId}…`);
      try {
        const result = await ctx.versions.repair(root, versionId);
        pushToast(
          "success",
          "游戏文件已补全",
          `依赖库 ${result.libraries} 个、资源文件 ${result.assets} 个已就绪，可以启动。`,
        );
        pushLog(
          "cobble",
          `${versionId} 补全完成（依赖库 ${result.libraries}，资源文件 ${result.assets}）。`,
        );
      } catch (error) {
        pushToast("error", `补全 ${versionId} 失败`, String(error));
        pushLog("cobble", `补全 ${versionId} 失败: ${String(error)}`);
      } finally {
        endDownloadNavigation(downloadToken);
      }
    },
    [beginDownloadNavigation, endDownloadNavigation, pushLog, pushToast, refreshInstalled],
  );

  const handleLaunch = useCallback(
    async (versionOverride?: string, options?: { stay?: boolean }) => {
      let versionId = versionOverride ?? selectedVersion;
      if (edition === "bedrock" && !versionOverride && (!versionId || !versionId.includes("bedrock"))) {
        versionId = selectedBedrockVersion ? `bedrock:${selectedBedrockVersion}` : "uwp";
      }
      if (!versionId) {
        pushToast("info", "还没有选择版本", "先从版本选择页安装一个游戏版本。");
        setView("version-select");
        return;
      }
      if (versionOverride) setSelectedVersion(versionOverride);
      if (!options?.stay) setView("version-settings");

      if (runtime.status !== "idle") {
        pushToast("info", "游戏正在运行", "结束当前游戏后再启动另一个实例。");
        return;
      }

      const isBedrock =
        edition === "bedrock" ||
        versionId === "uwp" ||
        versionId === "bedrock-uwp" ||
        versionId.startsWith("bedrock:") ||
        versionId.startsWith("bedrock-") ||
        versionId.includes("基岩版");

      if (isBedrock) {
        try {
          const target =
            versionId === "uwp" || versionId === "bedrock-uwp"
              ? undefined
              : versionId
                  .replace(/^bedrock:/, "")
                  .replace(/^bedrock-/, "")
                  .replace(/^(Minecraft\s*)?基岩版\s*/, "")
                  .trim();
          // 基岩版只认微软登录：LittleSkin 在这里按离线处理。
          const bedrockName = bedrockSignedIn
            ? (msAccount?.name ?? settings.playerName.trim())
            : settings.playerName.trim();
          const msg = await ctx.game.launchBedrock(
            target,
            settingsRef.current.gameRoot,
            bedrockName,
            settingsRef.current.launcherVisibility,
          );
          pushToast("success", "已唤起 Minecraft 基岩版", msg);
          pushLog("cobble", `成功启动 Minecraft 基岩版: ${msg}`);
        } catch (err) {
          pushToast("error", "启动基岩版失败", String(err));
          pushLog("cobble", `启动基岩版失败: ${String(err)}`);
        }
        return;
      }

      if (!installed.some((entry) => entry.id === versionId)) {
        pushToast("info", `${versionId} 尚未安装`, "请先前往下载页面下载游戏文件。");
        setView("download");
        return;
      }
      if (!settingsRef.current.gameRoot) {
        pushToast("error", "游戏目录为空", "请先在设置中选择游戏目录。");
        return;
      }
      if (accountKind !== "offline" && !activeAccount) {
        pushToast("error", "登录已失效", "[AUTH_001] 请重新登录或切换到离线账号");
        setAccountDialogProvider(accountKind);
        setAccountOpen(true);
        return;
      }
      const launchPlayerName = activeAccount ? activeAccount.name : settings.playerName.trim();
      if (!activeAccount && !/^[A-Za-z0-9_]{1,16}$/.test(launchPlayerName)) {
        pushToast("error", "昵称无效", "昵称只能包含字母、数字和下划线，长度 1–16 位。");
        setView("settings");
        return;
      }

      const launchSettings = resolveVersionLaunchSettings(
        settingsRef.current,
        versionSettingsRef.current,
        versionId,
      );

      const effectiveWidth =
        launchSettings.windowSize === "custom" ||
        (launchSettings.windowSize === "default" && launchSettings.resolutionEnabled)
          ? launchSettings.width
          : null;
      const effectiveHeight =
        launchSettings.windowSize === "custom" ||
        (launchSettings.windowSize === "default" && launchSettings.resolutionEnabled)
          ? launchSettings.height
          : null;

      const launchRoot = settingsRef.current.gameRoot;
      const launchRequest = {
        versionId,
        root: launchRoot,
        playerName: launchPlayerName,
        memoryMb: launchSettings.memoryMb,
        javaPath: launchSettings.javaPath?.trim() || settings.javaPath.trim() || null,
        width: effectiveWidth,
        height: effectiveHeight,
        skinType: settings.offlineSkinType,
        customSkinPath: settings.customSkinPath || null,
        customSkinModel: settings.offlineSkinModel || null,
        mojangSkinName: settings.mojangSkinName || null,
        versionIsolation: launchSettings.versionIsolation,
        windowTitle: launchSettings.windowTitle || null,
        customInfo: launchSettings.customInfo || null,
        launcherVisibility: launchSettings.launcherVisibility,
        processPriority: launchSettings.processPriority,
        windowSize: launchSettings.windowSize,
        jvmArgs: launchSettings.jvmArgs || null,
        language: launchSettings.language || null,
        offline: !activeAccount,
        authProvider: accountKind === "offline" ? null : accountKind,
      };

      if (await ctx.game.launch(launchRequest)) void detectJavaForRoot(launchRoot);
    },
    [
      ctx,
      detectJavaForRoot,
      installed,
      pushLog,
      pushToast,
      edition,
      selectedBedrockVersion,
      settings,
      runtime.status,
      selectedVersion,
      accountKind,
      activeAccount,
      bedrockSignedIn,
      msAccount,
    ],
  );

  const handleStop = useCallback(async () => {
    try {
      await ctx.game.stopGame();
    } catch (error) {
      pushToast("error", "无法结束游戏", String(error));
    }
  }, [ctx, pushToast]);

  const openFolder = useCallback(
    async (path: string) => {
      if (!path) {
        pushToast("info", "目录尚未设置", "请先在设置中选择游戏目录。");
        return;
      }
      if (!isDesktop) {
        pushToast("info", "浏览器预览模式", "打开目录在桌面应用中可用。");
        return;
      }
      try {
        await ctx.storage.open(path);
      } catch (error) {
        pushToast("error", "无法打开目录", `${path}\n${String(error)}`);
      }
    },
    [pushToast],
  );

  const updateSettings = useCallback((patch: Partial<LauncherSettings>) => {
    setSettings((current) => ({ ...current, ...patch }));
  }, []);

  // Reset before paint: doing this in an effect let the new page show the old
  // scroll position for a frame, which read as a stutter during navigation.
  useLayoutEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [view]);

  // A single wallpaper layer for the whole window. It has to live outside the
  // scrolling `<main>`: an absolute layer inside a scroll container stays glued
  // to the top of the content, so changing the wallpaper from the settings page
  // (which is scrolled far down) looked like nothing happened.
  const wallpaperStyle = (() => {
    if (settings.backgroundType !== "custom" || !bgDataUrl) return null;
    const alpha = Math.min(1, Math.max(0.05, settings.backgroundOpacity / 100));
    return {
      backgroundImage: `url(${bgDataUrl})`,
      backgroundSize: "cover",
      backgroundPosition: "center",
      backgroundRepeat: "no-repeat",
      filter: settings.backgroundBlur > 0 ? `blur(${settings.backgroundBlur}px)` : undefined,
      opacity: alpha,
      transform: settings.backgroundBlur > 0 ? "scale(1.04)" : undefined,
    } satisfies CSSProperties;
  })();

  return (
    <div className="relative isolate flex h-screen flex-col overflow-hidden bg-background text-foreground">
      {/* Solid backdrop: when the UI surfaces are faded for a wallpaper, this
          keeps the desktop from showing through the window itself. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-20"
        style={{ background: "var(--background-solid)" }}
      />
      {wallpaperStyle ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10"
          style={wallpaperStyle}
        />
      ) : null}
      <TitleBar demo={!isDesktop} title={settings.windowTitle} />
      <div className="grid min-h-0 flex-1 grid-cols-[auto_minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto]">
        <LauncherNavigation
          view={view}
          onNavigate={setView}
          onPrefetch={preloadView}
          playerName={settings.playerName}
          installedCount={installed.length}
          installingVersion={installingVersion}
          javaMajor={bestJava?.major}
          javaPath={settings.javaPath}
          javaDetecting={javaDetecting}
          runtimeStatus={runtime.status}
          launcherVersion={systemInfo?.launcherVersion ?? "index 0.3.2"}
          collapsed={sidebarCollapsed}
          onToggleCollapsed={() => setSidebarCollapsed((current) => !current)}
          skinType={settings.offlineSkinType}
          customSkinPath={settings.customSkinPath}
          mojangSkinName={settings.mojangSkinName}
          signedInName={activeAccount ? activeAccount.name : null}
          skinUrl={
            activeAccount && "skinUrl" in activeAccount ? (activeAccount.skinUrl ?? null) : null
          }
          extensionsEnabled={settings.enableExtensions}
        />

        <div className="min-h-0 overflow-hidden">
          <main
            ref={contentRef}
            className={`relative h-full rounded-l-[var(--md-sys-shape-corner-large)] shadow-[0_0_0_var(--md-sys-shape-corner-large)_var(--card-solid)] ${
              view === "home" ? "overflow-hidden" : "overflow-y-auto"
            }`}
          >
          {/* 3D World Grid Layer */}
          {settings.showWorldGrid ? (
            <div
              aria-hidden="true"
              className="world-grid pointer-events-none absolute inset-0 opacity-40"
            />
          ) : null}
          {view === "home" ? (
            <div key="home" className="view-enter h-full">
              <HomeView
                onPickVersion={handleSelectVersion}
                installed={installed}
                selectedVersion={selectedVersion}
                playerName={settings.playerName}
                onPlayerNameChange={(playerName) => updateSettings({ playerName })}
                runtime={runtime}
                launchProgress={launchProgress}
                onLaunch={() => void handleLaunch(undefined, { stay: true })}
                onStop={() => void handleStop()}
                onOpenVersionSelect={() => setView("version-select")}
                onOpenVersionSettings={() => setView("version-settings")}
                onOpenSettings={() => setView("settings")}
                gameRoot={settings.gameRoot}
                onOpenDownloadBedrock={() => setView("download")}
                onNotify={pushToast}
                edition={edition}
                onEditionChange={handleEditionChange}
                selectedBedrockVersion={selectedBedrockVersion}
                settings={settings}
                onUpdateSettings={updateSettings}
                accountType={accountKind}
                account={activeAccount}
                storedMsAccount={msAccount}
                storedLsAccount={lsAccount}
                onOpenAccount={(provider) => {
                  setAccountDialogProvider(provider);
                  setAccountOpen(true);
                }}
                onSelectAccount={ctx.accounts.select}
              />
            </div>
          ) : (
            <Suspense fallback={<ViewLoading />}>
              <div
                key={view}
                className="view-enter relative mx-auto w-full max-w-[1360px] px-5 py-6 lg:px-8"
              >
              {view === "multiplayer" ? (
                <MultiplayerView
                  gameRoot={settings.gameRoot}
                  onNotify={pushToast}
                  edition={edition}
                  selectedVersion={selectedVersion}
                  versionIsolation={effectiveLaunchSettings.versionIsolation}
                  gameRunning={
                    runtime.status === "running" || Boolean(systemInfo?.gameRunning)
                  }
                  installed={installed}
                  onLaunchVersion={(versionId) => void handleLaunch(versionId)}
                  onRefreshInstalled={() => refreshInstalled()}
                  settings={settings}
                  onOpenSettings={(tab) => {
                    if (tab) setSettingsTab(tab as any);
                    setView("settings");
                  }}
                  onUpdateSettings={updateSettings}
                />
              ) : null}

              {view === "version-select" ? (
                <VersionSelectView
                  manifest={manifest}
                  installed={installed}
                  selectedVersion={selectedVersion}
                  gameRoot={settings.gameRoot}
                  edition={edition}
                  onEditionChange={handleEditionChange}
                  selectedBedrockVersion={selectedBedrockVersion}
                  onSelectBedrockVersion={handleSelectBedrockVersion}
                  onSelect={(versionId) => {
                    // Picking a version is the end of this page: remember the
                    // choice and go straight back to the launcher home where
                    // the big launch button lives.
                    handleSelectVersion(versionId);
                    setView("home");
                  }}
                  onPlay={(versionId) => void handleLaunch(versionId)}
                  onPlayBedrock={(verId) => {
                    void (async () => {
                      try {
                        const target = verId === "uwp" || !verId ? undefined : verId;
                        const msg = await ctx.game.launchBedrock(target, settings.gameRoot);
                        pushToast("success", "已唤起 Minecraft 基岩版", msg);
                      } catch (err) {
                        pushToast("error", "启动基岩版失败", String(err));
                      }
                    })();
                  }}
                  onOpenVersionSettings={openVersionSettings}
                  onOpenFolder={(path) => void openFolder(path)}
                  onOpenLauncherSettings={() => setView("settings")}
                  onOpenDownloadPage={() => setView("download")}
                  onRefreshInstalled={async () => {
                    await refreshInstalled(settings.gameRoot);
                  }}
                  onRepairVersion={handleRepairVersion}
                  onDeleteVersion={handleDeleteVersion}
                  onNotify={pushToast}
                />
              ) : null}

              {view === "download" ? (
                <DownloadCatalogView
                  manifest={manifest}
                  installed={installed}
                  selectedVersion={selectedVersion}
                  gameRoot={settings.gameRoot}
                  versionIsolation={effectiveLaunchSettings.versionIsolation}
                  installingVersion={installingVersion}
                  installProgress={installProgress}
                  lastProgress={lastInstallProgress}
                  downloadThreads={settings.downloadThreads}
                  loading={manifestLoading}
                  error={manifestError}
                  onSelectVersion={(version) => {
                    setInstallTarget(version);
                    setView("version-install");
                  }}
                  onOpenProgress={() => setView("download-progress")}
                  onOpenVersionSelect={() => setView("version-select")}
                  onOpenFolder={(path) => void openFolder(path)}
                  onRefresh={() => void refreshManifest(undefined, true)}
                  onDeleteVersion={handleDeleteVersion}
                  onInstallBedrock={handleInstallBedrock}
                  onNotify={pushToast}
                />
              ) : null}

              {view === "version-install" && installTarget ? (
                <VersionInstallView
                  version={installTarget}
                  installed={installed}
                  installingVersion={installingVersion}
                  downloadThreads={settings.downloadThreads}
                  onBack={() => setView("download")}
                  onConfirmInstall={(versionId, selection) => {
                    void handleInstall(versionId, selection);
                    setView("download-progress");
                  }}
                />
              ) : null}

              {view === "download-progress" ? (
                <DownloadsView
                  manifest={manifest}
                  installed={installed}
                  selectedVersion={selectedVersion}
                  installingVersion={installingVersion}
                  installProgress={installProgress}
                  lastProgress={lastInstallProgress}
                  downloadThreads={settings.downloadThreads}
                  peakSpeedBps={peakSpeedBps}
                  speedHistory={speedHistory}
                  fileEvents={fileEvents}
                  history={downloadHistory}
                  backgroundTasks={backgroundTasks}
                  installQueue={installQueue}
                  gameRoot={settings.gameRoot}
                  onSelectVersion={handleSelectVersion}
                  onChangeThreads={(downloadThreads) =>
                    updateSettings({ downloadThreads })
                  }
                  onInstall={(versionId: string) => void handleInstall(versionId)}
                  onLaunch={(versionId) => void handleLaunch(versionId)}
                  onPauseInstall={() => void handlePauseInstall()}
                  onCancelInstall={() => void handleCancelInstall()}
                  onResumeInstall={(record) => void handleResumeInstall(record)}
                  onRemoveQueueItem={(idx) => handleRemoveQueueItem(idx)}
                  onClearHistory={() => {
                    ctx.downloadHistory.clear();
                    ctx.downloads.clearFinished();
                  }}
                  onRetryBackgroundTask={(id) => void handleRetryBackgroundTask(id)}
                  onDeleteHistoryItem={(id) =>
                    ctx.downloadHistory.remove(id)
                  }
                  onOpenVersionSelect={() => setView("download")}
                  onOpenFolder={(path) => void openFolder(path)}
                  onNotify={pushToast}
                  onRefreshInstalled={async () => {
                    await refreshInstalled(settings.gameRoot);
                  }}
                />
              ) : null}

              {view === "version-settings" ? (
                <VersionSettingsView
                  manifest={manifest}
                  installed={installed}
                  selectedVersion={selectedVersion}
                  edition={edition}
                  onSelectVersion={handleSelectVersion}
                  playerName={settings.playerName}
                  gameRoot={settings.gameRoot}
                  javaInstalls={javaInstalls}
                  javaDetecting={javaDetecting}
                  javaPath={settings.javaPath}
                  runtime={runtime}
                  installProgress={installProgress}
                  installingVersion={installingVersion}
                  launchProgress={launchProgress}
                  logs={logs}
                  launchSettings={effectiveLaunchSettings}
                  hasOverride={hasVersionOverride}
                  onChangeLaunchSettings={updateVersionLaunchSettings}
                  onResetLaunchSettings={resetVersionLaunchSettings}
                  onLaunch={() => void handleLaunch()}
                  onStop={() => void handleStop()}
                  onInstall={(versionId: string) => void handleInstall(versionId)}
                  onOpenVersionSelect={() => setView("version-select")}
                  onOpenFolder={(path) => void openFolder(path)}
                  onRefreshJava={() => void refreshJava()}
                  onClearLogs={() => setLogs([])}
                  onDeleteVersion={(verId) => handleDeleteVersion(verId, "java")}
                  onNotify={pushToast}
                />
              ) : null}

              {view === "extensions" && settings.enableExtensions ? (
                <ExtensionsView />
              ) : null}

              {view === "settings" ? (
                <SettingsView
                  settings={settings}
                  onChange={updateSettings}
                  systemInfo={systemInfo}
                  javaInstalls={javaInstalls}
                  javaDetecting={javaDetecting}
                  onRefreshJava={refreshJava}
                  onOpenFolder={(path) => void openFolder(path)}
                  onNotify={pushToast}
                  initialTab={settingsTab}
                />
              ) : null}
              </div>
            </Suspense>
          )}
          </main>
        </div>
      </div>

      {accountOpen ? (
        <Suspense fallback={null}>
          <AccountDialog
            open={accountOpen}
            onClose={() => {
              setAccountOpen(false);
              setAccountDialogProvider(undefined);
            }}
            msAccount={msAccount}
            lsAccount={lsAccount}
            preferredProvider={accountDialogProvider}
            clientId={settings.msClientId ?? ""}
            onClientIdChange={(msClientId) => updateSettings({ msClientId })}
            littleskinClientId={settings.littleskinClientId ?? ""}
            onLittleskinClientIdChange={(littleskinClientId) =>
              updateSettings({ littleskinClientId })
            }
            onMsSignedIn={ctx.accounts.signedInMs}
            onLsSignedIn={ctx.accounts.signedInLs}
            onMsSignedOut={() => ctx.accounts.signOut("microsoft")}
            onLsSignedOut={() => ctx.accounts.signOut("littleskin")}
            onNotify={pushToast}
          />
        </Suspense>
      ) : null}

      <Toaster position="bottom-right" />
    </div>
  );
}
