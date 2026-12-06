import { invoke, isDesktop } from "./desktop.ts";
import type { UPath } from "./paths.ts";

export type ModLoaderType = "vanilla" | "forge" | "fabric" | "quilt" | "neoforge";

export interface InstanceMeta {
  id: string;
  name: string;
  gameDir: UPath;
  versionId: string;
  loader?: ModLoaderType | string;
  loaderVersion?: string;
  javaPath?: string;
  useHardlink?: boolean;
  createdAt: number;
  lastPlayedAt?: number;
}

export interface CreateInstanceRequest {
  name: string;
  versionId: string;
  loader?: ModLoaderType | string;
  loaderVersion?: string;
  gameDir?: string;
  javaPath?: string;
  useHardlink?: boolean;
}

export interface BackupResult {
  archivePath: string;
  kind: string;
  fileCount: number;
}

export interface RestoreResult {
  kind: string;
  restoredFiles: number;
  mergedInstances: number;
}

export interface MigrationResult {
  oldRoot: string;
  newRoot: string;
  copiedFiles: number;
}

export async function listInstances(root?: string): Promise<InstanceMeta[]> {
  if (!isDesktop) return [];
  return invoke<InstanceMeta[]>("list_instances", { root: root || undefined });
}

export async function createInstance(
  request: CreateInstanceRequest,
  root?: string,
): Promise<InstanceMeta> {
  return invoke<InstanceMeta>("create_instance", {
    root: root || undefined,
    request,
  });
}

export async function renameInstance(
  id: string,
  newName: string,
  root?: string,
): Promise<InstanceMeta> {
  return invoke<InstanceMeta>("rename_instance", {
    root: root || undefined,
    id,
    newName,
  });
}

export async function deleteInstance(id: string, root?: string): Promise<void> {
  await invoke<void>("delete_instance", {
    root: root || undefined,
    id,
  });
}

export async function setInstanceGameDir(
  id: string,
  gameDir: string,
  root?: string,
): Promise<InstanceMeta> {
  return invoke<InstanceMeta>("set_instance_game_dir", {
    root: root || undefined,
    id,
    gameDir,
  });
}

export async function exportInstance(
  id: string,
  destZip: string,
  root?: string,
): Promise<BackupResult> {
  return invoke<BackupResult>("export_instance", {
    root: root || undefined,
    id,
    destZip,
  });
}

export async function importInstance(
  srcZip: string,
  name?: string,
  root?: string,
): Promise<InstanceMeta> {
  return invoke<InstanceMeta>("import_instance", {
    root: root || undefined,
    srcZip,
    name: name || undefined,
  });
}

export async function backupLauncher(destZip: string): Promise<BackupResult> {
  return invoke<BackupResult>("backup_launcher", { destZip });
}

export async function backupInstance(
  id: string,
  destZip: string,
  root?: string,
): Promise<BackupResult> {
  return invoke<BackupResult>("backup_instance", {
    root: root || undefined,
    id,
    destZip,
  });
}

export async function backupAll(
  destZip: string,
  includeShared = false,
  root?: string,
): Promise<BackupResult> {
  return invoke<BackupResult>("backup_all", {
    root: root || undefined,
    destZip,
    includeShared,
  });
}

export async function restoreBackup(
  srcZip: string,
  root?: string,
): Promise<RestoreResult> {
  return invoke<RestoreResult>("restore_backup", {
    root: root || undefined,
    srcZip,
  });
}

export async function migrateGameData(
  newRoot: string,
  oldRoot?: string,
): Promise<MigrationResult> {
  return invoke<MigrationResult>("migrate_game_data", {
    oldRoot: oldRoot || undefined,
    newRoot,
  });
}
