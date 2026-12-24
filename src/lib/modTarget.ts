import type { InstalledVersion } from "./types.ts";

export function normalizeMcVersion(value: string): string {
  return value.trim().replace(/^v/i, "").toLowerCase();
}

// Only compatible instances participate in selection. Prefer the active instance.
export function findMatchingInstance(
  installed: InstalledVersion[],
  gameVersions: string[],
  loaders: string[],
  preferred?: string,
): InstalledVersion | undefined {
  const wanted = new Set(gameVersions.map(normalizeMcVersion).filter(Boolean));
  if (wanted.size === 0) return undefined;

  const sameGame = installed.filter(
    (iv) => iv.mcVersion && wanted.has(normalizeMcVersion(iv.mcVersion)),
  );
  if (sameGame.length === 0) return undefined;

  const wantedLoaders = loaders
    .map((l) => l.trim().toLowerCase())
    .filter((l) => l && l !== "all");
  const sameLoader = sameGame.filter(
    (iv) => iv.loader && wantedLoaders.includes(iv.loader.toLowerCase()),
  );
  const pool = wantedLoaders.length ? sameLoader : sameGame;
  const current = pool.find(iv => iv.id === preferred);
  if (current) return current;

  return pool.reduce<InstalledVersion | undefined>(
    (best, iv) => (!best || iv.installedAt > best.installedAt ? iv : best),
    undefined,
  );
}
