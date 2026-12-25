<div align="center">

<img src="docs/images/logo.png" alt="Open-source-Minecraft-launcher" width="112" height="112" />

# Open-source-Minecraft-launcher

使用 [Cerl UI](https://github.com/Cerlesse-studio/Cerl-UI) 的开源 Minecraft 启动器，支持 Java 版与基岩版管理、模组下载和多人联机。

<p>
  <a href="https://github.com/Polonium-salts/Open-source-Minecraft-launcher/releases"><img alt="Version" src="https://img.shields.io/badge/version-index%200.2.4-2EA043?style=for-the-badge" /></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-GPL--3.0-3DA639?style=for-the-badge" /></a>
  <a href="https://github.com/Polonium-salts/Open-source-Minecraft-launcher/stargazers"><img alt="Stars" src="https://img.shields.io/github/stars/Polonium-salts/Open-source-Minecraft-launcher?style=for-the-badge&color=F5B400" /></a>
</p>

<p>
  <img alt="Electron" src="https://img.shields.io/badge/Electron-22-47848F?style=flat-square&logo=electron&logoColor=white" />
  <img alt="Rust" src="https://img.shields.io/badge/Rust-2024-000000?style=flat-square&logo=rust&logoColor=white" />
  <img alt="Astro" src="https://img.shields.io/badge/Astro-7-FF5D01?style=flat-square&logo=astro&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" />
  <img alt="Cordis" src="https://img.shields.io/badge/Cordis-3-5546FF?style=flat-square" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Tailwind" src="https://img.shields.io/badge/Tailwind-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" />
  <img alt="CerlUI" src="https://img.shields.io/badge/CerlUI-1.3.0-6750a4?style=flat-square" />
</p>

<p>
  <img alt="Windows" src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D6?style=flat-square&logo=windows&logoColor=white" />
  <img alt="macOS" src="https://img.shields.io/badge/macOS-Java%20版-000000?style=flat-square&logo=apple&logoColor=white" />
  <img alt="Linux" src="https://img.shields.io/badge/Linux-Java%20%2B%20BDS-FCC624?style=flat-square&logo=linux&logoColor=black" />
</p>

[✨ 特性](#-特性) · [🖼️ 预览](#️-预览) · [🚀 快速开始](#-快速开始) · [🧩 扩展](#-扩展系统) · [🌐 联机](#-联机网络) · [🏗️ 架构](#️-架构) · [❓ FAQ](#-faq) · [🤝 贡献](#-贡献)

</div>

---

## 🖼️ 预览

![深色主页，左侧可收缩菜单，中间是更新新闻，右侧可切换账户与游戏版本](docs/images/home.png)

以下截图来自 **0.2.2 与 0.2.3 预览模式**，使用示例账户和实例。点击图片查看原图。

<table>
  <tr>
    <td width="50%" valign="top"><a href="docs/images/versions.png"><img src="docs/images/versions.png" alt="版本选择，按版本、分类和收藏筛选本地实例" /></a><br /><b>版本选择</b> · 按版本、分类和收藏筛选本地实例</td>
    <td width="50%" valign="top"><a href="docs/images/download.png"><img src="docs/images/download.png" alt="下载中心，选择 Java 版、基岩版或内容市场" /></a><br /><b>下载中心</b> · 选择 Java 版、基岩版或内容市场</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><a href="docs/images/dependencies.png"><img src="docs/images/dependencies.png" alt="模组依赖，从 Iris Shaders 构建跳转到 Sodium" /></a><br /><b>模组依赖</b> · 从 Iris Shaders 构建跳转到 Sodium</td>
    <td width="50%" valign="top"><a href="docs/images/version-settings.png"><img src="docs/images/version-settings.png" alt="实例模组管理，导入、搜索、启用或禁用模组" /></a><br /><b>实例模组管理</b> · 导入、搜索、启用或禁用模组</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><a href="docs/images/settings.png"><img src="docs/images/settings.png" alt="个性化，选择浅色主题、配色和主页" /></a><br /><b>个性化</b> · 选择浅色主题、配色和主页</td>
    <td width="50%" valign="top"><a href="docs/images/running.png"><img src="docs/images/running.png" alt="运行状态，在主页查看运行状态和停止按钮" /></a><br /><b>运行状态</b> · 在主页查看运行状态和停止按钮</td>
  </tr>
</table>

## 0.2.4 更新

- **从房主直接克隆**。修复分层目录下无法接收游戏版本和模组的问题，补齐继承的客户端和相关依赖库。
- **并发传输**。最多同时传输 6 个文件，复用房间连接。再次克隆时跳过内容相同的文件。
- **查看克隆进度**。房间页显示文件名与已完成数量。同名文件内容不同时会覆盖，请先备份重要配置。

建议双方更新后，在房间资源中勾选「游戏版本」和「模组」，点击「克隆到本机」。详见 [0.2.4 更新记录与操作说明](docs/changelog-0.2.4.md)。

## 0.2.3 更新

- **一键安装前置模组**。选择构建后，启动器按目标实例的游戏版本和加载器解析依赖。必需项自动加入清单，可选项由你决定。
- **安装前检查**。识别已安装的相同文件，提示已停用的依赖、同名文件和版本冲突。下载失败时可以重试未完成项。
- **实例模组管理**。支持按名称或大小排序、按版本与加载器搜索、筛选重复启用的模组 ID，以及对当前搜索结果批量启停。

[完整更新记录](docs/changelog-0.2.3.md) · [开发路线图](docs/launcher-roadmap.md) · [三平台发布工作流](.github/workflows/release.yml)

### 如何安装带依赖的模组

1. 在「下载 → 模组 (Mods)」搜索模组，例如 Iris Shaders。
2. 打开项目，选择目标实例，展开对应游戏版本与加载器的构建分组。
3. 点击「下载」，核对目标实例、前置模组和总下载量。勾选需要的可选项，点击「确认安装」。依赖先安装，主模组最后安装。
4. 在「版本选择 → 版本设置 → 模组管理」查看安装结果。切换目录隔离模式后，已有模组仍保留在原目录。

![0.2.3 安装预览，Iris Shaders 和所需的 Sodium 将安装到同一个 Fabric 实例](docs/images/mod-install.png)

## ✨ 特性

<table>
  <tr>
    <td align="center" width="33%">🎮<br /><b>双版本统一</b><br /><sub>Java + 基岩版共用版本库</sub></td>
    <td align="center" width="33%">⚡<br /><b>高速下载</b><br /><sub>分片并发 · 断点续传 · 多镜像</sub></td>
    <td align="center" width="33%">🌐<br /><b>联机双模式</b><br /><sub>纯 IPv6 P2P · 公益节点中继</sub></td>
  </tr>
  <tr>
    <td align="center">🔐<br /><b>账户管理</b><br /><sub>微软 · LittleSkin · 离线账户</sub></td>
    <td align="center">🧩<br /><b>全加载器</b><br /><sub>Forge · NeoForge · Fabric · Quilt</sub></td>
    <td align="center">🛒<br /><b>内容市场</b><br /><sub>模组 · 光影 · 地图 · 整合包</sub></td>
  </tr>
  <tr>
    <td align="center">🧱<br /><b>扩展系统</b><br /><sub>Chrome MV2/MV3 · Rust/WASM</sub></td>
    <td align="center">🌍<br /><b>中英双语</b><br /><sub>界面即时切换</sub></td>
    <td align="center">⬆️<br /><b>自动更新</b><br /><sub>GitHub Releases · OTA</sub></td>
  </tr>
  <tr>
    <td align="center">☕<br /><b>Java 自动管理</b><br /><sub>缺失自动部署 Temurin</sub></td>
    <td align="center">🎨<br /><b>深度个性化</b><br /><sub>主题 · 壁纸 · PCL2 主页</sub></td>
    <td align="center">🖥️<br /><b>跨平台基岩版</b><br /><sub>Linux BDS · macOS MCPELauncher</sub></td>
  </tr>
</table>

<details>
<summary><b>📋 功能支持矩阵</b></summary>

| 功能 | Windows | macOS | Linux |
| :-- | :-: | :-: | :-: |
| Java 版启动 / 下载 | ✅ | ✅ | ✅ |
| 模组加载器（Forge / Fabric …） | ✅ | ✅ | ✅ |
| 微软正版登录 | ✅ | ✅ | ✅ |
| 远古版本（Classic / Alpha / Beta） | ✅ | ✅ | ✅ |
| 基岩版客户端（GDK / UWP / 商店） | ✅ | ❌ | ❌ |
| 基岩版 BDS 独立核心 | ✅ | ❌ | ✅ |
| MCPELauncher 客户端 | ❌ | ✅ | ✅ |
| LeviLamina / Amethyst | ✅ | ❌ | ❌ |
| EasyTier 联机（P2P / 公益节点） | ✅ | ⚠️ | ⚠️ |
| 扩展系统 | ✅ | ✅ | ✅ |
| 界面语言（中文 / English） | ✅ | ✅ | ✅ |
| 自动更新 | ✅ | ⚠️ | ⚠️ |

<sub>✅ 支持 · ⚠️ 已实现，未在真机完整回归 · ❌ 不支持。Linux BDS 对应 Mojang 官方 <code>bin-linux</code>（Ubuntu x86_64）；macOS 没有官方基岩版运行时，只接管系统已安装的 MCPELauncher 客户端；macOS 自动更新会打开 DMG，由用户完成安装。</sub>

</details>

## 🚀 快速开始

### 📦 下载安装

<a href="https://github.com/Polonium-salts/Open-source-Minecraft-launcher/releases"><img alt="Download" src="https://img.shields.io/badge/前往%20Releases%20下载-2EA043?style=for-the-badge&logo=github&logoColor=white" /></a>

| 系统 | GitHub Actions 生成的文件 |
| --- | --- |
| Windows x64 | Setup 安装程序或 portable 便携版，任选其一 |
| macOS Apple Silicon | DMG 安装映像和 ZIP 压缩包 |
| Linux x64 | AppImage，运行前需授予执行权限 |

> [!NOTE]
> 当前源码版本为 **index 0.2.4**（包清单版本 `0.2.4`）。GitHub Releases 的安装包可能滞后于仓库代码；以 Releases 页面实际提供的版本为准，或按下方方式从源码构建。
>
> Windows 10 / 11 无需安装 WebView2；Electron 自带 Chromium。暂不支持 Windows 7 / 8 / 8.1。
>
> macOS（Intel / Apple Silicon）与 Linux（x86_64 / aarch64）可运行 Java 版与 EasyTier 联机；Linux 还支持官方 BDS 服务端，macOS 支持已安装的 MCPELauncher 客户端。

### 🛠️ 源码构建

| 依赖 | 版本 |
| :-- | :-- |
| <img src="https://img.shields.io/badge/-Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white" /> | 推荐 Node.js 24（与 GitHub Actions 一致），最低 22.23.4 |
| <img src="https://img.shields.io/badge/-Rust-000000?style=flat-square&logo=rust&logoColor=white" /> | 1.85+（edition 2024） |
| Electron | 22（随项目安装，无需单独配置） |

```bash
git clone https://github.com/Polonium-salts/Open-source-Minecraft-launcher.git
cd Open-source-Minecraft-launcher
npm ci
npm run start            # 开发模式（Electron + Rust 核心）
```

一键打包安装包与 OTA 更新文件：

```bash
npm run package          # 当前平台：安装包 + OTA 元数据
npm run package:win      # Windows：NSIS + 免安装版
npm run package:mac      # macOS：DMG + ZIP
npm run package:linux    # Linux：AppImage
npm run package:ota      # 只重建 OTA 清单与校验文件
```

产物位于 `release/v<版本>/`，包含带版本号的安装包、`latest*.yml`、`latest.json` 与 `SHA256SUMS.txt`。将整个目录上传到同名 GitHub Release（如 `v0.2.4`）即可用于 OTA 更新。

> 安装包会内嵌 Rust 核心，macOS 打包还需要 Apple 工具链，因此 Windows / macOS / Linux 必须分别在对应系统上构建。`electron:build:*` 仍可用于本机快速打包；首次构建会编译全部 Rust 依赖，耗时会明显更长。

<details>
<summary><b>🧪 检查与测试</b></summary>

```bash
npm run build                                                        # 类型检查 + 前端构建
npm test                                                             # 前端、模组匹配、联机与 Electron 测试
cargo fmt    --manifest-path src-tauri/Cargo.toml -- --check         # 格式
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test   --manifest-path src-tauri/Cargo.toml                    # Rust 单元测试
cargo run    --manifest-path src-tauri/Cargo.toml --example smoke -- 1.8.9
```

</details>

### GitHub Actions 一键发布

[打开发布工作流](https://github.com/Polonium-salts/Open-source-Minecraft-launcher/actions/workflows/release.yml)

将工作流和完整源码提交到 GitHub 默认分支。在 **Actions → 一键打包与发布 → Run workflow** 选择待发布分支，保持“发布到 GitHub Releases”勾选并运行。取消勾选时仅生成可下载的构建产物。

- 标签自动取自 `package.json`，例如 `v0.2.4`。发布新版本前请同步 npm 和 Rust 版本及锁文件。也可直接推送同名版本标签触发发布。
- Windows x64 生成安装版和便携版，macOS Apple Silicon 生成 DMG 和 ZIP，Linux x64 生成 AppImage。三个平台成功后统一生成 OTA 清单和 SHA256SUMS.txt。
- 仅发布任务使用 GitHub 自动提供的写入令牌。仓库规则需允许 Actions 创建标签及 Release。已发布的同名版本不会被覆盖。上传中断时可重跑同一提交的失败任务续传草稿。
- 推送到 main、master 或向其提交 PR 仅构建。默认不提供平台代码签名或 macOS 公证。

## 🧩 扩展系统

扩展系统基于 **Cordis 微内核插件化架构**（`src/core/services/extensions.ts`），每个扩展运行在独立的 `ForkScope` 隔离作用域中；同时支持两种扩展格式，并安装到同一个目录：

- **启动器原生格式**：`manifest.json` + 可选 `background.js` + 可选 `plugin.wasm`（Rust/WASM 协处理器），可提供 `popup.html` 或独立标签页，并支持通过受控 `ctx.on` / `ctx.effect` 直接接入 Cordis 生命周期。
- **Chrome 扩展格式**：Manifest V2 / V3；读取 `action.default_popup` / `browser_action.default_popup`、`background.service_worker` / `background.scripts`、`_locales` 等字段，提供 `chrome.storage`、`chrome.runtime` 消息、`chrome.notifications` 与 `chrome.i18n` 常用子集。

支持安装 `.zip` / `.crx`、载入已解压目录、生成内置示例、启用 / 停用、导出 ZIP 与卸载；停用、重载或关闭开发者总开关时会自动 `dispose()` 对应 `ForkScope`，释放全部事件监听器与 WASM 实例。扩展控制台会记录后台脚本 `console` 输出、消息处理与 Rust 调用。

- 安装位置：`<游戏目录>/extensions/`（可在设置中查看当前游戏目录）。
- **安全边界**：扩展在启动器界面进程里执行 JavaScript，**不是浏览器级沙箱**；`.crx` 只剥离容器头，不校验 Chrome 签名链。请只安装可信来源的扩展。
- **兼容范围**：没有网页上下文，不支持 content script、tabs / windows、网络拦截与页面脚本注入；权限字段仅作展示。
- 完整开发指南与 API 对照：[docs/extensions.md](docs/extensions.md)。

## 🌐 联机网络

联机以内置 [EasyTier](https://easytier.cn) v2.6.4 为内核，提供两种路径：

### 纯 IPv6 P2P（默认）

- 房主分享码 + 访客回执码交换入口；双方同时向对方的公网 IPv6 发包，强制 P2P。
- 启动器不联系 STUN、信令或中继，游戏流量只经过两台电脑。
- 需要双方都有公网 IPv6，并放行本机 TCP/UDP `11010`；路由器 IPv6 防火墙若直接丢弃入站包，需要在路由器放行或改用公益节点模式。

### 公益节点模式（可选）

- 没有公网 IPv6，或运营商 / 路由器禁止入站 UDP 时使用。
- 由 EasyTier 协助节点帮助打洞，并在无法直连时提供多线路中继；房主监听端口可不对外开放。
- 支持自动优选延迟最低的节点，也可手动指定节点；节点列表可从 `info.qtet.cn` 社区监控同步，并支持自建节点、批量测速与保存。

### 房间资源与发现

- 房间页会列出房主版本的模组、光影、数据包与资源包；访客可勾选并克隆房主的游戏版本、模组、光影与数据包，同名文件会覆盖。
- 「显示到局域网」会在本机启动 TCP 代理并向 `224.0.2.60:4445` 广播，好友世界会直接出现在「多人游戏 → 局域网」。
- 房间健康监控会检测房主是否离开；意外断开时自动退出或提示重连。

完整网络方案与排障：[docs/multiplayer-network.md](docs/multiplayer-network.md)。

## 🎨 个性化

- **版本级个性化**：每个版本可设置预设像素图标或本地图片、分类、别名与描述，并加入收藏夹。
- **全局外观**：深色 / 浅色 / 跟随系统、自定义强调色、本地 / 网络壁纸、背景与界面不透明度、字体与字间距。
- **自定义主页**：内置更新新闻、空白、本地 HTML / PCL2 `.xaml` 或联网主页；支持自动刷新与常用 PCL2 控件。
- **中英双语**：界面语言可在简体中文与 English 之间即时切换。

## 🔄 自动更新

在「设置 → 关于启动器 → 软件更新」中检查 GitHub Releases：

- 自动比较版本并展示 Release 说明、更新包大小与下载进度。
- 下载缓存位于 Electron 用户数据目录的 `updates/`。
- Windows 单文件 / NSIS 与 Linux AppImage 可自动替换并重新启动；macOS 会打开 DMG，由用户完成安装。
- 只安装由启动器从官方 Releases 下载的更新包。

## 🏗️ 架构

```mermaid
flowchart LR
    UI["Astro 7 + React 19 + CerlUI<br/>静态壳 · Islands · i18n"] --> K["渲染进程 Cordis<br/>账户 · 版本库 · 下载 · 安装队列 · 联机 · 启动 · 扩展"]
    K -->|Electron IPC / 16ms 批量合并| E["Electron 主进程 Cordis<br/>桌面命令 · IPC · 原生核心生命周期"]
    E -->|line-delimited JSON over stdio| R["Rust 核心进程"]
    R --> D["分段并发下载 / 镜像 / 校验"]
    R --> G["Java · 基岩版启动"]
    R --> M["EasyTier P2P / 中继"]
    R --> C["Modrinth · CurseForge · MC百科"]
    K -->|独立 ForkScope 隔离| X["扩展运行时<br/>Chrome MV2/MV3 · Rust/WASM"]
    E --> U["自动更新<br/>GitHub Releases"]
```

### 添加内置插件

两个进程各自维护一个 Cordis Context。渲染进程的入口在 **src/core/index.ts**，主进程的入口在 **electron/kernel.cjs**。Rust 继续以独立进程运行，使用标准输入输出传递 JSON 消息。

渲染进程示例，在 createLauncherKernel 返回前注册以下插件，就可以在游戏启动时显示一次通知。

```ts
ctx.plugin({
  name: "launch-notice",
  inject: ["game", "notify"],
  apply(scope) {
    scope.on("game/launch", status => {
      scope.notify.send("success", "游戏已启动", status.versionId ?? undefined);
    });
  },
});
```

- 用 `scope.on` 订阅事件，用 `scope.effect` 返回定时器、外部监听器等资源的清理函数。调用注册返回值的 `dispose()` 会卸载这个插件。
- React 组件通过 `useService` 获取服务，通过 `useSnapshot` 读取状态，通过 `useCordisEvent` 订阅事件。游戏、下载、联机日志和账户状态不依赖页面是否挂载。
- `ctx.installQueue` 串行调度 Java 版和基岩版安装，持久化等待中的任务。`ctx.installer` 在游戏目录可用时接管执行、暂停与取消，`ctx.downloadHistory` 保存最近 40 条记录。无须挂载 React 页面。
- `ctx.versions` 负责版本校验、修复和删除，`ctx.library` 负责清单和本地扫描，`ctx.game` 负责游戏进程生命周期。
- `launcherPlugins` 列出默认内置插件。无界面宿主可以用 `createLauncherKernel(api, [SettingsService, DownloadService, VersionService])` 单独装配版本管理及其依赖。后端事件桥始终注册。桌面界面依赖完整配置。进入「扩展管理 → 内置插件」可按功能、名称和 ID 搜索，查看运行状态和依赖关系。此列表仅展示渲染进程中已注册的内置插件，不提供停用与卸载操作。
- `ctx.multiplayer` 管理联机状态、最近 240 条日志和 EasyTier 启停。联机页与下载页共用安装请求及进度，房间交互和网络探测仍由联机页负责。
- 主进程内置插件通过 `scope.desktopCommands.register(scope, handlers)` 注册命令。所有渲染进程请求先经过来源检查，只有受信任的主进程代码可以直接使用 `nativeCore`。
- `npm test` 覆盖桌面命令分发、插件卸载与渲染服务。测试中可以向 `createLauncherKernel` 传入部分后端函数，使用本地替身验证业务流程。

<details>
<summary><b>📁 目录结构</b></summary>

| 路径 | 职责 |
| :-- | :-- |
| `src/core/` | 渲染进程插件注册、服务、类型化事件和 React Hooks |
| `electron/kernel.cjs` | 主进程插件注册、命令分发、IPC 权限校验和退出清理 |
| `src/` | Astro 页面入口、React 界面、CerlUI 组件、i18n、扩展运行时与视图 |
| `src/lib/cssCompat.ts` | 构建期 Chromium 108 CSS 兼容降级插件（`oklch` / `color-mix` 静态转换） |
| `astro.config.mjs` | Astro 7 静态构建、Vite 分块与 CSS 兼容插件配置 |
| `electron/` | Electron 主进程、preload、后台日志窗口、Fuse 加固、更新器与打包脚本 |
| `src-tauri/src/download/` | 分片并发下载引擎、断点续传、校验与结构化错误分类 |
| `src-tauri/src/minecraft.rs` | Java 版清单与启动 |
| `src-tauri/src/loaders.rs` | 模组加载器安装 |
| `src-tauri/src/net.rs` | 网络客户端、镜像容灾与下载入口 |
| `src-tauri/src/auth.rs` · `java.rs` | 微软账户、LittleSkin 外置登录与 Java 运行时 |
| `src-tauri/src/content.rs` | Modrinth / CurseForge 内容市场 |
| `src-tauri/src/bedrock.rs` | Windows 基岩版、Linux BDS、macOS MCPELauncher |
| `src-tauri/src/multiplayer.rs` | EasyTier P2P / 公益节点、局域网广播与房间资源 |
| `src-tauri/src/extension.rs` | 扩展安装、清单解析、Chrome 兼容与 WASM |
| `src-tauri/src/bridge.rs` | Electron ↔ Rust 的 stdio JSON 桥 |
| `src-tauri/src/platform.rs` | 平台识别与系统兼容检查 |
| `src/lib/i18n.ts` | 中英双语文案与语言切换 |
| `src/lib/extensions.ts` | 扩展运行时、Cordis `ForkScope` 管理与 `chrome.*` 兼容层 |
| `src/lib/multiplayerHealth.ts` | 房间健康监控 |
| `docs/` | 官网、截图、扩展开发与联机网络文档 |

<sub>`src-tauri/` 仅为沿用的 Rust 工程路径，运行时已不再使用 Tauri。</sub>

</details>

## ❓ FAQ

<details>
<summary><b>🔐 必须有正版账号吗？</b></summary>

不需要。离线账户可玩单人与离线服务器；正版账户解锁正版服务器、皮肤与基岩版授权检测。
</details>

<details>
<summary><b>☕ 没装 Java 怎么办？</b></summary>

启动时自动匹配版本所需的 Java 主版本；缺失时下载 Temurin JRE 到 `<游戏目录>/runtime/`。也可以在设置或版本设置里手动指定 Java。
</details>

<details>
<summary><b>🌐 联机没有公网 IPv6 怎么办？</b></summary>

默认的纯 IPv6 P2P 需要双方都有公网 IPv6。没有时可在创建房间页切换到「公益节点模式」，由 EasyTier 协助节点打洞并在需要时中继；这是可选第三方路径，不会在纯 P2P 失败时自动切换。
</details>

<details>
<summary><b>🧩 扩展安全吗？</b></summary>

扩展不是浏览器级沙箱，会在启动器渲染进程中执行 JavaScript，可以访问启动器 API；`.crx` 也不会校验 Chrome 签名链。请只安装可信来源的扩展。扩展系统的能力边界见 [扩展开发](docs/extensions.md)。
</details>

<details>
<summary><b>🖥️ macOS / Linux 能玩基岩版吗？</b></summary>

Windows 支持商店 / GDK / UWP 基岩版客户端与 BDS。Linux 支持 Mojang 官方 `bin-linux` BDS 服务端；macOS 没有官方基岩版运行时，只接管系统已安装的 MCPELauncher 客户端。三平台都可运行 Java 版与 EasyTier 联机。
</details>

<details>
<summary><b>⬆️ 如何更新启动器？</b></summary>

在「设置 → 关于启动器 → 软件更新」中检查 GitHub Releases。Windows 单文件 / 安装包与 Linux AppImage 可自动替换，macOS 会打开 DMG 由用户安装。更新包只接受官方 Releases 地址。
</details>

<details>
<summary><b>💾 存档在哪？如何备份？</b></summary>

进入 **设置 → 文件与数据管理** 查看实际路径、复制路径或用系统文件管理器打开。新安装的桌面版在下列目录中建立 `Open-source-Minecraft-launcher` 文件夹。

| 系统 | 默认位置 |
|---|---|
| Windows | `%LOCALAPPDATA%`，未设置时使用系统应用数据目录 |
| macOS | `~/Library/Application Support` |
| Linux | `$XDG_DATA_HOME`，未设置时使用 `~/.local/share` |

- `launcher-data/` 存放配置、账户、实例索引、日志和界面数据。`game-data/` 存放游戏版本、资源、存档、模组和扩展。开发版仍使用项目目录，Windows 便携版优先使用程序所在目录。旧版的 `data/`、`.minecraft/` 和现有用户数据目录会优先复用，不自动搬移。
- **切换目录** 只更改游戏保存位置。**迁移游戏数据** 将当前数据复制到空目录，成功后切换并保留原文件。请先退出游戏、关闭联机并完成下载。遇到符号链接或特殊文件时会中止，失败后请检查目标中已复制的文件。
- **全量备份** 包含游戏根目录和启动器配置，排除启动器的缓存、日志、崩溃报告和 Chromium 的 `web/` 目录，不含外部实例目录。请选择两个数据目录以外的位置。备份可能包含账户信息和扩展脚本，请妥善保存。恢复会覆盖同名文件并保留当前游戏根目录。换系统后请重新检查 Java 和外部实例路径。
</details>

<details>
<summary><b>⚠️ Windows 提示未知发布者？</b></summary>

当前构建未代码签名，SmartScreen 可能提示未知发布者。请核对下载来源或自行构建；不要从第三方链接绕过安全检查。
</details>

<details>
<summary>历史版本更新记录（0.2.1、0.1.9、0.1.4）</summary>

## 🔌 index 0.2.1：插件化与性能提升

### 🧩 Cordis 微内核插件化架构

| 改进项 | 实现方式与收益 |
| :-- | :-- |
| **核心服务插件化（DI）** | 渲染进程通过 Cordis 管理设置、主题、通知、后端事件、账户、版本库、版本管理、下载、下载历史、安装队列、安装执行、联机、游戏与扩展。Electron 主进程单独管理原生核心、桌面命令、系统操作、更新、开发者工具和 IPC。 |
| **扩展 `ForkScope` 隔离** | 每个已启用扩展拥有独立作用域。停用或重载时释放监听器与副作用。扩展无法直接取得主进程的 Cordis 上下文。 |
| **受控事件桥接（`ctx`）** | 扩展后台脚本在兼容 `launcher.*` 与 `chrome.*` API 之外，可直接通过受控 `ctx.on` / `ctx.effect` 订阅核心生命周期事件（如 `game/launch`、`game/exit`、`settings/change`），卸载时自动解绑。 |
| **统一通知与 IPC 事件总线** | `BackendService` 将 Electron / Rust 底层事件统一桥接为强类型 Cordis 事件，组件通过 `useCordis` / `useService` / `useCordisEvent` 按需订阅，卸载即自动释放。 |

### ⚡ 性能与体积优化

| 优化维度 | 具体措施与效果 |
| :-- | :-- |
| **Astro 7 静态壳 + 轻量 UI 体系** | 从纯 SPA 迁移至 **Astro 7 静态壳 + React 19 Islands**，移除重型 `radix-ui` 依赖，使用 **[cerlui-kit2](https://www.npmjs.com/package/cerlui-kit2)** 的主题、设计令牌和 Web Components。依赖表单、键盘和引用的 React 控件使用同一套令牌。可在设置中切换六种配色。 |
| **构建期 CSS 兼容降级（零运行时开销）** | 新增 `chromium108CssCompatPlugin`（`src/lib/cssCompat.ts`），在构建期静态转换 Tailwind v4 / CerlUI 的 `oklch()` / `oklab()` / `color-mix()`，兼容 Electron 22（Chromium 108）且不增加任何客户端运行负担。 |
| **细粒度分块与主题节流** | `astro.config.mjs` 将 `vendor-react`、`vendor-ui`、`vendor-icons` 拆分缓存；`ThemeService` 通过 `requestAnimationFrame` 合并高频主题变更，`SettingsService` 采用 200ms 防抖落盘，避免连续重排与磁盘抖动。 |
| **Rust 并发下载引擎升级** | 重构 `src-tauri/src/download/` 的分段调度（`segments.rs`）、断点续传（`resume.rs`）、完整性校验（`verify.rs`）与结构化错误分类，提升大文件并发吞吐并在取消时彻底释放句柄与临时分片。 |
| **Electron IPC 合并与三层裁剪** | 高频 `core:event` 按 16ms 窗口批量合并为 `core:events` 防止日志洪峰卡顿界面；结合 L1 打包裁剪（精简语言包与冗余库）、L2 Fuse 加固与 L3 源码级 GN 裁剪配置压缩体积与内存占用。 |

> [!NOTE]
> 此前 **0.1.9** 变更分析见 [docs/changelog-0.1.8-0.1.9.md](docs/changelog-0.1.8-0.1.9.md) 与下方 [🐞 0.1.9 修复](#-019-修复)。

## 🐞 0.1.9 修复

> 相对 v0.1.8 共 **48 个文件变更（+6584 / −3800）**。逐条分析见 [docs/changelog-0.1.8-0.1.9.md](docs/changelog-0.1.8-0.1.9.md)。

| 修复的 Bug | 修复方式 |
| :-- | :-- |
| 🧹 **取消下载残留缓存** | 取消下载后不再残留 `.minecraft/versions/<版本>`、`.part` / `.part.meta` 及 `libraries/`、`assets/`、`meta/installers/` 下的未完成分片与空目录；中止任务会先等文件句柄释放再清理。**暂停下载不受影响**，断点与校验记录照常保留。 |
| 🐧 **Linux AppImage 启动 `FATAL abort`** | FUSE 挂载下无法为 `chrome-sandbox` 设置 root+4755 SUID 导致启动崩溃；现打包时将主程序重命名 `.bin` 并生成注入 `--no-sandbox` 的启动包装脚本。 |
| 🔑 **可执行位丢失无法启动** | 打包产物核心、Java 运行时（`bin/`、`jspawnhelper`）与 EasyTier 联机内核在打包阶段 / 解压完成后 / 启动前三处补 `0o755`；zip/tar 解压恢复 Unix 权限位。 |
| 🛠 **Linux 编译失败** | 补齐 `bedrock.rs` 中仅限 Windows 代码的 `#[cfg]` 条件编译守卫，Linux 可直接编译。 |
| 📝 **启动崩溃无迹可循** | 主进程 `uncaughtException` / `unhandledRejection` 捕获并写入用户数据目录 `startup.log`。 |
| 🖥 **无显卡环境启动异常** | 裁剪冗余 `vulkan-1.dll` / `libvulkan.so.1`，同时保留 `d3dcompiler_47` 与 `vk_swiftshader`，无硬件 GPU 时软件渲染回退可用。 |
| ⚡ **日志刷屏卡界面** | 高频 `core:event` 按 16ms 窗口合并为 `core:events` 批量下发，下载 / 游戏日志洪峰不再阻塞渲染进程。 |
| 🚦 **下载失败原因不明 / 单镜像卡住** | `DownloadError` 结构化错误分类，出错有名字；多线程分段 + 镜像源自动回退。 |

## ✨ 0.1.4 更新

| 更新 | 说明 |
| :-- | :-- |
| 🧩 **扩展系统** | 支持启动器原生扩展（JavaScript + Rust/WASM）与 Chrome Manifest V2 / V3 扩展；安装 `.zip` / `.crx` / 已解压目录，可启停、导出、卸载。 |
| 🌍 **中英双语** | 界面可在简体中文与 English 之间即时切换，设置会持久保存。 |
| 🌐 **联机双模式** | 默认纯 IPv6 P2P 直连；没有公网 IPv6 时可切换公益节点模式，由 EasyTier 协助节点打洞与多线路中继。 |
| 📦 **房间资源克隆** | 访客可以按房主的游戏版本与资源清单，一键克隆模组、光影与数据包，减少「进得去但进不了世界」的版本差异。 |
| ⬆️ **OTA 自动更新** | 在设置中检查 GitHub Releases、查看更新说明、下载并安装更新；Windows 单文件 / 安装包与 Linux AppImage 可自动替换，macOS 打开 DMG 完成安装。 |
| 🖥️ **跨平台补全** | Linux 支持 Mojang 官方 `bin-linux` BDS 服务端；macOS 可接管已安装的 MCPELauncher 客户端，Java 版与联机覆盖三平台。 |
| 🎨 **版本级个性化** | 每个版本可设置独立图标、分类、别名、描述并加入收藏夹。 |

</details>

## ⚠️ 已知限制

- **扩展不是安全沙箱**：只安装可信扩展；Chrome 扩展仅兼容常用 API 子集，没有 content script、tabs、网络拦截等网页能力。
- **纯 P2P 依赖公网 IPv6**：公益节点模式需要第三方 EasyTier 节点，节点可用性与线路质量不由本项目保证。
- **macOS / Linux 未完整真机回归**：Java 版、EasyTier 与 Linux BDS 已实现；macOS 无官方 BDS，Linux BDS 仅官方 `bin-linux`（Ubuntu x86_64）。
- **预编译包可能滞后**：GitHub Releases 的版本可能落后于仓库 `index 0.2.4` 代码。
- **未代码签名**：Windows / macOS 可能提示未知发布者或无法验证开发者。
- **PCL2 主页为部分兼容**：无法还原的 XAML 元素会在主页标题旁标记，未支持的动作会提示「暂不支持」。

## 🤝 贡献

```mermaid
flowchart LR
    A["🍴 Fork"] --> B["🌿 feat/xxx 分支"] --> C["✅ build + test"] --> D["📬 Pull Request"]
```

欢迎 [提交 Issue](https://github.com/Polonium-salts/Open-source-Minecraft-launcher/issues) 或 PR；界面改动请附截图，行为变更请同步更新 README、官网或相关文档。

## 💖 致谢

<p>
  <a href="https://www.electronjs.org/"><img src="https://img.shields.io/badge/Electron-47848F?style=flat-square&logo=electron&logoColor=white" /></a>
  <a href="https://react.dev"><img src="https://img.shields.io/badge/React-61DAFB?style=flat-square&logo=react&logoColor=black" /></a>
  <a href="https://www.rust-lang.org"><img src="https://img.shields.io/badge/Rust-000000?style=flat-square&logo=rust&logoColor=white" /></a>
  <a href="https://vite.dev"><img src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white" /></a>
  <a href="https://tailwindcss.com"><img src="https://img.shields.io/badge/Tailwind-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" /></a>
  <a href="https://easytier.cn"><img src="https://img.shields.io/badge/EasyTier-4A90E2?style=flat-square" /></a>
  <a href="https://github.com/0x44614D696E67/BedrockBoot-DM"><img src="https://img.shields.io/badge/BedrockBoot--DM-555555?style=flat-square" /></a>
  <a href="https://github.com/bangbang93/BMCLAPI"><img src="https://img.shields.io/badge/BMCLAPI-E67E22?style=flat-square" /></a>
  <a href="https://modrinth.com"><img src="https://img.shields.io/badge/Modrinth-1BD96A?style=flat-square&logo=modrinth&logoColor=white" /></a>
  <a href="https://www.curseforge.com"><img src="https://img.shields.io/badge/CurseForge-F16436?style=flat-square&logo=curseforge&logoColor=white" /></a>
  <a href="https://betacraft.uk"><img src="https://img.shields.io/badge/Betacraft-8E44AD?style=flat-square" /></a>
  <a href="https://www.mcmod.cn"><img src="https://img.shields.io/badge/MC%20百科-3498DB?style=flat-square" /></a>
</p>

完整第三方项目、字体、图标与许可证声明见 [官网开源声明](docs/credits.html) 或应用内「设置 → 关于启动器」。

官网源码位于 [docs/index.html](docs/index.html)；将 GitHub Pages 的发布目录设为 `/docs` 即可部署。技术文档还包括 [扩展开发](docs/extensions.md) 与 [联机网络方案](docs/multiplayer-network.md)。

---

<div align="center">

<sub>📄 [GNU GPL v3 或更高版本](LICENSE) · Minecraft 是 Mojang Studios 的商标，本项目与 Mojang / Microsoft 无关，不分发游戏本体。</sub>

</div>
