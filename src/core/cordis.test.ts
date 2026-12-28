import test from "node:test";
import assert from "node:assert/strict";
import { Context, Service } from "@cordisjs/core";
import { NotifyService } from "./services/notify.ts";
import type { NotifyPayload } from "./types.ts";

test("Cordis resolves declarative Service dependencies in injection order", async () => {
  const lifecycleOrder: string[] = [];

  class ConfigCore extends Service {
    value = "ready";
    constructor(ctx: Context) {
      super(ctx, "configCore" as never, true);
    }
    protected override start() {
      lifecycleOrder.push("configCore:start");
    }
    protected override stop() {
      lifecycleOrder.push("configCore:stop");
    }
  }

  class ThemeCore extends Service {
    static inject = ["configCore"];
    constructor(ctx: Context) {
      super(ctx, "themeCore" as never, true);
    }
    protected override start() {
      const cfg = this.ctx.get("configCore" as never) as unknown as ConfigCore;
      lifecycleOrder.push(`themeCore:start:${cfg.value}`);
    }
    protected override stop() {
      lifecycleOrder.push("themeCore:stop");
    }
  }

  const ctx = new Context();
  // Register dependent service before provider to verify Cordis DI ordering.
  ctx.plugin(ThemeCore);
  ctx.plugin(ConfigCore);
  await ctx.start();

  assert.deepEqual(lifecycleOrder, [
    "configCore:start",
    "themeCore:start:ready",
  ]);

  await ctx.stop();
  assert.ok(lifecycleOrder.includes("configCore:stop"));
  assert.ok(lifecycleOrder.includes("themeCore:stop"));
});

test("NotifyService emits Cordis notify events and invokes injected sink", async () => {
  const ctx = new Context();
  ctx.plugin(NotifyService);
  await ctx.start();

  const events: NotifyPayload[] = [];
  const sunk: NotifyPayload[] = [];
  ctx.on("notify", (payload) => events.push(payload));
  ctx.notify.setSink((payload) => sunk.push(payload));

  ctx.notify.send("success", "启动成功", "1.21.4 已就绪");

  assert.equal(events.length, 1);
  assert.deepEqual(events[0], {
    tone: "success",
    title: "启动成功",
    description: "1.21.4 已就绪",
  });
  assert.deepEqual(sunk, events);

  await ctx.stop();
});

test("Cordis ForkScope isolates extension listeners and disposes them cleanly", async () => {
  const ctx = new Context();
  await ctx.start();

  let extALaunches = 0;
  let extBLaunches = 0;
  let cleanedA = false;

  const scopeA = ctx.plugin({
    name: "extension:a",
    apply(subCtx) {
      subCtx.on("game/launch", () => {
        extALaunches += 1;
      });
      subCtx.effect(() => () => {
        cleanedA = true;
      });
    },
  });

  const scopeB = ctx.plugin({
    name: "extension:b",
    apply(subCtx) {
      subCtx.on("game/launch", () => {
        extBLaunches += 1;
      });
    },
  });

  ctx.emit("game/launch", { state: "running", versionId: "1.21.4" });
  assert.equal(extALaunches, 1);
  assert.equal(extBLaunches, 1);
  assert.equal(cleanedA, false);

  scopeA.dispose();
  assert.equal(cleanedA, true);

  ctx.emit("game/launch", { state: "running", versionId: "1.21.4" });
  assert.equal(extALaunches, 1);
  assert.equal(extBLaunches, 2);

  scopeB.dispose();
  await ctx.stop();
});

test("launcher kernel registers core services as Cordis plugins", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  const ctx = createLauncherKernel();
  await ctx.start();

  for (const name of [
    "settings",
    "theme",
    "notify",
    "backend",
    "accounts",
    "game",
    "downloads",
    "multiplayer",
    "installQueue",
    "installer",
    "storage",
    "downloadHistory",
    "versions",
    "library",
    "extensions",
  ] as const) {
    assert.ok(ctx[name], `${name} service should be registered`);
  }

  assert.equal(typeof ctx.settings.subscribe, "function");
  assert.equal(typeof ctx.settings.update, "function");
  assert.equal(typeof ctx.notify.send, "function");

  await ctx.stop();
});

