import type { ContentFile, ContentVersionItem as Version } from "./types.ts";

export type Inventory = { name: string; sha1: string; enabled: boolean };
export type PlanRow = {
  project: string;
  version: Version;
  file: ContentFile;
  installed: boolean;
  conflict?: string;
};
export type PlanSource = {
  list: (project: string) => Promise<Version[]>;
  pinned: (project: string, version: string) => Promise<Version>;
};

function primary(v: Version) {
  return v.files.find(f => f.primary) ?? v.files[0];
}

export async function planMods(
  root: string, build: Version, game: string, loader: string,
  local: Inventory[], source: PlanSource, selected = new Set<string>(),
) {
  const rows: PlanRow[] = [];
  const seen = new Map<string, string>();
  const optional = new Map<string, string>();
  const targets = new Set<string>();
  const byHash = new Map(local.map(file => [file.sha1.toLowerCase(), file]));
  const compatible = (v: Version) => v.gameVersions.includes(game) &&
    (!v.loaders.length || v.loaders.some(l => l.toLowerCase() === loader.toLowerCase()));
  const installed = (v: Version) => {
    const hash = primary(v)?.sha1?.toLowerCase();
    return hash && byHash.get(hash);
  };

  async function visit(project: string, v: Version, catalog: Version[]) {
    if (seen.has(project)) {
      if (seen.get(project) !== v.id) throw Error("依赖要求不同版本：" + project);
      return;
    }
    if (seen.size >= 100) throw Error("依赖项目超过 100 个，请检查依赖关系");
    if (!compatible(v) || (v.projectId && v.projectId !== project))
      throw Error("项目或加载器不匹配：" + project + " · " + v.versionNumber);
    const file = primary(v);
    if (!file || !/^[^/\\]+\.jar$/i.test(file.filename)) throw Error("没有可安装的 JAR：" + project);
    const name = file.filename.toLowerCase();
    if (targets.has(name)) throw Error("多个项目使用同名文件：" + file.filename);
    targets.add(name);
    seen.set(project, v.id);
    const existing = installed(v);
    const collision = local.find(f => f.name.toLowerCase().replace(/\.(disabled|dis)$/, "") === name);
    const other = catalog.find(item => item.id !== v.id && installed(item));
    const conflict = existing && !existing.enabled ? "已停用，请先启用"
      : !existing && collision ? "同名文件已存在，请先检查"
      : other ? "已存在其他版本 " + other.versionNumber : undefined;

    for (const dep of v.dependencies ?? []) {
      let id = dep.project_id;
      const key = id || dep.version_id;
      if (!key) continue;
      if (dep.dependency_type === "optional") {
        if (seen.has(key) && !selected.has(key)) continue;
        optional.set(key, project);
        if (!selected.has(key)) continue;
      }
      if (id && seen.has(id)) {
        if (dep.version_id && seen.get(id) !== dep.version_id)
          throw Error("指定依赖版本冲突：" + id);
        continue;
      }
      const exact = dep.version_id ? await source.pinned(id ?? "", dep.version_id) : undefined;
      id ||= exact?.projectId ?? null;
      if (!id || (dep.version_id && exact?.id !== dep.version_id)) throw Error("无法识别依赖：" + key);
      const choices = exact && !local.length ? [] : (await source.list(id)).filter(compatible);
      const next = exact ?? choices.find(item => installed(item)) ?? choices.find(item => primary(item));
      if (!next) throw Error("未找到兼容依赖：" + id + " · " + game + " " + loader);
      await visit(id, next, choices);
    }
    rows.push({ project, version: v, file, installed: Boolean(existing), conflict });
  }
  await visit(root, build, local.length ? (await source.list(root)).filter(compatible) : []);
  for (const key of optional.keys()) {
    if (seen.has(key) && !selected.has(key)) optional.delete(key);
  }
  return { rows, optional };
}

export async function installPlan(rows: PlanRow[], completed: Set<string>, install: (row: PlanRow) => Promise<void>) {
  if (rows.some(row => row.conflict)) throw Error("请先处理冲突");
  for (const row of rows) {
    if (row.installed || completed.has(row.version.id)) continue;
    await install(row);
    completed.add(row.version.id);
  }
}
