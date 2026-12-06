#!/usr/bin/env bash
# =============================================================================
# check-nav-state.sh —— 侧边栏导航交互态「产物闸门」（Chromium 108 CSS 降级回归）
# =============================================================================
# 用法：
#   bash scripts/check-nav-state.sh                      # 自动在 dist/_astro/ 里找一个 .css
#   bash scripts/check-nav-state.sh dist/_astro/index.*.css
#   bash scripts/check-nav-state.sh --self-test [css]    # 负向自检（见下）
#
# 何时必须跑：
#   改动 src/lib/cssCompat.ts、src/styles.css 中的侧栏段、升级 daisyUI / Tailwind /
#   lightningcss，或换了构建目标之后。这三类改动都可能让「半透明背景」重新退化成一个
#   不透明 fallback，而它在浅色主题下看起来完全正常，只在深色主题下变成白底白字 ——
#   光靠肉眼过一遍 UI 是抓不到的，必须对产物断言。
#
# 为什么断言的是产物而不是源码：
#   这些缺陷全部是「构建期翻译」产生的，源码里一个字都没写错。daisyUI 源码里
#   `@supports (color:color-mix` 出现 0 次，是 Tailwind/lightningcss 在构建时把
#   color-mix 拆成「不透明 fallback + @supports 覆盖」两段式生成的。所以只有产物能验。
#
# [3] 的判据：color-mix 只允许出现在保护块内
#   不能断言「产物里 color-mix 出现次数 = 0」—— 那个数字既能被「正确翻译」满足，也能被
#   「错误地整块删除」满足，而后者正是本轮 cursor:pointer 丢失的成因。正确的不变量是：
#   `color-mix(` 只允许出现在 `@supports (color:color-mix(in lab, red, red)){…}` 内部。
#   Chromium 108 不支持 color-mix（Chrome 111 起才有），该 @supports 条件为 false，
#   整块跳过，语义等价于删除；而落在**裸声明**里的 color-mix 会让 108 直接丢掉该属性
#   （背景/文字色丢了就是白底白字，阴影丢了只是少一层景深）。
#   实现必须做括号配对（不能用 `[^{}]+` —— 那正是本次 bug 的教训）。
#
# --self-test（负向自检）：
#   一个只会在 PASS 方向工作的闸门等于没有闸门。这个模式会复制一份产物、追加两项待修
#   补丁构造成「健康基线」，然后逐条注入已知缺陷（10 个负向变异体），要求每个变异体都
#   让闸门在**预期的那一条**上失败。另加 3 个反向用例（层内多一份焦点环副本、@supports
#   内的 color-mix、侧栏容器 `<aside>`→`<nav>` 改名），期望**全绿** —— 把断言的方向性也
#   锁住，防的正是「以后有人把后果版改回严格版」和「有人把作用域写回字面量 aside」。
#   连健康基线（须 exit=0）、缺文件用例（须 exit≥90）、「通用环窄化成 .menu-only」
#   （须只红 [11]）、「子代/无空格写法」（须全绿）共 16 例。
#   若某个变异没有真正改动文件（sed 没命中），自检报 NOOP 并失败 —— 防止「断言写错了
#   但看起来一直是绿的」。
#
# 指纹口径（本轮踩过的坑，写在这里免得下一轮再吵一遍）：
#   产物/脚本身份 = **md5 + size**。mtime 只是线索（能发现被重建，但重建未必改内容；
#   同一产物出现过 01:16:30 与 01:24:10 两个 mtime、md5/size 完全一致）。
#   体积也不是身份 —— 不要用体积变化推断行为变化（脚本 27 KB→34 KB 全是注释与用例，
#   断言一条没变；产物 260,924→256,149 曾被当成内容丢失）。报结论时：md5 + size 必给，
#   mtime 标注为线索。
#
# 已知形态绑定（非缺陷，勿改实现）：
#   · [6][11][13] 的作用域谓词锚定一个容器名（当前 aside）。作用域由 detect_scope 从产物
#     探测「<容器> nav .menu」，因此**全量改名（<aside>→<nav> 且选择器同步改写）已能自动
#     跟随**，实测 PASS。残留的是**半迁移中间态**：`.menu` 规则还是 aside、焦点环已改成
#     nav（反之亦然）—— 渲染可能仍然正确，但三条会红。这属于改名没做完，不是缺陷。
#   · 为什么不把 nav/[role=navigation]/.sidebar 并列进候选（放宽谓词）：`<nav>` 在本应用
#     不止侧栏一处（VersionSelectView、VersionSettingsView 各有一处），并列会让别处的焦点环
#     顶替侧栏的，是拿精度换假想。detect_scope 是**单选**一个容器，匹配面不扩大。
#   · 判断标准 —— **看环，不看哈希**（md5 只回答"变没变"，回答不了"哪儿变了"）：
#       1. 产物里找不到语义等价的焦点环规则        → 真缺陷（改实现）
#       2. 找得到，但容器名与探测出的 scope 不一致  → 锚点问题（改谓词，不改实现）
#       3. 找得到、容器就是 scope、且在所有层之外   → 断言 bug（改断言）
#   · **第二节：半迁移中间态（不修判定，只提示）**
#     形态：`.menu` 相关规则仍以 aside 开头，而焦点环已改名成 nav（或反之）。
#     现象：detect_scope 顺序取首个命中 → 探到 aside；而 [6][11][13] 找的是 aside 作用域的环
#     → 三条同时红。原因不是缺陷，是改名只做了一半（渲染可能仍然正确：侧栏内层本就是 nav）。
#     处置：先完成改名，再看闸门；若改名已完成仍红，按上面「看环不看哈希」三分支判定。
#     本轮已做的可选改进：产物里出现「.menu 的作用域 != 焦点环的作用域」时，闸门顶部直接
#     打印一行「疑似容器改名只完成了一半」，不再静默取第一个。判定逻辑未变。
#   · 复现（半迁移，非缺陷）：
#       把产物里唯一一条
#         aside :is(button,a[href]):focus-visible{outline:2px solid rgba(var(--ring-rgb,96, 93, 255), 1);outline-offset:2px}
#       改成 nav :is(button,a[href]):focus-visible{…}，同时**保留** aside nav .menu 那几条
#       （即只改一半），跑闸门 → FAIL[6 11 13]。届时先完成改名，不要据此改实现。
#   · 附注（人工项，不进关单依据）：`aside :is(button,a[href]):focus-visible` 无差别作用于
#     全部 5 个 <aside>（Chrome/侧栏、HomeView、DownloadCatalogView、VersionSelectView、
#     VersionSettingsView）。内容侧栏里的按钮/链接因此也会出现 2px 环 —— 大概率是收益，
#     但没验过与各页自身样式的叠加，需人工 Tab 一遍这四个页面。
#
# 待办（下一轮 B 块，本轮不做）：
#   · [14] `src/styles.css` 段落 rgba alpha 多重集必须不变 —— 防"合并同选择器规则"时顺手
#     删掉那 5 条立体感拆分（.alert 2→3、.range::-moz-range-thumb 1→2、.toggle:before 6→7、
#     .tabs-box ×2 2→3，合计 1046→1051）。这 5 条是收益不是膨胀，不要按"重复规则"合并。
#   · B 块选中态改版（含 data-collapsed 钩子）继续冻结。
#   · 自检的「道具失真」类问题（本轮实测到一次）：跑 55 秒跨过一次构建 → 假故障。
#     已加 md5 前后比对（exit 98）与 HARNESS ERROR 区分；若再做，可让变异体构造彻底脱离
#     sed 文本替换（改为「解析→变换→序列化」），避免"想造窄化、实际造出删除"。
#
# 退出码：
#   0        全部通过
#   1..13    失败条数（= 编号里失败的个数）
#   90..99   环境/参数错误（不是断言失败）：90 未知选项，95 无法建临时目录，
#            98 产物在运行期间被改动（md5 变了，结论无效，重跑即可），
#            99 找不到产物文件或自动探测到多个 .css
#
# 为什么有 98：本轮实测过一次假故障 —— 自检跑 55 秒，跨过了工程的一次构建，
# 于是「基线读到的产物」与「断言读到的产物」不是同一份，自检报出 2/15 BROKEN，
# 而手工复现那两个用例完全正确。**判定工具的前提「被测对象在测量期间不变」必须先被验，
# 否则 md5 绑得再死也没意义。** 闸门在开始与结束各取一次 md5，不一致直接 98 退出并说明原因。
#
# [SCOPE] 侧栏容器名不写死
#   [1][5][6][11][13] 原本都靠 `grep -F 'aside'` 选对象。把侧栏容器从 <aside> 换成 <nav>/
#   <section>/.sidebar 并同步改写选择器，是**零渲染变化**的正确重构，却会让这五条同时假红
#   （ux 的对抗测试实测：[6 11 13] 三条红）。同一个「形态绑定」坑一次绑五条，代价比漏报大。
#   所以容器名从产物自身探测：结构恒定的是「<容器> nav .menu」这一段（菜单根是 nav +
#   daisyUI 的 .menu），容器标签只是外壳。探测不到就退回 aside —— 不会静默放行，[1]/[5]
#   该红照样红。自检里「容器改名 aside→nav(不该红)」这一例专门锁住它。
#
# [13] 焦点环规则必须无层
#   这是本轮唯一「错了不报错、截图也看不出来」的不变量。`<scope> :is(button,a[href]):
#   :focus-visible`（当前产物里 scope=aside）的实际特异性是 (0,2,2)：:is() 取最具体的
#   a[href]=(0,1,1)，再加 aside (0,0,1) 与 :focus-visible (0,1,0)；而 daisyUI 的
#   `.menu …:focus-visible`
#   是 (0,4,0) —— 它能赢**唯一靠的是无层**（无层声明优先于任何命名层，与特异性无关）。
#   一旦被挪进 @layer，死的只有 5 个导航项：账号卡是 .card、收起按钮是 .btn-ghost，
#   都不匹配 daisyUI 那两条，环还在。于是 Tab 一遍只会看到"收起菜单有环"，判定无事发生，
#   而最常被 Tab 经过的 5 个导航项已经全部无声失去焦点提示 —— 这与本轮修好的白块 bug
#   是镜像关系（那次是只有导航项变白块）。下一轮 B 块改的正是这段 CSS，顺手挪层风险最高。
#   判据（后果版，不是形态版）：
#       FAIL  ⟺  (语义匹配的焦点环规则中，位于所有 layer 之外的条数 == 0)
#   「层内出现同类规则」**本身不判失败**。理由：无层声明压过一切层内声明，层外留着一条
#   就永远赢，层内那份多出来也不影响渲染。改成「只要有一条在层里就红」会在**渲染完全
#   正确的产物上判红** —— 那正是 §3.1 第 3 条警告的最坏后果：逼后人把正确实现改回错误
#   形态去过闸门（01:09 版 [6] 已经这么错过一次）。而且闸门每假红一次都要花一次信任，
#   三次之后人会「先看是哪条、再决定信不信」，闸门就退化成日志。
#   四种情形都被这一条谓词覆盖：
#     健康产物 1 条层外 → PASS ｜ 真搬进层 0 条层外 → FAIL ｜ 层内多一份副本 1 条层外 → PASS
#     ｜ 规则整条删除 0 条层外 → FAIL（与 [6 11 13] 的期望自洽，无需「找不到就跳过」分支）
#   判据不用正则：单趟扫描收集花括号位置，用栈配对求每个 `@layer …{ }` 的区间，再判规则
#   起点落在哪个区间里（不能用 lastIndexOf，产物里 @layer 有嵌套，且有一条 `@layer …;` 无块语句）。
#
# 两条并列的规矩：
#   · 负向用例必须复现真实缺陷的**后果**，不是复现缺陷的**形似**。
#   · **闸门判后果，日志报征兆** —— 层内出现焦点环规则确实是「有人正在挪」的前兆，该留信号，
#     但用 INFO 行报，不用 FAIL 占 exit 码。
#   · **改判据必跑形态矩阵** —— 自检只验证「我写进去的假设」，写错的假设它自己抓不到。
#     本轮三次翻车（[6] 写死 `aside nav .menu`、[13] 严格版、五条绑死 `aside` 容器名）
#     全部是同一个模式：断言认形态不认后果，而且都是对抗测试抓出来的。所以每次改判据，
#     除 `--self-test` 外必须再手工跑一遍形态矩阵 —— 四行都要跑，且每行都有期望值：
#
#       #   形态                                       期望                期望的理由
#       M1  容器改名（aside→nav，选择器同步改写）        不该红              零渲染变化，正确重构
#       M2  等价复制（层内多一份、层外原条仍在）          不该红              层外永远赢，渲染不变
#       M3  作用域收窄（通用环改成 .menu-only）          该红 [11]           账号卡/收起按钮失去环
#       M4  真缺陷注入（搬移进层 / 整条删除）            该红 [13]/[6 11 13] 导航项失去环
#
#     M1、M2 防误红，M3、M4 防漏报：只跑 M3/M4 会做出越来越严的闸门，只跑 M1/M2 会做出
#     没牙的闸门 —— 这两类坑本轮各踩过一次。
# =============================================================================

