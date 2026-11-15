//! Rolling launcher logger (`launcher-data/logs/main.log`).
//!
//! Rotates when the active log exceeds 10 MB and prunes rotated log files
//! older than 7 days.

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const MAX_FILE_BYTES: u64 = 10 * 1024 * 1024;
const RETENTION_SECS: u64 = 7 * 24 * 60 * 60;

static LOG_LOCK: Mutex<()> = Mutex::new(());

pub fn log_info(logs_dir: &Path, module: &str, message: &str) {
    write_line(logs_dir, "INFO", module, message);
}

pub fn log_warn(logs_dir: &Path, module: &str, message: &str) {
    write_line(logs_dir, "WARN", module, message);
}

pub fn log_error(logs_dir: &Path, module: &str, message: &str) {
    write_line(logs_dir, "ERROR", module, message);
}

fn write_line(logs_dir: &Path, level: &str, module: &str, message: &str) {
    let _guard = LOG_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    if fs::create_dir_all(logs_dir).is_err() {
        return;
    }
    let main_log = logs_dir.join("main.log");
    rotate_if_needed(&main_log, logs_dir);

    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let line = format!("[{secs}] [{level}] [{module}] {message}\n");
    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(&main_log) {
        let _ = file.write_all(line.as_bytes());
    }
}

fn rotate_if_needed(main_log: &Path, logs_dir: &Path) {
    if let Ok(meta) = fs::metadata(main_log) {
        if meta.len() >= MAX_FILE_BYTES {
            let ts = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs();
            let archived: PathBuf = logs_dir.join(format!("main-{ts}.log"));
            let _ = fs::rename(main_log, archived);
            prune_old_logs(logs_dir);
        }
    }
}

fn prune_old_logs(logs_dir: &Path) {
    let cutoff = SystemTime::now()
        .checked_sub(Duration::from_secs(RETENTION_SECS))
        .unwrap_or(UNIX_EPOCH);
    let Ok(entries) = fs::read_dir(logs_dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
        if !name.starts_with("main-") || !name.ends_with(".log") {
            continue;
        }
        if let Ok(meta) = entry.metadata() {
            if let Ok(modified) = meta.modified() {
                if modified < cutoff {
                    let _ = fs::remove_file(path);
                }
            }
        }
    }
}
