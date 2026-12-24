import { applyPattern, applyTheme, M3_SCHEMES } from "cerlui-kit2/theme";
import type { LauncherSettings } from "./types.ts";

export const DEFAULT_ACCENT = M3_SCHEMES.baseline.dark.primary;

export function schemeKey(key: LauncherSettings["colorScheme"]) {
  return key && Object.prototype.hasOwnProperty.call(M3_SCHEMES, key) ? key : "baseline";
}

const HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;

/** Hue used when the accent carries none (pure grey). */
const NEUTRAL_HUE = 210;

function accentHex(value?: string): string {
  const clean = (value ?? "").trim();
  return HEX_PATTERN.test(clean) ? clean : DEFAULT_ACCENT;
}

export function hexToRgb(hex: string): string {
  const clean = hex.replace(/^#/, "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

export function hslToRgb(h: number, s: number, l: number): string {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) =>
    l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return `${Math.round(255 * f(0))}, ${Math.round(255 * f(8))}, ${Math.round(255 * f(4))}`;
}

/** Pick the foreground with the higher WCAG contrast ratio, not a fixed
 *  perceived-brightness threshold (which misjudges saturated yellows/greens). */
function readableForeground(hex: string): string {
  const linear = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  const onDark = (luminance + 0.05) / (0.006 + 0.05);
  const onWhite = 1.05 / (luminance + 0.05);
  return onDark >= onWhite ? "#0b1408" : "#ffffff";
}

/** Position of the accent on the color wheel, in degrees. */
export function accentHue(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta < 0.0001) return NEUTRAL_HUE;
  const raw =
    max === r
      ? ((g - b) / delta + 6) % 6
      : max === g
        ? (b - r) / delta + 2
        : (r - g) / delta + 4;
  return Math.round((raw * 60) % 360);
}

export function getEffectivePrimaryColor(
  settings: Pick<LauncherSettings, "customThemeColor">,
): { color: string; fg: string } {
  const color = accentHex(settings.customThemeColor);
  return { color, fg: readableForeground(color) };
}

export function getLightModePrimary(hex: string): string {
  const h = accentHue(hex);
  // Yellow/green accents are perceptually bright. 22%/28% keeps `text-primary`
  // >= 4.5:1 even on the tinted `bg-primary/10` selected state, not just on
  // a pure white surface.
  const isYellowOrGreen = h >= 50 && h <= 150;
  const targetLightness = isYellowOrGreen ? 22 : 28;
  const rgbParts = hslToRgb(h, 85, targetLightness).split(", ").map(Number);
  return "#" + rgbParts.map((x) => x.toString(16).padStart(2, "0")).join("");
}

// Chromium 108 needs numeric RGB channels for opacity utilities.
const channels: Record<string, string> = {
  background: "surface", foreground: "onSurface", card: "surfaceContainerLow",
  popover: "surfaceContainerHigh", secondary: "surfaceContainerHigh",
  "secondary-fg": "onSurface", muted: "surfaceContainer", "muted-fg": "onSurfaceVariant",
  accent: "primaryContainer", "accent-fg": "onPrimaryContainer", border: "outlineVariant",
  input: "outline", sidebar: "surfaceContainerLow", "sidebar-accent": "primaryContainer",
  diamond: "tertiary", "grass-bright": "primary",
};

export function applyThemeToDom(settings: LauncherSettings): void {
  if (typeof document === "undefined") return;

  const root = document.documentElement;
  const rawCustom = (settings.customThemeColor ?? "").trim();
  const hasCustomAccent = HEX_PATTERN.test(rawCustom);

  const mode = settings.themeMode ?? "dark";
  const isDark =
    mode === "dark" ||
    (mode === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);

  const key = schemeKey(settings.colorScheme);
  const resolved = isDark ? "dark" : "light";
  applyPattern(M3_SCHEMES[key].pattern, root);
  const palette = applyTheme(key, resolved, root);
  const primary = hasCustomAccent ? (isDark ? rawCustom : getLightModePrimary(rawCustom)) : palette.primary;
  const foreground = hasCustomAccent ? readableForeground(primary) : palette.onPrimary;
  root.style.setProperty("--md-sys-color-primary", primary);
  root.style.setProperty("--md-sys-color-on-primary", foreground);
  if (hasCustomAccent) {
    const rgb = hexToRgb(primary).split(", ").map(Number);
    const base = hexToRgb(palette.surface).split(", ").map(Number);
    const tint = isDark ? 0.32 : 0.15;
    const container = rgb.map((channel, i) => Math.round(channel * tint + base[i] * (1 - tint))).join(", ");
    root.style.setProperty("--md-sys-color-primary-container", "rgb(" + container + ")");
    root.style.setProperty("--md-sys-color-on-primary-container", palette.onSurface);
  }
  for (const [token, role] of Object.entries(channels)) {
    root.style.setProperty("--" + token + "-rgb", hexToRgb(palette[role]));
  }
  for (const token of ["primary", "color-primary", "ring", "grass-bright"]) {
    root.style.setProperty("--" + token + "-rgb", hexToRgb(primary));
  }
  root.style.setProperty("--primary-fg-rgb", hexToRgb(foreground));
  root.style.setProperty("--color-primary-content-rgb", hexToRgb(foreground));
  if (isDark) {
    root.classList.add("dark");
    root.classList.remove("light");
    root.style.setProperty("color-scheme", "dark");
  } else {
    root.classList.add("light");
    root.classList.remove("dark");
    root.style.setProperty("color-scheme", "light");
  }

  // 4. Font Family
  if (settings.fontFamily === "pixel") {
    document.body.style.fontFamily = "var(--font-pixel)";
  } else if (settings.fontFamily === "system") {
    document.body.style.fontFamily =
      'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif';
  } else if (settings.fontFamily === "serif") {
    document.body.style.fontFamily =
      'Georgia, "Times New Roman", "Songti SC", "Noto Serif CJK SC", "SimSun", serif';
  } else {
    document.body.style.fontFamily = "";
  }

  // 5. Text weight & letter spacing
  document.body.style.fontWeight = settings.fontWeight === "medium" ? "500" : "400";
  document.body.style.letterSpacing =
    settings.letterSpacing === "tight"
      ? "-0.012em"
      : settings.letterSpacing === "wide"
        ? "0.028em"
        : "";

  // 6. Animation toggle
  if (settings.enableAnimation === false) {
    root.classList.add("reduce-motion");
  } else {
    root.classList.remove("reduce-motion");
  }

  // 7. Mica Glassmorphism
  if (settings.enableMica !== false) {
    root.classList.add("mica-enabled");
  } else {
    root.classList.remove("mica-enabled");
  }

  // 8. Surface opacity
  const surfaceAlpha = Math.min(1, Math.max(0.3, (settings.uiOpacity ?? 100) / 100));
  root.style.setProperty("--surface-alpha", String(surfaceAlpha));
}
