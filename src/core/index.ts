import { Context } from "@cordisjs/core";
import { BackendService } from "./services/backend";
import { ExtensionService } from "./services/extensions";
import { NotifyService } from "./services/notify";
import { SettingsService } from "./services/settings";
import { ThemeService } from "./services/theme";

export * from "./types";
export { BackendService } from "./services/backend";
export { ExtensionService } from "./services/extensions";
export { NotifyService, type NotifySink } from "./services/notify";
export { SettingsService, type SettingsUpdater } from "./services/settings";
export { ThemeService } from "./services/theme";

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
