#!/usr/bin/env node
/**
 * Build CRX/ZIP artifacts and create a GitHub Release with auto-generated notes.
 * Notes: detailed git Changes + multilingual user-facing highlights (not raw i18n key diffs).
 */
import { execFileSync, execSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const LOCALES_DIR = path.join(ROOT, 'public', '_locales');
const RELEASES_DIR = path.join(ROOT, 'releases');
const REPO = 'webLiang/Pornhub-Video-Downloader-Plugin-v3';
const RELEASES_URL = `https://github.com/${REPO}/releases`;

/** Section headings for multilingual release summaries. */
const LOCALE_SECTION_TITLES = {
  en: 'English',
  zh_CN: '简体中文',
  es: 'Español',
  ar: 'العربية',
  hi: 'हिन्दी',
};

/** Fallback line when commits exist but no mapped highlights were detected. */
const GENERIC_IMPROVEMENTS = {
  en: 'Bug fixes and performance improvements.',
  zh_CN: '问题修复与性能优化。',
  es: 'Correcciones de errores y mejoras de rendimiento.',
  ar: 'إصلاحات للأخطاء وتحسينات في الأداء.',
  hi: 'बग फ़िक्स और प्रदर्शन में सुधार।',
};

/**
 * User-facing release bullets per theme and locale.
 * Extend when adding major UI features so multilingual sections stay accurate.
 */
const THEME_HIGHLIGHTS = {
  huangguoSeries: {
    en: 'On Huangguo, select “Download full series” from any episode. The queue adds episodes in order, skips those already queued, downloading or paused, and keeps running after you close the tab.',
    zh_CN: '在黄果任意一集的播放页点击「下载整部剧」，即可按集号加入队列。已在等待、下载中或已暂停的集数会自动跳过，关掉播放页后仍可继续下载。',
    es: 'En Huangguo, pulsa «Descargar la serie completa» desde cualquier episodio. Los episodios se añaden en orden y se omiten los que ya están en espera, en descarga o en pausa. Puedes cerrar la pestaña.',
    ar: 'في Huangguo، اختر «تنزيل المسلسل كاملًا» من أي حلقة. تُضاف الحلقات بالترتيب مع تخطّي الحلقات المنتظرة أو الجاري تنزيلها أو المتوقفة مؤقتًا. يستمر التنزيل بعد إغلاق التبويب.',
    hi: 'Huangguo पर किसी भी एपिसोड से “पूरी सीरीज़ डाउनलोड करें” चुनें। एपिसोड क्रम से जुड़ते हैं। जो पहले से कतार में हैं, डाउनलोड हो रहे हैं या रुके हुए हैं, वे दोबारा नहीं जुड़ते। टैब बंद करने पर भी डाउनलोड चलता रहता है।',
  },
  sextbF4: {
    en: 'SexTB now supports downloads from the selected F4 player. For videos with multiple parts, choose the part you want before opening the extension.',
    zh_CN: '新增 SexTB 当前选中 F4 线路的下载支持。分段视频请先在播放页选好分段，再打开插件。',
    es: 'En SexTB ya puedes descargar desde el reproductor F4 seleccionado. Si el video tiene varias partes, elige la que quieras antes de abrir la extensión.',
    ar: 'يمكنك الآن التنزيل من مشغّل F4 المحدد في SexTB. إذا كان الفيديو مقسّمًا إلى أجزاء، فاختر الجزء المطلوب قبل فتح الإضافة.',
    hi: 'अब SexTB पर चुने हुए F4 प्लेयर से डाउनलोड कर सकते हैं। अगर वीडियो के कई हिस्से हैं, तो एक्सटेंशन खोलने से पहले मनचाहा हिस्सा चुनें।',
  },
  av01PlaylistRetry: {
    en: 'If AV01 cannot load either the main playlist or its backup, the popup reports the error so you can retry the scan.',
    zh_CN: '修复 AV01 主播放列表和备用列表均获取失败时误报「未找到视频」的问题。弹窗会提示获取失败，可点击「重试」。',
    es: 'Si AV01 no puede cargar ni la lista principal ni la de respaldo, la ventana de la extensión muestra el error y permite volver a buscar.',
    ar: 'إذا تعذّر تحميل قائمتي التشغيل الأساسية والاحتياطية في AV01، تعرض النافذة الخطأ وتتيح لك إعادة المحاولة.',
    hi: 'AV01 की मुख्य और वैकल्पिक प्लेलिस्ट दोनों लोड न होने पर पॉपअप में त्रुटि दिखती है और आप फिर से स्कैन कर सकते हैं।',
  },
  readmeBanners: {
    en: 'Switch languages from a single row in the README. All five languages have smaller, clickable Quetta banners linking to the Android browser and Chrome extension.',
    zh_CN: '项目主页的语言切换改为横排。五种语言各有对应的 Quetta 配图，点击即可前往安卓浏览器或 Chrome 扩展页面。',
    es: 'El README reúne los idiomas en una sola fila. En los cinco idiomas, las imágenes de Quetta enlazan al navegador para Android y a la extensión de Chrome.',
    ar: 'يمكنك تبديل اللغات من صف واحد في README. وفي اللغات الخمس، تنقلك صور Quetta إلى صفحتي متصفح أندرويد وإضافة Chrome.',
    hi: 'README में अब पाँचों भाषाओं के लिंक एक ही पंक्ति में हैं। हर भाषा में Quetta की तस्वीरों से Android ब्राउज़र और Chrome एक्सटेंशन के पेज खुलते हैं।',
  },
  popupRedesign: {
    en: 'Redesigned the popup: a download-settings bar (folder + tolerance summary), a quality list with Download and Copy on each item, click-to-rename filename, and a clearer empty state when no video is found. The queue header shows that up to 6 downloads can run at once.',
    zh_CN: '弹窗改版：顶部下载设置栏（默认目录 + 缺段容忍摘要）、清晰度列表（每项可下载/复制）、点击即可改文件名，以及没有资源时的空状态。队列标题标明最多同时下载 6 个任务。',
    es: 'Popup rediseñado: barra de ajustes de descarga (carpeta + tolerancia), lista de calidades con Descargar y Copiar en cada ítem, nombre de archivo editable y un estado vacío más claro. La cola indica hasta 6 descargas a la vez.',
    ar: 'أُعيد تصميم النافذة: شريط إعدادات التنزيل (المجلد + نسبة التسامح)، قائمة جودات مع تنزيل ونسخ لكل عنصر، اسم ملف قابل للتعديل، وحالة فارغة أوضح. تُظهر القائمة أنه يمكن تشغيل حتى 6 تنزيلات معاً.',
    hi: 'पॉपअप नया रूप: डाउनलोड सेटिंग बार (फ़ोल्डर + टॉलरेंस सारांश), हर आइटम पर Download/Copy के साथ क्वालिटी सूची, क्लिक करके फ़ाइल नाम, और कोई वीडियो न मिलने पर साफ़ खाली स्थिति। कतार में एक साथ अधिकतम 6 डाउनलोड दिखते हैं।',
  },
  downloadConcurrency: {
    en: 'Download settings can limit simultaneous videos from 1 to 6. Extra videos wait in the queue and start when a download finishes or fails.',
    zh_CN: '下载设置可把同时下载数改成 1 到 6。多出来的任务会排队，当前任务完成或失败后自动开始下一个。',
    es: 'Los ajustes permiten de 1 a 6 descargas a la vez. El resto espera en la cola y empieza cuando una descarga termina o falla.',
    ar: 'تتيح الإعدادات تحديد التنزيلات المتزامنة من 1 إلى 6. تنتظر المهام الإضافية حتى ينتهي تنزيل أو يفشل.',
    hi: 'सेटिंग में एक साथ 1 से 6 डाउनलोड चुने जा सकते हैं। बाकी कतार में रहते हैं और एक के पूरा होने या विफल होने पर शुरू होते हैं।',
  },
  downloadTolerance: {
    en: 'Download settings include missing-segment tolerance for HLS: complete-only, or allow 1% / 5% / 10% missing segments so a new task can still finish when a few segments fail.',
    zh_CN: '下载设置可选择 HLS 缺段容忍：仅完整文件，或允许 1% / 5% / 10% 分片缺失，新任务在少量分片失败时仍可完成。',
    es: 'Los ajustes permiten tolerancia de segmentos HLS faltantes: solo completo, o 1% / 5% / 10% para que la tarea termine si fallan pocos segmentos.',
    ar: 'تتيح الإعدادات التسامح مع مقاطع HLS الناقصة: اكتمال فقط، أو 1٪ / 5٪ / 10٪ حتى تكتمل المهمة إذا فشل عدد قليل من المقاطع.',
    hi: 'डाउनलोड सेटिंग में HLS मिसिंग सेगमेंट टॉलरेंस: केवल पूरा फ़ाइल, या 1% / 5% / 10% कमी मान्य ताकि कुछ सेगमेंट फेल होने पर भी काम पूरा हो।',
  },
  taskCardActions: {
    en: 'Queue cards now have Pause / Resume, a Save downloaded part button, and a ⋯ More menu to copy the source page URL, copy the media URL, or delete the task. Failed and “needs attention” states are labeled on the card.',
    zh_CN: '队列任务卡片增加暂停/继续、「保存已下载部分」，以及 ⋯ 更多菜单（复制来源页、复制资源地址、删除）。失败和「需要处理」会直接标在卡片上。',
    es: 'Las tarjetas de la cola incluyen Pausar / Reanudar, Guardar la parte descargada y un menú ⋯ para copiar la URL de la página, copiar el recurso o eliminar. Los estados fallido y “necesita atención” se ven en la tarjeta.',
    ar: 'بطاقات القائمة تتضمن إيقاف/استئناف، حفظ الجزء المُنزَّل، وقائمة ⋯ لنسخ رابط الصفحة أو رابط الوسائط أو الحذف. تظهر حالتا الفشل و«يحتاج انتباهاً» على البطاقة.',
    hi: 'कतार कार्ड में पॉज़/रिज्यूम, सेव डाउनलोडेड पार्ट, और ⋯ मेनू (स्रोत पेज URL, मीडिया URL कॉपी, या हटाएँ)। Failed और “needs attention” कार्ड पर दिखते हैं।',
  },
  partialSave: {
    en: 'HLS downloads retry each segment up to 4 times. If some still fail, you can save a partial video; history marks it as partial with the missing-segment count.',
    zh_CN: 'HLS 每个分片最多重试 4 次；仍失败时可保存不完整视频，历史记录会标明缺段数量。',
    es: 'HLS reintenta cada segmento hasta 4 veces. Si algunos fallan, puedes guardar un vídeo parcial; el historial lo marca con el número de segmentos faltantes.',
    ar: 'يعيد HLS محاولة كل مقطع حتى 4 مرات. إن بقي نقص يمكن حفظ فيديو جزئي، ويُعلَّم السجل بعدد المقاطع الناقصة.',
    hi: 'HLS हर सेगमेंट को अधिकतम 4 बार फिर कोशिश करता है। फिर भी कमी हो तो आंशिक वीडियो सेव कर सकते हैं; इतिहास में missing segments गिने जाते हैं।',
  },
  downloadSpeed: {
    en: 'Download queue shows real-time speed with a stable single-line layout (no layout shift when speed updates).',
    zh_CN: '下载队列显示实时速度，单行布局更稳定，速度文字变化时不再抖动。',
    es: 'La cola de descargas muestra la velocidad en tiempo real con un diseño estable en una sola línea.',
    ar: 'تعرض قائمة التحميل السرعة الفعلية بتخطيط ثابت في سطر واحد دون اهتزاز عند تغيّر السرعة.',
    hi: 'डाउनलोड कतार वास्तविक समय की गति दिखाती है, गति बदलने पर लेआउट स्थिर रहता है।',
  },
  taskDetails: {
    en: 'Queue task cards show video quality (resolution) and format type.',
    zh_CN: '下载队列任务卡片显示清晰度和视频格式类型。',
    es: 'Las tarjetas de la cola muestran la calidad del vídeo y el tipo de formato.',
    ar: 'تعرض بطاقات المهام في قائمة التحميل جودة الفيديو ونوع التنسيق.',
    hi: 'कतार कार्ड पर वीडियो गुणवत्ता (रिज़ॉल्यूशन) और प्रकार दिखाया जाता है।',
  },
  historyOpenPage: {
    en: 'Click a filename in download history to reopen the source page; refreshed history list styling.',
    zh_CN: '点击下载历史中的文件名可打开来源页面；历史列表样式优化。',
    es: 'Haz clic en un nombre de archivo del historial para abrir la página de origen; diseño del historial mejorado.',
    ar: 'انقر اسم الملف في سجل التحميل لفتح صفحة المصدر؛ تحسين مظهر قائمة السجل.',
    hi: 'डाउनलोड इतिहास में फ़ाइल नाम पर क्लिक करके स्रोत पृष्ठ खोलें; इतिहास सूची की शैली बेहतर।',
  },
  toastDuration: {
    en: 'Toast notifications dismiss faster for a less intrusive experience.',
    zh_CN: 'Toast 提示显示时间缩短，减少打扰。',
    es: 'Las notificaciones toast desaparecen más rápido para molestar menos.',
    ar: 'تختفي إشعارات Toast أسرع لتجربة أقل إزعاجاً.',
    hi: 'टोस्ट सूचनाएँ तेज़ी से गायब होती हैं, कम विचलित करने वाला अनुभव।',
  },
  downloadSubdir: {
    en: 'Set a default download subdirectory under Chrome’s downloads folder so all saves go into one folder.',
    zh_CN: '可设置默认下载子目录（相对浏览器下载目录），后续文件统一保存到该文件夹。',
    es: 'Configura una subcarpeta de descarga predeterminada bajo la carpeta de descargas de Chrome.',
    ar: 'عيّن مجلد تنزيل فرعي افتراضي ضمن مجلد تنزيلات Chrome لحفظ الملفات في مكان واحد.',
    hi: 'Chrome डाउनलोड फ़ोल्डर के अंतर्गत डिफ़ॉल्ट डाउनलोड उपनिर्देशिका सेट करें।',
  },
  pornhubUploaderPath: {
    en: 'Pornhub downloads use uploader/title as a relative path so files are grouped by uploader.',
    zh_CN: 'Pornhub 下载文件名改为「上传者/标题」相对路径，按上传者分文件夹保存。',
    es: 'En Pornhub, el nombre usa uploader/título como ruta relativa para agrupar por autor.',
    ar: 'في Pornhub يُحفظ الملف كمسار نسبي uploader/title لتجميع الملفات حسب الناشر.',
    hi: 'Pornhub डाउनलोड में uploader/title सापेक्ष पथ से अपलोडर के अनुसार फ़ाइलें समूहित होती हैं।',
  },
  filenameDupFix: {
    en: 'Fixed the popup filename field repeating the same name multiple times.',
    zh_CN: '修复弹窗文件名输入框把同一名称重复显示多次的问题。',
    es: 'Se corrigió que el nombre de archivo en el popup se repitiera varias veces.',
    ar: 'تم إصلاح تكرار اسم الملف عدة مرات في نافذة الإضافة.',
    hi: 'पॉपअप में फ़ाइल नाम बार-बार दोहराए जाने की समस्या ठीक की गई।',
  },
  pauseResumePlayback: {
    en: 'Fixed a bug where pausing and resuming a download produced a video file that would not play.',
    zh_CN: '修复下载过程中暂停再继续后，生成的视频无法播放的问题。',
    es: 'Se corrigió un error por el que pausar y reanudar una descarga generaba un vídeo que no se podía reproducir.',
    ar: 'تم إصلاح خلل كان يجعل إيقاف التحميل ثم استئنافه ينتج ملف فيديو لا يمكن تشغيله.',
    hi: 'पॉज़ करके फिर डाउनलोड जारी रखने पर जो वीडियो फ़ाइल नहीं चल पाती थी, वह समस्या ठीक की गई।',
  },
  missav123av: {
    en: 'Added download support for MissAV (missav.ws / missav.live / missav.com) and 123av.com, including multi-quality HLS when the site provides it.',
    zh_CN: '新增 MissAV（missav.ws / missav.live / missav.com）和 123av.com 下载支持，站点提供多清晰度时可选分辨率。',
    es: 'Se añadió soporte de descarga para MissAV (missav.ws / missav.live / missav.com) y 123av.com, con varias calidades HLS cuando el sitio las ofrece.',
    ar: 'تمت إضافة دعم التنزيل لـ MissAV (missav.ws / missav.live / missav.com) و123av.com مع عدة جودات HLS عند توفرها.',
    hi: 'MissAV (missav.ws / missav.live / missav.com) और 123av.com के लिए डाउनलोड समर्थन जोड़ा गया; साइट कई गुणवत्ता दे तो HLS रिज़ॉल्यूशन चुन सकते हैं।',
  },
  pornhubChannelName: {
    en: 'Pornhub download names now use the current video’s channel (the name under the player), not a related-video channel from the sidebar.',
    zh_CN: 'Pornhub 下载文件名前缀改为播放器下方的当前视频频道名，不再误用侧边相关推荐的频道。',
    es: 'En Pornhub, el nombre de descarga usa el canal del vídeo actual (bajo el reproductor), no un canal de vídeos relacionados.',
    ar: 'في Pornhub يستخدم اسم التنزيل قناة الفيديو الحالية أسفل المشغّل وليس قناة من الشريط الجانبي للفيديوهات ذات الصلة.',
    hi: 'Pornhub डाउनलोड नाम अब वर्तमान वीडियो का चैनल (प्लेयर के नीचे) लेता है, साइडबार के related वीडियो चैनल नहीं।',
  },
  popupGithubCta: {
    en: 'Popup footer: compact Star this repo and Report a bug buttons that open GitHub.',
    zh_CN: '弹窗底部增加小按钮「给仓库点 Star」和「反馈问题」，跳转 GitHub。',
    es: 'Pie del popup: botones compactos para dar star al repo y reportar un error (abren GitHub).',
    ar: 'تذييل النافذة: أزرار صغيرة لوضع نجمة على المستودع والإبلاغ عن مشكلة (تفتح GitHub).',
    hi: 'पॉपअप फ़ुटर में छोटे बटन: रेपो को Star करें और बग रिपोर्ट करें (GitHub खोलते हैं)।',
  },
  huangdouHuangguo: {
    en: 'Added support for Huangdou and Huangguo sites.',
    zh_CN: '新增黄豆 / 黄果站点支持。',
    es: 'Se añadió soporte para los sitios Huangdou y Huangguo.',
    ar: 'تمت إضافة دعم لموقعي Huangdou وHuangguo.',
    hi: 'Huangdou और Huangguo साइटों के लिए समर्थन जोड़ा गया।',
  },
  huangguoH5: {
    en: 'Added Huangguo H5 downloads. Open the player page on hgdjh64.lol or hgdjh65.lol, including rotating subdomains, and start the episode. Address or download pages such as dj687.com have no player.',
    zh_CN: '新增黄果短剧 H5 下载。在 hgdjh64.lol 或 hgdjh65.lol（含子域）打开播放页并开始播放。dj687.com 这类只有地址或下载、没有播放器的页面不能下载。',
    es: 'Se añadió la descarga de Huangguo H5. Abre el reproductor en hgdjh64.lol o hgdjh65.lol, incluidos los subdominios rotativos, y empieza el episodio. Las páginas de direcciones o descarga como dj687.com no tienen reproductor.',
    ar: 'تمت إضافة تنزيل Huangguo H5. افتح صفحة المشغّل على hgdjh64.lol أو hgdjh65.lol بما في ذلك النطاقات الفرعية المتبدلة، ثم ابدأ الحلقة. صفحات العناوين أو التنزيل مثل dj687.com لا تحتوي على مشغّل.',
    hi: 'Huangguo H5 डाउनलोड जोड़ा गया। hgdjh64.lol या hgdjh65.lol (बदलते सबडोमेन सहित) पर प्लेयर पेज खोलकर एपिसोड शुरू करें। dj687.com जैसे सिर्फ़ पता या डाउनलोड पेज पर प्लेयर नहीं है।',
  },
  huangguoWatchHosts: {
    en: 'Huangguo watch pages now also include the newer hosts dfyywnzli.cc, hdylxmbk.cc, and ediayikma.cc. Their subdomains match the same way as existing mirrors.',
    zh_CN: '黄果播放页新增域名 dfyywnzli.cc、hdylxmbk.cc、ediayikma.cc，子域名按现有镜像同样匹配。',
    es: 'Las páginas de Huangguo ahora también incluyen los hosts dfyywnzli.cc, hdylxmbk.cc y ediayikma.cc. Sus subdominios se reconocen igual que los espejos existentes.',
    ar: 'صفحات مشاهدة Huangguo تشمل الآن أيضاً dfyywnzli.cc وhdylxmbk.cc وediayikma.cc. تُطابق نطاقاتها الفرعية بنفس طريقة المرايا الحالية.',
    hi: 'Huangguo वॉच पेज में अब dfyywnzli.cc, hdylxmbk.cc और ediayikma.cc भी शामिल हैं। इनके सबडोमेन मौजूदा मिरर की तरह मेल खाते हैं।',
  },
  huangguoPlayback: {
    en: 'Huangguo playback works again on the permanent domain and rotating mirrors such as *.adihsppe.cc. Address-only pages are not video hosts.',
    zh_CN: '黄果播放地址恢复可用：永久域名和 *.adihsppe.cc 这类轮换镜像都能下载。只发布地址、没有播放器的页面不是视频站。',
    es: 'La reproducción de Huangguo vuelve a funcionar en el dominio permanente y en espejos rotativos como *.adihsppe.cc. Las páginas que solo publican direcciones no son sitios de vídeo.',
    ar: 'عاد تشغيل Huangguo على النطاق الدائم والمرايا المتبدلة مثل *.adihsppe.cc. الصفحات التي تنشر العناوين فقط ليست مواقع فيديو.',
    hi: 'Huangguo प्लेबैक स्थायी डोमेन और *.adihsppe.cc जैसे बदलते मिरर पर फिर से काम करता है। केवल पता दिखाने वाले पेज वीडियो साइट नहीं हैं।',
  },
  missavRecentCdn: {
    en: 'Fixed recent MissAV videos that were detected but failed to download with HTTP 403. Playback lists now use the site’s current CDN address.',
    zh_CN: '修复最近的 MissAV 视频能识别但下载报 HTTP 403 的问题。播放列表现在使用站点当前的 CDN 地址。',
    es: 'Se corrigió la descarga de vídeos recientes de MissAV que se detectaban pero fallaban con HTTP 403. La lista usa la dirección CDN actual del sitio.',
    ar: 'تم إصلاح تنزيل فيديوهات MissAV الحديثة التي كانت تُكتشف ثم تفشل بخطأ HTTP 403. تستخدم قائمة التشغيل الآن عنوان CDN الحالي للموقع.',
    hi: 'हाल के MissAV वीडियो जो पहचान तो जाते थे लेकिन HTTP 403 से डाउनलोड नहीं होते थे, वह ठीक किया गया। प्लेलिस्ट अब साइट के मौजूदा CDN पते का उपयोग करती है।',
  },
  av01Playlist: {
    en: 'Fixed AV01 downloads that failed before any segment arrived. Init and media files now use the player /hls path instead of a storage path that returns HTTP 404. Playlists are read from the open watch page, so a busy CDN no longer cuts the list off and fails the task at 0%.',
    zh_CN: '修复 AV01 还没开始下分片就失败的问题。初始化和媒体文件改为播放器使用的 /hls 路径，不再请求会返回 HTTP 404 的存储路径。播放列表改由已打开的播放页读取，CDN 忙碌时不会再把列表掐断并让任务停在 0%。',
    es: 'Se corrigieron las descargas de AV01 que fallaban antes de cualquier segmento. Los archivos de inicio y de medios usan la ruta /hls del reproductor, no una ruta de almacenamiento que responde HTTP 404. La lista se lee desde la página abierta, así que un CDN ocupado ya no la corta y deja la tarea en 0%.',
    ar: 'تم إصلاح تنزيلات AV01 التي كانت تفشل قبل أي مقطع. تستخدم ملفات التهيئة والوسائط مسار /hls الخاص بالمشغّل بدلاً من مسار تخزين يعيد HTTP 404. تُقرأ قائمة التشغيل من صفحة المشاهدة المفتوحة، فلا يقطعها CDN المشغول ويفشل المهمة عند 0٪.',
    hi: 'AV01 डाउनलोड ठीक किए गए जो किसी सेगमेंट से पहले ही फेल हो जाते थे। इनिट और मीडिया फ़ाइलें अब प्लेयर वाला /hls पथ इस्तेमाल करती हैं, वह स्टोरेज पथ नहीं जो HTTP 404 देता है। प्लेलिस्ट खुले वॉच पेज से पढ़ी जाती है, इसलिए व्यस्त CDN सूची काटकर काम को 0% पर नहीं गिराता।',
  },
  av01RateLimit: {
    en: 'AV01 downloads keep going when the CDN rate-limits (HTTP 429). Those segments return to the queue instead of pausing after four failures. Normal downloads still run up to 10 at once; after a rate limit, at most 2 run at once.',
    zh_CN: 'AV01 遇到 CDN 限流（HTTP 429）时会继续下载，这些分片回到队列，不会在 4 次失败后暂停。平时仍最多同时 10 个；限流后最多同时 2 个。',
    es: 'Las descargas de AV01 continúan cuando el CDN limita la velocidad (HTTP 429). Esos segmentos vuelven a la cola y la tarea no se pausa tras cuatro fallos. Lo normal sigue siendo hasta 10 a la vez; tras un límite, como máximo 2.',
    ar: 'تستمر تنزيلات AV01 عندما يحد CDN المعدل (HTTP 429). تعود تلك المقاطع إلى قائمة الانتظار ولا تتوقف المهمة بعد أربع محاولات. التنزيل العادي يبقى حتى 10 معاً؛ بعد التقييد يصبح الحد 2.',
    hi: 'CDN रेट-लिमिट (HTTP 429) पर AV01 डाउनलोड जारी रहता है। वे सेगमेंट कतार में वापस जाते हैं और चार असफलताओं पर काम नहीं रुकता। सामान्य रूप से एक साथ अधिकतम 10; लिमिट के बाद अधिकतम 2।',
  },
  popupNoticeHold: {
    en: 'Popup notices stay on screen for their full time. Refreshing the download list no longer closes a notice early.',
    zh_CN: '弹窗提示会显示满设定时间。下载列表刷新时不会把提示提前关掉。',
    es: 'Los avisos del popup permanecen el tiempo completo. Actualizar la lista de descargas ya no cierra un aviso antes de tiempo.',
    ar: 'تبقى تنبيهات النافذة للمدة كاملة. تحديث قائمة التنزيل لم يعد يُغلق التنبيه مبكراً.',
    hi: 'पॉपअप सूचनाएँ पूरी अवधि तक रहती हैं। डाउनलोड सूची रीफ़्रेश होने पर सूचना जल्दी बंद नहीं होती।',
  },
  av01SegmentResume: {
    en: 'Fixed AV01 1080p downloads that paused after many segments failed. When the CDN cuts a large segment short, the download keeps the bytes already received and continues with a Range request. Speed and progress refresh about every 300ms while a segment is still downloading.',
    zh_CN: '修复 AV01 1080p 大量分片失败后下载被暂停的问题。CDN 中途掐断大分片时，会保留已收到的字节并用 Range 续传。速度和进度大约每 300 毫秒更新一次，不必等整片下完。',
    es: 'Se corrigió la descarga en 1080p de AV01 que se pausaba tras fallar muchos segmentos. Si el CDN corta un segmento grande, se conservan los bytes ya recibidos y se continúa con una petición Range. La velocidad y el progreso se actualizan cada 300 ms mientras el segmento sigue descargándose.',
    ar: 'تم إصلاح تنزيلات AV01 بدقة 1080p التي كانت تتوقف بعد فشل عدد كبير من المقاطع. إذا قطع CDN مقطعاً كبيراً، يُحتفظ بالبايتات المستلمة ويُستكمل الطلب بـ Range. تتحدث السرعة والتقدم كل 300 مللي ثانية أثناء وصول المقطع.',
    hi: 'AV01 1080p डाउनलोड ठीक किया गया, जो कई सेगमेंट फेल होने पर रुक जाता था। CDN बड़ा सेगमेंट बीच में काट दे तो पहले से मिले बाइट रखे जाते हैं और Range से आगे जारी रहता है। सेगमेंट आते समय गति और प्रगति लगभग हर 300ms पर अपडेट होती है।',
  },
  av01Wss: {
    en: 'Fixed AV01 pages that failed with “Could not read video resources.” Detection follows the player’s current CDN. Videos that send segments over the page websocket are read from that page, including after the watch tab is closed.',
    zh_CN: '修复 AV01 提示「无法读取视频资源」的问题。识别会跟随播放器当前的 CDN。通过页面 WebSocket 传分片的视频改为从播放页读取，关掉播放页后也能继续下。',
    es: 'Se corrigieron las páginas de AV01 que fallaban con “Could not read video resources”. La detección sigue el CDN actual del reproductor. Los vídeos que envían segmentos por el websocket de la página se leen desde esa página, también si cierras la pestaña.',
    ar: 'تم إصلاح صفحات AV01 التي كانت تفشل برسالة “Could not read video resources”. يتبع الاكتشاف شبكة CDN الحالية للمشغّل. الفيديوهات التي ترسل المقاطع عبر websocket الصفحة تُقرأ من تلك الصفحة، حتى بعد إغلاق تبويب المشاهدة.',
    hi: 'AV01 पेज ठीक किए गए जो “Could not read video resources” दिखाकर फेल हो जाते थे। पहचान प्लेयर के मौजूदा CDN का अनुसरण करती है। पेज वेबसॉकेट से सेगमेंट भेजने वाले वीडियो उसी पेज से पढ़े जाते हैं, वॉच टैब बंद होने के बाद भी।',
  },
  av01Njav: {
    en: 'Added download support for AV01 (av01.media) and NJAV (njav.com). Open a watch page; the download uses the same stream as the on-page player.',
    zh_CN: '新增 AV01（av01.media）和 NJAV（njav.com）下载支持。打开播放页即可，下载使用页面播放器同一路视频。',
    es: 'Se añadió descarga para AV01 (av01.media) y NJAV (njav.com). Abre una página de reproducción; la descarga usa el mismo flujo que el reproductor.',
    ar: 'تمت إضافة دعم التنزيل لـ AV01 ‏(av01.media) وNJAV ‏(njav.com). افتح صفحة المشاهدة؛ يستخدم التنزيل البث نفسه الذي يشغّله المشغّل.',
    hi: 'AV01 (av01.media) और NJAV (njav.com) के लिए डाउनलोड समर्थन जोड़ा गया। वॉच पेज खोलें; डाउनलोड पेज प्लेयर वाली वही स्ट्रीम इस्तेमाल करता है।',
  },
  popupResourceStatus: {
    en: 'The popup shows loading, slow, and failed states while reading video resources, with Try again and Rescan. If nothing is found, start playback and choose Rescan.',
    zh_CN: '弹窗在识别视频资源时会显示读取中、网站响应慢和获取失败，并提供「重试」和「重新识别」。没有可下载视频时，先播放再点重新识别。',
    es: 'El popup indica si está buscando recursos, si el sitio responde despacio o si falló, con Reintentar y Buscar de nuevo. Si no hay vídeo, inicia la reproducción y pulsa Buscar de nuevo.',
    ar: 'تعرض النافذة حالات القراءة والبطء والفشل أثناء جلب موارد الفيديو، مع إعادة المحاولة وإعادة البحث. إن لم يُعثر على فيديو، ابدأ التشغيل ثم اختر إعادة البحث.',
    hi: 'पॉपअप वीडियो संसाधन खोजते समय लोडिंग, धीमी साइट और विफल स्थिति दिखाता है, साथ में फिर कोशिश करें और दोबारा खोजें। वीडियो न मिले तो प्लेबैक शुरू करके दोबारा खोजें चुनें।',
  },
};

/** Map i18n message keys to release themes (used with locale diffs vs previous tag). */
const KEY_TO_THEME = {
  popupDownloadSeries: 'huangguoSeries',
  popupAddingSeries: 'huangguoSeries',
  toastSeriesEnqueued: 'huangguoSeries',
  toastSeriesAlreadyQueued: 'huangguoSeries',
  taskSpeed: 'downloadSpeed',
  taskQuality: 'taskDetails',
  taskFormat: 'taskDetails',
  historyTooltipOpenPage: 'historyOpenPage',
  downloadSubdirLabel: 'downloadSubdir',
  downloadSubdirPlaceholder: 'downloadSubdir',
  popupSupportStar: 'popupGithubCta',
  popupSupportBug: 'popupGithubCta',
  queueTitle: 'popupRedesign',
  queueConcurrency: 'downloadConcurrency',
  downloadConcurrencyLabel: 'downloadConcurrency',
  downloadConcurrencyHint: 'downloadConcurrency',
  popupConcurrencySummary: 'downloadConcurrency',
  toastResumeQueued: 'downloadConcurrency',
  popupDownloadSettings: 'popupRedesign',
  popupDefaultFolder: 'popupRedesign',
  popupFilenameEditHint: 'popupRedesign',
  popupChooseQuality: 'popupRedesign',
  popupQualityCount: 'popupRedesign',
  popupNoResources: 'popupRedesign',
  popupNoResourcesHint: 'popupResourceStatus',
  popupResourcesLoading: 'popupResourceStatus',
  popupResourcesLoadingHint: 'popupResourceStatus',
  popupResourcesSlow: 'popupResourceStatus',
  popupResourcesFailed: 'popupResourceStatus',
  popupResourcesTimeoutHint: 'popupResourceStatus',
  popupResourcesUnavailableHint: 'popupResourceStatus',
  popupResourcesFailedHint: 'popupResourceStatus',
  popupResourcesRetry: 'popupResourceStatus',
  popupResourcesRescan: 'popupResourceStatus',
  toastSettingsFailed: 'popupRedesign',
  downloadToleranceLabel: 'downloadTolerance',
  downloadToleranceHint: 'downloadTolerance',
  downloadToleranceStrict: 'downloadTolerance',
  popupToleranceSummary: 'downloadTolerance',
  popupStrictSummary: 'downloadTolerance',
  taskActionMore: 'taskCardActions',
  taskActionCopyPage: 'taskCardActions',
  taskActionCopyResource: 'taskCardActions',
  taskActionSavePartial: 'taskCardActions',
  taskStatusNeedsAttention: 'taskCardActions',
  taskStatusFailed: 'taskCardActions',
  taskErrorCount: 'taskCardActions',
  taskProgressLabel: 'taskCardActions',
  toastLinkCopied: 'taskCardActions',
  toastCopyFailed: 'taskCardActions',
  taskSavePartialHint: 'partialSave',
  taskRetryAttempt: 'partialSave',
  taskRetriesExhaustedHint: 'partialSave',
  taskPartialSavingHint: 'partialSave',
  toastPartialSaving: 'partialSave',
  toastPartialFailed: 'partialSave',
  toastPartialComplete: 'partialSave',
  historyPartial: 'partialSave',
};

/**
 * Fallback when a new locale key is not listed in KEY_TO_THEME.
 * Longest matching prefix wins so taskActionSavePartial maps before taskAction.
 */
const KEY_PREFIX_TO_THEME = [
  { prefix: 'toastSeries', theme: 'huangguoSeries' },
  { prefix: 'downloadConcurrency', theme: 'downloadConcurrency' },
  { prefix: 'popupConcurrency', theme: 'downloadConcurrency' },
  { prefix: 'toastResumeQueued', theme: 'downloadConcurrency' },
  { prefix: 'downloadTolerance', theme: 'downloadTolerance' },
  { prefix: 'popupTolerance', theme: 'downloadTolerance' },
  { prefix: 'popupStrict', theme: 'downloadTolerance' },
  { prefix: 'toastPartial', theme: 'partialSave' },
  { prefix: 'taskPartial', theme: 'partialSave' },
  { prefix: 'taskSavePartial', theme: 'partialSave' },
  { prefix: 'taskRetries', theme: 'partialSave' },
  { prefix: 'taskRetry', theme: 'partialSave' },
  { prefix: 'historyPartial', theme: 'partialSave' },
  { prefix: 'taskAction', theme: 'taskCardActions' },
  { prefix: 'taskStatus', theme: 'taskCardActions' },
  { prefix: 'taskProgress', theme: 'taskCardActions' },
  { prefix: 'toastLink', theme: 'taskCardActions' },
  { prefix: 'toastCopy', theme: 'taskCardActions' },
  { prefix: 'popupDownloadSettings', theme: 'popupRedesign' },
  { prefix: 'popupDefaultFolder', theme: 'popupRedesign' },
  { prefix: 'popupChooseQuality', theme: 'popupRedesign' },
  { prefix: 'popupQuality', theme: 'popupRedesign' },
  { prefix: 'popupResources', theme: 'popupResourceStatus' },
  { prefix: 'popupNoResources', theme: 'popupRedesign' },
  { prefix: 'popupFilename', theme: 'popupRedesign' },
  { prefix: 'queueConcurrency', theme: 'downloadConcurrency' },
];

/**
 * Map changed source paths to user-facing themes.
 * Use this for UI files; do not map site extractors to "added site" themes
 * (a later tweak would wrongly claim the site is new).
 */
const FILE_THEME_RULES = [
  // Shared task cards and queue stores serve several features. Use their message keys or commits.
  { theme: 'missavRecentCdn', test: /sites\/missav\/extractPacked\.ts$/ },
  { theme: 'popupNoticeHold', test: /popup\/components\/Toast\.tsx$/ },
];

/** Group shipped paths in the Changes section (vs previous tag, including working tree). */
const CHANGE_AREAS = [
  { label: 'Popup UI', test: /^src\/pages\/popup\// },
  {
    label: 'Download queue / HLS',
    test: /src\/pages\/background\/index|video-download-core|downloadQueueStorage|downloadSettingsStorage|downloadHistoryStorage/,
  },
  { label: 'Site extractors', test: /sites\// },
  { label: 'Locales', test: /^public\/_locales\// },
  { label: 'Docs', test: /^README|^images\/[^/]+\/quetta-/ },
];

/** Match commit subject/body text to release themes. */
const COMMIT_THEME_RULES = [
  { theme: 'huangguoSeries', test: /queue full Huangguo series/i },
  { theme: 'sextbF4', test: /\bsupport SexTB F4\b/i },
  { theme: 'av01PlaylistRetry', test: /fix AV01 playlist retries|support SexTB F4 and fix AV01 downloads/i },
  { theme: 'readmeBanners', test: /localize README banners and compact language navigation/i },
  { theme: 'popupRedesign', test: /popup.*(ui|redesign)|DownloadTaskCard|quality picker|empty state|queueConcurrency|弹窗改版/i },
  { theme: 'downloadTolerance', test: /tolerance|missing segment|maxMissingPercent|缺段/i },
  { theme: 'taskCardActions', test: /save downloaded part|taskActionMore|copy (source )?page URL|Copy resource|更多操作/i },
  { theme: 'partialSave', test: /partial save|savePartial|partialExport|retriesExhausted|保存已下载/i },
  { theme: 'downloadSpeed', test: /taskSpeed|real-time speed|layout shift|speed jitter/i },
  { theme: 'taskDetails', test: /task-detail|taskQuality|taskFormat|清晰度/i },
  { theme: 'historyOpenPage', test: /historyTooltipOpenPage|download history|open source page/i },
  { theme: 'toastDuration', test: /toast.*(duration|dismiss)|dismiss.*toast/i },
  { theme: 'downloadSubdir', test: /subdir|subdirectory|download.?path|downloadSubdir|下载子目录/i },
  { theme: 'pornhubUploaderPath', test: /uploader|usernameBadges|pornhub.*path|uploader\/title/i },
  { theme: 'filenameDupFix', test: /contentEditable|filename.*dup|重复|fileName.*display|m3u8-filename/i },
  { theme: 'pauseResumePlayback', test: /pauseSoft|opfs.*append|无法播放|would not play/i },
  { theme: 'missav123av', test: /missav|123av|surrit|javplayer/i },
  { theme: 'pornhubChannelName', test: /usernameWrap|getPornhubUploaderName|related.?video|channel name|uploader name/i },
  { theme: 'popupGithubCta', test: /popupSupport|star this repo|report a bug|github.*star|给仓库点/i },
  { theme: 'huangguoH5', test: /Huangguo H5 player|hgdjh6/i },
  { theme: 'huangguoWatchHosts', test: /newer watch hosts|dfyywnzli/i },
  { theme: 'huangguoPlayback', test: /encrypted playback|rotating domains/i },
  { theme: 'av01Playlist', test: /init URLs 404|playlists are cut off|\/hls path/i },
  { theme: 'av01RateLimit', test: /HTTP 429|rate-limited segments/i },
  { theme: 'popupNoticeHold', test: /popup notices from closing early/i },
  { theme: 'av01SegmentResume', test: /resume truncated HLS|interrupted AV01/i },
  { theme: 'downloadConcurrency', test: /simultaneous download limit/i },
  { theme: 'av01Wss', test: /AV01 websocket transport|flow=3 segment/i },
  { theme: 'av01Njav', test: /add AV01 and NJAV downloads/i },
  { theme: 'popupResourceStatus', test: /popup resource status/i },
  { theme: 'huangdouHuangguo', test: /added support for Huangdou and Huangguo|新增黄豆 \/ 黄果站点/i },
];

/** @typedef {{ notesFile?: string, bodyFile?: string, assets: string[], dryRun: boolean, publish: boolean, skipBuild: boolean, commit: boolean, push: boolean, title?: string, commitMessage?: string }} CliOptions */

/** Parse CLI flags for release workflow. */
function parseArgs(argv) {
  /** @type {CliOptions} */
  const options = {
    assets: [],
    dryRun: false,
    publish: false,
    skipBuild: false,
    commit: false,
    push: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--publish') {
      options.publish = true;
    } else if (arg === '--full') {
      options.publish = true;
      options.commit = true;
      options.push = true;
    } else if (arg === '--commit') {
      options.commit = true;
    } else if (arg === '--push') {
      options.push = true;
    } else if (arg === '--skip-build') {
      options.skipBuild = true;
    } else if (arg === '--notes-file') {
      options.notesFile = argv[i + 1];
      i += 1;
    } else if (arg === '--body-file') {
      options.bodyFile = argv[i + 1];
      i += 1;
    } else if (arg === '--title') {
      options.title = argv[i + 1];
      i += 1;
    } else if (arg === '--commit-message') {
      options.commitMessage = argv[i + 1];
      i += 1;
    } else if (arg === '--asset') {
      options.assets.push(argv[i + 1]);
      i += 1;
    } else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      printHelp();
      process.exit(1);
    }
  }

  if (options.publish && options.dryRun) {
    console.error('Use either --dry-run or --publish, not both.');
    process.exit(1);
  }

  return options;
}

/** Print usage help. */
function printHelp() {
  console.log(`Usage: node scripts/github-release.mjs [options]

Options:
  --dry-run              Build + write release notes only (default when --publish omitted)
  --publish              Create git tag and GitHub release (requires gh CLI)
  --full                 Shorthand: --publish --commit --push (one-shot release)
  --commit               git add -A && git commit before tagging (use with --publish)
  --push                 Push the current branch and annotated tag before publishing
  --skip-build           Skip pnpm build:crx (use to regenerate notes only)
  --body-file <path>     Use this markdown as the full release notes (skip auto-generation)
  --notes-file <path>    Append custom markdown to auto-generated release notes
  --commit-message <msg> Commit message (default: chore: release v<version>)
  --title <text>         Override release title (default: v<package.json version>)
  --asset <path>         Extra file to attach (repeatable)

Examples:
  node scripts/github-release.mjs --dry-run
  node scripts/github-release.mjs --dry-run --skip-build
  node scripts/github-release.mjs --full
  node scripts/github-release.mjs --publish --commit --push
  node scripts/github-release.mjs --publish --body-file ./releases/RELEASE_NOTES_v1.2.0.md --skip-build
  node scripts/github-release.mjs --publish --notes-file ./docs/extra-notes.md
  node scripts/github-release.mjs --publish --asset ./docs/install-guide.pdf
`);
}

/** Run shell command and return stdout. */
function run(cmd, opts = {}) {
  return execSync(cmd, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: opts.inherit ? 'inherit' : ['pipe', 'pipe', 'pipe'],
    ...opts,
  }).trim();
}

/** Run shell command; exit on failure. */
function runOrExit(cmd, opts = {}) {
  const result = spawnSync(cmd, {
    cwd: ROOT,
    shell: true,
    stdio: opts.inherit ? 'inherit' : ['pipe', 'pipe', 'pipe'],
  });
  if (result.status !== 0) {
    const stderr = result.stderr?.toString() || '';
    console.error(stderr || `Command failed: ${cmd}`);
    process.exit(result.status || 1);
  }
  return result.stdout?.toString().trim() ?? '';
}

/** Read package.json name and version. */
function readPackageMeta() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  return { name: pkg.name, version: pkg.version };
}

