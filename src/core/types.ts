import type { StorageService } from "./services/storage.ts";
import type { VersionService } from "./services/versions.ts";
import type { HistoryService } from "./services/history.ts";
import type { InstallerService } from "./services/installer.ts";
import type { MultiplayerService } from "./services/multiplayer.ts";
import type { InstallQueueService } from "./services/installQueue.ts";
import type { LibraryService } from "./services/library.ts";
import type {
  ContentDownloadProgress,
  GameExitPayload,
  GameLogPayload,
  GameStatus,
  InstallProgress,
  LauncherSettings,
  MultiplayerInstallState,
} from "../lib/types";
import type { LauncherEventMap } from "../lib/backend.ts";
import type { AccountService } from "./services/accounts.ts";
import type { DownloadService } from "./services/downloads.ts";
import type { GameService } from "./services/game.ts";
import type { SettingsService } from "./services/settings";
import type { ThemeService } from "./services/theme";
import type { BackendService } from "./services/backend";
import type { NotifyService } from "./services/notify";
import type { ExtensionService } from "./services/extensions";

export type NotifyTone = "info" | "success" | "warning" | "error";

export interface NotifyPayload {
  tone: NotifyTone;
  title: string;
  description?: string;
}

declare module "@cordisjs/core" {
  interface Context {
    installer: InstallerService;
    downloadHistory: HistoryService;
    versions: VersionService;
    storage: StorageService;
    accounts: AccountService;
    installQueue: InstallQueueService;
    multiplayer: MultiplayerService;
    downloads: DownloadService;
    game: GameService;
    library: LibraryService;
    settings: SettingsService;
    theme: ThemeService;
    backend: BackendService;
    notify: NotifyService;
    extensions: ExtensionService;
  }

  interface Events<C> {
    "versions/removed"(root: string, id: string, edition: "java" | "bedrock"): void;
    "installer/start"(token: string, progress: InstallProgress): void;
    "installer/end"(token: string, interrupted: boolean, selected?: string): void;
    "settings/change"(next: LauncherSettings, prev: LauncherSettings): void;
    "backend/install-progress"(payload: InstallProgress): void;
    "backend/game-log"(payload: GameLogPayload): void;
    "backend/game-status"(status: GameStatus): void;
    "backend/game-exit"(payload: GameExitPayload): void;
    "backend/multiplayer-install"(state: MultiplayerInstallState): void;
    "backend/content-progress"(payload: ContentDownloadProgress): void;
    "backend/multiplayer-status"(payload: LauncherEventMap["multiplayer:status"]): void;
    "backend/multiplayer-log"(payload: LauncherEventMap["multiplayer:log"]): void;
    "backend/multiplayer-clone"(payload: LauncherEventMap["multiplayer:clone"]): void;
    "backend/update-progress"(payload: LauncherEventMap["update:progress"]): void;
    "game/progress"(payload: InstallProgress | null): void;
    "game/repaired"(root: string): void;
    "game/launch"(status: GameStatus): void;
    "game/exit"(payload: GameExitPayload): void;
    "notify"(payload: NotifyPayload): void;
  }
}
