//! 下载执行引擎：统一的 `download(DownloadRequest)` 入口。
//!
//! 吸收了重构前四条入口（`download_file` / `download_file_with_mirrors` /
//! `download_file_multithreaded` / `download_file_resumable`）的全部行为：
//!
//! 1. 解析下载源列表（显式传入，或按用户偏好生成 BMCLAPI/官方 CDN 镜像链）；
//! 2. 直连客户端逐源尝试（系统代理只会把大流量绕远路）；
//! 3. 每源先探测 HTTP Range：大文件走**共享任务队列**的分段并行下载
//!    （在飞上限内任一分片完成就立刻补抓下一段、尾部自动细分、
//!    分片内断点续抓、低速换连接），`resume: true` 时把分片布局与完成进度
//!    记入断点续传旁车文件；
//! 4. 小文件单流下载（停滞超时、低速换连接、≤64 KiB 内存缓冲、流式 SHA-1）；
//! 5. `FileChecker` 尺寸/SHA-1 校验通过后原子改名提交；
//! 6. 直连失败且属于连接层错误时，整条源链经系统代理客户端重放。
//!
//! # 为什么"快下完了却只剩几十 KB/s"
//!
//! 旧实现把文件一次性切成 N 段、同时开 N 个 worker，跑完即止。于是：
//! 最后几个分片落在慢线路上时，其余连接全部闲置，整条下载的瞬时速度
//! 就等于那一个慢分片的 10~50 KB/s；分片失败还会丢掉已写进度从 0 重下。
//! 现在改为任务队列 + 在飞上限 + 尾部细分 + 断点续抓，闲置的连接会去
//! 分担最慢的那一段。同时镜像源的失败分类不再把"慢"当成"坏"永久禁用，
//! 避免后续文件全部被压到最后一个最慢的源上。
//!
//! 单流下载同步计算 SHA-1。分片直接写入同一个文件，按已刷新的连续前缀
//! 流式校验，避免在网络完成之后才启动整文件扫描。

use std::collections::VecDeque;
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Instant;

use futures_util::StreamExt;
use futures_util::future::BoxFuture;
use sha1::{Digest, Sha1};
use tokio::fs;
use tokio::io::AsyncWriteExt;

use super::DownloadRequest;
use super::error::{
    DownloadError, classify_source_failure, proxy_retry_worthwhile, should_disable_source,
};
use super::limit::{acquire_thread, consume, record_connect, thread_limit};
use super::resume::{
    ResumeMeta, discard_partial, read_resume_meta, resume_meta_path, write_resume_meta,
};
use super::segments::{
    RangeOutcome, RangeProbe, compute_segments, fetch_range_into, probe_range_support,
    segment_backoff,
};
use super::source::{NetSource, is_bmclapi, per_file_threads, preferred_urls, sources_for};
use super::task::{self, DownloadTask, NetFile, NetState, format_download_failure};
use super::types::{
    MAX_RETRIES, MIN_MULTITHREAD_SIZE, SEGMENT_IDLE_TIMEOUT, SEGMENT_MIN_RATE_BYTES,
    SEGMENT_RESPLIT_MIN, SEGMENT_SLOW_GRACE, SEGMENT_WATCHDOG_INTERVAL, SLOW_STREAM_RATE_BYTES,
    SLOW_STREAM_WINDOW,
};
use super::verify::{FileChecker, part_path, verify_and_commit};
use crate::net::{client, direct_client};

/// 一个待抓取的分片任务。
#[derive(Debug, Clone, Copy)]
struct SegmentJob {
    start: u64,
    end: u64,
    /// 已参与过几次切分：超过上限不再切，防止切出大量微小请求。
    splits: u8,
}

impl SegmentJob {
    fn len(self) -> u64 {
        self.end - self.start + 1
    }
}

/// 一次分片抓取的结局（`BoxFuture` 保留 `&mut` 借用，从而支持 `select!`，
/// 同时保持 `Send` 以满足上游 `tokio::spawn` 的要求）。
type SegmentOutcome = (SegmentJob, Result<RangeOutcome, DownloadError>);
type SegmentFuture<'a> = BoxFuture<'a, SegmentOutcome>;

// ---------------------------------------------------------------------------
// 进度上报：单调钳制（所有旧入口共用的包装语义）
// ---------------------------------------------------------------------------

/// 包装调用方的进度回调：total 只增不减、done 单调递增、delta 非负。
/// 与旧入口逐字节相同的钳制语义，引擎内部只需"每收到一块就上报"。
/// 同时把字节记账与 `Downloading` 状态写入任务状态机（按 100 ms 节流）。
struct Monotonic<'a> {
    inner: Option<&'a mut (dyn FnMut(u64, u64, u64) + Send)>,
    task: Option<Arc<DownloadTask>>,
    max_done: u64,
    max_total: u64,
}

impl<'a> Monotonic<'a> {
    fn new(
        inner: Option<&'a mut (dyn FnMut(u64, u64, u64) + Send)>,
        expected_size: Option<u64>,
        task: Option<Arc<DownloadTask>>,
    ) -> Self {
        Self {
            inner,
            task,
            max_done: 0,
            max_total: expected_size.unwrap_or(0),
        }
    }

