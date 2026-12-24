declare module "cerlui-kit2/theme" {
  type Mode = "dark" | "light";
  type Palette = Record<string, string>;
  export const M3_SCHEMES: Record<"baseline" | "blue" | "sage" | "teal" | "amber" | "mono",
    { name: string; pattern: string; light: Palette; dark: Palette }>;
  export function applyPattern(key: string, target: HTMLElement): string;
  export function applyTheme(key: keyof typeof M3_SCHEMES, mode: Mode, target: HTMLElement): Palette;
}
declare module "cerlui-kit2/components/*";
