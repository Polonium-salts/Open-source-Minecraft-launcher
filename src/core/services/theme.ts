import { Service, type Context } from "@cordisjs/core";
import { setLanguage } from "../../lib/i18n.ts";
import { applyThemeToDom } from "../../lib/theme.ts";
import type { LauncherSettings } from "../../lib/types.ts";
import "../types.ts";

/**
 * Cordis `theme` service: keeps DOM theme variables, CerlUI `[data-theme]`,
 * system dark-mode listener, and active UI language synchronized with `settings`.
 */
export class ThemeService extends Service {
  static inject = ["settings"];

  constructor(ctx: Context) {
    super(ctx, "theme", true);
  }

  protected override start(): void {
    const syncLanguageAndTheme = (settings: LauncherSettings) => {
      setLanguage(settings.language);
      applyThemeToDom(settings);
    };

    syncLanguageAndTheme(this.ctx.settings.current);

    let rafId: number | null = null;
    const cancelPendingFrame = () => {
      if (rafId !== null && typeof window !== "undefined") {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    this.ctx.on("settings/change", (next, prev) => {
      if (next.language !== prev.language) setLanguage(next.language);
      const keys: (keyof LauncherSettings)[] = ["themeMode", "colorScheme", "customThemeColor",
        "fontFamily", "fontWeight", "letterSpacing", "enableAnimation", "enableMica", "uiOpacity"];
      if (keys.every(key => next[key] === prev[key])) return;
      if (typeof window === "undefined") {
        applyThemeToDom(next);
        return;
      }
      cancelPendingFrame();
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        applyThemeToDom(this.ctx.settings.current);
      });
    });

    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      const media = window.matchMedia("(prefers-color-scheme: dark)");
      const onMediaChange = () => {
        if (this.ctx.settings.current.themeMode === "system") {
          applyThemeToDom(this.ctx.settings.current);
        }
      };
      media.addEventListener("change", onMediaChange);
      this.ctx.effect(() => () => {
        media.removeEventListener("change", onMediaChange);
        cancelPendingFrame();
      });
    } else {
      this.ctx.effect(() => () => {
        cancelPendingFrame();
      });
    }
  }
}
