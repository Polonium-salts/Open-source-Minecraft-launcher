const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { storageCandidates, resolveStorage, openDirectory, validateGameDirectory } = require("./storage.cjs");

const options = {
  platform: "linux", packaged: true, env: {}, home: "/home/test",
  appData: "/home/test/.config", executable: "/opt/launcher/app",
};
const product = "Open-source-Minecraft-launcher";

test("installed builds use user-level Windows, macOS and XDG roots", () => {
  const first = extra => storageCandidates({ ...options, ...extra }, () => false)[0];
  assert.equal(first({}).root, "/home/test/.local/share/" + product);
  assert.equal(first({ env: { XDG_DATA_HOME: "/mnt/应用 数据" } }).game, "/mnt/应用 数据/" + product + "/game-data");
  assert.equal(first({ platform: "darwin", appData: "/Users/用户/Library/Application Support" }).data,
    "/Users/用户/Library/Application Support/" + product + "/launcher-data");
  assert.equal(first({ platform: "win32", executable: "C:\\Apps\\osml.exe", env: { LOCALAPPDATA: "D:\\Local" } }).root,
    "D:\\Local\\" + product);
});

test("portable and existing data layouts take priority over new defaults", () => {
  const existing = new Set(["/opt/launcher/data/config", "/opt/launcher/data", "/opt/launcher/.minecraft"]);
  const legacy = storageCandidates(options, file => existing.has(file))[0];
  assert.equal(legacy.data, "/opt/launcher/data");
  assert.equal(legacy.game, "/opt/launcher/.minecraft");
  const old = storageCandidates(options, file => file === options.appData + "/" + product + "/launcher-data");
  assert.equal(old[0].root, options.appData + "/" + product);
  const portable = storageCandidates({ ...options, env: { PORTABLE_EXECUTABLE_DIR: "/media/usb" } });
  assert.equal(portable[0].mode, "portable");
  assert.equal(portable[0].game, "/media/usb/game-data");
});

test("unavailable portable data falls back, folder opening and overlap checks use native paths", async t => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "osml-storage-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const blocked = path.join(base, "blocked");
  fs.writeFileSync(blocked, "leave intact");
  const storage = resolveStorage({
    ...options, platform: process.platform, appData: base, home: base, executable: process.execPath,
    env: { PORTABLE_EXECUTABLE_DIR: blocked, LOCALAPPDATA: base, XDG_DATA_HOME: base },
  });
  assert(storage.fallback);
  assert.equal(fs.readFileSync(blocked, "utf8"), "leave intact");
  assert.throws(() => validateGameDirectory(storage, "relative"));
  assert.throws(() => validateGameDirectory(storage, storage.root));
  assert.throws(() => validateGameDirectory(storage, path.join(storage.data, "save")));
  const game = validateGameDirectory(storage, path.join(base, "游戏 数据"));
  const opened = [];
  const shell = { openPath: async dir => { opened.push(dir); return ""; } };
  await openDirectory(shell, game);
  assert(fs.statSync(game).isDirectory());
  await openDirectory(shell, blocked);
  assert.deepEqual(opened, [game, base]);
  await assert.rejects(openDirectory(shell, ""));
  await assert.rejects(openDirectory({ openPath: async () => "unavailable" }, game), /unavailable/);
});