/** List version tags sorted newest first (v*). */
function listVersionTags() {
  try {
    const out = run("git tag -l 'v*' --sort=-v:refname");
    return out ? out.split('\n').filter(Boolean) : [];
  } catch {
    return [];
  }
}

/** Previous release tag relative to target version (latest tag strictly older). */
function getPreviousTag(version, tags) {
  const currentTag = `v${version}`;
  const older = tags.filter(tag => tag !== currentTag);
  return older[0] || null;
}

/** Load messages.json at git ref; null if missing. */
function loadMessagesAtRef(ref, locale) {
  const filePath = `public/_locales/${locale}/messages.json`;
  try {
    const raw = run(`git show ${ref}:${filePath}`);
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Load messages.json from working tree. */
function loadMessagesFromDisk(locale) {
  const filePath = path.join(LOCALES_DIR, locale, 'messages.json');
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

/** Diff locale messages between previous tag and HEAD (working tree). */
function diffLocaleMessages(prevTag, locale) {
  const before = loadMessagesAtRef(prevTag, locale);
  const after = loadMessagesFromDisk(locale);
  if (!after) return null;

  const beforeKeys = new Set(before ? Object.keys(before) : []);
  const afterKeys = new Set(Object.keys(after));
  const added = [...afterKeys].filter(key => !beforeKeys.has(key));
  const removed = [...beforeKeys].filter(key => !afterKeys.has(key));
  const changed = [...afterKeys].filter(key => {
    if (!beforeKeys.has(key)) return false;
    return before[key].message !== after[key].message;
  });

  if (!added.length && !removed.length && !changed.length) {
    return null;
  }

  return { added, removed, changed, after, before };
}

/** List locale folder names under public/_locales. */
function listLocales() {
  if (!fs.existsSync(LOCALES_DIR)) return [];
  return fs
    .readdirSync(LOCALES_DIR, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort();
}

/** Collect i18n keys added or changed in en since previous tag. */
function collectChangedMessageKeys(prevTag) {
  if (!prevTag) return [];
  const diff = diffLocaleMessages(prevTag, 'en');
  if (!diff) return [];
  return [...new Set([...diff.added, ...diff.changed])];
}

/** Resolve a locale key to a theme via exact map, then longest prefix. */
function themeForMessageKey(key) {
  if (KEY_TO_THEME[key]) return KEY_TO_THEME[key];
  let best = '';
  let theme = null;
  for (const rule of KEY_PREFIX_TO_THEME) {
    if (key === rule.prefix || key.startsWith(rule.prefix)) {
      if (rule.prefix.length > best.length) {
        best = rule.prefix;
        theme = rule.theme;
      }
    }
  }
  return theme;
}

/** Paths changed vs previous tag, including uncommitted working-tree files. */
function listChangedPaths(prevTag) {
  if (!prevTag) return [];
  const names = new Set();
  for (const spec of [`${prevTag}...HEAD`, prevTag]) {
    try {
      const out = run(`git diff --name-only ${spec}`);
      for (const line of out.split('\n')) {
        if (line) names.add(line);
      }
    } catch (error) {
      console.warn('[release] git diff --name-only failed', spec, error);
    }
  }
  return [...names].filter(
    filePath =>
      !filePath.startsWith('releases/') &&
      !filePath.startsWith('dist/') &&
      !filePath.startsWith('.styleseed/') &&
      !filePath.includes('/dist/'),
  );
}

/** Shorten a path for the Changes file list. */
function shortPath(filePath) {
  const parts = filePath.split('/');
  return parts.slice(-2).join('/');
}

/** Group shipped files by product area for the Changes section. */
function formatFileGroups(paths) {
  if (!paths.length) return [];
  const lines = [];
  const used = new Set();
  for (const area of CHANGE_AREAS) {
    const files = paths.filter(filePath => area.test.test(filePath));
    files.forEach(filePath => used.add(filePath));
    if (!files.length) continue;
    const names = files.map(shortPath);
    const extra = names.length > 8 ? `, … (${names.length} files)` : '';
    lines.push(`- **${area.label}:** ${names.slice(0, 8).join(', ')}${extra}`);
  }
  return lines;
}

/**
 * Map one commit's subject and body to configured release themes.
 * A match uses THEME_HIGHLIGHTS in every locale instead of the generic bug-fix line.
 * @param {{ subject: string, body: string }} commit
 * @returns {string[]}
 */
function themesForCommit(commit) {
  const text = `${commit.subject} ${commit.body}`;
  const matched = [];
  for (const rule of COMMIT_THEME_RULES) {
    if (rule.test.test(text) && !matched.includes(rule.theme)) {
      matched.push(rule.theme);
    }
  }
  return matched;
}

/** Detect release themes from locale diffs, file paths, and commit messages. */
function detectReleaseThemes(prevTag, commits, changedPaths = []) {
  const themes = new Set();
  const unmappedKeys = [];
  for (const key of collectChangedMessageKeys(prevTag)) {
    const theme = themeForMessageKey(key);
    if (theme) themes.add(theme);
    else unmappedKeys.push(key);
  }
  for (const filePath of changedPaths) {
    for (const rule of FILE_THEME_RULES) {
      if (rule.test.test(filePath)) themes.add(rule.theme);
    }
  }
  for (const commit of commits) {
    if (isExcludedCommit(commit.subject)) continue;
    for (const theme of themesForCommit(commit)) themes.add(theme);
  }
  const order = Object.keys(THEME_HIGHLIGHTS);
  const sorted = [...themes].sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  });
  return { themes: sorted, unmappedKeys };
}

/** Collect git commits with hash, subject, and body since previous tag. */
function collectDetailedCommits(prevTag) {
  if (!prevTag) return [];
  try {
    const out = run(`git log ${prevTag}..HEAD --no-merges --format=%H%x09%s%x09%b%x1e`);
    return out
      .split('\x1e')
      .map(block => block.trim())
      .filter(Boolean)
      .map(block => {
        const [hash, subject, ...bodyParts] = block.split('\t');
        return {
          hash: (hash || '').slice(0, 7),
          subject: subject || '',
          body: bodyParts.join('\t').trim(),
        };
      })
      .filter(commit => commit.subject);
  } catch {
    return [];
  }
}

/** True when commit should be excluded from release notes. */
function isExcludedCommit(subject) {
  if (/^chore(\([^)]*\))?:\s*release\b/i.test(subject)) return true;
  if (/^chore(\([^)]*\))?:\s*bump version/i.test(subject)) return true;
  return false;
}