test("settings service updates state and emits settings/change event", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  const ctx = createLauncherKernel();
  await ctx.start();

  const received: string[] = [];
  ctx.on("settings/change", (next) => {
    received.push(next.playerName);
  });

  const initial = ctx.settings.current.enableExtensions;
  assert.equal(initial, true, "extension system must stay always-on");
  ctx.settings.update({ playerName: "cordis-probe" });

  assert.equal(ctx.settings.current.playerName, "cordis-probe");
  assert.deepEqual(received, ["cordis-probe"]);

  ctx.settings.update({ playerName: "" });
  await ctx.stop();
});

test("kernel owns all backend subscriptions and releases them on shutdown", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  const subscriptions = new Set<string>();
  const ctx = createLauncherKernel({
    async subscribe(event) {
      assert.ok(!subscriptions.has(event));
      subscriptions.add(event);
      return () => { subscriptions.delete(event); };
    },
  });
  await ctx.start();
  assert.equal(subscriptions.size, 10);
  assert.ok(subscriptions.has("multiplayer:clone"));
  assert.ok(subscriptions.has("update:progress"));
  await ctx.stop();
  assert.equal(subscriptions.size, 0);
});

test("game service repairs, verifies, launches and resets on exit without React", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  const calls: string[] = [];
  const ctx = createLauncherKernel({
    async checkVersionFiles(_, versionId) {
      const missing = calls.length ? [] : ["missing.jar"];
      calls.push("check");
      return { versionId, checked: 1, missingCount: missing.length, missing };
    },
    async installVersion(_, versionId) {
      calls.push("repair");
      return { versionId, versionType: "release", libraries: 1, assets: 0, javaMajor: 21 };
    },
    async launchGame() { calls.push("launch"); return 123; },
  });
  await ctx.start();
  const request = { root: "fixture", versionId: "1.21", playerName: "Alex", memoryMb: 1024 };
  const result = ctx.game.launch(request);
  assert.equal(await ctx.game.launch(request), false);
  assert.equal(await result, true);
  assert.deepEqual(calls, ["check", "repair", "check", "launch"]);
  let launches = 0;
  let exits = 0;
  ctx.on("game/launch", () => { launches++; });
  ctx.on("game/exit", () => { exits++; });
  ctx.emit("backend/game-status", { state: "running", pid: 123, windowVisible: false });
  ctx.emit("backend/game-status", { state: "running", pid: 123, windowVisible: true });
  assert.equal(launches, 1);
  assert.equal(ctx.game.state.read().status, "running");
  ctx.emit("backend/game-exit", { code: 0 });
  assert.equal(ctx.game.state.read().status, "idle");
  assert.equal(exits, 1);
  await ctx.stop();
});

test("download state survives view changes and settings writes stop with the kernel", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  const limits: number[] = [];
  const ctx = createLauncherKernel({
    async setDownloadSpeedLimit(value) { limits.push(value ?? 0); },
  });
  await ctx.start();
  const payload = {
    id: "demo", title: "demo", filename: "demo.jar", projectType: "mod",
    doneBytes: 1, totalBytes: 2, detail: "", speedBps: 1, threads: 1,
  };
  ctx.emit("backend/content-progress", { ...payload, stage: "downloading" });
  assert.equal(ctx.downloads.background.read()[0]?.status, "running");
  ctx.emit("backend/content-progress", { ...payload, stage: "done" });
  assert.equal(ctx.downloads.background.read()[0]?.status, "done");
  ctx.downloads.clearFinished();
  assert.deepEqual(ctx.downloads.background.read(), []);
  ctx.settings.update({ downloadSpeedLimit: 111 });
  ctx.settings.update({ downloadSpeedLimit: 222 });
  await new Promise(resolve => setTimeout(resolve, 120));
  assert.equal(limits.length, 2);
  assert.equal(limits[limits.length - 1], 222);
  ctx.settings.update({ downloadSpeedLimit: 333 });
  await ctx.stop();
  await new Promise(resolve => setTimeout(resolve, 120));
  assert.equal(limits.length, 2);
});

test("an account refresh resolving after sign-out cannot sign the player back in", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  let resolve!: (account: import("../lib/types.ts").MsAccount) => void;
  const ctx = createLauncherKernel({
    getMsAccount: () => new Promise(done => { resolve = done; }),
  });
  await ctx.start();
  const refresh = ctx.accounts.refresh("microsoft");
  ctx.accounts.signOut("microsoft");
  resolve({ signedIn: true } as import("../lib/types.ts").MsAccount);
  await refresh;
  assert.equal(ctx.accounts.state.read().msAccount, null);
  assert.equal(ctx.accounts.bedrockSignedIn, false);
  await ctx.stop();
});

