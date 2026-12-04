## v1.6.5

Compared to `v1.6.4`.

### Changes

- **fix: resume truncated HLS bodies so interrupted AV01 downloads can finish** (`e894614`)
  Keep interrupted HLS segment bytes and continue them with Range so 1080p
  AV01 downloads can finish. Speed and progress update about every 300ms.
  Co-authored-by: Cursor <cursoragent@cursor.com>

Shipped since previous tag (includes uncommitted files when present):

- **Download queue / HLS:** utils/video-download-core

### Release highlights

### English

- Fixed AV01 1080p downloads that paused after many segments failed. When the CDN cuts a large segment short, the download keeps the bytes already received and continues with a Range request. Speed and progress refresh about every 300ms while a segment is still downloading.

### 简体中文

- 修复 AV01 1080p 大量分片失败后下载被暂停的问题。CDN 中途掐断大分片时，会保留已收到的字节并用 Range 续传。速度和进度大约每 300 毫秒更新一次，不必等整片下完。

### Español

- Se corrigió la descarga en 1080p de AV01 que se pausaba tras fallar muchos segmentos. Si el CDN corta un segmento grande, se conservan los bytes ya recibidos y se continúa con una petición Range. La velocidad y el progreso se actualizan cada 300 ms mientras el segmento sigue descargándose.

### العربية

- تم إصلاح تنزيلات AV01 بدقة 1080p التي كانت تتوقف بعد فشل عدد كبير من المقاطع. إذا قطع CDN مقطعاً كبيراً، يُحتفظ بالبايتات المستلمة ويُستكمل الطلب بـ Range. تتحدث السرعة والتقدم كل 300 مللي ثانية أثناء وصول المقطع.

### हिन्दी

- AV01 1080p डाउनलोड ठीक किया गया, जो कई सेगमेंट फेल होने पर रुक जाता था। CDN बड़ा सेगमेंट बीच में काट दे तो पहले से मिले बाइट रखे जाते हैं और Range से आगे जारी रहता है। सेगमेंट आते समय गति और प्रगति लगभग हर 300ms पर अपडेट होती है।

### Install

Download `.crx` or `.zip` from [GitHub Releases](https://github.com/webLiang/Pornhub-Video-Downloader-Plugin-v3/releases).
