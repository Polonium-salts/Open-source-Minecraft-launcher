import { Service, type Context } from "@cordisjs/core";
import type { NotifyPayload, NotifyTone } from "../types.ts";
import "../types.ts";

export type NotifySink = (payload: NotifyPayload) => void;

function defaultSonnerSink({ tone, title, description }: NotifyPayload): void {
  if (typeof window === "undefined") return;
  void import("sonner").then(({ toast }) => {
    const options = {
      description,
      duration: tone === "error" ? 8000 : 5000,
    };
    if (tone === "success") toast.success(title, options);
    else if (tone === "error") toast.error(title, options);
    else if (tone === "warning") toast.warning(title, options);
    else toast.info(title, options);
  });
}

/**
 * Cordis `notify` service: unified toast & notification bus across core views
 * and user extensions.
 */
export class NotifyService extends Service {
  private sink: NotifySink = defaultSonnerSink;

  constructor(ctx: Context) {
    super(ctx, "notify", true);
  }

  setSink(sink: NotifySink): void {
    this.sink = sink;
  }

  send = (tone: NotifyTone, title: string, description?: string): void => {
    const payload: NotifyPayload = { tone, title, description };
    this.ctx.emit("notify", payload);
    this.sink(payload);
  };
}
