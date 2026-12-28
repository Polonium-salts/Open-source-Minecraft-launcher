//! HTTP Range 分段下载的数学与单分片 worker。
//!
//! `probe_range_support` 探测服务器是否支持 `206 Partial Content` 并解析重定向
//! 后的最终 URL；`compute_segments` 把文件切成连续不重叠的分片；
//! `fetch_range_into` 是单个分片的下载 worker（带断点续抓、限速令牌桶、
//! 停滞超时、低速换连接与对半切分）。
//!
//! 分片只会**顺序写入自己的字节区间**，永不写区间外，因此多个 worker
//! 同时向同一个 `.part` 的不同偏移写入是安全的；切分出来的子段与父段同样
//! 不重叠。

use std::io::SeekFrom;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};

use futures_util::StreamExt;
use reqwest::header::RANGE;
use tokio::fs;
use tokio::io::{AsyncSeekExt, AsyncWriteExt};

use super::error::DownloadError;
use super::limit::{acquire_thread, consume};
use super::types::{
    HARD_SEGMENT_DEADLINE, SEGMENT_IDLE_TIMEOUT, SEGMENT_MAX_ATTEMPTS, SEGMENT_RESPLIT_MIN,
    SEGMENT_RETRY_BACKOFF_MAX, SEGMENT_SLOW_GRACE, SLOW_STREAM_RATE_BYTES, SLOW_STREAM_WINDOW,
};

/// 支持断点续传的多线程下载探测结果。
#[derive(Debug, Clone)]
pub struct RangeProbe {
    pub final_url: String,
    pub total: u64,
}

/// Probes whether the server supports HTTP Range requests and resolves the final URL
/// (following redirects while preserving byte-range capabilities).
pub async fn probe_range_support(
    client: &'static reqwest::Client,
    url: &str,
    expected_size: Option<u64>,
) -> Result<Option<RangeProbe>, DownloadError> {
    let _slot = acquire_thread().await;
    tokio::time::timeout(SEGMENT_IDLE_TIMEOUT, probe_headers(client, url, expected_size))
        .await
        .map_err(|_| DownloadError::Stalled {
            url: url.into(),
            secs: SEGMENT_IDLE_TIMEOUT.as_secs(),
        })?
}

async fn probe_headers(
    client: &'static reqwest::Client,
    url: &str,
    expected_size: Option<u64>,
) -> Result<Option<RangeProbe>, DownloadError> {
    let probe = client
        .get(url)
        .header(reqwest::header::ACCEPT_ENCODING, "identity")
        .header(RANGE, "bytes=0-0")
        .send()
        .await
        .map_err(|source| DownloadError::ProbeTransport {
            url: url.to_string(),
            source,
        })?;

    if probe.status() == reqwest::StatusCode::NOT_FOUND {
        return Err(DownloadError::Http {
            url: url.to_string(),
            status: 404,
        });
    }

    if matches!(probe.status().as_u16(), 429 | 500 | 502 | 503 | 504) {
        return Err(DownloadError::Http {
            url: url.to_string(),
            status: probe.status().as_u16(),
        });
    }
    let final_url = probe.url().to_string();

    if probe.status() == reqwest::StatusCode::PARTIAL_CONTENT {
        let total = probe
            .headers()
            .get(reqwest::header::CONTENT_RANGE)
            .and_then(|v| v.to_str().ok())
            .and_then(parse_content_range_total)
            .or(expected_size)
            .unwrap_or(0);
        drop(probe);
        if total > 0 {
            return Ok(Some(RangeProbe { final_url, total }));
        }
    } else {
        // When reqwest follows cross-origin redirects (e.g. BMCLAPI, Mojang, Adoptium, Azure CDN),
        // it strips the Range header per standard HTTP client security policy, causing the
        // destination server to return 200 OK.
        // If the URL was redirected, probe the terminal destination URL directly with Range.
        let total_hint = probe
            .headers()
            .get(reqwest::header::CONTENT_LENGTH)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.parse::<u64>().ok())
            .or(expected_size);
        drop(probe);

        if final_url != url {
            let direct = client
                .get(&final_url)
                .header(reqwest::header::ACCEPT_ENCODING, "identity")
                .header(RANGE, "bytes=0-0")
                .send()
                .await
                .map_err(|source| DownloadError::ProbeRedirectTransport {
                    url: final_url.clone(),
                    source,
                })?;

            let terminal_url = direct.url().to_string();
            if direct.status() == reqwest::StatusCode::PARTIAL_CONTENT {
                let total = direct
                    .headers()
                    .get(reqwest::header::CONTENT_RANGE)
                    .and_then(|v| v.to_str().ok())
                    .and_then(parse_content_range_total)
                    .or(total_hint)
                    .unwrap_or(0);
                drop(direct);
                if total > 0 {
                    return Ok(Some(RangeProbe {
                        final_url: terminal_url,
                        total,
                    }));
                }
            }
        }
    }

    Ok(None)
}

