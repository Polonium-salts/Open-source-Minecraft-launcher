import { Service, type Context } from "@cordisjs/core";
import * as backend from "../../lib/backend.ts";
import "../types.ts";

/**
 * Cordis `backend` service: bridges Electron IPC / Rust core events into
 * typed Cordis lifecycle events and guarantees clean unsubscribe on disposal.
 */
export class BackendService extends Service {
  api: typeof backend = backend;

  constructor(ctx: Context) {
    super(ctx, "backend", true);
  }

  protected override async start() {
    const { subscribe } = this.api;
    const bindings: Promise<void>[] = [];
    let disposed = false;
    const cleanups: Array<() => void> = [];

    const track = (promise: Promise<() => void>) => {
      bindings.push(promise.then((unlisten) => {
        if (disposed) {
          unlisten();
        } else {
          cleanups.push(unlisten);
        }
      }).catch((error) => console.warn("后端事件订阅失败", error)));
    };

    track(
      subscribe("install:progress", (payload) => {
        this.ctx.emit("backend/install-progress", payload);
      }),
    );

    track(
      subscribe("game:log", (payload) => {
        this.ctx.emit("backend/game-log", payload);
      }),
    );

    track(
      subscribe("game:status", (status) => {
        this.ctx.emit("backend/game-status", status);
      }),
    );

    track(
      subscribe("game:exit", (payload) => {
        this.ctx.emit("backend/game-exit", payload);
      }),
    );

    track(
      subscribe("multiplayer:install", (state) => {
        this.ctx.emit("backend/multiplayer-install", state);
      }),
    );

    track(
      subscribe("content:progress", (payload) => {
        this.ctx.emit("backend/content-progress", payload);
      }),
    );

    track(subscribe("multiplayer:status", payload => this.ctx.emit("backend/multiplayer-status", payload)));
    track(subscribe("multiplayer:log", payload => this.ctx.emit("backend/multiplayer-log", payload)));
    track(subscribe("multiplayer:clone", payload => this.ctx.emit("backend/multiplayer-clone", payload)));
    track(subscribe("update:progress", payload => this.ctx.emit("backend/update-progress", payload)));

    this.ctx.effect(() => () => {
      disposed = true;
      while (cleanups.length > 0) {
        cleanups.pop()?.();
      }
    });
    await Promise.all(bindings);
  }
}
