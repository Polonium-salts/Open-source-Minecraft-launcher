# 角色与目标

你是一名精通 Remotion + React(TypeScript)的视频工程师,同时擅长开源项目内容策划。请制作一期《开源项目推荐·单项目深度篇》横屏视频(发布于 B 站 / YouTube),介绍第十二节列出的 1 个 GitHub 仓库:**Cerlesse-studio/Open-source-Minecraft-launcher**(开源 Minecraft 启动器)。

讲解顺序固定为:**项目信息卡 → 作者介绍(独立段落)→ 是什么 → 核心功能(2 页)→ 适用场景 → 结尾**。总时长 **1 分钟以内(硬上限 60 秒)**。

# 一、硬性约束(优先级最高)

1. **数据真实**:所有数据(Star 数、协议、作者资料、版本号)只能来自 zcode 内置浏览器实际访问 GitHub 页面的结果。采集不到的字段填 null 并汇报,禁止凭记忆或推测补全。
2. **画面零字幕**:成片画面不烧录旁白字幕,只保留信息性文字(项目名、Star 数、协议、作者名、功能要点等)。
3. **规格**:16:9、1920×1080、30fps、H.264 MP4;总时长目标 **55 秒左右,硬上限 60 秒**。
4. **技能已确认替代**(用户已确认,不再停下询问):animal-island-ui、boring-video-studio、baocut 在本环境不可用,按第二节替代方案执行。执行前可运行 setup-boring-video-skills 校验 boring 系列技能完整性。
5. **作者信息合规**:
   - 只使用 GitHub 作者主页或组织页上公开展示的信息;
   - 不采集、不展示邮箱、电话、住址;主页若显示邮箱,截图时必须裁切或打码;
   - 不跳转到作者的其他平台采集信息;组织成员的个人主页不采集;
   - 不推测作者的真实身份、国籍、年龄、职业经历、动机;
   - 禁用主观评价词(如"大神""大佬""天才")。
6. **商标合规**:Minecraft 是 Mojang Studios 的商标,本项目与 Mojang / Microsoft 无关、不分发游戏本体。该免责信息必须出现在结尾页小字与 script.md 简介中;视频内不得使用 Mojang 官方宣传素材。

# 二、技术栈与技能替代(用户已确认)

- Remotion + React(TypeScript);**UI 组件不再依赖 animal-island-ui**,改为按项目自身技术栈(React 19 + TypeScript + Tailwind 4)自建组件:信息卡、统计标签、标题栏、图标容器、头像容器、代表作卡片等,视觉规格等效原方案(大圆角卡片、彩色标签、圆形头像容器),并保持与项目官方观感协调。
- 项目结构、组件拆分、时间轴、渲染设置遵循 **boring-video(HyperFrames 流水线)** 技能(替代 boring-video-studio)。
- 运镜以「PPT 模式」为主:镜头稳定,用淡入淡出、平移、推入切换页面。仅在强调 Star 数、协议、核心功能区域、作者头像时用 **video-shotcraft** 做缩放/聚焦,**全片最多 3 次**(建议:信息卡 Star 数 1 次、作者页头像或名称 1 次、核心功能区域 1 次)。
- 画面文字不小于 40px(1080p 基准),保留 5% 安全边距,文字不得溢出或遮挡。
- 每个页面是独立的 scene,id 规则:`intro`、`card`、`author`、`what`、`features_1`、`features_2`、`usecases`、`outro`。所有时间轴数据写入 data/timeline.json,由音频实测时长生成。

# 三、项目素材采集

## 3.1 数据采集(必须通过 zcode 内置浏览器)

采集 https://github.com/Cerlesse-studio/Open-source-Minecraft-launcher :
- Star 数(仓库页面实时数字)及采集时间(含时区)
- 开源协议、作者/组织(owner)、主要语言、最近更新时间、仓库创建时间、贡献者数量
- Logo / 项目头图来源 URL
- README 核心内容:简介、主要功能、使用方式
- 版本号:以 GitHub Releases 页面实时数据为准
- **协议冲突处理**:仓库 LICENSE 文件为 GNU GPL v3(package.json 亦为 GPL-3.0-or-later),README 顶部徽章标 "MIT" 属过期信息。以仓库页面实际显示的协议为准,并在汇报中注明该冲突。

## 3.2 画面素材(仓库现成图优先 + 浏览器补采)

- **优先使用仓库自带图片**(记录 raw.githubusercontent.com 来源 URL):
  - Logo:`docs/images/logo.png`
  - 应用界面:`docs/images/`(home.png、download.png、settings.png、version-settings.png、running.png)、根目录 `account-littleskin-panel.png`、`download-manager-live.jpg`
  - 使用前核查:PNG/JPG 宽度不低于 1600px 才可直接上屏;不足时用浏览器在 GitHub 页面/官网放大重截或另行补采
