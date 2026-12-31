## v1.7.0

Compared to `v1.6.9`.

### Changes

- **docs: localize README banners and compact language navigation** (`da2cf19`)
- **feat: queue full Huangguo series, support SexTB F4 and fix AV01 downloads** (`a079b5a`)

Shipped since previous tag (includes uncommitted files when present):

- **Popup UI:** popup/Popup.css, popup/Popup.test.tsx, popup/Popup.tsx, components/DownloadTaskCard.test.tsx, components/DownloadTaskCard.tsx
- **Download queue / HLS:** background/index.test.ts, background/index.ts, storages/downloadQueueStorage.test.ts, storages/downloadQueueStorage.ts
- **Site extractors:** av01/getUrls.test.ts, av01/resolveVideos.ts, huangguo/bridge.ts, huangguo/getUrls.test.ts, huangguo/getUrls.ts, huangguo/pageBridge.ts, sites/index.ts, sextb/getUrls.test.ts, … (11 files)
- **Locales:** ar/messages.json, en/messages.json, es/messages.json, hi/messages.json, zh_CN/messages.json
- **Docs:** README.ar.md, README.en.md, README.es.md, README.hi.md, README.md, README.zh_CN.md, ar/quetta-android.webp, ar/quetta-video-downloader.webp, … (16 files)

### Release highlights

### English

- On Huangguo, select “Download full series” from any episode. The queue adds episodes in order, skips those already queued, downloading or paused, and keeps running after you close the tab.
- SexTB now supports downloads from the selected F4 player. For videos with multiple parts, choose the part you want before opening the extension.
- If AV01 cannot load either the main playlist or its backup, the popup reports the error so you can retry the scan.
- Switch languages from a single row in the README. All five languages have smaller, clickable Quetta banners linking to the Android browser and Chrome extension.

### 简体中文

- 在黄果任意一集的播放页点击「下载整部剧」，即可按集号加入队列。已在等待、下载中或已暂停的集数会自动跳过，关掉播放页后仍可继续下载。
- 新增 SexTB 当前选中 F4 线路的下载支持。分段视频请先在播放页选好分段，再打开插件。
- 修复 AV01 主播放列表和备用列表均获取失败时误报「未找到视频」的问题。弹窗会提示获取失败，可点击「重试」。
- 项目主页的语言切换改为横排。五种语言各有对应的 Quetta 配图，点击即可前往安卓浏览器或 Chrome 扩展页面。

### Español

- En Huangguo, pulsa «Descargar la serie completa» desde cualquier episodio. Los episodios se añaden en orden y se omiten los que ya están en espera, en descarga o en pausa. Puedes cerrar la pestaña.
- En SexTB ya puedes descargar desde el reproductor F4 seleccionado. Si el video tiene varias partes, elige la que quieras antes de abrir la extensión.
- Si AV01 no puede cargar ni la lista principal ni la de respaldo, la ventana de la extensión muestra el error y permite volver a buscar.
- El README reúne los idiomas en una sola fila. En los cinco idiomas, las imágenes de Quetta enlazan al navegador para Android y a la extensión de Chrome.

### العربية

- في Huangguo، اختر «تنزيل المسلسل كاملًا» من أي حلقة. تُضاف الحلقات بالترتيب مع تخطّي الحلقات المنتظرة أو الجاري تنزيلها أو المتوقفة مؤقتًا. يستمر التنزيل بعد إغلاق التبويب.
- يمكنك الآن التنزيل من مشغّل F4 المحدد في SexTB. إذا كان الفيديو مقسّمًا إلى أجزاء، فاختر الجزء المطلوب قبل فتح الإضافة.
- إذا تعذّر تحميل قائمتي التشغيل الأساسية والاحتياطية في AV01، تعرض النافذة الخطأ وتتيح لك إعادة المحاولة.
- يمكنك تبديل اللغات من صف واحد في README. وفي اللغات الخمس، تنقلك صور Quetta إلى صفحتي متصفح أندرويد وإضافة Chrome.

### हिन्दी

- Huangguo पर किसी भी एपिसोड से “पूरी सीरीज़ डाउनलोड करें” चुनें। एपिसोड क्रम से जुड़ते हैं। जो पहले से कतार में हैं, डाउनलोड हो रहे हैं या रुके हुए हैं, वे दोबारा नहीं जुड़ते। टैब बंद करने पर भी डाउनलोड चलता रहता है।
- अब SexTB पर चुने हुए F4 प्लेयर से डाउनलोड कर सकते हैं। अगर वीडियो के कई हिस्से हैं, तो एक्सटेंशन खोलने से पहले मनचाहा हिस्सा चुनें।
- AV01 की मुख्य और वैकल्पिक प्लेलिस्ट दोनों लोड न होने पर पॉपअप में त्रुटि दिखती है और आप फिर से स्कैन कर सकते हैं।
- README में अब पाँचों भाषाओं के लिंक एक ही पंक्ति में हैं। हर भाषा में Quetta की तस्वीरों से Android ब्राउज़र और Chrome एक्सटेंशन के पेज खुलते हैं।

### Install

Download `.crx` or `.zip` from [GitHub Releases](https://github.com/webLiang/Pornhub-Video-Downloader-Plugin-v3/releases).
