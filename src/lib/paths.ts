import { invoke, isDesktop } from "./desktop.ts";

/** Unified path string always using `/` separators. */
export type UPath = string;

export function normalizeUPath(raw: string): UPath {
  return raw.replace(/\\/g, "/");
}

export interface PathsInfo {
  launcherRoot: UPath;
  launcherData: UPath;
  launcherConfig: UPath;
  launcherLogs: UPath;
  launcherCache: UPath;
  accountsFile: UPath;
  instancesFile: UPath;
  gameDataRoot: UPath;
  sharedAssets: UPath;
  sharedLibraries: UPath;
  sharedVersions: UPath;
  instancesDir: UPath;
  sandbox?: string | null;
}

export interface ExternalGameDirProbe {
  path: UPath;
  exists: boolean;
  isMinecraftDir: boolean;
  hasVersions: boolean;
  hasMods: boolean;
  hasSaves: boolean;
  hasLauncherProfiles: boolean;
  isUnsafe: boolean;
}

export async function getPathsInfo(configuredRoot?: string): Promise<PathsInfo | null> {
  if (!isDesktop) return null;
  return invoke<PathsInfo>("get_paths_info", {
    configuredRoot: configuredRoot || undefined,
  });
}

export async function openDataDir(path: string): Promise<void> {
  if (!isDesktop) return;
  await invoke<void>("open_data_dir", { path });
}

export interface DirectoryPermissionReport {
  path: UPath;
  exists: boolean;
  readable: boolean;
  writable: boolean;
  isUnsafeSystemDir: boolean;
  reason?: string | null;
}

export async function detectExternalGameDir(path: string): Promise<ExternalGameDirProbe | null> {
  if (!isDesktop) return null;
  return invoke<ExternalGameDirProbe>("detect_external_game_dir", { path });
}

export async function checkDirPermissions(path: string): Promise<DirectoryPermissionReport | null> {
  if (!isDesktop) return null;
  return invoke<DirectoryPermissionReport>("check_dir_permissions", { path });
}
