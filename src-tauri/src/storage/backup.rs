//! `BackupService`, `RestoreService`, `MigrationService`, and `InstanceExporter`.

use super::atomic::read_json_opt;
use super::config::ConfigStore;
use super::instances::{
    INSTANCES_SCHEMA_VERSION, InstanceManager, InstanceMeta, InstancesRegistry,
    generate_instance_id,
};
use super::paths::{
    PathService, is_unsafe_system_dir, normalize_upath, shared_versions_dir, to_native_path,
};
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};

pub const BACKUP_MANIFEST_VERSION: u32 = 1;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupManifest {
    pub schema_version: u32,
    pub kind: String, // "launcher" | "instance" | "all" | "instance_export"
    pub created_at: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub instance_id: Option<String>,
    #[serde(default)]
    pub include_shared: bool,
    #[serde(default)]
    pub entries: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupResult {
    pub archive_path: String,
    pub kind: String,
    pub file_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoreResult {
    pub kind: String,
    pub restored_files: usize,
    pub merged_instances: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MigrationResult {
    pub old_root: String,
    pub new_root: String,
    pub copied_files: usize,
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

fn add_dir_to_zip(
    zip: &mut ZipWriter<File>,
    src_dir: &Path,
    prefix: &str,
    exclude_top_dirs: &[&str],
    entries: &mut Vec<String>,
) -> Result<(), String> {
    if !src_dir.is_dir() {
        return Ok(());
    }
    let options = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
    let mut stack = vec![(src_dir.to_path_buf(), prefix.to_string(), true)];

    while let Some((dir, rel_prefix, is_top)) = stack.pop() {
        let read_dir = fs::read_dir(&dir)
            .map_err(|e| format!("读取目录 {} 失败: {e}", dir.display()))?;
        for entry in read_dir.flatten() {
            let path = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            if is_top && exclude_top_dirs.iter().any(|ex| *ex == name) {
                continue;
            }
            let archive_rel = if rel_prefix.is_empty() {
                name.clone()
            } else {
                format!("{rel_prefix}/{name}")
            };
            if path.is_dir() {
                stack.push((path, archive_rel, false));
            } else if path.is_file() {
                zip.start_file(&archive_rel, options)
                    .map_err(|e| format!("写入压缩包条目 {archive_rel} 失败: {e}"))?;
                let mut f = File::open(&path)
                    .map_err(|e| format!("打开文件 {} 失败: {e}", path.display()))?;
                std::io::copy(&mut f, zip)
                    .map_err(|e| format!("压缩文件 {} 失败: {e}", path.display()))?;
                entries.push(archive_rel);
            }
        }
    }
    Ok(())
}

fn write_manifest(zip: &mut ZipWriter<File>, manifest: &BackupManifest) -> Result<(), String> {
    let options = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
    zip.start_file("manifest.json", options)
        .map_err(|e| format!("写入 manifest.json 失败: {e}"))?;
    let json = serde_json::to_string_pretty(manifest)
        .map_err(|e| format!("序列化 manifest.json 失败: {e}"))?;
    zip.write_all(json.as_bytes())
        .map_err(|e| format!("写入 manifest.json 内容失败: {e}"))?;
    Ok(())
}

pub struct BackupService;

impl BackupService {
    /// Backs up `launcher-data/` (excluding `cache/`, `logs/`, `web/`, `crashes/`).
    pub fn backup_launcher(paths: &PathService, dest_zip: &Path) -> Result<BackupResult, String> {
        if let Some(parent) = dest_zip.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("创建目标目录失败: {e}"))?;
        }
        let file = File::create(dest_zip)
            .map_err(|e| format!("创建备份文件 {} 失败: {e}", dest_zip.display()))?;
        let mut zip = ZipWriter::new(file);
        let mut entries = Vec::new();
        add_dir_to_zip(
            &mut zip,
            paths.launcher_data(),
            "launcher-data",
            &["cache", "logs", "web", "crashes"],
            &mut entries,
        )?;
        let count = entries.len();
        write_manifest(
            &mut zip,
            &BackupManifest {
                schema_version: BACKUP_MANIFEST_VERSION,
                kind: "launcher".to_string(),
                created_at: now_secs(),
                instance_id: None,
                include_shared: false,
                entries,
            },
        )?;
        zip.finish().map_err(|e| format!("完成压缩包失败: {e}"))?;
        Ok(BackupResult {
            archive_path: normalize_upath(dest_zip),
            kind: "launcher".to_string(),
            file_count: count,
        })
    }

    /// Backs up a single instance directory `instances/<id>/`.
    pub fn backup_instance(
        paths: &PathService,
        game_root: &Path,
        instance_id: &str,
        dest_zip: &Path,
    ) -> Result<BackupResult, String> {
        let mgr = InstanceManager::new(paths, game_root.to_path_buf());
        let inst = mgr
            .get_instance(instance_id)?
            .ok_or_else(|| "找不到要备份的实例".to_string())?;
        let physical = mgr.resolve_game_dir(&inst);
        if !physical.is_dir() {
            return Err("实例目录不存在".to_string());
        }
        if let Some(parent) = dest_zip.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("创建目标目录失败: {e}"))?;
        }
        let file = File::create(dest_zip)
            .map_err(|e| format!("创建备份文件 {} 失败: {e}", dest_zip.display()))?;
        let mut zip = ZipWriter::new(file);
        let mut entries = Vec::new();
        add_dir_to_zip(
            &mut zip,
            &physical,
            &format!("instances/{instance_id}"),
            &[],
            &mut entries,
        )?;
        let count = entries.len();
        write_manifest(
            &mut zip,
            &BackupManifest {
                schema_version: BACKUP_MANIFEST_VERSION,
                kind: "instance".to_string(),
                created_at: now_secs(),
                instance_id: Some(instance_id.to_string()),
                include_shared: false,
                entries,
            },
        )?;
        zip.finish().map_err(|e| format!("完成压缩包失败: {e}"))?;
        Ok(BackupResult {
            archive_path: normalize_upath(dest_zip),
            kind: "instance".to_string(),
            file_count: count,
        })
    }

    /// Backs up `launcher-data/` + `instances/` (and optionally `shared/`).
    pub fn backup_all(
        paths: &PathService,
        game_root: &Path,
        dest_zip: &Path,
        include_shared: bool,
    ) -> Result<BackupResult, String> {
        if let Some(parent) = dest_zip.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("创建目标目录失败: {e}"))?;
        }
        let file = File::create(dest_zip)
            .map_err(|e| format!("创建备份文件 {} 失败: {e}", dest_zip.display()))?;
        let mut zip = ZipWriter::new(file);
        let mut entries = Vec::new();
        add_dir_to_zip(
            &mut zip,
            paths.launcher_data(),
            "launcher-data",
            &["cache", "logs", "web", "crashes"],
            &mut entries,
        )?;
        add_dir_to_zip(
            &mut zip,
            &paths.instances_dir(game_root),
            "game-data/instances",
            &[],
            &mut entries,
        )?;
        if include_shared {
            add_dir_to_zip(
                &mut zip,
                &paths.shared_dir(game_root),
                "game-data/shared",
                &[],
                &mut entries,
            )?;
        }
        let count = entries.len();
        write_manifest(
            &mut zip,
            &BackupManifest {
                schema_version: BACKUP_MANIFEST_VERSION,
                kind: "all".to_string(),
                created_at: now_secs(),
                instance_id: None,
                include_shared,
                entries,
            },
        )?;
        zip.finish().map_err(|e| format!("完成压缩包失败: {e}"))?;
        Ok(BackupResult {
            archive_path: normalize_upath(dest_zip),
            kind: "all".to_string(),
            file_count: count,
        })
    }
}

