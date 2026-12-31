# Pornhub-Video-Downloader 视频多分辨率下载

**语言 / Languages**

**[中文](README.zh_CN.md)** · [English](README.md) · [Español](README.es.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md)

Chrome 插件，支持 Pornhub 等站点视频**多分辨率下载**。因[原仓库](https://github.com/zgao264/Pornhub-Video-Downloader-Plugin)长期未更新且 2024 Manifest V2 即将弃用，故维护此仓库。

<h3 align="center">
  基于 <a href="https://github.com/webLiang/chrome-extension-boilerplate-ai"><b>chrome-extension-boilerplate-ai</b></a> 构建
</h3>

<p align="center">
  本项目基于该模板构建 — <b>Vite 8</b>、Manifest V3，目录更扁平，更方便 AI 改代码。<br/>
  生产构建通常约 100–300ms。
</p>

<p align="center">
  <a href="https://github.com/webLiang/chrome-extension-boilerplate-ai"><img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-646CFF?style=flat&logo=vite&logoColor=white" /></a>
  <a href="https://github.com/webLiang/chrome-extension-boilerplate-ai"><img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-4285F4?style=flat&logo=googlechrome&logoColor=white" /></a>
  <a href="https://github.com/webLiang/chrome-extension-boilerplate-ai"><img alt="AI-friendly" src="https://img.shields.io/badge/AI-friendly-111111?style=flat" /></a>
  <a href="https://github.com/webLiang/chrome-extension-boilerplate-ai/blob/main/README.zh_CN.md#%E7%AE%80%E4%BB%8B">文档</a>
  ·
  <a href="https://github.com/webLiang/chrome-extension-boilerplate-ai"><img alt="GitHub stars" src="https://img.shields.io/github/stars/webLiang/chrome-extension-boilerplate-ai?style=flat" /></a>
</p>

---

## 1. 多分辨率下载 + 插件截图

- 支持在支持的站点上选择**多种清晰度**（如 720p、1080p 等）下载视频。
- 通过向视频页注入 JS 获取真实流地址并提取下载链接。

<p align="center">
  <img src="./images/ScreenShot_2026-01-30_115236_135.png" alt="插件截图" width="256" />
</p>

---

## 2. 移动端可安装插件的浏览器（重点）

在手机/平板上如需使用本插件，请使用**支持安装扩展**的浏览器，推荐：

| 平台 | 推荐 |
|------|------|
| **移动端** | **[Quetta](https://www.quetta.net/)** — 支持安装 Chrome 扩展，内置视频能力 |

> **移动端访问地址（请收藏）：** **https://www.quetta.net/**  
> **PC 端视频下载插件：** **https://www.quetta.net/products/pcextension**

<p align="center">
  <a href="https://www.quetta.net/">
    <img src="./images/zh_CN/quetta-android.webp" alt="Quetta 安卓浏览器，支持安装 Chrome 扩展和拦截广告" width="560" />
  </a>
</p>

Quetta 同时提供一款官方的多平台视频下载插件，支持 **YouTube · Twitter/X · Facebook · Bilibili · 抖音 / TikTok · Instagram · Vimeo** 等主流站点，作为本插件在桌面端的补充使用。

<p align="center">
  <a href="https://www.quetta.net/products/pcextension">
    <img src="./images/zh_CN/quetta-video-downloader.webp" alt="Quetta 视频下载器，免费高速下载网页视频" width="560" />
  </a>
</p>

---

## 下载与安装

- **下载 ZIP**：[Releases 下载 Pornhub-Video-Downloader-Plugin.zip](https://github.com/webLiang/Pornhub-Video-Downloader-Plugin-v3/releases)

### Chrome / 谷歌浏览器

1. 地址栏打开：`chrome://extensions/`
2. 开启「开发者模式」
3. 点击「加载已解压的扩展程序」，选择解压后的插件目录

<p align="center">
  <img src="./images/usage.png" alt="Chrome 加载扩展" width="480" />
</p>

### 其他 Chromium 内核浏览器（如 360、360 极速等）

- 下载 **.crx** 后拖入浏览器即可安装。

---

## 支持网站

已列出主域名的语言子域同样支持（例如 `cn.pornhub.com`、`de.pornhub.com`、`fr.pornhub.com`、`es.pornhub.com`）。匹配按可注册域名，即主机名最后两段。单独注册的国家/地区域名见下表。

| 站点 | 域名 |
|------|------|
| Pornhub | pornhub.com · pornhub.org · pornhubpremium.com |
| Xvideos | xvideos.com · xvv1deos.com |
| XNXX | xnxx.com · xnxx.es |
| xHamster | xhamster.com · xhamster.desi · xhamster1.desi · xhamster42.desi · xhamster43.desi · xhamster44.desi |
| RedTube | redtube.com |
| MissAV | missav.com · missav.ws · missav.live |
| 123AV | 123av.com |
| AV01 | av01.media |
| NJAV | njav.com |
| SexTB | sextb.net |
| 糖心 Vlog | tangxinvlog.app |
| Rou.video | rou.video |
| 黄果短剧 | huangguoai.com · huangguoai.io · adihsppe.cc · dfyywnzli.cc · hdylxmbk.cc · ediayikma.cc |
| 黄果短剧 H5 | hgdjh64.lol · hgdjh65.lol |
| 黄豆魔改短剧 H5 | iwgsqufx.cc · roufquunbu.cc · ahievheved.cc · nbsito.top · tideember.cc · momodrift.top · zuzuspot.top · zuzucast.top · glowcanvas.cc · eyeonneb.cc |

123AV：自动识别播放页当前使用的播放器域名，HLS 下载使用对应的 Origin/Referer 请求头。

AV01：打开播放页（例如 `/jp/video/{id}/...`）。下载使用页面播放器同一份 HLS 清单。

NJAV：打开播放页（例如 `/zh/xvideos/{code}`）。

SexTB 仅支持下载当前选中的 F4 线路视频。视频分为多段时，先在播放页切换到要下载的分段，再打开插件。

黄豆：从 https://hdmgdj.com/ 进入「在线 H5 观看」线路，开始播放当前集后打开插件。地址发布页本身没有可下载的视频。

黄果：在这些域名的播放页打开插件。`00b4b.adihsppe.cc`、`0b5041.dfyywnzli.cc` 这类轮换子域按根域匹配。`hgai12.com`、`huangguoai.pages.dev`、`huang-guo.pages.dev` 只发布地址，页面上没有视频。

在黄果多集短剧的任意一集打开插件，点击**下载整部剧**。插件按集号依次加入队列，跳过已在等待、下载中或已暂停的集数。入队后可以关闭播放页。后台按「同时下载数」运行，轮到每集时再获取播放地址。

黄果 H5：打开 `/pc/pages/player/player`（手机是 `/pages/player/player`）。`120314.hgdjh65.lol` 这类子域按 `hgdjh65.lol` 匹配，另一条在用的根域是 `hgdjh64.lol`。`dj687.com`、`hgdj90.com`、`hgdj92.com` 只是下载或地址页，没有播放器。

---

## 更新记录

| 版本 | 说明 |
|------|------|
| v1.0.3 | 支持 xnxx.com |
| v1.0.4 | 支持 xhamster.com |
| v1.0.5 | xvideos/xnxx 支持 1080p、m3u8，UI 优化 |
| v1.0.7 | 其他站点 pop 报错时不误显示远程版本号 |
| v1.0.8 | 自动化 crx 打包 |
| v1.0.9 | 支持 redtube.com |
| v1.0.10 | 同内容多域名：xvv1deos.com、xnxx.es、xhamster42.desi、xhamster1.desi |
| v1.0.11 | 下载文件名优化 |
| v1.0.12 | PC 站下载文件名优化 |
| v1.0.15 | 修复 xvideos.com 规则 |
| v1.0.18 | 修复 ph 支持下载|
| v1.2.0 | 支持 missav.ws / missav.live / 123av.com HLS 下载 |
| todo | [spankbang.com](https://spankbang.com/) 计划支持 |

---

## 支持本项目

**如果这个插件帮你省了时间，请给本仓库点 Star** — 这是支持维护、也让更多人发现它最快的方式。

**[Star webLiang/Pornhub-Video-Downloader-Plugin-v3](https://github.com/webLiang/Pornhub-Video-Downloader-Plugin-v3)**

<div align="center">

<img src="./images/star-pornhub-video-downloader.gif" alt="在 GitHub 上为本仓库点 Star 的操作演示" width="760" />

</div>

## Star History

<a href="https://star-history.dera.page/#webLiang/Pornhub-Video-Downloader-Plugin-v3&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://star-history.dera.page/svg?repos=webLiang/Pornhub-Video-Downloader-Plugin-v3&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://star-history.dera.page/svg?repos=webLiang/Pornhub-Video-Downloader-Plugin-v3&type=Date" />
    <img alt="Star History Chart" src="https://star-history.dera.page/svg?repos=webLiang/Pornhub-Video-Downloader-Plugin-v3&type=Date" />
  </picture>
</a>

---

## 更多 Chrome 扩展

同一作者的其他开源扩展：

| 扩展 | 说明 |
|------|------|
| [DevTools Unlock](https://github.com/webLiang/devtools-unlock) | 在屏蔽调试的站点上恢复可用的 DevTools。 |
| [Header Modify](https://github.com/webLiang/header-modify-extention) | 为当前站点改写请求头（含 iframe）。 |