/** True when commit subject is worth an English user-facing bullet. */
function isUserFacingCommit(subject) {
  if (/^(docs|style)(\(|:)/i.test(subject)) return false;
  if (/documentation|comments and documentation|readme/i.test(subject)) return false;
  return true;
}

/** Strip conventional-commit prefix for English summary bullets. */
function commitToSummary(subject) {
  const match = subject.match(/^(?:feat|fix|perf|refactor|style|docs)(?:\([^)]*\))?:\s*(.+)$/i);
  if (match) return match[1];
  if (/^chore/i.test(subject)) return null;
  return subject;
}

/** Format detailed Changes section from commit list plus shipped file groups. */
function formatChangesSection(commits, changedPaths = []) {
  const releaseCommits = commits.filter(commit => !isExcludedCommit(commit.subject));
  const lines = [];

  if (releaseCommits.length) {
    for (const commit of releaseCommits.slice(0, 40)) {
      lines.push(`- **${commit.subject}** (\`${commit.hash}\`)`);
      if (commit.body) {
        for (const line of commit.body.split('\n')) {
          const trimmed = line.trim();
          if (!trimmed || /^(Co-authored-by|Signed-off-by|Made-with):/i.test(trimmed)) continue;
          lines.push(`  ${trimmed}`);
        }
      }
    }
    if (releaseCommits.length > 40) {
      lines.push(`- … and ${releaseCommits.length - 40} more commits`);
    }
  } else {
    lines.push('- No user-facing commits since previous tag (release chore only, or first release).');
  }

  const fileGroups = formatFileGroups(changedPaths);
  if (fileGroups.length) {
    lines.push('', 'Shipped since previous tag (includes uncommitted files when present):', '', ...fileGroups);
  }
  return lines;
}