test("switching libraries ignores results from the old directory", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  let finish!: (items: import("../lib/types.ts").InstalledVersion[]) => void;
  const ctx = createLauncherKernel({
    getInstalledVersions: root => root === "old" ? new Promise(done => { finish = done; }) : Promise.resolve([]),
    async getVersionManifest() { throw new Error("offline"); },
    async detectJava() { return []; },
  });
  await ctx.start();
  ctx.settings.update({ gameRoot: "old" });
  ctx.settings.update({ gameRoot: "new" });
  finish([{ id: "stale" } as import("../lib/types.ts").InstalledVersion]);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(ctx.library.state.read().installed, []);
  assert.equal(ctx.library.state.read().manifestError, "Error: offline");
  await ctx.stop();
});

test("install queue serializes editions, deduplicates targets and waits for a runner", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  const ctx = createLauncherKernel();
  await ctx.start();
  const queue = ctx.installQueue;
  const order: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const detach = queue.attach(async task => {
    order.push(task.versionId);
    await gate;
  });
  const task = { versionId: "1.21", edition: "java" } as const;
  const first = queue.enqueue(task);
  assert.equal(queue.enqueue({ ...task }), false);
  const removed = queue.enqueue({ ...task, versionId: "skip" });
  const second = queue.enqueue({
    edition: "bedrock", versionId: "bedrock",
    bedrockVersionItem: { id: "win", name: "win", version: "1", releaseType: "release",
      downloadUrl: "demo", size: 1, date: "" },
  });
  queue.remove(0);
  await removed;
  assert.deepEqual(order, ["1.21"]);
  detach();
  release();
  await first;
  assert.equal(queue.pending.read().length, 1);
  queue.attach(async task => { order.push(task.versionId); });
  await second;
  assert.deepEqual(order, ["1.21", "bedrock"]);
  assert.equal(queue.active.read(), null);
  await ctx.stop();
});

test("multiplayer shares installs and ignores stale reads across events and directory changes", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  const status = await (await import("../lib/backend.ts")).getMultiplayerStatus();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let calls = 0;
  const ctx = createLauncherKernel({
    getMultiplayerStatus: async () => { await gate; return { ...status, running: false }; },
    installEasytier: async () => { calls++; await gate; return { ...status, installed: true }; },
  });
  await ctx.start();
  const mp = ctx.multiplayer;
  const query = mp.refresh("old");
  ctx.emit("backend/multiplayer-status", { ...status, running: true });
  for (let i = 0; i < 245; i++) ctx.emit("backend/multiplayer-log", { stream: "out", line: String(i) });
  assert.equal(mp.logs.read().length, 240);
  assert.equal(mp.logs.read()[0], "[out] 5");
  const a = mp.install("old");
  const b = mp.install("old");
  assert.equal(calls, 1);
  ctx.settings.update({ gameRoot: "changed" });
  release();
  await Promise.all([query, a, b]);
  assert.equal(mp.status.read(), null);
  assert.deepEqual(mp.logs.read(), []);
  await mp.refresh("changed");
  assert.equal(mp.status.read()?.running, false);
  await ctx.stop();
  ctx.emit("backend/multiplayer-log", { stream: "out", line: "late" });
  assert.deepEqual(mp.logs.read(), []);
});