set -u

MODE=check
CSS=""
for a in "$@"; do
  case "$a" in
    --self-test) MODE=selftest ;;
    -*) echo "未知选项: $a（可用: --self-test）" >&2; exit 90 ;;
    *)  CSS="$a" ;;
  esac
done

# 临时文件放在 $TMPDIR；Windows/Git Bash 下 mktemp 会返回 "C:\...\Temp/tmp.xxx" 这种
# 混用分隔符的路径，rm 会因盘符前缀失败，这里统一转成 /c/Users/... 形态。
TMPROOT="${TMPDIR:-/tmp}"
TMPROOT=$(printf '%s' "$TMPROOT" | sed 's|\\|/|g')
case "$TMPROOT" in
  [A-Za-z]:*) TMPROOT="/$(printf '%s' "${TMPROOT%%:*}" | tr 'A-Z' 'a-z')${TMPROOT#??}" ;;
esac

resolve_css() {
  if [ -n "$CSS" ]; then
    if [ ! -f "$CSS" ]; then
      echo "找不到产物文件: $CSS" >&2
      echo "（闸门必须对真实产物断言：先跑一次构建；参数写错也会走到这里，不会静默放行）" >&2
      exit 99
    fi
    return
  fi
  CANDIDATES=$(ls -1 dist/_astro/*.css 2>/dev/null || true)
  N=$(printf '%s\n' "$CANDIDATES" | grep -c . )
  if [ "$N" -ne 1 ]; then
    echo "用法: bash scripts/check-nav-state.sh dist/_astro/index.*.css" >&2
    echo "（自动探测失败：dist/_astro/ 下有 $N 个 .css，请显式指定）" >&2
    exit 99
  fi
  CSS="$CANDIDATES"
}

# ---------------------------------------------------------------------------
# 负向自检
# ---------------------------------------------------------------------------
SELF_BAD=0
SELF_N=0

self_case() { # $1 名称  $2 期望失败编号（空格分隔，空=应全绿）  $3 变异文件
  OUT="${TMPROOT%/}/navgate-selftest.$$.out"
  bash "$0" "$3" > "$OUT" 2>&1
  RC=$?
  GOT=$(sed -n 's/^  \[ *\([0-9]*\)\].* FAIL$/\1/p' "$OUT" | tr '\n' ' ' | sed 's/ *$//')
  SELF_N=$((SELF_N + 1))
  # 断言红 vs 脚本异常：两者都可能给出非 0 exit。若解析不到任何 FAIL 行而 exit 非 0
  # （或反之），那是 HARNESS ERROR，不能读成「全绿」—— 否则会被误读成"断言没红 = 断言失效
  # = 去改断言"，把好判据改坏（工程这轮就抓到过一次这类道具失真）。
  if { [ "$RC" -ne 0 ] && [ -z "$GOT" ]; } || { [ "$RC" -eq 0 ] && [ -n "$GOT" ]; }; then
    printf '  [HARNESS] %s —— exit=%s 与 FAIL 列表不一致（脚本异常，不是断言结论）\n' "$1" "$RC"
    sed 's/^/      /' "$OUT" | tail -5
    SELF_BAD=$((SELF_BAD + 1))
    return
  fi
  if [ "$GOT" = "$2" ]; then
    printf '  [ OK ] %s —— 期望 FAIL=[%s]  实际 exit=%s\n' "$1" "${2:-全绿}" "$RC"
  else
    printf '  [BROKEN] %s —— 期望 FAIL=[%s]  实际 FAIL=[%s]  exit=%s\n' \
      "$1" "${2:-全绿}" "${GOT:-全绿}" "$RC"
    SELF_BAD=$((SELF_BAD + 1))
  fi
}

self_mut() { # $1 名称  $2 期望  $3 变异文件
  if cmp -s "$TD/healthy.css" "$3"; then
    printf '  [NOOP] %s —— 变异没有改动文件（sed 未命中产物），本次自检无效\n' "$1"
    SELF_BAD=$((SELF_BAD + 1))
    SELF_N=$((SELF_N + 1))
    return
  fi
  self_case "$1" "$2" "$3"
}

# 侧栏容器名从产物里探测，不写死 `aside`（check 与 self-test 共用；完整理由见文件头
# 「已知形态绑定」）。注意这里**必须用 grep -F**：候选里含 `.` 与 `[`，用 -E 会被当元字符。
# 探测到多个候选 = 改名只做了一半，SCOPE_HITS 会带出去给程��提示，不静默取第一个。
md5_of() { md5sum "$1" 2>/dev/null | cut -d' ' -f1; }
# 判定工具的前提是「被测对象在测量期间不变」。本轮实测过一次假故障：自检跑 55 秒跨过了
# 一次构建，基线读到旧产物、断言读到新产物，报出 2/15 BROKEN，而手工复现完全正确。
MD5_START=""
assert_stable() { # 结束时再取一次 md5；变了就说明结论无效（不是断言失败）
  [ -n "$MD5_START" ] || return 0
  MD5_NOW=$(md5_of "$CSS")
  if [ "$MD5_NOW" != "$MD5_START" ]; then
    echo >&2
    echo "产物在运行期间被改动，本次结论无效: $CSS" >&2
    echo "  start md5=${MD5_START}" >&2
    echo "  now   md5=${MD5_NOW}" >&2
    echo "（常见原因：另一个终端 / CI 正在构建。等构建结束重跑即可，这不是断言失败。）" >&2
    exit 98
  fi
}

detect_scope() { # $1 = css 文件；结果写全局 SCOPE（选中的容器名）与 SCOPE_HITS（全部命中）
  SCOPE=""; SCOPE_HITS=""
  for c in aside nav section '.sidebar' '[role=navigation]'; do
    if grep -qF "$c nav .menu" "$1"; then
      [ -n "$SCOPE" ] || SCOPE="$c"
      SCOPE_HITS="${SCOPE_HITS}${SCOPE_HITS:+ }$c"
    fi
  done
  [ -n "$SCOPE" ] || SCOPE=aside
  # 作用域的匹配串：把 `.` 与 `[` 转义后用 -E。为什么不写死 `<scope> `（带空格）：
  # 产物是压缩过的，`aside>:is(button,a[href]):focus-visible` 这种子代写法完全合法，
  # 而且有人加 :where() 降特异性时也会重排选择器 —— 那都不该让断言假红。
  # 这里只认「scope 之后是空格或 >」（后代/子代），不认 `asideX` 这种另一个标识符。
  SCOPE_RE=$(printf '%s' "$SCOPE" | sed 's/[.[]/\\&/g')
}

self_test() {
  resolve_css
  detect_scope "$CSS"
  MD5_START=$(md5_of "$CSS")
  TD="${TMPROOT%/}/navgate-selftest.$$"
  mkdir -p "$TD" || { echo "无法创建自检目录 $TD" >&2; exit 95; }
  trap 'rm -rf "$TD"' EXIT

  # 健康基线 = 产物本身。仅在产物确实缺这两条时才补（为了在更早的产物上也能跑自检）。
  # 两条都**必须**有守卫：已存在时再追加会造出两条同规则 ——
  #   · 焦点环重复：让「搬移」变异体只能搬走其中一条、另一条留在层外 → 变异体失效（假绿）；
  #   · .btn 重复：基线就不再等于产物，"健康基线 exit=0"的证明力从"产物健康"退成
  #     "产物 + 一条重复规则健康"，而前者才是关单依据。
  cat "$CSS" > "$TD/healthy.css"
  grep -q 'aria-disabled=true\]){color:rgba(var(--foreground-rgb' "$TD/healthy.css" \
    || printf '\n.btn:is(.btn-disabled,:disabled,[disabled],[aria-disabled=true]){color:rgba(var(--foreground-rgb, 236, 249, 255), 0.65)}\n' >> "$TD/healthy.css"
  grep -qF "$SCOPE :is(button" "$TD/healthy.css" \
    || printf '%s :is(button, a[href]):focus-visible{outline:2px solid rgba(var(--ring-rgb, 96, 93, 255), 1);outline-offset:2px}\n' "$SCOPE" >> "$TD/healthy.css"

  # 基线是否等于产物，由 cmp 证明，不靠注释声明。
  if cmp -s "$CSS" "$TD/healthy.css"; then
    echo "自检基线: 与当前产物逐字节相同（无需补丁）"
  else
    echo "自检基线: $TD/healthy.css（产物缺项，已按需补齐 —— 补丁如下）"
    diff <(tr '}' '\n' < "$CSS") <(tr '}' '\n' < "$TD/healthy.css") | head -5
  fi
  echo

  # 0) 基线必须全绿；否则说明闸门本身在健康产物上误报，比漏报更糟。
  bash "$0" "$TD/healthy.css" > "$TD/o0" 2>&1
  if [ $? -eq 0 ]; then
    printf '  [ OK ] %s —— 健康基线 exit=0\n' 'baseline'
  else
    printf '  [BROKEN] %s —— 健康基线未全绿，闸门本身在误报：\n' 'baseline'
    sed 's/^/      /' "$TD/o0"
    SELF_BAD=$((SELF_BAD + 1))
  fi
  SELF_N=$((SELF_N + 1))

  # 1) 悬停背景退回不透明 base-content —— 本轮 bug 的原形。
  #    预期连带 [4]：这个变异同时把「第 5 处不透明 base-content 底」塞进了产物，
  #    闸门比直觉更严是对的，所以期望集是 1 4 7 而不是 1 7。
  cp "$TD/healthy.css" "$TD/m1.css"
  sed -i 's/:focus-visible{background-color:rgba(var(--foreground-rgb,236, 249, 255), .1)}/:focus-visible{background-color:var(--color-base-content)}/' "$TD/m1.css"
  self_mut 'hover 退回不透明 base-content' '1 4 7' "$TD/m1.css"

  # 2) 去掉选中项排除
  cp "$TD/healthy.css" "$TD/m2.css"
  sed -i 's/:not(\[aria-current=page\])//g' "$TD/m2.css"
  self_mut '去掉 aria-current 排除' '2' "$TD/m2.css"

  # 3) 删掉基础规则的 cursor:pointer（本轮真实回归）
  cp "$TD/healthy.css" "$TD/m3.css"
  sed -i 's/aside nav \.menu>li>button{cursor:pointer}/aside nav .menu>li>button{}/' "$TD/m3.css"
  self_mut '删掉 cursor:pointer' '5' "$TD/m3.css"

  # 4) 裸声明里出现 color-mix
  cp "$TD/healthy.css" "$TD/m4.css"
  printf '\n.probe-bare{background-color:color-mix(in oklab, red 10%%, transparent)}\n' >> "$TD/m4.css"
  self_mut '裸声明里的 color-mix' '3' "$TD/m4.css"

  # 5) 保护块内的 color-mix：必须**仍然全绿**（证明 [3] 剥块逻辑有效，不会误报）
  cp "$TD/healthy.css" "$TD/m5.css"
  printf '\n@supports (color:color-mix(in lab, red, red)){.probe-ok{background-color:color-mix(in oklab, red 10%%, transparent)}}\n' >> "$TD/m5.css"
  self_mut '@supports 内的 color-mix 不误报' '' "$TD/m5.css"

  # 6) badge remap 丢掉 light 作用域（dark 会掉到 2.15:1）
  cp "$TD/healthy.css" "$TD/m6.css"
  sed -i 's/\.light \.badge-warning\.badge-soft,/.badge-warning.badge-soft,/' "$TD/m6.css"
  self_mut 'badge remap 丢 light 作用域' '12' "$TD/m6.css"

  # 7) 禁用态文字退回 20%
  cp "$TD/healthy.css" "$TD/m7.css"
  printf '\n.btn:is(.btn-disabled,:disabled,[disabled],[aria-disabled=true]){color:rgba(var(--foreground-rgb, 236, 249, 255), 0.2)}\n' >> "$TD/m7.css"
  self_mut '禁用态文字退回 0.2' '10' "$TD/m7.css"

  # 通用焦点环规则按**语义**取，不写死选择器文本：<SCOPE> 开头 + :focus-visible + 体内
  # outline:，且排掉 daisyUI 的 .menu 那条。这样容器改名（<aside>→<nav>）后自检依然有效，
  # 不会因为文本变了就 NOOP 或搬错对象。8/10/11 三个用例共用这一条。
  RING=$(grep -o "[^{}]*:focus-visible{[^}]*}" "$TD/healthy.css" | grep -F "$SCOPE " | grep -v '\.menu' | grep 'outline:' | head -1)

  # 8) 整条焦点环规则被删除（不是挪层，是消失）。
  #    预期连带 [6] 与 [13]：该规则同时也是 [6] 检查「offset 顺序」、[13] 检查「无层」的
  #    唯一对象，环整条消失后两条都无从验证，也应该红 —— 这说明它们不是空转断言。
  if [ -z "$RING" ]; then
    printf '  [NOOP] %s —— 健康基线里取不到通用焦点环规则，用例 8/10/11 无效\n' '去掉通用焦点环'
    SELF_BAD=$((SELF_BAD + 1))
    SELF_N=$((SELF_N + 3))
  else
    awk -v r="$RING" '{ p = index($0, r); if (p > 0) $0 = substr($0, 1, p - 1) substr($0, p + length(r)); print }' \
      "$TD/healthy.css" > "$TD/m8.css"
    self_mut '去掉通用焦点环' '6 11 13' "$TD/m8.css"
  fi

  # 9) 多出第 5 处不透明 base-content 底（白名单失效）
  cp "$TD/healthy.css" "$TD/m9.css"
  printf '\n.probe-5th{background-color:var(--color-base-content)}\n' >> "$TD/m9.css"
  self_mut '第 5 处 base-content 实底' '4' "$TD/m9.css"

  # 10) 焦点环规则被**搬**进 @layer —— 真搬移：层外原条必须移除，只留层内一份。
  #     为什么不能"复制一份、原条保留"：无层声明压过所有层内声明（与特异性无关），
  #     原条还在层外就永远赢，渲染完全一样 —— 那种变异体复现不出缺陷，全绿是**正确**行为。
  #     用它当负向用例，会把"断言没牙"和"变异体没牙"混为一谈（本轮真踩过）。
  #     教训：负向用例必须复现真实缺陷的**后果**，不是复现缺陷的**形似**。
  if [ -n "$RING" ]; then
    awk -v r="$RING" '{ p = index($0, r); if (p > 0) $0 = substr($0, 1, p - 1) substr($0, p + length(r)); print }' \
      "$TD/healthy.css" > "$TD/m10.css"
    printf '\n@layer utilities{%s}\n' "$RING" >> "$TD/m10.css"
    self_mut '@layer 内的焦点环规则(搬移)' '13' "$TD/m10.css"

    # 11) 反向用例：层内**多一份副本**、层外原条保留 —— 期望全绿。
    #     渲染与健康产物逐像素相同（无层声明压过一切层内声明，与特异性无关），所以判红
    #     就是假红。这一条锁的是断言的方向性：以后若有人把后果版改回「见到层内规则就红」
    #     的严格版，m10 仍然 OK，但这里会 BROKEN，当场暴露。
    cp "$TD/healthy.css" "$TD/m11.css"
    printf '\n@layer utilities{%s}\n' "$RING" >> "$TD/m11.css"
    self_mut '层内多一份副本(不该红)' '' "$TD/m11.css"
  fi

  # 12) 反向用例：侧栏容器改名（<aside> → <nav>，选择器同步改写）—— 零渲染变化，期望全绿。
  #     这一条锁的是 ux 对抗测试抓到的假红：[1][5][6][11][13] 原本都绑死 `aside` 字面量，
  #     改个容器名就五条同时红。修法是「作用域从产物探测」，这条用例保证探测不会被删掉，
  #     也保证以后有人把 SCOPE 改回写死时当场 BROKEN。
  cp "$TD/healthy.css" "$TD/m12.css"
  sed -i 's/\baside\b/nav/g' "$TD/m12.css"
  self_mut '容器改名 aside→nav(不该红)' '' "$TD/m12.css"

  # 13) 通用环被**窄化**成只覆盖导航项（`<SCOPE> nav .menu>li>button:focus-visible`）。
  #     期望**只红 [11]**：[6] 仍满足（含 outline+offset、覆盖 button）、[13] 仍满足
  #     （含 scope + :focus-visible + outline、无层），只有 [11] 该红 —— 因为账号卡(.card)
  #     与收起按钮(.btn-ghost) 都不在 .menu 内，收窄后它们就没环了。这条同时锁住
  #     "别的 <aside> 里写一条环也能把 [11] 弄绿"那个口子（全应用 5 处 <aside>）。
  if [ -n "$RING" ]; then
    awk -v r="$RING" '{ p = index($0, r); if (p > 0) $0 = substr($0, 1, p - 1) substr($0, p + length(r)); print }' \
      "$TD/healthy.css" > "$TD/m13.css"
    printf '\n%s nav .menu>li>button:focus-visible{outline:2px solid rgba(var(--ring-rgb, 96, 93, 255), 1);outline-offset:2px}\n' \
      "$SCOPE" >> "$TD/m13.css"
    self_mut '通用环窄化成 .menu-only' '11' "$TD/m13.css"
  fi

  # 14) 焦点环写成**子代 + 无空格**（`<SCOPE>:is(…)`，压缩产物的常见形态）—— 期望全绿。
  #     这一条锁的是 [13] 的「段首判定」：早先按整串 index 匹配时，`aside>:is(…)` 会假红，
  #     等价于把断言绑在了一种写法上。同理也覆盖 `aside :where(…)` 降特异性那种重排。
  if [ -n "$RING" ]; then
    REST=$(printf '%s' "$RING" | cut -c $(( ${#SCOPE} + 1 ))- | sed 's/^[[:space:]]*//')
    awk -v r="$RING" '{ p = index($0, r); if (p > 0) $0 = substr($0, 1, p - 1) substr($0, p + length(r)); print }' \
      "$TD/healthy.css" > "$TD/m14.css"
    printf '\n%s>%s\n' "$SCOPE" "$REST" >> "$TD/m14.css"
    self_mut '子代/无空格写法(不该红)' '' "$TD/m14.css"
  fi

  # 15) 文件缺失/路径写错必须显式失败，不许 exit 0
  bash "$0" "$TD/does-not-exist.css" > "$TD/o10" 2>&1
  RC=$?
  SELF_N=$((SELF_N + 1))
  if [ "$RC" -ge 90 ]; then
    printf '  [ OK ] %s —— 缺文件 exit=%s（显式失败）\n' 'missing-file' "$RC"
  else
    printf '  [BROKEN] %s —— 缺文件 exit=%s（静默放行）\n' 'missing-file' "$RC"
    SELF_BAD=$((SELF_BAD + 1))
  fi

  echo
  assert_stable
  if [ "$SELF_BAD" -eq 0 ]; then
    echo "== SELF-TEST PASS ==  $SELF_N/$SELF_N 个用例符合预期  (产物 md5=${MD5_START})"
    exit 0
  fi
  echo "== SELF-TEST FAIL ==  $SELF_BAD/$SELF_N 个用例不符合预期"
  exit "$SELF_BAD"
}

if [ "$MODE" = selftest ]; then
  self_test
  exit
fi

resolve_css

RULES="${TMPROOT%/}/nav-state-gate.$$.rules"
: > "$RULES" || { echo "无法写入临时文件: $RULES" >&2; exit 95; }
trap 'rm -f "$RULES"' EXIT
# 把产物按「选择器{声明块}」切成一行一条，便于逐条判定；
# 顺便把组合子两侧的空白归一到 `>`，避免 `.menu > li > button` 之类写法导致失配。
grep -o '[^{}]*{[^}]*}' "$CSS" | sed 's/[[:space:]]*>[[:space:]]*/>/g' > "$RULES"
detect_scope "$CSS"      # 作用域探测器见文件头「已知形态绑定」；探测不到退回 aside
MD5_START=$(md5_of "$CSS")

FAILS=0
# 注：不用 %-56s 对齐 —— printf 按字节算宽度，中文标签会整列表错位。
pass() { printf '  [%2s] %s ... PASS\n' "$1" "$2"; }
fail() { printf '  [%2s] %s ... FAIL\n' "$1" "$2"; [ $# -ge 3 ] && printf '       ↳ %s\n' "$3"; FAILS=$((FAILS + 1)); }
note() { printf '       %s\n' "$1"; }

# 从一条声明里取出 rgba(...) 的 alpha（支持 0.1 / .1 两种写法）
alpha_of() { sed -n 's/.*rgba([^)]*)[[:space:]]*,[[:space:]]*\([0-9.]*\)[[:space:]]*).*/\1/p' | head -1; }
lt() { awk -v a="$1" -v b="$2" 'BEGIN{exit !(a+0 < b+0)}'; }
ge() { awk -v a="$1" -v b="$2" 'BEGIN{exit !(a+0 >= b+0)}'; }

echo "产物: $CSS  ($(wc -c < "$CSS" | tr -d ' ') bytes)"
# 半迁移诊断（只提示，不改判定）：这是已知的「非缺陷」假红形态 —— 容器改名做了一半时，
# SCOPE 仍从 .menu 规则探到旧名，而通用焦点环已挂到新名下，于是 [6][11][13] 三条找不到对象。
# 渲染可能仍然正确，所以别据此改实现，先把改名做完（见文件头「已知形态绑定」）。
HALF=""
if ! grep -qF "$SCOPE :is(button" "$CSS"; then
  for c in aside nav section '.sidebar' '[role=navigation]'; do
    if [ "$c" != "$SCOPE" ] && grep -qF "$c :is(button" "$CSS"; then
      HALF="$HALF $c"
    fi
  done
fi
if [ -n "$HALF" ]; then
  echo "注意: .menu 的作用域是「$SCOPE」，但通用焦点环挂在「${HALF# }」下 —— 疑似容器改名只完成了一半；"
  echo "      先完成改名（或同步更新断言谓词）再看 [6][11][13]，不要据此改实现。"
fi
if [ "$(printf '%s' "$SCOPE_HITS" | wc -w | tr -d ' ')" -gt 1 ]; then
  echo "注意: 产物同时存在两种侧栏作用域（$SCOPE_HITS），疑似容器改名只完成了一半；"
  echo "      先完成改名再看 [6][11][13]，不要据此改实现。"
fi
echo

# --- [1] 导航项悬停背景必须是半透明 -------------------------------------------
CH=$(grep -E "(^|[^A-Za-z0-9_-])$SCOPE_RE([ >]+)nav \\.menu" "$RULES" | grep ':hover' | head -1)
if [ -z "$CH" ]; then
  fail 1 'nav hover 规则存在且为半透明' "未找到 $SCOPE nav .menu 作用域下的 :hover 规则"
else
  BG=$(printf '%s' "$CH" | grep -o 'background-color:[^;}]*' | head -1)
  A=$(printf '%s' "$BG" | alpha_of)
  case "$BG" in
    *color-mix*) fail 1 'nav hover 规则存在且为半透明' "仍是 color-mix: $BG" ;;
    *rgba*)      if [ -n "$A" ] && lt "$A" 0.3 && ! lt "$A" 0.05; then
                   pass 1 'nav hover 规则存在且为半透明'
                 else
                   fail 1 'nav hover 规则存在且为半透明' "alpha 越界: ${A:-?} ($BG)"
                 fi ;;
    *)           fail 1 'nav hover 规则存在且为半透明' "退化为实色: ${BG:-无背景声明}" ;;
  esac
