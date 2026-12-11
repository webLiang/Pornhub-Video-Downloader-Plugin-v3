## v1.6.8

Compared to `v1.6.7`.

### Changes

- **fix: keep AV01 downloads going when init URLs 404 or playlists are cut off** (`5621458`)

Shipped since previous tag (includes uncommitted files when present):

- **Download queue / HLS:** utils/video-download-core

### Release highlights

### English

- Fixed AV01 downloads that failed before any segment arrived. Init and media files now use the player /hls path instead of a storage path that returns HTTP 404. Playlists are read from the open watch page, so a busy CDN no longer cuts the list off and fails the task at 0%.

### 简体中文

- 修复 AV01 还没开始下分片就失败的问题。初始化和媒体文件改为播放器使用的 /hls 路径，不再请求会返回 HTTP 404 的存储路径。播放列表改由已打开的播放页读取，CDN 忙碌时不会再把列表掐断并让任务停在 0%。

### Español

- Se corrigieron las descargas de AV01 que fallaban antes de cualquier segmento. Los archivos de inicio y de medios usan la ruta /hls del reproductor, no una ruta de almacenamiento que responde HTTP 404. La lista se lee desde la página abierta, así que un CDN ocupado ya no la corta y deja la tarea en 0%.

### العربية

- تم إصلاح تنزيلات AV01 التي كانت تفشل قبل أي مقطع. تستخدم ملفات التهيئة والوسائط مسار /hls الخاص بالمشغّل بدلاً من مسار تخزين يعيد HTTP 404. تُقرأ قائمة التشغيل من صفحة المشاهدة المفتوحة، فلا يقطعها CDN المشغول ويفشل المهمة عند 0٪.

### हिन्दी

- AV01 डाउनलोड ठीक किए गए जो किसी सेगमेंट से पहले ही फेल हो जाते थे। इनिट और मीडिया फ़ाइलें अब प्लेयर वाला /hls पथ इस्तेमाल करती हैं, वह स्टोरेज पथ नहीं जो HTTP 404 देता है। प्लेलिस्ट खुले वॉच पेज से पढ़ी जाती है, इसलिए व्यस्त CDN सूची काटकर काम को 0% पर नहीं गिराता।

### Install

Download `.crx` or `.zip` from [GitHub Releases](https://github.com/webLiang/Pornhub-Video-Downloader-Plugin-v3/releases).
