//! PathService, UPath normalization, and layered directory layout helpers.
//!
//! Directory layout:
//! ```text
//! Launcher Root
//! ├── launcher-data/
//! │   ├── config/settings.json
//! │   ├── accounts.json
//! │   ├── instances.json
//! │   ├── logs/
//! │   └── cache/{downloads,icons,meta}/
//! └── game-data/
//!     ├── shared/
//!     │   ├── assets/
//!     │   ├── libraries/
//!     │   └── versions/
//!     └── instances/<instance-id>/
//! ```

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::Command;

/// Unified path string always using `/` separators.
pub type UPath = String;

/// Normalizes a filesystem path into a `UPath` (`/`-separated).
pub fn normalize_upath(path: &Path) -> UPath {
    path.to_string_lossy().replace('\\', "/")
}

/// Converts a `UPath` back into a native `PathBuf`.
pub fn to_native_path(upath: &str) -> PathBuf {
    #[cfg(windows)]
    {
        PathBuf::from(upath.replace('/', "\\"))
    }
    #[cfg(not(windows))]
    {
        PathBuf::from(upath)
    }
}

/// Validates a single file or folder name against the strictest cross-platform
/// rules (modeled after HMCL's `FileUtils.isNameValid` / Windows restrictions).
pub fn is_valid_filename(name: &str) -> bool {
    if name.is_empty() || name == "." || name == ".." {
        return false;
    }
    if name.ends_with('.') || name.ends_with(' ') {
        return false;
    }
    if name
        .chars()
        .any(|c| (c as u32) < 0x20 || matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*'))
    {
        return false;
    }
    let stem = name.split('.').next().unwrap_or(name);
    const WINDOWS_RESERVED: &[&str] = &[
        "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7",
        "COM8", "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    ];
    !WINDOWS_RESERVED
        .iter()
        .any(|res| stem.eq_ignore_ascii_case(res))
}

/// Sanitizes an arbitrary display name into a cross-platform safe folder/file name.
pub fn sanitize_filename(name: &str) -> String {
    let mut out: String = name
        .trim()
        .chars()
        .map(|c| {
            if (c as u32) < 0x20 || matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') {
                '_'
            } else {
                c
            }
        })
        .collect();
    while out.ends_with('.') || out.ends_with(' ') {
        out.pop();
    }
    if out.is_empty() || !is_valid_filename(&out) {
        if out.is_empty() {
            "unnamed".to_string()
        } else {
            format!("_{out}")
        }
    } else {
        out
    }
}

/// Modeled after HMCL's `OperatingSystem.getWorkingDirectory(folder)`:
/// - Windows: `%APPDATA%\.<folder>`
/// - macOS: `~/Library/Application Support/<folder>`
/// - Linux/BSD: `$XDG_DATA_HOME/<folder>` (fallback `~/.local/share/<folder>`)
pub fn get_working_directory(folder: &str) -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        if let Ok(appdata) = std::env::var("APPDATA") {
            let trimmed = appdata.trim();
            if !trimmed.is_empty() {
                return PathBuf::from(trimmed).join(format!(".{folder}"));
            }
        }
        if let Ok(profile) = std::env::var("USERPROFILE") {
            return PathBuf::from(profile)
                .join("AppData")
                .join("Roaming")
                .join(format!(".{folder}"));
            }
        return PathBuf::from(format!(".{folder}"));
    }
    #[cfg(target_os = "macos")]
    {
        let home = std::env::var("HOME").unwrap_or_else(|_| ".".to_string());
        return PathBuf::from(home)
            .join("Library")
            .join("Application Support")
            .join(folder);
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        if let Ok(xdg) = std::env::var("XDG_DATA_HOME") {
            let trimmed = xdg.trim();
            if !trimmed.is_empty() {
                return PathBuf::from(trimmed).join(folder);
            }
        }
        let home = std::env::var("HOME").unwrap_or_else(|_| ".".to_string());
        PathBuf::from(home)
            .join(".local")
            .join("share")
            .join(folder)
    }
}

