import { useEffect, useState } from "react";
import { isDesktop, resolveGameDir } from "../lib/backend";
import { resolveJavaGameDir } from "../lib/format";

export function useGameDir(root: string, id: string, isolation?: string, modded = false) {
  const [result, setResult] = useState<{ key: string; path: string }>();
  const key = JSON.stringify([root, id, isolation]);
  useEffect(() => {
    if (!isDesktop || !id || !root) return;
    let cancelled = false;
    void resolveGameDir(root, id, isolation).then(path => {
      if (!cancelled) setResult({ key, path });
    }).catch(err => console.warn("无法解析游戏目录", err));
    return () => { cancelled = true; };
  }, [root, id, isolation, key]);
  if (!isDesktop || !id) return resolveJavaGameDir(root, id, isolation, modded);
  return result?.key === key ? result.path : "";
}