pub struct RestoreService;

impl RestoreService {
    /// Validates `manifest.json`, extracts backup contents, and merges `instances.json`.
    pub fn restore_backup(
        paths: &PathService,
        game_root: &Path,
        src_zip: &Path,
    ) -> Result<RestoreResult, String> {
        let file = File::open(src_zip)
            .map_err(|e| format!("无法打开备份文件 {}: {e}", src_zip.display()))?;
        let mut archive =
            ZipArchive::new(file).map_err(|e| format!("无效的备份压缩包: {e}"))?;

        let manifest: BackupManifest = {
            let mut mf = archive
                .by_name("manifest.json")
                .map_err(|_| "备份包缺少 manifest.json，无法恢复".to_string())?;
            let mut raw = String::new();
            mf.read_to_string(&mut raw)
                .map_err(|e| format!("读取 manifest.json 失败: {e}"))?;
            serde_json::from_str(&raw)
                .map_err(|e| format!("解析 manifest.json 失败: {e}"))?
        };
        if manifest.schema_version == 0 {
            return Err("不支持的备份版本".to_string());
        }

        let mut restored_files = 0usize;
        let mut incoming_registry: Option<InstancesRegistry> = None;

        for idx in 0..archive.len() {
            let mut entry = archive
                .by_index(idx)
                .map_err(|e| format!("读取备份条目失败: {e}"))?;
            let name = entry.name().replace('\\', "/");
            if entry.is_dir() || name == "manifest.json" || name.contains("..") {
                continue;
            }

            if name == "launcher-data/instances.json" {
                let mut raw = String::new();
                entry
                    .read_to_string(&mut raw)
                    .map_err(|e| format!("读取备份 instances.json 失败: {e}"))?;
                incoming_registry = serde_json::from_str(&raw).ok();
                continue;
            }

            let target: Option<PathBuf> = if let Some(rel) = name.strip_prefix("launcher-data/") {
                Some(paths.launcher_data().join(to_native_path(rel)))
            } else if let Some(rel) = name.strip_prefix("game-data/instances/") {
                Some(paths.instances_dir(game_root).join(to_native_path(rel)))
            } else if let Some(rel) = name.strip_prefix("game-data/shared/") {
                Some(paths.shared_dir(game_root).join(to_native_path(rel)))
            } else if let Some(rel) = name.strip_prefix("instances/") {
                Some(paths.instances_dir(game_root).join(to_native_path(rel)))
            } else {
                None
            };

            if let Some(dest) = target {
                if let Some(parent) = dest.parent() {
                    fs::create_dir_all(parent)
                        .map_err(|e| format!("创建恢复目录 {} 失败: {e}", parent.display()))?;
                }
                let mut out = File::create(&dest)
                    .map_err(|e| format!("写入恢复文件 {} 失败: {e}", dest.display()))?;
                std::io::copy(&mut entry, &mut out)
                    .map_err(|e| format!("解压恢复文件 {} 失败: {e}", dest.display()))?;
                restored_files += 1;
            }
        }

        let mut merged_instances = 0usize;
        if let Some(incoming) = incoming_registry {
            let mut current: InstancesRegistry =
                read_json_opt(&paths.instances_file())?.unwrap_or_default();
            for item in incoming.instances {
                if !current.instances.iter().any(|existing| existing.id == item.id) {
                    current.instances.push(item);
                    merged_instances += 1;
                }
            }
            current.schema_version = INSTANCES_SCHEMA_VERSION;
            super::atomic::write_json_atomic(&paths.instances_file(), &current)?;
        }

        Ok(RestoreResult {
            kind: manifest.kind,
            restored_files,
            merged_instances,
        })
    }
}