/// Official Minecraft default directory per OS (HMCL convention):
/// - Windows: `%APPDATA%\.minecraft`
/// - macOS: `~/Library/Application Support/minecraft`
/// - Linux/BSD: `~/.minecraft`
pub fn get_minecraft_working_directory() -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        get_working_directory("minecraft")
    }
    #[cfg(target_os = "macos")]
    {
        get_working_directory("minecraft")
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let home = std::env::var("HOME").unwrap_or_else(|_| ".".to_string());
        PathBuf::from(home).join(".minecraft")
    }
}

/// Returns `true` if `root` uses the new layered `game-data/` layout
/// (`shared/` and/or `instances/`), vs a legacy/external `.minecraft` root
/// that stores `versions/`, `assets/`, `libraries/` directly at `root`.
pub fn is_layered_game_data(root: &Path) -> bool {
    if root.join("shared").is_dir() || root.join("instances").is_dir() {
        return true;
    }
    if root.join("versions").is_dir()
        || root.join("libraries").is_dir()
        || root.join("assets").is_dir()
    {
        return false;
    }
    // If the folder name itself is `game-data`, treat it as layered.
    root.file_name()
        .and_then(|n| n.to_str())
        .map(|n| n.eq_ignore_ascii_case("game-data"))
        .unwrap_or(false)
}

/// Shared `versions/` directory for a given game root.
pub fn shared_versions_dir(root: &Path) -> PathBuf {
    if is_layered_game_data(root) {
        root.join("shared").join("versions")
    } else {
        root.join("versions")
    }
}

/// Shared `assets/` directory for a given game root.
pub fn shared_assets_dir(root: &Path) -> PathBuf {
    if is_layered_game_data(root) {
        root.join("shared").join("assets")
    } else {
        root.join("assets")
    }
}

/// Shared `libraries/` directory for a given game root.
pub fn shared_libraries_dir(root: &Path) -> PathBuf {
    if is_layered_game_data(root) {
        root.join("shared").join("libraries")
    } else {
        root.join("libraries")
    }
}

/// Default `instances/` directory for a given game root.
pub fn default_instances_dir(root: &Path) -> PathBuf {
    if is_layered_game_data(root) {
        root.join("instances")
    } else {
        root.join("versions")
    }
}

/// Checks whether a path is a critical OS directory that must never be used as
/// `gameDir` or `gameDataRoot`.
pub fn is_unsafe_system_dir(path: &Path) -> bool {
    let norm = normalize_upath(path).trim_end_matches('/').to_lowercase();
    if norm.is_empty() || norm == "/" {
        return true;
    }
    // Drive roots on Windows like "c:" or "c:/"
    if norm.len() == 2 && norm.ends_with(':') {
        return true;
    }
    const FORBIDDEN_PREFIXES: &[&str] = &[
        "c:/windows",
        "c:/program files",
        "c:/program files (x86)",
        "c:/programdata",
        "/bin",
        "/sbin",
        "/usr",
        "/etc",
        "/var",
        "/sys",
        "/proc",
        "/dev",
        "/boot",
        "/lib",
        "/lib64",
        "/system",
        "/library",
        "/applications",
    ];
    FORBIDDEN_PREFIXES
        .iter()
        .any(|p| norm == *p || norm.starts_with(&format!("{p}/")))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExternalGameDirProbe {
    pub path: UPath,
    pub exists: bool,
    pub is_minecraft_dir: bool,
    pub has_versions: bool,
    pub has_mods: bool,
    pub has_saves: bool,
    pub has_launcher_profiles: bool,
    pub is_unsafe: bool,
}

/// Probes an external directory to see if it looks like an existing Minecraft
/// or modpack directory.
pub fn detect_external_game_dir(path: &Path) -> ExternalGameDirProbe {
    let exists = path.is_dir();
    let has_versions = exists && path.join("versions").is_dir();
    let has_mods = exists && path.join("mods").is_dir();
    let has_saves = exists && path.join("saves").is_dir();
    let has_launcher_profiles = exists && path.join("launcher_profiles.json").is_file();
    let is_minecraft_dir = has_versions || has_mods || has_saves || has_launcher_profiles;
    ExternalGameDirProbe {
        path: normalize_upath(path),
        exists,
        is_minecraft_dir,
        has_versions,
        has_mods,
        has_saves,
        has_launcher_profiles,
        is_unsafe: is_unsafe_system_dir(path),
    }
}

/// Detects Snap / Flatpak sandboxed environments on Linux.
pub fn sandbox_environment() -> Option<String> {
    if std::env::var_os("SNAP").is_some() {
        return Some("snap".to_string());
    }
    if std::env::var_os("FLATPAK_ID").is_some() {
        return Some("flatpak".to_string());
    }
    None
}

/// Opens a directory in the OS file manager (`explorer`, `open`, `xdg-open`).
pub fn open_data_dir(path: &Path) -> Result<(), String> {
    if !path.exists() {
        std::fs::create_dir_all(path)
            .map_err(|e| format!("无法创建目录 {}: {e}", path.display()))?;
    }
    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(path)
            .spawn()
            .map_err(|e| format!("无法打开资源管理器: {e}"))?;
        return Ok(());
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(path)
            .spawn()
            .map_err(|e| format!("无法打开 Finder: {e}"))?;
        return Ok(());
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        Command::new("xdg-open")
            .arg(path)
            .spawn()
            .map_err(|e| format!("无法打开文件管理器: {e}"))?;
        return Ok(());
    }
}

