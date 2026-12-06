//! 下载引擎共享的尺寸/时间常量与统一请求类型。

use std::path::PathBuf;
use std::sync::atomic::AtomicU64;
use std::time::Duration;

/// Files at or above 1 MB are eligible for multi-segment HTTP Range downloading.
pub const MIN_MULTITHREAD_SIZE: u64 = 1_048_576;
/// Each HTTP Range segment downloads at least 512 KB.
pub const MIN_SEGMENT_SIZE: u64 = 512 * 1024;
/// 单个（子）分片在同一条线路上的最多抓取次数。
///
/// 分片内部按 `attempt` 从断点续抓，所以重试的成本只是重连，不是重下整段：
/// 尾部慢分片正是靠这个"多给几次机会、每次退避一点"熬过去的。
pub const SEGMENT_MAX_ATTEMPTS: u32 = 6;
/// 分片重试退避的上限（指数退避 `300ms * 2^n`，封顶于此）。
pub const SEGMENT_RETRY_BACKOFF_MAX: Duration = Duration::from_secs(8);
/// Maximum retries per file or segment before failing.
pub const MAX_RETRIES: u32 = 3;
/// 分片下载启动后的爬坡时间，这段时间内的低速率不算失败。
pub const SEGMENT_SLOW_GRACE: Duration = Duration::from_secs(12);
/// 分片总吞吐持续低于这个值就放弃多线程。不少 GitHub 加速镜像会
/// 严重限制同一 IP 的并发连接，多开分片反而比单连接慢上百倍。
pub const SEGMENT_MIN_RATE_BYTES: f64 = 8.0 * 1024.0;
/// 爬坡期结束后，单连接持续低于这个速率就认为这条线路已经不可用，
/// 换连接/换镜像。比 `SEGMENT_MIN_RATE_BYTES` 高得多：8 KB/s 只是"整体
/// 完全没动静"的兜底线，30 KB/s 才是"这条线路救不回来"的实用判据。
pub const SLOW_STREAM_RATE_BYTES: f64 = 30.0 * 1024.0;
/// 单连接速率判定的窗口长度（短于此不判定，避免把启动抖动当成掉速）。
pub const SLOW_STREAM_WINDOW: Duration = Duration::from_secs(6);
pub const SEGMENT_WATCHDOG_INTERVAL: Duration = Duration::from_secs(3);
/// 单个分片这么久没收到字节就认为连接已死，重试或退出，避免整体挂住。
pub const SEGMENT_IDLE_TIMEOUT: Duration = Duration::from_secs(30);
/// 单个分片从开始到放弃（含所有重试）的硬时限。
///
/// 停滞超时只约束"两次收到数据之间"的间隔：一条每 25 秒挤出一小块数据的
/// 线路可以永远不被判停滞。硬时限从分片开始计时，超时就把已写进度交还给
/// 调度器重新入队（或换源），尾部不会无限拖长。
pub const HARD_SEGMENT_DEADLINE: Duration = Duration::from_secs(45);
/// 大于这个长度的分片会在进度 50% 处再对半切开，交给第二个 worker。
///
/// 下载末尾最典型的卡顿是"只剩一两个分片还在跑、其余连接全空": 固定切分
/// 一旦某段线路变慢，就没有别的连接能替它分担。对半切可以把这个窗口的时长
/// 近似减半；512 KB 的下限保证不会切出大量微小请求。
pub const SEGMENT_RESPLIT_MIN: u64 = 768 * 1024;

/// 统一的下载请求：取代此前四条入口函数各自的 7 个位置参数。
///
/// 带生命周期是为了让调用方零成本借用进度回调与重试计数
/// （现有调用点全部是 `move` + `Arc` 克隆的闭包与 `&AtomicU64` 借用）。
///
/// - [`threads`](DownloadRequest::threads) 缺省时按 `per_file_threads(expected_size)`
///   自动决定（< 1 MB 单连接，未知大小或大文件用用户配置线程数）。
/// - [`sources`](DownloadRequest::sources) 缺省时用 `preferred_urls` 生成
///   自动镜像链（BMCLAPI/官方 CDN/jsDelivr 等回退顺序）；显式传入则只试
///   给定列表（旧 `download_file_multithreaded`/`resumable` 的语义）。
/// - [`resume`](DownloadRequest::resume) 启用断点续传旁车文件。
pub struct DownloadRequest<'a> {
    pub url: String,
    pub dest: PathBuf,
    pub expected_sha1: Option<String>,
    pub expected_size: Option<u64>,
    pub threads: Option<usize>,
    pub sources: Option<Vec<String>>,
    pub resume: bool,
    pub retry_counter: Option<&'a AtomicU64>,
    pub on_progress: Option<&'a mut (dyn FnMut(u64, u64, u64) + Send)>,
}

impl<'a> DownloadRequest<'a> {
    pub fn new(url: impl Into<String>, dest: impl Into<PathBuf>) -> Self {
        Self {
            url: url.into(),
            dest: dest.into(),
            expected_sha1: None,
            expected_size: None,
            threads: None,
            sources: None,
            resume: false,
            retry_counter: None,
            on_progress: None,
        }
    }

    pub fn sha1(mut self, value: Option<&str>) -> Self {
        self.expected_sha1 = value.map(str::to_string);
        self
    }

    pub fn size(mut self, value: Option<u64>) -> Self {
        self.expected_size = value;
        self
    }

    pub fn threads(mut self, value: usize) -> Self {
        self.threads = Some(value);
        self
    }

    pub fn sources(mut self, value: Vec<String>) -> Self {
        self.sources = Some(value);
        self
    }

    pub fn resume(mut self, value: bool) -> Self {
        self.resume = value;
        self
    }

    pub fn retry_counter(mut self, value: Option<&'a AtomicU64>) -> Self {
        self.retry_counter = value;
        self
    }

    pub fn on_progress(mut self, value: &'a mut (dyn FnMut(u64, u64, u64) + Send)) -> Self {
        self.on_progress = Some(value);
        self
    }
}
