import { Service, type Context } from "@cordisjs/core";
import { subscribe } from "../../lib/backend.ts";
import "../types.ts";

/**
 * Cordis `backend` service: bridges Electron IPC / Rust core events into
 * typed Cordis lifecycle events and guarantees clean unsubscribe on disposal.
 */
export class BackendService extends Service {
  constructor(ctx: Context) {
    super(ctx, "backend", true);
  }

  protected override start(): void {
    let disposed = false;
    const cleanups: Array<() => void> = [];

    const track = (promise: Promise<() => void>) => {
      void promise.then((unlisten) => {
        if (disposed) {
          unlisten();
        } else {
          cleanups.push(unlisten);
        }
      });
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
        if (status.state === "running") {
          this.ctx.emit("game/launch", status);
        }
      }),
    );

    track(
      subscribe("game:exit", (payload) => {
        this.ctx.emit("backend/game-exit", payload);
        this.ctx.emit("game/exit", payload);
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

    this.ctx.effect(() => () => {
      disposed = true;
      while (cleanups.length > 0) {
        cleanups.pop()?.();
      }
    });
  }
}
