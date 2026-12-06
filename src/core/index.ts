import { Context } from "@cordisjs/core";
import { BackendService } from "./services/backend.ts";
import { ExtensionService } from "./services/extensions.ts";
import { NotifyService } from "./services/notify.ts";
import { SettingsService } from "./services/settings.ts";
import { ThemeService } from "./services/theme.ts";

export * from "./types.ts";
export { BackendService } from "./services/backend.ts";
export { ExtensionService } from "./services/extensions.ts";
export { NotifyService, type NotifySink } from "./services/notify.ts";
export { SettingsService, type SettingsUpdater } from "./services/settings.ts";
export { ThemeService } from "./services/theme.ts";

/**
 * Builds a fresh Cordis microkernel Context and registers all core launcher
 * services as plugins with declarative dependency injection.
 */
export function createLauncherKernel(): Context {
  const ctx = new Context({ name: "launcher-root" });
  ctx.plugin(SettingsService);
  ctx.plugin(ThemeService);
  ctx.plugin(NotifyService);
  ctx.plugin(BackendService);
  ctx.plugin(ExtensionService);
  return ctx;
}

let singletonKernel: Context | null = null;
let kernelStarted = false;

/**
 * Returns the shared Cordis kernel instance, starting all services on first access.
 */
export function getLauncherKernel(): Context {
  if (!singletonKernel) {
    singletonKernel = createLauncherKernel();
  }
  if (!kernelStarted) {
    kernelStarted = true;
    void singletonKernel.start();
  }
  return singletonKernel;
}
