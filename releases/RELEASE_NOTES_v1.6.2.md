## v1.6.2

Compared to `v1.6.1`.

### Changes

- **docs: update README files with new video download sources and descriptions** (`7660f70`)

Shipped since previous tag (includes uncommitted files when present):

- **Popup UI:** popup/Popup.css, popup/Popup.test.tsx, popup/Popup.tsx, components/DownloadTaskCard.test.tsx, components/DownloadTaskCard.tsx, popup/version.test.ts, popup/version.ts
- **Download queue / HLS:** background/index.test.ts, background/index.ts, utils/video-download-core, storages/downloadHistoryStorage.ts, storages/downloadQueueStorage.ts, storages/downloadSettingsStorage.ts
- **Site extractors:** missav/resolveVideos.ts, shared/hlsMaster.test.ts, shared/hlsMaster.ts, sites/types.ts
- **Locales:** ar/messages.json, en/messages.json, es/messages.json, hi/messages.json, zh_CN/messages.json
- **Docs:** README.ar.md, README.en.md, README.es.md, README.hi.md, README.md

### Release highlights

### English

- Redesigned the popup: a download-settings bar (folder + tolerance summary), a quality list with Download and Copy on each item, click-to-rename filename, and a clearer empty state when no video is found. The queue header shows that up to 6 downloads can run at once.
- Download settings include missing-segment tolerance for HLS: complete-only, or allow 1% / 5% / 10% missing segments so a new task can still finish when a few segments fail.
- Queue cards now have Pause / Resume, a Save downloaded part button, and a ⋯ More menu to copy the source page URL, copy the media URL, or delete the task. Failed and “needs attention” states are labeled on the card.
- HLS downloads retry each segment up to 4 times. If some still fail, you can save a partial video; history marks it as partial with the missing-segment count.

### 简体中文

- 弹窗改版：顶部下载设置栏（默认目录 + 缺段容忍摘要）、清晰度列表（每项可下载/复制）、点击即可改文件名，以及没有资源时的空状态。队列标题标明最多同时下载 6 个任务。
- 下载设置可选择 HLS 缺段容忍：仅完整文件，或允许 1% / 5% / 10% 分片缺失，新任务在少量分片失败时仍可完成。
- 队列任务卡片增加暂停/继续、「保存已下载部分」，以及 ⋯ 更多菜单（复制来源页、复制资源地址、删除）。失败和「需要处理」会直接标在卡片上。
- HLS 每个分片最多重试 4 次；仍失败时可保存不完整视频，历史记录会标明缺段数量。

### Español

- Popup rediseñado: barra de ajustes de descarga (carpeta + tolerancia), lista de calidades con Descargar y Copiar en cada ítem, nombre de archivo editable y un estado vacío más claro. La cola indica hasta 6 descargas a la vez.
- Los ajustes permiten tolerancia de segmentos HLS faltantes: solo completo, o 1% / 5% / 10% para que la tarea termine si fallan pocos segmentos.
- Las tarjetas de la cola incluyen Pausar / Reanudar, Guardar la parte descargada y un menú ⋯ para copiar la URL de la página, copiar el recurso o eliminar. Los estados fallido y “necesita atención” se ven en la tarjeta.
- HLS reintenta cada segmento hasta 4 veces. Si algunos fallan, puedes guardar un vídeo parcial; el historial lo marca con el número de segmentos faltantes.

### العربية

- أُعيد تصميم النافذة: شريط إعدادات التنزيل (المجلد + نسبة التسامح)، قائمة جودات مع تنزيل ونسخ لكل عنصر، اسم ملف قابل للتعديل، وحالة فارغة أوضح. تُظهر القائمة أنه يمكن تشغيل حتى 6 تنزيلات معاً.
- تتيح الإعدادات التسامح مع مقاطع HLS الناقصة: اكتمال فقط، أو 1٪ / 5٪ / 10٪ حتى تكتمل المهمة إذا فشل عدد قليل من المقاطع.
- بطاقات القائمة تتضمن إيقاف/استئناف، حفظ الجزء المُنزَّل، وقائمة ⋯ لنسخ رابط الصفحة أو رابط الوسائط أو الحذف. تظهر حالتا الفشل و«يحتاج انتباهاً» على البطاقة.
- يعيد HLS محاولة كل مقطع حتى 4 مرات. إن بقي نقص يمكن حفظ فيديو جزئي، ويُعلَّم السجل بعدد المقاطع الناقصة.

### हिन्दी

- पॉपअप नया रूप: डाउनलोड सेटिंग बार (फ़ोल्डर + टॉलरेंस सारांश), हर आइटम पर Download/Copy के साथ क्वालिटी सूची, क्लिक करके फ़ाइल नाम, और कोई वीडियो न मिलने पर साफ़ खाली स्थिति। कतार में एक साथ अधिकतम 6 डाउनलोड दिखते हैं।
- डाउनलोड सेटिंग में HLS मिसिंग सेगमेंट टॉलरेंस: केवल पूरा फ़ाइल, या 1% / 5% / 10% कमी मान्य ताकि कुछ सेगमेंट फेल होने पर भी काम पूरा हो।
- कतार कार्ड में पॉज़/रिज्यूम, सेव डाउनलोडेड पार्ट, और ⋯ मेनू (स्रोत पेज URL, मीडिया URL कॉपी, या हटाएँ)। Failed और “needs attention” कार्ड पर दिखते हैं।
- HLS हर सेगमेंट को अधिकतम 4 बार फिर कोशिश करता है। फिर भी कमी हो तो आंशिक वीडियो सेव कर सकते हैं; इतिहास में missing segments गिने जाते हैं।

### Install

Download `.crx` or `.zip` from [GitHub Releases](https://github.com/webLiang/Pornhub-Video-Downloader-Plugin-v3/releases).
