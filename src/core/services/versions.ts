import { Service, type Context } from "@cordisjs/core";
import "../types.ts";

export class VersionService extends Service {
  static inject = ["backend", "downloads", "settings"];

  constructor(ctx: Context) { super(ctx, "versions", true); }

  check(root: string, id: string) {
    return this.ctx.backend.api.checkVersionFiles(root, id);
  }

  async repair(root: string, id: string) {
    const result = await this.ctx.downloads.installVersion(root, id, this.ctx.settings.current.downloadThreads);
    this.ctx.emit("game/repaired", root);
    const check = await this.check(root, id).catch(() => null);
    if (check?.missingCount) throw new Error("补全后仍缺少文件 " + check.missing.slice(0, 3).join("、"));
    return result;
  }

  async remove(root: string, id: string, edition: "java" | "bedrock") {
    if (edition === "bedrock") await this.ctx.backend.api.deleteBedrockVersion(id, root);
    else await this.ctx.backend.api.deleteVersion(root, id);
    this.ctx.emit("versions/removed", root, id, edition);
  }
}