    fn emit(&mut self, done: u64, total: u64) {
        if total > self.max_total {
            self.max_total = total;
        }
        let clamped_done = if self.max_total > 0 {
            done.min(self.max_total)
        } else {
            done
        };
        let monotonic_done = clamped_done.max(self.max_done);
        let monotonic_delta = monotonic_done.saturating_sub(self.max_done);
        self.max_done = monotonic_done;
        if let Some(task) = self.task.as_ref() {
            task.set_state(NetState::Downloading);
            let size = (self.max_total > 0).then_some(self.max_total as i64);
            task.record_progress(monotonic_done, size);
        }
        if let Some(cb) = self.inner.as_mut() {
            cb(monotonic_done, self.max_total, monotonic_delta);
        }
    }
}

// ---------------------------------------------------------------------------
// 统一入口
// ---------------------------------------------------------------------------

/// RAII 注销：任务结束（成功或失败）后从注册表移除，避免泄漏视图。
struct TaskGuard {
    id: u64,
}

impl Drop for TaskGuard {
    fn drop(&mut self) {
        task::unregister(self.id);
    }
}

// Only endpoint-wide failures affect other files. Never store paths or signed queries.
#[derive(Default)]
struct MirrorHealth(std::collections::HashMap<String, (u8, Instant)>);

impl MirrorHealth {
    fn record(&mut self, origin: String, failed: bool, now: Instant) {
        if !failed {
            self.0.remove(&origin);
            return;
        }
        if self.0.len() >= 128 {
            self.0.retain(|_, (_, at)| now.duration_since(*at).as_secs() < 30);
            if self.0.len() >= 128 && !self.0.contains_key(&origin) { return; }
        }
        let (count, last) = self.0.entry(origin).or_insert((0, now));
        *count = if now.duration_since(*last).as_secs() >= 30 { 1 } else { count.saturating_add(1) };
        *last = now;
    }

    fn cooling(&self, origin: &str, now: Instant) -> bool {
        self.0.get(origin).is_some_and(|(count, last)| {
            *count >= 2 && now.duration_since(*last).as_secs() < 30
        })
    }
}

fn mirror_origin(url: &str) -> String {
    reqwest::Url::parse(url).map(|url| url.origin().ascii_serialization()).unwrap_or_default()
}

fn mirror_health() -> &'static std::sync::Mutex<MirrorHealth> {
    static HEALTH: std::sync::OnceLock<std::sync::Mutex<MirrorHealth>> = std::sync::OnceLock::new();
    HEALTH.get_or_init(Default::default)
}

#[test]
fn cooldown_is_temporary_and_scoped_to_an_origin() {
    let mut health = MirrorHealth::default();
    let now = Instant::now();
    let origin = mirror_origin("https://example.org/a?private=value");
    assert_eq!(origin, "https://example.org");
    health.record(origin.clone(), true, now);
    assert!(!health.cooling(&origin, now));
    health.record(origin.clone(), true, now);
    assert!(health.cooling(&origin, now));
    assert!(!health.cooling("https://example.org:8443", now));
    assert!(!health.cooling(&origin, now + std::time::Duration::from_secs(31)));
    health.record(origin.clone(), false, now);
    assert!(!health.cooling(&origin, now));
}

/// 执行一次下载。见模块文档了解完整流程。
pub async fn download(req: DownloadRequest<'_>) -> Result<u64, DownloadError> {
    let threads = req
        .threads
        .unwrap_or_else(|| per_file_threads(req.expected_size))
        .clamp(1, 64);
    let mut chain = req
        .sources
        .clone()
        .unwrap_or_else(|| preferred_urls(&req.url));
    if chain.len() > 1 {
        if let Ok(health) = mirror_health().lock() {
            let now = Instant::now();
            chain.sort_by_key(|url| health.cooling(&mirror_origin(url), now));
        }
    }

    // PCL2 `NetFile` 任务状态机（阶段 4 激活）：每次下载在注册表中持有一个
    // 任务记录，`get_download_stats` 据此暴露活跃任务视图。
    let checker = FileChecker::from_download(req.expected_size, req.expected_sha1.as_deref());
    let task = task::register(NetFile::new(&req.dest, chain.clone(), checker));
    let _guard = TaskGuard { id: task.id };
    let mut progress = Monotonic::new(req.on_progress, req.expected_size, Some(task.clone()));

    // 第一轮直接连：系统代理只会把下载流量绕远路。
    let direct_error = match download_through_sources(
        direct_client(),
        sources_for(chain.clone()),
        &req.dest,
        req.expected_sha1.as_deref(),
        req.expected_size,
        threads,
        req.resume,
        req.retry_counter,
        Some(task.as_ref()),
        &mut progress,
    )
    .await
    {
        Ok(bytes) => {
            task.set_state(NetState::Finished);
            return Ok(bytes);
        }
        Err(err) => err,
    };

    // 直连被挡（只能走代理的网络、代理软件把直连流量丢进黑洞）时，用系统代理
    // 把整条镜像链再跑一遍；404、校验不符这类错误换代理也没用，直接返回。
    if !proxy_retry_worthwhile(&direct_error) {
        return Err(direct_error);
    }
    task.clear_error();
    let result = download_through_sources(
        client(),
        sources_for(chain),
        &req.dest,
        req.expected_sha1.as_deref(),
        req.expected_size,
        threads,
        req.resume,
        req.retry_counter,
        Some(task.as_ref()),
        &mut progress,
    )
    .await;
    if result.is_ok() {
        task.set_state(NetState::Finished);
    }
    result
}