test("queue restores legacy Java entries, skips invalid records and persists removals", async () => {
  const { InstallQueueService } = await import("./services/installQueue.ts");
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  let stored: string | null = JSON.stringify([{ versionId: "legacy" }, null,
    { versionId: "bad", selection: { instanceName: 1 } }]);
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: () => stored,
    setItem: (_key: string, value: string) => { stored = value; },
    removeItem: () => { stored = null; },
  } });
  const ctx = new Context();
  try {
    ctx.plugin(InstallQueueService);
    await ctx.start();
    const queue = ctx.installQueue;
    assert.deepEqual(queue.pending.read(), [{ versionId: "legacy", edition: "java" }]);
    queue.enqueue({ versionId: "new", edition: "java" });
    queue.remove(0);
    assert.deepEqual(JSON.parse(stored!), [{ versionId: "new", edition: "java" }]);
    queue.remove(0);
    assert.equal(stored, null);
  } finally {
    await ctx.stop();
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("extension manager loads once, reloads on request and releases background hooks", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  const item = {
    id: "demo", enabled: true, folderPath: "demo", hasUi: false, hasRust: false, hasJavascript: true,
    manifest: { id: "demo", name: "Demo", version: "1" },
    jsCode: 'console.log("boot"); ctx.on("game/exit", () => console.log("exit")); ctx.effect(() => () => console.log("disposed"));',
  };
  let removed = false;
  const ctx = createLauncherKernel({
    listExtensions: async () => removed ? [] : [{ ...item }],
    toggleExtension: async (_, enabled) => { item.enabled = enabled; },
    uninstallExtension: async () => { removed = true; },
  });
  await ctx.start();
  const service = ctx.extensions;
  const count = (message: string) => service.logs.read().filter(log => log.message === message).length;
  try {
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(count("boot"), 1);
    await service.refresh();
    assert.equal(count("boot"), 1);
    await service.refresh(item.id);
    assert.equal(count("disposed"), 1);
    assert.equal(count("boot"), 2);
    await service.toggle(service.items.read()[0]);
    assert.equal(count("disposed"), 2);
    assert.equal(service.items.read()[0].enabled, false);
    await service.toggle(service.items.read()[0]);
    assert.equal(count("boot"), 3);
    await service.uninstall(service.items.read()[0]);
    assert.equal(count("disposed"), 3);
    assert.deepEqual(service.items.read(), []);
  } finally { await ctx.stop(); }
});

test("a late extension scan cannot replace a new directory", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const ctx = createLauncherKernel({
    listExtensions: async root => {
      if (root === "old") await gate;
      const id = root || "default";
      return [{ id, enabled: true, folderPath: id, hasUi: false, hasRust: false, hasJavascript: true,
        manifest: { id, name: id, version: "1" }, jsCode: 'console.log(ctx.name)' }];
    },
  });
  await ctx.start();
  try {
    ctx.settings.update({ gameRoot: "old" });
    await Promise.resolve();
    ctx.settings.update({ gameRoot: "new" });
    release();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(ctx.extensions.items.read()[0].id, "new");
    assert.equal(ctx.extensions.logs.read().some(log => log.extensionId === "old"), false);
  } finally { await ctx.stop(); }
});

test("a minimal Cordis host can run version management without React, game or extensions", async () => {
  const { createLauncherKernel, SettingsService, DownloadService, VersionService } = await import("./index.ts");
  const calls: string[] = [];
  const ctx = createLauncherKernel({
    deleteVersion: async (root, id) => { calls.push(root + "/" + id); },
    deleteBedrockVersion: async (id, root) => { calls.push(root + "/" + id); },
  }, [SettingsService, DownloadService, VersionService]);
  await ctx.start();
  try {
    assert.equal(ctx.get("game"), undefined);
    assert.equal(ctx.get("extensions"), undefined);
    await ctx.versions.remove("root", "1.21", "java");
    await ctx.versions.remove("root", "uwp", "bedrock");
    assert.deepEqual(calls, ["root/1.21", "root/uwp"]);
  } finally { await ctx.stop(); }
});

test("installer executes both editions and saves history without mounting App", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  const calls: string[] = [];
  const ctx = createLauncherKernel({
    installVersion: async (root, id, _, selection) => {
      calls.push(root + "/" + id);
      return { versionId: selection?.instanceName || id, libraries: 2, assets: 3, versionType: "release", javaMajor: 21 };
    },
    installBedrockVersion: async id => { calls.push(id); return "ok"; },
  });
  await ctx.start();
  try {
    ctx.settings.update({ gameRoot: "sandbox" });
    const java = ctx.installQueue.enqueue({ edition: "java", versionId: "1.21", selection: { instanceName: "modded" } });
    const bedrock = ctx.installQueue.enqueue({ edition: "bedrock", versionId: "bedrock",
      bedrockVersionItem: { id: "win", version: "1", name: "win", releaseType: "release", size: 123, date: "", downloadUrl: "demo" } });
    await Promise.all([java, bedrock]);
    assert.deepEqual(calls, ["sandbox/1.21", "win"]);
    const [second, first] = ctx.downloadHistory.records.read();
    assert.equal(first.versionId, "modded");
    assert.equal(first.baseVersionId, "1.21");
    assert.equal(first.totalFiles, 6);
    assert.equal(second.edition, "bedrock");
    assert.equal(second.totalBytes, 123);
    assert.equal(ctx.installer.progress.read(), null);
  } finally { await ctx.stop(); }
});

