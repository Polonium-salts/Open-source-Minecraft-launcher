const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

let server;
let electron;
let closing = false;

async function stop(code = 0) {
  if (closing) return;
  closing = true;
  if (electron && !electron.killed) {
    try {
      electron.kill();
    } catch {}
  }
  if (server) {
    try {
      await Promise.race([
        server.stop(),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
    } catch {}
  }
  process.exit(code);
}

process.on('SIGINT', () => { void stop(0); });
process.on('SIGTERM', () => { void stop(0); });

function isPortAvailable(host, port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.unref();
    probe.once('error', () => resolve(false));
    probe.listen(port, host, () => {
      probe.close(() => resolve(true));
    });
  });
}

function findFreePort(host) {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on('error', reject);
    probe.listen(0, host, () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 1421;
      probe.close((closeErr) => (closeErr ? reject(closeErr) : resolve(port)));
    });
  });
}

function waitForPort(host, port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const socket = net.connect({ host, port });
      socket.once('connect', () => {
        socket.destroy();
        resolve();
      });
      socket.once('error', (err) => {
        socket.destroy();
        if (Date.now() >= deadline) {
          reject(err);
          return;
        }
        setTimeout(attempt, 100);
      });
      socket.setTimeout(1500, () => {
        socket.destroy();
      });
    };
    attempt();
  });
}

// Windows 沙盒/工作区目录若带有 Low Mandatory Level，会导致 CreateProcess 将
// electron.exe 或新编译出的 Rust 核心强行降级为 Low 完整性运行，引发 0xC0000142 闪退。
function ensureWindowsMediumIntegrity(targetPath) {
  if (process.platform !== 'win32' || !targetPath || !fs.existsSync(targetPath)) return;
  try {
    execFileSync('icacls', [targetPath, '/setintegritylevel', 'Medium'], { stdio: 'ignore' });
  } catch {}
}

(async () => {
  const { dev } = await import('astro');
  const host = '127.0.0.1';
  let desiredPort = 1420;
  if (!(await isPortAvailable(host, desiredPort))) {
    desiredPort = await findFreePort(host);
    console.warn(`端口 1420 已被占用，自动切换到可用端口 ${desiredPort} 启动 Astro 开发服务器…`);
  }

  server = await dev({ server: { host, port: desiredPort } });
  const port = server.address?.port ?? desiredPort;
  const devUrl = `http://${host}:${port}/`;
  await waitForPort(host, port);

  // [Linux 沙盒] 开发树里没有 root 所有权的 `chrome-sandbox`，Chromium 会在
  // 主进程执行前就 abort。直接携带 `--no-sandbox` 启动即可。
  const electronArgs =
    process.platform === 'linux'
      ? ['--no-sandbox', '--disable-setuid-sandbox', path.join(__dirname, '..')]
      : [path.join(__dirname, '..')];
  const childEnv = { ...process.env, OSML_DEV_URL: devUrl };
  delete childEnv.ELECTRON_RUN_AS_NODE;
  const electronBin = require('electron');
  ensureWindowsMediumIntegrity(electronBin);
  ensureWindowsMediumIntegrity(
    path.join(__dirname, '..', 'src-tauri', 'target', 'debug', 'open-source-minecraft-launcher.exe'),
  );
  ensureWindowsMediumIntegrity(
    path.join(__dirname, '..', 'src-tauri', 'target', 'release', 'open-source-minecraft-launcher.exe'),
  );

  electron = spawn(electronBin, electronArgs, {
    stdio: 'inherit',
    env: childEnv,
  });
  electron.on('error', (error) => {
    console.error('[dev] 无法启动 Electron 进程:', error);
    void stop(1);
  });
  electron.on('exit', (code, signal) => {
    if (code !== 0 || signal) {
      const hex = typeof code === 'number' ? ` (0x${(code >>> 0).toString(16).toUpperCase()})` : '';
      console.error(`[dev] Electron 桌面进程意外退出: code=${code}${hex}, signal=${signal}`);
      if (code === 3221225794) {
        console.error('[dev] 提示: 0xC0000142 (STATUS_DLL_INIT_FAILED) 通常由进程处于受限沙盒或文件完整性级别过低引起。');
      }
    }
    void stop(code || 0);
  });
})().catch((error) => {
  console.error('[dev] 启动桌面开发环境失败:', error);
  void stop(1);
});
