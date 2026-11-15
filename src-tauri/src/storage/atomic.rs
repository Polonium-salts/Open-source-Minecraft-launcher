//! Atomic JSON read/write helpers using write-temp-then-rename.

use serde::{Serialize, de::DeserializeOwned};
use std::fs;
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

    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("data.json");
    let tmp_name = format!(".{file_name}.tmp.{}", std::process::id());
    let tmp_path = path.with_file_name(tmp_name);

    fs::write(&tmp_path, json.as_bytes())
        .map_err(|e| format!("写入临时文件 {} 失败: {e}", tmp_path.display()))?;

    if let Err(e) = fs::rename(&tmp_path, path) {
        // On Windows, fs::rename may fail if destination exists on older filesystems/locks;
        // try removing destination only after temp file is safely written, then rename.
        if path.exists() {
            let _ = fs::remove_file(path);
            if fs::rename(&tmp_path, path).is_ok() {
                return Ok(());
            }
        }
        let _ = fs::remove_file(&tmp_path);
        return Err(format!("替换文件 {} 失败: {e}", path.display()));
    }
    Ok(())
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