test("pausing retains instance metadata and blocks the next install until cleanup", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  let abort!: () => void;
  let release!: () => void;
  const cleanup = new Promise<void>(resolve => { release = resolve; });
  const calls: string[] = [];
  const ctx = createLauncherKernel({
    installVersion: async (_, id) => {
      calls.push(id);
      if (id === "first") await new Promise<void>((_, reject) => { abort = () => reject(Error("paused")); });
      return { versionId: id, versionType: "release", javaMajor: 21, libraries: 1, assets: 1 };
    },
    cancelInstall: async () => { abort(); await cleanup; return true; },
  });
  await ctx.start();
  try {
    ctx.settings.update({ gameRoot: "sandbox" });
    const first = ctx.installQueue.enqueue({ edition: "java", versionId: "first", selection: { instanceName: "custom" } });
    const second = ctx.installQueue.enqueue({ edition: "java", versionId: "next" });
    const pause = ctx.installer.interrupt();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(calls, ["first"]);
    release();
    await Promise.all([first, second, pause]);
    assert.deepEqual(calls, ["first", "next"]);
    const record = ctx.downloadHistory.records.read()[1];
    assert.equal(record.status, "paused");
    assert.equal(record.baseVersionId, "first");
    assert.equal(record.versionId, "custom");
  } finally { release(); await ctx.stop(); }
});

test("built-in catalog follows the Cordis registry and declared dependencies", async () => {
  const { createLauncherKernel, listBuiltinPlugins, SettingsService, DownloadService } = await import("./index.ts");
  const ctx = createLauncherKernel({}, [SettingsService, DownloadService]);
  await ctx.start();
  try {
    const entries = listBuiltinPlugins(ctx);
    assert.deepEqual(entries.map(entry => entry.id), ["backend", "settings", "downloads"]);
    assert.ok(entries.every(entry => entry.status === "active" && entry.description.length > 0));
    assert.deepEqual(entries[2].dependencies, ["settings", "backend"]);
    ctx.registry.get(DownloadService)?.dispose();
    assert.ok(!listBuiltinPlugins(ctx).some(entry => entry.id === "downloads"));
  } finally { await ctx.stop(); }
});

test("storage blocks root changes while the game is running", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  const ctx = createLauncherKernel();
  await ctx.start();
  try {
    const original = ctx.settings.current.gameRoot;
    ctx.game.state.publish({ status: "running", versionId: "1.21", windowVisible: true });
    await assert.rejects(ctx.storage.changeRoot("new"), /关闭游戏/);
    assert.equal(ctx.storage.busy.read(), false);
    assert.equal(ctx.settings.current.gameRoot, original);
  } finally { await ctx.stop(); }
});

test("CerlUI themes provide valid light and dark palettes and handle legacy settings", async () => {
  const { schemeKey, hexToRgb } = await import("../lib/theme.ts");
  const { M3_SCHEMES } = await import("cerlui-kit2/theme");
  assert.equal(schemeKey(undefined), "baseline");
  assert.equal(schemeKey("constructor" as never), "baseline");
  for (const key of Object.keys(M3_SCHEMES) as (keyof typeof M3_SCHEMES)[]) {
    assert.equal(schemeKey(key), key);
    const { light, dark, pattern } = M3_SCHEMES[key];
    assert.ok(pattern);
    assert.notEqual(light.surface, dark.surface);
    for (const palette of [light, dark]) {
      for (const role of ["primary", "onPrimary", "surface", "onSurface", "surfaceContainerHigh", "outline"]) {
        assert.ok(!hexToRgb(palette[role]).includes("NaN"), key + "/" + role);
      }
    }
  }
});

test("missing client jar gets one repair, unrelated errors are never retried", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  for (const [error, missing, expected] of [
    ["[GAME_001] 客户端 jar 不存在", false, [1, 2]],
    ["[GAME_001] 游戏依赖不完整", true, [1, 1]],
    ["无法启动 Java", false, [0, 1]],
  ] as const) {
    let repairs = 0, launches = 0;
    const ctx = createLauncherKernel({
      async checkVersionFiles(_, versionId) {
        const files = missing && !repairs ? ["missing.jar"] : [];
        return { versionId, checked: 1, missingCount: files.length, missing: files };
      },
      async installVersion(_, versionId) {
        repairs++;
        return { versionId, versionType: "release", libraries: 1, assets: 0, javaMajor: 21 };
      },
      async launchGame() {
        if (++launches === 1) throw new Error(error);
        return 123;
      },
    });
    await ctx.start();
    try {
      const result = await ctx.game.launch({ root: "fixture", versionId: "1.21", playerName: "Alex", memoryMb: 1024 });
      assert.equal(result, expected[1] === 2);
      assert.deepEqual([repairs, launches], expected);
      if (!result) assert.equal(ctx.game.state.read().status, "idle");
    } finally { await ctx.stop(); }
  }
});

