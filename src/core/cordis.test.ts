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

  const received: boolean[] = [];
  ctx.on("settings/change", (next) => {
    received.push(next.enableExtensions);
  });

  const initial = ctx.settings.current.enableExtensions;
  ctx.settings.update({ enableExtensions: !initial });

  assert.equal(ctx.settings.current.enableExtensions, !initial);
  assert.deepEqual(received, [!initial]);

  ctx.settings.update({ enableExtensions: initial });
  await ctx.stop();
});