pub struct MigrationService;

impl MigrationService {
    /// Migrates `game-data/` to `new_root` (copy-then-delete for cross-disk safety),
    /// and updates `settings.json`'s `gameDataRoot`.
    pub fn migrate_game_data(
        paths: &PathService,
        old_root: &Path,
        new_root: &Path,
        game_running: bool,
    ) -> Result<MigrationResult, String> {
        if game_running {
            return Err("游戏正在运行中，请先关闭游戏后再迁移数据目录".to_string());
        }
        if is_unsafe_system_dir(new_root) {
            return Err("禁止迁移到系统关键目录".to_string());
        }
        if old_root == new_root {
            return Err("目标目录与当前游戏数据目录相同".to_string());
        }
        if new_root.starts_with(old_root) {
            return Err("目标目录不能位于当前游戏数据目录内部".to_string());
        }

        paths.ensure_game_data_skeleton(new_root)?;
        let copied_files = copy_dir_recursive(old_root, new_root)?;

        // Update settings.json first before removing old files
        let cfg_store = ConfigStore::new(paths);
        cfg_store.set_game_data_root(&normalize_upath(new_root))?;

        // Remove old directory contents safely
        if old_root.is_dir() && !is_unsafe_system_dir(old_root) {
            let _ = super::permissions::safe_remove_dir_all(old_root);
        }

        Ok(MigrationResult {
            old_root: normalize_upath(old_root),
            new_root: normalize_upath(new_root),
            copied_files,
        })
    }
}

