//! `ConfigStore` managing `launcher-data/config/settings.json`.

use super::atomic::{read_json_opt, write_json_atomic};
use super::paths::{PathService, UPath, normalize_upath, to_native_path};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::path::PathBuf;

pub const SETTINGS_SCHEMA_VERSION: u32 = 1;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherConfig {
    #[serde(default = "default_schema_version")]
    pub schema_version: u32,
    #[serde(default = "default_language")]
    pub language: String,
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default)]
    pub game_data_root: UPath,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default_java_path: Option<String>,
    #[serde(default = "default_mirror")]
    pub download_mirror: String,
    /// Additional launcher UI/runtime preferences preserved verbatim.
    #[serde(flatten)]
    pub extra: Map<String, Value>,
}

fn default_schema_version() -> u32 {
    SETTINGS_SCHEMA_VERSION
}
fn default_language() -> String {
    "zh-CN".to_string()
}
fn default_theme() -> String {
    "dark".to_string()
}
fn default_mirror() -> String {
    "official_ap".to_string()
}

impl Default for LauncherConfig {
    fn default() -> Self {
        Self {
            schema_version: SETTINGS_SCHEMA_VERSION,
            language: default_language(),
            theme: default_theme(),
            game_data_root: String::new(),
            default_java_path: None,
            download_mirror: default_mirror(),
            extra: Map::new(),
        }
    }
}

pub struct ConfigStore {
    settings_path: PathBuf,
}

impl ConfigStore {
    pub fn new(paths: &PathService) -> Self {
        Self {
            settings_path: paths.settings_file(),
        }
    }

    pub fn from_path(settings_path: PathBuf) -> Self {
        Self { settings_path }
    }

    pub fn load(&self) -> Result<LauncherConfig, String> {
        match read_json_opt::<LauncherConfig>(&self.settings_path)? {
            Some(mut cfg) => {
                if cfg.schema_version == 0 {
                    cfg.schema_version = SETTINGS_SCHEMA_VERSION;
                }
                if !cfg.game_data_root.is_empty() {
                    cfg.game_data_root = normalize_upath(&to_native_path(&cfg.game_data_root));
                }
                Ok(cfg)
            }
            None => Ok(LauncherConfig::default()),
        }
    }

    pub fn save(&self, mut cfg: LauncherConfig) -> Result<LauncherConfig, String> {
        cfg.schema_version = SETTINGS_SCHEMA_VERSION;
        if !cfg.game_data_root.is_empty() {
            cfg.game_data_root = normalize_upath(&to_native_path(&cfg.game_data_root));
        }
        write_json_atomic(&self.settings_path, &cfg)?;
        Ok(cfg)
    }

    pub fn set_game_data_root(&self, new_root: &str) -> Result<LauncherConfig, String> {
        let mut cfg = self.load()?;
        cfg.game_data_root = normalize_upath(&to_native_path(new_root));
        self.save(cfg)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn config_store_roundtrip_and_extra_fields() {
        let dir = crate::storage::test_tmp_dir("cfg");
        let store = ConfigStore::from_path(dir.join("config").join("settings.json"));

        let mut cfg = store.load().unwrap();
        assert_eq!(cfg.schema_version, 1);
        cfg.game_data_root = "D:\\Games\\game-data".to_string();
        cfg.extra.insert("memoryMb".to_string(), Value::from(4096));

        let saved = store.save(cfg).unwrap();
        assert_eq!(saved.game_data_root, "D:/Games/game-data");

        let reloaded = store.load().unwrap();
        assert_eq!(reloaded.game_data_root, "D:/Games/game-data");
        assert_eq!(reloaded.extra.get("memoryMb").and_then(|v| v.as_u64()), Some(4096));

        let _ = std::fs::remove_dir_all(&dir);
    }
}
