## v1.6.7

Compared to `v1.6.6`.

### Changes

- **fix: stop popup notices from closing early on list updates** (`67fd42d`)
- **fix: keep AV01 downloads going after HTTP 429** (`a6218f4`)
  Rate-limited segments return to the queue instead of using up the four
  retries. After a 429 the task continues with at most 2 parallel requests.

Shipped since previous tag (includes uncommitted files when present):

- **Popup UI:** components/Toast.test.tsx, components/Toast.tsx
- **Download queue / HLS:** utils/video-download-core

### Release highlights

### English

- AV01 downloads keep going when the CDN rate-limits (HTTP 429). Those segments return to the queue instead of pausing after four failures. Normal downloads still run up to 10 at once; after a rate limit, at most 2 run at once.
- Popup notices stay on screen for their full time. Refreshing the download list no longer closes a notice early.

### 简体中文

- AV01 遇到 CDN 限流（HTTP 429）时会继续下载，这些分片回到队列，不会在 4 次失败后暂停。平时仍最多同时 10 个；限流后最多同时 2 个。
- 弹窗提示会显示满设定时间。下载列表刷新时不会把提示提前关掉。

### Español

- Las descargas de AV01 continúan cuando el CDN limita la velocidad (HTTP 429). Esos segmentos vuelven a la cola y la tarea no se pausa tras cuatro fallos. Lo normal sigue siendo hasta 10 a la vez; tras un límite, como máximo 2.
- Los avisos del popup permanecen el tiempo completo. Actualizar la lista de descargas ya no cierra un aviso antes de tiempo.

### العربية

- تستمر تنزيلات AV01 عندما يحد CDN المعدل (HTTP 429). تعود تلك المقاطع إلى قائمة الانتظار ولا تتوقف المهمة بعد أربع محاولات. التنزيل العادي يبقى حتى 10 معاً؛ بعد التقييد يصبح الحد 2.
- تبقى تنبيهات النافذة للمدة كاملة. تحديث قائمة التنزيل لم يعد يُغلق التنبيه مبكراً.

### हिन्दी

- CDN रेट-लिमिट (HTTP 429) पर AV01 डाउनलोड जारी रहता है। वे सेगमेंट कतार में वापस जाते हैं और चार असफलताओं पर काम नहीं रुकता। सामान्य रूप से एक साथ अधिकतम 10; लिमिट के बाद अधिकतम 2।
- पॉपअप सूचनाएँ पूरी अवधि तक रहती हैं। डाउनलोड सूची रीफ़्रेश होने पर सूचना जल्दी बंद नहीं होती।

### Install

Download `.crx` or `.zip` from [GitHub Releases](https://github.com/webLiang/Pornhub-Video-Downloader-Plugin-v3/releases).
