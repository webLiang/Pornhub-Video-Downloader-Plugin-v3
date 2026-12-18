## v1.6.9

Compared to `v1.6.8`.

### Changes

- **feat(chrome-ext-videodownload): add simultaneous download limit setting for video queue** (`4075cc4`)
- **fix(chrome-extension-video): support AV01 websocket transport and CDN origin updates** (`260ccb7`)

Shipped since previous tag (includes uncommitted files when present):

- **Popup UI:** popup/Popup.css, popup/Popup.test.tsx, popup/Popup.tsx
- **Download queue / HLS:** background/index.test.ts, background/index.ts, storages/downloadSettingsStorage.test.ts, storages/downloadSettingsStorage.ts, utils/video-download-core
- **Site extractors:** av01/extractWatch.test.ts, av01/extractWatch.ts, av01/getUrls.test.ts, av01/resolveVideos.ts
- **Locales:** ar/messages.json, en/messages.json, es/messages.json, hi/messages.json, zh_CN/messages.json

### Release highlights

### English

- Download settings can limit simultaneous videos from 1 to 6. Extra videos wait in the queue and start when a download finishes or fails.
- Fixed AV01 pages that failed with “Could not read video resources.” Detection follows the player’s current CDN. Videos that send segments over the page websocket are read from that page, including after the watch tab is closed.

### 简体中文

- 下载设置可把同时下载数改成 1 到 6。多出来的任务会排队，当前任务完成或失败后自动开始下一个。
- 修复 AV01 提示「无法读取视频资源」的问题。识别会跟随播放器当前的 CDN。通过页面 WebSocket 传分片的视频改为从播放页读取，关掉播放页后也能继续下。

### Español

- Los ajustes permiten de 1 a 6 descargas a la vez. El resto espera en la cola y empieza cuando una descarga termina o falla.
- Se corrigieron las páginas de AV01 que fallaban con “Could not read video resources”. La detección sigue el CDN actual del reproductor. Los vídeos que envían segmentos por el websocket de la página se leen desde esa página, también si cierras la pestaña.

### العربية

- تتيح الإعدادات تحديد التنزيلات المتزامنة من 1 إلى 6. تنتظر المهام الإضافية حتى ينتهي تنزيل أو يفشل.
- تم إصلاح صفحات AV01 التي كانت تفشل برسالة “Could not read video resources”. يتبع الاكتشاف شبكة CDN الحالية للمشغّل. الفيديوهات التي ترسل المقاطع عبر websocket الصفحة تُقرأ من تلك الصفحة، حتى بعد إغلاق تبويب المشاهدة.

### हिन्दी

- सेटिंग में एक साथ 1 से 6 डाउनलोड चुने जा सकते हैं। बाकी कतार में रहते हैं और एक के पूरा होने या विफल होने पर शुरू होते हैं।
- AV01 पेज ठीक किए गए जो “Could not read video resources” दिखाकर फेल हो जाते थे। पहचान प्लेयर के मौजूदा CDN का अनुसरण करती है। पेज वेबसॉकेट से सेगमेंट भेजने वाले वीडियो उसी पेज से पढ़े जाते हैं, वॉच टैब बंद होने के बाद भी।

### Install

Download `.crx` or `.zip` from [GitHub Releases](https://github.com/webLiang/Pornhub-Video-Downloader-Plugin-v3/releases).
