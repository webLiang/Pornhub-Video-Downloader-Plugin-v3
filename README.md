# Pornhub Video Download — Multi-Resolution Chrome Extension

**Languages**

[中文](README.zh_CN.md) · **[English](README.md)** · [Español](README.es.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md)

Chrome extension for Pornhub video download, with multi-resolution download from Xvideos, XNXX, xHamster, RedTube, MissAV, 123AV, AV01, NJAV, Tangxin Vlog, Rou.video, Huangguo, Huangguo H5, and Huangdou.

This repo continues after the [original project](https://github.com/zgao264/Pornhub-Video-Downloader-Plugin) stopped being maintained and Manifest V2 was deprecated.

<h3 align="center">
  Built on <a href="https://github.com/webLiang/chrome-extension-boilerplate-ai"><b>chrome-extension-boilerplate-ai</b></a>
</h3>

<p align="center">
  This project is built from that template — <b>Vite 8</b>, Manifest V3, and a flatter layout that is easier for AI coding agents to edit.<br/>
  Typical production build ~100–300ms.
</p>

<p align="center">
  <a href="https://github.com/webLiang/chrome-extension-boilerplate-ai"><img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-646CFF?style=flat&logo=vite&logoColor=white" /></a>
  <a href="https://github.com/webLiang/chrome-extension-boilerplate-ai"><img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-4285F4?style=flat&logo=googlechrome&logoColor=white" /></a>
  <a href="https://github.com/webLiang/chrome-extension-boilerplate-ai"><img alt="AI-friendly" src="https://img.shields.io/badge/AI-friendly-111111?style=flat" /></a>
  <a href="https://github.com/webLiang/chrome-extension-boilerplate-ai#intro">Docs</a>
  ·
  <a href="https://github.com/webLiang/chrome-extension-boilerplate-ai"><img alt="GitHub stars" src="https://img.shields.io/github/stars/webLiang/chrome-extension-boilerplate-ai?style=flat" /></a>
</p>

---

## 1. Multi-Resolution Download & Screenshot

- Choose **multiple quality levels** (e.g. 720p, 1080p) and download videos on supported sites.
- The extension injects JS into video pages to obtain stream URLs and extract download links.

<p align="center">
  <img src="./images/ScreenShot_2026-01-30_115236_135.png" alt="Pornhub video downloader multi-resolution picker" width="256" />
</p>

---

## 2. Mobile Browsers That Support Extensions (Important)

To use this extension on **phones or tablets**, you need a browser that supports installing extensions. Recommended:

| Platform | Recommendation |
|----------|----------------|
| **Mobile** | **[Quetta](https://www.quetta.net/)** — Supports Chrome extensions and built-in video |

> **Mobile URL (bookmark this):** **https://www.quetta.net/**  
> **PC video downloader extension:** **https://www.quetta.net/products/pcextension**

<p align="center">
  <a href="https://www.quetta.net/">
    <img src="./images/en/quetta-android.webp" alt="Quetta Browser for Android with Chrome extension support and ad blocking" width="560" />
  </a>
</p>

Quetta also ships an official multi-platform video downloader extension — works on **YouTube · Twitter/X · Facebook · Bilibili · TikTok · Instagram · Vimeo** and more, a handy desktop complement to this plugin.

<p align="center">
  <a href="https://www.quetta.net/products/pcextension">
    <img src="./images/en/quetta-video-downloader.webp" alt="Quetta Video Downloader for Chrome with fast, free downloads" width="560" />
  </a>
</p>

---

## Download & Install

- **Download ZIP:** [Releases — Pornhub-Video-Downloader-Plugin.zip](https://github.com/webLiang/Pornhub-Video-Downloader-Plugin-v3/releases)

### Chrome

1. Open `chrome://extensions/` in the address bar.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the extracted extension folder.

<p align="center">
  <img src="./images/usage.png" alt="Loading the Pornhub video downloader in Chrome" width="480" />
</p>

### Other Chromium-based Browsers (e.g. 360, 360 Extreme)

- Download the **.crx** file and drag it into the browser to install.

---

## Sites you can download from

Videos on the sites below can be downloaded. Language subdomains of a listed host are included (for example `cn.pornhub.com`, `de.pornhub.com`, `fr.pornhub.com`, `es.pornhub.com`). Matching uses the registrable domain: the last two hostname labels. Separate country domains that are registered on their own are listed below.

| Site | Domains |
|------|---------|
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
| Tangxin Vlog | tangxinvlog.app |
| Rou.video | rou.video |
| Huangguo | huangguoai.com · huangguoai.io · adihsppe.cc · dfyywnzli.cc · hdylxmbk.cc · ediayikma.cc |
| Huangguo H5 | hgdjh64.lol · hgdjh65.lol |
| Huangdou H5 | iwgsqufx.cc · roufquunbu.cc · ahievheved.cc · nbsito.top · tideember.cc · momodrift.top · zuzuspot.top · zuzucast.top · glowcanvas.cc · eyeonneb.cc |

123AV: automatically follows the watch page's current player domain and uses its Origin/Referer for HLS downloads.

AV01: open a watch page such as `/jp/video/{id}/...`. Downloads use the same HLS manifest as the on-page player.

NJAV: open a watch page such as `/zh/xvideos/{code}`.

On SexTB, downloads work only when F4 is selected. For multi-part videos, select the part you want on the page before opening the extension.

Huangdou: open an H5 watching route from https://hdmgdj.com/, start the episode, then open the extension. The address publication page itself has no video.

Huangguo: open a watch page on these hosts. Rotating subdomains such as `00b4b.adihsppe.cc` and `0b5041.dfyywnzli.cc` match the registrable domain. `hgai12.com`, `huangguoai.pages.dev`, and `huang-guo.pages.dev` only publish addresses and have no video.

On a Huangguo watch page with multiple episodes, open the extension and choose **Download full series**. Episodes enter the queue in order. You can close the tab once they are queued. The extension skips episodes already waiting, downloading or paused and requests a fresh link when each episode starts.

Huangguo H5: open `/pc/pages/player/player` (mobile uses `/pages/player/player`). Hosts such as `120314.hgdjh65.lol` match `hgdjh65.lol`; `hgdjh64.lol` is the other live front. `dj687.com`, `hgdj90.com`, and `hgdj92.com` are download or address pages and have no player.

---

## Changelog

| Version | Notes |
|---------|--------|
| v1.0.3 | xnxx.com support |
| v1.0.4 | xhamster.com support |
| v1.0.5 | 1080p & m3u8 for xvideos/xnxx, UI improvements |
| v1.0.7 | Fix remote version shown on pop error for other sites |
| v1.0.8 | Automated crx build |
| v1.0.9 | redtube.com support |
| v1.0.10 | Multi-domain: xvv1deos.com, xnxx.es, xhamster42.desi, xhamster1.desi |
| v1.0.11 | Download filename improvements |
| v1.0.12 | PC site download filename improvements |
| v1.0.15 | Fix xvideos.com rules |
| v1.0.18 | Fix ph download support |
| v1.2.0 | missav.ws / missav.live / 123av.com HLS download |
| todo | [spankbang.com](https://spankbang.com/) planned |

---

## Support this project

**If this plugin saved you time, please star this repo** — it is the fastest way to support maintenance and help others find it.

**[Star webLiang/Pornhub-Video-Downloader-Plugin-v3](https://github.com/webLiang/Pornhub-Video-Downloader-Plugin-v3)**

<div align="center">

<img src="./images/star-pornhub-video-downloader.gif" alt="How to star this repository on GitHub" width="760" />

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

## More Chrome extensions

Other open-source tools from the same author:

| Extension | Description |
|-----------|-------------|
| [DevTools Unlock](https://github.com/webLiang/devtools-unlock) | Restore DevTools on sites that block debugging (e.g. disable-devtool). |
| [Header Modify](https://github.com/webLiang/header-modify-extention) | Rewrite request headers for the current site, including iframes. |