/// Semantic path service for both `launcher-data/` and `game-data/`.
#[derive(Debug, Clone)]
pub struct PathService {
    launcher_root: PathBuf,
    launcher_data: PathBuf,
    game_data_override: Option<PathBuf>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PathsInfo {
    pub launcher_root: UPath,
    pub launcher_data: UPath,
    pub launcher_config: UPath,
    pub launcher_logs: UPath,
    pub launcher_cache: UPath,
    pub accounts_file: UPath,
    pub instances_file: UPath,
    pub game_data_root: UPath,
    pub shared_assets: UPath,
    pub shared_libraries: UPath,
    pub shared_versions: UPath,
    pub instances_dir: UPath,
    pub sandbox: Option<String>,
}

impl PathService {
    /// Resolves `PathService` from environment variables (`OSML_LAUNCHER_DIR`,
    /// `OSML_LAUNCHER_DATA_DIR`, `OSML_CONFIG`, `OSML_GAME_DIR`) or executable location.
    pub fn from_env() -> Self {
        let launcher_root = resolve_launcher_root();
        let launcher_data = resolve_launcher_data_dir(&launcher_root);
        let game_data_override = std::env::var("OSML_GAME_DIR")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .map(PathBuf::from);
        Self {
            launcher_root,
            launcher_data,
            game_data_override,
        }
    }

    /// Creates a `PathService` rooted at explicit directories (useful for tests).
    pub fn with_roots(launcher_root: PathBuf, launcher_data: PathBuf, game_data: PathBuf) -> Self {
        Self {
            launcher_root,
            launcher_data,
            game_data_override: Some(game_data),
        }
    }

    pub fn launcher_root(&self) -> &Path {
        &self.launcher_root
    }

    pub fn launcher_data(&self) -> &Path {
        &self.launcher_data
    }

    pub fn launcher_config(&self) -> PathBuf {
        if let Ok(cfg) = std::env::var("OSML_CONFIG") {
            let trimmed = cfg.trim();
            if !trimmed.is_empty() && self.game_data_override.is_some() {
                return PathBuf::from(trimmed);
            }
        }
        self.launcher_data.join("config")
    }

    pub fn settings_file(&self) -> PathBuf {
        self.launcher_config().join("settings.json")
    }

    pub fn accounts_file(&self) -> PathBuf {
        self.launcher_data.join("accounts.json")
    }

    pub fn instances_file(&self) -> PathBuf {
        self.launcher_data.join("instances.json")
    }