/// 按 `NetSource` 顺序逐个尝试一条线上的镜像。
///
/// PCL2 `NetFile.Sources`: each mirror keeps its own FailCount / IsFailed /
/// Error, so the failure classification below mirrors `SourceFail` instead
/// of discarding every error but the last one.
#[allow(clippy::too_many_arguments)]
async fn download_through_sources(
    client: &'static reqwest::Client,
    mut sources: Vec<NetSource>,
    dest: &Path,
    expected_sha1: Option<&str>,
    expected_size: Option<u64>,
    threads: usize,
    resume: bool,
    retry_counter: Option<&AtomicU64>,
    task: Option<&DownloadTask>,
    progress: &mut Monotonic<'_>,
) -> Result<u64, DownloadError> {
    let limit = thread_limit();

    let mut fail_count = 0u32;
    let mut last_error: Option<DownloadError> = None;
    for index in 0..sources.len() {
        if sources[index].is_failed {
            continue;
        }
        // PCL2 `NetState::Connecting`：开始尝试下一条镜像。
        if let Some(task) = task {
            task.set_state(NetState::Connecting);
        }
        let candidate = sources[index].url.clone();
        if index > 0 {
            if let Some(counter) = retry_counter {
                counter.fetch_add(1, Ordering::Relaxed);
            }
        }
        match download_from_source(
            client,
            &candidate,
            index + 1 < sources.len(),
            dest,
            expected_sha1,
            expected_size,
            threads,
            resume,
            retry_counter,
            task,
            progress,
        )
        .await
        {
            Ok(bytes) => {
                if let Ok(mut health) = mirror_health().lock() {
                    health.record(mirror_origin(&candidate), false, Instant::now());
                }
                return Ok(bytes);
            }
            Err(err) => {
                if err.is_line_quality() && !matches!(err, DownloadError::Incomplete) {
                    if let Ok(mut health) = mirror_health().lock() {
                        health.record(mirror_origin(&candidate), true, Instant::now());
                    }
                }
                if err.is_storage_failure() { return Err(err); }
                let text = err.to_string();
                fail_count += 1;
                let failure = classify_source_failure(&err);
                // 只有"这个源确实不可修复"才封；慢速线路只降权，后面的
                // 文件还会再试它（见 `should_disable_source`）。
                let disable = should_disable_source(
                    failure,
                    fail_count,
                    0,
                    limit,
                    is_bmclapi(&candidate),
                    false,
                ) && !err.is_line_quality();
                if disable {
                    sources[index].mark_failed(text);
                } else {
                    sources[index].fail_count += 1;
                    sources[index].error = Some(text);
                }
                last_error = Some(err);
            }
        }
    }

    // 全部源失败：任务记录里存一份 PCL2 `LoaderDownload.OnFail` 风格的逐源
    // 报告；返回给调用方的仍是最后一个错误（Display 与旧实现逐字节一致）。
    if let Some(task) = task {
        task.record_error_report(format_download_failure(dest, &sources));
    }
    Err(last_error.unwrap_or(DownloadError::NoSource))
}

/// 从单个 URL 下载：探测 Range → 分段并行（或断点续传）→ 单流回退。
#[allow(clippy::too_many_arguments)]
async fn download_from_source(
    client: &'static reqwest::Client,
    url: &str,
    has_alternate: bool,
    dest: &Path,
    expected_sha1: Option<&str>,
    expected_size: Option<u64>,
    threads: usize,
    resume: bool,
    retry_counter: Option<&AtomicU64>,
    task: Option<&DownloadTask>,
    progress: &mut Monotonic<'_>,
) -> Result<u64, DownloadError> {
    if let Some(parent) = dest.parent() {
        if !parent.is_dir() {
            fs::create_dir_all(parent)
                .await
                .map_err(|source| DownloadError::CreateDir {
                    path: parent.display().to_string(),
                    source,
                })?;
        }
    }

    let part = part_path(dest);
    let threads = threads.clamp(1, 64).min(thread_limit() as usize);

    // 大文件（或大小未知）先探测 HTTP Range，尝试分段并行下载。
    let mut segmented_plan: Option<(RangeProbe, Vec<(u64, u64)>)> = None;
    let should_try_segmented = (threads > 1 || (resume && expected_size.is_some()))
        && expected_size
            .map(|s| s >= MIN_MULTITHREAD_SIZE)
            .unwrap_or(true);
    if should_try_segmented {
        match probe_range_support(client, url, expected_size).await {
            Ok(Some(probe)) => {
                let segments = if probe.total >= MIN_MULTITHREAD_SIZE
                    && expected_size.is_none_or(|size| size == probe.total)
                {
                    compute_segments(probe.total, threads.max(2))
                } else {
                    Vec::new()
                };
                if !segments.is_empty() {
                    segmented_plan = Some((probe, segments));
                }
            }
            // 不支持 Range / 探测失败：旧实现记一次重试后回退单流。
            Ok(None) => {}
            Err(err) => {
                if let Some(counter) = retry_counter {
                    counter.fetch_add(1, Ordering::Relaxed);
                }
                // 404 不值得再回退单流：必然还是 404。
                if has_alternate || matches!(&err, DownloadError::Http { status: 404, .. }) {
                    return Err(err);
                }
            }
        }
    }

    if let Some((probe, segments)) = segmented_plan {
        // PCL2 `NetState::Reading`：已确认这条线路支持 Range，准备并行抓取。
        if let Some(task) = task {
            task.set_state(NetState::Reading);
        }
        match segmented_download(
            client,
            &probe.final_url,
            dest,
            &part,
            probe.total,
            &segments,
            threads,
            resume,
            expected_sha1,
            retry_counter,
            task,
            progress,
        )
        .await
        {
            Ok(bytes) => return Ok(bytes),
            Err(err) if err.is_line_quality() && !has_alternate => {
                // 分段线路被打死：清掉现场，交给单流回退（它有自己的低速换连接）。
                if let Some(counter) = retry_counter {
                    counter.fetch_add(1, Ordering::Relaxed);
                }
            }
            Err(err) => return Err(err),
        }
    }
    // Falling back must not truncate an intact resumable file on a failed GET.
    let preserve = resume && read_resume_meta(&part).await.is_some();
    let stream_part = if preserve { part_path(&part) } else { part.clone() };

    // 单流下载，带自动重试。
    let result = single_stream_with_retries(
        client,
        url,
        has_alternate,
        dest,
        &stream_part,
        expected_sha1,
        expected_size,
        retry_counter,
        task,
        progress,
    )
    .await;
    if result.is_ok() {
        if preserve {
            discard_partial(&part).await;
        } else {
            let _ = fs::remove_file(resume_meta_path(&part)).await;
        }
    }
    result
}

