import type { Plugin } from "vite";

const COLOR_RGB_MAP: Record<string, string> = {
  "--primary": "var(--primary-rgb, 96, 93, 255)",
  "--primary-foreground": "var(--primary-fg-rgb, 237, 241, 254)",
  "--foreground": "var(--foreground-rgb, 236, 249, 255)",
  "--background": "var(--background-rgb, 29, 35, 42)",
  "--card": "var(--card-rgb, 25, 30, 36)",
  "--card-foreground": "var(--foreground-rgb, 236, 249, 255)",
  "--popover": "var(--popover-rgb, 25, 30, 36)",
  "--popover-foreground": "var(--foreground-rgb, 236, 249, 255)",
  "--border-color": "var(--border-rgb, 47, 56, 68)",
  "--input": "var(--input-rgb, 52, 62, 75)",
  "--ring": "var(--ring-rgb, 96, 93, 255)",
  "--muted": "var(--muted-rgb, 21, 25, 30)",
  "--muted-foreground": "var(--muted-fg-rgb, 166, 173, 187)",
  "--accent": "var(--accent-rgb, 40, 48, 59)",
  "--accent-foreground": "var(--accent-fg-rgb, 236, 249, 255)",
  "--secondary": "var(--secondary-rgb, 21, 25, 30)",
  "--secondary-foreground": "var(--secondary-fg-rgb, 224, 236, 246)",
  "--sidebar": "var(--sidebar-rgb, 25, 30, 36)",
  "--sidebar-foreground": "var(--foreground-rgb, 236, 249, 255)",
  "--sidebar-accent": "var(--sidebar-accent-rgb, 21, 25, 30)",
  "--sidebar-accent-foreground": "var(--accent-fg-rgb, 236, 249, 255)",
  "--sidebar-border": "var(--border-rgb, 47, 56, 68)",
  "--destructive": "var(--destructive-rgb, 255, 99, 125)",
  "--destructive-foreground": "var(--destructive-fg-rgb, 77, 2, 24)",
  "--success": "var(--success-rgb, 0, 211, 144)",
  "--color-grass": "var(--primary-rgb, 96, 93, 255)",
  "--gold": "var(--gold-rgb, 252, 183, 0)",
  "--color-gold": "var(--gold-rgb, 252, 183, 0)",
  "--diamond": "var(--diamond-rgb, 0, 186, 254)",
  "--color-diamond": "var(--diamond-rgb, 0, 186, 254)",
  "--ember": "var(--ember-rgb, 251, 146, 60)",
  "--color-ember": "var(--ember-rgb, 251, 146, 60)",
  "--grass-bright": "var(--grass-bright-rgb, 129, 140, 248)",
  "--color-grass-bright": "var(--grass-bright-rgb, 129, 140, 248)",
  "--card-solid": "var(--card-rgb, 29, 27, 32)",
  "--background-solid": "var(--background-rgb, 20, 18, 24)",
  "--md-sys-color-outline-variant": "var(--border-rgb, 73, 69, 79)",
  "--md-sys-color-outline": "var(--input-rgb, 147, 143, 153)",
  "--md-sys-color-primary": "var(--primary-rgb, 208, 188, 255)",
  /* Legacy semantic aliases used by the desktop shell. */
  "--color-base-100": "var(--background-rgb, 29, 35, 42)",
  "--color-base-200": "var(--card-rgb, 25, 30, 36)",
  "--color-base-300": "var(--muted-rgb, 21, 25, 30)",
  "--color-base-content": "var(--foreground-rgb, 236, 249, 255)",
  "--color-primary": "var(--primary-rgb, 96, 93, 255)",
  "--color-primary-content": "var(--primary-fg-rgb, 237, 241, 254)",
  "--color-secondary": "var(--secondary-rgb, 244, 48, 152)",
  "--color-secondary-content": "var(--secondary-fg-rgb, 249, 235, 245)",
  "--color-accent": "var(--accent-rgb, 0, 211, 187)",
  "--color-accent-content": "var(--accent-fg-rgb, 8, 77, 73)",
  "--color-neutral": "var(--popover-rgb, 9, 9, 11)",
  "--color-neutral-content": "var(--foreground-rgb, 228, 228, 231)",
  "--color-info": "var(--diamond-rgb, 0, 186, 254)",
  "--color-info-content": "4, 47, 73",
  "--color-success": "var(--success-rgb, 0, 211, 144)",
  "--color-success-content": "0, 76, 57",
  "--color-warning": "var(--gold-rgb, 252, 183, 0)",
  "--color-warning-content": "121, 50, 5",
  "--color-error": "var(--destructive-rgb, 255, 99, 125)",
  "--color-error-content": "var(--destructive-fg-rgb, 77, 2, 24)",
  /* DaisyUI 组件级动态颜色变量兜底（用于 Chromium 108 阴影 color-mix 近似降级） */
  "--btn-bg": "var(--card-rgb, 25, 30, 36)",
  "--input-color": "var(--foreground-rgb, 236, 249, 255)",
  /* Tailwind built-in color palettes */
  "--color-pink-500": "246, 51, 154",
  "--color-amber-100": "254, 243, 198",
  "--color-amber-200": "254, 230, 133",
  "--color-amber-300": "255, 210, 54",
  "--color-amber-400": "252, 187, 0",
  "--color-amber-500": "249, 156, 0",
  "--color-amber-600": "221, 116, 0",
  "--color-emerald-400": "0, 210, 148",
  "--color-emerald-500": "0, 187, 127",
  "--color-cyan-400": "0, 210, 239",
  "--color-cyan-500": "0, 183, 215",
  "--color-sky-300": "119, 212, 255",
  "--color-sky-400": "0, 188, 254",
  "--color-sky-500": "0, 166, 244",
  "--color-orange-300": "255, 185, 109",
  "--color-orange-500": "254, 110, 0",
  "--color-rose-400": "255, 100, 130",
  "--color-rose-500": "244, 63, 94",
  "--color-purple-300": "216, 180, 254",
  "--color-purple-500": "168, 85, 247",
  "--color-violet-400": "167, 139, 250",
  "--color-violet-500": "139, 92, 246",
  "--color-slate-400": "148, 163, 184",
  "--color-white": "255, 255, 255",
  "--color-black": "0, 0, 0",
};

const VAR_EXPR = /^var\(\s*(--[\w-]+)\s*(?:,([\s\S]*))?\)$/;