fi

# --- [2] 悬停/聚焦必须排除当前选中项 -------------------------------------------
# daisyUI 选中组特异性 (0,4,0) > 本方 (0,3,3)，本规则在 @layer 外靠「无层优先」赢；
# 不排除选中项，悬停当前项时会把选中底色刷成悬停色，选中态当场消失。
if printf '%s' "$CH" | grep -Eq 'aria-current=(page|"page")'; then
  pass 2 'nav hover/focus 排除当前选中项'
else
  fail 2 'nav hover/focus 排除当前选中项' '缺 :not([aria-current="page"])'
fi

# --- [3] color-mix 只允许出现在 @supports 保护块内 ---------------------------
# 括号配对剥掉 @supports 块，剩下的文本里出现 color-mix( 即为裸声明 → 108 下直接丢属性。
STRIP_AWK='
{
  S = $0; L = length(S); pos = 1; out = ""
  while (pos <= L) {
    rel = index(substr(S, pos), "@supports")
    if (rel == 0) { out = out substr(S, pos); break }
    p = pos + rel - 1
    out = out substr(S, pos, p - pos)
    r2 = index(substr(S, p), "{")
    if (r2 == 0) { out = out substr(S, p); break }
    j = p + r2 - 1
    hdr = substr(S, p, j - p)
    if (hdr !~ /color-mix/) { out = out substr(S, p, j - p + 1); pos = j + 1; continue }
    depth = 0; k = j
    while (k <= L) {
      c = substr(S, k, 1)
      if (c == "{") depth++
      else if (c == "}") { depth--; if (depth == 0) break }
      k++
    }
    pos = (k <= L) ? k + 1 : L + 1
  }
  print out
}'
ALL=$(grep -o 'color-mix(' "$CSS" | wc -l | tr -d ' ')
BARE=$(awk "$STRIP_AWK" "$CSS" | grep -o 'color-mix(' | wc -l | tr -d ' ')
if [ "$BARE" -eq 0 ]; then
  pass 3 'color-mix 只出现在 @supports 保护块内'
  note "共 $ALL 处 color-mix(，全部位于 @supports 内（108 下条件为 false，整块跳过，语义等价删除）"
