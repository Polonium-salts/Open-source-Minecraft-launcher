import { Service, type Context } from "@cordisjs/core";
import type { MultiplayerConfig, MultiplayerStatus } from "../../lib/types.ts";
import "../types.ts";
import { Snapshot } from "./snapshot.ts";

export class MultiplayerService extends Service {
  static inject = ["settings", "backend"];
  readonly status = new Snapshot<MultiplayerStatus | null>(null);
  readonly logs = new Snapshot<string[]>([]);
  private revision = 0;
  private query = 0;
  private root = "";
  private installing?: Promise<MultiplayerStatus>;

  constructor(ctx: Context) { super(ctx, "multiplayer", true); }

  protected override start() {
    this.root = this.ctx.settings.current.gameRoot;
    this.ctx.on("settings/change", (next, prev) => {
      if (next.gameRoot !== prev.gameRoot) this.reset(next.gameRoot);
    });
    this.ctx.on("backend/multiplayer-status", value => {
      this.revision++;
      this.status.publish(value);
    });
    this.ctx.on("backend/multiplayer-log", ({ stream, line }) => {
      this.logs.publish([...this.logs.read(), `[${stream}] ${line}`].slice(-240));
    });
    this.ctx.effect(() => () => this.reset(""));
  }

  private reset(root: string) {
    this.root = root;
    this.revision++;
    this.installing = undefined;
    this.status.publish(null);
    this.logs.publish([]);
  }

  private async update(root: string, request: () => Promise<MultiplayerStatus>) {
    if (root !== this.root) this.reset(root);
    const token = ++this.revision;
    const value = await request();
    if (token === this.revision) {
      this.revision++;
      this.status.publish(value);
    }
    return value;
  }

  async refresh(root: string) {
    if (root !== this.root) this.reset(root);
    const token = ++this.query;
    const revision = this.revision;
    const value = await this.ctx.backend.api.getMultiplayerStatus(root);
    if (token === this.query && revision === this.revision) this.status.publish(value);
    return this.status.read();
  }

  install(root: string) {
    if (this.installing && this.root === root) return this.installing;
    const pending = this.update(root, () => this.ctx.backend.api.installEasytier(root));
    this.installing = pending;
    const clear = () => {
      if (this.installing === pending) this.installing = undefined;
    };
    void pending.then(clear, clear);
    return pending;
  }

  connect(root: string, config: MultiplayerConfig) {
    return this.update(root, () => this.ctx.backend.api.startMultiplayer(root, config));
  }

  disconnect(root: string) {
    return this.update(root, () => this.ctx.backend.api.stopMultiplayer(root));
  }
}
