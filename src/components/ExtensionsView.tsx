import { listBuiltinPlugins } from "../core";
import { useEffect, useState, useRef } from "react";
import {
  Puzzle,
  Download,
  Sparkles,
  RefreshCw,
  FolderOpen,
  FolderInput,
  BookOpen,
  Terminal,
  ExternalLink,
  Trash2,
  Share2,
  ShieldCheck,
  Search,
  X,
  Code2,
  Cpu,
  ChevronDown,
} from "lucide-react";
import { cn } from "cn";
import type { ExtensionItem } from "../lib/types";
import { useCordis, useCordisEvent, useService, useSnapshot } from "../core/react";
import { open as openDialog } from "@/lib/desktop";
import { Button, CerlButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "./ui";

const PERMISSION_DESCRIPTIONS: Record<string, string> = {
  "launcher:game": "监听游戏启动、退出与状态变化事件",
  "launcher:storage": "拥有独立的持久化键值存储空间",
  "launcher:notification": "向启动器桌面与托盘发送交互通知",
  "launcher:rust": "调用扩展内置的高性能 Rust (WASM) 协处理器",
  "network": "允许通过网络请求远程数据与资源",
  storage: "使用 chrome.storage 保存扩展数据",
  notifications: "通过 chrome.notifications 发送系统通知",
  unlimitedStorage: "Chrome 存储权限，与本地扩展共享同一存储区",
};

type ExtensionFilter = "all" | "enabled" | "disabled" | "rust" | "chrome" | "ui";

const FILTERS: ReadonlyArray<{ id: ExtensionFilter; label: string }> = [
  { id: "all", label: "全部" },
  { id: "enabled", label: "已启用" },
  { id: "disabled", label: "已停用" },
  { id: "rust", label: "Rust" },
  { id: "chrome", label: "Chrome" },
  { id: "ui", label: "UI" },
];

export function ExtensionsView() {
  const ctx = useCordis();
  const [builtin, setBuiltin] = useState(false);
  const [plugins, setPlugins] = useState(() => listBuiltinPlugins(ctx));
  const syncPlugins = () => setPlugins(listBuiltinPlugins(ctx));
  useCordisEvent("internal/status", syncPlugins);
  useCordisEvent("internal/runtime", syncPlugins);
  const manager = useService("extensions");
  const extensionRuntime = manager.runtime;
  const extensions = useSnapshot(manager.items);
  const loading = useSnapshot(manager.busy);
  const error = useSnapshot(manager.error);
  const logs = useSnapshot(manager.logs);
  const gameRoot = ctx.settings.current.gameRoot;
  const [expanded, setExpanded] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ExtensionFilter>("all");
  const [showConsole, setShowConsole] = useState(false);
  const [popup, setActivePopupExt] = useState<ExtensionItem | null>(null);
  const [test, setRustTestExt] = useState<ExtensionItem | null>(null);
  const activePopupExt = popup?.enabled && extensions.includes(popup) ? popup : null;
  const rustTestExt = test?.enabled && extensions.includes(test) ? test : null;
  const [rustTestArgA, setRustTestArgA] = useState("64");
  const [rustTestArgB, setRustTestArgB] = useState("36");
  const [rustTestResult, setRustTestResult] = useState<string | null>(null);
  const [rustTesting, setRustTesting] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!activePopupExt) setActivePopupExt(null);
    if (!rustTestExt) setRustTestExt(null);
  }, [activePopupExt, rustTestExt]);

  const report = (err: unknown) => ctx.notify.send("error", "扩展操作失败", String(err));
  const install = async (directory: boolean) => {
    try {
      const selected = await openDialog(directory
        ? { title: "选择已解压的扩展目录", directory: true }
        : { title: "选择扩展安装包", filters: [{ name: "ZIP / CRX", extensions: ["zip", "crx"] }] });
      if (typeof selected !== "string" || ctx.settings.current.gameRoot !== gameRoot) return;
      if (confirm("扩展可以在启动器中执行脚本，安装后会自动加载。确认信任并安装该扩展吗？")) {
        await manager.install(selected, directory);
      }
    } catch (err) { report(err); }
  };

  // Handle postMessage communication from the iframe popup.
  useEffect(() => {
    type PopupMessage = {
      type?: string;
      payload?: {
        title?: string;
        message?: string;
        type?: "info" | "success" | "warning" | "error";
      };
      callId?: string;
      fnName?: string;
      args?: Record<string, unknown>;
      extId?: string;
      message?: unknown;
    };

    const handleMessage = async (ev: MessageEvent) => {
      const data = ev.data as PopupMessage | null;
      if (!data?.type) return;
      if (!activePopupExt || !iframeRef.current || ev.source !== iframeRef.current.contentWindow) {
        return;
      }
      const reply = ev.source as WindowProxy | null;

      if (data.type === "EXT_NOTIFY") {
        const payload = data.payload ?? {};
        ctx.notify.send(payload.type || "info", payload.title || "扩展提示", payload.message || "");
      } else if (data.type === "EXT_RUNTIME_SEND") {
        const { callId, extId, message } = data;
        if (!callId || !extId) return;
        if (activePopupExt && activePopupExt.id !== extId) return;
        try {
          const response = await extensionRuntime.dispatchMessage(extId, message, {
            id: extId,
            url: "popup",
          });
          reply?.postMessage({ type: "EXT_RUNTIME_RESPONSE", callId, response }, "*");
        } catch (err) {
          reply?.postMessage(
            { type: "EXT_RUNTIME_RESPONSE", callId, error: String(err) },
            "*",
          );
        }
      } else if (data.type === "EXT_CALL_RUST") {
        const { callId, fnName, args, extId } = data;
        if (!callId || !fnName || !extId) return;
        const targetExt = activePopupExt;
        if (targetExt.id !== extId) return;
        try {
          const wasm = await extensionRuntime.getOrInitWasm(targetExt);
          let res: unknown;
          if (wasm && wasm.exports && typeof (wasm.exports as Record<string, unknown>)[fnName] === "function") {
            const fn = (wasm.exports as Record<string, unknown>)[fnName] as (...a: unknown[]) => unknown;
            res = fn(Number(args?.a || 0), Number(args?.b || 0));
          } else {
            const { executeExtensionRust } = ctx.backend.api;
            res = await executeExtensionRust(extId, fnName, args ?? {}, gameRoot);
          }
          reply?.postMessage({ type: "EXT_RUST_RESULT", callId, result: res }, "*");
        } catch (err) {
          reply?.postMessage({ type: "EXT_RUST_RESULT", callId, error: String(err) }, "*");
        }
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [extensions, gameRoot, activePopupExt, ctx, extensionRuntime]);

  const runRustComputation = async (ext: ExtensionItem) => {
    setRustTesting(true);
    setRustTestResult(null);
    try {
      const a = Number(rustTestArgA) || 0;
      const b = Number(rustTestArgB) || 0;
      const wasm = await extensionRuntime.getOrInitWasm(ext);
      if (wasm && wasm.exports && typeof (wasm.exports as Record<string, unknown>)["compute"] === "function") {
        const fn = (wasm.exports as Record<string, unknown>)["compute"] as (a: number, b: number) => number;
        const res = fn(a, b);
        setRustTestResult(`WebAssembly 原生执行结果: compute(${a}, ${b}) = ${res}`);
      } else {
        const { executeExtensionRust } = ctx.backend.api;
        const res = await executeExtensionRust(ext.id, "compute", { a, b }, gameRoot);
        setRustTestResult(`后端 Rust 引擎响应: compute(${a}, ${b}) = ${res.result ?? JSON.stringify(res)}`);
      }
    } catch (err) {
      setRustTestResult(`执行异常: ${String(err)}`);
    } finally {
      setRustTesting(false);
    }
  };

  const filteredExtensions = extensions.filter((ext) => {
    const matchSearch =
      ext.manifest.author?.toLowerCase().includes(search.toLowerCase()) ||
      ext.manifest.name.toLowerCase().includes(search.toLowerCase()) ||
      ext.id.toLowerCase().includes(search.toLowerCase()) ||
      (ext.manifest.description || "").toLowerCase().includes(search.toLowerCase());

    if (!matchSearch) return false;
    if (filter === "enabled") return ext.enabled;
    if (filter === "disabled") return !ext.enabled;
    if (filter === "rust") return ext.hasRust;
    if (filter === "chrome") return ext.format === "chrome";
    if (filter === "ui") return ext.hasUi;
    return true;
  });

  const enabled = extensions.filter(ext => ext.enabled).length;
  const resetSearch = () => { setSearch(""); setFilter("all"); };
  return (
    <div className="space-y-4">
      <PageHeader title="扩展管理" actions={builtin ? null : <>
        <CerlButton variant="outlined" disabled={loading} onClick={() => install(true)} icon={<FolderInput size={16} />}>
          载入目录
        </CerlButton>
        <CerlButton disabled={loading} onClick={() => install(false)} icon={<Download size={16} />}>
          安装扩展
        </CerlButton>
      </>} />
      <div className="flex gap-5 border-b border-border/60" role="group" aria-label="插件类型">
        {[false, true].map(isBuiltin => (
          <button type="button" key={String(isBuiltin)} aria-pressed={builtin === isBuiltin}
            onClick={() => setBuiltin(isBuiltin)}
            className={cn("flex items-center gap-2 border-b-2 px-1 pb-2 text-sm font-medium transition-colors",
              builtin === isBuiltin ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {isBuiltin ? "内置插件" : "用户扩展"}
            <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums">{isBuiltin ? plugins.length : extensions.length}</span>
          </button>
        ))}
      </div>
      {builtin ? <BuiltinPlugins plugins={plugins} /> : <>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="mr-auto">已安装 {extensions.length} 个 · 已启用 {enabled} 个</span>
        <Button size="xs" variant="ghost" disabled={!gameRoot}
          onClick={() => ctx.backend.api.openFolder(gameRoot + "/extensions").catch(report)}>
          <FolderOpen />扩展目录
        </Button>
        <Button size="xs" variant="ghost" aria-pressed={showConsole}
          onClick={() => setShowConsole(!showConsole)}>
          <Terminal />{showConsole ? "收起日志" : "运行日志"}
        </Button>
        <Button size="xs" variant="ghost" disabled={loading} onClick={() => manager.refresh()}>
          <RefreshCw className={cn(loading && "animate-spin")} />刷新
        </Button>
      </div>
      {error && <div role="alert" className="flex items-center gap-3 rounded-xl bg-destructive/10 p-3 text-xs text-destructive">
        <span className="flex-1 break-all">{error}</span>
        <Button size="xs" variant="outline" onClick={() => manager.refresh()}>重新读取</Button>
      </div>}
      {/* Developer Console */}
      {showConsole ? (
        <Card className="gap-0 overflow-hidden border-border/70 bg-card/60 p-0">
          <div className="flex items-center justify-between border-b border-border/60 px-4 py-2.5">
            <div className="flex items-center gap-2 text-[12px] font-medium text-foreground">
              <Terminal className="size-3.5 text-primary" />
              扩展运行控制台
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="xs"
                className="text-[10.5px] text-muted-foreground"
                onClick={() => extensionRuntime.clearLogs()}
              >
                清空日志
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                className="text-muted-foreground"
                onClick={() => setShowConsole(false)}
                title="关闭控制台"
              >
                <X />
              </Button>
            </div>
          </div>
          <div className="max-h-64 overflow-y-auto px-4 py-3 font-mono text-[11px]">
            {logs.length === 0 ? (
              <div className="py-3 text-center text-muted-foreground">暂无扩展输出日志</div>
            ) : (
              <div className="space-y-1">
                {logs.map((log) => (
                  <div key={log.id} className="flex items-start gap-2">
                    <span className="shrink-0 text-muted-foreground/70">[{log.time}]</span>
                    <span className="shrink-0 rounded bg-secondary/60 px-1.5 py-0.5 text-[9.5px] text-muted-foreground">
                      {log.extensionId}
                    </span>
                    <span
                      className={cn(
                        log.level === "error"
                          ? "text-destructive"
                          : log.level === "warn"
                            ? "text-gold"
                            : "text-foreground/80",
                      )}
                    >
                      {log.message}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      ) : null}

      <Card className="gap-0 overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 p-3">
          <div className="flex flex-wrap items-center gap-1">
            {FILTERS.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={filter === id}
                className={cn("rounded-lg px-3 py-1.5 text-xs transition-colors",
                  filter === id ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted")}
                onClick={() => setFilter(id)}>{label}</button>
            ))}
          </div>
          <label className="relative min-w-0 grow sm:max-w-64">
            <Search className="absolute left-3 top-2 size-4 text-muted-foreground" />
            <Input className="h-8 pl-9 text-xs" placeholder="搜索名称、作者或 ID" aria-label="搜索扩展"
              value={search} onChange={e => setSearch(e.target.value)} />
          </label>
        </div>
        {!filteredExtensions.length && !error && (
          <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
            <Puzzle className="size-10 text-primary/70" />
            <h3 className="text-sm font-semibold">{loading ? "正在读取扩展…" : extensions.length ? "没有匹配的扩展" : "安装你的第一个扩展"}</h3>
            {!loading && (extensions.length ?
              <Button size="sm" variant="outline" onClick={resetSearch}>清除筛选</Button> :
              <p className="text-xs text-muted-foreground">选择 ZIP、CRX 文件或已解压的目录。请只安装来源可信的扩展。</p>)}
          </div>
        )}
        <div className="divide-y divide-border/60">
          {filteredExtensions.map(ext => {
            const open = expanded === ext.id;
            const { name, version, author, description, permissions } = ext.manifest;
            const grants = [...new Set([...(permissions || []), ...(ext.hostPermissions || [])])];
            return <section key={ext.id}>
              <div className="flex items-center gap-3 p-4 hover:bg-muted/30">
                <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  aria-expanded={open} onClick={() => setExpanded(open ? null : ext.id)}>
                  <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-primary/10 text-primary">
                    {ext.iconDataUrl ? <img src={ext.iconDataUrl} alt="" className="size-full object-contain" /> : <Puzzle className="size-5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <strong className="truncate text-sm">{name}</strong>
                      <span className="text-xs text-muted-foreground">v{version}</span>
                      <span className="rounded bg-muted px-1.5 text-[10px] text-muted-foreground">
                        {ext.format === "chrome" ? "Chrome" + (ext.manifestVersion ? " MV" + ext.manifestVersion : "") : "原生"}
                      </span>
                    </span>
                    <span className="mt-1 block truncate text-xs text-muted-foreground">{description || author || ext.id}</span>
                  </span>
                  <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
                </button>
                {ext.hasUi && ext.enabled && <Button size="xs" variant="outline" onClick={() => setActivePopupExt(ext)}>
                  <ExternalLink />打开
                </Button>}
                <Switch checked={ext.enabled} disabled={loading} aria-label={(ext.enabled ? "停用 " : "启用 ") + name}
                  onCheckedChange={() => manager.toggle(ext)} />
              </div>
              {open && <div className="space-y-3 border-t border-border/50 bg-muted/20 p-4 text-xs">
                <p className="break-words leading-5">{description || "暂无说明"}</p>
                <p className="break-all text-muted-foreground">{author && author + " · "}{ext.id}
                  {ext.hasJavascript && " · JavaScript"}{ext.hasRust && " · Rust / WASM"}{ext.hasUi && " · 弹出界面"}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldCheck className="size-4 text-muted-foreground" />声明权限
                  {!grants.length && <span className="text-muted-foreground">无</span>}
                  {grants.map(key => <span key={key} className="break-all rounded-md border bg-card px-2 py-1" title={key}>
                    {PERMISSION_DESCRIPTIONS[key] || key}
                  </span>)}
                </div>
                <div className="flex flex-wrap gap-2">
                  {ext.enabled && <Button size="xs" variant="outline" disabled={loading} onClick={() => manager.refresh(ext.id)}>
                    <RefreshCw />重载
                  </Button>}
                  {ext.enabled && ext.hasRust && <Button variant="outline" size="xs" onClick={() => { setRustTestResult(null); setRustTestExt(ext); }}>
                    <Cpu />测试 Rust
                  </Button>}
                  <Button size="xs" variant="outline" onClick={() => ctx.backend.api.openFolder(ext.folderPath).catch(report)}>
                    <FolderOpen />打开目录
                  </Button>
                  <Button size="xs" variant="outline" disabled={loading} onClick={() => manager.exportZip(ext).catch(report)}>
                    <Share2 />导出 ZIP
                  </Button>
                  <Button size="xs" variant="ghost" disabled={loading} className="ml-auto text-destructive"
                    onClick={() => { if (confirm("确定要卸载「" + name + "」并删除扩展文件吗？")) void manager.uninstall(ext); }}>
                    <Trash2 />卸载
                  </Button>
                </div>
              </div>}
            </section>;
          })}
        </div>
      </Card>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Code2 className="size-4" />开发工具
        <Button size="xs" variant="ghost" onClick={() => ctx.backend.api.openExternalUrl(
          "https://github.com/Cerlesse-studio/Open-source-Minecraft-launcher/blob/main/docs/extensions.md").catch(report)}>
          <BookOpen />开发文档
        </Button>
        <Button size="xs" variant="ghost" disabled={loading} onClick={() => manager.sample()}>
          <Sparkles />安装示例
        </Button>
      </div>

      {/* Extension Popup Modal */}
      {activePopupExt ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-md gap-0 overflow-hidden border-border/70 bg-popover p-0 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border/60 bg-card/40 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                {activePopupExt.iconDataUrl ? (
                  <img
                    src={activePopupExt.iconDataUrl}
                    alt=""
                    className="size-5 shrink-0 rounded object-contain"
                  />
                ) : (
                  <Puzzle className="size-4 shrink-0 text-primary" />
                )}
                <span className="truncate text-[12.5px] font-medium text-foreground">
                  {activePopupExt.manifest.name}
                </span>
                <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                  v{activePopupExt.manifest.version}
                </span>
              </div>
              <Button
                variant="ghost"
                size="icon-xs"
                className="text-muted-foreground"
                onClick={() => setActivePopupExt(null)}
                title="关闭"
              >
                <X />
              </Button>
            </div>
            <div className="bg-background p-2">
              <iframe
                ref={iframeRef}
                title="Extension UI"
                srcDoc={extensionRuntime.preparePopupHtml(activePopupExt)}
                sandbox="allow-scripts allow-forms allow-same-origin"
                className="h-[380px] w-full rounded-lg border border-border/60 bg-background"
              />
            </div>
          </Card>
        </div>
      ) : null}

      {/* Rust Module Interactive Test Modal */}
      {rustTestExt ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-md gap-0 border-gold/30 bg-popover p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-border/60 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg border border-gold/30 bg-gold/10 p-2 text-gold">
                  <Cpu className="size-5" />
                </div>
                <div>
                  <h3 className="text-[13px] font-semibold text-foreground">Rust 模块交互测试</h3>
                  <div className="text-[11px] text-muted-foreground">{rustTestExt.manifest.name}</div>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon-xs"
                className="text-muted-foreground"
                onClick={() => setRustTestExt(null)}
                title="关闭"
              >
                <X />
              </Button>
            </div>

            <p className="mb-4 text-[11.5px] leading-5 text-muted-foreground">
              直接调用该扩展内置的 Rust (WebAssembly) 导出函数，验证高性能协同运算。
            </p>

            <div className="mb-4 grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] text-muted-foreground">入参 A (i32)</label>
                <Input
                  type="number"
                  value={rustTestArgA}
                  onChange={(e) => setRustTestArgA(e.target.value)}
                  className="h-8 font-mono text-[12px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-muted-foreground">入参 B (i32)</label>
                <Input
                  type="number"
                  value={rustTestArgB}
                  onChange={(e) => setRustTestArgB(e.target.value)}
                  className="h-8 font-mono text-[12px]"
                />
              </div>
            </div>

            <Button
              size="sm"
              className="mb-4 h-8 w-full gap-1.5 border-gold/30 bg-gold/15 text-[11.5px] text-gold hover:bg-gold/20"
              onClick={() => runRustComputation(rustTestExt)}
              disabled={rustTesting}
            >
              <Cpu className="size-3.5" />
              {rustTesting ? "正在执行 Rust 代码…" : "触发 Rust WASM 计算 (compute)"}
            </Button>

            {rustTestResult ? (
              <div className="rounded-lg border border-gold/30 bg-gold/5 p-3 font-mono text-[11px] text-gold">
                {rustTestResult}
              </div>
            ) : null}
          </Card>
        </div>
      ) : null}
      </>}
    </div>
  );
}

const statuses = {
  pending: "等待依赖",
  loading: "加载中",
  active: "运行中",
  failed: "加载失败",
  disposed: "已卸载",
};

function BuiltinPlugins({ plugins }: { plugins: ReturnType<typeof listBuiltinPlugins> }) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const names = new Map<string, string>(plugins.map(p => [p.id, p.name]));
  const visible = plugins.filter(p => [p.name, p.id, p.description].some(text => text.toLowerCase().includes(term)));
  const active = plugins.filter(p => p.status === "active").length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-sm font-medium">启动器内置插件 · {active} / {plugins.length} 运行中</h2>
          <p className="text-xs text-muted-foreground">由 Cordis 自动管理。展开可查看依赖关系，内置插件仅供查看。</p>
        </div>
        <label className="relative w-full sm:max-w-64">
          <Search className="absolute left-3 top-2 size-4 text-muted-foreground" />
          <Input className="h-8 pl-9 text-xs" aria-label="搜索内置插件" placeholder="搜索名称、功能或 ID"
            value={query} onChange={e => setQuery(e.target.value)} />
        </label>
      </div>
      <Card className="gap-0 divide-y divide-border/60 overflow-hidden p-0">
        {visible.map(p => {
          const users = plugins.filter(other => other.dependencies.includes(p.id));
          return (
            <details key={p.id} className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 p-4 hover:bg-muted/30 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <strong className="text-sm">{p.name}</strong>
                    <code className="text-[11px] text-muted-foreground">{p.id}</code>
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-muted-foreground">{p.description}</span>
                </span>
                <span className={cn("flex shrink-0 items-center gap-1.5 text-xs",
                  p.status === "active" ? "text-emerald-600 dark:text-emerald-400"
                    : p.status === "failed" ? "text-destructive" : "text-muted-foreground")}>
                  <span className="size-1.5 rounded-full bg-current" />{statuses[p.status]}
                </span>
                <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 bg-muted/30 px-4 py-3 text-xs leading-5">
                <dt className="text-muted-foreground">依赖插件</dt>
                <dd>{p.dependencies.map(id => names.get(id) ?? id).join("、") || "无"}</dd>
                <dt className="text-muted-foreground">被以下插件使用</dt>
                <dd>{users.map(other => other.name).join("、") || "无"}</dd>
              </dl>
            </details>
          );
        })}
        {!visible.length && <div className="p-8 text-center text-sm text-muted-foreground">
          没有匹配的内置插件
          <Button size="xs" variant="ghost" onClick={() => setQuery("")}>清除搜索</Button>
        </div>}
      </Card>
    </div>
  );
}