else
  fail 3 'color-mix 只出现在 @supports 保护块内' "$BARE 处落在裸声明里（共 $ALL 处）→ 108 下直接丢背景/文字色"
fi

# --- [4] 不透明 base-content 底：白名单口径 -----------------------------------
# 断言「=0」不可能达成，因为 daisyUI 有 4 处是有意用 base-content 做实心态的。
# 判据：命中数 = 4，宿主选择器在名单内，且每条同块内另有 opacity 或配对的 color 反转。
BC=$(grep -F 'background-color:var(--color-base-content)' "$RULES")
BCN=$(printf '%s\n' "$BC" | grep -c 'background-color:var(--color-base-content)')
if [ "$BCN" -eq 4 ]; then
  BAD=""
  while IFS= read -r line; do
    [ -z "$line" ] && continue
    case "$line" in
      *'opacity:'*) : ;;                                       # rating / 分隔线 / 箭头
      *'color:var(--color-base-'*) : ;;                        # vc 的底色+文字反转配对
      *) BAD="$BAD
         ${line:0:90}" ;;
    esac
    case "$line" in
      *'.rating *'*|*'.vc '*|*'.menu :where(li ul'*|*'.menu :where(li:empty)'*) : ;;
      *) BAD="$BAD
         名单外宿主: ${line:0:90}" ;;
    esac
  done <<EOF