/// 分段下载入口：调度分片抓取，完成后交给 PCL2 `verify_and_commit` 校验并提交。
///
#[allow(clippy::too_many_arguments)]
async fn segmented_download(
    client: &'static reqwest::Client,
    final_url: &str,
    dest: &Path,
    part: &Path,
    total: u64,
    segments: &[(u64, u64)],
    workers: usize,
    resume: bool,
    expected_sha1: Option<&str>,
    retry_counter: Option<&AtomicU64>,
    task: Option<&DownloadTask>,
    progress: &mut Monotonic<'_>,
) -> Result<u64, DownloadError> {
    let identity = match expected_sha1.filter(|v| !v.is_empty()) {
        Some(hash) => format!("sha1:{}", hash.to_ascii_lowercase()),
        None => format!("url:{:x}", Sha1::digest(final_url.as_bytes())),
    };
    let written = AtomicU64::new(0);
    let (prefix, rx) = tokio::sync::watch::channel(0u64);
    let transfer = async {
        let fetch = segmented_fetch(
            client,
            final_url,
            part,
            total,
            segments,
            &identity,
            resume,
            retry_counter,
            workers,
            &written,
            &prefix,
        );
        tokio::pin!(fetch);
        let mut tick = tokio::time::interval(std::time::Duration::from_millis(80));
        tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            tokio::select! {
                result = &mut fetch => {
                    let size = result?;
                    progress.emit(size, total);
                    if let Some(task) = task { task.set_state(NetState::Merging); }
                    prefix.send_replace(total);
                    break Ok::<_, DownloadError>(size);
                }
                _ = tick.tick() => {
                    let done = written.load(Ordering::Relaxed).min(total);
                    if done > progress.max_done { progress.emit(done, total); }
                }
            }
        }
    };
    let verify = async {
        if expected_sha1.is_none() {
            return Ok(None);
        }
        super::verify::hash_ready_prefix(part, total, rx)
            .await
            .map(Some)
    };
    let (downloaded, digest) = tokio::try_join!(transfer, verify)?;

    if downloaded != total {
        return Err(DownloadError::Incomplete);
    }

    if let Err(error) = verify_and_commit(
        part,
        dest,
        total,
        Some(total),
        expected_sha1,
        digest.as_deref(),
    )
    .await
    {
        if matches!(error, DownloadError::Verify(_)) {
            discard_partial(part).await;
        }
        return Err(error);
    }
    let _ = fs::remove_file(resume_meta_path(part)).await;
    Ok(total)
}