pub struct InstanceExporter;

impl InstanceExporter {
    /// Exports an instance + its version JSON/JAR from `shared/versions/<versionId>`
    /// into a standalone zip package (Strategy C).
    pub fn export_instance(
        paths: &PathService,
        game_root: &Path,
        instance_id: &str,
        dest_zip: &Path,
    ) -> Result<BackupResult, String> {
        let mgr = InstanceManager::new(paths, game_root.to_path_buf());
        let inst = mgr
            .get_instance(instance_id)?
            .ok_or_else(|| "找不到要导出的实例".to_string())?;
        let physical = mgr.resolve_game_dir(&inst);
        if !physical.is_dir() {
            return Err("实例目录不存在".to_string());
        }
        if let Some(parent) = dest_zip.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("创建目标目录失败: {e}"))?;
        }

        let file = File::create(dest_zip)
            .map_err(|e| format!("创建导出包 {} 失败: {e}", dest_zip.display()))?;
        let mut zip = ZipWriter::new(file);
        let mut entries = Vec::new();
        add_dir_to_zip(&mut zip, &physical, "instance", &[], &mut entries)?;

        let ver_dir = shared_versions_dir(game_root).join(&inst.version_id);
        if ver_dir.is_dir() {
            add_dir_to_zip(
                &mut zip,
                &ver_dir,
                &format!("shared/versions/{}", inst.version_id),
                &[],
                &mut entries,
            )?;
        }

        let count = entries.len();
        write_manifest(
            &mut zip,
            &BackupManifest {
                schema_version: BACKUP_MANIFEST_VERSION,
                kind: "instance_export".to_string(),
                created_at: now_secs(),
                instance_id: Some(instance_id.to_string()),
                include_shared: false,
                entries,
            },
        )?;
        zip.finish().map_err(|e| format!("完成导出包失败: {e}"))?;

        Ok(BackupResult {
            archive_path: normalize_upath(dest_zip),
            kind: "instance_export".to_string(),
            file_count: count,
        })
    }

    /// Imports an exported instance package and assigns a brand-new UUID to avoid conflicts.
    pub fn import_instance(
        paths: &PathService,
        game_root: &Path,
        src_zip: &Path,
        custom_name: Option<&str>,
    ) -> Result<InstanceMeta, String> {
        let file = File::open(src_zip)
            .map_err(|e| format!("无法打开导入包 {}: {e}", src_zip.display()))?;
        let mut archive =
            ZipArchive::new(file).map_err(|e| format!("无效的实例导入包: {e}"))?;

        let new_id = generate_instance_id();
        let new_dir = paths.instance_dir(game_root, &new_id);
        super::instances::create_instance_skeleton(&new_dir)?;

        let mut imported_meta: Option<InstanceMeta> = None;

        for idx in 0..archive.len() {
            let mut entry = archive
                .by_index(idx)
                .map_err(|e| format!("读取导入包条目失败: {e}"))?;
            let name = entry.name().replace('\\', "/");
            if entry.is_dir() || name == "manifest.json" || name.contains("..") {
                continue;
            }

            if name == "instance/instance.json" {
                let mut raw = String::new();
                if entry.read_to_string(&mut raw).is_ok() {
                    imported_meta = serde_json::from_str(&raw).ok();
                }
                continue;
            }

            let dest = if let Some(rel) = name.strip_prefix("instance/") {
                Some(new_dir.join(to_native_path(rel)))
            } else if let Some(rel) = name.strip_prefix("shared/versions/") {
                let target = shared_versions_dir(game_root).join(to_native_path(rel));
                if target.exists() { None } else { Some(target) }
            } else {
                None
            };

            if let Some(target_path) = dest {
                if let Some(parent) = target_path.parent() {
                    let _ = fs::create_dir_all(parent);
                }
                if let Ok(mut out) = File::create(&target_path) {
                    let _ = std::io::copy(&mut entry, &mut out);
                }
            }
        }

        let mut meta = imported_meta.unwrap_or(InstanceMeta {
            id: new_id.clone(),
            name: "Imported Instance".to_string(),
            game_dir: format!("instances/{new_id}"),
            version_id: "unknown".to_string(),
            loader: None,
            loader_version: None,
            java_path: None,
            use_hardlink: None,
            created_at: now_secs(),
            last_played_at: None,
            deleted: None,
        });

        meta.id = new_id.clone();
        meta.game_dir = format!("instances/{new_id}");
        if let Some(n) = custom_name.map(str::trim).filter(|s| !s.is_empty()) {
            meta.name = n.to_string();
        }
        meta.created_at = now_secs();
        meta.deleted = None;

        super::atomic::write_json_atomic(&new_dir.join("instance.json"), &meta)?;

        let mut reg: InstancesRegistry =
            read_json_opt(&paths.instances_file())?.unwrap_or_default();
        reg.schema_version = INSTANCES_SCHEMA_VERSION;
        reg.instances.push(meta.clone());
        super::atomic::write_json_atomic(&paths.instances_file(), &reg)?;

        Ok(meta)
    }
}