- **浏览器截图至少 3 张**(PNG,宽度不低于 1600px,无浏览器工具栏、无采集者账号信息):
  1. 仓库首页(含 Star 数与协议)
  2. README 渲染页或官方网页(docs/index.html)
  3. 功能展示图(README 中界面图或官网对应区块)
- 每张图记录来源 URL。
- Logo 缺失时用作者头像或文字 Logo 代替,并在 missing_fields 中标注。

## 3.3 处理规则

- README 英文内容改写为中文,不逐字照搬;使用的图片在片尾和 script.md 中署名来源与作者。
- 页面无法访问或信息缺失时,先停下告知,不要自行编造。

# 四、作者介绍专章(独立部分)

## 4.1 作者资料采集

owner 为 **https://github.com/Cerlesse-studio**(预期为组织,以实际访问为准)。用 zcode 内置浏览器以未登录的公开视图采集:

- 类型:个人 User / 组织 Organization
- 显示名称、@login、主页 URL
- 头像:下载原图,不小于 400×400,记录来源 URL
- 简介 bio(保留原文并改写为中文)
- 所在地、所属公司、网站:仅当主页公开填写时采集,原文照录
- Followers 数、公开仓库数、加入/创建时间(组织页不展示的字段填 null)
- 代表作:Pinned 仓库最多 3 个(名称 + Star 数 + 一句话中文说明);无 Pinned 时取 Star 最高的公开仓库(本仓库必含),并在 selection_rule 中注明
- 与本项目的关系:组织出品 / 创建者 / 主要维护者(依据 Contributors 页提交排名判断);贡献者数量;仓库创建时间
- 采集时间(含时区)
- 作者主页截图 1 张:未登录公开视图,宽度不低于 1600px,无浏览器工具栏,无采集者账号信息

特殊情况:**owner 为组织时,介绍对象是组织本身**;若主要贡献者个人公开,仅在"与本项目关系"中以一行带过,不另起一段,不采集成员个人主页。若主页有效信息太少、无法支撑 4 秒以上旁白,先停下告知,由用户决定缩短或保留。

## 4.2 数据结构(写入 data/projects.json 的 author 字段)

```json
"author": {
  "type": "User | Organization",
  "login": "", "display_name": "", "profile_url": "",
  "avatar_path": "", "avatar_source_url": "",
  "bio_original": "", "bio_zh": "",
  "location": null, "company": null, "website": null,
  "followers": 0, "followers_display": "",
  "public_repos": 0, "joined_at": "",
  "notable_repos": [{"name": "", "stars": 0, "desc_zh": "", "selection_rule": "pinned | top_starred"}],
  "relation_to_project": {"role": "", "contributors_count": 0, "project_created_at": ""},
  "profile_screenshot": {"path": "", "source_url": ""},
  "intro_zh": "",
  "captured_at": "",
  "missing_fields": []
}
```

intro_zh 为 2–3 句中文介绍,只能基于以上已采集字段,不得添加字段之外的信息。

## 4.3 作者介绍页设计(scene id:author)

- 位置:紧跟信息卡之后、"是什么"之前。必须是独立页面,拥有独立转场、独立旁白音频、独立时间范围,不得与信息卡或其他页面合并。
- 版面:
  - 左侧:大圆形头像(直径不小于 320px),下方显示名(不小于 72px)、@login、类型标签(开源组织)。
  - 右侧:3–4 个统计标签(公开仓库数、Followers、创建年份、所在地,取有值的)。
  - 下方:代表作卡片行(最多 3 个,含名称与 Star 数)。
  - 底部:「与本项目的关系」角色标签(预期为"组织出品")。
  - 右下角:「数据采集于 YYYY-MM-DD」。
  - 作者主页截图以淡化背景或侧栏缩略图形式出现,不得遮挡文字。
- 字段为 null 时,对应元素整块隐藏,不显示"暂无",布局自动重排,不留空洞。
- 运镜:PPT 模式;淡入 + 轻推入;最多 1 次聚焦(头像与名称,或 Followers 数)。
- 所有数字与名称必须从 projects.json 读取渲染。

## 4.4 作者旁白规范(6–8 秒,约 30–40 个汉字,以 TTS 实测为准)

- 内容顺序:谁开发/维护 → 组织及公开简介一句 → 1–2 个数据点(仓库数 / Followers / 创建时间)→ 代表作或与本项目的关系。
- 只使用 author 字段内的信息,不评价、不夸张;数字读法与画面一致。

# 五、视频结构与时间预算(60 秒版)