test("cancel during preflight prevents Java creation and permits a fresh launch", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  let resume!: () => void;
  const gate = new Promise<void>(resolve => { resume = resolve; });
  let launches = 0;
  const ctx = createLauncherKernel({
    async checkVersionFiles(_, versionId) {
      await gate;
      return { versionId, checked: 1, missingCount: 0, missing: [] };
    },
    async launchGame() { return ++launches; },
  });
  await ctx.start();
  const req = { root: "fixture", versionId: "1.21", playerName: "Alex", memoryMb: 1024 };
  try {
    const pending = ctx.game.launch(req);
    await ctx.game.stopGame();
    resume();
    assert.equal(await pending, false);
    assert.equal(launches, 0);
    assert.equal(ctx.game.state.read().status, "idle");
    assert.equal(await ctx.game.launch(req), true);
    assert.equal(launches, 1);
  } finally { await ctx.stop(); }
});

test("failed preflight or failed repair verification blocks spawning", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  for (const repair of [false, true]) {
    let launches = 0, checks = 0;
    const ctx = createLauncherKernel({
      async checkVersionFiles(_, versionId) {
        if (++checks === 1 && repair) return { versionId, checked: 1, missingCount: 1, missing: ["a.jar"] };
        throw new Error("read failed");
      },
      async installVersion(_, versionId) {
        return { versionId, versionType: "release", libraries: 1, assets: 0, javaMajor: 21 };
      },
      async launchGame() { return ++launches; },
    });
    await ctx.start();
    try {
      assert.equal(await ctx.game.launch({ root: "fixture", versionId: "1.21", playerName: "Alex", memoryMb: 1024 }), false);
      assert.equal(checks, repair ? 2 : 1);
      assert.equal(launches, 0);
      assert.equal(ctx.game.state.read().status, "idle");
    } finally { await ctx.stop(); }
  }
});

test("cancelling repair never aborts the shared download queue or launches Java", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  let started!: () => void, resume!: () => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const gate = new Promise<void>(resolve => { resume = resolve; });
  const calls: string[] = [];
  const ctx = createLauncherKernel({
    async checkVersionFiles(_, versionId) {
      const missing = calls.length ? [] : ["library.jar"];
      return { versionId, checked: 1, missingCount: missing.length, missing };
    },
    async installVersion(_, versionId) {
      calls.push("repair");
      started();
      await gate;
      return { versionId, versionType: "release", libraries: 1, assets: 0, javaMajor: 21 };
    },
    async launchGame() { calls.push("launch"); return 1; },
    async cancelInstall() { calls.push("cancel"); return true; },
  });
  await ctx.start();
  try {
    const pending = ctx.game.launch({ root: "fixture", versionId: "1.21", playerName: "Alex", memoryMb: 1024 });
    await entered;
    await ctx.game.stopGame();
    resume();
    assert.equal(await pending, false);
    assert.deepEqual(calls, ["repair"]);
    assert.equal(ctx.game.state.read().status, "idle");
  } finally { await ctx.stop(); }
});

test("completion racing with pause leaves one successful history entry", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  const errors: string[] = [];
  let finish!: () => void;
  const gate = new Promise<void>(resolve => { finish = resolve; });
  const ctx = createLauncherKernel({
    async installVersion(_, versionId) {
      await gate;
      return { versionId, versionType: "release", javaMajor: 21, libraries: 1, assets: 0 };
    },
    async cancelInstall() { finish(); return false; },
  });
  await ctx.start();
  try {
    ctx.notify.setSink(({ tone, title }) => { if (tone === "error") errors.push(title); });
    ctx.settings.update({ gameRoot: "sandbox" });
    const done = ctx.installQueue.enqueue({ edition: "java", versionId: "race" });
    await ctx.installer.interrupt();
    await done;
    assert.deepEqual(errors, []);
    assert.deepEqual(ctx.downloadHistory.records.read().map(record => record.status), ["completed"]);
  } finally { finish(); await ctx.stop(); }
});