/// Separate request size from concurrency: larger downloads keep a backlog
/// so fast connections can pick up additional ranges.
pub fn compute_segments(total: u64, max_threads: usize) -> Vec<(u64, u64)> {
    if total == 0 {
        return Vec::new();
    }
    let workers = max_threads.clamp(1, 64) as u64;
    // Queue extra work for fast connections, while bounding metadata for huge files.
    let count = workers
        .max(total.div_ceil(8 * 1024 * 1024).min(512))
        .min((total / super::types::MIN_SEGMENT_SIZE).max(1));
    let chunk = total.div_ceil(count).max(1);
    let mut ranges = Vec::with_capacity(count as usize);
    let mut start = 0u64;
    while start < total {
        let end = start.saturating_add(chunk - 1).min(total - 1);
        ranges.push((start, end));
        start = end + 1;
    }
    ranges
}

/// 把一个分片对半切成两个，供引擎在尾部并发不足时重新入队。
///
/// 太短的分片不再切，避免尾部退化成大量微小请求。
pub fn split_range(start: u64, end: u64) -> Option<((u64, u64), (u64, u64))> {
    let len = end.saturating_sub(start) + 1;
    if len < 2 * SEGMENT_RESPLIT_MIN {
        return None;
    }
    let mid = start + len / 2;
    Some(((start, mid - 1), (mid, end)))
}

pub fn parse_content_range_total(header_value: &str) -> Option<u64> {
    // Format: "bytes 0-0/123456"
    let (_, total_str) = header_value.rsplit_once('/')?;
    let trimmed = total_str.trim();
    if trimmed == "*" {
        return None;
    }
    trimmed.parse::<u64>().ok()
}

/// UI 展示用：预计会切成多少段（未探测前按尺寸估算）。
pub fn recommended_segments(size: Option<u64>, max_threads: usize) -> u32 {
    match size {
        Some(total) if total >= super::types::MIN_MULTITHREAD_SIZE && max_threads > 1 => {
            compute_segments(total, max_threads).len().min(max_threads) as u32
        }
        None if max_threads > 1 => max_threads.clamp(1, 16) as u32,
        _ => 1,
    }
}

/// 分片抓取的结局。
#[derive(Debug)]
pub enum RangeOutcome {
    /// 整段写完，返回本次实际使用的重试次数。
    Complete(u32),
    /// 分片在 50% 处被切边终止，两个半段应由调用方重新入队。
    Resplit((u64, u64), (u64, u64)),
}