/// 分段抓取核心：共享任务队列 + 在飞上限 + 尾部细分 + 断点续抓。
#[allow(clippy::too_many_arguments)]
async fn segmented_fetch(
    client: &'static reqwest::Client,
    url: &str,
    part: &Path,
    total: u64,
    initial: &[(u64, u64)],
    identity: &str,
    resume: bool,
    retry_counter: Option<&AtomicU64>,
    workers: usize,
    written: &AtomicU64,
    prefix: &tokio::sync::watch::Sender<u64>,
) -> Result<u64, DownloadError> {
    // 断点续传：布局与已完成分片必须整套沿用，否则下标对不上。
    let mut state = if resume {
        match read_resume_meta(part).await {
            Some(existing) if existing.total == total && existing.identity == identity => existing,
            _ => ResumeMeta {
                identity: identity.into(),
                total,
                segments: initial.to_vec(),
                completed: Vec::new(),
                done_bytes: 0,
            },
        }
    } else {
        ResumeMeta {
            identity: identity.into(),
            total,
            segments: initial.to_vec(),
            completed: Vec::new(),
            done_bytes: 0,
        }
    };

    let preallocated = fs::metadata(part)
        .await
        .map(|info| info.len() == total)
        .unwrap_or(false);
    if !preallocated || state.done_bytes == 0 {
        discard_partial(part).await;
        let file =
            fs::File::create(part)
                .await
                .map_err(|source| DownloadError::CreateSegmentFile {
                    path: part.display().to_string(),
                    source,
                })?;
        file.set_len(total)
            .await
            .map_err(|source| DownloadError::Preallocate {
                path: part.display().to_string(),
                source,
            })?;
        state.completed.clear();
        state.done_bytes = 0;
        state.segments = initial.to_vec();
    }

    written.store(state.done_bytes.min(total), Ordering::Relaxed);
    let mut in_flight: futures_util::stream::FuturesUnordered<SegmentFuture<'_>> =
        futures_util::stream::FuturesUnordered::new();

    let mut pending: VecDeque<SegmentJob> = state
        .segments
        .iter()
        .enumerate()
        .filter(|(index, _)| state.missing(*index as u32))
        .map(|(_, range)| SegmentJob {
            start: range.0,
            end: range.1,
            splits: 0,
        })
        .collect();

    let max_workers = workers.clamp(1, 64);
    let mut cap = max_workers;
    let mut healthy_windows = 0u8;
    let mut checkpoint = Instant::now();
    let mut saved_bytes = state.done_bytes;
    let mut ready = std::collections::BTreeMap::new();
    for &index in &state.completed {
        if let Some(&(start, end)) = state.segments.get(index as usize) {
            ready.insert(start, end + 1);
        }
    }
    let mut contiguous = 0;
    let mut failure: Option<DownloadError> = None;
    let mut stalled = false;
    let mut retries: u64 = 0;

    let started = Instant::now();
    // 续传已经写入的部分不能计入第一个采样窗口的速率。
    let mut window_done = state.done_bytes;
    let mut last_tick = started;
    let mut ticker = tokio::time::interval(SEGMENT_WATCHDOG_INTERVAL);
    ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    ticker.tick().await;

    'schedule: loop {
        while let Some(end) = ready.remove(&contiguous) {
            contiguous = end;
        }
        if contiguous > *prefix.borrow() {
            prefix.send_replace(contiguous);
        }
        if resume
            && state.done_bytes != saved_bytes
            && !is_done(&state)
            && (saved_bytes == 0 || checkpoint.elapsed() >= std::time::Duration::from_millis(500))
        {
            write_resume_meta(part, &state).await?;
            saved_bytes = state.done_bytes;
            checkpoint = Instant::now();
        }
        // 补满在飞 worker：队列有活、且没有待处理的失败。
        while failure.is_none() && in_flight.len() < cap {
            let Some(job) = pending.pop_front() else {
                break;
            };
            in_flight.push(spawn_segment(client, url, part, job, written, total));
        }
        if in_flight.is_empty() {
            break;
        }
        // 队列里还有分片 = 连接没跑满；此时总速率低只说明线路整体慢。
        let ramping = !pending.is_empty() && failure.is_none();

        tokio::select! {
            finished = in_flight.next() => {
                let Some((job, outcome)) = finished else { break 'schedule };
                match outcome {
                    Ok(RangeOutcome::Complete(attempts)) => {
                        retries += u64::from(attempts);
                        register_complete(&mut state, job);
                        if prefix.receiver_count() > 0 { ready.insert(job.start, job.end + 1); }
                    }
                    Ok(RangeOutcome::Resplit(left, right)) => {
                        // 关键：只有 left 是已写入的，right 尚未写入。
                        // 绝不能把整个父段登记完成，否则哈希流水线会把
                        // `.part` 里还没写的区间当成数据算进去 → SHA-1 不符。
                        if let Some(index) = state
                            .segments
                            .iter()
                            .position(|(s, e)| *s == job.start && *e == job.end)
                        {
                            state.segments[index] = left;
                            if state.missing(index as u32) {
                                state.completed.push(index as u32);
                                state.done_bytes += left.1 - left.0 + 1;
                            }
                            if right.1 >= right.0 {
                                state.segments.push(right);
                                pending.push_back(SegmentJob {
                                    start: right.0,
                                    end: right.1,
                                    splits: job.splits + 1,
                                });
                            }
                        }
                        if prefix.receiver_count() > 0 { ready.insert(left.0, left.1 + 1); }
                    }
                    Err(error) => {
                        failure = Some(error);
                    }
                }
            }
            _ = ticker.tick(), if failure.is_none() => {
                let now = Instant::now();
                let done = written.load(Ordering::Relaxed);
                let delta = done.saturating_sub(window_done) as f64;
                let elapsed = (now - last_tick).as_secs_f64().max(0.001);
                window_done = done;
                last_tick = now;
                // 爬坡期内（队列还有分片）只看"整体完全没动静"；
                // 全部入队后的尾部阶段才判定是否放弃多线程。
                if super::limit::speed_limit().is_some() || started.elapsed() < SEGMENT_SLOW_GRACE {
                    continue;
                }
                // Do not cancel active writers. Reduce only the number of new requests.
                if ramping {
                    if delta / elapsed < SEGMENT_MIN_RATE_BYTES * in_flight.len() as f64 {
                        cap = cap.div_ceil(2);
                        healthy_windows = 0;
                    } else {
                        healthy_windows += 1;
                        if healthy_windows >= 2 {
                            cap = (cap + 1).min(max_workers);
                            healthy_windows = 0;
                        }
                    }
                    continue;
                }
                if delta / elapsed < SEGMENT_MIN_RATE_BYTES {
                    stalled = true;
                    break 'schedule;
                }
            }
        }
    }

    // 未跑完的在飞分片直接丢弃（连接立刻释放）。
    drop(in_flight);

    if retries > 0 {
        if let Some(counter) = retry_counter {
            counter.fetch_add(retries, Ordering::Relaxed);
        }
    }

    if stalled {
        if resume { write_resume_meta(part, &state).await?; }
        return Err(DownloadError::Incomplete);
    }

    // 还有没下完的：逐段补抓（单连接，仍带低速换连接与断点续抓）。
    if let Some(error) = failure.take() {
        if error.is_storage_failure() { return Err(error); }
        failure = Some(error);
    }
    if !is_done(&state) {
        let leftover: Vec<(u64, u64)> = state
            .segments
            .iter()
            .enumerate()
            .filter(|(index, _)| state.missing(*index as u32))
            .map(|(_, range)| *range)
            .collect();
        for (start, end) in leftover {
            let job = SegmentJob {
                start,
                end,
                splits: 0,
            };
            match fetch_range_into(client, url, part, start, end, written, total, true).await {
                Ok(RangeOutcome::Complete(_)) => {
                    register_complete(&mut state, job);
                    if resume {
                        write_resume_meta(part, &state).await?;
                    }
                }
                Ok(RangeOutcome::Resplit(left, right)) => {
                    // 与调度主循环一致：left 已写入、right 未写入。
                    // 只登记 left 并摊平进哈希链，right 才需要重新抓。
                    if let Some(index) = state
                        .segments
                        .iter()
                        .position(|(s, e)| *s == job.start && *e == job.end)
                    {
                        state.segments[index] = left;
                        if state.missing(index as u32) {
                            state.completed.push(index as u32);
                            state.done_bytes += left.1 - left.0 + 1;
                        }
                    }
                    if right.1 >= right.0 {
                        let half = SegmentJob {
                            start: right.0,
                            end: right.1,
                            splits: job.splits + 1,
                        };
                        state.segments.push((right.0, right.1));
                        match fetch_range_into(
                            client, url, part, right.0, right.1, written, total, false,
                        )
                        .await
                        {
                            Ok(RangeOutcome::Complete(_)) => {
                                register_complete(&mut state, half);
                            }
                            Ok(RangeOutcome::Resplit(_, _)) | Err(_) => {
                                failure = Some(DownloadError::Incomplete);
                            }
                        }
                    }
                    if resume {
                        write_resume_meta(part, &state).await?;
                    }
                }
                Err(error) => {
                    failure = Some(error);
                    break;
                }
            }
        }
    }

    if resume && !is_done(&state) {
        write_resume_meta(part, &state).await?;
    }

    if !is_done(&state) {
        // 保留 `.part` 与旁车文件：下次（或下一条镜像）接着补，而不是从 0 重来。
        return Err(failure.unwrap_or(DownloadError::Incomplete));
    }

    Ok(total)
}