/** Build multilingual user-facing highlight sections (not raw i18n key diffs). */
function buildMultilingualSections(prevTag, commits, changedPaths = []) {
  const { themes, unmappedKeys } = detectReleaseThemes(prevTag, commits, changedPaths);
  const releaseCommits = commits.filter(commit => !isExcludedCommit(commit.subject));
  if (!themes.length && !releaseCommits.length && !changedPaths.length) return { sections: [], themes, unmappedKeys };

  const localeOrder = ['en', 'zh_CN', 'es', 'ar', 'hi'];
  const sections = [];

  for (const locale of localeOrder) {
    const bullets = [];
    const seen = new Set();

    for (const theme of themes) {
      const text = THEME_HIGHLIGHTS[theme]?.[locale];
      if (text && !seen.has(text)) {
        bullets.push(`- ${text}`);
        seen.add(text);
      }
    }

    if (locale === 'en') {
      for (const commit of releaseCommits) {
        if (!isUserFacingCommit(commit.subject)) continue;
        // Mapped commits already have a curated highlight; skip the raw English subject.
        if (themesForCommit(commit).length) continue;
        const summary = commitToSummary(commit.subject);
        if (summary && !seen.has(summary)) {
          bullets.push(`- ${summary}`);
          seen.add(summary);
        }
      }
    }

    if (!bullets.length && (releaseCommits.length || changedPaths.length)) {
      bullets.push(`- ${GENERIC_IMPROVEMENTS[locale] || GENERIC_IMPROVEMENTS.en}`);
    }
    if (!bullets.length) continue;

    const title = LOCALE_SECTION_TITLES[locale] || locale;
    sections.push(`### ${title}`, '', ...bullets, '');
  }

  return { sections, themes, unmappedKeys };
}

