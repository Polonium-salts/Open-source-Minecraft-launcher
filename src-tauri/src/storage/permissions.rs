//! Cross-platform file & directory permission management (modeled after HMCL).
//!
//! Handles:
//! - Owner-only file/directory permissions (`0o600` / `0o700` on Unix)
//! - Executable bit management (`chmod +x` / `0o755` on Unix)
//! - Read-only attribute clearing before overwrite/delete (prevents Windows `os error 5`)
//! - Directory writability & safety probing (`DirectoryPermissionReport`)

use super::paths::{is_unsafe_system_dir, normalize_upath};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DirectoryPermissionReport {
    pub path: String,
    pub exists: bool,
    pub readable: bool,
    pub writable: bool,
    pub is_unsafe_system_dir: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
}

/// Restricts `path` to owner-only access (`0o600` for files, `0o700` for directories) on Unix.
pub fn restrict_owner_only(path: &Path) {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if let Ok(meta) = fs::metadata(path) {
            let mut perms = meta.permissions();
            let mode = if meta.is_dir() { 0o700 } else { 0o600 };
            perms.set_mode(mode);
            let _ = fs::set_permissions(path, perms);
        }
    }
    #[cfg(not(unix))]
    {
        let _ = path;
    }
}

/// Ensures a binary or script is executable (`+x` / `0o755`) on Unix and writable on Windows.
pub fn ensure_executable(path: &Path) -> Result<(), String> {
    if !path.exists() {
        return Err(format!("文件不存在: {}", path.display()));
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let meta = fs::metadata(path)
            .map_err(|e| format!("读取权限失败 {}: {e}", path.display()))?;
        let mut perms = meta.permissions();
        let mode = perms.mode() | 0o755;
        perms.set_mode(mode);
        fs::set_permissions(path, perms)
            .map_err(|e| format!("设置可执行权限失败 {}: {e}", path.display()))?;
    }
    #[cfg(windows)]
    {
        clear_readonly(path);
    }
    Ok(())
}

/// Clears the read-only attribute on a single file or directory.
pub fn clear_readonly(path: &Path) {
    if let Ok(meta) = fs::metadata(path) {
        let mut perms = meta.permissions();
        if perms.readonly() {
            perms.set_readonly(false);
            let _ = fs::set_permissions(path, perms);
        }
    }
}

/// Recursively clears read-only attributes inside `dir` so deletion or overwrite succeeds.
pub fn make_writable_recursive(dir: &Path) {
    clear_readonly(dir);
    if !dir.is_dir() {
        return;
    }
    let mut stack = vec![dir.to_path_buf()];
    while let Some(cur) = stack.pop() {
        let Ok(entries) = fs::read_dir(&cur) else {
            continue;
        };
        for entry in entries.flatten() {
            let p = entry.path();
            clear_readonly(&p);
            if p.is_dir() {
                stack.push(p);
            }
        }
    }
}

/// Safely removes a file, clearing read-only attributes if the initial removal fails.
pub fn safe_remove_file(path: &Path) -> Result<(), String> {
    if !path.exists() {
        return Ok(());
    }
    if fs::remove_file(path).is_ok() {
        return Ok(());
    }
    clear_readonly(path);
    fs::remove_file(path).map_err(|e| format!("删除文件 {} 失败: {e}", path.display()))
}

/// Safely removes a directory tree after verifying it is not a critical OS directory.
/// Clears read-only attributes recursively if the first removal pass fails.
pub fn safe_remove_dir_all(dir: &Path) -> Result<(), String> {
    if !dir.exists() {
        return Ok(());
    }
    if is_unsafe_system_dir(dir) {
        return Err(format!("安全拦截：禁止删除系统关键目录 {}", dir.display()));
    }
    if fs::remove_dir_all(dir).is_ok() {
        return Ok(());
    }
    make_writable_recursive(dir);
    fs::remove_dir_all(dir).map_err(|e| format!("删除目录 {} 失败: {e}", dir.display()))
}

/// Probes whether `dir` is writable by creating and deleting a tiny probe file.
pub fn is_dir_writable(dir: &Path) -> bool {
    if is_unsafe_system_dir(dir) {
        return false;
    }
    if fs::create_dir_all(dir).is_err() {
        return false;
    }
    let probe = dir.join(format!(".osml-write-probe-{}", std::process::id()));
    match fs::File::create_new(&probe) {
        Ok(file) => {
            drop(file);
            let _ = fs::remove_file(&probe);
            true
        }
        Err(_) => false,
    }
}

/// Evaluates read/write/safety permissions for a target directory without modifying
/// existing files (probes writability on the directory or its nearest existing ancestor).
pub fn check_directory_access(path: &Path) -> DirectoryPermissionReport {
    let norm = normalize_upath(path);
    let unsafe_dir = is_unsafe_system_dir(path);
    if unsafe_dir {
        return DirectoryPermissionReport {
            path: norm,
            exists: path.exists(),
            readable: false,
            writable: false,
            is_unsafe_system_dir: true,
            reason: Some("禁止使用系统关键目录".to_string()),
        };
    }

    let exists = path.is_dir();
    let readable = if exists {
        fs::read_dir(path).is_ok()
    } else {
        false
    };

    let probe_target = if exists {
        Some(path.to_path_buf())
    } else {
        let mut cur = path.parent();
        let mut found = None;
        while let Some(p) = cur {
            if p.is_dir() {
                found = Some(p.to_path_buf());
                break;
            }
            cur = p.parent();
        }
        found
    };

    let writable = probe_target
        .as_deref()
        .map(|target| {
            if is_unsafe_system_dir(target) {
                return false;
            }
            let probe = target.join(format!(".osml-perm-probe-{}", std::process::id()));
            match fs::File::create_new(&probe) {
                Ok(file) => {
                    drop(file);
                    let _ = fs::remove_file(&probe);
                    true
                }
                Err(_) => false,
            }
        })
        .unwrap_or(false);

    let reason = if !writable {
        Some("当前目录或父目录无写入权限".to_string())
    } else {
        None
    };

    DirectoryPermissionReport {
        path: norm,
        exists,
        readable,
        writable,
        is_unsafe_system_dir: false,
        reason,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn readonly_file_is_safely_removed() {
        let dir = crate::storage::test_tmp_dir("perm-ro");
        fs::create_dir_all(&dir).unwrap();
        let f = dir.join("locked.txt");
        fs::write(&f, b"data").unwrap();
        let mut perms = fs::metadata(&f).unwrap().permissions();
        perms.set_readonly(true);
        fs::set_permissions(&f, perms).unwrap();

        safe_remove_dir_all(&dir).unwrap();
        assert!(!dir.exists());
    }

    #[test]
    fn unsafe_dir_removal_is_blocked() {
        assert!(safe_remove_dir_all(Path::new("C:\\Windows")).is_err());
        assert!(safe_remove_dir_all(Path::new("/")).is_err());
    }

    #[test]
    fn directory_access_probe_reports_writable_workspace() {
        let dir = crate::storage::test_tmp_dir("perm-probe");
        fs::create_dir_all(&dir).unwrap();
        let report = check_directory_access(&dir);
        assert!(report.exists);
        assert!(report.readable);
        assert!(report.writable);
        assert!(!report.is_unsafe_system_dir);
        let _ = fs::remove_dir_all(&dir);
    }
}