$BC
EOF
  if [ -z "$BAD" ]; then
    pass 4 'base-content 实底 = 白名单 4 条'
  else
    fail 4 'base-content 实底 = 白名单 4 条' "出现未审的实心态:$BAD"
  fi
else
  fail 4 'base-content 实底 = 白名单 4 条' "命中 $BCN 条（期望 4：rating/vc/menu 箭头/menu 分隔线）"
fi

# --- [5] 基础规则必须保留 cursor:pointer --------------------------------------
# 本轮真实回归：翻译器删掉 daisyUI `.menu …:hover` 整块时，把 cursor:pointer 一起带走了
# （同组的 :focus-visible 却还留着 —— 误删，不是取舍）。全站 35 处 cursor:pointer
# 没有一处落在 li>button 上，所以这是净丢失，必须显式补在基础规则上。
CUR=$(grep -E "(^|[^A-Za-z0-9_-])$SCOPE_RE([ >]+)nav \\.menu" "$RULES" | grep -F 'nav .menu>li>button{' | head -1)
if [ -z "$CUR" ]; then
  fail 5 'nav 基础规则保留 cursor:pointer' "缺少 $SCOPE nav .menu>li>button { } 基础规则"
elif printf '%s' "$CUR" | grep -q 'cursor:pointer'; then
  pass 5 'nav 基础规则保留 cursor:pointer'