function lookupRgb(token: string): string | undefined {
  const direct = COLOR_RGB_MAP[token];
  if (direct) return direct;

  if (token === "--color-border") {
    return COLOR_RGB_MAP["--border-color"];
  }

  if (token.startsWith("--color-")) {
    return COLOR_RGB_MAP[`--${token.slice("--color-".length)}`];
  }

  return undefined;
}

function formatAlpha(alpha: number): string {
  const clamped = Math.max(0, Math.min(1, alpha));
  return clamped.toFixed(4).replace(/\.?0+$/, "");
}

function formatRgbCss(r: number, g: number, b: number, alpha = 1): string {
  const rc = Math.max(0, Math.min(255, Math.round(r)));
  const gc = Math.max(0, Math.min(255, Math.round(g)));
  const bc = Math.max(0, Math.min(255, Math.round(b)));
  if (alpha < 0.9999) {
    return `rgba(${rc}, ${gc}, ${bc}, ${formatAlpha(alpha)})`;
  }
  return `rgb(${rc}, ${gc}, ${bc})`;
}

function linearToSrgbChannel(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * clamped ** (1 / 2.4) - 0.055;
}

function oklabToSrgb(
  l: number,
  a: number,
  b: number,
): [number, number, number] {
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  const rLin = +4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  const gLin = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  const bLin = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;

  return [
    Math.round(linearToSrgbChannel(rLin) * 255),
    Math.round(linearToSrgbChannel(gLin) * 255),
    Math.round(linearToSrgbChannel(bLin) * 255),
  ];
}

function parseUnitNumber(raw: string, percentScale = 1): number | null {
  const clean = raw.trim().toLowerCase();
  if (clean === "none") return 0;
  if (clean.endsWith("%")) {
    const num = Number.parseFloat(clean.slice(0, -1));
    return Number.isFinite(num) ? (num / 100) * percentScale : null;
  }
  const num = Number.parseFloat(clean);
  return Number.isFinite(num) ? num : null;
}

function parseAngleRad(raw: string): number | null {
  const clean = raw.trim().toLowerCase();
  if (clean === "none") return 0;
  if (clean.endsWith("deg")) {
    const n = Number.parseFloat(clean.slice(0, -3));
    return Number.isFinite(n) ? (n * Math.PI) / 180 : null;
  }
  if (clean.endsWith("rad")) {
    const n = Number.parseFloat(clean.slice(0, -3));
    return Number.isFinite(n) ? n : null;
  }
  if (clean.endsWith("turn")) {
    const n = Number.parseFloat(clean.slice(0, -4));
    return Number.isFinite(n) ? n * Math.PI * 2 : null;
  }
  if (clean.endsWith("grad")) {
    const n = Number.parseFloat(clean.slice(0, -4));
    return Number.isFinite(n) ? (n * Math.PI) / 200 : null;
  }
  const n = Number.parseFloat(clean);
  return Number.isFinite(n) ? (n * Math.PI) / 180 : null;
}

function normalizeDynamicAlpha(alphaExpr: string): string {
  return alphaExpr
    .trim()
    .replace(/(\d+(?:\.\d+)?|\.\d+)%/g, (_m, numStr: string) => {
      const val = Number.parseFloat(numStr) / 100;
      return val.toFixed(6).replace(/\.?0+$/, "") || "0";
    });
}

