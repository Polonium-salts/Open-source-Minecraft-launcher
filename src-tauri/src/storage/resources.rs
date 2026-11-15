//! `LinkManager` for shared resource / mod linking (Strategy A) with copy fallback.

use super::logger::{log_info, log_warn};
use std::fs;
use std::path::Path;

pub struct LinkManager;

impl LinkManager {
    /// Links `src` to `dst` using a hard link when `prefer_hardlink` is true,
    /// falling back to file copy on cross-device or filesystem errors.
    pub fn link_or_copy(
        src: &Path,
        dst: &Path,
        prefer_hardlink: bool,
        logs_dir: Option<&Path>,
    ) -> Result<(), String> {
        if let Some(parent) = dst.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("无法创建目标目录 {}: {e}", parent.display()))?;
        }
        if dst.exists() {
            let _ = fs::remove_file(dst);
        }

        if prefer_hardlink {
            match fs::hard_link(src, dst) {
                Ok(()) => {
                    if let Some(dir) = logs_dir {
                        log_info(
                            dir,
                            "LinkManager",
                            &format!("hardlink {} -> {}", src.display(), dst.display()),
                        );
                    }
                    return Ok(());
                }
                Err(e) => {
                    if let Some(dir) = logs_dir {
                        log_warn(
                            dir,
                            "LinkManager",
                            &format!(
                                "hardlink failed ({e}), falling back to copy {} -> {}",
                                src.display(),
                                dst.display()
                            ),
                        );
                    }
                }
            }
        }

        fs::copy(src, dst)
            .map(|_| ())
            .map_err(|e| format!("复制文件 {} -> {} 失败: {e}", src.display(), dst.display()))
    }
}
