//! 引擎集成测试：本地最小 HTTP 服务器验证 Range 分片、续传与回退逻辑，不碰网络。

use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};

use super::engine::download;
use super::resume::{ResumeMeta, resume_meta_path, resume_progress};
use super::segments::compute_segments;
use super::types::DownloadRequest;
use super::verify::part_path;

fn fixture_bytes(len: usize) -> Vec<u8> {
    (0..len).map(|index| (index % 251) as u8).collect()
}

fn fixture_path(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("cobble-net-test-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    dir.join(name)
}

/// 本地最小 HTTP 服务器：只用于验证 Range 分片、续传与回退逻辑，不碰网络。
struct RangeServer {
    url: String,
    /// 服务端收到过的 Range 请求（含探测），用来断言没重复下已完成的分片。
    requests: Arc<std::sync::Mutex<Vec<(u64, u64)>>>,
    task: tokio::task::JoinHandle<()>,
}

impl Drop for RangeServer {
    fn drop(&mut self) {
        self.task.abort();
    }
}

#[derive(Clone, Copy)]
struct ServerOptions {
    honor_range: bool,
    stall_segments: bool,
    /// 启动后的这段时间里每个连接只给 1 KB/s，用来触发慢速看门狗。
    slow_window: Duration,
}

impl Default for ServerOptions {
    fn default() -> Self {
        Self {
            honor_range: true,
            stall_segments: false,
            slow_window: Duration::ZERO,
        }
    }
}

async fn spawn_range_server(
    bytes: Arc<Vec<u8>>,
    honor_range: bool,
    stall_segments: bool,
) -> RangeServer {
    spawn_range_server_with(
        bytes,
        ServerOptions {
            honor_range,
            stall_segments,
            ..Default::default()
        },
    )
    .await
}

async fn spawn_range_server_with(bytes: Arc<Vec<u8>>, options: ServerOptions) -> RangeServer {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let requests = Arc::new(std::sync::Mutex::new(Vec::new()));
    let recorded = requests.clone();
    let started = Instant::now();
    let task = tokio::spawn(async move {
        while let Ok((mut socket, _)) = listener.accept().await {
            let bytes = bytes.clone();
            let requests = recorded.clone();
            tokio::spawn(async move {
                use tokio::io::{AsyncReadExt, AsyncWriteExt};
                let mut buf = vec![0u8; 4096];
                let mut head = Vec::new();
                loop {
                    let Ok(read) = socket.read(&mut buf).await else {
                        return;
                    };
                    if read == 0 {
                        return;
                    }
                    head.extend_from_slice(&buf[..read]);
                    if head.windows(4).any(|window| window == b"\r\n\r\n") {
                        break;
                    }
                }

                let request = String::from_utf8_lossy(&head).to_string();
                let mut range: Option<(u64, u64)> = None;
                for line in request.lines() {
                    let lower = line.to_ascii_lowercase();
                    if let Some(spec) = lower.strip_prefix("range:") {
                        let spec = spec.trim().trim_start_matches("bytes=");
                        if let Some((start, end)) = spec.split_once('-') {
                            let start: u64 = start.trim().parse().unwrap_or(0);
                            let end: u64 = end
                                .trim()
                                .parse()
                                .unwrap_or(bytes.len().saturating_sub(1) as u64);
                            range = Some((start, end));
                        }
                    }
                }

                if let Some(range) = range {
                    requests.lock().unwrap().push(range);
                }

                let total = bytes.len() as u64;
                let probe = range == Some((0, 0));
                match range {
                    Some((start, end)) if options.honor_range && start < total => {
                        let end = end.min(total - 1);
                        let slice = &bytes[start as usize..=end as usize];
                        let header = format!(
                            "HTTP/1.1 206 Partial Content\r\nContent-Length: {}\r\nContent-Range: bytes {start}-{end}/{total}\r\nAccept-Ranges: bytes\r\nConnection: close\r\n\r\n",
                            slice.len()
                        );
                        // 探测（0-0）照常返回，分片请求挂着不给数据。
                        if options.stall_segments && !probe {
                            let _ = socket.write_all(header.as_bytes()).await;
                            let _ = socket.flush().await;
                            tokio::time::sleep(Duration::from_secs(60)).await;
                            return;
                        }
                        if socket.write_all(header.as_bytes()).await.is_err() {
                            return;
                        }
                        let slow = options.slow_window > Duration::ZERO && !probe;
                        let mut offset = 0usize;
                        while offset < slice.len() {
                            if slow && started.elapsed() < options.slow_window {
                                let take = (slice.len() - offset).min(1024);
                                if socket
                                    .write_all(&slice[offset..offset + take])
                                    .await
                                    .is_err()
                                {
                                    return;
                                }
                                let _ = socket.flush().await;
                                offset += take;
                                tokio::time::sleep(Duration::from_secs(1)).await;
                            } else {
                                let _ = socket.write_all(&slice[offset..]).await;
                                break;
                            }
                        }
                        let _ = socket.flush().await;
                    }
                    _ => {
                        let mut response = format!(
                            "HTTP/1.1 200 OK\r\nContent-Length: {total}\r\nConnection: close\r\n\r\n"
                        )
                        .into_bytes();
                        response.extend_from_slice(&bytes);
                        let _ = socket.write_all(&response).await;
                        let _ = socket.flush().await;
                    }
                }
            });
        }
    });
    RangeServer {
        url: format!("http://{addr}/fixture.bin"),
        requests,
        task,
    }
}

/// 清掉同名文件、`.part` 与旁车文件，保证用例之间互不影响。
fn clean_fixture(name: &str) -> PathBuf {
    let dest = fixture_path(name);
    let part = part_path(&dest);
    for path in [dest.clone(), part.clone(), resume_meta_path(&part)] {
        let _ = std::fs::remove_file(path);
    }
    dest
}

#[tokio::test]
async fn segmented_download_reassembles_ranges_in_order() {
    let payload = Arc::new(fixture_bytes(3_000_000));
    let server = spawn_range_server(payload.clone(), true, false).await;
    let dest = fixture_path("segmented.bin");
    let _ = std::fs::remove_file(&dest);

    let size = download(
        DownloadRequest::new(&server.url, &dest)
            .size(Some(payload.len() as u64))
            .threads(4)
            .sources(vec![server.url.clone()]),
    )
    .await
    .expect("segmented download should succeed");

    assert_eq!(size, payload.len() as u64);
    assert_eq!(std::fs::read(&dest).unwrap(), *payload);
    let _ = std::fs::remove_file(&dest);
}

#[tokio::test]
async fn falls_back_to_single_stream_without_range_support() {
    let payload = Arc::new(fixture_bytes(1_500_000));
    let server = spawn_range_server(payload.clone(), false, false).await;
    let dest = fixture_path("single.bin");
    let _ = std::fs::remove_file(&dest);

    let size = download(
        DownloadRequest::new(&server.url, &dest)
            .size(Some(payload.len() as u64))
            .threads(4)
            .sources(vec![server.url.clone()]),
    )
    .await
    .expect("single stream fallback should succeed");

    assert_eq!(size, payload.len() as u64);
    assert_eq!(std::fs::read(&dest).unwrap(), *payload);
    let _ = std::fs::remove_file(&dest);
}

/// 镜像限制并发时会拖住分片：看门狗必须在几十秒内放弃分片并回退单连接，
/// 而不是一直挂着。
#[tokio::test]
async fn stalled_segments_fall_back_to_single_stream() {
    let payload = Arc::new(fixture_bytes(3_000_000));
    let server = spawn_range_server(payload.clone(), true, true).await;
    let dest = fixture_path("stalled.bin");
    let _ = std::fs::remove_file(&dest);

    let size = tokio::time::timeout(
        Duration::from_secs(90),
        download(
            DownloadRequest::new(&server.url, &dest)
                .size(Some(payload.len() as u64))
                .threads(4)
                .sources(vec![server.url.clone()]),
        ),
    )
    .await
    .expect("watchdog must not hang forever")
    .expect("single stream fallback should succeed");

    assert_eq!(size, payload.len() as u64);
    assert_eq!(std::fs::read(&dest).unwrap(), *payload);
    let _ = std::fs::remove_file(&dest);
}

/// 已经下好的分片不会被重新请求：续传只补缺的那几段。
#[tokio::test]
async fn resumes_without_refetching_completed_segments() {
    let payload = Arc::new(fixture_bytes(3_000_000));
    let server = spawn_range_server(payload.clone(), true, false).await;
    use sha1::{Digest, Sha1};
    let digest = format!("{:x}", Sha1::digest(payload.as_slice()));
    let dest = clean_fixture("resume.bin");
    let part = part_path(&dest);
    let total = payload.len() as u64;
    let segments = compute_segments(total, 4);

    // 造一个"下到一半"的现场：第一段已经落盘，旁车文件记着它。
    {
        use std::io::Write;
        let file = std::fs::File::create(&part).unwrap();
        file.set_len(total).unwrap();
        drop(file);
        let mut first = std::fs::OpenOptions::new().write(true).open(&part).unwrap();
        let (start, end) = segments[0];
        first
            .write_all(&payload[start as usize..=end as usize])
            .unwrap();
        first.flush().unwrap();
    }
    let meta = ResumeMeta {
        identity: format!("sha1:{digest}"),
        total,
        segments: segments.clone(),
        completed: vec![0],
        done_bytes: segments[0].1 - segments[0].0 + 1,
    };
    std::fs::write(
        resume_meta_path(&part),
        serde_json::to_string(&meta).unwrap(),
    )
    .unwrap();
    assert_eq!(resume_progress(&dest), Some(meta.done_bytes));

    let size = download(
        DownloadRequest::new(&server.url, &dest)
            .threads(4)
            .sha1(Some(&digest))
            .resume(true)
            .sources(vec![server.url.clone()]),
    )
    .await
    .expect("续传应该成功");

    assert_eq!(size, total);
    assert_eq!(std::fs::read(&dest).unwrap(), *payload);
    assert!(!part.exists(), "完成后 .part 应该已经被改名");
    assert!(!resume_meta_path(&part).exists(), "旁车文件应该被清掉");

    let requests = server.requests.lock().unwrap().clone();
    let first_hits = requests.iter().filter(|item| **item == segments[0]).count();
    assert_eq!(first_hits, 0, "已完成的分片不应再被请求");
    for range in segments.iter().skip(1) {
        let hits = requests.iter().filter(|item| *item == range).count();
        assert_eq!(hits, 1, "分片 {range:?} 应该只请求一次");
    }
}

/// `.part` 丢了或被改坏时不能相信旁车文件，必须重下。
#[tokio::test]
async fn restarts_when_partial_file_is_missing() {
    let payload = Arc::new(fixture_bytes(2_000_000));
    let server = spawn_range_server(payload.clone(), true, false).await;
    let dest = clean_fixture("mismatch.bin");
    let part = part_path(&dest);
    let total = payload.len() as u64;

    // 只有旁车文件、没有对应的 `.part`：应判为无效进度。
    let meta = ResumeMeta {
        identity: "missing".into(),
        total,
        segments: compute_segments(total, 4),
        completed: vec![0, 1],
        done_bytes: 1_000_000,
    };
    std::fs::write(
        resume_meta_path(&part),
        serde_json::to_string(&meta).unwrap(),
    )
    .unwrap();
    assert_eq!(resume_progress(&dest), None);

    let size = download(
        DownloadRequest::new(&server.url, &dest)
            .threads(4)
            .resume(true)
            .sources(vec![server.url.clone()]),
    )
    .await
    .expect("应该重头下完");

    assert_eq!(size, total);
    assert_eq!(std::fs::read(&dest).unwrap(), *payload);
    assert_eq!(resume_progress(&dest), None);
}

/// 线路并发被限制、多线程速率过低时：放弃分片，改成单连接把剩余分片补完，
/// 不能整段重下，也不能挂死。
#[tokio::test]
async fn slow_parallel_pass_finishes_remaining_ranges_on_one_connection() {
    let payload = Arc::new(fixture_bytes(3_000_000));
    let server = spawn_range_server_with(
        payload.clone(),
        ServerOptions {
            honor_range: true,
            stall_segments: false,
            // 前 13 秒每个连接只有 1 KB/s：多线程总速率会低于看门狗下限。
            slow_window: Duration::from_secs(13),
        },
    )
    .await;
    let dest = clean_fixture("slow-line.bin");

    let size = tokio::time::timeout(
        Duration::from_secs(120),
        download(
            DownloadRequest::new(&server.url, &dest)
                .threads(4)
                .resume(true)
                .sources(vec![server.url.clone()]),
        ),
    )
    .await
    .expect("不能挂死")
    .expect("慢线路也要下完");

    assert_eq!(size, payload.len() as u64);
    assert_eq!(std::fs::read(&dest).unwrap(), *payload);

    // 慢分片在低速换连接/断点续抓时会被多次请求，但每次从新的 offset
    // 开始，所以区间不会完全相同——断言"某个初始分片被请求了两次以上"。
    let requests = server.requests.lock().unwrap().clone();
    let segments = compute_segments(payload.len() as u64, 4);
    // 探测请求是 (0, 0)，不是分片抓取，排除掉。
    let fetches: Vec<(u64, u64)> = requests
        .iter()
        .copied()
        .filter(|range| *range != (0, 0))
        .collect();
    let retried = segments.iter().any(|(start, end)| {
        fetches
            .iter()
            .filter(|(s, _)| s >= start && s <= end)
            .count()
            > 1
    });
    assert!(retried, "慢分片应被重新请求过：{fetches:?}");
}

/// 服务器不认 Range 时仍然要能下载（退回普通单连接流程）。
#[tokio::test]
async fn resumable_falls_back_without_range_support() {
    let payload = Arc::new(fixture_bytes(1_500_000));
    let server = spawn_range_server(payload.clone(), false, false).await;
    let dest = clean_fixture("no-range.bin");

    let size = download(
        DownloadRequest::new(&server.url, &dest)
            .threads(4)
            .resume(true)
            .sources(vec![server.url.clone()]),
    )
    .await
    .expect("不支持 Range 也要能下载");

    assert_eq!(size, payload.len() as u64);
    assert_eq!(std::fs::read(&dest).unwrap(), *payload);
    assert!(!part_path(&dest).exists());
}

// ---------------------------------------------------------------------------
// 统一入口（DownloadRequest）的行为测试
// ---------------------------------------------------------------------------

use std::sync::atomic::{AtomicU64, Ordering as AtomicOrdering};

/// 绑定端口后立刻释放，得到一个必然"连接被拒"的死源地址。
async fn dead_source_url() -> String {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    drop(listener);
    format!("http://{addr}/dead.bin")
}

/// 显式 sources 列表里第一个源连不上时，自动轮换到下一个镜像完成下载。
#[tokio::test]
async fn unified_download_fails_over_to_the_next_source() {
    let dead = dead_source_url().await;
    let payload = Arc::new(fixture_bytes(300_000));
    let server = spawn_range_server(payload.clone(), true, false).await;
    let dest = clean_fixture("failover.bin");

    let size = download(
        DownloadRequest::new(server.url.clone(), dest.clone())
            .size(Some(payload.len() as u64))
            .sources(vec![dead, server.url.clone()]),
    )
    .await
    .expect("死源应被跳过并落到第二个镜像");

    assert_eq!(size, payload.len() as u64);
    assert_eq!(std::fs::read(&dest).unwrap(), *payload);
}

/// 重试计数器：单流重试路径下，直连与代理两轮各记 2 次退避重试。
#[tokio::test]
async fn unified_download_accounts_retries_in_the_shared_counter() {
    let dead = dead_source_url().await;
    let dest = clean_fixture("retry-counter.bin");

    let counter = AtomicU64::new(0);
    let result = download(
        DownloadRequest::new(&dead, &dest)
            .size(Some(64))
            .threads(1)
            .retry_counter(Some(&counter)),
    )
    .await;

    assert!(result.is_err(), "死源必然失败");
    // 单流最多 MAX_RETRIES=3 次：第 1 次不计数，第 2/3 次各 +1；
    // Transport 类错误直连失败后还会走一轮代理，同样 +2。
    assert_eq!(counter.load(AtomicOrdering::Relaxed), 4);
}

/// Localhost microbenchmark; includes the fixture server's memory in process RSS.
#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
#[ignore]
async fn local_transfer_benchmark() {
    let size = 64 * 1024 * 1024;
    let server = spawn_range_server(Arc::new(vec![42; size]), true, false).await;
    let dest = fixture_path("throughput.bin");
    let started = std::time::Instant::now();
    let downloaded = download(
        DownloadRequest::new(&server.url, &dest)
            .size(Some(size as u64))
            .threads(16)
            .resume(true)
            .sources(vec![server.url.clone()]),
    )
    .await
    .unwrap();
    println!(
        "64 MiB in {:?}, {:.1} MiB/s",
        started.elapsed(),
        64.0 / started.elapsed().as_secs_f64()
    );
    assert_eq!(downloaded, size as u64);
    assert_eq!(std::fs::metadata(&dest).unwrap().len(), downloaded);
    std::fs::remove_file(dest).unwrap();
}

#[tokio::test]
async fn ranged_hash_and_progress_cover_exactly_the_payload() {
    use sha1::{Digest, Sha1};
    let bytes = Arc::new(fixture_bytes(4_123_457));
    let expected = format!("{:x}", Sha1::digest(bytes.as_slice()));
    let server = spawn_range_server(bytes.clone(), true, false).await;
    let dest = clean_fixture("verified.bin");
    let mut previous = 0;
    let mut progress = |done, total, delta: u64| {
        assert_eq!(done, previous + delta);
        assert_eq!(total, bytes.len() as u64);
        previous = done;
    };
    download(
        DownloadRequest::new(&server.url, &dest)
            .threads(8)
            .sources(vec![server.url.clone()])
            .sha1(Some(&expected))
            .on_progress(&mut progress),
    )
    .await
    .unwrap();
    assert_eq!(previous, bytes.len() as u64);
    assert_eq!(std::fs::read(&dest).unwrap(), *bytes);
    std::fs::remove_file(dest).unwrap();
}

#[tokio::test]
async fn stream_rejects_short_bodies_without_replacing_existing_file() {
    let dest = clean_fixture("room-stream.bin");
    std::fs::write(&dest, b"old").unwrap();
    assert!(super::download_stream(&b"abc"[..], &dest, 4).await.is_err());
    assert_eq!(std::fs::read(&dest).unwrap(), b"old");
    assert!(!part_path(&dest).exists());
    super::download_stream(&b"good"[..], &dest, 4)
        .await
        .unwrap();
    assert_eq!(std::fs::read(&dest).unwrap(), b"good");
    std::fs::remove_file(dest).unwrap();
}

#[test]
fn large_files_queue_more_ranges_without_tiny_fragments() {
    let plan = compute_segments(512 * 1024 * 1024, 8);
    assert!(plan.len() > 8);
    assert_eq!(compute_segments(1024 * 1024, 64).len(), 2);
}

#[tokio::test]
async fn wrong_digest_switches_mirror_and_replaces_only_verified_data() {
    use sha1::{Digest, Sha1};
    let good = Arc::new(fixture_bytes(100_000));
    let digest = format!("{:x}", Sha1::digest(good.as_slice()));
    let bad = spawn_range_server(Arc::new(vec![42; good.len()]), false, false).await;
    let healthy = spawn_range_server(good.clone(), false, false).await;
    let dest = clean_fixture("corrupt-mirror.jar");
    std::fs::write(&dest, b"keep").unwrap();
    let failed = download(DownloadRequest::new(&bad.url, &dest)
        .threads(1).sha1(Some(&digest)).sources(vec![bad.url.clone()])).await;
    assert!(failed.is_err());
    assert_eq!(std::fs::read(&dest).unwrap(), b"keep");
    let retries = AtomicU64::new(0);
    download(DownloadRequest::new(&bad.url, &dest)
        .threads(1).sha1(Some(&digest)).retry_counter(Some(&retries))
        .sources(vec![bad.url.clone(), healthy.url.clone()])).await.unwrap();
    assert_eq!(retries.load(AtomicOrdering::Relaxed), 1);
    assert_eq!(std::fs::read(dest).unwrap(), *good);
}

#[tokio::test]
async fn equal_size_different_identity_restarts_stale_ranges() {
    let payload = Arc::new(fixture_bytes(2_000_000));
    let server = spawn_range_server(payload.clone(), true, false).await;
    let dest = clean_fixture("stale-range.bin");
    let part = part_path(&dest);
    let total = payload.len() as u64;
    let segments = compute_segments(total, 2);
    let meta = ResumeMeta {
        identity: "url:old".into(),
        total,
        completed: vec![0],
        done_bytes: segments[0].1 + 1,
        segments,
    };
    std::fs::write(&part, vec![0; payload.len()]).unwrap();
    super::resume::write_resume_meta(&part, &meta).await.unwrap();
    download(DownloadRequest::new(&server.url, &dest).size(Some(total))
        .resume(true).threads(1).sources(vec![server.url.clone()])).await.unwrap();
    assert_eq!(std::fs::read(&dest).unwrap(), *payload);
    assert!(!resume_meta_path(&part).exists());
}

#[tokio::test]
async fn unavailable_source_does_not_truncate_resume_checkpoint() {
    let dest = clean_fixture("preserve-progress.bin");
    let part = part_path(&dest);
    let meta = ResumeMeta {
        identity: "sha1:fixture".into(),
        total: 100_000,
        completed: vec![0],
        done_bytes: 50_000,
        segments: vec![(0, 49_999), (50_000, 99_999)],
    };
    std::fs::write(&part, vec![7; 100_000]).unwrap();
    super::resume::write_resume_meta(&part, &meta).await.unwrap();
    let dead = dead_source_url().await;
    let result = download(DownloadRequest::new(&dead, &dest)
        .resume(true).size(Some(meta.total)).threads(1).sources(vec![dead.clone()])).await;
    assert!(result.is_err());
    assert_eq!(resume_progress(&dest), Some(50_000));
    assert_eq!(std::fs::read(&part).unwrap(), vec![7; 100_000]);
}

#[tokio::test]
async fn unsolicited_partial_body_is_not_a_complete_download() {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}/bad", listener.local_addr().unwrap());
    let task = tokio::spawn(async move {
        while let Ok((mut socket, _)) = listener.accept().await {
            let mut buf = [0; 1024];
            let _ = socket.read(&mut buf).await;
            let _ = socket.write_all(b"HTTP/1.1 206 Partial Content\r\nContent-Length: 3\r\nContent-Range: bytes 0-2/10\r\nConnection: close\r\n\r\nabc").await;
        }
    });
    let dest = clean_fixture("unexpected-partial.bin");
    let result = download(DownloadRequest::new(&url, &dest).threads(1)
        .sources(vec![url.clone()])).await;
    task.abort();
    assert!(result.is_err());
    assert!(!dest.exists());
}