/// 单个分片的下载 worker：把 `bytes={start}-{end}` 写入 `.part` 的对应偏移。
///
/// 三个针对"尾部掉速/卡死"的机制：
///
/// 1. **断点续抓**：每次 attempt 都从 `start + 已写字节` 重新发 Range，
///    而不是丢掉进度重来。否则 256 KB 一片的尾部在 30 秒空闲超时后
///    要重下整片，永远追不上。
/// 2. **低速换连接**：爬坡期后单连接速率低于 `SLOW_STREAM_RATE_BYTES`
///    就主动断开重连（新连接往往换到另一台边缘节点），而不是一直以
///    10 KB/s 磨到结束。
/// 3. **对半切分**：进度过半后若 line 仍然慢，切边返回 `Resplit`，
///    让两个半段各占一个连接跑，把尾部窗口减半。
///
/// `shared` 是所有分片共享的"已写字节"计数器，用于进度上报；它只在
/// 字节真正落盘（或整次 attempt 失败回滚）时变动。
pub(super) async fn fetch_range_into(
    client: &'static reqwest::Client,
    url: &str,
    part: &Path,
    start: u64,
    end: u64,
    shared: &AtomicU64,
    total: u64,
    allow_resplit: bool,
) -> Result<RangeOutcome, DownloadError> {
    // PCL2 `NetTaskThreadCount`: every Range worker counts towards the global cap.
    let seg_len = end - start + 1;
    let mut written: u64 = 0;
    let mut last_err: Option<DownloadError> = None;
    let mut started = None;
    // 整片没有任何有效字节的最长时间 / 最低速率。
    //
    // 旧实现在这里给了 3×30 秒（MAX_RETRIES × SEGMENT_IDLE_TIMEOUT），一个
    // 挂死的分片能让整个文件卡住一分半；现在整个分片级别的停滞上限收敛到
    // `SEGMENT_SLOW_GRACE`（12 秒），超时就把已写进度交给调用方重新入队，
    // 由看门狗决定回退单流还是换源。
    let floor_rate =
        (seg_len as f64 / SEGMENT_SLOW_GRACE.as_secs_f64().max(1.0)).min(SLOW_STREAM_RATE_BYTES);

    for attempt in 0..SEGMENT_MAX_ATTEMPTS {
        if attempt > 0 {
            tokio::time::sleep(segment_backoff(attempt - 1)).await;
        }
        let _slot = acquire_thread().await;
        let started = *started.get_or_insert_with(Instant::now);
        // 分片级停滞：迟迟没有有效进展就交还控制权。
        if super::limit::speed_limit().is_none() && started.elapsed() >= SEGMENT_SLOW_GRACE {
            let progress = written as f64 / started.elapsed().as_secs_f64().max(0.001);
            if progress < floor_rate {
                if written == 0 {
                    return Err(last_err.unwrap_or(DownloadError::SegmentStalled {
                        url: url.to_string(),
                        secs: SEGMENT_SLOW_GRACE.as_secs(),
                    }));
                }
                return Ok(RangeOutcome::Resplit(
                    (start, start + written - 1),
                    (start + written, end),
                ));
            }
        }
        let attempt_started = Instant::now();
        let mut written_this_attempt: u64 = 0;
        let offset = start + written;
        let remaining = seg_len - written;
        if remaining == 0 {
            return Ok(RangeOutcome::Complete(attempt));
        }

        let mut slow_line: Option<DownloadError> = None;
        let mut resplit_at: Option<u64> = None;
        let hard_deadline = started + HARD_SEGMENT_DEADLINE;
        let mut writer = None;
        let res: Result<bool, DownloadError> = async {
            let mut stream = tokio::time::timeout(
                SEGMENT_IDLE_TIMEOUT,
                open_range(client, url, offset, end, total),
            )
            .await
            .map_err(|_| DownloadError::SegmentStalled {
                url: url.into(),
                secs: SEGMENT_IDLE_TIMEOUT.as_secs(),
            })??
                .bytes_stream();
            let mut file = fs::OpenOptions::new()
                .write(true)
                .open(part)
                .await
                .map_err(|source| DownloadError::OpenSegmentFile {
                    path: part.display().to_string(),
                    source,
                })?;
            file.seek(SeekFrom::Start(offset)).await.map_err(|source| {
                DownloadError::SegmentSeek {
                    path: part.display().to_string(),
                    source,
                }
            })?;

            let file = writer.insert(file);
            loop {
                // 硬时限：整次抓取（含所有重试）不得超过 `HARD_SEGMENT_DEADLINE`，
                // 防止"每 25 秒来一小块"的服务器把分片永久占住。
                if super::limit::speed_limit().is_none() && Instant::now() >= hard_deadline {
                    return Err(DownloadError::SegmentDeadline {
                        url: url.to_string(),
                        secs: HARD_SEGMENT_DEADLINE.as_secs(),
                    });
                }
                let next = tokio::time::timeout(SEGMENT_IDLE_TIMEOUT, stream.next())
                    .await
                    .map_err(|_| DownloadError::SegmentStalled {
                        url: url.to_string(),
                        secs: SEGMENT_IDLE_TIMEOUT.as_secs(),
                    })?;
                let Some(chunk) = next else {
                    break;
                };
                let chunk = chunk.map_err(|source| DownloadError::SegmentStreamInterrupted {
                    url: url.to_string(),
                    source,
                })?;
                let len = chunk.len() as u64;
                if written_this_attempt + len > remaining {
                    return Err(DownloadError::SegmentOverflow);
                }
                // PCL2 global token bucket: segmented and single-stream
                // transfers share the same `NetTaskSpeedLimitLeft` budget.
                consume(len).await;
                file.write_all(&chunk)
                    .await
                    .map_err(|source| DownloadError::SegmentWrite {
                        path: part.display().to_string(),
                        source,
                    })?;
                written_this_attempt += len;
                shared.fetch_add(len, Ordering::Relaxed);

                // 低速判定：爬坡期后速率不足则换连接；若已过半则对半切分。
                let elapsed = attempt_started.elapsed();
                if super::limit::speed_limit().is_none() && elapsed >= SLOW_STREAM_WINDOW {
                    let rate = written_this_attempt as f64 / elapsed.as_secs_f64().max(0.001);
                    if rate < SLOW_STREAM_RATE_BYTES {
                        let floored = rate as u64;
                        slow_line = Some(DownloadError::SlowLine {
                            url: url.to_string(),
                            rate: floored,
                            floor: SLOW_STREAM_RATE_BYTES as u64,
                        });
                        if allow_resplit && written_this_attempt * 2 >= remaining {
                            resplit_at = Some(offset + written_this_attempt);
                        }
                        break;
                    }
                }
            }

            if written_this_attempt == remaining {
                return Ok(true);
            }
            if resplit_at.is_some() {
                return Err(DownloadError::SegmentResplit);
            }
            if let Some(slow) = slow_line {
                return Err(slow);
            }
            Err(DownloadError::SegmentShort {
                expected: remaining,
                actual: written_this_attempt,
            })
        }
        .await;

        // A retry starts at the received offset. Flush even after a transport
        // error, before acknowledging a prefix or reopening at that offset.
        if let Some(mut file) = writer {
            file.flush()
                .await
                .map_err(|source| DownloadError::SegmentFlush {
                    path: part.display().to_string(),
                    source,
                })?;
        }
        drop(_slot);
        match res {
            Err(error) if error.is_storage_failure() || matches!(error, DownloadError::Incomplete) => {
                return Err(error);
            }
            // `true` 同时出现在 Ok 与错误恢复两种结局里；"是否写完"始终由
            // `written` 与 `seg_len` 的比较决定。
            Ok(_) => {
                written += written_this_attempt;
                if written >= seg_len {
                    return Ok(RangeOutcome::Complete(attempt));
                }
                last_err = Some(DownloadError::SegmentShort {
                    expected: seg_len,
                    actual: written,
                });
            }
            Err(DownloadError::SegmentResplit) => {
                written += written_this_attempt;
                let cut = resplit_at.expect("Resplit 必须先记录切点");
                // 切点可能已经等于段尾（恰好写完），此时按完成处理。
                if cut > end || written >= seg_len {
                    return Ok(RangeOutcome::Complete(attempt));
                }
                return Ok(RangeOutcome::Resplit((start, cut - 1), (cut, end)));
            }
            Err(error) => {
                written += written_this_attempt;
                if matches!(&error, DownloadError::SegmentHttp { status: 403 | 404 | 416, .. }) {
                    // 416 说明我们请求的区间已经超出文件：不应再重试。
                    return Err(error);
                }
                if let DownloadError::SegmentHttp { status, .. } = &error {
                    if matches!(status, 429 | 503) {
                        tokio::time::sleep(Duration::from_secs(2)).await;
                    }
                }
                // 慢速线路在 attempt 之间退避，让新连接有机会落到别的边缘节点。
                if matches!(&error, DownloadError::SlowLine { .. }) {
                    let backoff = segment_backoff(u32::from(written > 0));
                    tokio::time::sleep(backoff).await;
                }
                last_err = Some(error);
            }
        }
    }

    // 全部 attempt 用尽但已写了大半：交给调用方按"剩余区间"重新入队，
    // 比整段失败再从头下要划算得多。
    if written > 0 {
        return Ok(RangeOutcome::Resplit(
            (start, start + written - 1),
            (start + written, end),
        ));
    }
    Err(last_err.unwrap_or(DownloadError::SegmentShort {
        expected: seg_len,
        actual: 0,
    }))
}

