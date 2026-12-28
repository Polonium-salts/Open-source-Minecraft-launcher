//! 断点续传：分片布局与完成进度记录在 `<dest>.part.meta` 旁车文件里。
//!
//! 关掉启动器、切换镜像或者重新点一次下载，都只会补下没完成的那几段，
//! 而不是从 0 开始。写入走"临时文件 + 改名"，写一半的 JSON 不会让续传失效。

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tokio::fs;

use super::error::DownloadError;

/// 断点续传的旁车文件：记下分片布局与已完成的段，和 `.part` 同目录同前缀。
#[derive(Serialize, Deserialize, Clone, Default)]
pub(crate) struct ResumeMeta {
    // A byte count alone cannot identify a version of a file.
    pub identity: String,
    /// 文件总长度，用来判断旁车文件是否还对得上这条线路。
    pub total: u64,
    /// 分片布局。续传时沿用它，而不是按当前线程数重算，否则已完成的
    /// 下标会对不上。
    pub segments: Vec<(u64, u64)>,
    pub completed: Vec<u32>,
    /// 已完成分片的字节总数，用来在续传时立刻显示"已下载"。
    pub done_bytes: u64,
}

impl ResumeMeta {
    // Resplit ranges may be out of order. Reject holes, overlaps, duplicate
    // completions and byte counts that disagree with the ranges on disk.
    fn valid(&self) -> bool {
        if self.total == 0 || self.segments.is_empty() {
            return false;
        }
        let mut sorted = self.segments.clone();
        sorted.sort_unstable();
        let mut next = 0;
        for (start, end) in sorted {
            if start != next || end < start || end >= self.total {
                return false;
            }
            next = end + 1;
        }
        let mut counted = vec![false; self.segments.len()];
        let mut done = 0;
        for &id in &self.completed {
            let i = id as usize;
            let Some(&(start, end)) = self.segments.get(i) else {
                return false;
            };
            if counted[i] {
                return false;
            }
            counted[i] = true;
            done += end - start + 1;
        }
        next == self.total && done == self.done_bytes
    }

    pub fn missing(&self, index: u32) -> bool {
        !self.completed.contains(&index)
    }
}

pub(crate) fn resume_meta_path(part: &Path) -> PathBuf {
    let mut name = part.file_name().unwrap_or_default().to_os_string();
    name.push(".meta");
    part.with_file_name(name)
}

/// `<dest>.part.meta` 的路径：调用方清理续传记录时用得上。
pub fn resume_sidecar_path(dest: &Path) -> PathBuf {
    resume_meta_path(&super::verify::part_path(dest))
}

/// 可续传的进度（已下载字节）。没有 `.part.meta`、或它与当前 `.part`
/// 对不上时返回 `None`，表示只能重头下载。
pub fn resume_progress(dest: &Path) -> Option<u64> {
    let part = super::verify::part_path(dest);
    let text = std::fs::read_to_string(resume_meta_path(&part)).ok()?;
    let meta: ResumeMeta = serde_json::from_str(&text).ok()?;
    let length = std::fs::metadata(&part).ok()?.len();
    if length != meta.total || !meta.valid() {
        return None;
    }
    (meta.done_bytes > 0).then_some(meta.done_bytes.min(meta.total))
}

pub(super) async fn read_resume_meta(part: &Path) -> Option<ResumeMeta> {
    let text = fs::read_to_string(resume_meta_path(part)).await.ok()?;
    serde_json::from_str::<ResumeMeta>(&text)
        .ok()
        .filter(ResumeMeta::valid)
}

/// 先写临时文件再改名，避免写一半的 JSON 让续传彻底失效。
pub(super) async fn write_resume_meta(part: &Path, meta: &ResumeMeta) -> Result<(), DownloadError> {
    let path = resume_meta_path(part);
    let temp = path.with_extension("meta.tmp");
    let text =
        serde_json::to_string(meta).map_err(|err| DownloadError::MetaSerde(err.to_string()))?;
    fs::write(&temp, text)
        .await
        .map_err(|source| DownloadError::MetaWrite {
            path: temp.display().to_string(),
            source,
        })?;
    fs::rename(&temp, &path)
        .await
        .map_err(|source| DownloadError::MetaWrite {
            path: path.display().to_string(),
            source,
        })?;
    Ok(())
}

/// 丢弃 `.part` 与旁车文件：只有确认无法续传时才能这么做。
pub(super) async fn discard_partial(part: &Path) {
    let _ = fs::remove_file(part).await;
    let _ = fs::remove_file(resume_meta_path(part)).await;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resume_requires_disjoint_complete_layout() {
        let mut meta = ResumeMeta {
            identity: "fixture".into(),
            total: 12,
            segments: vec![(0, 3), (8, 11), (4, 7)],
            completed: vec![0, 2],
            done_bytes: 8,
        };
        assert!(meta.valid());
        meta.completed[1] = 0;
        assert!(!meta.valid());
        meta.completed[1] = 2;
        meta.segments[1] = (7, 11);
        assert!(!meta.valid());
        meta.segments[1] = (9, 11);
        assert!(!meta.valid());
    }
}
