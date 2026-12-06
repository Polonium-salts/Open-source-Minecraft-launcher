import { Service, type Context } from "@cordisjs/core";
import { extensionRuntime } from "../../lib/extensions.ts";
import "../types.ts";

/**
 * Cordis `extensions` service: attaches the extension host to the kernel
 * Context, synchronizes the Developer master toggle, and forwards `notify`
 * requests through the Cordis `notify` service.
 */
export class ExtensionService extends Service {
  static inject = ["settings", "notify"];

  readonly runtime = extensionRuntime;

  constructor(ctx: Context) {
    super(ctx, "extensions", true);
  }

  protected override start(): void {
    extensionRuntime.attachContext(this.ctx);
    extensionRuntime.setNotificationHandler((title, message, type = "info") => {
      this.ctx.notify.send(type, title, message);
    });
    extensionRuntime.setEnabled(this.ctx.settings.current.enableExtensions);

    this.ctx.on("settings/change", (next) => {
      extensionRuntime.setEnabled(next.enableExtensions);
    });

    this.ctx.effect(() => () => {
      extensionRuntime.detachContext();
    });
  }
}
