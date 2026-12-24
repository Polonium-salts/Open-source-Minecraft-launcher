"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const product = "Open-source-Minecraft-launcher";

// Resolve before Chromium creates userData or acquires its single-instance lock.
function storageCandidates({ platform, env, home, appData, executable, packaged, developmentRoot }, exists = fs.existsSync) {
  const paths = platform === "win32" ? path.win32 : path.posix;
  const userBase = platform === "win32" ? env.LOCALAPPDATA
    : platform === "linux" ? env.XDG_DATA_HOME || paths.join(home, ".local", "share") : appData;
  const userRoot = paths.join(userBase && paths.isAbsolute(userBase) ? userBase : appData, product);
  const legacy = paths.join(appData, product);
  const program = packaged ? paths.dirname(executable) : developmentRoot;
  const portable = env.PORTABLE_EXECUTABLE_DIR;
  const roots = [];
  function add(root, mode) {
    if (!root || !paths.isAbsolute(root) || roots.some(item => item.root === root)) return;
    const child = (name, old) => {
      const current = paths.join(root, name);
      const previous = paths.join(root, old);
      return !exists(current) && exists(previous) ? previous : current;
    };
    roots.push({ root, mode, data: child("launcher-data", "data"), game: child("game-data", ".minecraft") });
  }
  if (portable) add(portable, "portable");
  if (!packaged) add(program, "development");
  const existing = root => ["launcher-data", "game-data", "data/config", "data/web", ".minecraft"]
    .some(name => exists(paths.join(root, name)));
  if (packaged && !portable && existing(program)) add(program, "existing");
  if (existing(legacy)) add(legacy, "existing");
  add(userRoot, "user");
  return roots;
}

function ensureWritable(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const probe = path.join(dir, ".osml-write-" + randomUUID());
  fs.writeFileSync(probe, "", { flag: "wx", mode: 0o600 });
  fs.unlinkSync(probe);
}

function overlaps(first, second) {
  const inside = (a, b) => {
    const rel = path.relative(a, b);
    return !path.isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + path.sep);
  };
  return inside(first, second) || inside(second, first);
}

function resolveStorage(options) {
  const errors = [];
  for (const candidate of storageCandidates(options)) {
    try {
      for (const dir of [candidate.data, candidate.game, path.join(candidate.data, "web")]) ensureWritable(dir);
      if (overlaps(fs.realpathSync(candidate.data), fs.realpathSync(candidate.game))) {
        throw new Error("启动器数据目录和游戏数据目录不能重叠");
      }
      return { ...candidate, fallback: errors.length > 0 };
    } catch (error) {
      errors.push(candidate.root + " — " + error.message);
    }
  }
  throw new Error("无法创建可写的数据目录。\n" + errors.join("\n"));
}

function absolute(value) {
  if (typeof value !== "string" || !path.isAbsolute(value) || value.includes("\0") ||
      (process.platform === "win32" && !/^(?:[a-z]:[\\/]|[\\/]{2}[^\\/]+[\\/][^\\/]+)/i.test(value))) {
    throw new Error("请选择当前系统上的绝对路径");
  }
  return path.normalize(value);
}

async function openDirectory(shell, value) {
  let dir = absolute(value);
  try {
    const stat = await fs.promises.stat(dir);
    if (!stat.isDirectory()) dir = path.dirname(dir);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    await fs.promises.mkdir(dir, { recursive: true });
  }
  const error = await shell.openPath(dir);
  if (error) throw new Error(error);
}

function validateGameDirectory(storage, value) {
  const dir = absolute(value);
  if (path.parse(dir).root === dir) throw new Error("请选择专用的游戏子目录");
  let parent = dir;
  while (!fs.existsSync(parent)) {
    const next = path.dirname(parent);
    if (parent === next) throw new Error("找不到磁盘或共享目录");
    parent = next;
  }
  if (!fs.statSync(parent).isDirectory()) throw new Error("所选路径不是文件夹");
  const resolved = path.join(fs.realpathSync(parent), path.relative(parent, dir));
  if (overlaps(resolved, fs.realpathSync(storage.data))) throw new Error("游戏目录和启动器数据目录不能相同或相互包含");
  return resolved;
}

module.exports = { storageCandidates, resolveStorage, openDirectory, validateGameDirectory };
