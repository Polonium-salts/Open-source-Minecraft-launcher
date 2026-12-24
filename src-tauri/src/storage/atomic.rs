//! Atomic JSON read/write helpers using write-temp-then-rename.

use serde::{Serialize, de::DeserializeOwned};
use std::fs;
use std::io::Write;
use std::sync::atomic::{AtomicU64, Ordering};

/// Keep the old file intact when a write fails, including on locked Windows files.
pub fn replace_file(path: &Path, write: impl FnOnce(&mut fs::File) -> std::io::Result<()>) -> Result<(), String> {
    static SEQUENCE: AtomicU64 = AtomicU64::new(0);
    let tmp = path.with_file_name(format!(".osml-{}-{}.tmp", std::process::id(), SEQUENCE.fetch_add(1, Ordering::Relaxed)));
    let mut file = fs::File::create_new(&tmp).map_err(|e| format!("创建临时文件失败 {e}"))?;
    let result = write(&mut file).and_then(|_| file.sync_all());
    drop(file);
    if let Err(error) = result.and_then(|_| fs::rename(&tmp, path)) {
        let _ = fs::remove_file(tmp);
        return Err(format!("写入 {} 失败 {error}", path.display()));
    }
    Ok(())
}
use std::path::Path;

/// Atomically writes `value` as pretty JSON to `path` via a temporary sibling file
/// followed by `rename`. Creates parent directories if they do not exist.
pub fn write_json_atomic<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("无法创建目录 {}: {e}", parent.display()))?;
    }
    let json = serde_json::to_string_pretty(value)
        .map_err(|e| format!("序列化 JSON 失败: {e}"))?;

    replace_file(path, |file| file.write_all(json.as_bytes()))
}

/// Reads and deserializes JSON from `path`. Returns `Ok(None)` if the file does not exist.
pub fn read_json_opt<T: DeserializeOwned>(path: &Path) -> Result<Option<T>, String> {
    if !path.exists() {
        return Ok(None);
    }
    let text = fs::read_to_string(path)
        .map_err(|e| format!("读取文件 {} 失败: {e}", path.display()))?;
    let parsed = serde_json::from_str::<T>(&text)
        .map_err(|e| format!("解析 JSON {} 失败: {e}", path.display()))?;
    Ok(Some(parsed))
}

#[cfg(test)]
mod tests {
    #[test]
    fn failed_replacement_keeps_previous_file() {
        let dir = crate::storage::test_tmp_dir("atomic-fail");
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("settings.json");
        std::fs::write(&path, b"old").unwrap();
        assert!(super::replace_file(&path, |_| Err(std::io::Error::other("interrupted"))).is_err());
        assert_eq!(std::fs::read(path).unwrap(), b"old");
        let _ = std::fs::remove_dir_all(dir);
    }

    use super::*;
    use serde::{Deserialize, Serialize};

    #[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
    struct Sample {
        schema_version: u32,
        name: String,
    }

    #[test]
    fn atomic_write_and_read_roundtrip() {
        let dir = crate::storage::test_tmp_dir("atomic");
        let file = dir.join("nested").join("sample.json");
        let val = Sample {
            schema_version: 1,
            name: "test".to_string(),
        };
        write_json_atomic(&file, &val).unwrap();
        let loaded: Option<Sample> = read_json_opt(&file).unwrap();
        assert_eq!(loaded, Some(val));
        let _ = fs::remove_dir_all(&dir);
    }
}
