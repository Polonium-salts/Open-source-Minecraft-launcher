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

test("launcher kernel registers every domain service as a plugin", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  const ctx = createLauncherKernel();
  await ctx.start();

  for (const name of [
    "settings", "theme", "notify", "backend", "extensions",
    "system", "java", "versions", "account", "download", "game",
    "navigation", "appearance",
  ] as const) {
    assert.ok(ctx[name as never], `${name} service should be registered`);
  }

  // Domain services expose the subscribe/current contract for React.
  assert.equal(typeof ctx.versions.subscribe, "function");
  assert.equal(typeof ctx.download.current, "object");
  assert.equal(ctx.navigation.current.view, "home");
  assert.equal(ctx.game.current.runtime.state, "idle");

  await ctx.stop();
});

test("navigation service owns view state and settings tab", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  const ctx = createLauncherKernel();
  await ctx.start();

  const changes: string[] = [];
  ctx.on("navigation/change", (view) => changes.push(view));

  ctx.navigation.navigate("download");
  ctx.navigation.navigate("download"); // no-op: same view
  ctx.navigation.setSettingsTab("download");

  assert.equal(ctx.navigation.current.view, "download");
  assert.equal(ctx.navigation.current.settingsTab, "download");
  assert.deepEqual(changes, ["download"]);

  await ctx.stop();
});

test("account service persists kind under the original storage keys", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  const ctx = createLauncherKernel();
  await ctx.start();

  ctx.account.selectKind("littleskin");
  assert.equal(localStorage.getItem("osml.accountKind"), "littleskin");
  assert.equal(localStorage.getItem("osml.offlineMode"), "0");

  ctx.account.selectKind("offline");
  assert.equal(localStorage.getItem("osml.offlineMode"), "1");
  assert.equal(ctx.account.active, null);
  assert.equal(ctx.account.bedrockSignedIn, false);

  await ctx.stop();
});

test("download service records speeds and keeps waveform bounded at 24 samples", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  const ctx = createLauncherKernel();
  await ctx.start();

  for (let i = 1; i <= 30; i += 1) ctx.download.recordSpeed(i * 100);
  assert.equal(ctx.download.current.speedHistory.length, 24);
  assert.equal(ctx.download.current.peakSpeedBps, 3000);

  ctx.download.resetSpeed();
  assert.equal(ctx.download.current.peakSpeedBps, 0);
  assert.equal(ctx.download.current.speedHistory.length, 0);

  await ctx.stop();
});

test("game service appends bounded logs and clears them", async () => {
  const { createLauncherKernel } = await import("./index.ts");
  const ctx = createLauncherKernel();
  await ctx.start();

  for (let i = 0; i < 1600; i += 1) ctx.game.pushLog("cobble", `line-${i}`);
  ctx.game.flushLogs();
  assert.equal(ctx.game.current.logs.length, 1500);
  assert.equal(ctx.game.current.logs.at(-1)?.line, "line-1599");

  ctx.game.clearLogs();
  assert.equal(ctx.game.current.logs.length, 0);

  await ctx.stop();
});
