import type { Context } from "@cordisjs/core";
import "../types.ts";

export const developerPreferences = {
  name: "developer-preferences",
  inject: ["settings", "backend"],
  apply(scope: Context) {
    const sync = () => {
      const { enableDevTools, showBackendConsole } = scope.settings.current;
      void scope.backend.api.configureDeveloperOptions({
        devToolsEnabled: enableDevTools, backendConsoleEnabled: showBackendConsole,
      }).catch(error => console.warn("开发者选项同步失败", error));
    };
    scope.on("ready", sync);
    scope.on("settings/change", (next, prev) => {
      if (next.enableDevTools !== prev.enableDevTools || next.showBackendConsole !== prev.showBackendConsole) sync();
    });
  },
};
