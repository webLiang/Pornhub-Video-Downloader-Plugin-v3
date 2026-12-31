# Pornhub Video Downloader — मल्टी-रेज़ोल्यूशन डाउनलोड

**भाषाएँ / Languages**

[中文](README.zh_CN.md) · [English](README.md) · [Español](README.es.md) · **[हिन्दी](README.hi.md)** · [العربية](README.ar.md)

Chrome एक्सटेंशन, Pornhub वीडियो डाउनलोड के लिए, और Xvideos, XNXX, xHamster, RedTube, MissAV, 123AV, AV01, NJAV, Tangxin Vlog, Rou.video, Huangguo, Huangguo H5 तथा Huangdou से मल्टी-रेज़ोल्यूशन डाउनलोड के लिए।

[मूल प्रोजेक्ट](https://github.com/zgao264/Pornhub-Video-Downloader-Plugin) का रखरखाव रुकने और Manifest V2 के डिप्रिकेट होने के बाद यह रिपॉज़िटरी जारी है।

<h3 align="center">
  <a href="https://github.com/webLiang/chrome-extension-boilerplate-ai"><b>chrome-extension-boilerplate-ai</b></a> पर आधारित
</h3>

<p align="center">
  यह प्रोजेक्ट उसी टेम्पलेट पर बना है — <b>Vite 8</b>, Manifest V3, और एक सपाट संरचना जो AI कोडिंग एजेंट के लिए आसान है।<br/>
  प्रोडक्शन बिल्ड आमतौर पर ~100–300ms।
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

## 1. मल्टी-रेज़ोल्यूशन डाउनलोड + स्क्रीनशॉट

- समर्थित साइटों पर **कई क्वालिटी** (जैसे 720p, 1080p) चुनकर डाउनलोड कर सकते हैं।
- एक्सटेंशन वीडियो पेज में JS inject करके वास्तविक stream URL निकालता है और डाउनलोड लिंक बनाता है।

<p align="center">
  <img src="./images/ScreenShot_2026-01-30_115236_135.png" alt="Pornhub वीडियो डाउनलोडर का मल्टी-रेज़ोल्यूशन चयन" width="256" />
</p>

---

## 2. मोबाइल पर एक्सटेंशन सपोर्ट करने वाले ब्राउज़र (महत्वपूर्ण)

मोबाइल/टैबलेट पर उपयोग के लिए ऐसा ब्राउज़र चाहिए जो एक्सटेंशन इंस्टॉल करने दे। अनुशंसित:

| प्लेटफ़ॉर्म | अनुशंसा |
|-----------|---------|
| **मोबाइल** | **[Quetta](https://www.quetta.net/)** — Chrome एक्सटेंशन सपोर्ट और बिल्ट-इन वीडियो क्षमता |

> **मोबाइल URL (बुकमार्क करें):** **https://www.quetta.net/**  
> **PC वीडियो डाउनलोडर एक्सटेंशन:** **https://www.quetta.net/products/pcextension**

<p align="center">
  <a href="https://www.quetta.net/">
    <img src="./images/hi/quetta-android.webp" alt="Android के लिए Quetta ब्राउज़र में Chrome एक्सटेंशन और विज्ञापन ब्लॉक करने की सुविधा" width="560" />
  </a>
</p>

Quetta एक आधिकारिक मल्टी-प्लेटफ़ॉर्म वीडियो डाउनलोडर एक्सटेंशन भी देता है — **YouTube · Twitter/X · Facebook · Bilibili · TikTok · Instagram · Vimeo** आदि पर काम करता है, और इस प्लगइन का डेस्कटॉप पर बढ़िया साथी है।

<p align="center">
  <a href="https://www.quetta.net/products/pcextension">
    <img src="./images/hi/quetta-video-downloader.webp" alt="Chrome के लिए Quetta वीडियो डाउनलोडर से मुफ़्त और तेज़ डाउनलोड" width="560" />
  </a>
</p>

---

## डाउनलोड और इंस्टॉल

- **ZIP डाउनलोड:** [Releases — Pornhub-Video-Downloader-Plugin.zip](https://github.com/webLiang/Pornhub-Video-Downloader-Plugin-v3/releases)

### Chrome

1. `chrome://extensions/` खोलें
2. **Developer mode** ऑन करें
3. **Load unpacked** पर क्लिक करें और एक्सट्रैक्ट किए हुए फ़ोल्डर को चुनें

<p align="center">
  <img src="./images/usage.png" alt="Chrome में Pornhub वीडियो डाउनलोडर लोड करना" width="480" />
</p>

### अन्य Chromium ब्राउज़र (जैसे 360)

- **.crx** डाउनलोड करके ब्राउज़र में ड्रैग करके इंस्टॉल करें।

---

## जिन साइटों से डाउनलोड हो सकता है

नीचे दी साइटों के वीडियो डाउनलोड हो सकते हैं। लिस्टेड होस्ट के भाषा सबडोमेन भी शामिल हैं (जैसे `cn.pornhub.com`, `de.pornhub.com`, `fr.pornhub.com`, `es.pornhub.com`)। मैच रजिस्ट्रबल डोमेन से होता है, यानी होस्टनेम के आखिरी दो लेबल। अलग से रजिस्टर किए देश/क्षेत्र डोमेन नीचे दिए हैं।

| साइट | डोमेन |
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
| Tangxin Vlog | tangxinvlog.app |
| Rou.video | rou.video |
| Huangguo | huangguoai.com · huangguoai.io · adihsppe.cc · dfyywnzli.cc · hdylxmbk.cc · ediayikma.cc |
| Huangguo H5 | hgdjh64.lol · hgdjh65.lol |
| Huangdou H5 | iwgsqufx.cc · roufquunbu.cc · ahievheved.cc · nbsito.top · tideember.cc · momodrift.top · zuzuspot.top · zuzucast.top · glowcanvas.cc · eyeonneb.cc |

123AV: मौजूदा प्लेयर डोमेन अपने आप पहचानता है और HLS डाउनलोड के लिए उसी के Origin/Referer हेडर इस्तेमाल करता है।

AV01: `/jp/video/{id}/...` जैसा वॉच पेज खोलें। डाउनलोड प्लेयर वाला ही HLS मैनिफेस्ट इस्तेमाल करता है।

NJAV: `/zh/xvideos/{code}` जैसा वॉच पेज खोलें।

SexTB पर डाउनलोड तभी काम करता है जब आपने F4 सर्वर चुना हो। अगर वीडियो कई भागों में है, तो पहले पेज पर अपनी पसंद का भाग चुनें और फिर एक्सटेंशन खोलें।

Huangdou: https://hdmgdj.com/ से H5 देखने का लिंक खोलें, एपिसोड चलाएँ और फिर एक्सटेंशन खोलें। पता सूची वाले पृष्ठ पर वीडियो नहीं है।

Huangguo: इन डोमेन के वॉच पेज पर एक्सटेंशन खोलें। `00b4b.adihsppe.cc` और `0b5041.dfyywnzli.cc` जैसे बदलते सबडोमेन रजिस्ट्रबल डोमेन से मेल खाते हैं। `hgai12.com`, `huangguoai.pages.dev` और `huang-guo.pages.dev` सिर्फ पता दिखाते हैं, उन पर वीडियो नहीं है।

Huangguo पर कई एपिसोड वाली सीरीज़ का कोई भी एपिसोड खोलें और एक्सटेंशन में **पूरी सीरीज़ डाउनलोड करें** चुनें। एपिसोड क्रम से कतार में जुड़ते हैं। इसके बाद आप टैब बंद कर सकते हैं। जो एपिसोड पहले से कतार में हैं, डाउनलोड हो रहे हैं या रुके हुए हैं, वे दोबारा नहीं जुड़ते। हर डाउनलोड शुरू होते समय नया लिंक मिलता है।

Huangguo H5: `/pc/pages/player/player` खोलें (मोबाइल पर `/pages/player/player`)। `120314.hgdjh65.lol` जैसा होस्ट `hgdjh65.lol` से मेल खाता है; `hgdjh64.lol` दूसरा लाइव फ्रंट है। `dj687.com`, `hgdj90.com` और `hgdj92.com` डाउनलोड या पता पृष्ठ हैं, उन पर प्लेयर नहीं है।

---

## अपडेट रिकॉर्ड

| वर्ज़न | नोट्स |
|------|------|
| v1.0.3 | xnxx.com सपोर्ट |
| v1.0.4 | xhamster.com सपोर्ट |
| v1.0.5 | xvideos/xnxx के लिए 1080p और m3u8, UI सुधार |
| v1.0.7 | अन्य साइटों पर popup error होने पर remote version गलत दिखने की समस्या ठीक |
| v1.0.8 | ऑटोमेटेड crx build |
| v1.0.9 | redtube.com सपोर्ट |
| v1.0.10 | मल्टी-डोमेन: xvv1deos.com, xnxx.es, xhamster42.desi, xhamster1.desi |
| v1.0.11 | डाउनलोड फ़ाइल नाम सुधार |
| v1.0.12 | PC साइट पर फ़ाइल नाम सुधार |
| v1.0.15 | xvideos.com नियम सुधार |
| v1.2.0 | missav.ws / missav.live / 123av.com HLS डाउनलोड |
| todo | प्लान्ड सपोर्ट: [spankbang.com](https://spankbang.com/) |

---

## इस प्रोजेक्ट को सपोर्ट करें

**अगर इस प्लगइन ने आपका समय बचाया, तो कृपया इस रेपो को Star करें** — रखरखाव का सबसे तेज़ समर्थन यही है, और इससे और लोग इसे ढूँढ पाते हैं।

**[Star webLiang/Pornhub-Video-Downloader-Plugin-v3](https://github.com/webLiang/Pornhub-Video-Downloader-Plugin-v3)**

<div align="center">

<img src="./images/star-pornhub-video-downloader.gif" alt="GitHub पर इस रिपॉजिटरी को Star कैसे करें" width="760" />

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

## और Chrome एक्सटेंशन

इसी लेखक के अन्य ओपन-सोर्स टूल:

| एक्सटेंशन | विवरण |
|-----------|------|
| [DevTools Unlock](https://github.com/webLiang/devtools-unlock) | डिबगिंग ब्लॉक करने वाली साइटों पर DevTools वापस चालू करें (जैसे disable-devtool)। |
| [Header Modify](https://github.com/webLiang/header-modify-extention) | मौजूदा साइट के रिक्वेस्ट हेडर बदलें, iframes सहित। |