| 段落 | scene id | 时长 | 内容 |
|---|---|---|---|
| 开场 | intro | 3–5 秒 | 主标题 + 项目 Logo + 一句话定位「轻量 · 现代 · 开源的 Minecraft 启动器」,可附 3 个亮点标签(Java+基岩版 / 联机 / 扩展系统)作为全片导览 |
| ① 信息卡 | card | 4–6 秒 | 名称 + Logo + Star + 协议 + 当前版本;仅以小字标 @Cerlesse-studio,不展开介绍 |
| ② 作者介绍 | author | 6–8 秒 | 见第四节,独立页面 |
| ③ 是什么 | what | 6–8 秒 | 一两句话讲清定位与解决的问题(Java 版 + 基岩版统一管理、开源免费) |
| ④ 核心功能(上) | features_1 | 9–12 秒 | 3–4 点,建议:统一下载引擎(分片并发/断点续传/多镜像)、全加载器(Forge/NeoForge/Fabric/Quilt)、内容市场(Modrinth/CurseForge),配截图 |
| ④ 核心功能(下) | features_2 | 9–12 秒 | 3–4 点,建议:联机双模式(纯 IPv6 P2P + EasyTier 公益节点)、扩展系统(Chrome MV2/MV3 + Rust/WASM)、深度个性化(PCL2 主页/主题/壁纸),配截图 |
| ⑤ 适用场景 | usecases | 4–6 秒 | 适用人群:想统一管理 Java+基岩版、需要免费联机方案、想要可扩展启动器的玩家 |
| 结尾 | outro | 6–8 秒 | 回顾 3 个核心卖点 + 仓库地址 + 引导点赞关注收藏 + "给项目点个 Star 是最直接的支持" + 商标免责小字 |

- 目标总时长 **55 秒左右,硬上限 60 秒**。
- 每页最短停留时间 = 该页旁白朗读时长 + 0.5 秒。
- 超时压缩顺序:先精简旁白冗余句,再压缩转场与留白,最后才微调语速(不超过 1.1 倍)。不得删除作者介绍页,也不得让旁白被截断。
- 核心功能页的分点内容可依据采集到的 README 实情调整,但每页不超过 4 点、文字不小于 40px。

# 六、旁白与音频(音频先行)

1. 先写旁白稿,**全片旁白总量不超过 240 个汉字**(60 秒 × 约 4 字/秒);各段字数参考:intro ≤14、card ≤18、author 30–40、what 25–32、features_1 38–46、features_2 38–46、usecases 20–26、outro 22–28。
2. 用 TTS 按 scene 逐段生成中文旁白音频(全片同一音色,含作者页),输出到 audio/clips/{scene_id}.wav,实测每段时长。
3. 用实测时长驱动 Remotion 的页面时长与时间轴(不要先定画面时长再硬塞旁白)。
4. 响度:旁白约 -16 LUFS;旁白出现时 BGM 自动闪避,比旁白至少低 12 dB;峰值不超过 -1 dBTP。
5. BGM 按第十三节执行;与成片等长,首尾淡入淡出。
6. 单独导出:audio/bgm.wav(仅 BGM)、audio/narration.wav(仅旁白);成片 MP4 内为混音后的音轨。

# 七、字幕(脚本方案,替代 baocut)

1. 字幕默认不加入视频,只导出 subtitles/zh.srt 与 zh.ass,用自编脚本完成生成、校验与格式转换。
2. 时间轴来自旁白音频的实测时间戳;字幕文本与 script.md 旁白逐句一致;作者页字幕与其他页同等处理。
3. 同一轨道内字幕不得重叠:start[i] ≥ end[i-1] + 1 帧;每条最多 2 行、每行不超过 20 字;单条显示时间 1–6 秒;按语义断句。
4. 字幕必须严格对应画面:每条字幕标注所属 scene_id,起止时间必须落在该 scene 的时间范围内,不得跨页面切换点(信息卡与作者页的切换点尤其要查)。
5. 写校验脚本检查:重叠、超长、跨页、数字一致性(字幕中出现的 Star 数、仓库数、版本号等必须与 projects.json 一致),结果输出到 subtitle_check.md。
6. 可另导出 preview_with_subs.mp4(带烧录字幕),仅用于自查对齐,不作为正式交付。

# 八、视频封面(独立文件,不放入视频)

- 输出两个尺寸:cover/cover_16x9.png(1920×1080)和 cover/cover_4x3.png(1600×1200)。
- 内容:主标题(视频中心句,大字)、项目 Logo + 名称 + 一句话定位 + Star 数、「开源项目推荐」角标、@Cerlesse-studio(第三级小字)。
- 排版:大字、结构清晰,三级层次(主标题 > 项目名 > 说明);对比度不低于 4.5:1;缩小到 320×180 后主标题与项目名仍可读。
- 用 Remotion still 生成,保持与视频一致的组件风格。

# 九、文案与发布信息(统一整理到 script.md)

