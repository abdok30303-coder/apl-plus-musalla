/* ============================================================
   safe-mode.js (v3.3.3) - two small things, both Untested on the TV.
   1) SAFE MODE: diag.js counts start-ups that never reached the Home Screen
      (localStorage apl.bootFails). After 3 in a row this start-up (APL_SAFE)
      comes up with the heavy effects off (classes perf + reduce-motion), and
      a toast says so. A good start resets the count.
   2) Comfort: Settings > Accessibility > Large Text / High Contrast
      (body classes big-text / hi-contrast, see css/custom.css).
   ============================================================ */
(function (global) {
    "use strict";
    var APL = global.APL, sys = APL && APL.sys;
    if (!APL || !sys) return;

    /* v8.7.85: the wisdom colour only counts as a deliberate pick if the user made it after this version. Older saved values (from earlier builds or the
       default setup) are reset to "Auto" once; from then on any value other than Auto in the saved prefs is the user's own choice. */
    try {
        if (!sys.pref("hekamColorMig")) {
            var hv = sys.pref("hekamColor");
            if (hv !== undefined && hv !== "auto") sys.setPref("hekamColor", "auto");
            sys.setPref("hekamColorMig", 1);
        }
    } catch (eMig) {}
    var autoCur = null, autoAt = 0, wasAway = false;
    /* v8.7.83: Auto also picks a new gradient on every return to Home (from a page, the grid, the screen saver or another app), never the same twice in a row */
    var AWAY = ["has-quran", "has-aplpage", "has-settings", "has-cc", "has-search", "has-blackout", "blackout-active", "screensaver-active", "mihrab-active", "mode-grid", "mode-full"];
    function isAway() {
        var b = document.body, i;
        if (!b) return false;
        for (i = 0; i < AWAY.length; i++) if (b.classList.contains(AWAY[i])) return true;
        return !!(document.documentElement && document.documentElement.classList.contains("apl-away"));
    }
    function homeEntered() {
        try {
            if (String(sys.pref("uiTextColor") || "") !== "auto") return;
            var t = Date.now();
            if (t - autoAt < 1500) return;
            autoAt = t;
            autoCur = null; apply();
            if (APL.hekamRefresh) APL.hekamRefresh();
        } catch (e) {}
    }
    function watchHome() {
        var a = isAway();
        if (wasAway && !a) homeEntered();
        wasAway = a;
    }
        APL.uiAutoGrad = function () { if (String(sys.pref("uiTextColor") || "") !== "auto") return null; if (!autoCur) apply(); return autoCur; };
    function apply() {
        var b = document.body;
        if (!b) return;
        /* v8.9.108 (audit B65): one scale with three levels (100 / 125 / 150). bigText stays in step for the code that reads it. */
        var _fs = String(sys.pref("fontScale") || (sys.pref("bigText") ? "125" : "100"));
        b.classList.toggle("big-text", _fs === "125" || _fs === "150");
        b.classList.toggle("font-150", _fs === "150");
        b.classList.toggle("hi-contrast", !!sys.pref("highContrast"));
        var f = String(sys.pref("uiFont") || "default");
        /* v7.2.0: real fonts. Old saved names are mapped to the nearest real one; "system" = the screen's own font (the old look). */
        var LEGACY = { tahoma: "cairo", serif: "elmessiri", notosans: "almarai", samsung: "system" };
        if (LEGACY[f]) f = LEGACY[f];
        var NAMES = ["default", "tajawal", "cairo", "almarai", "plex", "kufi", "naskh", "elmessiri", "readex", "changa", "amiri", "classic", "condensed", "heavy", "apl"];
        if (f !== "system" && NAMES.indexOf(f) < 0) f = "default";
        NAMES.forEach(function (n) { b.classList.toggle("font-" + n, f === n); });
        b.classList.toggle("font-ui", f !== "system");
        var acc = String(sys.pref("uiAccent") || "green");   /* v8.9.98 (his 52131433): launcher accent colour */
        if (["green", "gold", "blue"].indexOf(acc) < 0) acc = "green";
        b.classList.toggle("acc-gold", acc === "gold");
        b.classList.toggle("acc-blue", acc === "blue");
        b.classList.toggle("mq-night-mauve", String(sys.pref("mushafNightColor") || "mauve") === "mauve");
        var tc = String(sys.pref("uiTextColor") || "default");
        var TCS = ["violetpink", "ocean", "sunset", "aurora", "rosegold", "candy", "fire", "lavender", "cosmic", "mint", "neon", "gold", "mihrabgold"];
        /* v8.7.83: Auto = one gradient per launch (never the same one twice in a row), fixed until the next launch */
        if (tc === "auto") {
            if (!autoCur) {
                var last = String(sys.pref("uiTextAutoLast") || ""), pool = TCS.filter(function (x) { return x !== last; });
                autoCur = pool[Math.floor(Math.random() * pool.length)] || TCS[0];
                try { sys.setPref("uiTextAutoLast", autoCur); } catch (e) {}
            }
            tc = autoCur;
        } else { autoCur = null; }
        if (TCS.indexOf(tc) < 0) tc = "default";
        b.classList.toggle("txt-mauve", tc !== "default");
        var wg = String(sys.pref("widgetGlass") || "soft");
        b.classList.toggle("glass-clear", wg === "clear");
        ["lite", "airy", "deep", "soft", "mid", "mist", "gold", "emerald", "ice"].forEach(function (m) { b.classList.toggle("glass-" + m, wg === m); });   /* v8.9.89: more Widget Glass choices */
        b.classList.toggle("no-wblur", sys.pref("windowBlur") === false);   /* v8.9.97 */
        var qd = String(sys.pref("qaDebug") || "off");   /* v8.9.92: diagnostic switches for the widget under the listening card */
        ["outline", "nofilter", "plaintext", "noocc", "nobdf", "noradius", "nolayer", "up10", "noscale"].forEach(function (m) { b.classList.toggle("qadbg-" + m, qd === m); });
        TCS.forEach(function (n) { if (n !== "violetpink") b.classList.toggle("txt-g-" + n, tc === n); });
    }
    apply();
    ["bigText", "fontScale", "highContrast", "uiFont", "uiAccent", "uiTextColor", "mushafNightColor", "widgetGlass", "windowBlur", "qaDebug"].forEach(function (k) { sys.onPref(k, apply); });
    try {
        if (global.MutationObserver && document.body) { new global.MutationObserver(watchHome).observe(document.body, { attributes: true, attributeFilter: ["class"] }); }
        if (global.MutationObserver && document.documentElement) { new global.MutationObserver(watchHome).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] }); }
        document.addEventListener("visibilitychange", function () { if (document.hidden) wasAway = true; else watchHome(); });
        wasAway = isAway();
    } catch (e) {}

    if (global.APL_SAFE && document.body) {
        document.body.classList.add("perf", "reduce-motion", "auto-perf");
        global.setTimeout(function () {
            try { APL.toast("\u0627\u0644\u0648\u0636\u0639 \u0627\u0644\u0622\u0645\u0646: \u0627\u0644\u0645\u0624\u062B\u0631\u0627\u062A \u0645\u0642\u0641\u0648\u0644\u0629 \u0644\u0623\u0646 \u0627\u0644\u0634\u0627\u0634\u0629 \u0641\u0634\u0644\u062A \u062A\u0641\u062A\u062D 3 \u0645\u0631\u0627\u062A", true); } catch (e) {}
        }, 3000);
    }
    APL.safeMode = { active: !!global.APL_SAFE };

    /* 3) What's New (v3.3.3): shown once per version, 8 s after the Home Screen is up; also in Settings > Performance. Untested on the TV. */
    var NEWS_AR = [
        "✔ 8.8.2: شاشة المحراب الحي مبقتش بتقرّب الصورة طول الوقت (كانت بتشغّل معالج التلفزيون على نواة كاملة تقريباً). الصورة دلوقتي ثابتة وبتتغير كل ١٠ دقايق (كانت كل ٢٨ ثانية). التقريب البطيء بقى إعداد اختياري: الإعدادات > شاشة التوقف > تقريب بطيء لصورة المحراب الحي. وكمان: الشاشة الرئيسية وألواح الزجاج مبقوش بيترسموا تحت المحراب (وكارت الحكمة زي ما هو)، والساعة بتكتب على الشاشة لما النص يتغير بس، والصورة بتملى الشاشة بالظبط وهي ثابتة، والصورة الجاية بتتحمل قبل التبديل.",
        "✔ 8.8.1: تصحيح لغوي: كتابة «الصلوات الفائتة» و«الفائتة» بالصورة الصحيحة في صورة المتابعة وصف الإعداد والقوائم وصفحة «عن» والتنبيهات. لا تغيير آخر عن 8.8.0. إرشاد وليس فتوى، ولم يُراجع من عالم.",
        "✔ 8.8.0: تصحيحات لغوية، ومعالجة أكثر أماناً لأخطاء عارض الصورة، وتعامل أسلم مع تواريخ التوقيت الصيفي، وإصلاح في محرك الزكاة عند عدم بلوغ النصاب، وحفظ أسلم للبيانات، وتنقل بالريموت وتنبيهات خدمات أوضح. صورة المتابعة تعرض الآن عدد الصلوات المؤدّاة والفائتة في آخر ٤٠ يوماً. وإعداد اختياري جديد متوقف افتراضياً تفعّله أنت: إضافة الصلوات التي لم تعلّمها في الأيام الماضية إلى عدّاد القضاء تلقائياً (من يوم التفعيل، ولا شيء قبله). لا يتغير أي حكم. إرشاد وليس فتوى، ولم يُراجع من عالم.",
        "✔ 8.7.100: متابعة الصلاة (صفحة الصلاة والقرآن): جدول ٤٠ يوماً للصلوات الخمس وصورة لسجلك وشهادة إتمام تبقى بعد نيلها. عدّاد قضاء مع خطة ودليل الكفارات. إصلاحات وملاحظات أوضح في المواريث والزكاة؛ وإذا تلفت البيانات المحفوظة تُحفظ نسخة وتُعاد مع تنبيه. إرشاد وليس فتوى، ولم يُراجع من عالم.",
        "✔ 8.7.99: حاسبة الزكاة (صفحة الصلاة والقرآن): إجمالي الزكاة والمال والذهب بالعيار والفضة وعروض التجارة والأسهم والديون والحلي وغيرها. سؤال اختياري واحد في كل شاشة، وتخطي يبقي الافتراضي؛ النصاب ٨٥ جم ذهب عيار ٢٤ افتراضيا مع خيار عيار ٢١ لدار الإفتاء؛ مساعد تاريخ الحول وتنبيه السعر القديم؛ صفحة عن الزكاة بملاحظاتك وإضافاتنا. صفحة الصلاة صارت ٣ كروت مناسبات وصف صغير للمواريث والزكاة بأيقونات جديدة. نافذتا الزكاة والمواريث بزجاج شفاف (صلب في وضع الأداء). إرشاد وليس فتوى، ولم تُراجع من عالم.",
        "✔ 8.7.98: حاسبة المواريث (القانون المصري ٧٧ لسنة ١٩٤٣ ومذاهب أخرى): تفتحها من الكارت الرابع في صفحة الصلاة والقرآن. سؤال واحد في كل شاشة بالريموت، والمبلغ والوصية اختياريين، وزر التخطي أو أزرار القنوات يتركان الافتراضي. تشمل الورثة والعول والرد والعمريتين والمشتركة والأكدرية والجد مع الإخوة و١٤ قانوناً أو مذهباً والحمل والمفقود والوصية الواجبة المصرية. الأحكام تتبع موقع المواريث ولم تُراجع بشكل مستقل؛ هذا استرشاد وليس فتوى ولا إعلام وراثة. غير مشمول بعد: الخنثى وأنواع الورثة الإضافية وتعدد الوصايا والمناسخات. وفيه أيضاً تحسينات التحميل الكسول والراديو وواجهة الإعدادات السابقة.",
        "✔ 8.7.97: خلفيات أوضح: الـ23 صورة (مساجد وطبيعة) اللي اتضافت قريب اتبدلت بالأصول الكاملة (عرض 1920 من غير ضغط زيادة) فبقت واضحة على تلفزيون 1080. اتضافت 4 صور مساجد جديدة للخلفيات وللمحراب الحي، واتشالت 3 صور ملهاش أصل. الحزمة بقت أكبر بكتير. لسه مجرّبتش على تلفزيون حقيقي.",
        "✔ 8.7.96: إذاعة جديدة بصوت الشيخ محمد رفعت (إذاعة إنترنت لايف، لسه مجرّبتش على تلفزيون حقيقي). المفضلة بقت من غير حد (الزيادة بتنزل سطر جديد)، وزر إذاعات بلغات أخرى بقى بعد المفضلة. شاشة التوقف مابتشتغلش وصفحة استماع القرآن مفتوحة. الطقس بيتحدث كل ساعتين بدل كل ١٥ دقيقة.",
        "✔ 8.7.95: في إعدادات الرئيسية، وإنت بتتحرك على الصور في اختيار الخلفية، خلفية الإعدادات كلها بتعرض الصورة واسمها (OK تثبت، رجوع يرجع القديمة). خلفيتين جديدتين جوه التطبيق: موجة من فوق وحالم في الفضاء.",
        "✔ 8.7.94: التسريع بقى يشتغل فعلاً على التلفزيون (مسار صوت مختلف، والصوت بيبقى أرفع مع السرعة) من ٠٫٧٥ لـ ٢×. نافذة التحفيظ: عدد الآيات من ١ لـ ١٠، التكرار فيه ١٥، والوقفة ٣ و٥ و٦ و٧ و٩ و١٠ ثواني، وأول آية بأزرار سهلة. الوقفة والربط بيتقفلوا كل مرة تفتح الصفحة. ١٤ خلفية طبيعة جديدة جوه التطبيق. صفحة الاستماع فيها خيار خلفية في المزيد (ثابتة أو زي الرئيسية أو أي صورة) مع معاينة فورية.",
        "✔ 8.7.93: المفضلة بقت لحد ٥ إذاعات. نافذة التحفيظ: صياغة أوضح وسطر ملخص مباشر. زر جديد اسمه التكرار جنب التحفيظ في شريط الاستماع لتحديد عدد المرات. خياران جديدان مقفولان افتراضياً: وقفة بعد كل آية عشان تردّد بعد القارئ، وربط كل مجموعة بالتي قبلها. كل الأرقام في النافذة والشريط بقت أرقاماً عادية كبيرة. لم يُجرَّب على التلفزيون الحقيقي بعد.",
        "✔ 8.7.92: زر التحفيظ في صفحة الاستماع للقرآن: اختار مجموعة من ٢ لـ ٧ آيات وأول آية وعدد التكرار. الإذاعات المفضلة: اضغط OK مطولاً على أي إذاعة تضيفها (لحد ٣)، وتظهر جنب زر الإذاعة الأصلية، والضغط المطول على المفضلة يشيلها. مواقيت الصلاة للشهر كله: زر جديد في صفحة الصلاة. اختيار الخلفية: صور جاهزة أو رابط صورتك مع معاينة مباشرة. ١٠ صور مساجد جديدة في الخلفيات وشاشة المحراب. خيار الخلفية الضبابية اختياري ومقفول افتراضياً. فحص تحديث أسرع. لم يُجرَّب على التلفزيون الحقيقي بعد.",
        "✔ 8.7.91: صف الذكر لما تقف عليه: البلاطة ما بقتش ترتفع ولا يتغير لونها، والكتابة نفسها بتبقى بسفوري متدرج وبتكبر شوية، فبتتقري بوضوح والأداء أخف على التلفزيون. تبويب «كل الأذكار» بقى «أذكار حسب الحال» (بالإنجليزي: Azkar by occasion). اتأكدت إن كل الأذكار (٦٧٩) في كل القوائم والأبواب ليها ترجمة إنجليزية. لسه ما اتجربش على تلفزيون حقيقي.",
        "✔ 8.7.90: زرار الأذكار بقى فيه مكتبة أذكار كاملة: ٢٤ فئة (الاستيقاظ والوضوء والمسجد والأذان والصلاة والسفر والطعام وغيرها) وحوالي ٥٣٠ ذكر، وكل ذكر معاه ترجمته الإنجليزية. تفتحها من تبويب «كل الأذكار» الجديد، والقوائم الخمسة السريعة زي ما هي وزادت عليها أهم الأذكار (الصباح والمساء من غير تكرار). الفضل والمصدر بيظهروا بس لما يكونوا متحقق منهم في كتب الحديث، وغير كده الشاشة بتقول إنه مفيش فضل مسجل. آيات القرآن بتظهر برقم السورة والآية وترجمة Saheeh International. وصف الودجات تحت كارت الاستماع بقى لوح زجاجي واحد بأربع خانات. لسه ما اتجربش على تلفزيون حقيقي.",
        "✔ 8.7.89: صف الودجات تحت كارت الاستماع بقى أربع خانات متساوية ونص المهام مابقاش يتقطع حرف حرف. لو النت فصل أثناء الآية بيعيد نفس الآية بهدوء ٣ مرات قبل رسالة الخطأ. ترجمة الإنجليزي بتخفي أرقام الحواشي زي [2011] والباقي زي ما هو مع بقاء الإشارة لـ QuranEnc. قائمة الأجزاء مابقتش بتظهر عليها شاشة التوقف أو المحراب زي قائمة السور. ويدجت الصلاة في صفحة الاستماع بيتبني من جديد بس لما محتواه يتغير (تقريبًا مرة في الدقيقة بدل كل ١٥ ثانية) والزجاج الضبابي بيرجع في نفس اللحظة، علشان يبطل الشفاف والرعشة. وشكل صفحة المصحف السيبيا بقى هو الافتراضي لمن لم يحفظ اختيارًا (الاختيارات المحفوظة زي ما هي). غير مجرّب على التلفزيون.",
        "✔ 8.7.88: تظليل المصحف أخف وشفاف فحروف الآية النازلة تحت السطر بتفضل ظاهرة، تفسير ابن كثير بالإنجليزي أونلاين في وضع الإنجليزي، عدّاد المناسبة الإسلامية الجاية في صف صفحة الاستماع، خط آية ثابت أميري، ظل خفيف للنص في الزجاج الشفاف، والحزمة أصغر بحوالي ١٫٤ ميجا من غير ما نشيل أي ميزة.",
        "✔ 8.7.87: نوافذ السور والقرّاء والبحث والخيارات زجاج بدون إطار والاسم المحدد بس هو اللي بينوّر بتدرّج النيون، خلفية صورة لصفحة الاستماع وصف الصلاة زجاجي، ترجمة إنجليزية تحت الآية في وضع الإنجليزي، زينة رمضان والعيد فوق الساعة، تظليل الآية في المصحف أخضر خفيف من غير تكرار، والتلاوة بتكمّل لما تخرج من صفحة الاستماع.",
        "✔ 8.7.86: إصلاح قص صف الويدجتس في صفحة الاستماع، نافذة القرّاء زجاج وأصغر، خيار زجاج الويدجتس (ضبابي أو شفاف تماما)، تدرّج أخضر فسفوري، ونصوص أوضح على الخلفيات المتوسطة.",
        "✔ 8.7.85: صف التطبيقات ثابت في مكانه ومبيطلعش فوق، ولون الحكمة بيتبع التلقائي إلا لو اخترت لونها بنفسك (القديم اتصفّر مرة واحدة).",
        "✔ 8.7.84: التلقائي بيغير التدرج في كل رجوع للرئيسية، اتصلح وميض الزجاج، الساعة بزجاج ضبابي زي الباقي، نص أوضح على الزجاج الغامق، لون المصحف الليلي موف من الأول، وسطر المصدر تحت نصيحة رمضان بيتبع لون الخط.",
        "✔ 8.7.83: وضع \"تلقائي\" للون الخط (تدرّج جديد كل تشغيل) وهو الافتراضي الجديد، والحكمة بتتبعه إلا لو اخترت لونها بإيدك، والزجاج بيخفت مع تعتيم الليل، وصف التطبيقات نزل ٦ بكسل.",
        "✔ 8.7.82: زجاج الويدجت بقى بيمشي مع الخلفية (غامق للخلفية الغامقة وفاتح للفاتحة) من غير توهج، وحجم الحكمة محدود، ومسافة ٢٤ بكسل موحّدة بين الويدجت وصف التطبيقات.",
        "✔ 8.7.81: ١١ تدرّج ألوان للخط وكلها كمان في ألوان ويدجت الحكمة (مستقلة)، وزجاج ضبابي فاتح واحد لكارت الصلاة والحكمة وويدجت رمضان والعيد ويظهر على التلفزيون، والأخضر الفسفوري بيتحول للتدرّج، وموف المصحف الليلي أوضح، وحكمة المحراب بتاخد لونها، والمحراب مبيشتغلش في المصحف وقائمة السور واستماع القرآن. اتجرّب على متصفح الكمبيوتر بس، مش على التلفزيون.",
        "✔ 8.7.80: ٥ تدرّجات ألوان جديدة للخط (أزرق محيطي، غروب، شفق، ذهبي وردي، وردي إلى سماوي)، الأخضر الفسفوري في كارت الصلاة بيتحول للتدرّج، وعدّاد الميحراب بقى بالتدرّج، وزجاج الحكمة أبيض ضبابي. الميحراب مبقاش يشتغل في المصحف وقائمة السور واستماع القرآن. اتجرّب على متصفح الكمبيوتر بس، مش على التلفزيون.",
        "✔ 8.7.79: خيار جديد: لون نص المصحف في الوضع الليلي (الافتراضي أو موف بنفسجي-وردي) من الإعدادات › الصلاة والقرآن. نص القرآن نفسه ما اتغيّرش. متجرّب على متصفح بس مش على الشاشة.",
        "✔ 8.7.78: تدرّج الخط البنفسجي-وردي بقى يشمل عدّاد الصلاة وكلام كارت الصلاة وعدّاد الميحراب، واختيار الافتراضي بيشيل كل ألوان التدرّج فورًا، وويدجت الحكمة ليه لونه المنفصل، وزجاج التدرّج بقى شفاف وضبابي. متجرّب على متصفح بس مش على الشاشة.",
        "✔ 8.7.77: كارت ويدجت رمضان بقى دايمًا فوق صف التطبيقات وتحت كارت الصلاة بدون تداخل، وخيار جديد في المظهر: لون نص اللانشر (تدرّج بنفسجي-وردي) بما فيه شاشة الميحراب، وزجاج أغمق للتدرّج. متجرّب على متصفح بس مش على الشاشة.",
        "✔ 8.7.76: تحديث وضع رمضان والعيد: زينة حمراء وفوانيس ونجوم بتلمع، التهنئة جوّه كارت الساعة، ألعاب نارية أكتر واقعية، وخيارين جداد في الإعدادات لإيقاف الزينة وإيقاف الألعاب النارية، ولون حكمة بنفسجي-وردي. الوضع بيتبدّل عند المغرب. متجرّب على متصفح بس مش على الشاشة.",
        "✔ 8.7.75: وضع رمضان والعيد: في رمضان زينة الخيامية فوق الشاشة الرئيسية و\"رمضان كريم\" تحت الساعة وهلال في الحكمة. في أيام العيد \"عيد مبارك\" وألعاب نارية بعد ٢٫٥ ثانية من فتح الشاشة الرئيسية. جرّبهما من الإعدادات > الصلاة والقرآن > تجربة وضع رمضان والعيد.",
        "✔ 8.7.74: إصلاح عدّاد ساعات السماع: صار يحسب صفحة القرآن والمصحف وسورة الكهف، وأي صوت يشتغل داخل اللانشر بما فيه تكبيرات العيد، بدون حد أدنى. الأذان والتنبيهات لا تُحسب.",
        "✔ 8.7.73: إصلاحات المصحف: اختفى المربع البني على الآية التي يفتح عليها، ولا تظهر شاشة التوقف أو المحراب أو صندوق الحكمة فوق المصحف، والتظليل الأخضر باقٍ.",
        "✔ 8.7.72: إصلاحات المصحف وفحص الإنترنت: الحكمة لا تظهر فوق المصحف، لا مربع بيج حول الآية، حُذفت حكمة واحدة، وسطر فحص كل تطبيق أقصر.",
        "✔ 8.7.71: صفحة إنترنت جديدة مرتبة مع فحص لكل تطبيق، عداد الاستماع يتحدث مباشرة ويُحفظ، الضغط على الإذاعة الشغالة يوقفها، حركة المحراب مقفولة افتراضياً مع خيار تشغيلها، وشاشة توقف سوداء. غير مجرَّب على التلفزيون.",
        "✔ 8.7.70: زر إنترنت جديد يعرض استهلاك الشهر والأسبوع واليوم (تقديري للراديو والصور)، ومؤقت استماع بجانب إذاعات القرآن واسم الإذاعة الشغالة، وضغطة على الراديو تفتح الخيارات ومطوّلاً تشغّله، وسبحة بخط كبير ترجع مكان ما وقفت، وأذكار جديدة.",
        "✔ 8.7.69: زر سبحة جديد (سبحة بحبات وشرّابة، ذكر واحد في كل مرة)، الأذكار بالإنجليزي، والضغط المطوّل على الذكر يعرض فائدته ومصدره، والشروق وتغيير الحكمة كل دقيقتين وشاشة ميحراب إنجليزية، زر إذاعات بلغات أخرى (مرتبة حسب اللغة)، اختيار الإذاعة يبقيك في القائمة، شكل خفيف بسيط للبحث وحروف الإذاعات، وصفوف أضيق، ونص إنجليزي كامل في صفحة الصلاة والقرآن. لم تُجرَّب على التلفزيون.",
        "✔ 8.7.68: زر الشاشة السوداء قبل زر الكهف، وقائمة الإذاعات تفتح على الإذاعة الأصلية، بدون عناوين الأقسام، بأسماء أصغر وصفوف أضيق، وشريط حروف بحث الشاشة الرئيسية في صف واحد. لم تُجرَّب على التلفزيون.",
        "✔ 8.7.67: شريط حروف زجاجي طويل بمفاتيح كبيرة لقائمة الإذاعات ولبحث الشاشة الرئيسية، زر الإذاعة الأصلية كبير فوق الشريط وقائمة الإذاعات بعرض الشاشة تحته، والعنصر المحدد يظهر كاملاً دائماً حتى أسفل القائمة، ولا يظهر حرف ليس تحته تطبيق أو إذاعة. لم تُجرَّب على التلفزيون.",
        "✔ 8.7.66: قائمة الإذاعات والبحث والإطفاء التلقائي وأشكال المصحف. أيقونة الراديو تعرض «اضغط OK مطولاً لاختيار إذاعة». قائمة الإذاعات فيها زر الإذاعة الأصلية (القاهرة) وصف حروف (الموجودة فعلاً فقط، و«الجميع» أولاً) والتصفية فورية بمجرد الوقوف على الحرف؛ وبحث الشاشة الرئيسية بنفس الطريقة. الإذاعات اللي كانت بتقطع: في مراقب جديد بيعيد الاتصال وبيجرب العنوان الاحتياطي (السبب مش مؤكد على التلفزيون). زرّي الشاشة السوداء وتكبير العيد اتبدلوا. الإطفاء التلقائي: اتقوّى بخطّ دفاع تاني من التطبيق نفسه بيوقف الصوت وبيبعت زر الطاقة. المصحف: الشكل الورقي هو الأساسي، والأخضر لسه موجود، وزر الشكل بيدوّر: ورقي، سيبيا، هادئ، ليلي، أخضر. غير مجرّب على التلفزيون.",
        "✔ 8.7.65: إذاعات القرآن الكريم. اضغط مطولاً على OK على أيقونة الراديو في صفحة الصلاة والقرآن تظهر قائمة بـ ١٧٢ إذاعة قرآنية (تلاوات لقراء كثيرين، وترجمات المعاني، والتفسير، والأذكار، والسيرة النبوية، والرقية، والفتاوى وغيرها) مقسمة حسب النوع، واختر منها. الإذاعة المختارة تتحفظ وتشتغل من أيقونة الراديو ومن صفحة الاستماع للقرآن ومركز التحكم وشاشة التوقف؛ وإذاعة القاهرة تفضل أول صف والإذاعة الأساسية. كل إذاعة ليها عنوان احتياطي. الإذاعات من القائمة العامة لموقع MP3Quran.net. غير مجرّب على التلفزيون: اتفحص في Chrome بدون شاشة على التطبيق الحقيقي، ولسه محتاج تجربة على التلفزيون.",
        "✔ 8.7.64: طقطقة أقل في الآيات القصيرة. أول انتقال في التلاوة (من الآية الأولى للتانية) كان بيبدأ بعد ما الأولى تخلص فيحصل فاصل صغير وخرج الصوت يهدا. دلوقتي الآية الأولى كمان بتتحمّل وتتفك أول ما تتخزّن فمدتها الحقيقية معروفة، والآية الجاية بتبدأ على ساعة الصوت قبل نهاية الأولى بأجزاء من الثانية، فخرج الصوت مابيهداش، وبعدها السلسلة بتكمل زي ٨.٧.٦٢. لو الأولى ماتفكتش في وقتها بيرجع للسلوك القديم. غير مجرّب على التلفزيون.",
        "✔ 8.7.63: إصلاح قطع الآيات الطويلة في التلاوة. نسخة الآية المحمّلة كانت بتتشغّل من عنوان داخلي (blob) وبعض مشغّلات التلفزيون بتقطعها في الملفات الطويلة؛ دلوقتي المشغّل بيشغّل العنوان الحقيقي دايماً، والنسخة المحمّلة بتُستخدم بس للانتقال من غير فاصل (للملفات الأصغر من حوالي ٦٠٠ كيلوبايت)، والانتقال للآية الجاية بيبدأ عند النهاية الحقيقية للملف مش عند مدة مقدّرة فمبقاش بيقفز بدري. غير مجرّب على التلفزيون.",
        "✔ 8.7.62: اختفاء الطقطقة بين الآيات في التلاوة (المصحف وصفحة الاستماع). قبل كده المشغّل كان بيتعاد تحميله مع كل آية وده ممكن يبان في صوت التلفزيون كفصل ووصل سريع. دلوقتي الآية الجاية بتكون متحمّلة ومفكوكة جاهزة وبتبدأ على ساعة الصوت في نفس لحظة نهاية اللي قبلها، وكل آية بعدها بنفس الطريقة، فخرج الصوت مابيتقفلش بين الآيات. لو التلفزيون مادعمش كده المشغّل بيرجع لطريقة ٨.٧.٦١. غير مجرّب على التلفزيون.",
        "✔ 8.7.61: إصلاح تلاوة المصحف على التلفزيون (٨.٧.٦٠ كانت بتظهر الرسالة والصوت بيفصل أو مبيشتغلش). الآيات الجاية بقت بتتحمّل في الخلفية وتتشغّل من مشغّل صوت واحد، الإذاعة بتتوقف بس لو شغالة فعلاً، والضغطة المتكررة من الريموت مابقتش توقف التلاوة ولا تفتح التفسير بالغلط، ولو الصوت مابدأش بتظهر رسالة بالسبب. غير مجرّب على التلفزيون.",
        "✔ 8.7.60: تلاوة آية من المصحف: اضغط مطوّلًا على OK على نص الصفحة فتبدأ التلاوة من الآية المحددة بصوت القارئ المختار في صفحة الاستماع، وتكمل آية بعد آية وتقلّب الصفحة لوحدها، وضغطة مطوّلة تانية بتوقفها. الضغطة القصيرة على OK لسه بتفتح التفسير. وكمان المشغّل بقى بيحمّل الآيتين الجاية قبل وقتها، في تلاوة المصحف وفي صفحة الاستماع، فالآية الجاية بتبدأ من غير وقفة. غير مجرّب على التلفزيون: اتجرّب في متصفح بدون شاشة بس.",
        "✔ 8.7.59: الإعدادات ← Vetro Root Controls بقت بتقفل بشاشة «عن Vetro»: يعني إيه Vetro، وإيه اللي اللانشر بيكسبه منه، وفين خيار «خلي الشاشة دي الافتراضية» أصلاً، وإزاي يتثبّت وإيه اللي تخلي بالك منه. وعدّاد القرّاء بقى ٤١ زي القايمة.",
        "✔ 8.7.58: التحديث من جوه اللانشر بقى بياخد نسخة من الملفات الحالية قبل ما ينسخ الجديدة، ولو النسخ فشل بيرجّعها.",
        "✔ 8.7.57: البداية أسرع: الرئيسية بتظهر فوراً من آخر قايمة تطبيقات وبعدين بتتحدّث، وشاشة بدء بالاسم بدل الشاشة السودا، ونسخة تانية من الإعدادات بترجع لوحدها لو الكهربا اتقطعت وضاعت الإعدادات.",
        "✔ 8.7.56: زر الرجوع في مشغل الأناشيد بيقفل المشغل ويرجّعك لقائمة الأناشيد على نفس الأنشودة بدل الشاشة الرئيسية.",
        "✔ 8.7.55: واجهة إنجليزي: ودجت رمضان بالإنجليزي بالكامل، وودجت الحكمة بيسحب من مجموعة إنجليزي جديدة (٤٥٤ حكمة). العربي زي ما هو.",
        "✔ 8.7.54: لما تكون على أول صف في الرئيسية، زر الرجوع مرة واحدة يفتح مركز التحكم.",
        "✔ 8.7.54: لوحة مركز التحكم بقت زجاج شفاف (الخلفية بتتغبّش ورا اللوحة زي ستارة الموبايل)، بحواف مدوّرة، وكل الأزرار بتظهر كاملة من غير ما الصف الأخير يتقطع.",
        "✔ 8.7.53: تصحيح رمضان أو العيد بالإيد بقى أقوى من التواريخ اللي بتيجي أونلاين، وتحديث أونلاين جاي مبيحركوش.",
        "✔ 8.7.52: نصين في الإعدادات كانوا بالإنجليزي في الوضع العربي واتترجموا.",
        "✔ 8.7.51: تصحيح التاريخ الهجري بالإيد (أو من الإنترنت) مبقاش يسيب الشهر اللي قبله 31 أو 32 يوم. اتظبطت صياغة حالة التواريخ.",
        "✔ 8.7.50: بداية رمضان والأعياد بتتحدث أونلاين حسب دولتك (الإعدادات ← دولة إعلان الأهلّة). مصر بس اللي فيها تواريخ معلنة دلوقتي، والباقي تقدير.",
        "✔ 8.7.49: شلت دعاء ليلة القدر المكرر من العشر الأواخر (١٥٠ عنصر دلوقتي).",
        "✔ 8.7.48: القائمة اسمها «الأناشيد». رجوع من مشغل النشيد بيقفله ويوقف الصوت ومبيسيبش حاجة على الشاشة.",
        "✔ 8.7.47: ٧ أناشيد وقصائد زيادة بتشتغل من رابط archive.org بتاعك وفي أول القائمة؛ والقائمة اسمها «الأناشيد والأغاني». زر رجوع دلوقتي بيقفل المشغل ويوقف الصوت دايمًا.",
        "✔ 8.7.46: أغنيتين رمضان والعيد بتشتغل دلوقتي مباشرة من الروابط اللي حطيتها (مشغّل صغير: OK إيقاف/تشغيل، يمين/شمال ١٠ ثواني، رجوع إغلاق). لو الملف ماشتغلش في ١٥ ثانية بتفتح على يوتيوب.",
        "✔ 8.7.45: في شاشة المحراب الحي، أول ضغطة OK بتشغّل الراديو (كانت محتاجة ضغطتين).",
        "✔ 8.7.44: أغاني رمضان والعيد بتفتح الفيديو نفسه بدل الشاشة الرئيسية ليوتيوب (تطبيق يوتيوب، وبعده TizenTube، وبعده YouTube Dummy، وآخر حاجة متصفح التلفزيون). الأغنيتين «أهلا بالعيد» و«رمضان جانا» بقوا الاتنين في الإعدادات > الصلاة والقرآن > أغاني رمضان والعيد.",
        "✔ 8.7.43: ودجت رمضان بقى على 3 مراحل مش بتتخلط: قبل رمضان بيوم لحد اليوم ٢٠ (أدعية ونصايح وفضائل)، من ٢١ لـ٣٠ (العشر الأواخر وليلة القدر وقيام الليل بس)، وأول ٣ أيام عيد الفطر (نصايح العيد بس). اليوم الإسلامي بيبدأ من المغرب. معاينات جديدة في الإعدادات، وإطار الشاشة الذهبي اتشال من المحراب الحي.",
        "✔ 8.7.42: قسم جديد «أغاني رمضان والعيد» في الإعدادات (الصلاة والقرآن، وسط عناصر رمضان) بيفتح «أهلا بالعيد» على يوتيوب، وأغنية تانية مخفية في الإعدادات > الدعم. الأغنية بتفتح أول حاجة في YouTube Dummy، وبعدها TizenTube، وبعدها تطبيق يوتيوب، وآخر حاجة متصفح التلفزيون. بتشتغل أونلاين بالصورة ومفيش حاجة متخزنة في اللانشر.",
        "✔ 8.7.41: ويدجت رمضان بقى في نص الشاشة فوق صف التطبيقات مباشرة، بمسافة واضحة تحت كارت الصلاة وبعيد عن اسم التطبيق ووصفه. والمحتوى زاد من ٣٨ لـ ١٢٠ دعاء ونصيحة وأدعية ليلة القدر وفضائل رمضان (قرآن وأحاديث صحيحة فقط)، وكل مصدر حديث بقى مكتوب كامل زي «صحيح البخاري · حديث ٢٠١٧».",
        "✔ 8.7.40: ويدجت رمضان جديد في الشاشة الرئيسية (في رمضان بس): كارت زجاجي فوق صف التطبيقات فيه هلال كبير (وفانوس في الأيام الأولى) ومعاه دعاء أو نصيحة أو دعاء ليلة القدر بمصدره من القرآن أو الحديث، عربي وإنجليزي وبدون إنترنت؛ وأدعية ليلة القدر في العشر الأواخر. في الإعدادات إيقاف وتشغيل ومعاينة. درجة الحرارة بقت بحجم «منذ الظهر» ولونها أزرق زي المهام. صفحة تحديث اللانشر بتعرض آخر إصدار معروف فورًا. جملة «اضغط لتحت لقراءة الباقي» بتظهر بس لما النص فعلاً أطول من المربع، والمربع أطول. وويدجت الحكمة بعيد عن حافة الشاشة أكتر.",
        "✔ 8.7.39: شارة «OK · تشغيل الراديو» اللي على شاشة توقف المحراب الحي اتحذفت خالص — دلوقتي لما تضغط OK بيظهر تنبيه صغير إن الراديو اتشغّل أو اتوقف؛ وودجت الحكمة بقى بيختار من مكتبة الكلم الطيب كلها (أكتر من ٣٢ ألف حكمة) مش من عيّنة ألف بس",
        "✔ 8.7.38: التاريخ الهجري اتصلح (كان متقدّم يوم كامل: بدايات الشهور الهجرية المعلنة من دار الإفتاء المصرية بقت هي المعتمدة، لحد جمادى الآخرة 1448)",
        "✔ 8.7.37: تجربة المدفع بتشتغل فوراً (كانت بتاخد حوالي 8 ثواني وهي بتدوّر على مخرج الصوت)؛ وأزرار الريموت المربوطة بتطبيقات بترجع لوحدها لو Vetro فقد قائمة الأزرار كلها",
        "✔ 8.7.36: أزرار الريموت المربوطة بتطبيقات ما بتضيعش لو خرجت من اللانشر وانت بتربط زر؛ القائمة بتتحفظ قبل ما Vetro تتفضى وبترجع لما اللانشر يرجع",
        "✔ 8.7.35: تنبيه الأذان والتجربة بالخلفية اتصلحوا (المشغّل الخلفي كان ما بيتثبتش)؛ وزر تجربة 8 ثواني بقى بيشتغل والتطبيق التاني قدامك؛ وفحص الجاهزية بقى بيقول الحقيقة",
        "✔ 8.7.34: تثبيت التحديث بقى يقول بالظبط أنهي خطوة فشلت وليه؛ وبيفحص التلفزيون الأول (Vetro والمجلد والأدوات) وبيتأكد من الملف المحمّل",
        "✔ قائمة «إيه الجديد» بتتحرك بالأسهم فوق وتحت؛ وويدجت الحكمة بقى بعيد عن الساعة وويدجت الصلاة",
        "✔ 8.7.33: الحكمة بتظهر كاملة دايماً؛ فحص التحديث مرة كل 24 ساعة؛ وتجربة المدفع بتبدأ أسرع",
        "✔ 8.7.32: صوت المدفع بيتدوّر عليه في أماكن أكتر؛ والموقع التلقائي بيسأل خدمات أكتر",
        "✔ 8.7.31: تثبيت التحديث من جوه اللانشر؛ وكل منافذ HDMI الأربعة بتظهر",
        "✔ 8.7.28: الموقع التلقائي اختياري (مقفول افتراضياً)؛ اختيار الدولة ثم المدينة؛ مفاتيح المصحف؛ والمحراب الحي شاشة التوقف الافتراضية",
        "\u2714 8.7.27: \u0627\u0644\u0645\u062f\u064a\u0646\u0629 \u0628\u062a\u062a\u062d\u062f\u062f \u0644\u0648\u062d\u062f\u0647\u0627 \u0645\u0646 \u0628\u064a\u0627\u0646\u0627\u062a \u0627\u0644\u0634\u0627\u0634\u0629 (\u0627\u0644\u062f\u0648\u0644\u0629 \u0648\u0627\u0644\u0645\u0646\u0637\u0642\u0629 \u0627\u0644\u0632\u0645\u0646\u064a\u0629) \u0648\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0625\u0646\u062a\u0631\u0646\u062a\u060c \u0648\u062a\u0642\u062f\u0631 \u062a\u062e\u062a\u0627\u0631\u0647\u0627 \u064a\u062f\u0648\u064a \u0641\u064a \u0623\u064a \u0648\u0642\u062a",
        "\u2714 \u0627\u0644\u062a\u0642\u0648\u064a\u0645 \u0627\u0644\u0647\u062c\u0631\u064a \u0628\u064a\u062a\u0628\u0639 \u062f\u0648\u0644\u0629 \u0627\u0644\u0645\u062f\u064a\u0646\u0629\u060c \u0648\u0645\u0648\u0639\u062f \u0631\u0645\u0636\u0627\u0646 \u0648\u0627\u0644\u0639\u064a\u062f \u0628\u064a\u062a\u062c\u062f\u062f \u0644\u0648\u062d\u062f\u0647 \u0648\u0645\u0639\u0627\u0647 \u0632\u0631 \u062a\u062d\u062f\u064a\u062b \u064a\u062f\u0648\u064a \u0648\u062a\u0635\u062d\u064a\u062d \u0628\u0627\u0644\u0623\u064a\u0627\u0645",
        "\u2714 \u0627\u0644\u062a\u0627\u0631\u064a\u062e \u0627\u0644\u0647\u062c\u0631\u064a \u0648\u0627\u062d\u062f \u0641\u064a \u0643\u0644 \u0627\u0644\u0634\u0627\u0634\u0627\u062a\u060c \u0648\u0627\u0644\u0639\u0644\u0627\u0645\u0629 \u2248 \u0645\u0639\u0646\u0627\u0647\u0627 \u0625\u0646 \u0627\u0644\u0645\u0648\u0639\u062f \u0644\u0633\u0647 \u0645\u0627 \u0627\u062a\u0639\u0644\u0646\u0634 \u0631\u0633\u0645\u064a\u064b\u0627",
        "\u2714 8.7.26: \u0648\u0642\u062a \u0627\u0644\u0639\u0634\u0627\u0621 \u0641\u064a \u0631\u0645\u0636\u0627\u0646 \u0628\u0637\u0631\u064a\u0642\u0629 \u0623\u0645 \u0627\u0644\u0642\u0631\u0649 \u0628\u0642\u0649 120 \u062f\u0642\u064a\u0642\u0629 \u0628\u0639\u062f \u0627\u0644\u0645\u063a\u0631\u0628 \u062d\u062a\u0649 \u0644\u0645\u0627 \u0627\u0644\u0646\u062a \u064a\u0643\u0648\u0646 \u0642\u0627\u0637\u0639",
        "\u2714 \u0627\u0644\u0645\u062f\u064a\u0646\u0629 \u0627\u0644\u0644\u064a \u0628\u062a\u062f\u0648\u0631 \u0639\u0644\u064a\u0647\u0627 \u0628\u062a\u0627\u062e\u062f \u0645\u0646\u0637\u0642\u062a\u0647\u0627 \u0627\u0644\u0632\u0645\u0646\u064a\u0629 \u0627\u0644\u062d\u0642\u064a\u0642\u064a\u0629 \u0628\u062f\u0644 \u062a\u0648\u0642\u064a\u062a \u0627\u0644\u0642\u0627\u0647\u0631\u0629",
        "\u2714 \u0623\u0633\u0645\u0627\u0621 \u0645\u0646\u0627\u0633\u0628\u0627\u062a\u0643 \u0627\u0644\u0644\u064a \u0643\u062a\u0628\u062a\u0647\u0627 \u0628\u0642\u062a \u0628\u062a\u0638\u0647\u0631 \u0632\u064a \u0645\u0627 \u0643\u062a\u0628\u062a\u0647\u0627 \u0641\u064a \u0627\u0644\u0648\u0636\u0639 \u0627\u0644\u0625\u0646\u062c\u0644\u064a\u0632\u064a",
        "\u2714 \u0631\u0633\u0627\u064a\u0644 \u0641\u062d\u0635 \u0627\u0644\u062a\u0644\u0641\u0632\u064a\u0648\u0646 \u0648USB \u0628\u0642\u062a \u0628\u0627\u0644\u0625\u0646\u062c\u0644\u064a\u0632\u064a \u0643\u0645\u0627\u0646",
        "\u2714 8.7.25: \u0642\u0627\u0631\u0626 \u0627\u0644\u0645\u0635\u062d\u0641 \u0648\u0645\u0634\u063a\u0651\u0644 \u0627\u0644\u0642\u0631\u0622\u0646 \u0648\u0627\u0644\u0641\u062d\u0635 \u0648\u0643\u0644 \u0627\u0644\u0625\u0639\u062f\u0627\u062f\u0627\u062a \u0628\u0642\u062a \u0628\u0627\u0644\u0625\u0646\u062c\u0644\u064a\u0632\u064a \u0643\u0627\u0645\u0644 \u0644\u0645\u0627 \u0627\u0644\u0644\u063a\u0629 English",
        "\u2714 \u0632\u0631 \u062d\u0648\u0627\u0641 \u0627\u0644\u0634\u0627\u0634\u0629 \u0641\u064a \u0627\u0644\u0645\u0635\u062d\u0641 \u0628\u0642\u0649 \u064a\u0646\u0641\u0639 \u062a\u0648\u0635\u0644\u0647 \u0628\u0627\u0644\u0631\u064a\u0645\u0648\u062a",
        "\u2714 \u0627\u0644\u0637\u0642\u0633 \u0645\u0628\u0642\u0627\u0634 \u064a\u0639\u0631\u0636 \u0642\u0631\u0627\u0621\u0629 \u0645\u062f\u064a\u0646\u0629 \u062a\u0627\u0646\u064a\u0629 \u0628\u0639\u062f \u062a\u063a\u064a\u064a\u0631 \u0627\u0644\u0645\u062f\u064a\u0646\u0629 \u0623\u0648 \u0627\u0644\u0648\u062d\u062f\u0629",
        "\u2714 \u0623\u0648\u0642\u0627\u062a \u0627\u0644\u0635\u0644\u0627\u0629 \u0648\u0627\u0644\u0637\u0642\u0633 \u0644\u0644\u0639\u0627\u0644\u0645 \u0643\u0644\u0647 (\u0645\u062f\u0646 \u0648\u062f\u0648\u0644 \u0628\u0637\u0631\u064a\u0642\u0629 \u062d\u0633\u0627\u0628 \u0643\u0644 \u0628\u0644\u062f)",
        "\u2714 \u0645\u062f\u0641\u0639 \u0631\u0645\u0636\u0627\u0646 \u0627\u062a\u0635\u0644\u062d \u0641\u064a \u062c\u062f\u0648\u0644 \u0627\u0644\u062e\u062f\u0645\u0629 \u0627\u0644\u062e\u0644\u0641\u064a\u0629\u060c \u0648\u0632\u0631\u0651 \u0645\u0633\u062a\u0642\u0644 \u0644\u062a\u062c\u0631\u0628\u0629 \u0627\u0644\u0645\u062f\u0641\u0639 \u0644\u0648\u062d\u062f\u0647",
        "\u2714 \u0633\u0648\u0631\u0629 \u0627\u0644\u0643\u0647\u0641 \u0648\u062a\u0643\u0628\u064a\u0631\u0627\u062a \u0627\u0644\u0639\u064a\u062f: \u0645\u0646 \u0645\u0644\u0641 APL-Audio \u0623\u0648\u0644\u0627\u064b\u060c \u0648\u0644\u0648 \u0645\u0634 \u0645\u0648\u062c\u0648\u062f \u062a\u0634\u063a\u0644 \u0623\u0648\u0646\u0644\u0627\u064a\u0646",
        "\u2714 \u0643\u0644\u0627\u0645 \u0627\u0644\u0645\u0635\u062d\u0641 \u0648\u0627\u0644\u062a\u0641\u0633\u064a\u0631 \u0645\u0634 \u0628\u064a\u062a\u0642\u0637\u0639 \u0645\u0646 \u0627\u0644\u062c\u0646\u0628",
        "\u2714 \u0643\u0644 \u0627\u0644\u0625\u0639\u062f\u0627\u062f\u0627\u062a \u0648\u0627\u0644\u0634\u0627\u0634\u0627\u062a \u0644\u0647\u0627 \u0646\u0635 \u0625\u0646\u062c\u0644\u064a\u0632\u064a \u0643\u0627\u0645\u0644 \u0644\u0645\u0627 \u062a\u0627\u062e\u062f \u0627\u0644\u0644\u063a\u0629 English",
        "\u26a0 Untested on the TV \u2014 \u0645\u062d\u062a\u0627\u062c \u062a\u062c\u0631\u0628\u0629 \u0639\u0644\u0649 \u0627\u0644\u0634\u0627\u0634\u0629"
    ];
    var NEWS_EN = [
        "✔ 8.8.2: the Living Mihrab screen no longer zooms its picture all the time (it kept the TV processor at about one full core). The picture now stays still and changes every 10 minutes (was every 28 seconds). The slow zoom is an optional setting: Settings > Screen Saver > Slow zoom of the Living Mihrab picture. Also: the Home Screen and its glass panes are not drawn under the Living Mihrab (the wisdom card stays), the clock writes to the screen only when its text changes, the picture fills the screen exactly when it is still, and the next picture is loaded before the switch.",
        "✔ 8.8.1: Arabic wording fix: the word for missed prayers is now written correctly everywhere (الصلوات الفائتة, الفائتة) in the tracking picture, the settings row, the menus, the About page and the notices. No other change from 8.8.0. Guidance, not a fatwa; not reviewed by a scholar.",
        "✔ 8.8.0: Wording fixes (Arabic spelling, 1 year and 1 day in English), safer picture viewer errors, date handling made safe around daylight-saving changes, a zakat engine fix when the amount is below nisab, hardened saved-data handling, clearer remote navigation and service feedback. The tracking picture now shows how many prayers were performed and missed in the last 40 days. New optional setting, off by default and turned on by you: add prayers you left unticked on past days to your qada counter automatically (from the day you turn it on, nothing earlier). No ruling is changed. Guidance, not a fatwa; not reviewed by a scholar.",
        "✔ 8.7.100: Prayer tracking (Prayer and Quran page): a 40-day table of the five prayers, a picture of your record, and a completion certificate that stays once earned. Qada counter with a make-up plan and kaffara guide. Inheritance and zakat fixes and clearer notes; damaged saved data is kept and rebuilt with a notice. Guidance, not a fatwa; not reviewed by a scholar.",
        "✔ 8.7.99: Zakat calculator (Prayer and Quran page): total zakat, money, gold by karat, silver, trade goods, shares, debts, jewellery and more. One optional question per screen, Skip keeps the default; nisab 85 g of 24k gold by default with Dar al-Ifta's 21k as an option; hawl date helper and stale-price reminder; an About zakat page with the user's notes and our additions. The Prayer page now shows three occasion cards and a compact row for Inheritance and Zakat, with new gold-bars and pie icons. Zakat and inheritance windows are now frosted glass (solid in performance mode). Guidance, not a fatwa; not reviewed by a scholar.",
        "✔ 8.7.98: Inheritance calculator (Egyptian Law 77 of 1943 and other schools): open it from the fourth card on the Prayer and Quran page. One question per screen with the remote, estate amount and wills optional, Skip or the channel buttons keep the default. Covers heirs, Awl and Radd, Umariyya, Mushtaraka, Akdariyya, grandfather with siblings, 14 laws or schools, pregnancy, a missing heir and the Egyptian obligatory bequest. Rules follow almwareeth.com and are not independently verified; this is guidance, not a fatwa or a court certificate. Not included yet: khuntha, extra heir types, several separate wills, successive deaths. Also includes the earlier lazy-loading, radio and settings UI patches.",
        "✔ 8.7.97: Sharper wallpapers: the 23 built-in mosque and nature pictures added recently are replaced by the full-size originals (1920 pixels wide, no extra compression), so they look clear on a 1080p TV. Four new mosque pictures are added to the wallpapers and the Living Mihrab. Three pictures that had no original were removed. The package is much bigger now. Not yet tried on a real TV.",
        "✔ 8.7.96: New radio station with Sheikh Mohammad Refaat's voice (internet radio, live; not yet tried on a real TV). The number of favourite stations is no longer limited (extra ones wrap to a new line), and the Non-Arabic stations button now comes after the favourites. The screen saver no longer starts while the Quran listening page is open. Weather now refreshes every 2 hours instead of every 15 minutes.",
        "✔ 8.7.95: Home Settings: while you move over the pictures in Choose a Background, the whole Settings backdrop shows the picture and its name (OK keeps it, Back restores). Two new built-in wallpapers: Aerial wave and Space dreamer.",
        "✔ 8.7.94: Recitation speed now really works on the TV (a different audio path, and the voice gets higher as it speeds up), 0.75x to 2x. Memorise popup: verses 1 to 10, repeats include 15, pause 3, 5, 6, 7, 9 or 10 seconds, and easy first-verse buttons. The pause and link helpers are off every time the page opens. 14 new nature wallpapers built in. The listening page has a Background option in More options (Fixed, Same as Home, or any picture) with a live preview.",
        "✔ 8.7.93: Radio favourites now hold up to 5 stations. Memorise popup: clearer wording and a live summary line (for example: Verses 10 to 11: repeat 3 times, then continue). New Repeats button on the listening bar, beside Memorise, to set the number of repeats directly. Two new optional helpers, both off by default: a pause after each verse so you can repeat after the reciter, and linking each finished block with the one before it. All numbers in the popup and on the bar are now plain, large digits. Not yet tried on a real TV.",
        "✔ 8.7.92: Memorise button on the Quran listening page: pick a block of 2 to 7 verses, choose the first verse and how many times to repeat it. Favourite radio stations: hold OK on a station to add it (up to 3); favourites sit beside the original radio button, and holding OK on one removes it. Monthly prayer times: a new button on the Prayer page opens the whole month in a glass window. Background chooser: pick one of the bundled pictures for the Home screen, or paste your own picture link, with a live preview. 10 new mosque pictures added to the backgrounds and the Mihrab screen. New optional Blurred Background effect, off by default. Faster update checks and steadier listening-chain stops. Not yet tried on a real TV.",
        "✔ 8.7.91: Adhkar rows: the focused row no longer lifts or changes colour. Instead the text turns into a glowing green-teal gradient and grows slightly, so it stays readable and the list is lighter on the TV. The \"All adhkar\" tab is renamed \"Azkar by occasion\" (Arabic: أذكار حسب الحال). Checked that all 679 adhkar in every list and category have an English translation. Not yet tried on a real TV.",
        "✔ 8.7.90: The Adhkar button now holds a full adhkar library: 24 categories (waking up, wudu, mosque, adhan, prayer, travel, eating and more), about 530 adhkar, each with its English translation. Open it with the new \"All adhkar\" tab; the five quick lists stay and also gained the key extra adhkar (morning and evening without repeats). A virtue and a source are shown only where verified against hadith collections; otherwise the screen says none is recorded. Qur'an verses show surah:ayah and the Saheeh International translation. The listening-page widget row is now one frosted pane with four cells. Not yet tried on a real TV.",
        "✔ 8.7.89: Listening page row fixes, quiet audio retry, cleaner translation, steadier prayer widget. (1) The row under the listening card has four even cells and the tasks text no longer breaks into single letters. (2) If the network drops while a verse is playing, the same verse is retried quietly three times (after 3, 8 and 15 seconds) before an error appears. (3) The English translation no longer shows footnote reference numbers such as [2011]; the wording is otherwise unchanged and the QuranEnc credit stays in the options and NOTICE.md. (4) The Juz list no longer shows the screen saver or the Mihrab over it, like the surah list. (5) The prayer widget on the listening page is rebuilt only when its content changes (about once a minute instead of every 15 seconds) and its frosted pane goes back in the same frame, to stop the plain see-through look and the flicker. (6) The Sepia page look is now the default Mushaf look for anyone who has not saved a choice; saved choices are kept. Not yet tried on a real TV.",
        "✔ 8.7.88: a lighter see-through Mushaf highlight that keeps letter tails visible, English Ibn Kathir tafsir online in English mode, a next-Islamic-event countdown in the listening page row, a fixed Amiri ayah font, a soft text halo on transparent glass, and a package about 1.4 MB smaller with nothing removed.",
        "✔ 8.7.87: frosted pickers with no frame, a picture background on the Quran page, an English translation under the verse (English mode), Ramadan and Eid ornaments above the clock, a light non-overlapping Mushaf highlight, and the recitation keeps playing when you leave the Quran page.",
        "✔ 8.7.86: the widget row on the Quran page is no longer cut off; the reciter picker is glass and smaller; a Widget Glass setting (frosted or fully transparent); a neon green gradient; clearer text on mid-tone wallpapers.",
        "✔ 8.7.85: the apps row stays at the bottom; the wisdom colour follows Auto unless you pick one yourself (an older saved one is reset once).",
        "✔ 8.7.84: Auto picks a new gradient on every return to Home; the see-through flash on widgets is fixed; the clock gets the same frosted glass; clearer text on dark glass; Mushaf Night text starts as Mauve; the Ramadan tip source line follows the text colour.",
        "✔ 8.7.83: new Auto text colour (a new gradient each launch) and the new first-run default; the wisdom widget follows it unless you pick its colour by hand; glass dims with Night Dimming; the apps row sits 6px lower.",
        "✔ 8.7.82: widget glass now follows the wallpaper (dark on dark, light on light) with no glow; the wisdom widget is size-capped; one 24px gap between the widgets and the apps row.",
        "✔ 8.7.81: 11 text gradients, all also in the wisdom widget colour list (independent); one light frosted glass for the prayer card, wisdom and Ramadan and Eid widgets that also shows on the TV; neon green follows the gradient; clearer Mushaf night mauve; the Mihrab wisdom uses its colour; the Mihrab no longer starts on the Mushaf, surah list or Quran listening. Checked in a desktop browser only, not on the TV.",
        "✔ 8.7.80: Five new text gradients (Ocean, Sunset, Aurora, Rose gold, Candy); the neon green in the prayer card follows the gradient; the Mihrab countdown follows it too; the wisdom glass is white frosted. The Mihrab no longer starts on the Mushaf, the surah list or Quran listening. Checked in a desktop browser only, not on the TV.",
        "✔ 8.7.79: New setting: Mushaf Night Text Color (Default or Mauve) in Settings > Prayer and Quran. The Quran text itself is unchanged. Checked in a desktop browser only, not on the TV.",
        "✔ 8.7.78: The purple-to-pink text colour now covers the prayer countdown, the prayer card texts and the Mihrab countdown; Default removes every gradient at once; the wisdom widget keeps its own separate colour; the gradient wisdom glass is now transparent and frosted. Checked in a desktop browser only, not on the TV.",
        "✔ 8.7.77: The Ramadan widget card now stays clear of the apps row and the prayer card, a new Appearance setting Launcher Text Color (purple-to-pink gradient, also in Mihrab), and darker glass for the gradient. Checked in a desktop browser only, not on the TV.",
        "✔ 8.7.76: Ramadan and Eid mode update: blinking red bunting with lanterns and stars, the greeting inside the clock card, more realistic fireworks, two new settings to turn the decorations and the fireworks off, and a purple-to-pink wisdom colour. The mode switches at Maghrib. Checked in a desktop browser only, not on the TV.",
        "✔ 8.7.75: Ramadan and Eid mode: bunting, \"Ramadan Kareem\" and a crescent in Ramadan; \"Eid Mubarak\" and fireworks in the Eid days. Try them in Settings > Prayer and Quran > Try Ramadan and Eid Mode.",
        "✔ 8.7.74: Listening time fix: it now counts the Quran page, the Mushaf and Al-Kahf, and any sound played inside the launcher, including Eid Takbeer, with no minimum. Adhan and alerts are not counted.",
        "✔ 8.7.73: Mushaf fixes: the brown box on the opening ayah is gone, no screen saver, Mihrab or wisdom box over the Mushaf, and the green highlight stays.",
        "✔ 8.7.72: Mushaf and Internet check fixes: no wisdom box over the Mushaf, no beige box around the ayah, one wisdom removed, and a shorter Check per app line.",
        "✔ 8.7.71: a clean Internet page with a per-app check, the listening time updates live and is saved, OK on the playing station stops it, the Mihrab shift is off by default with an option to turn it on, and a Black screen saver. Untested on the TV.",
        "✔ 8.7.70: a new Internet button with this month, the last 7 days and today (estimated for radio and pictures), a listening timer and the playing station name beside the Quran radio stations, OK on Radio opens the options and a long press plays it, a big-print Tasbih that returns where you stopped, and new adhkar.",
        "✔ 8.7.69: a new Tasbih button (a misbaha with a tassel, one dhikr at a time), English adhkar with a long-press virtue and source view, sunrise and a 2-minute wisdom on the Living Mihrab (fully English in English mode), a Non-Arabic stations button (grouped by language), picking a station keeps you in the list, the plain light look for the search and radio letters, tighter rows, and English-only text on the Prayer and Quran page. Untested on the TV.",
        "✔ 8.7.68: Black Screen before Al-Kahf, the radio list opens on the original radio, no category headings, smaller names and tighter rows, and a Home Screen search bar that stays on one row. Untested on the TV.",
        "✔ 8.7.67: one long glass letter bar with big keys for the radio list and the Home Screen search, the original radio as a big button above it and a full-width station list below, the focused item always fully visible (also at the bottom), and no letter without an app or station. Untested on the TV.",
        "✔ 8.7.66: Radio list with letters and the original-radio button, instant letter filter (also in the Home search), a reconnecting radio watchdog, Auto Off backed up by the launcher, and Mushaf looks: Paper (default), Sepia, Soft, Night, Green. Untested on the TV.",
        "✔ 8.7.65: Quran radio stations: long-press OK on the Radio tile to pick from 172 stations (reciters, translations, tafsir, adhkar and more). Cairo stays the default. Source: MP3Quran.net. Untested on the TV.",
        "✔ 8.7.64: Fewer clicks on short ayahs: the first ayah is decoded too, and the next ayah starts on the audio clock a few milliseconds before it ends, so the sound output never goes idle at the first hand-over. Untested on the TV.",
        "✔ 8.7.63: Fix for long ayahs being cut short: the player always streams the real address, and the hand-over to the next ayah starts at the real end of the file. Untested on the TV.",
        "✔ 8.7.62: No more click between ayahs in the recitation: the next ayah is downloaded and decoded ahead and started on the audio clock at the exact end of the current one, so the sound output is never reloaded between ayahs. Untested on the TV.",
        "✔ 8.7.61: Fix for the Mushaf recitation on the TV: the next ayahs are downloaded in the background and played through one audio player, the radio is stopped only if it is playing, a repeated OK no longer stops the recitation or opens the tafsir, and a failed start now shows its reason. Untested on the TV.",
        "✔ 8.7.60: Hold OK on the Mushaf text to recite from the selected ayah in the reciter chosen on the listening page; it continues and turns the page, hold OK again to stop. A short OK still opens the tafsir. The next two ayahs are now loaded ahead (Mushaf and listening page), so there is no pause between ayahs. Untested on the TV.",
        "✔ 8.7.58: The in-launcher update keeps a copy of the current files before copying the new ones, and puts them back if the copy fails.",
        "✔ 8.7.57: Faster start: Home appears at once from the last list of apps, then updates; a start-up screen with the name instead of black; and a second copy of the settings that comes back by itself if a power cut empties them.",
        "✔ 8.7.56: Back in the nasheed player closes it and returns to the Nasheeds list, on the same song, instead of the Home Screen.",
        "✔ 8.7.55: English UI: the Ramadan widget is fully English and the wisdom widget uses a new English pool (454 items). Arabic is unchanged.",
        "✔ 8.7.54: on the first row of the Home Screen, Back opens the Control Center in one press.",
        "✔ 8.7.54: Control Center is now frosted glass over a blurred Home Screen, with rounded corners, and every tile fits on screen (the last row is no longer cut off).",
        "✔ 8.7.53: a Ramadan or Eid date you correct by hand now wins over the online dates; a later online update does not move it.",
        "✔ 8.7.52: two settings texts that were in English in Arabic mode are now translated.",
        "✔ 8.7.51: correcting a Hijri date by hand (or online) no longer leaves the neighbouring month with 25, 31 or 32 days; the Arabic wording of the online status is fixed.",
        "✔ 8.7.50: Ramadan and Eid dates now update online for your country (Settings > Announcements Country). Only Egypt has announced dates filled in so far; the rest use the estimate.",
        "✔ 8.7.49: removed a repeated Laylat al-Qadr dua from the last-ten items (150 items now).",
        "✔ 8.7.48: the songs menu is now just “Nasheeds”. Back from the player closes it, stops the sound and leaves nothing on screen.",
        "✔ 8.7.47: seven more nasheeds and recitations stream from your archive.org item and are listed first; the menu is now “Nasheeds & Songs”. Back always closes the player and stops the sound.",
        "✔ 8.7.46: the two Ramadan & Eid songs now play straight from the links you gave (small player: OK pause/play, Left/Right 10 s, Back closes). If a file cannot start in 15 seconds, the song opens on YouTube.",
        "✔ 8.7.45: on the Living Mihrab screen saver, the first OK now starts the radio (it needed two presses).",
        "✔ 8.7.44: the Ramadan & Eid songs now open the video itself instead of the YouTube home screen (YouTube app, then TizenTube, then YouTube Dummy, then the TV browser). Both songs, “Ahlan bel Eid” and “Ramadan Gana”, are now in Settings > Prayer and Quran > Ramadan & Eid Songs.",
        "✔ 8.7.43: the Ramadan widget now has three phases that never mix: the day before Ramadan to day 20 (duas, tips, virtues), days 21-30 (last ten nights, Laylat al-Qadr and night prayer only) and the first 3 days of Eid (Eid tips only). The Islamic day starts at Maghrib. New previews in Settings, and the gold outline is gone from the Living Mihrab.",
        "✔ 8.7.42: new “Ramadan & Eid Songs” entry in Settings (Prayer and Quran, among the Ramadan items) that opens “Ahlan bel Eid” on YouTube, and a second, hidden song entry in Settings > Support. A song opens first in YouTube Dummy, then TizenTube, then the YouTube app, and last in the TV browser. They play online with picture; nothing is stored in the launcher.",
        "✔ 8.7.41: the Ramadan widget is now centred just above the apps row, with a clear gap under the prayer card and clear of the focused app's name and description. The pool grows from 38 to 120 duas, tips, Laylat al-Qadr duas and virtues of Ramadan (Quran and hadith only), and every hadith source now reads “Sahih al-Bukhari · Hadith 2017” in full. The wisdom widget stays clear of the screen edge.",
        "✔ 8.7.40: new Ramadan widget on the Home screen (Ramadan only): a glass card above the apps row with a big crescent (a fanous lantern in the first days) and a rotating dua, tip or Laylat al-Qadr dua with its Quran / hadith source, Arabic and English, offline; the Qadr duas lead in the last ten nights. Settings > Ramadan has an on/off switch and a preview. The temperature on the Home screen now matches the “since prayer” text size and is blue like Tasks. The Launcher Update page shows the last known version at once. The “press Down to read more” hint now shows only when the text really overflows, and the text box is taller. The wisdom widget keeps a wider margin from the screen edge.",
        "✔ 8.7.39: the on-screen “OK · radio” chip on the Living Mihrab screen saver is gone for good - pressing OK now shows a short toast that the radio turned on or off; the wisdom widget draws from the whole Kalem Tayeb library (32,000+ wisdoms) instead of a 1,000-item sample",
        "✔ 8.7.38: the Hijri date is fixed (it ran one day ahead: the Egyptian month starts announced by Dar al-Ifta are now the ones used, through Jumada al-Akhira 1448)",
        "✔ 8.7.37: the cannon test plays right away (it used to spend about 8 s finding the sound route); remote buttons bound to apps are put back by the launcher whenever Vetro loses the whole button list",
        "✔ 8.7.36: remote buttons bound to apps are no longer lost if you leave the launcher while binding a button; the list is saved before Vetro is emptied and put back when the launcher returns",
        "✔ 8.7.35: the prayer alert and the background test are fixed (the background player could not install); the 8-second test now plays with another app in front; the readiness check tells the truth",
        "✔ 8.7.34: Install Update now says exactly which step failed and why; it checks the TV first (Vetro, folder, tools) and checks the downloaded file",
        "✔ What's New scrolls with Up and Down; the wisdom widget stays clear of the clock and the prayer widget",
        "✔ 8.7.33: the whole wisdom always shows; the update check runs once every 24 hours; the cannon test starts faster",
        "✔ 8.7.32: the cannon sound is found in more places; automatic location asks more services",
        "✔ 8.7.31: Install Update from inside the launcher; all four HDMI ports are listed",
        "✔ 8.7.28: automatic location is optional (off by default); one country-then-city picker; Mushaf keys; Living Mihrab is the default screen saver",
        "✔ 8.7.27: The city is now found by itself from the screen (country, time zone) and the Internet address; you can still choose it by hand",
        "✔ The Hijri calendar follows the city's country; Ramadan and Eid renew themselves, with a manual update and a correction in days",
        "✔ One Hijri date everywhere; ≈ means the date is not announced yet",
        "✔ 8.7.26: Umm Al-Qura Isha in Ramadan is now 120 minutes after Maghrib even when the times are calculated offline",
        "✔ A searched city now gets its real time zone (looked up if missing) instead of silently using Cairo time",
        "✔ Occasion names you type stay exactly as you wrote them in English mode",
        "✔ The TV Check and USB messages are now in English too",
        "\u2714 8.7.25: the Quran reader, the Quran player, the diagnostics and every setting are now fully in English when the language is English",
        "\u2714 The Screen margins button in the Quran reader can now be reached with the remote",
        "\u2714 Weather no longer shows another city's reading after you change the city or the unit",
        "\u2714 8.7.24: every setting and page now has full English text when the language is English",
        "\u2714 Prayer times and weather for the whole world (cities and countries, each with its usual calculation method)",
        "\u2714 Ramadan cannon fixed in the background schedule; the cannon switch decides cannon + adhan or adhan only; separate button to test the cannon alone",
        "\u2714 Al-Kahf and Eid takbeer: the file in APL-Audio is used first, and if it is missing they play online (with a message if both fail)",
        "\u2714 Mushaf and tafsir words are no longer cut at the sides",
        "\u26a0 Untested on the TV \u2014 needs a test on the screen"
    ];
    function newsList() { return (APL.lang === "ar") ? NEWS_AR : NEWS_EN; }
    function showNews() {
        APL.alert({ title: APL.t("What's New"), message: newsList().join("\n"), buttons: [{ label: APL.t("OK") }] });
    }
    /* v7.0.4: "What's New" only shows on the bare home screen. If something is open (a page, Settings,
       the Mushaf reader, a menu) it waits and tries again; the version is marked seen only once shown. */
    function homeIsBare() {
        function open(o, f) { try { return !!(o && o[f] && o[f]()); } catch (e) { return false; } }
        /* v7.0.7: also an open folder (has-folder), moving icons (is-editing) and the prayer blackout (has-blackout) */
        if (/(^| )(has-(cc|sources|search|settings|profiles|wdg|aplpage|folder|blackout)|is-editing)( |$)/.test(document.body.className)) return false;
        if (open(APL.prayerPage, "isBlackout") || open(APL.kidLimits, "reason")) return false;
        return !(open(APL.folders, "isOpen") || open(APL.systemPage, "isOpen") ||
            !!document.querySelector(".khr.is-open, .pflow.is-open, .veil.is-on") ||
            open(APL.settings, "isOpen") || open(APL.controlCenter, "isOpen") || open(APL.search, "isOpen") ||
            open(APL.sources, "isOpen") || open(APL.profilesUI, "isOpen") || open(APL.prayerPage, "isOpen") ||
            open(APL.tasksPage, "isOpen") || open(APL.backup, "isOpen") || open(APL.contextMenu, "isOpen") ||
            open(APL.switcher, "isOpen") || open(APL.screensaver, "isActive") || open(APL.alert, "isOpen") ||
            !!document.querySelector(".mq.is-open"));
    }
    function newsOnce() {
        var v = (global.APL_BUILD && global.APL_BUILD.version) || "", k = "apl.newsSeen", tries = 0;
        try { if (!v || global.localStorage.getItem(k) === v) return; } catch (e) { return; }
        function attempt() {
            if (global.APL_SAFE) return;
            if (document.hidden || !homeIsBare()) {
                if (++tries < 120) global.setTimeout(attempt, 5000);
                return;
            }
            try {
                global.localStorage.setItem(k, v);
                if (global.localStorage.getItem("apl.newsSeenEver") !== "1") { global.localStorage.setItem("apl.newsSeenEver", "1"); }
            } catch (e) { return; }
            showNews();
        }
        global.setTimeout(attempt, 8000);
    }
    newsOnce();
    APL.whatsNew = { show: showNews };
})(window);