fn copy_dir_recursive(src: &Path, dst: &Path) -> Result<usize, String> {
    if !src.is_dir() {
        return Ok(0);
    }
    let mut count = 0usize;
    let mut stack = vec![(src.to_path_buf(), dst.to_path_buf())];
    while let Some((cur_src, cur_dst)) = stack.pop() {
        fs::create_dir_all(&cur_dst)
            .map_err(|e| format!("创建目录 {} 失败: {e}", cur_dst.display()))?;
        let entries = fs::read_dir(&cur_src)
            .map_err(|e| format!("读取目录 {} 失败: {e}", cur_src.display()))?;
        for entry in entries.flatten() {
            let sp = entry.path();
            let dp = cur_dst.join(entry.file_name());
            if sp.is_dir() {
                stack.push((sp, dp));
            } else if sp.is_file() {
                fs::copy(&sp, &dp)
                    .map_err(|e| format!("复制 {} -> {} 失败: {e}", sp.display(), dp.display()))?;
                count += 1;
            }
        }
    }
    Ok(count)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::storage::instances::CreateInstanceRequest;

    #[test]
    fn backup_and_restore_roundtrip() {
        let base = crate::storage::test_tmp_dir("bkp");
        let paths = PathService::with_roots(
            base.clone(),
            base.join("launcher-data"),
            base.join("game-data"),
        );
        let game_root = base.join("game-data");
        paths.ensure_launcher_skeleton().unwrap();
        paths.ensure_game_data_skeleton(&game_root).unwrap();

        let mgr = InstanceManager::new(&paths, game_root.clone());
        let inst = mgr
            .create_instance(CreateInstanceRequest {
                name: "Backup Test".to_string(),
                version_id: "1.20.1".to_string(),
                loader: None,
                loader_version: None,
                game_dir: None,
                java_path: None,
                use_hardlink: None,
            })
            .unwrap();
        fs::write(
            mgr.resolve_game_dir(&inst).join("options.txt"),
            b"lang:zh_cn\n",
        )
        .unwrap();

        let zip_path = base.join("backup-all.zip");
        let bkp = BackupService::backup_all(&paths, &game_root, &zip_path, false).unwrap();
        assert!(bkp.file_count > 0);

        // Wipe instances and restore
        fs::remove_dir_all(paths.instances_dir(&game_root)).unwrap();
        fs::remove_file(paths.instances_file()).unwrap();

        let restored = RestoreService::restore_backup(&paths, &game_root, &zip_path).unwrap();
        assert_eq!(restored.merged_instances, 1);
        assert!(mgr.get_instance(&inst.id).unwrap().is_some());

        let _ = fs::remove_dir_all(&base);
    }
}