fn is_done(state: &ResumeMeta) -> bool {
    state.completed.len() >= state.segments.len()
}

/// 登记一个已完成区间。返回它**新增**覆盖的字节范围（续接部分），供旁车包摊平。
///
/// 契约：调用方保证该区间内的字节已经写入 `.part`。
fn register_complete(state: &mut ResumeMeta, job: SegmentJob) -> Option<(u64, u64)> {
    if let Some(index) = state
        .segments
        .iter()
        .position(|(start, end)| *start == job.start && *end == job.end)
    {
        if !state.missing(index as u32) {
            return None;
        }
        state.completed.push(index as u32);
        state.done_bytes += job.len();
        return Some((job.start, job.end));
    }
    // 切分后落地的子段：登记为新段（父段的未覆盖部分另行入队）。
    if state
        .segments
        .iter()
        .any(|(s, e)| *s == job.start && *e == job.end)
    {
        return None;
    }
    state.segments.push((job.start, job.end));
    state.completed.push((state.segments.len() - 1) as u32);
    state.done_bytes += job.len();
    Some((job.start, job.end))
}

/// 把一个分片任务包装成可放入 `FuturesUnordered` 的 future。
fn spawn_segment<'a>(
    client: &'static reqwest::Client,
    url: &'a str,
    part: &'a Path,
    job: SegmentJob,
    written: &'a AtomicU64,
    total: u64,
) -> SegmentFuture<'a> {
    Box::pin(async move {
        let allow_resplit = job.splits < 3 && job.len() >= 2 * SEGMENT_RESPLIT_MIN;
        let outcome = fetch_range_into(
            client,
            url,
            part,
            job.start,
            job.end,
            written,
            total,
            allow_resplit,
        )
        .await;
        (job, outcome)
    })
}

// ---------------------------------------------------------------------------
// 单流下载
// ---------------------------------------------------------------------------

