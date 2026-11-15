#!/usr/bin/env node
/**
 * Custom ultra-minimal Electron + Chromium builder.
 *
 *   node scripts/build-chromium.mjs --check          # verify toolchain & disk space
 *   node scripts/build-chromium.mjs --dir D:\cr      # sync & build into electron/chromium/dist/<platform>-<arch>
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const ELECTRON_VER = String(PKG.devDependencies?.electron || '22.3.27').replace(/^[^0-9]*/, '');
const ARGS_GN = path.join(ROOT, 'electron', 'chromium', 'args.gn');
const DIST_OUT = path.join(ROOT, 'electron', 'chromium', 'dist', `${process.platform}-${process.arch}`);

function parseArgs(argv) {
  const opts = {
    checkOnly: false,
    skipSync: false,
    workDir: process.env.OSML_CHROMIUM_DIR || defaultWorkDir(),
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--check') opts.checkOnly = true;
    else if (a === '--skip-sync') opts.skipSync = true;
    else if (a === '--dir' && argv[i + 1]) opts.workDir = path.resolve(argv[++i]);
    else if (a.startsWith('--dir=')) opts.workDir = path.resolve(a.slice(6));
  }
  return opts;
}

function defaultWorkDir() {
  if (process.platform === 'win32' && fs.existsSync('D:\\')) {
    return 'D:\\osml-chromium-build';
  }
  return path.join(ROOT, '.chromium-build');
}

function hasCmd(cmd) {
  const probe = process.platform === 'win32' ? 'where.exe' : 'which';
  const res = spawnSync(probe, [cmd], { stdio: 'ignore' });
  return res.status === 0;
}

function freeDiskGb(targetPath) {
  try {
    const checkTarget = fs.existsSync(targetPath) ? targetPath : path.parse(targetPath).root;
    const stats = fs.statfsSync(checkTarget);
    return (Number(stats.bavail) * Number(stats.bsize)) / (1024 ** 3);
  } catch {
    return null;
  }
}

function checkPrereqs(workDir) {
  const issues = [];
  if (!hasCmd('git')) issues.push('缺少 git');
  if (!hasCmd('python3') && !hasCmd('python')) issues.push('缺少 Python 3');
  if (!hasCmd('e')) {
    issues.push('缺少 @electron/build-tools (`npm i -g @electron/build-tools`)');
  }
  if (!hasCmd('gclient') && !hasCmd('gn')) {
    issues.push('缺少 Chromium depot_tools（需将其加入 PATH，或通过 `e init` 自动配置）');
  }
  if (process.platform === 'win32') {
    const vswhere = 'C:\\Program Files (x86)\\Microsoft Visual Studio\\Installer\\vswhere.exe';
    if (!fs.existsSync(vswhere)) {
      issues.push('缺少 Visual Studio 2022 C++ 构建工具与 Windows SDK');
    }
  }
  const freeGb = freeDiskGb(workDir);
  if (freeGb !== null && freeGb < 120) {
    issues.push(`目标磁盘可用空间不足 (${freeGb.toFixed(1)} GB < 120 GB): ${workDir}`);
  }
  return { ok: issues.length === 0, issues, freeGb };
}

function run(cmd, args, cwd = ROOT) {
  console.log(`\n> ${cmd} ${args.join(' ')}`);
  const res = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (res.status !== 0) {
    throw new Error(`命令执行失败 (${res.status}): ${cmd} ${args.join(' ')}`);
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  console.log(`=== 极简 Chromium 内核编译工具 (Electron v${ELECTRON_VER}) ===`);
  console.log(`工作目录: ${opts.workDir}`);
  console.log(`GN 配置:  ${ARGS_GN}`);
  console.log(`输出目录: ${DIST_OUT}`);

  const check = checkPrereqs(opts.workDir);
  if (check.freeGb !== null) {
    console.log(`目标磁盘可用空间: ${check.freeGb.toFixed(1)} GB`);
  }

  if (opts.checkOnly) {
    if (check.ok) {
      console.log('环境检查通过，可执行 `npm run chromium:build` 开始编译。');
      return;
    }
    console.error('环境检查未通过：');
    for (const item of check.issues) console.error(`  - ${item}`);
    process.exitCode = 1;
    return;
  }

  if (!check.ok) {
    console.error('无法开始源码编译，缺少以下前置条件：');
    for (const item of check.issues) console.error(`  - ${item}`);
    process.exit(1);
  }

  fs.mkdirSync(opts.workDir, { recursive: true });
  const profileName = `osml-${ELECTRON_VER}`;
  const srcRoot = path.join(opts.workDir, 'src');

  if (!fs.existsSync(srcRoot)) {
    run('e', [
      'init',
      profileName,
      '--root',
      opts.workDir,
      '--version',
      `v${ELECTRON_VER}`,
      '--bootstrap',
    ]);
  } else {
    run('e', ['use', profileName]);
  }

  if (!opts.skipSync) {
    run('e', ['sync', '--nohooks']);
  }

  run('e', ['build', '--gn-args-file', ARGS_GN]);
  run('e', ['build', 'electron:dist']);

  const outZip = path.join(srcRoot, 'out', 'Release', 'dist.zip');
  if (!fs.existsSync(outZip)) {
    throw new Error(`未找到构建产物: ${outZip}`);
  }

  fs.rmSync(DIST_OUT, { recursive: true, force: true });
  fs.mkdirSync(DIST_OUT, { recursive: true });
  if (process.platform === 'win32') {
    run('powershell', [
      '-NoProfile',
      '-Command',
      `Expand-Archive -Force -Path '${outZip}' -DestinationPath '${DIST_OUT}'`,
    ]);
  } else {
    run('unzip', ['-q', '-o', outZip, '-d', DIST_OUT]);
  }

  console.log(`\n自定义极简 Chromium 内核已就绪：${DIST_OUT}`);
  console.log('现在可直接运行 `npm run package` 一键打包。');
}

main();