else
  fail 5 'nav 基础规则保留 cursor:pointer' '基础规则存在但没有 cursor:pointer'
fi

# --- [6] outline-offset 必须写在 outline 简写之后 -----------------------------
# outline 简写会把 outline-offset 重置为 0（CSS UI 4），顺序反了焦点环就贴边。
# 作用域不写死：焦点环可能落在 `aside nav .menu>li>button:focus-visible`（只覆盖导航项），
# 也可能收编成 `aside :is(button, a[href]):focus-visible`（连账号卡/收起按钮一起覆盖，
# 2026-12-06 01:07 那版构建就是后者）。两种形态都必须过，判据是「这条规则同时含
# outline 简写与 outline-offset，且选择器覆盖 button」，不是某一段固定文本。
FR=$(grep -E "(^|[^A-Za-z0-9_-])$SCOPE_RE[ >]" "$RULES" | grep ':focus-visible' | grep '\bbutton' \
     | grep -E 'outline:[0-9]' | grep 'outline-offset:' | head -1)
if [ -z "$FR" ]; then
  fail 6 '焦点环 outline-offset 在 outline 简写之后' "未找到同时含 outline 与 outline-offset 的 $SCOPE 按钮焦点环规则"
  note "作用域按「<容器> nav .menu」探测为 $SCOPE。若侧栏容器已改名（如 <aside>→<nav>），"
  note "请同步更新断言的作用域谓词，不要为了让闸门变绿去改实现（见文件头「已知形态绑定」）。"