/// 分段重试退避：`300ms * 2^n`，封顶 `SEGMENT_RETRY_BACKOFF_MAX`。
pub fn segment_backoff(attempt: u32) -> Duration {
    let millis = 300u64.saturating_mul(1u64 << attempt.min(6));
    Duration::from_millis(millis).min(SEGMENT_RETRY_BACKOFF_MAX)
}

/// 打开一个 Range 请求并处理"重定向后 Range 被剥离、返回 200"的情况。
///
/// 返回类型直接来自 `reqwest::Response::bytes_stream`，不需要额外声明
/// `bytes` 依赖。
async fn open_range(
    client: &'static reqwest::Client,
    url: &str,
    start: u64,
    end: u64,
    total: u64,
) -> Result<reqwest::Response, DownloadError> {
    let response = client
        .get(url)
        .header(reqwest::header::ACCEPT_ENCODING, "identity")
        .header(RANGE, format!("bytes={start}-{end}"))
        .send()
        .await
        .map_err(|source| DownloadError::SegmentTransport {
            url: url.to_string(),
            source,
        })?;

    // If a redirect occurred and the target returned 200 (due to Range header being stripped on redirect),
    // reissue the Range request directly to the redirected target.
    let redirected_url = response.url().to_string();
    let response = if response.status() == reqwest::StatusCode::OK && redirected_url != url {
        drop(response);
        client
            .get(&redirected_url)
            .header(reqwest::header::ACCEPT_ENCODING, "identity")
            .header(RANGE, format!("bytes={start}-{end}"))
            .send()
            .await
            .map_err(|source| DownloadError::SegmentRedirectTransport {
                url: redirected_url.clone(),
                source,
            })?
    } else {
        response
    };

    if response.status() != reqwest::StatusCode::PARTIAL_CONTENT {
        return Err(DownloadError::SegmentHttp {
            url: url.to_string(),
            status: response.status().as_u16(),
        });
    }
    let expected = format!("bytes {start}-{end}/{total}");
    if response
        .headers()
        .get(reqwest::header::CONTENT_RANGE)
        .and_then(|v| v.to_str().ok())
        != Some(expected.as_str())
    {
        return Err(DownloadError::Incomplete);
    }
    Ok(response)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_content_range_header() {
        assert_eq!(
            parse_content_range_total("bytes 0-0/31457280"),
            Some(31_457_280)
        );
        assert_eq!(parse_content_range_total("bytes 0-1023/*"), None);
        assert_eq!(parse_content_range_total("invalid"), None);
    }

    #[test]
    fn splits_bytes_into_contiguous_non_overlapping_segments() {
        let total = 10_000_000;
        let segments = compute_segments(total, 8);
        assert!(segments.len() <= 8);
        assert!(segments.len() >= 7, "segments={segments:?}");
        assert_eq!(segments.first().unwrap().0, 0);
        assert_eq!(segments.last().unwrap().1, total - 1);
        let mut expected_start = 0;
        let mut sum = 0;
        for (start, end) in &segments {
            assert_eq!(*start, expected_start);
            assert!(end >= start);
            sum += end - start + 1;
            expected_start = end + 1;
        }
        assert_eq!(sum, total);
    }

    #[test]
    fn every_byte_belongs_to_exactly_one_initial_segment() {
        for total in [1u64, 2, 1023, 1_048_576, 1_048_577, 7_654_321, 100_000_003] {
            for threads in [1usize, 2, 3, 7, 16, 64] {
                let segments = compute_segments(total, threads);
                let mut covered = 0u64;
                for (index, (start, end)) in segments.iter().enumerate() {
                    assert!(*end >= *start);
                    assert!(*end < total);
                    if index > 0 {
                        assert_eq!(*start, segments[index - 1].1 + 1, "分片必须首尾相接");
                    }
                    covered += end - start + 1;
                }
                assert_eq!(covered, total, "total={total} threads={threads}");
            }
        }
    }

    #[test]
    fn resplit_halves_a_range_without_gaps_or_overlap() {
        let (left, right) = split_range(0, 4_000_000 - 1).expect("4 MB 应该可以切");
        assert_eq!(left.0, 0);
        assert_eq!(left.1 + 1, right.0);
        assert_eq!(right.1, 3_999_999);
        // 太短的不切。
        assert!(split_range(0, SEGMENT_RESPLIT_MIN - 1).is_none());
    }

    #[test]
    fn resplit_is_idempotent_on_arbitrary_offsets() {
        let (left, right) = split_range(1_234_567, 5_555_555).expect("应该可以切");
        assert!(left.1 < right.0);
        assert_eq!(left.1 + 1, right.0);
        assert_eq!(left.0, 1_234_567);
        assert_eq!(right.1, 5_555_555);
    }

    #[test]
    fn retry_backoff_grows_then_caps() {
        assert_eq!(segment_backoff(0), Duration::from_millis(300));
        assert_eq!(segment_backoff(1), Duration::from_millis(600));
        assert_eq!(segment_backoff(2), Duration::from_millis(1_200));
        assert_eq!(segment_backoff(6), SEGMENT_RETRY_BACKOFF_MAX);
        assert_eq!(segment_backoff(30), SEGMENT_RETRY_BACKOFF_MAX);
    }
}