/** Build default CRX/ZIP artifact paths from package metadata. */
function defaultArtifactPaths(name, version) {
  return {
    crx: path.join(RELEASES_DIR, `${name}_v${version}.crx`),
    zip: path.join(RELEASES_DIR, `${name}_v${version}.zip`),
  };
}

/** Generate full release notes markdown. */
function buildReleaseNotes({ version, prevTag, customNotesPath, commits, multilingualSections, changedPaths }) {
  const lines = [`## v${version}`, ''];

  if (prevTag) {
    lines.push(`Compared to \`${prevTag}\`.`, '');
  }

  lines.push('### Changes', '');
  lines.push(...formatChangesSection(commits, changedPaths), '');

  if (multilingualSections.length) {
    lines.push('### Release highlights', '', ...multilingualSections);
  }

  if (customNotesPath) {
    const abs = path.resolve(ROOT, customNotesPath);
    if (!fs.existsSync(abs)) {
      console.error(`Notes file not found: ${abs}`);
      process.exit(1);
    }
    lines.push('### Additional notes', '', fs.readFileSync(abs, 'utf8').trim(), '');
  }

  lines.push('### Install', '');
  lines.push(`Download \`.crx\` or \`.zip\` from [GitHub Releases](${RELEASES_URL}).`, '');

  return `${lines.join('\n').trim()}\n`;
}

