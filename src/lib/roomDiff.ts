import type { RoomResourceItem, RoomVersionInfo, InstalledVersion } from "./types";
type Mod = Pick<RoomResourceItem, "fileName" | "size" | "enabled">;
const key = (mod: Mod) => mod.fileName.replace(/\.(disabled|dis)$/i, "");
export function roomDiff(host: Mod[], local: Mod[], version?: RoomVersionInfo | null, installed?: InstalledVersion) {
  const issues: { kind: string; file: string }[] = [];
  const fields = [["mcVersion", "游戏版本"], ["loader", "加载器"], ["loaderVersion", "加载器版本"]] as const;
  if (version && installed) for (const [field, name] of fields) {
    const a = version[field] || "";
    const b = installed[field] || "";
    if (a.toLowerCase() !== b.toLowerCase())
      issues.push({kind: name, file: "房主 " + (a || "未标注") + " · 本机 " + (b || "未标注")});
  }
  const remaining = new Map(local.map(m => [m.fileName,m]));
  const unmatched = [];
  for (const mod of host) {
    const match = remaining.get(mod.fileName);
    if (!match) { unmatched.push(mod); continue; }
    remaining.delete(mod.fileName);
    if (match.enabled !== mod.enabled || match.size !== mod.size)
      issues.push({kind: match.enabled !== mod.enabled ? "启停不同" : "大小不同", file: mod.fileName});
  }
  const byName = new Map([...remaining.values()].map(m => [key(m),m]));
  for (const mod of unmatched) {
    const match = byName.get(key(mod));
    if (match) {
      byName.delete(key(mod));
      remaining.delete(match.fileName);
    }
    issues.push({kind: !match ? "本机缺少" : match.enabled !== mod.enabled ? "启停不同" : "文件名不同", file:mod.fileName});
  }
  for (const file of remaining.keys()) issues.push({kind:"本机独有",file});
  return issues;
}