#[allow(clippy::too_many_arguments)]
async fn single_stream_with_retries(
    client: &'static reqwest::Client,
    url: &str,
    has_alternate: bool,
    dest: &Path,
    part: &Path,
    expected_sha1: Option<&str>,
    expected_size: Option<u64>,
    retry_counter: Option<&AtomicU64>,
    task: Option<&DownloadTask>,
    progress: &mut Monotonic<'_>,
) -> Result<u64, DownloadError> {
    let mut last_error: Option<DownloadError> = None;
    let attempts = if has_alternate { 2 } else { MAX_RETRIES };
    for attempt in 0..attempts {
        if attempt > 0 {
            if let Some(counter) = retry_counter {
                counter.fetch_add(1, Ordering::Relaxed);
            }
            tokio::time::sleep(segment_backoff(attempt - 1)).await;
        }

        match download_single_stream(
            client,
            url,
            part,
            expected_size,
            expected_sha1.is_some(),
            progress,
        )
        .await
        {
            Ok((downloaded, inline_sha1)) => {
                // PCL2 `NetState::Merging`：进入校验与原子提交。
                if let Some(task) = task {
                    task.set_state(NetState::Merging);
                }
                match verify_and_commit(
                    part,
                    dest,
                    downloaded,
                    expected_size,
                    expected_sha1,
                    inline_sha1.as_deref(),
                )
                .await
                {
                    Ok(()) => return Ok(downloaded),
                    Err(verify_err) => {
                        if !matches!(verify_err, DownloadError::Verify(_)) {
                            return Err(verify_err);
                        }
                        last_error = Some(verify_err);
                        let _ = fs::remove_file(part).await;
                        if has_alternate { break; }
                    }
                }
            }
            Err(err) => {
                let fatal = !err.is_line_quality() || (has_alternate && matches!(err,
                    DownloadError::SlowLine { .. } | DownloadError::Stalled { .. }
                    | DownloadError::Http { status: 429, .. }));
                last_error = Some(err);
                let _ = fs::remove_file(part).await;
                if fatal {
                    break;
                }
            }
        }
    }

    Err(last_error.unwrap_or(DownloadError::NoSource))
}