/** Ensure gh CLI is installed and authenticated before publish/commit steps. */
function assertGhReady() {
  let ghMissing = false;
  try {
    run('gh --version');
  } catch {
    ghMissing = true;
  }

  if (ghMissing) {
    console.error('\nGitHub CLI (gh) is required for --publish / --full.\n');
    console.error('Install:');
    console.error('  macOS:   brew install gh');
    console.error('  Windows: winget install GitHub.cli');
    console.error('  Linux:   see https://github.com/cli/cli#installation');
    console.error('\nThen authenticate:');
    console.error('  gh auth login');
    console.error('\nDocs: https://cli.github.com/\n');
    process.exit(1);
  }

  try {
    run('gh auth status --hostname github.com');
  } catch {
    console.error('\ngh is installed but not authenticated.\n');
    console.error('Run:  gh auth login\n');
    process.exit(1);
  }
}

/** Return true when the working tree has staged or unstaged changes. */
function hasWorkingTreeChanges() {
  return Boolean(run('git status --porcelain'));
}

/** Stage all changes and commit; no-op when tree is clean. */
function commitRelease(version, commitMessage) {
  if (!hasWorkingTreeChanges()) {
    console.log('Working tree clean; skipping commit.');
    return false;
  }

  const message = commitMessage || `chore: release v${version}`;
  runOrExit('git add -A');
  runOrExit(`git commit -m ${JSON.stringify(message)}`);
  console.log(`Committed: ${message}`);
  return true;
}