    pub fn launcher_logs(&self) -> PathBuf {
        if let Ok(logs) = std::env::var("OSML_LOGS") {
            let trimmed = logs.trim();
            if !trimmed.is_empty() && self.game_data_override.is_some() {
                return PathBuf::from(trimmed);
            }
        }
        self.launcher_data.join("logs")
    }

    pub fn launcher_cache(&self) -> PathBuf {
        if let Ok(cache) = std::env::var("OSML_CACHE") {
            let trimmed = cache.trim();
            if !trimmed.is_empty() && self.game_data_override.is_some() {
                return PathBuf::from(trimmed);
            }
        }
        self.launcher_data.join("cache")
    }

    pub fn cache_downloads(&self) -> PathBuf {
        self.launcher_cache().join("downloads")
    }

    pub fn cache_icons(&self) -> PathBuf {
        self.launcher_cache().join("icons")
    }

    pub fn cache_meta(&self) -> PathBuf {
        self.launcher_cache().join("meta")
    }

    /// Resolves `game-data/` root: configured `settings.gameDataRoot` ->
    /// `OSML_GAME_DIR` -> `<launcher_root>/game-data`.
    pub fn game_data_root(&self, configured_root: Option<&str>) -> PathBuf {
        if let Some(cfg) = configured_root.map(str::trim).filter(|s| !s.is_empty()) {
            return to_native_path(cfg);
        }
        if let Some(override_dir) = &self.game_data_override {
            return override_dir.clone();
        }
        self.launcher_root.join("game-data")
    }

    pub fn shared_dir(&self, game_root: &Path) -> PathBuf {
        if is_layered_game_data(game_root) {
            game_root.join("shared")
        } else {
            game_root.to_path_buf()
        }
    }

    pub fn shared_assets(&self, game_root: &Path) -> PathBuf {
        shared_assets_dir(game_root)
    }

    pub fn shared_libraries(&self, game_root: &Path) -> PathBuf {
        shared_libraries_dir(game_root)
    }

    pub fn shared_versions(&self, game_root: &Path) -> PathBuf {
        shared_versions_dir(game_root)
    }

    pub fn instances_dir(&self, game_root: &Path) -> PathBuf {
        default_instances_dir(game_root)
    }

    pub fn instance_dir(&self, game_root: &Path, id: &str) -> PathBuf {
        self.instances_dir(game_root).join(id)
    }

    /// Ensures `launcher-data/` skeleton directories exist.
    pub fn ensure_launcher_skeleton(&self) -> Result<(), String> {
        for dir in [
            self.launcher_data.clone(),
            self.launcher_config(),
            self.launcher_logs(),
            self.launcher_cache(),
            self.cache_downloads(),
            self.cache_icons(),
            self.cache_meta(),
        ] {
            std::fs::create_dir_all(&dir)
                .map_err(|e| format!("无法初始化启动器目录 {}: {e}", dir.display()))?;
        }
        Ok(())
    }

    /// Ensures `game-data/` layered skeleton directories exist.
    pub fn ensure_game_data_skeleton(&self, game_root: &Path) -> Result<(), String> {
        let dirs = [
            game_root.to_path_buf(),
            game_root.join("shared"),
            game_root.join("shared").join("assets"),
            game_root.join("shared").join("libraries"),
            game_root.join("shared").join("versions"),
            game_root.join("instances"),
        ];
        for dir in dirs {
            std::fs::create_dir_all(&dir)
                .map_err(|e| format!("无法初始化游戏数据目录 {}: {e}", dir.display()))?;
        }
        Ok(())
    }

