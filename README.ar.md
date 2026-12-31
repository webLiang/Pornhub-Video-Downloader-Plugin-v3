# Pornhub Video Downloader — تنزيل متعدد الدقة

**اللغات / Languages**

[中文](README.zh_CN.md) · [English](README.md) · [Español](README.es.md) · [हिन्दी](README.hi.md) · **[العربية](README.ar.md)**

إضافة Chrome لتنزيل فيديو Pornhub، والتنزيل بدقات متعددة من Xvideos وXNXX وxHamster وRedTube وMissAV و123AV وAV01 وNJAV وTangxin Vlog وRou.video وHuangguo وHuangguo H5 وHuangdou.

يستمر هذا المستودع بعد توقف صيانة [المشروع الأصلي](https://github.com/zgao264/Pornhub-Video-Downloader-Plugin) وإيقاف Manifest V2.

<h3 align="center">
  مبني على <a href="https://github.com/webLiang/chrome-extension-boilerplate-ai"><b>chrome-extension-boilerplate-ai</b></a>
</h3>

<p align="center">
  هذا المشروع مبني على هذا القالب — <b>Vite 8</b> وManifest V3 وبنية أبسط يسهل على وكلاء الذكاء الاصطناعي تعديلها.<br/>
  بناء الإنتاج عادةً حوالي 100–300ms.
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

## 1. تنزيل متعدد الدقة + لقطة شاشة

- على المواقع المدعومة يمكنك اختيار **عدة مستويات جودة** (مثل 720p و1080p) وتنزيل الفيديو.
- تقوم الإضافة بحقن JS داخل صفحة الفيديو لاستخراج رابط البث الحقيقي وتوليد رابط التنزيل.

<p align="center">
  <img src="./images/ScreenShot_2026-01-30_115236_135.png" alt="واجهة اختيار الدقة في أداة تنزيل فيديو Pornhub" width="256" />
</p>

---

## 2. متصفحات جوّال تدعم الإضافات (مهم)

لاستخدام الإضافة على الهاتف/الجهاز اللوحي، تحتاج إلى متصفح يدعم تثبيت الإضافات. الموصى به:

| المنصة | التوصية |
|------|---------|
| **الجوال** | **[Quetta](https://www.quetta.net/)** — يدعم إضافات Chrome ويحتوي على ميزات فيديو مدمجة |

> **رابط الجوال (احفظه):** **https://www.quetta.net/**  
> **إضافة تنزيل الفيديو على الكمبيوتر:** **https://www.quetta.net/products/pcextension**

<p align="center">
  <a href="https://www.quetta.net/">
    <img src="./images/ar/quetta-android.webp" alt="متصفح Quetta لأندرويد مع دعم إضافات Chrome وحظر الإعلانات" width="560" />
  </a>
</p>

تقدّم Quetta أيضًا إضافة رسمية لتنزيل الفيديو متعددة المنصات — تعمل على **YouTube · Twitter/X · Facebook · Bilibili · TikTok · Instagram · Vimeo** والمزيد، وهي رفيق عملي لهذه الإضافة على سطح المكتب.

<p align="center">
  <a href="https://www.quetta.net/products/pcextension">
    <img src="./images/ar/quetta-video-downloader.webp" alt="إضافة Quetta لمتصفح Chrome لتنزيل الفيديو بسرعة ومجانًا" width="560" />
  </a>
</p>

---

## التحميل والتثبيت

- **تحميل ZIP:** [Releases — Pornhub-Video-Downloader-Plugin.zip](https://github.com/webLiang/Pornhub-Video-Downloader-Plugin-v3/releases)

### Chrome

1. افتح `chrome://extensions/`
2. فعّل **وضع المطوّر**
3. اضغط **Load unpacked** واختر مجلد الإضافة بعد فك الضغط

<p align="center">
  <img src="./images/usage.png" alt="تحميل أداة تنزيل فيديو Pornhub في Chrome" width="480" />
</p>

### متصفحات Chromium الأخرى

- حمّل ملف **.crx** ثم اسحبه إلى المتصفح لتثبيته.

---

## مواقع يمكن التنزيل منها

يمكن تنزيل الفيديو من المواقع في الجدول أدناه. تُدرج أيضًا النطاقات الفرعية اللغوية للمضيف المذكور (مثل `cn.pornhub.com` و`de.pornhub.com` و`fr.pornhub.com` و`es.pornhub.com`). تعتمد المطابقة على النطاق القابل للتسجيل: آخر جزأين من اسم المضيف. النطاقات الخاصة بدول ومسجّلة بشكل مستقل مذكورة أدناه.

| الموقع | النطاقات |
|--------|----------|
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

123AV: يتعرف تلقائيًا على نطاق المشغّل الحالي ويستخدم ترويسات Origin/Referer الخاصة به لتنزيل HLS.

AV01: افتح صفحة مشاهدة مثل `/jp/video/{id}/...`. يستخدم التنزيل نفس قائمة HLS الخاصة بالمشغّل.

NJAV: افتح صفحة مشاهدة مثل `/zh/xvideos/{code}`.

على SexTB، لا يعمل التنزيل إلا عند اختيار خادم F4. إذا كان الفيديو مقسّمًا إلى عدة أجزاء، فاختر الجزء المطلوب في صفحة المشاهدة ثم افتح الإضافة.

Huangdou: افتح أحد روابط المشاهدة H5 من https://hdmgdj.com/ وشغّل الحلقة ثم افتح الإضافة. صفحة العناوين نفسها لا تحتوي على فيديو.

Huangguo: افتح صفحة المشاهدة على هذه النطاقات. النطاقات الفرعية المتبدلة مثل `00b4b.adihsppe.cc` و`0b5041.dfyywnzli.cc` تطابق النطاق القابل للتسجيل. صفحات `hgai12.com` و`huangguoai.pages.dev` و`huang-guo.pages.dev` تنشر العناوين فقط ولا تحتوي على فيديو.

في صفحة مشاهدة مسلسل متعدد الحلقات على Huangguo، افتح الإضافة واختر **تنزيل المسلسل كاملًا**. تُضاف الحلقات بالترتيب، ويمكنك إغلاق علامة التبويب بعد إضافتها. تتخطى الإضافة الحلقات التي تنتظر التنزيل أو يجري تنزيلها أو أُوقف تنزيلها مؤقتًا، وتجلب رابطًا جديدًا عند بدء تنزيل كل حلقة.

Huangguo H5: افتح `/pc/pages/player/player` (وعلى الهاتف `/pages/player/player`). مضيف مثل `120314.hgdjh65.lol` يطابق `hgdjh65.lol`، و`hgdjh64.lol` هو الواجهة الحية الأخرى. `dj687.com` و`hgdj90.com` و`hgdj92.com` صفحات تنزيل أو عناوين وليس فيها مشغل.

---

## سجل التحديثات

| الإصدار | الملاحظات |
|--------|-----------|
| v1.0.3 | دعم xnxx.com |
| v1.0.4 | دعم xhamster.com |
| v1.0.5 | دعم 1080p و m3u8 لـ xvideos/xnxx وتحسين الواجهة |
| v1.0.7 | إصلاح عرض النسخة البعيدة بشكل خاطئ عند خطأ popup في مواقع أخرى |
| v1.0.8 | بناء crx تلقائي |
| v1.0.9 | دعم redtube.com |
| v1.0.10 | دعم تعدد النطاقات: xvv1deos.com، xnxx.es، xhamster42.desi، xhamster1.desi |
| v1.0.11 | تحسين اسم ملف التنزيل |
| v1.0.12 | تحسين اسم ملف التنزيل على الكمبيوتر |
| v1.0.15 | إصلاح قواعد xvideos.com |
| v1.2.0 | دعم تنزيل HLS على missav.ws / missav.live / 123av.com |
| todo | دعم مخطط له: [spankbang.com](https://spankbang.com/) |

---

## ادعم هذا المشروع

**إذا وفّر لك هذا الإضافة وقتاً، يرجى وضع نجمة على المستودع** — هذه أسرع طريقة لدعم الصيانة ومساعدة الآخرين على اكتشافه.

**[Star webLiang/Pornhub-Video-Downloader-Plugin-v3](https://github.com/webLiang/Pornhub-Video-Downloader-Plugin-v3)**

<div align="center">

<img src="./images/star-pornhub-video-downloader.gif" alt="كيفية وضع نجمة على هذا المستودع في GitHub" width="760" />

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

## المزيد من إضافات Chrome

أدوات مفتوحة المصدر أخرى من نفس المؤلف:

| الإضافة | الوصف |
|---------|-------|
| [DevTools Unlock](https://github.com/webLiang/devtools-unlock) | استعادة أدوات المطوّر على المواقع التي تمنع التصحيح (مثل disable-devtool). |
| [Header Modify](https://github.com/webLiang/header-modify-extention) | تعديل ترويسات الطلب للموقع الحالي، بما في ذلك الإطارات المضمّنة (iframes). |