/** Push both refs together so GitHub never creates a tag on a stale default branch. */
function pushRelease(tag) {
  const branch = run('git symbolic-ref --short HEAD');
  execFileSync('git', ['push', '--atomic', 'origin', `HEAD:refs/heads/${branch}`, `refs/tags/${tag}`], {
    cwd: ROOT,
    stdio: 'inherit',
  });
}

/** Create annotated tag locally if missing. */
function ensureTag(tag, version) {
  const tags = listVersionTags();
  if (tags.includes(tag)) {
    if (run(`git rev-parse refs/tags/${tag}^{commit}`) !== run('git rev-parse HEAD')) {
      throw new Error(`Tag ${tag} points to a different commit. Check the release before retrying.`);
    }
    console.log(`Tag ${tag} already exists, reusing it.`);
    return;
  }

  if (hasWorkingTreeChanges()) {
    console.warn('Warning: working tree has uncommitted changes; tag will point at current HEAD.');
  }

  runOrExit(`git tag -a ${tag} -m "Release v${version}"`);
  console.log(`Created tag ${tag}`);
}

/** Upload release via gh CLI (assets are positional file args in gh 2.x+). */
function publishRelease({ tag, title, notesPath, assets, verifyTag }) {
  const parts = [
    'gh release create',
    tag,
    `--repo ${REPO}`,
    verifyTag ? '--verify-tag' : `--target ${run('git rev-parse HEAD')}`,
    `--title ${JSON.stringify(title)}`,
    `--notes-file ${JSON.stringify(notesPath)}`,
    ...assets.map(file => JSON.stringify(file)),
  ];
  runOrExit(parts.join(' '), { inherit: true });
  console.log(`\nRelease published: ${RELEASES_URL}/tag/${tag}`);
}