else
  P1=$(printf '%s' "$FR" | grep -bo 'outline:[0-9]' | head -1 | cut -d: -f1)
  P2=$(printf '%s' "$FR" | grep -bo 'outline-offset:' | head -1 | cut -d: -f1)
  if [ -n "$P1" ] && [ -n "$P2" ] && [ "$P2" -gt "$P1" ]; then
    pass 6 '焦点环 outline-offset 在 outline 简写之后'
  else
    fail 6 '焦点环 outline-offset 在 outline 简写之后' "outline@${P1:-无} offset@${P2:-无}"
  fi
fi

# --- [7] 悬停/聚焦背景 alpha 钉死 0.1 -----------------------------------------
# 钉值而不是「断言不是实色」：step 3 被回滚、或有人顺手把比例改成 .06/.14，
# 构建期就该红，不用等人肉眼发现侧栏变淡。
AG=$(printf '%s' "$CH" | grep -o 'background-color:[^;}]*' | head -1 | alpha_of)
if [ -n "$AG" ] && ge "$AG" 0.0999 && lt "$AG" 0.1001; then
  pass 7 'nav hover/focus 背景 alpha === 0.1'
else
  fail 7 'nav hover/focus 背景 alpha === 0.1' "实际 ${AG:-?}"
fi

# --- [8] 焦点底色依赖 daisyUI 组未被删 ----------------------------------------
# A 块自己只给 outline，**focus 的底色来自 daisyUI 那条 @supports 组**。
# 若 step 3 再次把该组整块删掉，键盘用户会得到「有环无底」，鼠标用户却正常。
MF=$(grep -F '.menu' "$RULES" | grep ':focus-visible' | grep 'background-color:rgba' | head -1)
if [ -z "$MF" ]; then
  fail 8 '.menu :focus-visible 组保留 0.1 半透明底' '未找到（step 3 可能又把整块删了）'
else
  AM=$(printf '%s' "$MF" | grep -o 'background-color:[^;}]*' | head -1 | alpha_of)
  if [ -n "$AM" ] && ge "$AM" 0.0999 && lt "$AM" 0.1001; then
    pass 8 '.menu :focus-visible 组保留 0.1 半透明底'
  else
    fail 8 '.menu :focus-visible 组保留 0.1 半透明底' "alpha ${AM:-?}"
  fi
fi

# --- [9] .btn-ghost 不得是实色 ------------------------------------------------
GH=$(grep -F '.btn-ghost{' "$RULES" | head -1)
if [ -z "$GH" ]; then
  fail 9 '.btn-ghost 保持透明底' '未找到 .btn-ghost 规则'
elif printf '%s' "$GH" | grep -q -- '--btn-bg:#0000' \
   && ! printf '%s' "$GH" | grep -q 'background-color:var(--color-'; then
  pass 9 '.btn-ghost 保持透明底'
else
  fail 9 '.btn-ghost 保持透明底' "退化为实色: ${GH:0:100}"
fi

# --- [10] .btn 禁用态文字 alpha ≥ 0.6 ----------------------------------------
# 不能用 `color:rgba\(` 这种「存在即通过」的写法 —— 产物里禁用态本来就是
# color:rgba(..., 0.2)，任何只匹配 `color:rgba(` 的断言都会在缺陷仍在时打 PASS。
# 必须把 alpha 取出来比数值。取**最后一条**：styles.css 的覆盖在产物里排在 daisyUI
# 之后，且无层规则压过分层规则，最后一条即赢家。
DIS=$(grep -F 'aria-disabled=true])' "$RULES" | grep 'color:rgba')
if [ -z "$DIS" ]; then
  fail 10 '.btn 禁用态文字 alpha ≥ 0.6' '未找到禁用态 color 声明'
else
  AD=$(printf '%s\n' "$DIS" | while IFS= read -r l; do
         printf '%s' "$l" | grep -o 'color:rgba([^;}]*' | tail -1 | alpha_of; echo; done \
       | grep . | tail -1)
  if [ -n "$AD" ] && ge "$AD" 0.6; then
    pass 10 '.btn 禁用态文字 alpha ≥ 0.6'
  else
    fail 10 '.btn 禁用态文字 alpha ≥ 0.6' "实际 ${AD:-?}（对比度 dark 1.86:1 / light 1.52:1，需补覆盖）"
  fi
fi

# --- [11] 侧栏内非导航控件也要有焦点环 ---------------------------------------
# 侧栏除 5 个导航项外还有账号卡（<button class="card">）与「收起菜单」（btn btn-ghost）。
# 产物里带 :focus-visible 的组件只有 range/vc/menu/select/checkbox/radio/rating/
# breadcrumbs/link/diff/tabs-box>.tab —— .btn 与 .card 都不在其中，键盘 Tab 到这里
# 就是「看不见的焦点」。必须有 aside 级兜底（且不能只靠 nav 那条）。
# 【必要但非充分】本断言证明的是「存在一条不含 .menu、作用域为 SCOPE 的焦点环规则」，
# 但它无法静态证明该规则确实匹配 .card 与 .btn-ghost —— 那需要拿选择器对着真实 DOM 求值，
# 构建期没有 DOM。`aside :focus-visible`（漏掉 button/a[href]）这种写法仍会 PASS；
# 而"看选择器文本猜匹配范围"的更严判据只是近似：要求 `:is()` 同时含 button 与 a[href]
# 会误杀等价写法（`aside button:focus-visible, aside a[href]:focus-visible`），属于
# 「看起来更严、实际没更严」。要消除这个残余，需要一次浏览器冒烟（jsdom/Playwright），
# 属下一轮议题。本轮已经为"看起来更严"付过两次代价（严格版 [13]、写死 aside）。
#
# 候选规则的选择器**不得含 .menu**：只覆盖导航项的规则必然带 .menu，而 [11] 要证明的是
# 账号卡(.card)与收起按钮(.btn-ghost)有环，两者都不在 .menu 内。不加这条会有两个口子：
# (a) 有人把通用环改窄成 `aside nav .menu>li>button:focus-visible` → 仍被当成"有通用环"；
# (b) 靠在别的 <aside> 里写环规则就能把 [11] 弄绿（<aside> 全应用 5 处，只有 1 处是侧栏）。
GEN=$(grep -E "(^|[^A-Za-z0-9_-])$SCOPE_RE[ >]" "$RULES" | grep ':focus-visible' | grep -v '\.menu')
if printf '%s' "$GEN" | grep -Eq '(\bbutton\b|a\[href\])'; then
  pass 11 '侧栏内非导航控件有焦点环'
else
  fail 11 '侧栏内非导航控件有焦点环' "缺一条作用域为 $SCOPE、含 :focus-visible、覆盖 button 或 a[href] 的规则（只覆盖 .menu 的规则不算；子代/无空格/:where() 等等价写法都认）"
  note "作用域锚定「$SCOPE」字面量。若侧栏容器已改名，请同步更新断言的作用域谓词，"
  note "不要为了让闸门变绿去改实现（见文件头「已知形态绑定」）。"
fi

# --- [12] 角标 light 墨色 remap 必须限定作用域 ---------------------------------
# 「下载中」角标是全站唯一 soft 徽标实例。--badge-color 同时驱动 color 和底色基色，
# 所以要改墨色只能改它；而 light 的浅金墨在 8% 金 tint 上只有 4.44:1，必须 remap 到
# #8a4d00（light 6.02:1）。致命细节：remap 若不加 .light / [data-theme=light] 前缀，
# dark 主题会被一起改掉 —— #8a4d00 配 dark 的金 tint 只有 2.15:1，比不改更糟。
BM=$(grep -F -- '--badge-color:#8a4d00' "$RULES")
if [ -z "$BM" ]; then
  fail 12 'badge light 墨色 remap 且限定 light 作用域' '未找到 --badge-color:#8a4d00'
