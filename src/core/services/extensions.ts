import { Service, type Context } from "@cordisjs/core";
import { ExtensionRuntimeManager, type ExtensionLogEntry } from "../../lib/extensions.ts";
import type { ExtensionItem } from "../../lib/types.ts";
import { Snapshot } from "./snapshot.ts";
import "../types.ts";

// Avoid serializing large WASM, HTML and icon strings on every scan.
function unchanged(a: ExtensionItem, b: ExtensionItem) {
  const keys = Object.keys(a) as (keyof ExtensionItem)[];
  return keys.length === Object.keys(b).length && keys.every(key =>
    a[key] === b[key] || (typeof a[key] === "object" && JSON.stringify(a[key]) === JSON.stringify(b[key])));
}

export class ExtensionService extends Service {
  static inject = ["settings", "notify", "backend"];
  readonly runtime = new ExtensionRuntimeManager();
  readonly items = new Snapshot<ExtensionItem[]>([]);
  readonly logs = new Snapshot<ExtensionLogEntry[]>([]);
  readonly busy = new Snapshot(false);
  readonly error = new Snapshot("");
  private generation = 0;
  private root = "";

  constructor(ctx: Context) { super(ctx, "extensions", true); }

  protected override start() {
    const host = this.runtime;
    host.attachContext(this.ctx);
    host.setNotificationHandler((title, message, tone = "info") =>
      this.ctx.notify.send(tone, title, message));
    const unsubscribe = host.addLogListener(this.logs.publish);
    const reset = () => {
      this.generation++;
      host.setEnabled(false);
      this.items.publish([]);
      this.error.publish("");
      this.busy.publish(false);
      this.root = this.ctx.settings.current.gameRoot;
      if (this.ctx.settings.current.enableExtensions) {
        host.setEnabled(true);
        void this.refresh();
      }
    };
    this.ctx.on("settings/change", (next, prev) => {
      if (next.gameRoot !== prev.gameRoot || next.enableExtensions !== prev.enableExtensions) reset();
    });
    this.ctx.effect(() => () => {
      this.generation++;
      host.detachContext();
      unsubscribe();
      this.items.publish([]);
      this.busy.publish(false);
    });
    reset();
  }

  private async run(action?: (root: string) => Promise<string>, reloadId?: string) {
    if (this.busy.read() || !this.runtime.isEnabled()) return;
    const token = this.generation;
    const root = this.root;
    this.busy.publish(true);
    this.error.publish("");
    try {
      const message = action ? await action(root) : undefined;
      if (token !== this.generation) return;
      const list = await this.ctx.backend.api.listExtensions(root);
      if (token !== this.generation) return;
      const previous = new Map(this.items.read().map(item => [item.id, item]));
      const next = list.map(item => {
        const old = previous.get(item.id);
        if (!old || item.id === reloadId || !unchanged(old, item)) return item;
        previous.delete(item.id);
        return old;
      });
      for (const id of previous.keys()) this.runtime.deactivateExtension(id);
      const existing = new Set(this.items.read());
      this.items.publish(next);
      await Promise.all(next.filter(item => item.enabled && !existing.has(item))
        .map(item => this.runtime.activateExtension(item)));
      if (message && token === this.generation) this.ctx.notify.send("success", message);
    } catch (error) {
      if (token === this.generation) this.error.publish(String(error));
    } finally {
      if (token === this.generation) this.busy.publish(false);
    }
  }

  refresh(id?: string) { return this.run(undefined, id); }

  toggle(item: ExtensionItem) {
    return this.run(async root => {
      await this.ctx.backend.api.toggleExtension(item.id, !item.enabled, root);
      if (item.enabled && this.items.read().includes(item)) {
        this.runtime.deactivateExtension(item.id);
        this.items.publish(this.items.read().map(old => old === item ? { ...item, enabled: false } : old));
      }
      return (item.enabled ? "已停用 " : "已启用 ") + item.manifest.name;
    });
  }

  uninstall(item: ExtensionItem) {
    return this.run(async root => {
      await this.ctx.backend.api.uninstallExtension(item.id, root);
      if (this.items.read().includes(item)) {
        this.runtime.deactivateExtension(item.id);
        this.items.publish(this.items.read().filter(old => old !== item));
      }
      return "已卸载 " + item.manifest.name;
    });
  }

  install(path: string, directory = false) {
    return this.run(async root => {
      const api = this.ctx.backend.api;
      const item = await (directory ? api.installExtensionDir(path, root) : api.installExtensionZip(path, root));
      return "已安装 " + item.manifest.name;
    });
  }

  sample() {
    return this.run(async root => {
      await this.ctx.backend.api.createSampleExtension(undefined, root);
      return "已安装示例扩展";
    });
  }

  async exportZip(item: ExtensionItem) {
    const path = `${item.folderPath}/../${item.id}-v${item.manifest.version}.zip`;
    const message = await this.ctx.backend.api.exportExtensionZip(item.id, path, this.root);
    this.ctx.notify.send("success", "已导出扩展", message);
  }
}