/// 单连接顺序下载。最多缓存 64 KiB，小文件一次写盘。
///
/// 与分段下载同样带低速换连接：连续 `SLOW_STREAM_WINDOW` 速率低于
/// `SLOW_STREAM_RATE_BYTES` 就断开重连（新连接往往换到别的边缘节点），
/// 而不是以 10 KB/s 磨到 600 秒全局超时。为避免反复重下同一段，只在
/// 已下字节不到 1/4 或不到 2 MB 时判定。
async fn download_single_stream(
    client: &'static reqwest::Client,
    url: &str,
    part: &Path,
    expected_size: Option<u64>,
    compute_sha1: bool,
    progress: &mut Monotonic<'_>,
) -> Result<(u64, Option<String>), DownloadError> {
    // PCL2 `NetTaskThreadCount` + `ConnectAverage` bookkeeping.
    let _thread = acquire_thread().await;
    let started = Instant::now();
    let response = tokio::time::timeout(SEGMENT_IDLE_TIMEOUT, client
        .get(url)
        // Binary payloads must stay byte-exact for checksum verification, so
        // never let transparent decompression touch them.
        .header(reqwest::header::ACCEPT_ENCODING, "identity")
        .send())
        .await
        .map_err(|_| DownloadError::Stalled { url: url.into(), secs: SEGMENT_IDLE_TIMEOUT.as_secs() })?
        .map_err(|source| DownloadError::Transport {
            url: url.to_string(),
            source,
        })?;

    record_connect(started.elapsed().as_millis() as u64);
    if !response.status().is_success() {
        return Err(DownloadError::Http {
            url: url.to_string(),
            status: response.status().as_u16(),
        });
    }

    // A full GET must not silently accept a partial response or wrong-sized mirror.
    if response.status() != reqwest::StatusCode::OK
        || matches!((expected_size, response.content_length()), (Some(n), Some(m)) if n > 0 && n != m)
    {
        return Err(DownloadError::Incomplete);
    }
    let total = response.content_length().or(expected_size).unwrap_or(0);
    const MAX_IN_MEMORY_BYTES: u64 = 64 * 1024;
    let buffer_in_ram = total > 0 && total <= MAX_IN_MEMORY_BYTES;

    let mut file = if buffer_in_ram {
        None
    } else {
        Some(
            fs::File::create(part)
                .await
                .map_err(|source| DownloadError::CreatePart {
                    path: part.display().to_string(),
                    source,
                })?,
        )
    };
    let mut mem_buf = if buffer_in_ram {
        Vec::with_capacity(total as usize)
    } else {
        Vec::new()
    };
    let mut hasher = compute_sha1.then(Sha1::new);

    let mut downloaded: u64 = 0;
    let mut stream = response.bytes_stream();
    let mut window_start = Instant::now();
    let mut last_event = window_start;
    let mut window_bytes: u64 = 0;
    // Java 版由数千个小文件组成，绝大多数走这条单连接流程：此前这里没有
    // 任何停滞检测，一个卡住的文件会占住 worker 直到 600 秒全局超时。
    // 与分片下载保持一致，30 秒收不到字节就直接报错，重试或换镜像。
    while let Some(chunk) = tokio::time::timeout(SEGMENT_IDLE_TIMEOUT, stream.next())
        .await
        .map_err(|_| DownloadError::Stalled {
            url: url.to_string(),
            secs: SEGMENT_IDLE_TIMEOUT.as_secs(),
        })?
    {
        let chunk = chunk.map_err(|source| DownloadError::StreamInterrupted {
            url: url.to_string(),
            source,
        })?;
        let delta = chunk.len() as u64;
        if total > 0 && downloaded.saturating_add(delta) > total {
            return Err(DownloadError::Incomplete);
        }
        // PCL2 `NetTaskSpeedLimitHigh` token bucket: wait for these bytes
        // before accepting them, so all streams share one global cap.
        consume(delta).await;
        if let Some(ref mut h) = hasher {
            h.update(&chunk);
        }
        if let Some(ref mut f) = file {
            f.write_all(&chunk)
                .await
                .map_err(|source| DownloadError::WritePart {
                    path: part.display().to_string(),
                    source,
                })?;
        } else if (mem_buf.len() as u64) + delta <= MAX_IN_MEMORY_BYTES {
            mem_buf.extend_from_slice(&chunk);
        } else {
            let mut f =
                fs::File::create(part)
                    .await
                    .map_err(|source| DownloadError::CreatePart {
                        path: part.display().to_string(),
                        source,
                    })?;
            if !mem_buf.is_empty() {
                f.write_all(&mem_buf)
                    .await
                    .map_err(|source| DownloadError::WritePart {
                        path: part.display().to_string(),
                        source,
                    })?;
                mem_buf.clear();
            }
            f.write_all(&chunk)
                .await
                .map_err(|source| DownloadError::WritePart {
                    path: part.display().to_string(),
                    source,
                })?;
            file = Some(f);
        }
        downloaded += delta;
        window_bytes += delta;
        if downloaded == total || progress.max_done == 0 || last_event.elapsed().as_millis() >= 80 {
            progress.emit(downloaded, total);
            last_event = Instant::now();
        }

        // 低速换连接：只在前 1/4 或前 2 MB 内判定（此时重下的代价最小）。
        if (total == 0 || downloaded < total) && window_start.elapsed() >= SLOW_STREAM_WINDOW {
            let rate = window_bytes as f64 / window_start.elapsed().as_secs_f64().max(0.001);
            let cheap_to_restart =
                total == 0 || downloaded * 4 < total || downloaded < 2 * 1024 * 1024;
            if super::limit::speed_limit().is_none()
                && rate < SLOW_STREAM_RATE_BYTES
                && cheap_to_restart
            {
                return Err(DownloadError::SlowLine {
                    url: url.to_string(),
                    rate: rate as u64,
                    floor: SLOW_STREAM_RATE_BYTES as u64,
                });
            }
            window_start = Instant::now();
            window_bytes = 0;
        }
    }

    if let Some(mut f) = file {
        f.flush().await.map_err(|source| DownloadError::WritePart {
            path: part.display().to_string(),
            source,
        })?;
        drop(f);
    } else {
        fs::write(part, &mem_buf)
            .await
            .map_err(|source| DownloadError::WritePart {
                path: part.display().to_string(),
                source,
            })?;
    }
    if downloaded > progress.max_done || total == 0 {
        progress.emit(downloaded, downloaded);
    }
    let sha1_hex = hasher.map(|h| format!("{:x}", h.finalize()));
    Ok((downloaded, sha1_hex))
}

/// Authenticated transports share the connection budget, tracking and atomic commit.
pub async fn download_stream<R: tokio::io::AsyncRead + Unpin>(
    mut reader: R,
    dest: &Path,
    size: u64,
) -> Result<(), String> {
    use tokio::io::AsyncReadExt;
    let checker = FileChecker::from_download(Some(size), None);
    let task = task::register(NetFile::new(dest, Vec::new(), checker));
    let _guard = TaskGuard { id: task.id };
    let _slot = acquire_thread().await;
    task.set_state(NetState::Downloading);
    let part = part_path(dest);
    let transfer = async {
        let mut file = fs::File::create(&part).await.map_err(|e| e.to_string())?;
        let mut buf = vec![0; 64 * 1024];
        let mut done = 0;
        while done < size {
            let len = (size - done).min(buf.len() as u64) as usize;
            let n = tokio::time::timeout(SEGMENT_IDLE_TIMEOUT, reader.read(&mut buf[..len]))
                .await
                .map_err(|_| "读取超时".to_string())?
                .map_err(|e| e.to_string())?;
            if n == 0 {
                return Err("文件传输中断".to_string());
            }
            consume(n as u64).await;
            file.write_all(&buf[..n]).await.map_err(|e| e.to_string())?;
            done += n as u64;
            task.record_progress(done, Some(size as i64));
        }
        file.flush().await.map_err(|e| e.to_string())?;
        drop(file);
        task.set_state(NetState::Merging);
        verify_and_commit(&part, dest, done, Some(size), None, None)
            .await
            .map_err(|e| e.to_string())
    }
    .await;
    if let Err(error) = &transfer {
        task.record_error_report(error.clone());
        let _ = fs::remove_file(&part).await;
    } else {
        task.set_state(NetState::Finished);
    }
    transfer
}
