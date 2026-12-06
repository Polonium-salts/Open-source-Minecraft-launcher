import type {
  ContentDownloadProgress,
  GameExitPayload,
  GameLogPayload,
  GameStatus,
  InstallProgress,
  LauncherSettings,
  MultiplayerInstallState,
} from "../lib/types";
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
    settings: SettingsService;
    theme: ThemeService;
    backend: BackendService;
    notify: NotifyService;
    extensions: ExtensionService;
  }

  interface Events<C> {
    "settings/change"(next: LauncherSettings, prev: LauncherSettings): void;
    "backend/install-progress"(payload: InstallProgress): void;
    "backend/game-log"(payload: GameLogPayload): void;
    "backend/game-status"(status: GameStatus): void;
    "backend/game-exit"(payload: GameExitPayload): void;
    "backend/multiplayer-install"(state: MultiplayerInstallState): void;
    "backend/content-progress"(payload: ContentDownloadProgress): void;
    "game/launch"(status: GameStatus): void;
    "game/exit"(payload: GameExitPayload): void;
    "notify"(payload: NotifyPayload): void;
  }
}