/** Main entry. */
function main() {
  const options = parseArgs(process.argv.slice(2));
  const { name, version } = readPackageMeta();
  const tag = `v${version}`;
  const title = options.title || tag;
  const tags = listVersionTags();

  if (tags.includes(tag) && options.publish) {
    const existing = run(`gh release view ${tag} --repo ${REPO} --json url -q .url 2>/dev/null || true`);
    if (existing) {
      console.error(`Release ${tag} already exists: ${existing}`);
      console.error('Bump package.json version before publishing a new release.');
      process.exit(1);
    }
  }

  const prevTag = getPreviousTag(version, tags);
  console.log(`Version: ${version}`);
  console.log(`Previous tag: ${prevTag || '(none)'}`);

  if (!options.skipBuild) {
    console.log('\nRunning pnpm build:crx …');
    runOrExit('pnpm build:crx', { inherit: true });
  }

  const artifacts = defaultArtifactPaths(name, version);
  for (const file of [artifacts.crx, artifacts.zip]) {
    if (!fs.existsSync(file)) {
      console.error(`Missing artifact: ${file}`);
      process.exit(1);
    }
  }

  const commits = prevTag ? collectDetailedCommits(prevTag) : [];
  const changedPaths = prevTag ? listChangedPaths(prevTag) : [];
  const { sections: multilingualSections, themes, unmappedKeys } = prevTag
    ? buildMultilingualSections(prevTag, commits, changedPaths)
    : { sections: [], themes: [], unmappedKeys: [] };

  if (!themes.length && (unmappedKeys.length || changedPaths.some(p => /^src\/pages\/popup\//.test(p)))) {
    console.warn('\nWarning: release highlights fell back to the generic line.');
    console.warn('Map new locale keys / popup files in THEME_HIGHLIGHTS, KEY_TO_THEME, KEY_PREFIX_TO_THEME, or FILE_THEME_RULES.');
    if (unmappedKeys.length) {
      console.warn(`Unmapped locale keys: ${unmappedKeys.join(', ')}`);
    }
  } else if (unmappedKeys.length) {
    console.warn(`\nNote: locale keys with no theme mapping: ${unmappedKeys.join(', ')}`);
  }

  let notes;
  if (options.bodyFile) {
    const abs = path.resolve(ROOT, options.bodyFile);
    if (!fs.existsSync(abs)) {
      console.error(`Body file not found: ${abs}`);
      process.exit(1);
    }
    notes = fs.readFileSync(abs, 'utf8').trim() + '\n';
  } else {
    notes = buildReleaseNotes({
      version,
      prevTag,
      customNotesPath: options.notesFile,
      commits,
      multilingualSections,
      changedPaths,
    });
  }

  fs.mkdirSync(RELEASES_DIR, { recursive: true });
  const notesPath = path.join(RELEASES_DIR, `RELEASE_NOTES_v${version}.md`);
  fs.writeFileSync(notesPath, notes, 'utf8');
  console.log(`\nRelease notes written: ${notesPath}\n`);
  console.log(notes);

  const assets = [artifacts.crx, artifacts.zip, ...options.assets.map(p => path.resolve(ROOT, p))];
  for (const file of assets) {
    if (!fs.existsSync(file)) {
      console.error(`Asset not found: ${file}`);
      process.exit(1);
    }
  }

  if (!options.publish) {
    console.log('\nDry run complete. To publish:');
    console.log(`  pnpm release:github:full`);
    console.log('Or step by step:');
    console.log(
      `  node scripts/github-release.mjs --publish --commit --push --body-file ${path.relative(ROOT, notesPath)}`,
    );
    return;
  }

  // Check gh before commit so a failed publish does not leave a release commit without a tag.
  assertGhReady();

  if (options.commit) {
    commitRelease(version, options.commitMessage);
  } else if (hasWorkingTreeChanges()) {
    console.warn('Warning: uncommitted changes remain; tag will not include them unless you use --commit.');
  }

  ensureTag(tag, version);
  if (options.push) pushRelease(tag);
  publishRelease({ tag, title, notesPath, assets, verifyTag: options.push });

  if (!options.push) {
    console.log('\nPush when ready:');
    console.log(`  git push origin HEAD && git push origin ${tag}`);
  }
}

main();
