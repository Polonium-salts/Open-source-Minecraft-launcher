import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "./ui/button";
import { downloadContentFile, getContentVersions, getPinnedVersion, isDesktop } from "../lib/backend";
import { invoke } from "../lib/desktop";
import { formatBytes } from "../lib/format";
import { installPlan, planMods, type Inventory, type PlanSource } from "../lib/modPlan";
import type { ContentHit, ContentVersionItem, InstalledVersion } from "../lib/types";

type Plan = Awaited<ReturnType<typeof planMods>>;

export function ModInstallDialog({ project, build, target, root, isolation, names, close, finish }: {
  project: ContentHit; build: ContentVersionItem; target: InstalledVersion; root: string;
  isolation?: string; names: Map<string, ContentHit>; close: () => void; finish: (count: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [plan, setPlan] = useState<Plan>();
  const [selected, setSelected] = useState(new Set<string>());
  const [error, setError] = useState("");
  const [current, setCurrent] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const completed = useRef(new Set<string>());
  const game = target.mcVersion ?? "";
  const loader = target.loader ?? "";
  const inventory = useMemo(() => {
    let result: Promise<Inventory[]> | undefined;
    return () => result ??= isDesktop ? invoke<Inventory[]>("mod_inventory", {
      root, versionId: target.id, isolation,
    }) : Promise.resolve([]);
  }, [root, target.id, isolation, refresh]);
  const source = useMemo<PlanSource>(() => {
    const lists = new Map<string, Promise<ContentVersionItem[]>>();
    return {
      list(id) {
        if (!lists.has(id)) lists.set(id, getContentVersions(id, game, loader));
        return lists.get(id)!;
      },
      pinned: getPinnedVersion,
    };
  }, [game, loader, refresh]);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    inventory().then(files => planMods(project.projectId, build, game, loader, files, source, selected))
      .then(value => { if (active) setPlan(value); })
      .catch(err => { if (active) { setPlan(undefined); setError(String(err)); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [build, inventory, project.projectId, game, loader, source, selected]);

  const rows = plan?.rows ?? [];
  const pending = rows.filter(r => !r.installed && !completed.current.has(r.version.id));
  const blocked = rows.some(r => r.conflict);
  const title = (id: string) => id === project.projectId ? project.title
    : names.get(id)?.title ?? rows.find(row => row.project === id)?.version.name ?? id;
  async function confirm() {
    setError("");
    try {
      await installPlan(rows, completed.current, async ({ file, version, project: id }) => {
        setCurrent(file.filename);
        const result = await downloadContentFile({
          root, isolation, instanceId: target.id, projectType: "mod", loader,
          gameVersions: version.gameVersions, title: title(id), url: file.url,
          filename: file.filename, sha1: file.sha1, size: file.size,
        });
        if (!result.success) throw Error("下载失败：" + file.filename);
      });
      finish(completed.current.size);
    } catch (e) {
      setError(String(e));
    } finally {
      setCurrent("");
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="install-heading" onCancel={e => {
      e.preventDefault();
      if (!current) close();
    }} className="m-auto w-[540px] max-w-[94vw] rounded-2xl border border-border bg-card p-5 text-foreground shadow-xl backdrop:bg-black/60">
      <h2 id="install-heading" className="text-lg font-semibold">安装 {project.title}</h2>
      <p className="mt-1 text-xs text-muted-foreground">目标实例 · {target.id} · {target.id === game ? "" : game} {loader}</p>
      <div className="my-4 max-h-[50vh] space-y-2 overflow-y-auto">
        {loading ? <p role="status" className="py-5 text-sm">正在检查本地文件和前置模组…</p> : <>
          {rows.map(row => (
            <div key={row.project} className="flex items-center gap-3 rounded-lg bg-muted p-3 text-xs">
              <div className="min-w-0 flex-1">
                <strong className="block truncate">{row.project === project.projectId ? "主模组" : "依赖"} · {title(row.project)}</strong>
                <p className="mt-1 truncate font-mono text-muted-foreground" title={row.file.filename}>{row.file.filename}</p>
              </div>
              <span className={row.conflict ? "text-destructive" : "text-primary"}>
                {row.conflict || (row.installed ? "已安装" : completed.current.has(row.version.id) ? "已完成"
                  : current === row.file.filename ? "下载中" : formatBytes(row.file.size))}
              </span>
            </div>
          ))}
          {plan && [...plan.optional].map(([id, parent]) => (
            <label key={id} className="flex items-center gap-2 p-2 text-xs">
              <input type="checkbox" checked={selected.has(id)} disabled={Boolean(current)}
                onChange={() => {
                  const next = new Set(selected);
                  if (next.has(id)) next.delete(id); else next.add(id);
                  setSelected(next);
                }} />
              可选 · {title(id)}（来自 {title(parent)}）
            </label>
          ))}
        </>}
        {error && <p role="alert" className="break-words text-xs text-destructive">{error}</p>}
      </div>
      <p aria-live="polite" className="mb-4 text-xs text-muted-foreground">
        {current ? "正在安装 " + current : blocked ? "请在版本设置中处理冲突后重新检查。"
          : plan && !loading ? "待下载 " + pending.length + " 个文件 · " + formatBytes(pending.reduce((sum,r) => sum + r.file.size, 0)) : ""}
      </p>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" disabled={Boolean(current)} onClick={close}>关闭</Button>
        {error && !plan && selected.size > 0 && <Button variant="outline" onClick={() => setSelected(new Set())}>取消可选项</Button>}
        {blocked || (!plan && error) ? <Button onClick={() => setRefresh(refresh + 1)}>重新检查</Button>
          : <Button disabled={loading || !plan || Boolean(current)} onClick={() => void confirm()}>
            {current ? "安装中…" : error ? "重试未完成项" : pending.length ? "确认安装" : "完成"}
          </Button>}
      </div>
    </dialog>
  );
}