function findMatchingParen(code: string, openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < code.length; i += 1) {
    const ch = code[i];
    if (ch === "(") depth += 1;
    else if (ch === ")") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function convertOklchOrOklabSingle(fnName: string, body: string): string | null {
  const slashIdx = body.indexOf("/");
  const coordsPart = (slashIdx === -1 ? body : body.slice(0, slashIdx)).trim();
  const alphaPart = slashIdx === -1 ? undefined : body.slice(slashIdx + 1).trim();

  if (/\bvar\(/i.test(coordsPart) || /\bfrom\b/i.test(coordsPart)) {
    return null;
  }

  const parts = coordsPart.split(/\s+/).filter(Boolean);
  if (parts.length !== 3) return null;

  let rgb: [number, number, number];
  if (fnName === "oklch") {
    const l = parseUnitNumber(parts[0], 1);
    const c = parseUnitNumber(parts[1], 0.4);
    const hRad = parseAngleRad(parts[2]);
    if (l === null || c === null || hRad === null) return null;
    rgb = oklabToSrgb(l, c * Math.cos(hRad), c * Math.sin(hRad));
  } else {
    const l = parseUnitNumber(parts[0], 1);
    const a = parseUnitNumber(parts[1], 0.4);
    const b = parseUnitNumber(parts[2], 0.4);
    if (l === null || a === null || b === null) return null;
    rgb = oklabToSrgb(l, a, b);
  }

  if (alphaPart === undefined) {
    return formatRgbCss(rgb[0], rgb[1], rgb[2], 1);
  }

  if (/\bvar\(/i.test(alphaPart) || /\bcalc\(/i.test(alphaPart)) {
    const rc = Math.max(0, Math.min(255, Math.round(rgb[0])));
    const gc = Math.max(0, Math.min(255, Math.round(rgb[1])));
    const bc = Math.max(0, Math.min(255, Math.round(rgb[2])));
    return `rgba(${rc}, ${gc}, ${bc}, ${normalizeDynamicAlpha(alphaPart)})`;
  }

  const parsedAlpha = parseUnitNumber(alphaPart, 1);
  if (parsedAlpha === null) return null;
  return formatRgbCss(rgb[0], rgb[1], rgb[2], parsedAlpha);
}

function convertOklchOrOklab(code: string): string {
  const fnRe = /(^|[^a-zA-Z0-9_-])(oklch|oklab)\(/gi;
  let out = "";
  let cursor = 0;

  while (cursor < code.length) {
    fnRe.lastIndex = cursor;
    const match = fnRe.exec(code);
    if (!match) {
      out += code.slice(cursor);
      break;
    }

    const prefix = match[1];
    const fnName = match[2].toLowerCase();
    const fnStart = match.index + prefix.length;
    const openParen = fnStart + fnName.length;
    const closeParen = findMatchingParen(code, openParen);

    if (closeParen === -1) {
      out += code.slice(cursor);
      break;
    }

    const body = code.slice(openParen + 1, closeParen);
    const converted = convertOklchOrOklabSingle(fnName, body);
    if (converted) {
      out += code.slice(cursor, fnStart) + converted;
      cursor = closeParen + 1;
    } else {
      out += code.slice(cursor, openParen + 1);
      cursor = openParen + 1;
    }
  }

  return out;
}

type ParsedColor =
  | { kind: "transparent" }
  | { kind: "static"; r: number; g: number; b: number; a: number }
  | { kind: "rgbVar"; rgbExpr: string; rawExpr: string }
  | { kind: "currentColor" }
  | { kind: "unknownVar"; rawExpr: string; fallback?: ParsedColor };

function parseStaticColor(expr: string): ParsedColor | null {
  const clean = expr.trim().toLowerCase();
  if (clean === "transparent") return { kind: "transparent" };
  if (clean === "black") return { kind: "static", r: 0, g: 0, b: 0, a: 1 };
  if (clean === "white") return { kind: "static", r: 255, g: 255, b: 255, a: 1 };

  const hex = clean.match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/);
  if (hex) {
    const h = hex[1];
    if (h.length === 3 || h.length === 4) {
      const r = parseInt(h[0] + h[0], 16);
      const g = parseInt(h[1] + h[1], 16);
      const b = parseInt(h[2] + h[2], 16);
      const a = h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1;
      return a === 0 ? { kind: "transparent" } : { kind: "static", r, g, b, a };
    }
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return a === 0 ? { kind: "transparent" } : { kind: "static", r, g, b, a };
  }

  const rgbMatch = clean.match(/^rgba?\(\s*([^()]+)\s*\)$/);
  if (rgbMatch) {
    const inner = rgbMatch[1].trim();
    let rStr: string;
    let gStr: string;
    let bStr: string;
    let aStr: string | undefined;
    if (inner.includes(",")) {
      const segs = inner.split(",").map((s) => s.trim());
      if (segs.length < 3 || segs.length > 4) return null;
      [rStr, gStr, bStr, aStr] = segs;
    } else {
      const [coords, alpha] = inner.split("/").map((s) => s.trim());
      const segs = coords.split(/\s+/).filter(Boolean);
      if (segs.length !== 3) return null;
      [rStr, gStr, bStr] = segs;
      aStr = alpha;
    }
    const r = parseUnitNumber(rStr, 255);
    const g = parseUnitNumber(gStr, 255);
    const b = parseUnitNumber(bStr, 255);
    const a = aStr !== undefined ? parseUnitNumber(aStr, 1) : 1;
    if (r === null || g === null || b === null || a === null) return null;
    if (a <= 0) return { kind: "transparent" };
    return { kind: "static", r, g, b, a };
  }

  return null;
}

function parseColorExpr(rawExpr: string): ParsedColor | null {
  const clean = rawExpr.trim();
  if (!clean) return null;
  if (clean.toLowerCase() === "currentcolor") {
    return { kind: "currentColor" };
  }
  const staticColor = parseStaticColor(clean);
  if (staticColor) return staticColor;

  const varMatch = clean.match(VAR_EXPR);
  if (varMatch) {
    const token = varMatch[1];
    const fallbackRaw = varMatch[2]?.trim();
    const mapped = lookupRgb(token);
    if (mapped) {
      return { kind: "rgbVar", rgbExpr: mapped, rawExpr: clean };
    }
    const fallback = fallbackRaw ? (parseColorExpr(fallbackRaw) ?? undefined) : undefined;
    if (fallback && fallback.kind === "rgbVar") {
      return { kind: "rgbVar", rgbExpr: fallback.rgbExpr, rawExpr: clean };
    }
    return { kind: "unknownVar", rawExpr: clean, fallback };
  }

  return null;
}

function splitTopLevelArgs(body: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (ch === "(") depth += 1;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (ch === "," && depth === 0) {
      parts.push(body.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(body.slice(start).trim());
  return parts;
}

/**
 * 权重是运行时表达式的情况：`<color> calc(var(--depth) * 10%)` / `<color> var(--w)`。
 * 这类写法在构建期算不出数值，但可以等价地表达成「该颜色以这个表达式为不透明度」，
 * 于是把表达式原样搬进 `rgba()` 的 alpha 位（`10%` 统一化成 `0.1`）。
 * 只接受「整段尾部就是一个括号完整的函数调用」，避免把 `0 1px var(--x)` 这类值误判。
 */
function parseDynamicWeight(clean: string): { expr: string; alphaExpr: string } | null {
  const match = clean.match(/^([\s\S]+?)\s+((?:calc|var|min|max|clamp)\([\s\S]*\))$/);
  if (!match) return null;
  const [, colorPart, weightPart] = match;
  const openParen = weightPart.indexOf("(");
  if (findMatchingParen(weightPart, openParen) !== weightPart.length - 1) return null;
  return { expr: colorPart.trim(), alphaExpr: normalizeDynamicAlpha(weightPart) };
}

function parseMixComponent(
  raw: string,
): { expr: string; pct: number | null; dynamicAlpha?: string } | null {
  const clean = raw.trim();
  if (!clean) return null;

  // Percentage at end: `<color> <pct>%`
  const endPct = clean.match(/^([\s\S]+?)\s+([\d.]+)%$/);
  if (endPct) {
    const pct = Number.parseFloat(endPct[2]);
    if (Number.isFinite(pct)) return { expr: endPct[1].trim(), pct };
  }
  // Percentage at start: `<pct>% <color>`
  const startPct = clean.match(/^([\d.]+)%\s+([\s\S]+)$/);
  if (startPct) {
    const pct = Number.parseFloat(startPct[1]);
    if (Number.isFinite(pct)) return { expr: startPct[2].trim(), pct };
  }
  // 运行时权重：`<color> calc(...)` / `<color> var(...)`
  const dynamicWeight = parseDynamicWeight(clean);
  if (dynamicWeight) {
    return { expr: dynamicWeight.expr, pct: null, dynamicAlpha: dynamicWeight.alphaExpr };
  }
  return { expr: clean, pct: null };
}

function resolveColorWithAlpha(
  color: ParsedColor,
  alpha: number,
  allowCurrentColorFallback: boolean,
): string | null {
  if (alpha <= 0 || color.kind === "transparent") {
    return "transparent";
  }
  if (color.kind === "static") {
    return formatRgbCss(color.r, color.g, color.b, color.a * alpha);
  }
  if (color.kind === "rgbVar") {
    return alpha >= 0.9999
      ? color.rawExpr
      : `rgba(${color.rgbExpr}, ${formatAlpha(alpha)})`;
  }
  if (color.kind === "currentColor") {
    if (!allowCurrentColorFallback) return null;
    return alpha >= 0.9999
      ? "currentColor"
      : `rgba(var(--foreground-rgb, 233, 239, 230), ${formatAlpha(alpha)})`;
  }
  if (color.fallback) {
    return resolveColorWithAlpha(color.fallback, alpha, allowCurrentColorFallback);
  }
  return alpha >= 0.9999 ? color.rawExpr : null;
}

/** 与 resolveColorWithAlpha 相同，但 alpha 是运行时表达式（calc/var），原样搬进 rgba()。 */
function resolveColorWithAlphaExpr(
  color: ParsedColor,
  alphaExpr: string,
  allowCurrentColorFallback: boolean,
): string | null {
  if (color.kind === "transparent") return "transparent";
  if (color.kind === "static") {
    if (color.a <= 0) return "transparent";
    return `rgba(${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)}, ${alphaExpr})`;
  }
  if (color.kind === "rgbVar") return `rgba(${color.rgbExpr}, ${alphaExpr})`;
  if (color.kind === "currentColor") {
    return allowCurrentColorFallback
      ? `rgba(var(--foreground-rgb, 233, 239, 230), ${alphaExpr})`
      : null;
  }
  if (color.fallback) {
    return resolveColorWithAlphaExpr(color.fallback, alphaExpr, allowCurrentColorFallback);
  }
  return null;
}

/** 透明或「未登记变量的 transparent 兜底」——混色里的另一端可以安全忽略。 */
function isTransparentLike(color: ParsedColor): boolean {
  if (color.kind === "transparent") return true;
  if (color.kind === "unknownVar" && color.fallback) return isTransparentLike(color.fallback);
  return false;
}

function evaluateColorMix(
  body: string,
  allowCurrentColorFallback: boolean,
): string | null {
  const args = splitTopLevelArgs(body);
  if (args.length !== 3) return null;

  const comp1 = parseMixComponent(args[1]);
  const comp2 = parseMixComponent(args[2]);
  if (!comp1 || !comp2) return null;

  const color1 = parseColorExpr(comp1.expr);
  const color2 = parseColorExpr(comp2.expr);
  if (!color1 || !color2) return null;

  // 运行时权重（`calc(var(--depth) * 10%)`）：混到 transparent 时等价于「该颜色以这个表达式
  // 为不透明度」，把表达式原样搬进 rgba()，Chromium 108 能正常解析（与既有 oklch 降级同一套写法）。
  const dyn1 = comp1.dynamicAlpha;
  const dyn2 = comp2.dynamicAlpha;
  if (dyn1 || dyn2) {
    if (dyn1 && isTransparentLike(color2)) {
      const expr = resolveColorWithAlphaExpr(color1, dyn1, allowCurrentColorFallback);
      if (expr) return expr;
    }
    if (dyn2 && isTransparentLike(color1)) {
      const expr = resolveColorWithAlphaExpr(color2, dyn2, allowCurrentColorFallback);
      if (expr) return expr;
    }
    // 两侧都不透明且权重是运行时表达式：构建期无法加权，继续走下面的 dominant 近似。
  }

  let p1 = comp1.pct;
  let p2 = comp2.pct;
  if (p1 === null && p2 === null) {
    p1 = 50;
    p2 = 50;
  } else if (p1 !== null && p2 === null) {
    p2 = Math.max(0, 100 - p1);
  } else if (p1 === null && p2 !== null) {
    p1 = Math.max(0, 100 - p2);
  }

  const sum = (p1 ?? 0) + (p2 ?? 0);
  if (sum <= 0) return "transparent";
  const alphaMult = sum < 100 ? sum / 100 : 1;
  const w1 = (p1 ?? 0) / sum;
  const w2 = (p2 ?? 0) / sum;

  if (color1.kind === "transparent" && color2.kind === "transparent") {
    return "transparent";
  }
  if (color2.kind === "transparent") {
    return resolveColorWithAlpha(color1, w1 * alphaMult, allowCurrentColorFallback);
  }
  if (color1.kind === "transparent") {
    return resolveColorWithAlpha(color2, w2 * alphaMult, allowCurrentColorFallback);
  }

  if (color1.kind === "static" && color2.kind === "static") {
    const aOut = (color1.a * w1 + color2.a * w2) * alphaMult;
    if (aOut <= 0) return "transparent";
    const r = (color1.r * color1.a * w1 + color2.r * color2.a * w2) / (color1.a * w1 + color2.a * w2);
    const g = (color1.g * color1.a * w1 + color2.g * color2.a * w2) / (color1.a * w1 + color2.a * w2);
    const b = (color1.b * color1.a * w1 + color2.b * color2.a * w2) / (color1.a * w1 + color2.a * w2);
    return formatRgbCss(r, g, b, aOut);
  }

  // Dynamic var() mixed with static tint/shade (e.g. DaisyUI hover darkening `color-mix(..., #000 7%)`).
  // Chromium 108 drops any declaration containing color-mix(), so keep the dominant dynamic token valid.
  const dominant = w1 >= w2 ? color1 : color2;

  // 两侧都是运行时变量时无法在构建期做通道加权（本应用 dark/light 各有一套 --*-rgb 变量，
  // 写死数值会把主题色冻结）。DaisyUI 这类写法的形状固定是「强调色 N% + base-100」的浅染色
  // （soft badge / soft alert，N 通常 8~10%）：取**权重更小**的那一侧当墨色、把它的权重当 alpha，
  // 让浏览器在运行时叠到它所在的 base-100 表面上——合成结果与 color-mix 的意图一致，
  // 且两侧颜色都保持主题自适应。反过来取大权重那侧会得到 0.92 的近实底，丢掉 soft 语义。
  const isDynamic = (color: ParsedColor): boolean =>
    color.kind === "rgbVar" || color.kind === "currentColor";
  if (isDynamic(color1) && isDynamic(color2)) {
    const tint = w1 <= w2 ? color1 : color2;
    const tintWeight = (w1 <= w2 ? w1 : w2) * alphaMult;
    return resolveColorWithAlpha(tint, tintWeight, allowCurrentColorFallback);
  }

  return resolveColorWithAlpha(dominant, alphaMult, allowCurrentColorFallback);
}

function replaceInlineColorMix(code: string): string {
  let result = code;
  const token = "color-mix(";

  for (let guard = 0; guard < 10000; guard += 1) {
    const idx = result.indexOf(token);
    if (idx === -1) break;

    // Pick an innermost `color-mix(` whose body does not contain another `color-mix(`.
    let cursor = idx;
    let foundIdx = -1;
    let foundEnd = -1;

    while (cursor !== -1) {
      let depth = 0;
      let end = -1;
      for (let i = cursor + token.length - 1; i < result.length; i += 1) {
        const ch = result[i];
        if (ch === "(") depth += 1;
        else if (ch === ")") {
          depth -= 1;
          if (depth === 0) {
            end = i;
            break;
          }
        }
      }
      if (end === -1) break;

      const body = result.slice(cursor + token.length, end);
      const innerOffset = body.indexOf(token);
      if (innerOffset === -1) {
        foundIdx = cursor;
        foundEnd = end;
        break;
      }
      cursor = cursor + token.length + innerOffset;
    }

    if (foundIdx === -1 || foundEnd === -1) break;

    const body = result.slice(foundIdx + token.length, foundEnd);
    const replacement = evaluateColorMix(body, true);
    if (!replacement) break;

    result = `${result.slice(0, foundIdx)}${replacement}${result.slice(foundEnd + 1)}`;
  }

  return result;
}

/* ------------------------------------------------------------------------- *
 * 结构扫描工具
 *
 * 这里刻意不用 `[^{}]+` 之类的正则去啃规则体：DaisyUI 的选择器里有 `:where(li:not(.menu-title,
 * .disabled)>...)`，块体内也可能有多条规则、多条声明，正则要么匹配不上（本次 bug 的直接原因），
 * 要么在 `:is(...)`/`:not(...)` 的逗号上把选择器切碎。所以统一做「字符串/注释感知的括号配对」。
 * ------------------------------------------------------------------------- */

/** 跳过字符串字面量，返回结束引号之后的下标。 */
function skipQuoted(code: string, start: number): number {
  const quote = code[start];
  let i = start + 1;
  while (i < code.length) {
    const ch = code[i];
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (ch === quote) return i + 1;
    i += 1;
  }
  return i;
}

/** 从 `{` 出发做括号配对，返回匹配 `}` 的下标；未闭合返回 -1。 */
function findMatchingBrace(code: string, openIdx: number): number {
  let depth = 0;
  let i = openIdx;
  while (i < code.length) {
    const ch = code[i];
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      i = skipQuoted(code, i);
      continue;
    }
    if (ch === "/" && code[i + 1] === "*") {
      const end = code.indexOf("*/", i + 2);
      i = end === -1 ? code.length : end + 2;
      continue;
    }
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
    i += 1;
  }
  return -1;
}

function skipParenOrComment(code: string, i: number, limit: number): number {
  const ch = code[i];
  if (ch === "\\") return Math.min(i + 2, limit);
  if (ch === '"' || ch === "'") return Math.min(skipQuoted(code, i), limit);
  if (ch === "/" && code[i + 1] === "*") {
    const end = code.indexOf("*/", i + 2);
    return end === -1 || end > limit ? limit : end + 2;
  }
  if (ch === "(") {
    const close = findMatchingParen(code, i);
    return close === -1 || close > limit ? limit : close + 1;
  }
  return i;
}

interface RuleSlice {
  selectorStart: number;
  selectorEnd: number; // 指向 `{`
  bodyStart: number; // `{` 之后
  bodyEnd: number; // 匹配的 `}` 下标
}

/**
 * 遍历 [from, to) 内的规则，回调给出选择器与规则体的位置。
 * at-rule 的块体会被递归进去（@media/@layer/@supports 里的规则同样需要处理）；
 * 普通规则的块体不再递归——构建产物里的嵌套规则已经由 Lightning CSS 拍平，
 * 真要遇到嵌套（如 node_modules 里的 daisyUI 源文件）也不会被误判成声明。
 */
function scanRuleSlices(
  code: string,
  from: number,
  to: number,
  visit: (rule: RuleSlice) => void,
): void {
  let statementStart = from;
  let i = from;
  while (i < to) {
    const ch = code[i];
    if (ch === "\\" || ch === '"' || ch === "'" || ch === "(") {
      i = Math.max(i + 1, skipParenOrComment(code, i, to));
      continue;
    }
    if (ch === "/" && code[i + 1] === "*") {
      i = Math.max(i + 1, skipParenOrComment(code, i, to));
      continue;
    }
    if (ch === "{") {
      const close = findMatchingBrace(code, i);
      if (close === -1 || close > to) {
        i += 1;
        continue;
      }
      const prelude = code.slice(statementStart, i).trim();
      if (prelude.startsWith("@")) {
        scanRuleSlices(code, i + 1, close, visit);
      } else if (prelude.length > 0) {
        visit({ selectorStart: statementStart, selectorEnd: i, bodyStart: i + 1, bodyEnd: close });
      }
      i = close + 1;
      statementStart = i;
      continue;
    }
    if (ch === "}" || ch === ";") {
      i += 1;
      statementStart = i;
      continue;
    }
    i += 1;
  }
}

interface DeclSlice {
  property: string;
  valueStart: number; // 冒号之后
  valueEnd: number;
}

/** 按顶层分号拆分规则体里的声明，返回每条的属性名与值区间。 */
function splitDeclarations(code: string, bodyStart: number, bodyEnd: number): DeclSlice[] {
  const decls: DeclSlice[] = [];

  const flush = (end: number): void => {
    const raw = code.slice(statementStart, end);
    const lead = raw.length - raw.trimStart().length;
    const start = statementStart + lead;
    const text = code.slice(start, end).trim();
    if (!text || text.startsWith("@")) return;

    // 值里可能有 `url(data:...)` 之类的冒号，所以要取「第一个括号/字符串之外的冒号」
    let colon = -1;
    let j = start;
    while (j < end) {
      const ch = code[j];
      if (ch === "\\" || ch === '"' || ch === "'" || ch === "(") {
        j = Math.max(j + 1, skipParenOrComment(code, j, end));
        continue;
      }
      if (ch === ":") {
        colon = j;
        break;
      }
      j += 1;
    }
    if (colon === -1) return;

    const property = code.slice(start, colon).trim();
    if (!property) return;
    decls.push({ property, valueStart: colon + 1, valueEnd: end });
  };

  let statementStart = bodyStart;
  let i = bodyStart;
  while (i < bodyEnd) {
    const ch = code[i];
    if (ch === "\\" || ch === '"' || ch === "'" || ch === "(") {
      i = Math.max(i + 1, skipParenOrComment(code, i, bodyEnd));
      continue;
    }
    if (ch === "/" && code[i + 1] === "*") {
      i = Math.max(i + 1, skipParenOrComment(code, i, bodyEnd));
      continue;
    }
    if (ch === "{") {
      // 嵌套规则整段跳过（含其内部声明），保持「按声明」的语义
      const close = findMatchingBrace(code, i);
      i = close === -1 || close > bodyEnd ? bodyEnd : close + 1;
      statementStart = i;
      continue;
    }
    if (ch === ";") {
      flush(i);
      i += 1;
      statementStart = i;
      continue;
    }
    i += 1;
  }
  flush(bodyEnd);
  return decls;
}

function normalizeSelector(selector: string): string {
  return selector.trim().replace(/\s+/g, " ");
}

/**
 * 按顶层逗号拆分选择器组。
 * `:is(.btn-disabled,:disabled)` / `:not(.btn-link,.btn-ghost)` / `[title="a,b"]` 里的逗号不能切，
 * 这是老实现丢掉 `.btn` 禁用态 fallback 的原因（选择器被切碎后 Map 查不到）。
 */
function splitSelectorList(code: string, start: number, end: number): string[] {
  const out: string[] = [];
  let segStart = start;
  let i = start;
  while (i < end) {
    const ch = code[i];
    if (ch === "\\" || ch === '"' || ch === "'" || ch === "(") {
      i = Math.max(i + 1, skipParenOrComment(code, i, end));
      continue;
    }
    if (ch === "/" && code[i + 1] === "*") {
      i = Math.max(i + 1, skipParenOrComment(code, i, end));
      continue;
    }
    if (ch === "[") {
      const close = code.indexOf("]", i);
      i = close === -1 || close > end ? end : close + 1;
      continue;
    }
    if (ch === ",") {
      const piece = normalizeSelector(code.slice(segStart, i));
      if (piece) out.push(piece);
      i += 1;
      segStart = i;
      continue;
    }
    i += 1;
  }
  const tail = normalizeSelector(code.slice(segStart, end));
  if (tail) out.push(tail);
  return out;
}

interface ColorMixSupportsBlock {
  start: number; // 整个 `@supports (...) {` 的起点
  bodyStart: number;
  bodyEnd: number;
  end: number; // 匹配 `}` 之后
}

const COLOR_MIX_SUPPORTS_HEAD =
  /@supports\s*\(\s*color\s*:\s*color-mix\(\s*in\s+lab\s*,\s*red\s*,\s*red\s*\)\s*\)\s*\{/gi;

function findColorMixSupportsBlocks(code: string): ColorMixSupportsBlock[] {
  const blocks: ColorMixSupportsBlock[] = [];
  const re = new RegExp(COLOR_MIX_SUPPORTS_HEAD.source, "gi");
  let match: RegExpExecArray | null;
  while ((match = re.exec(code)) !== null) {
    const openBrace = match.index + match[0].length - 1;
    const closeBrace = findMatchingBrace(code, openBrace);
    if (closeBrace === -1) break;
    blocks.push({
      start: match.index,
      bodyStart: openBrace + 1,
      bodyEnd: closeBrace,
      end: closeBrace + 1,
    });
    re.lastIndex = closeBrace + 1;
  }
  return blocks;
}

/** 把给定区间用等长空格填充，偏移保持不变，用于「跳过 @supports 块」的扫描。 */
function maskRanges(code: string, ranges: ColorMixSupportsBlock[]): string {
  if (ranges.length === 0) return code;
  let out = "";
  let cursor = 0;
  for (const range of ranges) {
    out += code.slice(cursor, range.start) + " ".repeat(range.end - range.start);
    cursor = range.end;
  }
  return out + code.slice(cursor);
}

interface Edit {
  start: number;
  end: number;
  text: string;
}

function applyEdits(code: string, edits: Edit[]): string {
  const sorted = [...edits].sort((a, b) => a.start - b.start || a.end - b.end);
  let out = "";
  let cursor = 0;
  for (const edit of sorted) {
    if (edit.start < cursor) continue; // 区间重叠：保留先出现的那条，避免破坏语法
    out += code.slice(cursor, edit.start) + edit.text;
    cursor = edit.end;
  }
  return out + code.slice(cursor);
}

interface PendingTranslation {
  selector: string;
  property: string;
  value: string;
  important: boolean;
  blockIndex: number;
  /** 是否已经落位到某条不透明 fallback 上（否则要在原 @supports 位置补一条规则） */
  usedInFallback?: boolean;
}

interface FailingBlock {
  selectors: string[];
  critical: string[];
  cosmetic: string[];
}

/**
 * 「已经带 alpha / 已经是成品颜色」的值不能被当成 fallback 覆盖。
 *
 * Tailwind 4 / lightningcss 生成的保底声明永远是**不透明**的静态值——可能是裸
 * `var(--color-base-content)`，也可能是 `currentColor #0000`、`#fff`、`var(--x) var(--y)`
 * 这类组合，所以不能只认裸 `var()`（那样会把 `scrollbar-color`、`--range-fill-x`
 * 之类的真 fallback 判掉，翻译结果只能另起一条规则，产物凭空长出几百条重复规则）。
 * 真正要排除的是「值里已经有 rgb()/rgba()/hsl()/color-mix()」的声明：那要么是已翻译过的
 * 结果，要么是用户手写的覆盖——本文件末尾给 `.btn` 禁用态补的 65% 墨色就属后者，
 * 它与 daisyUI 的禁用态规则**同选择器同属性**，只按「选择器 + 属性」定位会被误判成
 * fallback 一起改写成 20%，真机上表现为「覆盖规则静默失效，按钮文字又读不出来」。
 */
const ALREADY_COLORED_VALUE = /\b(?:rgba?|hsla?|color-mix|oklch|oklab|lab|lch)\s*\(/i;

/**
 * 是否会「影响可读性」的声明：文字色与底色类的失败才会造成白底白字/隐形；
 * box-shadow、自定义属性（`--tw-shadow-color`/`--btn-shadow`）之类的失败在 Chromium 108 下
 * 本就被忽略，只是少一层装饰。分级让告警可执行：关键失败用 warn 并保留原块（构建日志必须为 0 条），
 * 装饰类删除原块但汇总成一条 info，绝不静默。
 */
function isCriticalPaint(property: string): boolean {
  const prop = property.trim().toLowerCase();
  if (prop.startsWith("--")) return false; // 自定义属性不直接上色，由消费方决定
  if (prop === "color") return true;
  if (prop.startsWith("background")) return true;
  return prop.endsWith("-color");
}

export function transformCssForChromium108(code: string): string {
  if (!code.includes("color-mix(") && !code.includes("oklch(") && !code.includes("oklab(")) {
    return code; // 幂等快速路径：已经翻好的 CSS 直接返回，第二次调用是 no-op
  }

  /* --------------------------------------------------------------------- *
   * 1. 结构化解析 @supports (color:color-mix(in lab, red, red)) 块。
   *
   * Tailwind/DaisyUI 的产物是「不透明 fallback + @supports 覆盖」两段式：Chromium 108 认识
   * `color-mix()`，所以 @supports 里的半透明声明会被整块忽略，留下的 fallback 是
   * `background-color: var(--color-base-content)`（不透明），而文字也是 base-content，
   * 于是 hover 变成白底白字。这里把 @supports 里的 color-mix 提前在构建期算成 rgba。
   *
   * 只收含 color-mix 的声明：同一块里 `--tw-outline-style:none` / `outline-style:none`
   * 之类的声明绝不能搬出来，否则会把焦点环永久打死（见 styles.css 末尾的补充规则）。
   * --------------------------------------------------------------------- */
  const blocks = findColorMixSupportsBlocks(code);
  const pending: PendingTranslation[] = [];
  const pendingByKey = new Map<string, PendingTranslation[]>();
  // 翻译失败的块：**不能静默删掉**——静默删除正是本次「白块」能流到发布版的直接原因。
  // 失败的块原样保留（color-mix 声明在 Chromium 108 里本就会被忽略，比错误的实色安全），
  // 并在构建日志里喊出来，让下次 daisyUI 升级漏掉时能被立刻发现。
  const failingBlocks = new Map<number, FailingBlock>();

  for (let blockIndex = 0; blockIndex < blocks.length; blockIndex += 1) {
    const block = blocks[blockIndex];
    scanRuleSlices(code, block.bodyStart, block.bodyEnd, (rule) => {
      const selectors = splitSelectorList(code, rule.selectorStart, rule.selectorEnd);
      for (const decl of splitDeclarations(code, rule.bodyStart, rule.bodyEnd)) {
        const rawValue = code.slice(decl.valueStart, decl.valueEnd).trim();
        if (!rawValue.includes("color-mix(")) continue;

        const importantMatch = rawValue.match(/\s*!\s*important\s*$/i);
        const important = Boolean(importantMatch);
        const valueBody = important
          ? rawValue.slice(0, importantMatch!.index).trim()
          : rawValue;
        const translated = replaceInlineColorMix(valueBody);
        // 翻译不出来就放弃这条，并记账（绝不输出非法值）
        if (translated === valueBody || translated.includes("color-mix(")) {
          const report = failingBlocks.get(blockIndex) ?? {
            selectors: [],
            critical: [],
            cosmetic: [],
          };
          for (const selector of selectors) {
            if (!report.selectors.includes(selector)) report.selectors.push(selector);
          }
          const entry = `${decl.property}:${rawValue}`;
          if (isCriticalPaint(decl.property)) report.critical.push(entry);
          else report.cosmetic.push(entry);
          failingBlocks.set(blockIndex, report);
          continue;
        }
        for (const selector of selectors) {
          const record: PendingTranslation = {
            selector,
            property: decl.property,
            value: translated,
            important,
            blockIndex,
          };
          pending.push(record);
          const key = `${selector}|${decl.property}`;
          const list = pendingByKey.get(key);
          if (list) list.push(record);
          else pendingByKey.set(key, [record]);
        }
      }
    });
  }

  // 失败块的处置：
  //  - 关键失败（文字/底色类）：**整块保留**并 warn —— 删掉就等于静默退化成实色，正是白块的来源；
  //  - 装饰类失败（阴影/自定义属性）：删除原块但汇总成一条 info —— 保留 @supports 块不再有意义，
  //    因为 Chromium 108 本来就不会应用这几条声明，而现代引擎里 daisyUI 的等价装饰留有其它通道。
  const keptBlocks = new Set<number>();
  const cosmeticSkipped: string[] = [];
  for (const [blockIndex, report] of failingBlocks) {
    if (report.critical.length > 0) {
      keptBlocks.add(blockIndex);
      console.warn(
        `[chromium108-css-compat] 未能降级 color-mix，选择器: ${report.selectors.join(", ")}` +
          ` → ${report.critical.join(" | ")}`,
      );
    }
    if (report.cosmetic.length > 0) {
      cosmeticSkipped.push(`${report.selectors.join(", ")} → ${report.cosmetic.join(" | ")}`);
    }
    if (!keptBlocks.has(blockIndex)) continue; // 装饰类失败不影响翻译结果，照常落位
    for (let i = pending.length - 1; i >= 0; i -= 1) {
      if (pending[i].blockIndex === blockIndex) pending.splice(i, 1);
    }
    const records = [...pendingByKey.keys()];
    for (const key of records) {
      const list = pendingByKey.get(key)?.filter((record) => record.blockIndex !== blockIndex);
      if (list && list.length > 0) pendingByKey.set(key, list);
      else pendingByKey.delete(key);
    }
  }
  if (cosmeticSkipped.length > 0) {
    // 装饰类不阻断构建，但必须留痕，避免下次 daisyUI 升级悄悄丢掉效果
    console.info(
      `[chromium108-css-compat] 跳过 ${cosmeticSkipped.length} 条无法在构建期求值的 color-mix` +
        `（阴影/自定义属性类，Chromium 108 下该声明本就无效）: ${cosmeticSkipped.join(" ; ")}`,
    );
  }

  const removedBlocks = blocks.filter((_block, index) => !keptBlocks.has(index));

  const edits: Edit[] = [];

  /* --------------------------------------------------------------------- *
   * 2. 把翻译结果写回那条不透明 fallback 声明本身（按「选择器 + 属性」精确落位）。
   *
   * 不做全局字符串替换：`background-color: var(--color-base-content)` 在 DaisyUI 里还有
   * 合法的实心态（`.status`、`.rating *`、`.menu :where(li:empty)` 等），只能逐条精确注入。
   * --------------------------------------------------------------------- */
  if (pending.length > 0) {
    // 把 @supports 块挖空再扫描，避免把块里的声明误当成 fallback
    const masked = maskRanges(code, blocks);

    scanRuleSlices(masked, 0, masked.length, (rule) => {
      const selectors = splitSelectorList(masked, rule.selectorStart, rule.selectorEnd);
      const bodyEnd = rule.bodyEnd + 1; // 插到规则后面用的位置
      for (const decl of splitDeclarations(masked, rule.bodyStart, rule.bodyEnd)) {
        /* 只把「还没上色」的声明当作可供落位的不透明 fallback。
           值里已经出现成品颜色（用户覆盖规则 / 上一轮翻译结果）时一律跳过：不改写它，
           也不在它后面补规则——补在后面会让翻译值靠后者胜出，等于同样的静默失效。 */
        const currentValue = masked.slice(decl.valueStart, decl.valueEnd).trim();
        if (ALREADY_COLORED_VALUE.test(currentValue)) continue;

        const hits: { selector: string; records: PendingTranslation[] }[] = [];
        for (const selector of selectors) {
          const records = pendingByKey.get(`${selector}|${decl.property}`);
          if (!records || records.length === 0) continue;
          /* fallback 必须位于它对应的 @supports 块之前——这是两段式产物的固定形态。
             块之后的同名规则是后续覆盖，不是 fallback。 */
          const eligible = records.filter((record) => rule.selectorStart < blocks[record.blockIndex].start);
          if (eligible.length > 0) hits.push({ selector, records: eligible });
        }
        if (hits.length === 0) continue;

        // 同一属性上，同一选择器可能有多条记录（重复的 @supports 块），后出现者胜出
        const byValue = new Map<string, string[]>();
        for (const hit of hits) {
          const latest = hit.records[hit.records.length - 1];
          const formatted = latest.important ? `${latest.value} !important` : latest.value;
          const list = byValue.get(formatted);
          if (list) list.push(hit.selector);
          else byValue.set(formatted, [hit.selector]);
        }

        const allMatched = hits.length === selectors.length;
        if (allMatched && byValue.size === 1) {
          const [value] = [...byValue.keys()];
          const fallbackImportant = /!\s*important\s*$/i.test(
            masked.slice(decl.valueStart, decl.valueEnd),
          );
          const alreadyImportant = /!\s*important\s*$/i.test(value);
          edits.push({
            start: decl.valueStart,
            end: decl.valueEnd,
            text: fallbackImportant && !alreadyImportant ? `${value} !important` : value,
          });
        } else {
          // 分组里只有部分选择器有半透明版本：保留原 fallback，再补一条同特异性、
          // 同 @layer 的规则（源码位置在后，同特异性下后者胜出）。
          const suffix = [...byValue.entries()]
            .map(([value, sels]) => `${sels.join(",")}{${decl.property}:${value}}`)
            .join("");
          edits.push({ start: bodyEnd, end: bodyEnd, text: suffix });
        }

        for (const hit of hits) {
          for (const record of hit.records) record.usedInFallback = true;
        }
      }
    });
  }

  /* --------------------------------------------------------------------- *
   * 3. 移除已成功映射的 @supports 块（失败的块原样保留）；没找到 fallback 的翻译
   *    退化为「在原块位置补一条规则」。
   * --------------------------------------------------------------------- */
  for (const block of removedBlocks) {
    const blockIndex = blocks.indexOf(block);
    const orphanRules = pending
      .filter((record) => record.blockIndex === blockIndex && !record.usedInFallback)
      .map((record) => {
        const value = record.important ? `${record.value} !important` : record.value;
        return `${record.selector}{${record.property}:${value}}`;
      });
    edits.push({ start: block.start, end: block.end, text: orphanRules.join("") });
  }

  /* --------------------------------------------------------------------- *
   * 4. 其余静态 oklch()/oklab() 与规则体内的 color-mix() 继续按原逻辑降级。
   * --------------------------------------------------------------------- */
  const result = replaceInlineColorMix(convertOklchOrOklab(applyEdits(code, edits)));
  return result;
}

function transformJsonStringAssignment(code: string, prefix: string): string | null {
  const prefixIdx = code.indexOf(prefix);
  if (prefixIdx === -1) return null;
  const quoteStart = prefixIdx + prefix.length;
  if (code[quoteStart] !== '"') return null;
  const quoteEnd = skipQuoted(code, quoteStart);
  if (quoteEnd <= quoteStart + 1 || code[quoteEnd - 1] !== '"') return null;

  let css: unknown;
  try {
    css = JSON.parse(code.slice(quoteStart, quoteEnd));
  } catch {
    return null;
  }
  if (typeof css !== "string") return null;

  const transformed = transformCssForChromium108(css);
  if (transformed === css) return code;
  return `${code.slice(0, quoteStart)}${JSON.stringify(transformed)}${code.slice(quoteEnd)}`;
}

/**
 * Vite `enforce: "post"` 插件在 `vite:css-post` 之后运行：
 * - dev HMR 模块收到的是 `const __vite__css = "..."` 包装后的 JS；
 * - `?inline` 收到的是 `export default "..."` 包装后的 JS；
 * - `?direct` 或纯 CSS 产物收到的是原始 CSS。
 * 若直接把 JS 字符串当 CSS 扫，字面量 `\n` 会污染属性名与多行 `color-mix()`。
 */
export function transformViteCssModule(code: string): string {
  const hmr = transformJsonStringAssignment(code, "const __vite__css = ");
  if (hmr !== null) return hmr;

  if (code.trimStart().startsWith("export default ")) {
    const inlined = transformJsonStringAssignment(code, "export default ");
    if (inlined !== null) return inlined;
  }

  return transformCssForChromium108(code);
}

export function chromium108CssCompatPlugin(): Plugin {
  return {
    name: "vite-plugin-chromium108-css-compat",
    enforce: "post",
    transform(code, id) {
      if (id.endsWith(".css") || id.includes("tailwind") || id.includes(".css?")) {
        return {
          code: transformViteCssModule(code),
          map: null,
        };
      }
      return null;
    },
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (
          file.type === "asset" &&
          file.fileName.endsWith(".css") &&
          typeof file.source === "string"
        ) {
          file.source = transformCssForChromium108(file.source);
        }
      }
    },
  };
}