else
  # 必须逐个选择器检查：只要选择器列表里**有一个**不带 light 前缀，dark 就会被改掉。
  # （早期写法 `grep -E '[data-theme=light]…badge'` 只要命中一个带前缀的就放行，
  #   于是 `.badge-warning.badge-soft,[data-theme=light] …` 这种半作用域的写法能蒙过去。
  #   这个漏洞是 --self-test 的 m6 变异体抓出来的。）
  SELS=$(printf '%s' "$BM" | sed 's/{.*$//')
  UNS=$(printf '%s\n' "$SELS" | tr ',' '\n' | sed 's/^[[:space:]]*//; s/[[:space:]]*$//' \
        | grep -v '^$' | grep -vE '(^|[[:space:]])\.light[[:space:]]|\[data-theme="?light"?\]')
  if [ -z "$UNS" ]; then
    pass 12 'badge light 墨色 remap 且限定 light 作用域'
  else
    fail 12 'badge light 墨色 remap 且限定 light 作用域' "未带 light 前缀的选择器: $(printf '%s' "$UNS" | tr '\n' ' ')"
  fi
fi

# --- [13] 焦点环规则必须无层 ------------------------------------------------
# 判据见文件头。不用正则判层：单趟扫描做括号配对，求出每个 @layer 块的区间。
LAYER_AWK='
{
  # 一次扫描收集所有花括号位置，再用栈求配对。
  # 不要用 /[^{}]*\{[^}]*\}/ 之类的正则去"抓规则"：它遇到任何块都会把外层包装整个吃掉，
  # 于是**嵌套在 @layer / @supports 里的规则永远看不见**，而那恰恰是本断言唯一要抓的情形
  # （实测：正则版在 @layer 变异体上假绿，结构性版本才判红）。这也是本轮"断后果也要断得
  # 到"的一个教训 —— 判据对了，取数方式错了，照样漏。
  S = $0; L = length(S); nb = 0
  for (k = 1; k <= L; k++) { c = substr(S, k, 1); if (c == "{" || c == "}") { nb++; BP[nb] = k; BC[nb] = c } }
  sp = 0
  for (i = 1; i <= nb; i++) {
    if (BC[i] == "{") { sp++; ST[sp] = i }
    else if (sp > 0) { M[ST[sp]] = i; sp-- }
  }
  # 层区间：头部含 @layer 的块，到它的配对 } 为止（支持嵌套，因为按配对求）
  nl = 0
  for (i = 1; i <= nb; i++) {
    if (BC[i] != "{") continue
    hs = (i > 1 ? BP[i-1] + 1 : 1)
    hdr = substr(S, hs, BP[i] - hs)
    if (hdr ~ /@layer/ && M[i] > 0) { nl++; LS[nl] = BP[i]; LE[nl] = BP[M[i]] }
  }
  # 候选：任意深度、**某个选择器段以 <SCOPE> 起头**（后跟空格、> 或 :）+ :focus-visible、
  # 体内含 outline:。判「段首」而不是整串包含，是为了两件事：
  #   · `aside>:is(…)`（压缩后无空格）、`aside :where(…)`（降特异性）都不该假红；
  #   · `nav.navbar aside` 这种「aside 在中间」的不算我们的作用域。
  # 容器名含 `.`/`[`，所以不用正则，用 substr 逐字比较（sc 由 shell -v 传入）。
  for (i = 1; i <= nb; i++) {
    if (BC[i] != "{") continue
    hs = (i > 1 ? BP[i-1] + 1 : 1)
    hdr = substr(S, hs, BP[i] - hs)
    if (hdr !~ /:focus-visible/) continue
    ok = 0
    nseg = split(hdr, SEG, ",")
    for (g = 1; g <= nseg; g++) {
      t = SEG[g]; sub(/^[[:space:]]+/, "", t); sub(/[[:space:]]+$/, "", t)
      if (substr(t, 1, length(sc)) != sc) continue
      nc = substr(t, length(sc) + 1, 1)
      if (nc == "" || nc == " " || nc == ">" || nc == ":") { ok = 1; break }
    }
    if (ok == 0) continue
    if (M[i] == 0) continue
    body = substr(S, BP[i] + 1, BP[M[i]] - BP[i] - 1)
    if (body !~ /outline:/) continue
    inl = 0
    for (j = 1; j <= nl; j++) if (BP[i] >= LS[j] && BP[i] <= LE[j]) inl = 1
    h = hdr; gsub(/[[:space:]]+/, " ", h)
    printf "%d\t%d\t%s\n", hs, inl, substr(h, 1, 110)
  }
}'
FOCUS=$(awk -v sc="$SCOPE" "$LAYER_AWK" "$CSS")
NFOCUS=$(printf '%s\n' "$FOCUS" | grep -c . )
INLAYER=$(printf '%s\n' "$FOCUS" | awk -F'\t' '$2 == 1')
OUTLAYER=$(printf '%s\n' "$FOCUS" | awk -F'\t' '$2 == 0')
if [ "$NFOCUS" -eq 0 ]; then
  fail 13 '焦点环规则必须无层' "未找到含 $SCOPE + :focus-visible + outline: 的规则（环没了，谈不到层归属）"
  note "若侧栏容器已改名，先完成改名并同步更新断言的作用域谓词；不要为了让闸门变绿去改实现。"
elif [ -z "$OUTLAYER" ]; then
  fail 13 '焦点环规则必须无层' "满足语义的焦点环规则全部落在 @layer 内（层外 0 条）→ 5 个导航项无焦点环、账号卡与收起按钮正常，Tab 一遍看不出异常"
  note "违规规则：$(printf '%s' "$INLAYER" | cut -f3 | head -1)"
  note "层序 > 特异性 > 源序：本规则 (0,2,2) < daisyUI .menu …:focus-visible (0,4,0)，进层即必输"
  note "作用域锚定「$SCOPE」字面量；若容器已改名请更新谓词，不要为此改实现。"
else
  pass 13 '焦点环规则必须无层'
  note "共 $(printf '%s\n' "$OUTLAYER" | grep -c .) 条层外生效：$(printf '%s\n' "$OUTLAYER" | cut -f3 | head -1)"
  if [ -n "$INLAYER" ]; then
    # 不判失败（层外那条永远赢），但要把「有人正在挪」的信号留下来。
    note "INFO: 另有 $(printf '%s\n' "$INLAYER" | grep -c .) 条同类规则位于 @layer 内 —— 当前不影响渲染（无层压过层内），但若是搬移的开始请复查"
  fi
fi

echo
assert_stable
if [ "$FAILS" -eq 0 ]; then
  echo "== GATE PASS ==   exit=0  (产物 md5=${MD5_START})"
  exit 0
fi
echo "== GATE FAIL ==   $FAILS 项失败，exit=$FAILS"
echo "提示：改完 src/styles.css 后需要重新构建，闸门检的是产物不是源码。"
exit "$FAILS"
