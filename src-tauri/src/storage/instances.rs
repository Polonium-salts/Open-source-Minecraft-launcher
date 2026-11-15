//! `InstanceManager` (`launcher-data/instances.json` + `instances/<id>/instance.json`).

use super::atomic::{read_json_opt, write_json_atomic};
use super::paths::{
    PathService, UPath, is_unsafe_system_dir, normalize_upath, to_native_path,
};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

pub const INSTANCES_SCHEMA_VERSION: u32 = 1;

const INSTANCE_SKELETON_DIRS: &[&str] = &[
    "saves",
    "mods",
    "config",
    "resourcepacks",
    "shaderpacks",
    "screenshots",
    "logs",
];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct InstanceMeta {
    pub id: String,
    pub name: String,
    pub game_dir: UPath,
    pub version_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub loader: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub loader_version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub java_path: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub use_hardlink: Option<bool>,
    pub created_at: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_played_at: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub deleted: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstancesRegistry {
    #[serde(default = "default_schema_version")]
    pub schema_version: u32,
    #[serde(default)]
    pub instances: Vec<InstanceMeta>,
}

fn default_schema_version() -> u32 {
    INSTANCES_SCHEMA_VERSION
}

impl Default for InstancesRegistry {
    fn default() -> Self {
        Self {
            schema_version: INSTANCES_SCHEMA_VERSION,
            instances: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateInstanceRequest {
    pub name: String,
    pub version_id: String,
    #[serde(default)]
    pub loader: Option<String>,
    #[serde(default)]
    pub loader_version: Option<String>,
    #[serde(default)]
    pub game_dir: Option<String>,
    #[serde(default)]
    pub java_path: Option<String>,
    #[serde(default)]
    pub use_hardlink: Option<bool>,
}

static ID_SEQ: AtomicU64 = AtomicU64::new(1);

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

/// Generates a lowercase UUID-v4-shaped immutable instance ID (safe across all filesystems).
pub fn generate_instance_id() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let seq = ID_SEQ.fetch_add(1, Ordering::Relaxed) as u128;
    let pid = std::process::id() as u128;
    let mixed = nanos ^ (seq << 48) ^ (pid << 16);
    let a = ((mixed >> 96) as u32) ^ (seq as u32);
    let b = ((mixed >> 80) as u16) ^ (pid as u16);
    let c = (((mixed >> 64) as u16) & 0x0fff) | 0x4000;
    let d = (((mixed >> 48) as u16) & 0x3fff) | 0x8000;
    let e = (mixed as u64) & 0xffff_ffff_ffff;
    format!("{a:08x}-{b:04x}-{c:04x}-{d:04x}-{e:012x}")
}

pub struct InstanceManager {
    registry_path: PathBuf,
    game_root: PathBuf,
}

impl InstanceManager {
    pub fn new(paths: &PathService, game_root: PathBuf) -> Self {
        Self {
            registry_path: paths.instances_file(),
            game_root,
        }
    }

    pub fn from_paths(registry_path: PathBuf, game_root: PathBuf) -> Self {
        Self {
            registry_path,
            game_root,
        }
    }

    fn load_registry(&self) -> Result<InstancesRegistry, String> {
        Ok(read_json_opt::<InstancesRegistry>(&self.registry_path)?.unwrap_or_default())
    }

    fn save_registry(&self, reg: &InstancesRegistry) -> Result<(), String> {
        write_json_atomic(&self.registry_path, reg)
    }

    fn default_instance_dir(&self, id: &str) -> PathBuf {
        self.game_root.join("instances").join(id)
    }

    /// Resolves an instance's `gameDir` (relative `instances/<id>` or absolute `UPath`)
    /// to a native `PathBuf`.
    pub fn resolve_game_dir(&self, meta: &InstanceMeta) -> PathBuf {
        let p = to_native_path(&meta.game_dir);
        if p.is_absolute() {
            p
        } else {
            self.game_root.join(p)
        }
    }

    pub fn list_instances(&self) -> Result<Vec<InstanceMeta>, String> {
        let reg = self.load_registry()?;
        Ok(reg
            .instances
            .into_iter()
            .filter(|i| !i.deleted.unwrap_or(false))
            .collect())
    }

    pub fn get_instance(&self, id: &str) -> Result<Option<InstanceMeta>, String> {
        let reg = self.load_registry()?;
        Ok(reg
            .instances
            .into_iter()
            .find(|i| i.id == id && !i.deleted.unwrap_or(false)))
    }

    /// Finds an active instance by `id` or `version_id` and returns its resolved `gameDir`.
    pub fn resolve_game_dir_for(&self, id_or_version: &str) -> Option<PathBuf> {
        let reg = self.load_registry().ok()?;
        let found = reg.instances.into_iter().find(|i| {
            !i.deleted.unwrap_or(false) && (i.id == id_or_version || i.version_id == id_or_version)
        })?;
        Some(self.resolve_game_dir(&found))
    }

    /// Creates a new instance with skeleton directories, `instance.json`, and
    /// `instances.json` entry. Rolls back created files if any step fails.
    pub fn create_instance(&self, req: CreateInstanceRequest) -> Result<InstanceMeta, String> {
        let name = req.name.trim().to_string();
        if name.is_empty() {
            return Err("实例名称不能为空".to_string());
        }
        let version_id = req.version_id.trim().to_string();
        if version_id.is_empty() {
            return Err("绑定的游戏版本不能为空".to_string());
        }

        let id = generate_instance_id();
        let (stored_game_dir, physical_dir, created_new_dir) = match req
            .game_dir
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            Some(ext) => {
                let p = to_native_path(ext);
                if is_unsafe_system_dir(&p) {
                    return Err("禁止将系统关键目录设为实例游戏目录".to_string());
                }
                let existed = p.exists();
                (normalize_upath(&p), p, !existed)
            }
            None => {
                let rel = format!("instances/{id}");
                let p = self.default_instance_dir(&id);
                (rel, p, true)
            }
        };

        let rollback = |dir: &Path, should_remove: bool| {
            if should_remove && dir.exists() {
                let _ = fs::remove_dir_all(dir);
            }
        };

        // 1. Create skeleton directories
        if let Err(e) = create_instance_skeleton(&physical_dir) {
            rollback(&physical_dir, created_new_dir);
            return Err(e);
        }

        let meta = InstanceMeta {
            id: id.clone(),
            name,
            game_dir: stored_game_dir,
            version_id,
            loader: req.loader,
            loader_version: req.loader_version,
            java_path: req.java_path,
            use_hardlink: req.use_hardlink,
            created_at: now_secs(),
            last_played_at: None,
            deleted: None,
        };

        // 2. Write instance.json inside physical_dir
        let instance_json = physical_dir.join("instance.json");
        if let Err(e) = write_json_atomic(&instance_json, &meta) {
            rollback(&physical_dir, created_new_dir);
            return Err(e);
        }

        // 3. Update global instances.json
        let mut reg = match self.load_registry() {
            Ok(r) => r,
            Err(e) => {
                rollback(&physical_dir, created_new_dir);
                return Err(e);
            }
        };
        reg.schema_version = INSTANCES_SCHEMA_VERSION;
        reg.instances.push(meta.clone());
        if let Err(e) = self.save_registry(&reg) {
            rollback(&physical_dir, created_new_dir);
            return Err(e);
        }

        Ok(meta)
    }

    /// Renames an instance without moving its physical directory.
    pub fn rename_instance(&self, id: &str, new_name: &str) -> Result<InstanceMeta, String> {
        let trimmed = new_name.trim();
        if trimmed.is_empty() {
            return Err("实例名称不能为空".to_string());
        }
        let mut reg = self.load_registry()?;
        let item = reg
            .instances
            .iter_mut()
            .find(|i| i.id == id && !i.deleted.unwrap_or(false))
            .ok_or_else(|| "实例不存在".to_string())?;
        item.name = trimmed.to_string();
        let updated = item.clone();
        self.save_registry(&reg)?;

        let instance_json = self.resolve_game_dir(&updated).join("instance.json");
        if instance_json.parent().map(|p| p.is_dir()).unwrap_or(false) {
            let _ = write_json_atomic(&instance_json, &updated);
        }
        Ok(updated)
    }

    /// Updates an instance's `gameDir` pointer after safety validation.
    pub fn set_instance_game_dir(&self, id: &str, new_dir: &str) -> Result<InstanceMeta, String> {
        let trimmed = new_dir.trim();
        if trimmed.is_empty() {
            return Err("gameDir 不能为空".to_string());
        }
        let native = to_native_path(trimmed);
        if is_unsafe_system_dir(&native) {
            return Err("禁止将系统关键目录设为 gameDir".to_string());
        }
        let mut reg = self.load_registry()?;
        let item = reg
            .instances
            .iter_mut()
            .find(|i| i.id == id && !i.deleted.unwrap_or(false))
            .ok_or_else(|| "实例不存在".to_string())?;
        item.game_dir = normalize_upath(&native);
        let updated = item.clone();
        self.save_registry(&reg)?;

        let instance_json = self.resolve_game_dir(&updated).join("instance.json");
        if instance_json.parent().map(|p| p.is_dir()).unwrap_or(false) {
            let _ = write_json_atomic(&instance_json, &updated);
        }
        Ok(updated)
    }

    /// Two-phase instance deletion:
    /// 1. Mark `deleted: true` in `instances.json`.
    /// 2. Remove physical directory only if it is an internal `instances/<id>` directory
    ///    (external `gameDir` directories are only unlinked to prevent accidental data loss).
    /// 3. Remove the entry from `instances.json`.
    pub fn delete_instance(&self, id: &str) -> Result<(), String> {
        let mut reg = self.load_registry()?;
        let idx = reg
            .instances
            .iter()
            .position(|i| i.id == id)
            .ok_or_else(|| "实例不存在".to_string())?;

        reg.instances[idx].deleted = Some(true);
        self.save_registry(&reg)?;

        let target = reg.instances[idx].clone();
        let is_internal = target.game_dir == format!("instances/{id}");
        if is_internal {
            let physical = self.resolve_game_dir(&target);
            if physical.exists() && !is_unsafe_system_dir(&physical) {
                super::permissions::safe_remove_dir_all(&physical)?;
            }
        }

        reg.instances.retain(|i| i.id != id);
        self.save_registry(&reg)?;
        Ok(())
    }
}

pub fn create_instance_skeleton(dir: &Path) -> Result<(), String> {
    fs::create_dir_all(dir)
        .map_err(|e| format!("创建实例目录 {} 失败: {e}", dir.display()))?;
    for sub in INSTANCE_SKELETON_DIRS {
        let sub_dir = dir.join(sub);
        fs::create_dir_all(&sub_dir)
            .map_err(|e| format!("创建实例子目录 {} 失败: {e}", sub_dir.display()))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn instance_lifecycle_create_rename_delete() {
        let base = crate::storage::test_tmp_dir("inst");
        let reg_file = base.join("launcher-data").join("instances.json");
        let game_root = base.join("game-data");
        let mgr = InstanceManager::from_paths(reg_file, game_root.clone());

        let created = mgr
            .create_instance(CreateInstanceRequest {
                name: "Survival 1.20.1".to_string(),
                version_id: "1.20.1".to_string(),
                loader: Some("fabric".to_string()),
                loader_version: Some("0.15.0".to_string()),
                game_dir: None,
                java_path: None,
                use_hardlink: None,
            })
            .unwrap();

        let physical = game_root.join("instances").join(&created.id);
        assert!(physical.join("saves").is_dir());
        assert!(physical.join("mods").is_dir());
        assert!(physical.join("instance.json").is_file());

        // Rename does not move directory
        let renamed = mgr.rename_instance(&created.id, "My Modpack").unwrap();
        assert_eq!(renamed.name, "My Modpack");
        assert_eq!(renamed.game_dir, created.game_dir);
        assert!(physical.is_dir());

        // Delete removes internal directory and registry entry
        mgr.delete_instance(&created.id).unwrap();
        assert!(!physical.exists());
        assert!(mgr.list_instances().unwrap().is_empty());

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn unsafe_game_dir_is_blocked() {
        let base = crate::storage::test_tmp_dir("inst-safe");
        let mgr = InstanceManager::from_paths(
            base.join("launcher-data").join("instances.json"),
            base.join("game-data"),
        );
        let res = mgr.create_instance(CreateInstanceRequest {
            name: "Bad".to_string(),
            version_id: "1.20.1".to_string(),
            loader: None,
            loader_version: None,
            game_dir: Some("C:\\Windows\\System32".to_string()),
            java_path: None,
            use_hardlink: None,
        });
        assert!(res.is_err());
        let _ = fs::remove_dir_all(&base);
    }
}
