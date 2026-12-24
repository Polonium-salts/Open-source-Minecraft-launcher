import { useEffect, useState } from "react";
import { isDesktop } from "../lib/backend";
import type { ContentHit, ContentVersionItem } from "../lib/types";

type Project = {
  id: string;
  slug: string;
  title: string;
  description: string;
  categories: string[];
  game_versions: string[];
  downloads: number;
  followers: number;
  icon_url: string | null;
};

async function batch<T>(path: string, ids: Set<string>, signal: AbortSignal) {
  const list = [...ids];
  const result: T[] = [];
  for (let i = 0; i < list.length; i += 60) {
    const query = new URLSearchParams({ ids: JSON.stringify(list.slice(i, i + 60)) });
    const response = await fetch("https://api.modrinth.com/v2/" + path + "?" + query, { signal });
    if (!response.ok) throw new Error(String(response.status));
    result.push(...await response.json() as T[]);
  }
  return result;
}

export function useModDependencies(versions: ContentVersionItem[], enabled: boolean) {
  const [projects, setProjects] = useState(new Map<string, ContentHit>());
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      const ids = new Set<string>();
      const missing = new Set<string>();
      for (const version of versions) {
        for (const dep of version.dependencies ?? []) {
          if (dep.project_id) ids.add(dep.project_id);
          else if (dep.version_id) missing.add(dep.version_id);
        }
      }
      if (!ids.size && !missing.size) return;
      if (!isDesktop) {
        const { DEMO_MODS } = await import("../lib/demo");
        if (!signal.aborted) setProjects(new Map(DEMO_MODS.map(p => [p.projectId, p])));
        return;
      }
      const aliases = await batch<{ id: string; project_id: string }>("versions", missing, signal);
      for (const v of aliases) ids.add(v.project_id);
      const hits = new Map<string, ContentHit>();
      for (const p of await batch<Project>("projects", ids, signal)) {
        hits.set(p.id, {
          projectId: p.id, title: p.title, slug: p.slug, author: "",
          description: p.description, categories: p.categories ?? [],
          versions: p.game_versions ?? [], downloads: p.downloads,
          follows: p.followers, iconUrl: p.icon_url, projectType: "mod",
        });
      }
      for (const v of aliases) {
        const hit = hits.get(v.project_id);
        if (hit) hits.set(v.id, hit);
      }
      if (!signal.aborted) setProjects(hits);
    }
    // Keep the project/version links usable if metadata lookup fails.
    void load().catch(() => {});
    return () => controller.abort();
  }, [versions, enabled]);
  return projects;
}
