import test from "node:test";
import assert from "node:assert/strict";
import { transformCssForChromium108, transformViteCssModule } from "./cssCompat.ts";

test("converts static oklch() and oklab() colors to rgb/rgba", () => {
  const input = ".a{color:oklch(0% 0 0 / 0.25);background:oklch(100% 0 0);border-color:oklab(0.5 0 0 / 50%);}";
  const output = transformCssForChromium108(input);
  assert.doesNotMatch(output, /oklch\(|oklab\(/);
  assert.match(output, /rgba\(0, 0, 0, 0\.25\)/);
  assert.match(output, /rgb\(255, 255, 255\)/);
  assert.match(output, /rgba\(99, 99, 99, 0\.5\)/);
});

test("downgrades DaisyUI color-mix with semantic variables and transparent", () => {
  const input = ".btn{border-color:color-mix(in oklab,var(--color-base-content) 20%,transparent);background:color-mix(in oklab,var(--color-primary) 15%,#0000);}";
  const output = transformCssForChromium108(input);
  assert.doesNotMatch(output, /color-mix\(/);
  assert.equal(
    output,
    ".btn{border-color:rgba(var(--foreground-rgb, 236, 249, 255), 0.2);background:rgba(var(--primary-rgb, 96, 93, 255), 0.15);}",
  );
});

test("downgrades nested var fallback inside color-mix (DaisyUI button hover)", () => {
  const input = ".btn:hover{background-color:color-mix(in oklab,var(--btn-color,var(--color-base-200)),#000 7%);}";
  const output = transformCssForChromium108(input);
  assert.doesNotMatch(output, /color-mix\(/);
  assert.equal(
    output,
    ".btn:hover{background-color:var(--btn-color,var(--color-base-200));}",
  );
});

test("computes static color-mix blends accurately", () => {
  const input = ".x{color:color-mix(in oklab,#ffffff 50%,#000000);}";
  const output = transformCssForChromium108(input);
  assert.equal(output, ".x{color:rgb(128, 128, 128);}");
});

test("preserves Tailwind @supports color-mix fallback replacement", () => {
  const input =
    ".bg-primary\\/10{background-color:var(--color-primary)}@supports (color:color-mix(in lab, red, red)){.bg-primary\\/10{background-color:color-mix(in oklab, var(--color-primary) 10%, transparent)}}";
  const output = transformCssForChromium108(input);
  assert.doesNotMatch(output, /@supports|color-mix\(/);
  assert.equal(
    output,
    ".bg-primary\\/10{background-color:rgba(var(--primary-rgb, 96, 93, 255), 0.1)}",
  );
});

test("converts oklch() with nested calc/var dynamic alpha for Chromium 108", () => {
  const input =
    ".btn{--btn-inset:0 .5px 0 .5px oklch(100% 0 0 / calc(var(--depth) * 6%));text-shadow:0 1px oklch(0% 0 0 / var(--glass-text-shadow-opacity,5%));}";
  const output = transformCssForChromium108(input);
  assert.doesNotMatch(output, /oklch\(/);
  assert.equal(
    output,
    ".btn{--btn-inset:0 .5px 0 .5px rgba(255, 255, 255, calc(var(--depth) * 0.06));text-shadow:0 1px rgba(0, 0, 0, var(--glass-text-shadow-opacity,0.05));}",
  );
});

/* 回归：DaisyUI `.menu` 悬停时变成不透明纯白块。
   老实现用 `^([^{}]+)\{([^:]+):color-mix\(...\)\}$` 要求「color-mix 是该规则体唯一且最后一条
   声明」，而真实产物是 `{background-color:color-mix(...);cursor:pointer;outline-style:none}`，
   于是翻译结果落不了位、@supports 块又被整块删除，只剩不透明 fallback（白底白字）。 */
test("translates color-mix inside a rule body that also carries cursor/outline declarations", () => {
  const input =
    ".menu a{background-color:var(--color-base-content);cursor:pointer}@supports (color:color-mix(in lab, red, red)){.menu a{background-color:color-mix(in oklab, var(--color-base-content) 10%, transparent);cursor:pointer;outline-style:none}}";
  const output = transformCssForChromium108(input);

  assert.doesNotMatch(output, /color-mix\(/);
  assert.doesNotMatch(output, /background-color:var\(--color-base-content\)/);
  // 焦点环依赖这条：@supports 里除 color-mix 以外的声明一律不许搬出来
  assert.doesNotMatch(output, /outline-style:none/);
  assert.match(output, /rgba\(\s*var\(--foreground-rgb[^)]*\)\s*,\s*0?\.1\)/);
  assert.match(output, /\.menu a\{background-color:rgba\(/);
});

test("translates every rule inside one @supports block", () => {
  const input =
    ".a{color:var(--color-base-content)}.b{color:var(--color-base-content)}@supports (color:color-mix(in lab, red, red)){.a{color:color-mix(in oklab, var(--color-base-content) 60%, transparent)}.b{color:color-mix(in oklab, var(--color-base-content) 40%, transparent)}}";
  const output = transformCssForChromium108(input);

  assert.doesNotMatch(output, /color-mix\(|@supports/);
  assert.match(output, /\.a\{color:rgba\(var\(--foreground-rgb[^)]*\)\s*,\s*0?\.6\)\}/);
  assert.match(output, /\.b\{color:rgba\(var\(--foreground-rgb[^)]*\)\s*,\s*0\.4\)\}/);
});

test("blends two runtime color variables into a low-alpha tint for Chromium 108", () => {
  const input =
    ".badge-soft{background-color:color-mix(in oklab, var(--color-warning) 8%, var(--color-base-100))}";
  const output = transformCssForChromium108(input);

  assert.doesNotMatch(output, /color-mix\(/);
  // 取权重更小的一侧（语义色 8%）当墨色、权重当 alpha：浏览器在运行时叠到 base-100 表面上，
  // 合成结果就是 DaisyUI 原本想要的浅染色；取大权重那侧会退成 0.92 近实底，丢掉 soft 语义。
  assert.equal(
    output,
    ".badge-soft{background-color:rgba(var(--gold-rgb, 252, 183, 0), 0.08)}",
  );
});

test("keeps an unmapped @supports block and warns instead of failing silently", () => {
  const input =
    ".x{background-color:var(--color-base-content)}@supports (color:color-mix(in lab, red, red)){.x{background-color:color-mix(in oklab, not-a-real-color 10%, transparent)}}";
  const warnings: string[] = [];
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    warnings.push(args.map(String).join(" "));
  };
  let output: string;
  try {
    output = transformCssForChromium108(input);
  } finally {
    console.warn = originalWarn;
  }

  // 静默删除正是白块流到发布版的原因：翻不出来就必须保留原块 + 构建期喊出来
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /\[chromium108-css-compat\] 未能降级 color-mix/);
  assert.match(warnings[0], /\.x/);
  assert.equal(output, input);
});

test("keeps selector groups with commas inside :is()/:not() intact", () => {
  const selector = ".btn:is(.btn-disabled,:disabled):not(.btn-link,.btn-ghost)";
  const input = `${selector}{background-color:var(--color-base-content)}@supports (color:color-mix(in lab, red, red)){${selector}{background-color:color-mix(in oklab, var(--color-base-content) 10%, transparent)}}`;
  const output = transformCssForChromium108(input);

  assert.doesNotMatch(output, /color-mix\(|@supports/);
  assert.equal(
    output,
    `${selector}{background-color:rgba(var(--foreground-rgb, 236, 249, 255), 0.1)}`,
  );
});

test("appends translated rules in place when no opaque fallback exists", () => {
  const input =
    "@supports (color:color-mix(in lab, red, red)){.orphan{background-color:color-mix(in oklab, var(--primary) 15%, transparent)}}";
  const output = transformCssForChromium108(input);

  assert.doesNotMatch(output, /color-mix\(|@supports/);
  assert.equal(
    output,
    ".orphan{background-color:rgba(var(--primary-rgb, 96, 93, 255), 0.15)}",
  );
});

test("is idempotent (transform hook + generateBundle run twice)", () => {
  const input =
    ".menu a{background-color:var(--color-base-content);cursor:pointer}.btn{color:oklch(0% 0 0 / 0.25)}@supports (color:color-mix(in lab, red, red)){.menu a{background-color:color-mix(in oklab, var(--color-base-content) 10%, transparent);cursor:pointer;outline-style:none}}";
  const once = transformCssForChromium108(input);
  const twice = transformCssForChromium108(once);

  assert.equal(twice, once);
  assert.doesNotMatch(once, /color-mix\(/);
});

test("leaves opaque base-content fallbacks without a color-mix counterpart untouched", () => {
  // `.status`、`.rating *`、`.menu :where(li:empty)` 这类实心态是 DaisyUI 有意为之，不能全局替换
  const input =
    ".status{aspect-ratio:1;background-color:var(--color-base-content);display:inline-block}";
  assert.equal(transformCssForChromium108(input), input);
});

test("never rewrites a later override that shares the fallback's selector", () => {
  // 真实回归：styles.css 末尾给 .btn 禁用态补了 65% 墨色，与 daisyUI 的禁用态规则同选择器同属性。
  // 只按「选择器 + 属性」定位 fallback 时，这条覆盖会被翻译结果（20%）顶掉，覆盖静默失效。
  const input =
    ".btn:is(.btn-disabled,:disabled,[disabled],[aria-disabled=true]){pointer-events:none;color:var(--color-base-content)}" +
    "@supports (color:color-mix(in lab, red, red)){.btn:is(.btn-disabled,:disabled,[disabled],[aria-disabled=true]){color:color-mix(in oklab, var(--color-base-content) 20%, transparent)}}" +
    ".mid{color:red}" +
    ".btn:is(.btn-disabled,:disabled,[disabled],[aria-disabled=true]){color:rgba(var(--foreground-rgb, 236, 249, 255), 0.65)}";
  const output = transformCssForChromium108(input);

  assert.doesNotMatch(output, /color-mix\(/);
  // fallback 被正确翻译成 20%
  assert.match(output, /pointer-events:none;color:rgba\(\s*var\(--foreground-rgb[^)]*\)\s*,\s*0?\.2\)/);
  // 末尾的覆盖规则原样保留 65%
  assert.match(output, /\{color:rgba\(var\(--foreground-rgb, 236, 249, 255\), 0\.65\)\}$/);
  assert.equal(output.match(/0\.65\)/g)?.length, 1);
  assert.equal(output.match(/0\.2\)/g)?.length, 1);
});

test("downgrades !important color-mix inside @supports without duplicating !important", () => {
  const input =
    ".select\\!{--input-color:var(--color-base-content)!important;background-color:var(--color-base-content)!important}" +
    "@supports (color:color-mix(in lab, red, red)){" +
    ".select\\!{--input-color:color-mix(in oklab, var(--color-base-content) 20%, #0000) !important;background-color:color-mix(in oklab, var(--color-base-content) 10%, transparent)!important}" +
    "}";
  const output = transformCssForChromium108(input);

  assert.doesNotMatch(output, /@supports|color-mix\(/);
  assert.doesNotMatch(output, /!important\s*!important/i);
  assert.match(
    output,
    /--input-color:rgba\(var\(--foreground-rgb, 236, 249, 255\), 0\.2\) !important/,
  );
  assert.match(
    output,
    /background-color:rgba\(var\(--foreground-rgb, 236, 249, 255\), 0\.1\) !important/,
  );
});

test("unwraps Vite dev HMR __vite__css string before transforming multiline color-mix", () => {
  const rawCss = [
    ".select\\! {",
    "  --input-color: var(--color-base-content) !important;",
    "}",
    ".alert-soft {",
    "  --alert-border-color: var(--color-base-100);",
    "}",
    "@supports (color: color-mix(in lab, red, red)) {",
    "  .select\\! {",
    "    --input-color: color-mix(in oklab, var(--color-base-content) 20%, #0000) !important;",
    "  }",
    "  .alert-soft {",
    "    --alert-border-color: color-mix(",
    "      in oklab,",
    "      var(--alert-color, var(--color-base-content)) 10%,",
    "      var(--color-base-100)",
    "    );",
    "  }",
    "}",
  ].join("\n");
  const hmrModule = [
    'import { updateStyle as __vite__updateStyle } from "/@vite/client"',
    'const __vite__id = "src/styles.css"',
    `const __vite__css = ${JSON.stringify(rawCss)}`,
    "__vite__updateStyle(__vite__id, __vite__css)",
    "export default __vite__css",
  ].join("\n");

  const warnings: string[] = [];
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    warnings.push(args.map(String).join(" "));
  };
  let output: string;
  try {
    output = transformViteCssModule(hmrModule);
  } finally {
    console.warn = originalWarn;
  }

  assert.equal(warnings.length, 0);
  const match = output.match(/const __vite__css = ("(?:[^"\\]|\\.)*")/);
  assert.ok(match, "HMR module should retain valid JSON string assignment");
  const transformedCss = JSON.parse(match[1]) as string;
  assert.doesNotMatch(transformedCss, /@supports|color-mix\(/);
  assert.match(
    transformedCss,
    /--input-color:\s*rgba\(var\(--foreground-rgb, 236, 249, 255\), 0\.2\) !important/,
  );
  assert.match(
    transformedCss,
    /--alert-border-color:\s*rgba\(var\(--foreground-rgb, 236, 249, 255\), 0\.1\)/,
  );
});

test("downgrades DaisyUI --btn-bg and --input-color dynamic shadow color-mix", () => {
  const input =
    ".btn{--btn-shadow:0 3px 2px -2px color-mix(in oklab, var(--btn-bg) calc(var(--depth) * 30%), #0000)}" +
    ".input{box-shadow:0 1px color-mix(in oklab, var(--input-color) calc(var(--depth) * 10%), #0000) inset, 0 -1px oklch(100% 0 0 / calc(var(--depth) * 0.1)) inset}";
  const output = transformCssForChromium108(input);

  assert.doesNotMatch(output, /color-mix\(|oklch\(/);
  assert.match(
    output,
    /--btn-shadow:0 3px 2px -2px rgba\(var\(--card-rgb, 25, 30, 36\), calc\(var\(--depth\) \* 0\.3\)\)/,
  );
  assert.match(
    output,
    /box-shadow:0 1px rgba\(var\(--foreground-rgb, 236, 249, 255\), calc\(var\(--depth\) \* 0\.1\)\) inset, 0 -1px rgba\(255, 255, 255, calc\(var\(--depth\) \* 0\.1\)\) inset/,
  );
});