    pub fn info(&self, configured_game_root: Option<&str>) -> PathsInfo {
        let game_root = self.game_data_root(configured_game_root);
        PathsInfo {
            launcher_root: normalize_upath(&self.launcher_root),
            launcher_data: normalize_upath(&self.launcher_data),
            launcher_config: normalize_upath(&self.launcher_config()),
            launcher_logs: normalize_upath(&self.launcher_logs()),
            launcher_cache: normalize_upath(&self.launcher_cache()),
            accounts_file: normalize_upath(&self.accounts_file()),
            instances_file: normalize_upath(&self.instances_file()),
            game_data_root: normalize_upath(&game_root),
            shared_assets: normalize_upath(&self.shared_assets(&game_root)),
            shared_libraries: normalize_upath(&self.shared_libraries(&game_root)),
            shared_versions: normalize_upath(&self.shared_versions(&game_root)),
            instances_dir: normalize_upath(&self.instances_dir(&game_root)),
            sandbox: sandbox_environment(),
        }
    }
}

fn resolve_launcher_root() -> PathBuf {
    if let Ok(dir) = std::env::var("OSML_LAUNCHER_DIR") {
        let trimmed = dir.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            if parent.file_name().and_then(|n| n.to_str()) == Some("core") {
                if let Some(grandparent) = parent.parent() {
                    if grandparent.file_name().and_then(|n| n.to_str()) == Some("resources") {
                        if let Some(app_root) = grandparent.parent() {
                            return app_root.to_path_buf();
                        }
                    }
                    return grandparent.to_path_buf();
                }
            }
            return parent.to_path_buf();
        }
    }
    PathBuf::from(".")
}

fn resolve_launcher_data_dir(launcher_root: &Path) -> PathBuf {
    if let Ok(dir) = std::env::var("OSML_LAUNCHER_DATA_DIR") {
        let trimmed = dir.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    if let Ok(cfg) = std::env::var("OSML_CONFIG") {
        let trimmed = cfg.trim();
        if !trimmed.is_empty() {
            let p = PathBuf::from(trimmed);
            if p.file_name().and_then(|n| n.to_str()) == Some("config") {
                if let Some(parent) = p.parent() {
                    return parent.to_path_buf();
                }
            }
            return p;
        }
    }
    let preferred = launcher_root.join("launcher-data");
    if preferred.is_dir() {
        return preferred;
    }
    let legacy = launcher_root.join("data");
    if legacy.is_dir() {
        return legacy;
    }
    if !is_unsafe_system_dir(launcher_root) && super::permissions::is_dir_writable(&preferred) {
        return preferred;
    }
    get_working_directory("osml").join("launcher-data")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn upath_normalizes_backslashes() {
        let p = Path::new("C:\\Users\\Steve\\game-data\\instances\\abc");
        assert_eq!(
            normalize_upath(p),
            "C:/Users/Steve/game-data/instances/abc"
        );
    }

    #[test]
    fn unsafe_system_dirs_are_rejected() {
        assert!(is_unsafe_system_dir(Path::new("/")));
        assert!(is_unsafe_system_dir(Path::new("C:\\")));
        assert!(is_unsafe_system_dir(Path::new("C:\\Windows\\System32")));
        assert!(is_unsafe_system_dir(Path::new("/usr/bin")));
        assert!(!is_unsafe_system_dir(Path::new("D:/Games/Minecraft/game-data")));
    }

    #[test]
    fn layered_vs_legacy_detection() {
        let base = crate::storage::test_tmp_dir("layout");
        let layered = base.join("game-data");
        std::fs::create_dir_all(layered.join("shared").join("versions")).unwrap();
        assert!(is_layered_game_data(&layered));
        assert_eq!(
            shared_versions_dir(&layered),
            layered.join("shared").join("versions")
        );

        let legacy = base.join(".minecraft");
        std::fs::create_dir_all(legacy.join("versions")).unwrap();
        assert!(!is_layered_game_data(&legacy));
        assert_eq!(shared_versions_dir(&legacy), legacy.join("versions"));

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn hmcl_style_filename_validation_and_sanitization() {
        assert!(is_valid_filename("1.20.1-fabric"));
        assert!(!is_valid_filename("CON"));
        assert!(!is_valid_filename("nul.txt"));
        assert!(!is_valid_filename("bad:name*"));
        assert!(!is_valid_filename("trailing."));
        assert_eq!(sanitize_filename("My:Pack* "), "My_Pack_");
        assert_eq!(sanitize_filename("CON"), "_CON");
    }
}
