## v1.6.3

Compared to `v1.6.2`.

### Changes

- **feat: add AV01 and NJAV downloads and popup resource status** (`76fdb3d`)
  Co-authored-by: Cursor <cursoragent@cursor.com>
- **chore(repo): add notes-only release command to GitHub release script** (`76be2d9`)

Shipped since previous tag (includes uncommitted files when present):

- **Popup UI:** popup/Popup.css, popup/Popup.test.tsx, popup/Popup.tsx
- **Download queue / HLS:** background/index.ts, utils/video-download-core
- **Site extractors:** av01/extractWatch.test.ts, av01/extractWatch.ts, av01/getUrls.test.ts, av01/getUrls.ts, av01/index.ts, av01/resolveVideos.ts, sites/index.ts, njav/extractWatch.test.ts, … (15 files)
- **Locales:** ar/messages.json, en/messages.json, es/messages.json, hi/messages.json, zh_CN/messages.json
- **Docs:** README.ar.md, README.en.md, README.es.md, README.hi.md, README.md, README.zh_CN.md

### Release highlights

### English

- Added download support for AV01 (av01.media) and NJAV (njav.com). Open a watch page; the download uses the same stream as the on-page player.
- The popup shows loading, slow, and failed states while reading video resources, with Try again and Rescan. If nothing is found, start playback and choose Rescan.

### 简体中文

- 新增 AV01（av01.media）和 NJAV（njav.com）下载支持。打开播放页即可，下载使用页面播放器同一路视频。
- 弹窗在识别视频资源时会显示读取中、网站响应慢和获取失败，并提供「重试」和「重新识别」。没有可下载视频时，先播放再点重新识别。

### Español

- Se añadió descarga para AV01 (av01.media) y NJAV (njav.com). Abre una página de reproducción; la descarga usa el mismo flujo que el reproductor.
- El popup indica si está buscando recursos, si el sitio responde despacio o si falló, con Reintentar y Buscar de nuevo. Si no hay vídeo, inicia la reproducción y pulsa Buscar de nuevo.

### العربية

- تمت إضافة دعم التنزيل لـ AV01 ‏(av01.media) وNJAV ‏(njav.com). افتح صفحة المشاهدة؛ يستخدم التنزيل البث نفسه الذي يشغّله المشغّل.
- تعرض النافذة حالات القراءة والبطء والفشل أثناء جلب موارد الفيديو، مع إعادة المحاولة وإعادة البحث. إن لم يُعثر على فيديو، ابدأ التشغيل ثم اختر إعادة البحث.

### हिन्दी

- AV01 (av01.media) और NJAV (njav.com) के लिए डाउनलोड समर्थन जोड़ा गया। वॉच पेज खोलें; डाउनलोड पेज प्लेयर वाली वही स्ट्रीम इस्तेमाल करता है।
- पॉपअप वीडियो संसाधन खोजते समय लोडिंग, धीमी साइट और विफल स्थिति दिखाता है, साथ में फिर कोशिश करें और दोबारा खोजें। वीडियो न मिले तो प्लेबैक शुरू करके दोबारा खोजें चुनें।

### Install

Download `.crx` or `.zip` from [GitHub Releases](https://github.com/webLiang/Pornhub-Video-Downloader-Plugin-v3/releases).
