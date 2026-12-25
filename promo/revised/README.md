# OSML 宣传片工程

成片采用简体中文动态排版、内嵌字幕、电子配乐和点击音效，无人声。字幕文件适合翻译或剪辑，播放器同时加载会重复显示。script.txt 是可选的后续配音稿。

## 修改与导出

在本目录执行以下命令。制作环境为 Windows、Python 3.10、FFmpeg 9 和 NVIDIA 编码器。FFmpeg 与 FFprobe 需在 PATH 中。

```powershell
python -m pip install skia-python==144.1 fonttools numpy pillow
python render.py check
python parallel.py
python finish.py
```

没有 NVIDIA 显卡时把第三条换成 python render.py cpu。out/review.jpg 是检查图。finish.py 将无声中间文件与音乐、音效合并，输出正式版、720p 预览、封面、字幕和文稿。预览编码使用 libx264。工程压缩包不含视频和中间缓存。

- config.py 集中管理章节起点 starts（秒）、文案 copy、颜色、资源目录、快速剪辑裁切 cuts、字幕 subs 和音效落点 fxTimes。图片以文件名去掉后缀作为键。
- scenes.py 有 11 个独立场景函数。t 是场景内秒数，局部动作时刻、画面坐标、缩放和裁切在各函数中。裁切使用原图左上角的 x、y、宽、高。替换不同尺寸的图片后请检查高亮坐标。
- draw.py 负责字体、窗口、背景和排版。字体文件由 OFL 授权，授权文本在 assets/OFL.txt。首次运行按字重 820 生成缓存，换字体后需清理 out/b.ttf。
- render.py 按帧合成，parallel.py 以共享内存并行渲染。所有时间来自帧号。若改变总时长需同步修改 finish.py 中的音轨长度和字幕。音乐及音效由 Sound 生成，工程直接使用本地 WAV。未制作语音。
- demo.jsx 与 fav.jsx 记录了截取真实组件时的示例输入，仅供在启动器仓库内复用。导出视频使用已保存的 PNG，不需要运行启动器。

## 分镜与截图索引

|秒|镜头|assets 下的 PNG 与重点|
|---|---|---|
|0–4|hook|概念问题卡片，非系统报错|
|4–8|intro|versions、home、dependencies、mods，局部到完整主页|
|8–14|editions|versions、download，双版本入口与平台提示|
|14–24|mods|dependencies、plan，Iris、Sodium 和 Fabric 实例。可选项在字幕说明|
|24–30|checks|duplicates、manage、fail，重复筛选、批量操作、文件与失败重试|
|30–35|chat|模拟对话和文件名，非真实用户评价|
|35–44|clone|room、clone，真实房间组件加示例数据，传输为示意动画，展示最多 6 路并发和增量克隆|
|44–50|net|advanced，用户选择直连或公益节点|
|50–58|fast|mods、pack、shader、map、network、resume、account-littleskin-panel、fav、settings。断点续传取自限速说明，收藏取自个性化组件|
|58–64|ext|ext，扩展管理与兼容范围|
|64–70|end|git、logo，实际仓库页面与项目标志|

home、versions、dependencies、download、account-littleskin-panel、settings、logo 来自仓库 docs/images。git 来自 [项目页面](https://github.com/Polonium-salts/Open-source-Minecraft-launcher)。其余来自本地 Electron 预览，含示例数据。fail 为模拟下载异常后截取的重试按钮。功能示意没有记录真实联机传输、安装耗时或网络性能。截图中的游戏、模组及第三方标识归各自权利人所有。

## 发布

使用 out/OSML-1440p60.mp4 和 out/cover.png。发布稿见 Bilibili.md。若在仓库 README 展示视频，可把封面复制到 docs/images/promo.png，上传后在简介下方加入指向实际播放页的封面链接。
