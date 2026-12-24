import { Service, type Context } from "@cordisjs/core";
import { hydrateSettingsFromDisk, loadSettings, saveSettings } from "../../lib/settings.ts";
import type { LauncherSettings } from "../../lib/types.ts";
import "../types.ts";

export type SettingsUpdater =
  | Partial<LauncherSettings>
  | ((prev: LauncherSettings) => LauncherSettings);

/**
 * Cordis `settings` service: single source of truth for launcher settings,
 * disk hydration, debounced persistence, and `settings/change` broadcasts.
 */
export class SettingsService extends Service {
  private _current: LauncherSettings;
  private listeners = new Set<(settings: LauncherSettings) => void>();
  private saveTimer: number | null = null;

  constructor(ctx: Context) {
    super(ctx, "settings", true);
    this._current = loadSettings();
  }

  get current(): LauncherSettings {
    return this._current;
  }

  subscribe = (listener: (settings: LauncherSettings) => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  update = (updater: SettingsUpdater): LauncherSettings => {
    const prev = this._current;
    const next =
      typeof updater === "function" ? updater(prev) : { ...prev, ...updater };
    if (next === prev) {
      return prev;
    }
    this._current = next;
    this.scheduleSave();
    this.notifySubscribers();
    this.ctx.emit("settings/change", next, prev);
    return next;
  };

  flush = (): void => {
    if (this.saveTimer !== null && typeof window !== "undefined") {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (typeof window !== "undefined") {
      saveSettings(this._current);
    }
  };

  private scheduleSave(): void {
    if (typeof window === "undefined") return;
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
    }
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      saveSettings(this._current);
    }, 200);
  }

  private notifySubscribers(): void {
    for (const listener of this.listeners) {
      listener(this._current);
    }
  }

  async reload() {
    const previous = this._current;
    const hydrated = await hydrateSettingsFromDisk();
    if (hydrated && previous === this._current) this.update(hydrated);
  }

  protected override start(): void {
    if (typeof window === "undefined") return;

    let alive = true;
    void hydrateSettingsFromDisk().then((hydrated) => {
      if (!alive || !hydrated) return;
      const prev = this._current;
      this._current = hydrated;
      this.notifySubscribers();
      this.ctx.emit("settings/change", hydrated, prev);
    });

    const onBeforeUnload = () => {
      this.flush();
    };
    window.addEventListener("beforeunload", onBeforeUnload);

    this.ctx.effect(() => () => {
      alive = false;
      window.removeEventListener("beforeunload", onBeforeUnload);
      this.flush();
    });
  }
}