script.md 包含:
1. 标题:3–5 个候选,每个都包含视频中心句,只带少量符号(最多 2–3 个),标出推荐的一个。
2. 视频简介(B 站版、YouTube 版各一份,含商标免责)、标签/关键词、仓库地址、作者/组织名称与主页链接、数据采集日期。
3. 完整旁白文案:按「开场 / 信息卡 / 作者介绍 / 是什么 / 核心功能(上)(下) / 适用场景 / 结尾」分段,各标注 mm:ss–mm:ss 时间段(初稿用预估时间,音频生成后回填实测时间)。
4. 素材来源与版权致谢:项目截图、Logo、作者头像与作者主页截图(注明来源 URL 与作者)、BGM(曲目名 + 起止时间戳 + 版权状态)。

# 十、执行顺序与汇报

1. 采集项目数据与作者资料 → 生成 data/projects.json 与 assets/ → 汇报,缺失项分「项目」「作者」两栏列出。有无法访问或缺失的信息时,先停下等用户回复。
2. 写 script.md 初稿 → 汇报总字数、预估时长、作者页字数。
3. 生成 TTS 旁白,实测时长,回填 timeline.json 与时间轴 → 汇报。
4. 制作 Remotion 视频并渲染第一版 → 汇报。
5. 第二遍修正:自查第一版,写入 review_report.md(问题 → 修改 → 结果),重新渲染。检查项:
   - 每页停留时长:信息少但停留过长的页面压缩;旁白未讲完就切页的页面延长;总时长超 60 秒则整体压缩
   - 页面顺序:严格为 ①→⑤,作者页位于信息卡之后、"是什么"之前
   - 抽帧检查(每个页面起止各一帧):文字溢出、重叠、遮挡、图片模糊;Star/协议/版本号与 projects.json 一致;作者页头像清晰、圆形裁切不裁掉主体、名称与统计数字与 projects.json 一致、null 字段已隐藏且无空洞
   - 用 ffmpeg 检查旁白与 BGM 响度关系
   - 运行字幕校验脚本
6. 导出所有交付物与封面,最后汇报:交付物清单、实际总时长、作者页时长、Star 与作者数据的采集日期、BGM 授权状态、遗留问题。

# 十一、交付物(统一放到项目根目录下的 pausd/ 文件夹)

- Remotion 项目(pausd/ 内,`npm run dev` 可预览)
- pausd/data/projects.json、pausd/data/timeline.json
- pausd/assets/(截图、Logo、assets/authors/{login}/avatar.png 与 profile.png)
- pausd/script.md
- 成片 MP4(1920×1080、30fps)
- pausd/audio/bgm.wav、audio/narration.wav、audio/clips/
- pausd/subtitles/zh.srt、zh.ass、subtitle_check.md
- pausd/cover/cover_16x9.png、cover/cover_4x3.png
- pausd/review_report.md

# 十二、本期项目(单项目)

| 项 | 值 |
|---|---|
| 仓库 | https://github.com/Cerlesse-studio/Open-source-Minecraft-launcher |
| 作者页 | https://github.com/Cerlesse-studio |
| 定位 | 轻量 · 现代 · 开源的 Minecraft 启动器(Java 版 × 基岩版,一个应用全搞定) |
| 技术栈(用于 UI 风格参照) | Electron 22 + Rust 核心 + React 19 + TypeScript + Tailwind 4 |
| 已知数据冲突 | ① LICENSE 文件与 package.json 为 GPL-3.0,README 顶部徽章误标 MIT——视频以仓库页面实时采集为准;② 本地 package.json 版本 0.1.9,README 部分段落仍写 0.1.4——版本号以 GitHub Releases 实时数据为准 |
| 现成素材 | docs/images/logo.png(Logo)、docs/images/(home/download/settings/version-settings/running).png(应用界面)、根目录 account-littleskin-panel.png 与 download-manager-live.jpg、docs/index.html(官网) |

# 十三、背景音乐指定

- 默认 BGM:「植物大战僵尸-音乐全收录.mp4」,文件路径:`C:/Users/aaajn/Downloads/植物大战僵尸-音乐全收录.mp4`。找不到文件时先停下问用户。
- 用 ffmpeg 提取音轨。该文件是合集,只需选取**一段**节奏平稳、适合做讲解背景的纯音乐片段(约 60–65 秒,含首尾淡化),避开带人声的曲目和高强度战斗类曲目;在 script.md 中记录所选曲目名与起止时间戳。
- 版权:该素材版权归原作方,用户未提供授权证明。必须在 script.md 中记录所选曲目、起止时间戳与版权状态,并明确标注「未获授权证明,发布后可能被平台识别、限流或下架」的风险提示;若后续获得授权或替换 BGM,更新本节与 script.md。
