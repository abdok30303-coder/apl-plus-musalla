/* ============================================================
   settings-tree.js — content of the Settings app.

   Apple TV layout, content = the screen's Samsung menus
   (Tizen One UI, Smart Monitor M8), taken from videos of
   "All Settings": Picture, Gaming, Sound, Connection,
   Advanced Features, General & Privacy, Support.

   Entry types:
     menu    -> submenu
     info    -> value read live from the screen (read-only)
     toggle  -> launcher preference On / Off (real)
     choice  -> launcher preference with several choices (real)
     volume  -> real volume (◀ ▶ to adjust); mute -> real mute
     action  -> immediate action (real)
     tv      -> real picture setting of the screen (◀ ▶ to adjust)
     tvmode  -> real picture mode; game -> real Game Mode
     native  -> other real setting of the screen: slider, or list of values
     samsung -> the Samsung settings, a single row: the fallback for what
                the screen does not let the launcher do.
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL, sys = APL.sys;

    /* v8.7.22: English text for strings that were written in Arabic only */
    var HT_D = {
        /* v8.7.24: English for rows that were Arabic only (applied to the whole tree by enTree) */
        "آخر نسخة شغالة": "Last Working Version",
        "نسخة احتياطية من اللانشر على التلفزيون، والرجوع ليها لو النسخة الجديدة وقفت في التشغيل.": "A backup copy of the launcher on the TV, to go back to if the new version stops at startup.",
        "أيقونات أونلاين": "Online Icons",
        "أيقونات حقيقية من كتالوج التطبيقات. محتاج نت.": "Real icons from the app catalog. Needs internet.",
        "استماع تلاوة القرآن في الخلفية": "Quran Recitation in the Background",
        "استمرار تشغيل تلاوة القرآن الكريم عند الخروج من اللانشر أو فتح تطبيقات أخرى (يتطلب دعم الشاشة).": "Keeps the Quran recitation playing when you leave the launcher or open other apps (needs support from the TV).",
        "المصحف والختمة": "Mushaf & Khatma",
        "افتح المصحف، سجّل اللي قرأته، هدف يومي، أيام متتالية، وسورة الكهف يوم الجمعة.": "Open the Mushaf, log what you read, a daily goal, streak days, and Surat Al-Kahf on Friday.",
        "اقفل كل الميزات الثقيلة": "Turn Off All Heavy Features",
        "بتقفل كل الميزات اللي فوق مرة واحدة.": "Turns off every feature above at once.",
        "التمويه والزجاج": "Blur & Glass",
        "تمويه وزجاج على الواجهة. أحلى شكلًا بس أبطأ.": "Blur and glass on the interface. Looks nicer but slower.",
        "الخط": "Font",
        "بيغيّر خط اللانشر كله (الودجات والقوايم والساعة) ماعدا نص المصحف. الخطوط جوّه الحزمة فعلًا ومش بتعتمد على خطوط الشاشة، فالتغيير بيبان على طول.": "Changes the font of the whole launcher (widgets, menus and the clock) except the Mushaf text. The fonts are inside the package and do not depend on the TV's fonts, so the change shows at once.",
        "تجوّل · الافتراضي": "Tajawal (default)",
        "نسخ كلاسيك": "Classic Naskh",
        "مضغوط": "Compact",
        "عريض": "Bold",
        "خط الشاشة (القديم)": "TV font (old)",
        "الراديو في الخلفية": "Radio in the Background",
        "الراديو يكمّل لما تفتح HDMI أو تطبيق تاني (لو اتقطع هيرجع لوحده). لو مش شغال على شاشتك اقفله.": "The radio keeps playing when you open HDMI or another app (it comes back by itself if it drops). Turn it off if it does not work on your TV.",
        "الراديو يكمّل من مشغّل الخلفية": "Radio Continues from the Background Player",
        "لو الشاشة قطعت الراديو وانت على HDMI أو يوتيوب، بيتحوّل لمشغّل الخلفية (بيتخلط مع أي صوت) ويرجع لوحده لما تفتح اللانشر. تجريبي.": "If the TV cuts the radio while you are on HDMI or YouTube, it moves to the background player (mixed with any sound) and returns by itself when you open the launcher. Experimental.",
        "الرف المباشر": "Live Shelf",
        "محتوى اللحظة فوق الرئيسية (أفلام/يوتيوب). محتاج نت.": "What is on right now, above the Home Screen (movies/YouTube). Needs internet.",
        "المحراب الحي": "Living Mihrab",
        "وقت قفل الصلاة": "Prayer Lock Time",
        "عدّاد الإقامة بعد الأذان، وبعدها شاشة المحراب الحي تملا الرئيسية طول مدة القفل (مقفول افتراضيًا).": "An iqama countdown after the adhan, then the Living Mihrab fills the Home Screen for the lock time (off by default).",
        "بوستر للتطبيق اللي معندوش خلفية. محتاج نت.": "A poster for an app that has no background. Needs internet.",
        "خلفيات ديناميكية (بوسترات)": "Dynamic Backgrounds (Posters)",
        "لون من الخلفية": "Color from the Wallpaper",
        "بيطلّع لمسة لون خفيفة من صورة الخلفية المحلية على الشاشة الرئيسية.": "Adds a light touch of color taken from the local wallpaper on the Home Screen.",
        "لمسة لون خفيفة من صورة الخلفية المحلية.": "A light touch of color from the local wallpaper.",
        "تلقائي في رمضان: عدّاد السحور والإفطار، مدفع، تنبيه التراويح، وختمة ٣٠ يوم.": "Automatic in Ramadan: suhoor and iftar countdown, cannon, Taraweeh reminder, and a 30-day khatma.",
        "وضع رمضان": "Ramadan Mode",
        "تدرّج السما ولمعة الأذان المتحركة.": "The moving sky gradient and the adhan glow.",
        "حركة المحراب الحي": "Living Mihrab Motion",
        "حركة الخلفية البطيئة": "Slow Background Motion",
        "كاميرا بطيئة فوق صور الرئيسية. بتشغّل الشاشة كتير.": "A slow camera move over the Home Screen pictures. It works the TV hard.",
        "حلقة حوالين الأيقونة المحددة وتعتيم الباقي.": "A ring around the selected icon and a dimmed background.",
        "تمييز العنصر المحدد": "Highlight the Selected Item",
        "زجاج وحركة محسّنة": "Enhanced Glass & Motion",
        "زجاج مموّه وحركة انسيابية. للمعالجات السريعة بس.": "Frosted glass and smooth motion. For fast processors only.",
        "ميزات التحسين الثقيلة": "Heavy Enhancement Features",
        "كل ميزة لوحدها، وكلها مقفولة افتراضيًا.": "Each feature on its own, all off by default.",
        "مؤقتات خفيفة": "Light Timers",
        "مؤقتات شاشة المحراب الحية تعمل على مؤقت مشترك وتتوقف وقت غياب اللانشر (يوتيوب أو HDMI). مفعّل افتراضياً. لا يمس الأذان ولا الراديو ولا المهام. التغيير يسري عند فتح الشاشة المرة القادمة.": "The Living Mihrab screen timers run on one shared timer and pause while the launcher is away (YouTube or HDMI). On by default. It does not touch the adhan, the radio or the tasks. A change takes effect the next time the screen opens.",
        "وقت تشغيل اللانشر": "Launcher Startup Time",
        "تحميل = وصول كود اللانشر، جاهزية = ظهور الشاشة الرئيسية. أرقام آخر 5 تشغيلات على هذا التلفزيون، للمقارنة قبل أي تعديل وبعده.": "Load = the launcher code arrived, ready = the Home Screen is shown. Numbers from the last 5 starts on this TV, to compare before and after any change.",
        "لم يُسجَّل بعد: يُسجَّل في التشغيل التالي": "Not recorded yet: it is recorded on the next start",
        "ويدجت الصلاة في صفحة الاستماع": "Prayer Widget on the Listening Page",
        "يظهر ويدجت الصلاة الكامل (المواقيت والطقس والمهام والمناسبات) أسفل مشغل القرآن. مفعّل افتراضياً.": "Shows the full prayer widget (times, weather, tasks and occasions) below the Quran player. On by default.",
        "قيود وضع الطفل": "Kid Mode Limits",
        "تطبيقات مسموحة، حد يومي، قفل الصلاة والنوم. للكبار فقط.": "Allowed apps, a daily limit, and a prayer and sleep lock. For adults only.",
        "ويدجت حكم ومواعظ بالرئيسية": "Wisdom & Sermons Home Widget",
        "ويدجت حكم ومواعظ (٥ دقائق)": "Wisdom & Sermons Widget (5 min)",
        "يعرض كارت حكمة أو موعظة منفصل على الشاشة الرئيسية ويتغير تلقائياً كل ٥ دقائق (أوفلاين).": "Shows a separate wisdom or sermon card on the Home Screen, changing every 5 minutes (offline).",
        "موضع ويدجت الحكمة": "Wisdom Widget Position",
        "فوق التطبيقات بالمنتصف": "Above the apps, centered",
        "أعلى المنتصف": "Top center",
        "أعلى اليمين": "Top right",
        "أعلى اليسار": "Top left",
        "أسفل المنتصف": "Bottom center",
        "أسفل اليمين": "Bottom right",
        "أسفل اليسار": "Bottom left",
        "متصل بشريط الصلاة": "Attached to the prayer strip",
        "اختر موضع كارت الحكمة منفصلاً في أي زاوية من الشاشة أو متصلاً بشريط الصلاة.": "Choose where the wisdom card sits: any corner of the screen, or attached to the prayer strip.",
        "موضع كارت الحكمة على الشاشة.": "Where the wisdom card sits on the screen.",
        "حجم ويدجت الحكمة": "Wisdom Widget Size",
        "عادي (100%)": "Normal (100%)",
        "كبير (125%)": "Large (125%)",
        "كبير جداً (150%)": "Very large (150%)",
        "ضخم (175%)": "Huge (175%)",
        "أقصى حجم (200%)": "Maximum (200%)",
        "100% عادي": "100% Normal",
        "125% كبير": "125% Large",
        "150% كبير جداً": "150% Very large",
        "175% ضخم": "175% Huge",
        "200% أقصى حجم": "200% Maximum",
        "تحكم في حجم كارت الحكمة والخط ليكون بارزاً ومقروءاً بامتياز على شاشة التلفزيون.": "Sets the size of the wisdom card and its text so it is easy to read on the TV.",
        "حجم كارت الحكمة على الشاشة.": "Size of the wisdom card on the screen.",
        "لون خط ويدجت الحكمة": "Wisdom Widget Text Color",
        "ذهبي ملكي براق": "Royal gold",
        "أبيض ناصع كريستالي": "Crystal white",
        "أزرق سماوي نيون": "Neon sky blue",
        "موف المجرة متوهج": "Glowing galaxy purple",
        "أخضر فسفوري إسلامي": "Islamic neon green",
        "بنفسجي إلى وردي (تدرّج)": "Purple to pink gradient",
        "اختر لون خط وتوهج نصوص ويدجت الحكمة.": "Choose the text color and glow of the wisdom widget.",
        "عرض الويدجت بالشاشة كاملة": "Full-Screen-Width Widget",
        "الويدجت بياخد عرض الشاشة الرئيسية فوق صف التطبيقات، ومعاه أقرب ٤ مناسبات والمهام والطقس.": "The widget takes the full width of the Home Screen above the app row, with the next 4 occasions, tasks and weather."
    };
    /* v8.7.24: with English selected, no Arabic-only row may reach the screen: every label, hint, choice and value is mapped. */
    function enStr(s) {
        if (typeof s !== "string" || APL.lang === "ar" || !/[\u0600-\u06FF]/.test(s)) return s;
        if (Object.prototype.hasOwnProperty.call(HT_D, s)) return TX(HT_D[s]);
        var m = /^([A-Za-z][A-Za-z ]*?) \u00B7 /.exec(s);      /* "Cairo \u00B7 <arabic name>" -> "Cairo" */
        return m ? m[1] : s;
    }
    function enTree(nd) {
        if (!nd || APL.lang === "ar") return nd;
        nd.label = enStr(nd.label); nd.desc = enStr(nd.desc);
        if (nd.options) nd.options = nd.options.map(function (o) { return (o && o.length > 1) ? [o[0], enStr(o[1])].concat(o.slice(2)) : o; });
        if (typeof nd.get === "function") { var g = nd.get; nd.get = function () { var r = g.apply(this, arguments); return typeof r === "string" ? enStr(r) : r; }; }
        if (nd.children) nd.children.forEach(enTree);
        return nd;
    }
    function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */
    function HT(s) { return (APL.lang !== "ar" && Object.prototype.hasOwnProperty.call(HT_D, s)) ? TX(HT_D[s]) : s; }

    /* v8.9.98: sizes for the Performance page (localStorage counts two bytes per character) */
    function perfBytes(k) { var v = ""; try { v = global.localStorage.getItem(k) || ""; } catch (e) {} return (String(k).length + v.length) * 2; }
    function perfMB(b) { return (b / 1048576).toFixed(1) + " MB"; }
    function perfStorage() {
        var total = 0, img = 0, i, k;
        try {
            for (i = 0; i < global.localStorage.length; i++) {
                k = global.localStorage.key(i);
                if (!k || k.indexOf("apl.") !== 0) continue;
                var b = perfBytes(k);
                total += b;
                if (k.indexOf("apl.gen.") === 0 || k === "apl.onlineIcons" || k === "apl.appArt.v1") img += b;
            }
        } catch (e) {}
        return { total: perfMB(total) + " / ~5 MB", images: perfMB(img) };
    }
    function perfMemory() {
        var m = global.performance && global.performance.memory;
        return m && m.usedJSHeapSize ? Math.round(m.usedJSHeapSize / 1048576) + " MB" : APL.t("Unavailable");
    }

    function menu(label, icon, children, desc) { return { type: "menu", label: label, icon: icon, children: children, desc: desc }; }
    function info(label, get, desc) { return { type: "info", label: label, get: get, desc: desc }; }
    function toggle(label, key, desc) { return { type: "toggle", label: label, key: key, desc: desc }; }
    /* v8.9.342: a toggle whose value is not the raw pref (the camera switch is ON when the pref is
       absent, and only an explicit false turns it off). Without this the row showed "off" while the
       feature was on, so the first press turned it ON again instead of off. */
    function toggleFn(label, get, set, desc) { return { type: "toggle", label: label, get: get, set: set, desc: desc }; }
    function choice(label, key, options, desc, apply) { return { type: "choice", label: label, key: key, options: options, desc: desc, apply: apply }; }
    /* v8.9.120: a choice that reads and writes through functions instead of one pref (the per-prayer iqama minutes) */
    function choiceFn(label, get, set, options, desc) { return { type: "choice", label: label, get: get, set: set, options: options, desc: desc }; }
    function action(label, run, desc, icon) { return { type: "action", label: label, run: run, desc: desc, icon: icon }; }

    /* A row for the camera-card diagnostics that can never do nothing: if the module is
       missing or the call throws, the screen says so instead of staying silent. */
    function ezRow(name) {
        return function () {
            var started = "EZ_START=" + name + " v" + ((typeof APL_BUILD !== "undefined" && APL_BUILD && APL_BUILD.version) || "?");
            try {
                if (!APL.ezviz || typeof APL.ezviz[name] !== "function") {
                    APL.alert({
                        title: "EZVIZ",
                        message: started + "\nEZ_MODULE=missing\nAPL.ezviz=" + (typeof APL.ezviz),
                        buttons: [{ label: "OK" }]
                    });
                    return;
                }
                /* v8.9.347: the test card is sent at the width chosen in the row above it. */
                if (name === "testCard") APL.ezviz[name](parseInt((APL.sys && APL.sys.pref ? APL.sys.pref("ezvizTestW") : 0), 10) || 1280);
                else if (name === "pair") APL.ezviz.pair(true);   /* v8.9.356: the press is what may read the ask file */
                else APL.ezviz[name]();
            } catch (e) {
                try {
                    APL.alert({ title: "EZVIZ", message: started + "\nEZ_THROW=" + String((e && e.message) || e), buttons: [{ label: "OK" }] });
                } catch (e2) {}
            }
        };
    }
    /* An action row that says what it does instead of showing an empty, faded value: an empty value
       reads from across the room as "blocked" (his report on 8.9.284: the pairing and status rows
       looked forbidden). `value` is a string, or a function returning the current state. */
    function ezAction(label, name, desc, value) {
        var it = action(label, ezRow(name), desc, "info");
        it.get = function () {
            try { if (typeof value === "function") return value(); } catch (e) {}
            return value || (APL.lang === "ar" ? "اضغط" : TX("Press OK"));
        };
        return it;
    }

    /* A row that only works through Vetro: without it on the screen, it says so (settings.js, needsVetro). */
    function vetro(item) { item.vetro = true; return item; }
    /* v8.9.210 (LG): a row that needs root on Samsung but has an honest, working answer on webOS (the alert check, the
       in-app adhan test) must stay pressable on LG, where it explains the platform instead of being greyed out. */
    function vetroUnlessLG(item) { if (!global.IS_WEBOS) item.vetro = true; return item; }
    /* v8.9.267: the HDMI picture recording is gone with its two rows (see the note where they were). What is left
       here is the switch log, which reads the launcher's own record of what it asked the screen for. */
    /* Real setting of the screen (sys.native): slider without "options", otherwise a list of values. */
    function n(id, label, desc, options, format) { return { type: "native", id: id, label: label, desc: desc, options: options, format: format }; }
    var ON_OFF = [[0, APL.t("Off")], [1, APL.t("On")]];
    /* REAL picture setting, read and written directly on the screen (otherwise "Unavailable"). */
    function tv(id, label, desc) { return { type: "tv", id: id, label: label, desc: desc }; }
    /* Sound output and Bluetooth: the Audio panel of Control Center. */
    function openAudio() { APL.settings.close(); APL.controlCenter.openAudio(); }
    /* The Egyptian places of js/cities.js, for the prayer times and the weather. */
    function cityOptions() {
        var list = [], cu = global.APL_CITY_CUSTOM && global.APL_CITY_CUSTOM();
        if (cu) list.push(["custom", "\u2605 " + cu.en + (cu.cc && global.APL_COUNTRY_NAME ? " \u00b7 " + global.APL_COUNTRY_NAME(cu.cc) : "")]);
        (global.APL_CITIES || []).forEach(function (c) {
            var nm = APL.lang === "ar" ? c.ar : c.en;
            list.push([c.key, c.cc === "EG" ? nm : nm + " \u00b7 " + (global.APL_COUNTRY_NAME ? global.APL_COUNTRY_NAME(c.cc) : c.cc)]);
        });
        return list;
    }
    /* v8.7.28: the city, shown with its country, and the picker (country first, then its cities) on the Prayer page */
    function curCityText() {
        var k = APL.sys.pref("prayerCity") || "cairo", c = global.APL_CITY ? global.APL_CITY(k) : null;
        if (!c) return "";
        var nm = APL.lang === "ar" ? (c.ar || c.en) : (c.en || c.ar), cn = c.cc && global.APL_COUNTRY_NAME ? global.APL_COUNTRY_NAME(c.cc) : "";
        return nm + (cn ? " \u00b7 " + cn : "");
    }
    function openCityPicker() {
        APL.settings.close();
        if (APL.prayerPage) {
            APL.prayerPage.open();
            if (typeof APL.prayerPage.openCity === "function") APL.prayerPage.openCity();
        }
    }

    /* v8.7.59: the last row of Vetro Root Controls. An info screen, not a control: it says what Vetro is,
       what this launcher gains from it, where the "make this the default screen" option already lives,
       how Vetro is installed and what to be careful about. Every claim is taken from Vetro's own page
       (README, 0.7.2) or from this launcher's code; anything measured on a single TV is left out. */
    var VETRO_INFO_AR = [
        "فيتـرو (Vetro) تطبيق مجاني مفتوح المصدر (رخصة MIT) لتلفزيونات سامسونج، بيدّي روت للشاشة وأدوات إدارة. مش من تطويرنا، ومش بينزل مع اللانشر، ومش تابع لسامسونج. بتثبّته وتشيله بنفسك.",
        "المصدر الرسمي: github.com/andrearicci93/vetro",
        "",
        "إيه اللي بيكسبه اللانشر لو فيترو متنصّب؟",
        "• زر Home وأزرار الريموت: تحويل Home وNetflix وPrime وDisney+ وTV Plus والأزرار الملونة لأي تطبيق (الإعدادات › خيارات روت الشاشة › Remote Button Remapper).",
        "• إعلانات وتتبّع أقل: إيقاف خدمات الإعلانات وتجميع بيانات المشاهدة، وفلتر DNS للإعلانات.",
        "• المساعد الصوتي: إيقاف Alexa وGoogle وBixby وغيرهم، وزر المايك في الريموت بيقفل معاهم.",
        "• ذاكرة أهدى: قفل التطبيقات اللي بتفضل شغالة في الخلفية، وتفريغ الكاش، وإعادة تشغيل الواجهة من غير ريستارت كامل.",
        "• تحديثات سامسونج: منع تحديثات الفيرموير اللي ممكن تشيل الروت أو تغيّر الشاشة.",
        "• الشاشة نفسها: سطوع حقيقي بأوامر روت، أسماء منافذ HDMI الحقيقية، وGame Mode من غير ما تلمس إعدادات صورتك.",
        "• صحة فيترو: نقطة صغيرة جنب الساعة (أخضر شغال، أحمر واقف)، واللانشر بيحاول يرجّعه لوحده.",
        "",
        "إزاي تخلي صلاة لانشر هو شاشة التلفزيون الافتراضية؟",
        "الخيار موجود جوه اللانشر: الإعدادات › General & Privacy › «Start on Salah Launcher». بيخلي الشاشة تفتح اللانشر أول ما تشتغل بدل مدخل التلفزيون. الخيار ده بيحتاج فيترو متنصّب، لأنه بيكتب إعداد الشاشة بأمر روت.",
        "وزر Home لوحده: الإعدادات › Remote and Devices › «Set Up the Remote Buttons» بيخلي زر Home يفتح اللانشر بدل Smart Hub (محتاج فيترو كمان). للرجوع: «Restore Home to Smart Hub».",
        "",
        "التثبيت (من صفحة فيترو): أسرع طريقة Apps2Samsung. بعدها تفتح فيترو مرة على الشاشة، وتحط Host PC IP = 127.0.0.1 في وضع المطوّر، وتعمل ريستارت للتلفزيون. لوحة التحكم بتفتح من الموبايل على نفس الشبكة، والمنفذ 8099 افتراضيًا.",
        "",
        "قبل ما تثبّت، اعرف ده:",
        "• فيترو برنامج تجريبي بيغيّر حاجات على مستوى النظام. أي تغيير ممكن يأثر على وظائف في التلفزيون، فاقرأ كل مفتاح قبل ما تشغّله.",
        "• تحديث فيرموير من سامسونج ممكن يشيل الروت (فيه مفتاح لمنع التحديثات، ومحتاج روت نفسه).",
        "• الروت مش مدعوم من سامسونج، وممكن يأثر على الضمان والدعم. القرار قرارك.",
        "• التوافق (من صفحة فيترو): Tizen 6 (2021) لحد 10 (2025-2026) حسب الموديل والفيرموير. موديلات 2022 محتاجة فيرموير 1720.7 للروت، وفيه تقارير إن الروت اتحيّد على 1722.0 و1722.1. على Tizen 5.5 و4 مفيش خصائص روت.",
        "• لوحة فيترو بتشتغل HTTP عادي: خليها على شبكة موثوقة، ومتفتحهاش على الإنترنت.",
        "",
        "كل اللي فوق متأكدين منه من صفحة فيترو الرسمية (README، إصدار 0.7.2) ومن كود اللانشر. أرقام زي «توفير ٢٤٪ رام» اتقاست على تلفزيون واحد بس، فمش بنكررها هنا."
    ];
    var VETRO_INFO_EN = [
        "Vetro is a free, open-source (MIT) root and TV-management app for Samsung TVs. It is not ours, it does not come with this launcher, and it is not affiliated with Samsung. You install and remove it yourself.",
        "Official source: github.com/andrearicci93/vetro",
        "",
        "What this launcher gains when Vetro is installed",
        "• Home and the remote buttons: send Home to this launcher, and map Netflix, Prime Video, Disney+, TV Plus and the colour buttons to any app (Settings › Vetro Root Controls › Remote Button Remapper).",
        "• Fewer ads, less tracking: switch off the advertising and viewing-data services, and block ad domains with Vetro's DNS filter.",
        "• Voice assistants: turn off Alexa, Google, Bixby and the rest; the remote's microphone button goes with them.",
        "• Memory: close apps left in the background, clear the caches, restart the interface without a full reboot.",
        "• Samsung updates: block the firmware updates that can remove root or change the screen.",
        "• The screen itself: real brightness through root, the real HDMI source names, and Game Mode without touching your picture settings.",
        "• Vetro health: a small dot beside the clock (green running, red stopped), and the launcher tries to bring it back by itself.",
        "",
        "How to make Salah Launcher the screen's default",
        "The option is already in the launcher: Settings › General & Privacy › “Start on Salah Launcher”. It makes the screen open this launcher at power-on instead of the TV input. It needs Vetro installed, because it writes the screen's own setting with a root command.",
        "The Home key on its own: Settings › Remote and Devices › “Set Up the Remote Buttons” makes Home open this launcher instead of Smart Hub (also needs Vetro). To undo it: “Restore Home to Smart Hub”.",
        "",
        "Install (from Vetro's own page): the fastest way is Apps2Samsung. Then open Vetro once on the TV, set Host PC IP to 127.0.0.1 in Developer Mode, and restart the TV. The dashboard opens from a phone on the same network, port 8099 by default.",
        "",
        "Before you install, know this",
        "• Vetro is experimental software that changes things at system level. Any change can affect TV features, so read what each switch does before turning it on.",
        "• A Samsung firmware update can remove root (Vetro has a block-updates switch, and that switch needs root itself).",
        "• Root is not supported by Samsung and may affect your warranty and support. The decision is yours.",
        "• Compatibility (from Vetro's page): Tizen 6 (2021) through 10 (2025-2026), depending on the model and firmware. 2022 models need firmware 1720.7 for root, and root loss was reported on 1722.0 and 1722.1. No root features on Tizen 5.5 and 4.",
        "• Vetro's dashboard runs over plain HTTP: keep it on a trusted network and never expose it to the Internet.",
        "",
        "Everything above is checked against Vetro's official page (README, version 0.7.2) and this launcher's own code. Figures like “24% more free RAM” were measured on one TV, so they are not repeated here."
    ];
    function openVetroInfo() {
        var lines = (APL.lang === "ar") ? VETRO_INFO_AR : VETRO_INFO_EN;
        APL.alert({
            title: APL.t("About Vetro"),
            message: lines.join("\n"),
            buttons: [{ label: APL.t("OK") }]
        });
    }
    APL.vetroInfo = { open: openVetroInfo };

    /* Persistence guard & AirPlay keep-off (daemon.sh _guard). The guard is a tiny root loop that
       re-spawns the alert keeper, restarts the bridge service headless, and relaunches this
       launcher only when no intended app is in the foreground, never over YouTube, HDMI or live TV. */
    function daemonCmd(sub) {
        return "cat /opt/usr/home/owner/APL/bg-daemon.sh | APL_DAEMON_SOURCE=/opt/usr/home/owner/APL/bg-daemon.sh sh -s -- " + sub + " 2>&1";
    }
    function guardRun(sub) {
        return sys.exec(daemonCmd(sub)).then(function (r) { return String((r && r.output) || ""); });
    }
    function parseKvLine(line) {
        var o = {}, re = /(\w+)=([^\s]*)/g, m;
        while ((m = re.exec(line))) o[m[1]] = m[2];
        return o;
    }
    function splitStatus(out, head) {
        var kv = null, events = [], inEv = false;
        String(out).split("\n").forEach(function (ln) {
            if (ln.indexOf(head + " ") === 0) kv = parseKvLine(ln);
            else if (ln === head.replace(/_STATUS/, "_EVENTS_BEGIN")) inEv = true;
            else if (ln === head.replace(/_STATUS/, "_EVENTS_END")) inEv = false;
            else if (inEv && ln) events.push(ln);
        });
        return { kv: kv, events: events };
    }
    function guardEventText(line) {
        var m = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\s+(\S+)(.*)$/.exec(line);
        if (!m) return line;
        var map = {
            "keeper-respawned": APL.t("the alert daemon was killed and revived"),
            "launcher-relaunched": APL.t("the launcher was closed and revived"),
            "launcher-held": APL.t("the launcher was closed and left off (something else is on the screen)"),
            "bridge-restarted": APL.t("the bridge service was revived"),
            "guard-started": APL.t("guard started"),
            "guard-stopped": APL.t("guard stopped"),
            "guard-enabled": APL.t("guard enabled"),
            "guard-uninstalled": APL.t("guard uninstalled"),
            "airplay-redisabled": APL.t("AirPlay came back and was disabled again"),
            "airplay-keepoff-enabled": APL.t("AirPlay keep-off switched on"),
            "airplay-keepoff-disabled": APL.t("AirPlay keep-off switched off")
        };
        /* v8.9.316: the tail after the reason carries what actually decided it - why=hdmi-foreground or
           why=foreground-busy fg=<app> - and the screen used to throw it away, so two very different
           events read as the same sentence. The tail stays in Latin: it is a technical value. */
        return m[1] + ": " + (map[m[2]] || m[2]) + (m[3] ? " ·" + m[3] : "");
    }
    function runState(v) { return v === "1" ? APL.t("Running") : APL.t("Stopped"); }
    /* v8.9.376 (review, رعد): "Stopped" for a bridge that is answering is the lie that started this whole round. The
       guard's own beat says when the service last answered, so a service the process table cannot name is shown as what
       it is, and a stopped one carries how long ago it last answered. */
    function bridgeState(kv) {
        if (kv.bridge === "1") return APL.t("Running");
        var age = Number(kv.beat_age);
        if (kv.beat_age !== undefined && kv.beat_age !== "" && !isNaN(age)) {
            if (age < 180) return APL.t("Answering, but the process table does not name it");
            return APL.t("Stopped — last answer {a} s ago", { a: arN(age) });
        }
        return APL.t("Stopped");
    }
    /* v8.9.186: a count inside an Arabic sentence is written in Arabic-Indic digits (٠١٢٣…), whatever the Digits
       setting says: that setting is about clocks and figures, and a number dropped into an Arabic sentence as 0 or 24
       reads as a foreign word on the screen. A technical value (a uid, a version, a path, an IP, an error message from
       the system) never goes through here - it keeps its own Latin line. */
    /* v8.9.187: how old a remembered answer is, in words an older viewer reads. */
    function ageText(ms) {
        var sec = Math.max(0, Math.round((Date.now() - (Number(ms) || 0)) / 1000));
        if (sec < 90) return APL.t("{n} seconds", { n: arN(sec) });
        if (sec < 5400) return APL.t("{n} minutes", { n: arN(Math.round(sec / 60)) });
        if (sec < 172800) return APL.t("{n} hours", { n: arN(Math.round(sec / 3600)) });
        return APL.t("{n} days", { n: arN(Math.round(sec / 86400)) });
    }
    function arN(x) {
        var t = String(x);
        if (APL.lang !== "ar") return t;
        return t.replace(/[0-9]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".charAt(+d); });
    }

    /* v8.9.374: this check hung for ever when the bridge stopped answering - a root command waits up to 90 s and the
       bridge question had no ceiling at all, so the toast sat there and the owner could not tell a dead bridge from a
       slow one. Every question gets a ceiling and a fallback value, and the message always ends with a sentence. */
    function withFallback(p, ms, fallback) {
        return Promise.race([
            Promise.resolve(p),
            new Promise(function (res) { setTimeout(function () { res(fallback); }, ms); })
        ]);
    }
    /* v8.9.374: whether the prayer times actually reached the background player. It used to fail in silence, and that
       silence is what left the route on the system alarm for a day and a half. */
    function pushLines() {
        var ps = (APL.prayer && APL.prayer.pushState) ? APL.prayer.pushState() : null;
        if (!ps) return "";
        if (ps.error && ps.error.at) {
            return APL.t("⚠ The prayer times could not be handed to the background player: {w}", { w: ageText(ps.error.at) }) + "\n" +
                   "  " + String(ps.error.why || "").slice(0, 140) + "\n";
        }
        return ps.okAt ? APL.t("• Prayer times handed to the background player: {w} ago", { w: ageText(ps.okAt) }) + "\n" : "";
    }
    function bridgeSentence() {
        var last = (APL.bgAudio && APL.bgAudio.lastAnswered) ? APL.bgAudio.lastAnswered() : 0;
        return APL.t("The bridge is not answering. It last answered at {t}.", {
            t: last ? new Date(last).toTimeString().slice(0, 8) : APL.t("no answer recorded yet")
        });
    }

    function openGuardStatus() {
        APL.toast(APL.t("Checking the persistence guard…"), true);
        guardRun("guard-status").then(function (out) {
            var st = splitStatus(out, "GUARD_STATUS"), kv = st.kv, L = [];
            if (!kv) { APL.toast(APL.t("Vetro is not responding")); return; }
            if (kv.disabled === "1") L.push(APL.t("Persistence guard: uninstalled (disabled by you)"));
            else L.push(APL.t("Persistence guard: ") + (kv.alive === "1" ? APL.t("running (process {p}, memory protection {o})", { p: kv.pid, o: kv.oom }) : APL.t("NOT running")));
            L.push(APL.t("Alert daemon:") + " " + runState(kv.keeper));
            L.push(APL.t("Bridge service:") + " " + bridgeState(kv));
            /* v8.9.376: the memory and the process counts, on the same screen as the guard's own state. 37 MB free and
               eleven load on a four-minute-old screen is what the owner had, and nothing on this screen said it. */
            L.push(APL.t("Memory: {m} of {t} MB free · bridge processes: {b} · daemon processes: {d}", {
                m: String(kv.mem_mb === undefined ? "?" : kv.mem_mb),
                t: String(kv.mem_total_mb === undefined ? "?" : kv.mem_total_mb),
                b: String(kv.bridge_procs === undefined ? "?" : kv.bridge_procs),
                d: String(kv.daemon_procs === undefined ? "?" : kv.daemon_procs)
            }));
            if (kv.top_procs) L.push(APL.t("Largest processes (KB:name):") + " " + String(kv.top_procs));
            /* v8.9.376 (review, رعد): the bridge's own heartbeat as the guard reads it. Without it "the probe is blind"
               cannot be measured from the screen: beat_age is the seconds since the bridge last wrote its beat. */
            /* v8.9.378 (review, رعد): this line took its number from the guard's own beat, so it was always small - even
               with the bridge dead for an hour. It reads the bridge's own age now, and says "none" when there is none. */
            /* v8.9.379 (LG): the bridge does not ship in the LG package, so this line would always read "none" - an
               empty row that promises a feature. On webOS it is not built at all. */
            if (!global.IS_WEBOS) {
                if (kv.bridge_beat_age === undefined || kv.bridge_beat_age === "" || kv.bridge_beat_age === "-1") {
                    L.push(APL.t("Bridge heartbeat: none"));
                } else {
                    L.push(APL.t("Bridge heartbeat: {a} s ago", { a: String(kv.bridge_beat_age) }));
                }
            }
            L.push(APL.t("Launcher app:") + " " + runState(kv.launcher));
            L.push(APL.t("Starts again after a TV restart:") + " " + (kv.boot_unit === "installed" ? APL.t("registered") : APL.t("not registered")));
            L.push("");
            L.push(APL.t("Last events:"));
            if (!st.events.length) L.push(APL.t("No events recorded yet."));
            else st.events.forEach(function (e) { L.push(guardEventText(e)); });
            var buttons = [{ label: APL.t("OK") }];
            if (kv.disabled === "1") {
                buttons.push({ label: APL.t("Enable"), run: function () {
                    APL.toast(APL.t("Enabling the guard…"), true);
                    guardRun("guard-enable").then(function () { openGuardStatus(); }, function () { APL.toast(APL.t("Vetro is not responding")); });
                } });
            } else {
                buttons.push({ label: APL.t("Uninstall"), destructive: true, run: function () {
                    APL.alert({ title: APL.t("Uninstall the persistence guard?"),
                        message: APL.t("The daemon and the launcher will no longer be revived when the system cleans memory. Alerts keep working while the daemon is alive. You can enable it again any time from the same row."),
                        buttons: [{ label: APL.t("Cancel") }, { label: APL.t("Uninstall"), destructive: true, run: function () {
                            APL.toast(APL.t("Uninstalling the guard…"), true);
                            guardRun("guard-uninstall").then(function () { APL.toast(APL.t("Persistence guard uninstalled"), true); }, function () { APL.toast(APL.t("Vetro is not responding")); });
                        } }] });
                } });
            }
            APL.alert({ title: APL.t("Persistence Guard"), message: L.join("\n"), buttons: buttons });
        }, function (e) { APL.toast((e && e.message) || APL.t("Vetro is not responding")); });
    }
    function guardRowStatus() {
        return guardRun("guard-status").then(function (out) {
            var st = splitStatus(out, "GUARD_STATUS");
            if (!st.kv) return APL.t("No answer");
            if (st.kv.disabled === "1") return APL.t("Uninstalled");
            return runState(st.kv.alive);
        }, function (e) { return APL.t("No answer") + (e && e.message ? " (" + e.message + ")" : ""); });
    }

    function openAirPlayKeepOff() {
        APL.toast(APL.t("Checking AirPlay…"), true);
        guardRun("airplay-status").then(function (out) {
            var st = splitStatus(out, "AIRPLAY_STATUS"), kv = st.kv, L = [];
            if (!kv) { APL.toast(APL.t("Vetro is not responding")); return; }
            L.push(APL.t("Keep AirPlay disabled:") + " " + (kv.keepoff === "1" ? APL.t("Enabled") : APL.t("Disabled")));
            L.push(APL.t("AirPlay service now:") + " " + (kv.running === "0" ? APL.t("Stopped") : APL.t("Running") + " (" + kv.running + ")"));
            L.push(APL.t("AirPlay package:") + " " + (kv["package"] === "installed" ? APL.t("installed") : kv["package"] === "absent" ? APL.t("not installed") : APL.t("unknown")));
            L.push(APL.t("Disabled by this launcher:") + " " + (kv.wedisabled === "1" ? APL.t("Yes") : APL.t("No")));
            L.push("");
            L.push(APL.t("Last times it was disabled:"));
            if (!st.events.length) L.push(APL.t("No events recorded yet."));
            else st.events.forEach(function (e) { L.push(guardEventText(e)); });
            L.push("");
            L.push(kv.keepoff === "1" ? APL.t("Switching the option off only stops the enforcement: AirPlay is left exactly as it is, never re-activated from here.")
                                      : APL.t("While on, AirPlay is deactivated, and any time it comes back (from the system or anywhere) it is disabled again by itself."));
            L.push("");
            L.push(APL.t("Note: AirPlay stays disabled after switching the option off, until you press Restore AirPlay."));
            L.push(APL.t("To bring AirPlay back at any time, use the Restore AirPlay button."));
            var buttons = [{ label: APL.t("OK") }, { label: kv.keepoff === "1" ? APL.t("Switch the option off") : APL.t("Switch the option on"), run: function () {
                APL.toast(APL.t("Applying…"), true);
                guardRun(kv.keepoff === "1" ? "airplay-keepoff-off" : "airplay-keepoff-on").then(function () { openAirPlayKeepOff(); }, function () { APL.toast(APL.t("Vetro is not responding")); });
            } }, { label: APL.t("Restore AirPlay"), run: function () {
                APL.toast(APL.t("Applying…"), true);
                guardRun("airplay-restore").then(function () { openAirPlayKeepOff(); }, function () { APL.toast(APL.t("Vetro is not responding")); });
            } }];
            APL.alert({ title: APL.t("Keep AirPlay Disabled"), message: L.join("\n"), buttons: buttons });
        }, function (e) { APL.toast((e && e.message) || APL.t("Vetro is not responding")); });
    }
    function airplayRowStatus() {
        return guardRun("airplay-status").then(function (out) {
            var st = splitStatus(out, "AIRPLAY_STATUS");
            if (!st.kv) return APL.t("No answer");
            return (st.kv.keepoff === "1" ? APL.t("Enabled") : APL.t("Disabled")) + " · " + (st.kv.running === "0" ? APL.t("service stopped") : APL.t("service running"));
        }, function (e) { return APL.t("No answer") + (e && e.message ? " (" + e.message + ")" : ""); });
    }
    /* v8.7.21: world support for the prayer times and the weather. */
    /* v8.9.378 (inventory, main): weatherOptions had no caller and no reference anywhere - removed. */
    function methodOptions() {
        var list = [["auto", APL.t("Automatic (by country)")]];
        (global.APL_METHODS || []).forEach(function (m) { list.push([m.id, APL.lang === "ar" ? m.ar : m.en]); });
        return list;
    }
    function reloadPrayer() { if (APL.prayer && APL.prayer.reload) APL.prayer.reload(); }
    /* Search for a city anywhere: Open-Meteo geocoding (internet), then the list of answers. Same text field as the profile name. */
    function searchCity() {
        var box = document.createElement("div");
        box.className = "pprompt";
        box.innerHTML = '<div class="pprompt__box"><h2 class="pprompt__title">' + APL.t("Search for a city") + '</h2>' +
            '<input class="pprompt__input" type="text" maxlength="40"><p class="pprompt__hint">' + APL.t("Type the city name, then OK \u00b7 Back to cancel") + '</p></div>';
        document.body.appendChild(box);
        var input = box.querySelector("input"), done = false;
        function finish(ok) {
            if (done) return;
            var q = input.value.trim();
            if (ok && q.length < 2) { APL.toast(APL.t("Type at least 2 letters"), true); try { input.focus(); } catch (eF) {} return; }   /* the box stays open with its text; no silent close */
            done = true;
            if (box.parentNode) box.parentNode.removeChild(box);
            if (ok) lookupCity(q);
        }
        input.addEventListener("keydown", function (e) {
            if (e.keyCode === 13) { e.preventDefault(); e.stopPropagation(); finish(true); }
            else if (e.keyCode === 27 || e.keyCode === 10009) { e.preventDefault(); e.stopPropagation(); finish(false); }
        });
        input.addEventListener("blur", function () { setTimeout(function () { if (document.activeElement !== input) finish(true); }, 250); });   /* a system overlay that takes focus for a moment must not close or save the box */
        setTimeout(function () { input.focus(); }, 50);
    }
    /* v8.7.92: the link of the user's own home picture (same text field as the city search) */
    function askWallpaperUrl() {
        var box = document.createElement("div");
        box.className = "pprompt";
        box.innerHTML = '<div class="pprompt__box"><h2 class="pprompt__title">' + APL.t("Set My Own Picture Link") + '</h2>' +
            '<input class="pprompt__input" type="text" maxlength="300"><p class="pprompt__hint">' + APL.t("Type the picture link (https://...), then OK \u00b7 Back to cancel") + '</p></div>';
        document.body.appendChild(box);
        var input = box.querySelector("input"), done = false;
        input.value = String(APL.sys.pref("wallpaperUrl") || "");
        function finish(ok) {
            if (done) return;
            done = true;
            var q = input.value.trim();
            if (box.parentNode) box.parentNode.removeChild(box);
            if (!ok) return;
            if (!/^https?:\/\/[^\s"'()]+$/i.test(q)) { APL.toast(APL.t("That is not a web link"), true); return; }
            APL.sys.setPref("wallpaperUrl", q);
            APL.sys.setPref("wallpaperPick", "custom");
            APL.toast(APL.t("Loading the picture\u2026"), true);
        }
        input.addEventListener("keydown", function (e) {
            if (e.keyCode === 13) { e.preventDefault(); e.stopPropagation(); finish(true); }
            else if (e.keyCode === 27 || e.keyCode === 10009) { e.preventDefault(); e.stopPropagation(); finish(false); }
        });
        input.addEventListener("blur", function () { setTimeout(function () { if (document.activeElement !== input) finish(true); }, 250); });   /* a system overlay that takes focus for a moment must not close or save the box */
        setTimeout(function () { input.focus(); try { input.select(); } catch (e) {} }, 50);   /* the old link is selected: typing replaces it */
    }
    function lookupCity(q) {
        APL.toast(APL.t("Searching\u2026"), true);
        APL.fetchJSON("https://geocoding-api.open-meteo.com/v1/search?name=" + encodeURIComponent(q) + "&count=8&format=json&language=" + (APL.lang === "ar" ? "ar" : (APL.lang === "fr" ? "fr" : "en")), 12000).then(function (j) {
            var r = (j && j.results) || [];
            if (!r.length) { APL.toast(APL.t("No city found"), true); return; }
            var items = r.map(function (x) {
                var label = x.name + (x.admin1 ? ", " + x.admin1 : "") + (x.country ? " \u00b7 " + x.country : "");
                return { label: label, icon: "globe", run: function () { useCity(x); } };
            });
            APL.contextMenu.open(document.querySelector(".srow.is-focused") || document.body, items);
        }).catch(function () { APL.toast(APL.t("No internet connection"), true); });
    }
    /* v8.7.26: the geocoder sometimes sends no time zone. It is then asked of the weather service (timezone=auto) and the city is set only
       once a real zone is known: no silent fallback to Cairo time. */
    function useCity(x) {
        if (x.timezone) { applyCity(x, x.timezone); return; }
        APL.toast(APL.t("Looking up the time zone\u2026"), true);
        APL.fetchJSON("https://api.open-meteo.com/v1/forecast?latitude=" + encodeURIComponent(+x.latitude) + "&longitude=" + encodeURIComponent(+x.longitude) + "&current=temperature_2m&timezone=auto", 12000).then(function (j) {
            if (j && typeof j.timezone === "string" && j.timezone.length > 2 && j.timezone !== "GMT") applyCity(x, j.timezone);
            else APL.toast(APL.t("Could not find this city's time zone. Try another city."), true);
        }).catch(function () { APL.toast(APL.t("Could not find this city's time zone. Try another city."), true); });
    }
    function applyCity(x, tzName) {
        var c = { name: x.name, lat: +x.latitude, lon: +x.longitude, cc: String(x.country_code || "").toUpperCase(), tz: tzName };
        APL.sys.setPref("customPlace", c);
        APL.sys.setPref("weatherPlace", "same");
        APL.sys.setPref("prayerCity", "custom");
        if (APL.prayer) APL.prayer.setCity("custom");
        if (APL.weather) APL.weather.refresh();
        APL.toast(APL.t("City set: {name}", { name: x.name }), true);
    }
    /* v8.7.27: Ramadan and the two Eids: the next date of each, corrected by hand when the announcement differs. */
    var HIJRI_COUNTRIES = [["EG", "مصر", "Egypt"], ["SA", "السعودية", "Saudi Arabia"], ["AE", "الإمارات", "UAE"], ["KW", "الكويت", "Kuwait"], ["QA", "قطر", "Qatar"],
        ["BH", "البحرين", "Bahrain"], ["OM", "عُمان", "Oman"], ["JO", "الأردن", "Jordan"], ["PS", "فلسطين", "Palestine"], ["LB", "لبنان", "Lebanon"],
        ["IQ", "العراق", "Iraq"], ["SY", "سوريا", "Syria"], ["LY", "ليبيا", "Libya"], ["TN", "تونس", "Tunisia"], ["DZ", "الجزائر", "Algeria"],
        ["MA", "المغرب", "Morocco"], ["SD", "السودان", "Sudan"], ["TR", "تركيا", "Turkey"]];
    function hijriFeedText() {
        var I = APL.islamic, s = I && I.feedStatus ? I.feedStatus() : null;
        if (!s) return "";
        var name = s.country;
        HIJRI_COUNTRIES.forEach(function (c) { if (c[0] === s.country) name = APL.lang === "ar" ? c[1] : c[2]; });
        var when = s.at ? new Date(s.at).toISOString().slice(0, 10) : "";
        return name + ": " + (s.count ? s.count + " " + APL.t("announced months") : APL.t("no announced dates yet (estimate)")) + (when ? "  \u00b7  " + APL.t("checked") + " " + when : "  \u00b7  " + APL.t("not checked yet"));
    }
    function keyDatesText() {
        var I = APL.islamic;
        if (!I || !I.keyDates) return "";
        return I.keyDates().map(function (k) {
            return k.name + " " + I.gregorian(k.start).date + (k.fix ? " (" + signed(k.fix) + ")" : "") + (k.exact ? "" : " \u2248");
        }).join("  \u00b7  ");
    }
    function fixPick(k) {
        var I = APL.islamic, items = [-2, -1, 0, 1, 2].map(function (d) {
            return { label: I.gregorian(k.auto + d).date + (d ? " (" + signed(d) + ")" : " \u2014 " + APL.t("automatic")), icon: d ? "calendar" : "refresh",
                     run: function () { I.setFix(k.hy, k.m, d); APL.toast(k.name + ": " + I.gregorian(k.auto + d).date, true); } };
        });
        APL.contextMenu.open(document.querySelector(".srow.is-focused") || document.body, items);
    }
    function fixDates() {
        var I = APL.islamic;
        if (!I || !I.keyDates) return;
        var items = I.keyDates().map(function (k) {
            return { label: k.name + " \u00b7 " + I.gregorian(k.start).date + (k.fix ? " (" + signed(k.fix) + ")" : "") + (k.exact ? "" : " \u2248"), icon: "moon",
                     run: function () { setTimeout(function () { fixPick(k); }, 120); } };
        });
        items.push({ label: APL.t("Reset all corrections"), icon: "reset", run: function () {   /* cgn: ask once before wiping every manual Hijri correction */
            APL.contextMenu.open(document.querySelector(".srow.is-focused") || document.body, [
                { label: APL.t("Yes, remove every correction"), icon: "reset", run: function () { APL.sys.setPref("hijriFixBase", {}); APL.sys.setPref("hijriFix", {}); APL.toast(APL.t("Corrections removed"), true); } },
                { label: APL.t("Cancel"), icon: "minus", run: function () {} }
            ]);
        } });
        APL.contextMenu.open(document.querySelector(".srow.is-focused") || document.body, items);
    }
    /* v8.7.42: the Ramadan & Eid songs open on YouTube (online, with picture): Dummy, then TizenTube, then the YouTube app. */
    /* v8.7.46: the songs stream from the links the user supplied (archive.org); YouTube stays as the fallback */
    var SONG_FILES = {
        "n1": { title: "Humood - Kun Anta", url: "https://archive.org/download/20261125_20261125_1248/Humood%20-%20Kun%20Anta.wav" },
        "n2": { title: "Maher Zain & Harris J - Qalbi Fil Madinah", url: "https://archive.org/download/20261125_20261125_1248/Maher%20Zain%20&%20Harris%20J%20-%20Qalbi%20Fil%20Madinah.wav" },
        "n3": { title: "Maher Zain - A'marona A'malona (Acapella)", url: "https://archive.org/download/20261125_20261125_1248/Maher%20Zain%20-%20A'marona%20A'malona%20(Acapella).wav" },
        "n4": { title: "Maher Zain - Ya Nabi Salam Alayka", url: "https://archive.org/download/20261125_20261125_1248/Maher%20Zain%20-%20Ya%20Nabi%20Salam%20Alayka.wav" },
        "n5": { title: "\u0627\u0644\u0623\u0631\u062c\u0648\u0632\u0629 \u0627\u0644\u0633\u0646\u064a\u0629 - \u0638\u0641\u0631 \u0627\u0644\u0646\u062a\u064a\u0641\u0627\u062a", url: "https://archive.org/download/20261125_20261125_1248/%D8%A7%D9%84%D8%A3%D8%B1%D8%AC%D9%88%D8%B2%D8%A9%20%D8%A7%D9%84%D8%B3%D9%86%D9%8A%D8%A9%20-%20%D8%B8%D9%81%D8%B1%20%D8%A7%D9%84%D9%86%D8%AA%D9%8A%D9%81%D8%A7%D8%AA.wav" },
        "n6": { title: "\u0644\u0627\u0645\u064a\u0629 \u0627\u0628\u0646 \u0627\u0644\u0648\u0631\u062f\u064a - \u0638\u0641\u0631 \u0627\u0644\u0646\u062a\u064a\u0641\u0627\u062a", url: "https://archive.org/download/20261125_20261125_1248/%D9%84%D8%A7%D9%85%D9%8A%D8%A9%20%D8%A7%D8%A8%D9%86%20%D8%A7%D9%84%D9%88%D8%B1%D8%AF%D9%8A%20-%20%D8%B8%D9%81%D8%B1%20%D8%A7%D9%84%D9%86%D8%AA%D9%8A%D9%81%D8%A7%D8%AA.wav" },
        "n7": { title: "\u0645\u062b\u0644\u062b \u0642\u0637\u0631\u0628 - \u0623\u0633\u0627\u0645\u0629 \u0627\u0644\u0648\u0627\u0639\u0638", url: "https://archive.org/download/20261125_20261125_1248/%D9%85%D8%AB%D9%84%D8%AB%20%D9%82%D8%B7%D8%B1%D8%A8%20-%20%D8%A3%D8%B3%D8%A7%D9%85%D8%A9%20%D8%A7%D9%84%D9%88%D8%A7%D8%B9%D8%B8.wav" },
        "3EYDurKhcDs": { title: "\u0623\u0647\u0644\u0627 \u0628\u0627\u0644\u0639\u064a\u062f \u00b7 \u0635\u0641\u0627\u0621 \u0623\u0628\u0648 \u0627\u0644\u0633\u0639\u0648\u062f", url: "https://archive.org/download/20261125_20261125_1151/%D8%A3%D9%87%D9%84%D8%A7%D9%8B%20%D8%A8%D8%A7%D9%84%D8%B9%D9%8A%D8%AF%20-%20%D8%B5%D9%81%D8%A7%D8%A1%20%D8%A3%D8%A8%D9%88%20%D8%A7%D9%84%D8%B3%D8%B9%D9%88%D8%AF.wav" },
        "cAXU7ZqgUDE": { title: "\u0631\u0645\u0636\u0627\u0646 \u062c\u0627\u0646\u0627 \u00b7 \u0627\u0644\u0623\u0635\u0644\u064a\u0629", url: "https://archive.org/download/20261125_20261125_1151/%D8%B1%D9%85%D8%B6%D8%A7%D9%86%20%D8%AC%D8%A7%D9%86%D8%A7%20-%20%D8%A7%D9%84%D8%A3%D8%B5%D9%84%D9%8A%D8%A9.wav" }
    };
    function playSong(id) {
        var S = SONG_FILES[id];
        /* v8.7.56: a streamed song plays over the list, which stays open, so Back returns to it on the same song */
        if (!(S && APL.playSongStream)) APL.settings.close();
        if (S && APL.playSongStream) { APL.playSongStream({ title: S.title, url: S.url, yt: /^n\d+$/.test(id) ? "" : id }); return; }
        if (APL.toast) APL.toast(APL.t("Opening the song on YouTube…"), true);
        if (APL.openYouTube) APL.openYouTube(id).catch(function (e) { if (APL.toast) APL.toast((e && e.message) || APL.t("Can't open YouTube")); });
    }
    function openDuck() { APL.settings.close(); if (APL.openUrl) APL.openUrl("https://duck.ai/").catch(function (e) { if (APL.toast) APL.toast(e.message); }); }
    function openPrayer() { APL.settings.close(); if (APL.prayerPage) APL.prayerPage.open(); }
    /* Tint: 15 is neutral, below it more green, above it more red. */
    function tintText(v) { return v === 15 ? "0/0" : v < 15 ? APL.t("G{n}", { n: 15 - v }) : APL.t("Red{n}", { n: v - 15 }); }
    function signed(v) { return v > 0 ? "+" + v : String(v); }
    function balanceText(v) { return v === 10 ? APL.t("Center") : v < 10 ? APL.t("L{n}", { n: 10 - v }) : APL.t("R{n}", { n: v - 10 }); }
    function eqText(v) { return signed((v - 50) / 10); }
    function delayText(v) { return v + " ms"; }

    function getRemapAppChoices() {
        var base = [
            ["default", APL.t("Default (Original TV Action)")],
            ["APLMusalla.Home", APL.t("Salah Launcher")]
        ];
        /* v1.2.103: the screen's HDMI inputs, so a remote button can open one of them (handled by the launcher: system.js handleRemapKey). */
        try {
            if (APL.sources && APL.sources.hdmiPorts) {
                APL.sources.hdmiPorts().forEach(function (p) {
                    base.push(["apl.hdmi:" + p.number, p.hasDevice ? p.name + " \u00b7 " + p.port : p.port]);
                });
            }
        } catch (e) {}
        var realApps = [];
        if (typeof APL.allApps === "function") {
            try {
                realApps = (APL.allApps() || []).filter(function (a) {
                    return a && a.id && !a.virtual && a.id !== "APLMusalla.Home";
                });
            } catch (e) {}
        }
        if (realApps.length > 0) {
            realApps.forEach(function (app) {
                if (!base.some(function (b) { return b[0] === app.id; })) {
                    base.push([app.id, app.name || app.id]);
                }
            });
        } else {
            var defaults = [
                ["org.tizen.tizentube", "TizenTube (YouTube Ad-Free)"],
                ["9uQXbeqlCA.YouTube", "YouTube"],
                ["com.samsung.tv.hotiptv", "Hot IPTV"],
                ["org.stremio.tizen", "Stremio"],
                ["3201512006785", "Shahid"],
                ["3201907018807", "Netflix"],
                ["3201512006463", "Prime Video"],
                ["3201901017640", "Disney+"],
                ["org.videolan.vlc", "VLC Media Player"],
                ["org.xbmc.kodi", "Kodi"],
                ["3201506003175", "Plex"],
                ["org.tizen.browser", APL.t("Samsung Internet Browser")],
                ["com.samsung.tv.tvplus", "Samsung TV Plus"]
            ];
            defaults.forEach(function (d) { base.push(d); });
        }
        return base;
    }

    function applyRemap(primaryCode, altCodes, btnName) {
        return function (appId) {
            if (!appId || appId === "default") {
                sys.setRemapRule(primaryCode, "none").then(function () {
                    (altCodes || []).forEach(function (c) { sys.setRemapRule(c, "none"); });
                    APL.toast(APL.t("Restored {name} to default action", { name: btnName }), true);
                }).catch(function (e) { APL.toast(e.message); });
                return;
            }
            sys.setRemapRule(primaryCode, appId, btnName).then(function () {
                (altCodes || []).forEach(function (c) { sys.setRemapRule(c, appId, btnName); });
                APL.toast(APL.t("Remapped {name} button successfully", { name: btnName }), true);
            }).catch(function (e) { APL.toast(e.message); });
        };
    }

    /* v8.9.267 (LG): five rows on this screen promise something webOS cannot do, so on LG they are not built at all -
       not hidden behind a "not available" line. The child time counter stops the moment the child leaves the launcher,
       the remote-button remap, the per-input game mode and everything under Vetro Root Controls (root daemon, safe
       restore, /tmp clean-up, background alerts) all need root or a background service that webOS does not give an app.
       Samsung keeps every one of them. */
    /* the Vetro menu itself stays - the alert check and the in-app adhan test inside it do work on LG - but its name
       promises root it cannot deliver, so on LG it is renamed to what is left in it. */
    var LG_VETRO = ["Vetro Root Controls", "\u062e\u064a\u0627\u0631\u0627\u062a \u0631\u0648\u062a \u0627\u0644\u0634\u0627\u0634\u0629 (Vetro)"];
    var LG_VETRO_NAME = { ar: "\u0641\u062d\u0635 \u0627\u0644\u062a\u0646\u0628\u064a\u0647 \u0648\u0627\u0644\u0623\u0630\u0627\u0646",
                         en: "Alert & Adhan check" };
    var LG_GONE = [
        "Game Mode", "\u0648\u0636\u0639 \u0627\u0644\u0644\u0639\u0628",
        "Game Mode on HDMI", "\u0648\u0636\u0639 \u0627\u0644\u0644\u0639\u0628 \u0639\u0644\u0649 HDMI",
        "Kid Mode Limits", "\u0642\u064a\u0648\u062f \u0648\u0636\u0639 \u0627\u0644\u0637\u0641\u0644",
        /* v8.9.271 (LG): the USB wallpaper row reads the stick through tizen.filesystem (listStorages + resolve +
           copy). webOS gives an app no way to enumerate or read removable storage without root - the shim answers
           "no filesystem here" - so on LG the row is not built rather than offered and refused. */
        "Use a Picture from a USB Stick", "\u0627\u0633\u062a\u062e\u062f\u0645 \u0635\u0648\u0631\u0629 \u0645\u0646 \u0641\u0644\u0627\u0634\u0629 USB",
        /* v8.9.306 (LG): camera notifications are a receiver process started through root and the bridge service, plus
           Samsung's own notification card to draw over another app. webOS gives an app none of those, so the whole
           menu is not built on LG instead of offering rows that can only fail. */
        "Camera notifications", "\u0625\u0634\u0639\u0627\u0631\u0627\u062a \u0627\u0644\u0643\u0627\u0645\u064a\u0631\u0627",
        /* v8.9.379 (LG): the game-mode error record is written on the TV by the bridge, which does not ship in the LG
           package. The row would open on "No errors recorded" forever - a feature that is not there, shown as a row. */
        "Last game mode error", "\u0622\u062e\u0631 \u062e\u0637\u0623 \u0641\u064a \u0648\u0636\u0639 \u0627\u0644\u0623\u0644\u0639\u0627\u0628"
    ];
    function lgPrune(node) {
        if (Array.isArray(node)) {
            var out = [];
            for (var i = 0; i < node.length; i++) {
                var n = lgPrune(node[i]);
                if (!n) continue;
                if (n.label && LG_GONE.indexOf(String(n.label)) >= 0) continue;
                /* Volume and Mute write through Samsung's tvaudiocontrol. webOS has no such call for an app: the rows
                   moved the number on screen and the sound never changed. */
                if (n.type === "volume" || n.type === "mute") continue;
                /* v8.9.267 (LG): a row marked by vetro() needs root on the screen. On LG the command behind it answers
                   "Not on this screen (LG)" - so the row is not built. vetroUnlessLG rows stay: they work here. */
                if (n.vetro === true) continue;
                /* a submenu whose every row was one of those (Gaming, after Game Mode goes) is not left standing empty */
                if (n.children && n.children.length === 0) continue;
                out.push(n);
            }
            return out;
        }
        if (!node || !node.children) return node;
        var c = {}, k;                       /* a copy: the tree build0 made stays untouched for the Samsung path */
        for (k in node) if (Object.prototype.hasOwnProperty.call(node, k)) c[k] = node[k];
        c.children = lgPrune(node.children);
        if (c.label && LG_VETRO.indexOf(String(c.label)) >= 0) c.label = APL.lang === "ar" ? LG_VETRO_NAME.ar : LG_VETRO_NAME.en;
        return c;
    }
    /* v8.9.267 (LG): the one line about the adhan that has to be read before it is relied on. */
    function lgAlertNote() {
        return info(APL.lang === "ar"
            ? "\u0639\u0644\u0649 \u062a\u0644\u0641\u0632\u064a\u0648\u0646\u0627\u062a LG\u060c \u0627\u0644\u0623\u0630\u0627\u0646 \u0645\u0634 \u0647\u064a\u0634\u062a\u063a\u0644 \u0648\u0627\u0644\u062a\u0637\u0628\u064a\u0642 \u0645\u0642\u0641\u0648\u0644. \u0645\u0627 \u062a\u0639\u062a\u0645\u062f\u0634 \u0639\u0644\u0649 \u0627\u0644\u062a\u0637\u0628\u064a\u0642 \u0644\u0648\u062d\u062f\u0647 \u0641\u064a \u0645\u0648\u0627\u0639\u064a\u062f \u0627\u0644\u0635\u0644\u0627\u0629."
            : "On LG TVs the adhan does not play while the app is closed. Do not rely on the app alone for prayer times.",
            function () { return ""; });
    }
    function build() { var t = enTree(build0()); return global.IS_WEBOS ? lgPrune(t) : t; }
    function build0() {
        var apps = ((APL.allApps && APL.allApps()) || []).filter(function (a) { return !a.virtual; });
        /* The language is fixed when the launcher starts (i18n.js): changing it reloads the launcher. */
        var language = sys.pref("language");

        return menu(APL.t("Settings"), "display", [

            action(APL.t("Control Center"), function () { APL.settings.close(); APL.controlCenter.open(); },
                APL.t("Also opens with the play/pause button on the remote, or by holding Home."), "sliders"),

            /* v8.9.267 (LG): top of Settings, so nobody counts on an adhan the screen cannot deliver. */
            global.IS_WEBOS ? lgAlertNote() : null,

            /* -------- Appearance -------- */
            menu(APL.t("Appearance"), "sun", [
                choice(APL.t("Theme"), "appearance", [["light", APL.t("Light")], ["dark", APL.t("Dark")], ["auto", APL.t("Automatic")]],
                    APL.t("Light or dark for backgrounds and menus. Automatic switches to dark at sunset and to light at sunrise.")),
                choice(HT("ثيم صفحة الحكمة والأحاديث"), "readerTheme", [
                    ["classic", HT("الحالي")],
                    ["emerald", HT("زمردي ليلي")],
                    ["royal", HT("كحلي ملكي")],
                    ["calm-blue", HT("كحلي وذهبي")],
                    ["calm-olive", HT("زيتوني غامق")]
                ], HT("نفس الثيم ونفس الاختيار في نافذة الحكمة ونافذة الحديث: تغيّره من هنا أو من أي نافذة منهم فيتغير في الاتنين.")),
                choice(HT("حجم خط الحديث والحكمة"), "readerFontSize", [
                    [56, HT("كبير (٥٦)")],
                    [48, HT("متوسط (٤٨)")],
                    [40, HT("أصغر (٤٠)")],
                    [32, HT("أصغر حجم (٣٢)")]
                ], HT("حجم نص الحديث والحكمة في نافذتي القراءة، والاختيار بيتحفظ وبيتطبق في الاتنين. النص الطويل بيكمل تصغير لوحده عشان ما يتقطعش.")),
                choice(HT("لون خط الحديث والحكمة"), "readerFontColor", [
                    ["auto", HT("تلقائي (حسب الثيم)")],
                    ["cream", HT("كريمي دافي")],
                    ["gold", HT("ذهبي دافي")],
                    ["sand", HT("رملي")],
                    ["ivory", HT("عاجي")]
                ], HT("لون نص الحديث والحكمة. «تلقائي» بياخد لون الثيم نفسه.")),
                    choice(APL.lang === "ar" ? "زجاج الويدجتس" : TX("Widget Glass"), "widgetGlass", [["frost", APL.lang === "ar" ? "زجاج ضبابي (شكل 8.9.97)" : TX("Frosted glass (the 8.9.97 look)")], ["clear", APL.lang === "ar" ? "شفاف تماما (الأخف)" : TX("Fully transparent (lightest)")],
                        ["lite", APL.lang === "ar" ? "ضبابي خفيف (شكل 8.9.86)" : TX("Light frost (the 8.9.86 look)")], ["airy", APL.lang === "ar" ? "ضبابي شفاف أكتر" : TX("Airy frost (more see-through)")], ["deep", APL.lang === "ar" ? "ضبابي أغمق" : TX("Deep frost (darker)")],
                        ["soft", APL.lang === "ar" ? "ضبابي أنعم (الافتراضي - بين الضبابي والأكتر شفافية)" : TX("Soft frost (default - between frost and airy)")], ["mid", APL.lang === "ar" ? "ضبابي أغمق شوية (بين الحالي والأغمق)" : TX("Mid frost (between current and deep)")],
                        ["mist", APL.lang === "ar" ? "ضباب أبيض (أفتح، تينت أبيض)" : TX("White mist (lighter, white tint)")], ["gold", APL.lang === "ar" ? "ضبابي ذهبي (تينت دافي)" : TX("Gold frost (warm tint)")],
                        ["emerald", APL.lang === "ar" ? "ضبابي أخضر (تينت زمردي)" : TX("Emerald frost (green tint)")], ["ice", APL.lang === "ar" ? "ضبابي أزرق (تينت بارد)" : TX("Ice frost (cool tint)")]],
                        APL.lang === "ar" ? "الزجاج الضبابي يتبع الخلفية. الشفاف تماما بدون طبقات، أخف على التلفزيون." : TX("Frosted follows the wallpaper. Fully transparent builds no pane layers and is the lightest on the TV.")),
                    toggle(APL.lang === "ar" ? "تمويه نوافذ الأدوات" : TX("Tool Window Blur"), "windowBlur",
                        APL.lang === "ar" ? "تمويه زجاجي خلف نوافذ الحاسبات والأدوات. أطفئه لو الشاشة تقيلة، وتبقى النافذة داكنة سادة." : TX("Frosted blur behind the calculator and tool windows. Turn it off if the screen feels slow: the window becomes a plain dark pane.")),
                    choice(APL.lang === "ar" ? "لون نص اللانشر" : TX("Launcher Text Color"), "uiTextColor",
                        [["default", APL.lang === "ar" ? "الافتراضي" : TX("Default")], ["auto", APL.lang === "ar" ? "تلقائي (لون جديد كل تشغيل)" : TX("Auto (new gradient each launch)")], ["violetpink", APL.lang === "ar" ? "بنفسجي إلى وردي (تدرّج)" : TX("Purple to pink (gradient)")],
                            ["ocean", APL.lang === "ar" ? "أزرق محيطي (تدرّج)" : TX("Ocean cyan to blue (gradient)")],
                            ["sunset", APL.lang === "ar" ? "غروب برتقالي إلى وردي (تدرّج)" : TX("Sunset amber to pink (gradient)")],
                            ["aurora", APL.lang === "ar" ? "شفق تركوازي إلى بنفسجي (تدرّج)" : TX("Aurora teal to violet (gradient)")],
                            ["rosegold", APL.lang === "ar" ? "ذهبي وردي (تدرّج)" : TX("Rose gold (gradient)")],
                            ["candy", APL.lang === "ar" ? "وردي إلى سماوي (تدرّج)" : TX("Candy pink to sky (gradient)")],
                            ["fire", APL.lang === "ar" ? "نار ذهبي إلى أحمر (تدرّج)" : TX("Fire gold to red (gradient)")],
                            ["lavender", APL.lang === "ar" ? "لافندر إلى سماوي (تدرّج)" : TX("Lavender to sky (gradient)")],
                            ["cosmic", APL.lang === "ar" ? "كوني فوشيا إلى نيلي (تدرّج)" : TX("Cosmic magenta to indigo (gradient)")],
                            ["mint", APL.lang === "ar" ? "نعناع إلى سماوي (تدرّج)" : TX("Mint to aqua (gradient)")],
                            ["neon", APL.lang === "ar" ? "أخضر فسفوري نيون (تدرّج)" : TX("Neon green (gradient)")],
                            ["gold", APL.lang === "ar" ? "ذهبي لامع (تدرّج)" : TX("Shining gold (gradient)")],
                            ["mihrabgold", APL.lang === "ar" ? "ذهبي الميحراب (#F1D394)" : TX("Mihrab gold (#F1D394)")]],
                        APL.lang === "ar" ? "تدرّج بنفسجي-وردي لنصوص اللانشر الأساسية: الساعة والتاريخ والتهنئة واسم التطبيق وساعة شاشة التوقف (الميحراب). الافتراضي يرجّع الألوان زي ما كانت." : TX("A purple-to-pink gradient for the main launcher texts: the clock card, date, greeting, app name, and the screen saver (Mihrab) clock and label. Default keeps the usual colors.")),
                    choice("\u0627\u0644\u062e\u0637", "uiFont", [["default", "\u062a\u062c\u0648\u0651\u0644 \u00b7 \u0627\u0644\u0627\u0641\u062a\u0631\u0627\u0636\u064a"], ["cairo", "Cairo \u00b7 \u0627\u0644\u0642\u0627\u0647\u0631\u0629"], ["almarai", "Almarai \u00b7 \u0627\u0644\u0645\u0631\u0627\u0626\u064a"], ["plex", "IBM Plex \u00b7 \u0639\u0635\u0631\u064a"], ["kufi", "Noto Kufi \u00b7 \u0643\u0648\u0641\u064a"], ["naskh", "Noto Naskh \u00b7 \u0646\u0633\u062e"], ["elmessiri", "El Messiri \u00b7 \u0627\u0644\u0645\u0633\u064a\u0631\u064a"], ["readex", "Readex \u00b7 \u0631\u064a\u062f\u0643\u0633"], ["changa", "Changa \u00b7 \u062a\u0634\u0627\u0646\u063a\u0627"], ["amiri", "Amiri \u00b7 \u0623\u0645\u064a\u0631\u064a"], ["classic", "\u0646\u0633\u062e \u0643\u0644\u0627\u0633\u064a\u0643"], ["condensed", "\u0645\u0636\u063a\u0648\u0637"], ["heavy", "\u0639\u0631\u064a\u0636"], ["apl", "APL"], ["system", "\u062e\u0637 \u0627\u0644\u0634\u0627\u0634\u0629 (\u0627\u0644\u0642\u062f\u064a\u0645)"]],
                        "\u0628\u064a\u063a\u064a\u0651\u0631 \u062e\u0637 \u0627\u0644\u0644\u0627\u0646\u0634\u0631 \u0643\u0644\u0647 (\u0627\u0644\u0648\u062f\u062c\u0627\u062a \u0648\u0627\u0644\u0642\u0648\u0627\u064a\u0645 \u0648\u0627\u0644\u0633\u0627\u0639\u0629) \u0645\u0627\u0639\u062f\u0627 \u0646\u0635 \u0627\u0644\u0645\u0635\u062d\u0641. \u0627\u0644\u062e\u0637\u0648\u0637 \u062c\u0648\u0651\u0647 \u0627\u0644\u062d\u0632\u0645\u0629 \u0641\u0639\u0644\u064b\u0627 \u0648\u0645\u0634 \u0628\u062a\u0639\u062a\u0645\u062f \u0639\u0644\u0649 \u062e\u0637\u0648\u0637 \u0627\u0644\u0634\u0627\u0634\u0629\u060c \u0641\u0627\u0644\u062a\u063a\u064a\u064a\u0631 \u0628\u064a\u0628\u0627\u0646 \u0639\u0644\u0649 \u0637\u0648\u0644."),
                    choice(APL.lang === "ar" ? "لون اللانشر" : TX("Launcher colour"), "uiAccent", [["green", APL.lang === "ar" ? "أخضر · الافتراضي" : TX("Green · default")], ["gold", APL.lang === "ar" ? "ذهبي" : TX("Gold")], ["blue", APL.lang === "ar" ? "أزرق" : TX("Blue")]],
                        APL.lang === "ar" ? "اللون الأساسي للانشر كله: توهج التحديد وتمييز الصلاة الجاية والعدادات وخطوط التقدم. الافتراضي الأخضر الحالي." : TX("The main colour of the whole launcher: the focus glow, the next-prayer highlight, counters and progress lines. Default is the current green.")),
                menu(APL.lang === "ar" ? "التحسينات والمؤثرات البصرية الفاخرة" : TX("Visual Enhancements & FX"), "display", [
                    toggle(APL.lang === "ar" ? "الهالة النورانية المتفاعلة مع التركيز (Aurora Glow)" : TX("Aurora Focus Glow"), "fx_aurora_glow",
                        APL.lang === "ar" ? "هالة ضوئية زمردية وذهبية متفاعلة ونابضة حول العنصر المحدد بالريموت." : TX("Breathing luminous ambient aura around focused tiles and cards.")),
                    toggle(APL.lang === "ar" ? "التدرج السماوي التفاعلي للصلوات (Dynamic Sky)" : TX("Dynamic Sky Gradient"), "fx_dynamic_sky",
                        APL.lang === "ar" ? "تدرجات لونية سماوية غامرة تتغير تلقائياً حسب موقع الشمس (فجر، ضحى، عصر، مغرب، عشاء)." : TX("Atmospheric sky gradient shifts reflecting prayer times and solar position.")),
                    toggle(APL.lang === "ar" ? "الزجاج المصقول الماسي المشطوف (Chamfered Glass)" : TX("Chamfered Diamond Glass"), "fx_chamfer_glass",
                        APL.lang === "ar" ? "حواف زجاجية مشطوفة ببريق ماسي عاكس تعطي مظهراً فائق الفخامة للبطاقات." : TX("Diamond-beveled frosted glass styling with specular edge highlights.")),
                    toggle(APL.lang === "ar" ? "التذهيب والزخرفة الملكية (Royal Islamic Gilding)" : TX("Royal Islamic Gilding"), "fx_royal_gilding",
                        APL.lang === "ar" ? "إطارات ذهبية وزخارف إسلامية ملكية حول بطاقات الصلاة والمصحف الشريف." : TX("Gold fillet framing and authentic arabesque motifs on cards.")),
                    toggle(APL.lang === "ar" ? "الخلفيات الشفقية الحية (Living Mesh Aurora)" : TX("Living Mesh Aurora"), "fx_living_mesh",
                        APL.lang === "ar" ? "حركة شفقية هادئة وبطيئة في خلفية الشاشة الرئيسية تعطي عمقاً حياً دون إجهاد المعالج." : TX("Gentle ambient living aurora motion in the background.")),
                    toggle(APL.lang === "ar" ? "الأرقام المشرقية الفاخرة (Eastern Arabic Numerals)" : TX("Eastern Arabic Numerals"), "fx_eastern_numerals",
                        APL.lang === "ar" ? "عرض الأرقام ومواقيت الصلاة والعد التنازلي بالأرقام المشرقية الأصيلة (١، ٢، ٣...)." : TX("Display times, counters, and ayah numbers in Eastern Arabic numerals.")),
                    toggle(APL.lang === "ar" ? "العمق السينمائي لمشاهد المحراب (Cinematic Mihrab Depth)" : TX("Cinematic Mihrab Depth"), "fx_cinematic_mihrab",
                        APL.lang === "ar" ? "إضاءة بؤرية مسرحية وظلال سينمائية عميقة في صفحة الصلاة وشاشات التوقف." : TX("Spotlight cone and vignette depth for the Living Mihrab and prayer screen.")),
                    toggle(APL.lang === "ar" ? "الأيقونات المناخية المصغرة النابضة (Animated Weather Icons)" : TX("Animated Weather Icons"), "fx_animated_weather",
                        APL.lang === "ar" ? "أشعة شمس نابضة وحركة سحب خفيفة لأيقونات الطقس في أعلى الشاشة." : TX("Subtle pulse and drift micro-animations for weather glyphs.")),
                    toggle(APL.lang === "ar" ? "تعتيم الحواف السينمائي (Edge Vignette)" : TX("Edge Vignette"), "fx_edge_vignette",
                        APL.lang === "ar" ? "تعتيم ناعم على أطراف الشاشة يركّز النظر على الوسط. بدون حركة." : TX("A soft darkening at the screen edges that pulls the eye to the middle. No motion.")),
                    toggle(APL.lang === "ar" ? "لمعة التركيز (Focus Shine)" : TX("Focus Shine"), "fx_focus_shine",
                        APL.lang === "ar" ? "لمعة زجاجية مائلة على البطاقة المحددة بالريموت. ثابتة بدون حركة." : TX("A slanted glass sheen on the card the remote has selected. Still, no motion.")),
                    toggle(APL.lang === "ar" ? "الخلفية الضبابية (Blurred Background)" : TX("Blurred Background"), "fx_blur_bg",
                        APL.lang === "ar" ? "صورة الشاشة الرئيسية بتظهر مموّهة (ضبابية). تقيلة على التلفزيون، فاتركها مقفولة لو الريموت بقى بطيء." : TX("Shows the Home Screen picture blurred. Heavy on the TV: leave it off if the remote feels slow.")),
                    toggle(APL.lang === "ar" ? "الفيزياء الحركية الزنبركية للريموت (Fluid Spring Remote Physics)" : TX("Spring Remote Physics"), "fx_spring_physics",
                        APL.lang === "ar" ? "استجابة زنبركية ناعمة وسريعة بمعدل 60 إطاراً عند التنقل بأسهم الريموت كونترول." : TX("Fluid 60fps spring bounce and elastic response on TV remote navigation."))
                ], APL.lang === "ar" ? "تحكم في تشغيل أو إيقاف المؤثرات البصرية الفاخرة الاثني عشر بدقة." : TX("Control and toggle each of the 12 aesthetic visual improvements independently.")),
                menu(APL.t("Home Wallpapers"), "photo", [
                    toggle(APL.t("Home Wallpapers"), "wallpapers",
                        APL.t("Six photographs, a new one every five minutes.")),
                    choice(APL.t("Choose a Background"), "wallpaperPick",
                        [["", APL.t("Automatic (rotating)")]].concat(APL.wallpapers && APL.wallpapers.choices ? APL.wallpapers.choices() : [])
                        .concat([["custom", APL.t("My own picture (internet link)")]]),
                        APL.t("Pick one of the pictures inside the launcher to keep it on the Home Screen, or leave Automatic to rotate them.")),
                    /* v8.9.270: a picture off a USB stick is copied onto the TV first, then used as the wallpaper */
                    action(APL.t("Use a Picture from a USB Stick"), function () {
                        if (!APL.usbWall) { APL.toast(APL.t("USB wallpapers are not available in this build")); return; }
                        if (!APL.usbWall.storages().length) { APL.toast(APL.t("No USB stick is connected"), true); return; }
                        APL.usbWall.scan(APL.usbWall.storages()[0], function (files) {
                            if (!files.length) { APL.toast(APL.t("No JPG or PNG pictures on the stick (8 MB at most)"), true); return; }
                            var names = files.slice(0, 6).map(function (e, i) { return (i + 1) + ") " + e.name; }).join("\n");
                            APL.alert({
                                title: APL.t("Use a Picture from a USB Stick"),
                                message: APL.t("The first picture on the stick is copied onto the TV, and the wallpaper becomes that copy - the stick can then be removed. Pictures: {n}.", { n: files.length }) + "\n\n" + names,
                                buttons: [
                                    { label: APL.t("Use the first one"), run: function () { APL.usbWall.choose(0, function () {}); } },
                                    { label: APL.t("Cancel") }
                                ]
                            });
                        });
                    }, APL.t("JPG or PNG, up to 8 MB. The picture is copied to the TV, so pulling the stick out later changes nothing."), "photo"),
                    action(APL.t("Set My Own Picture Link"), function () { askWallpaperUrl(); },
                        APL.t("Paste the web address (https://...) of a picture. It is used only after it loads, and Choose a Background must be set to My own picture."), "photo"),
                    choice(APL.t("Change Every"), "wallpaperEvery", [[5, "5"], [10, "10"], [15, "15"], [30, "30"]],
                        APL.t("Minutes between two photographs.")),
                    choice(APL.t("Wallpaper Source"), "wallpaperSource",
                        [["local", APL.t("Local only")], ["mixed", APL.t("Local and online")], ["online", APL.t("Online only")]],
                        APL.t("Online wallpapers are off unless you choose them here. They come only from two daily collections picked by editors, with no search: the Bing Image of the Day and the NASA Astronomy Picture of the Day. Family-friendly. A picture joins only after it has loaded, so without internet the local ones keep going.")),
                    choice(APL.t("Online Collection"), "onlineWallpaperSource",
                        [["both", APL.t("Both")], ["bing", APL.t("Daily photos (Bing)")], ["nasa", APL.t("Space (NASA)")]],
                        APL.t("Where the online pictures come from. The list is renewed once a day.")),
                    action(APL.t("Download Online Wallpapers Now"), function () {
                        /* v8.9.378 (inventory, main): a button that returns in silence reads as broken. */
                        if (!APL.wallpapers) { APL.toast(APL.t("The online wallpaper downloader is not loaded in this build"), true); return; }
                        if (APL.sys.pref("wallpaperSource") === "local") { APL.toast(APL.t("Choose Local and online, or Online only, in Wallpaper Source first."), true); return; }
                        APL.wallpapers.refreshOnline();
                        APL.toast(APL.t("Looking for new pictures…"), true);
                    }, APL.t("Looks for today's pictures now."), "photo"),
                    action(APL.t("Change the Wallpaper Now"), function () {
                        if (APL.wallpapers) { APL.wallpapers.next(); APL.toast(APL.wallpapers.currentName(), true); }
                    }, APL.t("Goes to the next photograph straight away."), "photo")
                ], APL.t("Wallpapers from Pexels (see CREDITS-wallpapers.md). Online pictures are optional.")),
                menu(APL.t("Weather"), "sun", [
                    action(APL.t("Open Full Weather Forecast"), function () {
                        APL.settings.close();
                        if (APL.prayerPage) {
                            APL.prayerPage.open();
                            if (typeof APL.prayerPage.openWeather === "function") APL.prayerPage.openWeather();
                        }
                    }, APL.t("Opens detailed 7-day forecast, humidity, wind, and live conditions."), "sun"),
                    info(APL.t("City"), function () { return curCityText(); },
                        APL.t("The weather always follows the city of the prayer times. Source: a public weather service.")),
                    action(APL.t("Choose Country and City"), openCityPicker,
                        APL.t("One city for the prayer times and the weather. Pick the country first, then the city."), "globe"),
                    choice(APL.t("Temperature Unit"), "weatherUnit",
                        [["C", APL.t("Celsius (\u00b0C), km/h")], ["F", APL.t("Fahrenheit (\u00b0F), mph")]],
                        APL.t("Choose the unit of the temperature and the wind."),
                        function () { if (APL.weather) APL.weather.refresh(); }),
                    info(APL.t("Weather"), function () {
                        var w = APL.weather && APL.weather.get();
                        if (!w) return APL.t("Weather unavailable");
                        return w.icon + " " + w.temp + "° " + (APL.lang === "ar" ? w.textAr : w.textEn);
                    }, APL.t("Updated {time}", { time: APL.t("every 15 minutes") })),
                    action(APL.t("Refresh"), function () {
                        if (APL.weather) APL.weather.refresh().then(function () { APL.toast(APL.t("Weather updated successfully"), true); });
                    }, APL.t("Asks the weather service again now."), "update")
                ], APL.t("A public weather service, no key, no device location.")),
                menu(APL.t("Top Shelf"), "photo", [
                    info(APL.t("Online Content"), function () { return APL.t("Disabled"); },
                        APL.t("What You're Watching, What's Popular and the artwork searched online are removed from this build: no poster, logo or background is fetched from the internet. The shelf shows the apps' own packaged images.")),
                    choice(APL.t("Look"), "shelfArt",
                        [["sheets", APL.t("Sheets of Light")], ["logo", APL.t("Large Logo")], ["black", APL.t("Black")]],
                        APL.t("Apps with their own artwork keep it (YouTube, Netflix, Steam…). For the others: soft sheets of light in their colors, or their logo on a halo of their color. Black: plain dark behind every app, artwork included."),
                        function () { if (APL.restyleArt) APL.restyleArt(); })
                ], APL.t("No online source: the shelf always uses the look chosen here.")),
                toggle(APL.t("Visual Effects"), "visualEffects", APL.t("Blur and glass. Prettier but slower: turn it off if the screen feels slow.")),
                toggle(APL.t("Enhanced Glass & Motion"), "richFx",
                    APL.t("Apple TV-style depth, fluid spring motion and real frosted glass blur. Turn it off if the screen feels slow.")),
                toggle(APL.t("Dynamic Backdrops"), "cleanFrameBackdrops",
                    APL.t("Off by default. On: apps with nothing of their own to show get a poster of a popular title from JustWatch (needs the internet, no key). Off: nothing is downloaded.")),
                toggle(APL.t("Slow Background Motion"), "bgMotion", APL.t("A slow camera move over the Home Screen images. Pretty, but it keeps the screen very busy and slows everything else down.")),
                choice(APL.t("Night Dimming"), "nightDim",
                    [["off", APL.t("Off")], ["sun", APL.t("Maghrib to Fajr")], ["20", APL.t("From 8 PM")], ["21", APL.t("From 9 PM")], ["22", APL.t("From 10 PM")], ["23", APL.t("From 11 PM")]],
                    APL.t("From the chosen hour until 6:00 (or from Maghrib to Fajr) the artwork behind the icons is dimmed and stops moving."))
            ], APL.t("Theme, Top Shelf, visual effects.")),

            /* -------- Home Screen -------- */
            menu(APL.t("Home Screen"), "grid", [
                menu(APL.t("Show on Home Screen"), "apps", [
                    // The launcher's own Smart Hub tile first: the way out to Samsung's home
                    { type: "hide", label: "Smart Hub", id: "apl.samsunghome",
                      desc: APL.t("A tile that opens Samsung's Smart Hub, the way out now that the Home button opens the launcher. Press Home there to come back.") }
                ].concat(apps.map(function (a) {
                    return { type: "hide", label: a.name, id: a.id, desc: APL.t("OK to show or hide “{name}” on the Home Screen.", { name: a.name }) };
                })), APL.t("Choose the apps shown on the Home Screen.")),
                info(APL.t("Rearrange"), function () { return APL.t("Hold OK"); },
                    APL.t("On the Home Screen, hold OK on an app: Edit Home Screen, Hide App or Delete App.")),
                /* v8.9.378 (inventory, main): this was a button that only explained what to do on the Home Screen. A row
                   that says how it works is honest; a button that does nothing but talk is not. */
                info(APL.t("Change the App Order"), function () { return APL.t("Hold OK on an app"); },
                    APL.t("On the Home Screen, hold OK on an app: Edit Home Screen, then move it with the arrows. The first row keeps your order.")),
                toggle(APL.t("Sort the Rows by Use"), "statsOrder",
                    APL.t("The first row keeps your order. The rows below put the apps you open the most (in APL) first. Every profile keeps its own counts.")),
                action(APL.t("System Components"), function () {
                    APL.settings.close();
                    if (APL.systemPage) APL.systemPage.open();
                }, APL.t("Some Samsung services and plugins look like apps. They are hidden here; nothing is deleted or disabled on the screen."), "shield"),
                action(APL.t("Save Settings and App Order"), function () {
                    APL.settings.close();
                    if (APL.backup) APL.backup.open();
                }, APL.t("The backup follows each profile: its layout, its hidden apps, its statistics."), "backup"),
                choice(APL.t("Apps per Row"), "appsPerRow", [[5, "5"], [6, "6"], [7, "7"]],
                    APL.t("In the dock and in every row below. 5: bigger tiles, 7: more apps with a Top Shelf.")),
                toggle(APL.t("Search Hidden Apps"), "searchHidden",
                    APL.t("Search also finds the apps hidden from the Home Screen. Off: only what the Home Screen and its folders show.")),
                toggle(APL.t("Focus Highlight"), "focusFx", APL.t("A white ring around the selected icon, the others slightly dimmed.")),
                choice(APL.t("Focus Ring Colour"), "ringColour",
                    [["white", APL.t("White")], ["app", APL.t("App colour")], ["green", APL.t("Green")]],
                    APL.t("The colour of the ring around the selected icon.")),
                choice(APL.t("Focus Ring Thickness"), "ringSize",
                    [["thin", APL.t("Thin")], ["medium", APL.t("Medium")], ["thick", APL.t("Thick")]],
                    APL.t("How thick the ring around the selected icon is.")),
                toggle(APL.t("Number Keys"), "numberKeys", APL.t("1 to 6 select the icons of the first row; pressing the same number again opens the app.")),
                toggle(APL.t("Full Screen Hint"), "showHint", APL.t("Shows “Press ▲ for full screen” on the Home Screen.")),
                toggle(APL.t("Return to the Launcher"), "homeReturn", APL.t("When an app closes, the screen comes back here instead of the Samsung home screen."))
            ], APL.t("The apps shown, their order, and coming back here.")),

            action(APL.t("duck.ai (Internet)"), openDuck,
                APL.t("Opens duck.ai in the TV browser."), "external"),

            /* -------- Prayer and Quran (this build) -------- */
            menu(APL.t("Prayer and Quran"), "moon", [
                choice(APL.lang === "ar" ? "أيقونة بطاقة الصلاة والقرآن" : TX("Prayer Tile Icon"), "prayerTileIcon", [
                    ["mosaly", APL.lang === "ar" ? "المصلي الذهبي (الافتراضي)" : TX("Al-Mosaly Gold (Default)")],
                    ["mosque", APL.lang === "ar" ? "المسجد والهلال الكحلي" : TX("Mosque & Crescent (Blue/Teal)")],
                    ["topcinema", APL.lang === "ar" ? "شعار توب سينما" : TX("Top Cinema Logo")],
                    ["vector", APL.lang === "ar" ? "المسجد الزمردي المتجهي" : TX("Emerald Vector Mosque")]
                ], APL.lang === "ar" ? "اختر مظهر وأيقونة بطاقة الصلاة والقرآن على الشاشة الرئيسية." : TX("Choose the appearance of the Prayer and Quran tile on the Home Screen."), function () {
                    if (APL.refreshHome) APL.refreshHome();
                    APL.toast(APL.lang === "ar" ? "تم تحديث أيقونة الصلاة والقرآن" : TX("Prayer icon updated"), true);
                }),
                action(APL.lang === "ar" ? "مشغل استماع القرآن الكريم عبر الإنترنت" : TX("Online Quran Audio Player"), function () {
                    APL.settings.close();
                    if (APL.quranAudio) APL.quranAudio.open();
                }, APL.lang === "ar" ? "استماع لتلاوات القرآن الكريم بأصوات كبار القراء مع التفسير والبحث المباشر." : TX("Listen to online Quran recitations from top reciters with verse-by-verse Saadi/Muyassar Tafsir."), "headphones"),
                action(APL.t("Prayer Times"), openPrayer,
                    APL.t("Today's six times, the next prayer, the radio and the black screen."), "moon"),
                toggle(APL.t("Detect Location Automatically"), "prayerAuto",
                    APL.t("Off by default. When on, the screen asks public IP-location services (ipwho.is and others) for an approximate position, every 12 hours. When off, nothing is sent. Choosing a city by hand turns this off.")),
                info(APL.t("Detected Location"), function () { return APL.autoLocation ? APL.autoLocation.describe() : ""; },
                    APL.t("The city used for the prayer times, the weather and the Hijri calendar.")),
                action(APL.t("Detect Location Now"), function () {
                    /* v8.9.378 (inventory, main): the same silence, answered. */
                    if (!APL.autoLocation) { APL.toast(APL.t("Location detection is not loaded in this build"), true); return; }
                    APL.toast(APL.t("Detecting the location…"), true);
                    APL.autoLocation.detect(true);
                }, APL.t("One check now: sends your Internet address to public IP-location services (needs internet; without it the screen's own country and time zone are used). Does not turn automatic detection on."), "globe"),
                action(APL.t("Update Prayer Times & Islamic Calendar"), function () {
                    APL.toast(APL.t("Updating prayer times & calendar…"), true);
                    if (APL.prayer) {
                        APL.prayer.refresh().then(function () {
                            if (APL.islamic && APL.islamic.clearCache) APL.islamic.clearCache();
                            APL.toast(APL.t("Prayer times and Islamic calendar updated successfully"), true);
                        }).catch(function (e) { APL.toast(e.message); });
                    }
                }, APL.t("Manually syncs prayer times and Hijri calendar with the Egyptian General Authority of Survey."), "refresh"),
                choice(APL.t("Hijri Date Adjustment"), "hijriOffset", [
                    [-2, "-2 " + APL.t("days")],
                    [-1, "-1 " + APL.t("day")],
                    [0, APL.t("Automatic (Egypt Official)")],
                    [1, "+1 " + APL.t("day")],
                    [2, "+2 " + APL.t("days")]
                ], APL.t("Adjust Hijri calendar by ±1 or ±2 days according to Dar Al-Ifta Egypt moon sighting announcement."), function () {
                    if (APL.islamic && APL.islamic.clearCache) APL.islamic.clearCache();
                    APL.toast(APL.t("Hijri calendar adjusted"), true);
                }),
                choice(APL.t("Hijri Calendar Source"), "hijriSource", [
                    ["auto", APL.t("Automatic (by the country)")],
                    ["egypt", APL.t("Egypt (Dar Al-Ifta, crescent rule)")],
                    ["HJCoSA", APL.t("Saudi Arabia (announcements)")],
                    ["UAQ", APL.t("Umm Al-Qura (Saudi civil)")],
                    ["DIYANET", APL.t("Turkey (Diyanet)")]
                ], APL.t("Which authority's Hijri calendar sets Ramadan and the Eids. Automatic follows the country of the city."), function () {
                    APL.toast(APL.t("Hijri calendar updated"), true);
                }),
                choice(APL.t("Announcements Country"), "hijriCountry", [["auto", APL.t("Automatic (by the country)")]].concat(HIJRI_COUNTRIES.map(function (c) { return [c[0], APL.lang === "ar" ? c[1] : c[2]]; })),
                    APL.t("Whose fatwa authority announces Ramadan and the Eids. Each country announces its own dates, so the dates shown follow this country."), function () {
                    APL.toast(APL.t("Hijri calendar updated"), true);
                }),
                info(APL.t("Online Dates Status"), hijriFeedText,
                    APL.t("Announced dates of the chosen country are fetched online and saved; without internet the saved dates, then the estimate, are used.")),
                action(APL.t("Update Announced Dates Now"), function () {
                    if (!APL.islamic || !APL.islamic.feedUpdate) return;
                    APL.toast(APL.t("Checking for announced dates…"), true);
                    APL.islamic.feedUpdate(true, function (ok) {
                        APL.toast(ok ? APL.t("Announced dates checked") : APL.t("Could not reach the internet; the saved dates are used"), ok);
                    });
                }, APL.t("Checks online now for Ramadan and Eid dates announced by the chosen country."), "refresh"),
                info(APL.t("Ramadan & Eid Dates"), keyDatesText,
                    APL.t("Worked out from the moon and renewed by itself; \u2248 means not announced yet.")),
                action(APL.t("Correct Ramadan & Eid Dates"), fixDates,
                    APL.t("If the announcement differs by a day, shift Ramadan or an Eid by hand."), "calendar"),
                action(APL.t("Islamic Occasions & Holidays"), function () {
                    APL.settings.close();
                    if (APL.prayerPage) {
                        APL.prayerPage.open();
                        if (typeof APL.prayerPage.openOccasions === "function") APL.prayerPage.openOccasions();
                    }
                }, APL.t("Browse Islamic occasions, Ramadan countdown, and Eid dates."), "calendar"),
                /* v8.9.120: the Home Screen line that says tomorrow is a sunnah fast, after Maghrib. On by default. */
                toggle(APL.t("Sunnah Fast Reminder"), "sunnahFastReminder",
                    APL.t("After Maghrib, the Home Screen shows tomorrow's sunnah fast when there is one: Monday, Thursday, the White Days, Ashura and Arafah.")),
                menu(APL.t("Nasheeds"), "speaker", [
                    action(SONG_FILES["n1"].title, function () { playSong("n1"); }, APL.t("Streams the song from the internet."), "speaker"),
                    action(SONG_FILES["n2"].title, function () { playSong("n2"); }, APL.t("Streams the song from the internet."), "speaker"),
                    action(SONG_FILES["n3"].title, function () { playSong("n3"); }, APL.t("Streams the song from the internet."), "speaker"),
                    action(SONG_FILES["n4"].title, function () { playSong("n4"); }, APL.t("Streams the song from the internet."), "speaker"),
                    action(SONG_FILES["n5"].title, function () { playSong("n5"); }, APL.t("Streams the song from the internet."), "speaker"),
                    action(SONG_FILES["n6"].title, function () { playSong("n6"); }, APL.t("Streams the song from the internet."), "speaker"),
                    action(SONG_FILES["n7"].title, function () { playSong("n7"); }, APL.t("Streams the song from the internet."), "speaker"),
                    action("\u0623\u0647\u0644\u0627 \u0628\u0627\u0644\u0639\u064a\u062f \u00b7 \u0635\u0641\u0627\u0621 \u0623\u0628\u0648 \u0627\u0644\u0633\u0639\u0648\u062f", function () { playSong("3EYDurKhcDs"); },
                        APL.t("Streams the song from the internet (YouTube if it cannot)."), "speaker"),
                    action(SONG_FILES["cAXU7ZqgUDE"].title, function () { playSong("cAXU7ZqgUDE"); },
                        APL.t("Streams the old Ramadan song from the internet (YouTube if it cannot)."), "speaker")
                
                ], APL.t("Nasheeds that play from the internet. Back closes the player and returns to this list.")),

                action(APL.lang === "ar" ? "استهلاك الإنترنت" : TX("Internet data used"), function () { if (APL.dataUsage) APL.dataUsage.panel(); },
                    APL.lang === "ar" ? "كم استهلك اللانشر من الإنترنت في آخر ٧ أيام وآخر ٣٠ يوم، حسب المصدر (تقديري للراديو والقرآن والصور)." : TX("How much internet the launcher itself used in the last 7 days and the last 30 days, by source (estimated for radio, Quran audio and pictures)."), "info"),
                action(APL.lang === "ar" ? "الأدعية والأذكار" : TX("Du'as & Adhkar"), function () {
                    APL.settings.close();
                    if (APL.prayerPage) {
                        APL.prayerPage.open();
                        if (typeof APL.prayerPage.openAdhkar === "function") APL.prayerPage.openAdhkar();
                    }
                }, APL.t("Read authentic morning and evening adhkar with counters."), "book"),
                choice(APL.lang === "ar" ? "لون نص المصحف في الوضع الليلي" : TX("Mushaf Night Text Color"), "mushafNightColor",
                    [["default", APL.lang === "ar" ? "الافتراضي" : TX("Default")], ["mauve", APL.lang === "ar" ? "موف (بنفسجي وردي)" : TX("Mauve (purple-pink)")]],
                    APL.lang === "ar" ? "لون كلام القرآن في شكل الصفحة الليلي بس. الافتراضي زي ما كان. نص القرآن نفسه ما بيتغيّرش، والتشكيل وعلامات الآيات بتفضل واضحة." : TX("The Quran text colour in the Night page look only. Default is unchanged. The Quran text itself is never changed, and the tashkeel and ayah markers stay clear.")),
                action("المصحف والختمة", function () { if (APL.khatma) APL.khatma.panel(); },
                    "افتح المصحف، سجّل اللي قرأته، هدف يومي، أيام متتالية، وسورة الكهف يوم الجمعة.", "book"),
                action("وضع رمضان", function () { if (APL.ramadan) APL.ramadan.panel(); },
                    "تلقائي في رمضان: عدّاد السحور والإفطار، مدفع، تنبيه التراويح، وختمة ٣٠ يوم.", "moon"),
                toggle(APL.t("Ramadan Widget"), "ramadanWidget",
                    APL.t("From the day before Ramadan to the third day of Eid: a crescent (a lantern in the first days) with duas and tips, Laylat al-Qadr duas in the last ten nights, and Eid tips, above the apps row. Off: it never shows.")),
                toggle(APL.lang === "ar" ? "زينة رمضان (الخيامية والفوانيس)" : TX("Ramadan decorations (bunting and lanterns)"), "ramadanDeco",
                    APL.lang === "ar" ? "الزينة الحمراء والفوانيس والنجوم فوق الشاشة الرئيسية، وهلال الحكمة. مستقلة عن وضع رمضان والألعاب النارية. إيقاف: ما تظهرش." : TX("The red bunting, hanging lanterns and stars along the top of the Home Screen, and the crescent in the wisdom window. Independent of the Ramadan mode and the fireworks. Off: they never show.")),
                toggle(APL.lang === "ar" ? "الألعاب النارية في العيد" : TX("Eid fireworks"), "eidFireworks",
                    APL.lang === "ar" ? "الألعاب النارية في أيام العيد التلاتة. مستقلة عن الزينة ووضع العيد. إيقاف: ما تظهرش." : TX("The fireworks in the 3 days of Eid. Independent of the decorations and the Eid mode. Off: they never show.")),
                choice(APL.lang === "ar" ? "تجربة وضع رمضان والعيد" : TX("Try Ramadan and Eid Mode"), "ramadanWidgetPreview",
                    [[0, APL.t("Off")],
                     [12, APL.lang === "ar" ? "وضع رمضان" : TX("Ramadan mode")],
                     [31, APL.lang === "ar" ? "وضع عيد الفطر (الألعاب النارية)" : TX("Eid al-Fitr mode (fireworks)")], [32, APL.lang === "ar" ? "وضع عيد الأضحى" : TX("Eid al-Adha mode")],
                     [40, APL.t("Day before Ramadan (lantern)")], [1, APL.t("Day 1 (lantern)")], [21, APL.t("Day 21 (last ten nights begin)")], [27, APL.t("Night 27 (Laylat al-Qadr)")]],
                    APL.lang === "ar" ? "يشغّل الوضع الآن لتشوفه في أي وقت: وضع رمضان (زينة الخيامية فوق الشاشة الرئيسية، \"رمضان كريم\" تحت الساعة، هلال في الحكمة، وويدجت رمضان) أو وضع العيد (\"عيد مبارك\" وألعاب نارية بعد ٢٫٥ ثانية من فتح الشاشة الرئيسية). ارجع للشاشة الرئيسية بعد الاختيار، ورجّعه لـ إيقاف بعدها." : TX("Turns the mode on now so you can see it any time: Ramadan mode (the bunting along the top of the Home Screen, \"Ramadan Kareem\" under the clock, a crescent in the wisdom window and the Ramadan widget) or Eid mode (\"Eid Mubarak\" and fireworks 2.5 seconds after the Home Screen opens). Go back to the Home Screen after choosing, and set it back to Off afterwards."),
                    function () {
                        if (APL.ramadanWidget) APL.ramadanWidget.sync();
                    }),
                action(APL.t("Prayer Lock Time"), function () { if (APL.prayerFlow) APL.prayerFlow.panel(); },
                    APL.t("An iqama countdown after the adhan, then the Living Mihrab fills the Home Screen for the lock time (off by default)."), "moon"),
                info(APL.t("Next Prayer"), function () {
                    var n = APL.prayer && APL.prayer.next();
                    if (!n) return APL.t("Loading…");
                    return n.name + " " + APL.prayer.hhmm(n.time) + " · " + APL.prayer.left(n.ms);
                }, (APL.prayer && APL.prayer.methodNote ? APL.prayer.methodNote() : APL.t("Prayer times: Egyptian General Authority of Survey. Timezone Africa/Cairo."))),
                info(APL.t("City"), function () { return curCityText(); },
                    (APL.prayer && APL.prayer.methodNote ? APL.prayer.methodNote() : APL.t("Prayer times: Egyptian General Authority of Survey. Timezone Africa/Cairo."))),
                action(APL.t("Choose Country and City"), openCityPicker,
                    APL.t("One city for the prayer times and the weather. Pick the country first, then the city."), "globe"),
                action(APL.t("Search for a city anywhere"), searchCity,
                    APL.t("Needs internet. Finds any city in the world for the prayer times and the weather."), "search"),
                choice(APL.t("Calculation Method"), "prayerMethod", methodOptions(),
                    APL.t("Automatic picks the usual method of the country."), reloadPrayer),
                choice(APL.t("Asr Time"), "prayerSchool",
                    [[0, APL.t("Standard (Shafi, Maliki, Hanbali)")], [1, APL.t("Hanafi (later Asr)")]],
                    APL.t("Hanafi Asr starts when the shadow is twice the object."), reloadPrayer),
                choice(APL.t("High-Latitude Rule"), "prayerHighLat",
                    [["auto", APL.t("Automatic")], [1, APL.t("Middle of the night")], [2, APL.t("One-seventh of the night")], [3, APL.t("Angle-based")]],
                    APL.t("For far-north and far-south cities, where the sun does not go deep enough below the horizon."), reloadPrayer),
                choice(APL.t("Prayer Widget Size"), "prayerWidgetScale",
                    [[0, APL.t("Current size") + " 100%"], [25, "125%"], [50, "150%"], [75, "175%"], [100, "200%"], [150, "250%"], [200, "300%"]],
                    APL.t("Makes the prayer widget on the Home Screen bigger than its current size.")),
                toggle(HT("\u0639\u0631\u0636 \u0627\u0644\u0648\u064a\u062f\u062c\u062a \u0628\u0627\u0644\u0634\u0627\u0634\u0629 \u0643\u0627\u0645\u0644\u0629"), "prayerWidgetFull",
                    HT("\u0627\u0644\u0648\u064a\u062f\u062c\u062a \u0628\u064a\u0627\u062e\u062f \u0639\u0631\u0636 \u0627\u0644\u0634\u0627\u0634\u0629 \u0627\u0644\u0631\u0626\u064a\u0633\u064a\u0629 \u0641\u0648\u0642 \u0635\u0641 \u0627\u0644\u062a\u0637\u0628\u064a\u0642\u0627\u062a\u060c \u0648\u0645\u0639\u0627\u0647 \u0623\u0642\u0631\u0628 \u0664 \u0645\u0646\u0627\u0633\u0628\u0627\u062a \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0648\u0627\u0644\u0637\u0642\u0633.")),
                toggle(HT("ويدجت حكم ومواعظ بالرئيسية"), "hekamWidget",
                    HT("يعرض كارت حكمة أو موعظة منفصل على الشاشة الرئيسية ويتغير تلقائياً كل ٥ دقائق (أوفلاين).")),
                choice(HT("محتوى الويدجت"), "hekamWidgetMode", [
                    ["hk", HT("حكمة بس")],
                    ["hd", HT("أحاديث بس")],
                    ["both", HT("الاتنين: الحديث تحت الحكمة")]
                ], HT("نفس الكارت والمقاس والمكان؛ الاختيار ده بيحدد المحتوى: حكمة، حديث من رياض الصالحين، أو الاتنين مع بعض.")),
                choice(HT("موضع ويدجت الحكمة"), "hekamPos", [
                    ["above-dock", HT("فوق التطبيقات بالمنتصف")],
                    ["top-center", HT("أعلى المنتصف")],
                    ["top-right", HT("أعلى اليمين")],
                    ["top-left", HT("أعلى اليسار")],
                    ["bottom-center", HT("أسفل المنتصف")],
                    ["bottom-right", HT("أسفل اليمين")],
                    ["bottom-left", HT("أسفل اليسار")],
                    ["inline", HT("متصل بشريط الصلاة")]
                ], HT("اختر موضع كارت الحكمة منفصلاً في أي زاوية من الشاشة أو متصلاً بشريط الصلاة.")),
                choice(HT("حجم ويدجت الحكمة"), "hekamScale", [
                    [100, HT("عادي (100%)")],
                    [125, HT("كبير (125%)")],
                    [150, HT("كبير جداً (150%)")],
                    [175, HT("ضخم (175%)")],
                    [200, HT("أقصى حجم (200%)")]
                ], HT("تحكم في حجم كارت الحكمة والخط ليكون بارزاً ومقروءاً بامتياز على شاشة التلفزيون.")),
                choice(HT("لون خط ويدجت الحكمة"), "hekamColor", [
                    ["auto", APL.lang === "ar" ? "تلقائي (يتبع لون اللانشر)" : TX("Auto (follows the launcher)")],
                    ["gold", HT("ذهبي ملكي براق")],
                    ["white", HT("أبيض ناصع كريستالي")],
                    ["sky", HT("أزرق سماوي نيون")],
                    ["galaxy", HT("موف المجرة متوهج")],
                    ["green", HT("أخضر فسفوري إسلامي")],
                    ["violetpink", HT("بنفسجي إلى وردي (تدرّج)")],
                    ["ocean", APL.lang === "ar" ? "أزرق محيطي (تدرّج)" : TX("Ocean cyan to blue (gradient)")],
                    ["sunset", APL.lang === "ar" ? "غروب برتقالي إلى وردي (تدرّج)" : TX("Sunset amber to pink (gradient)")],
                    ["aurora", APL.lang === "ar" ? "شفق تركوازي إلى بنفسجي (تدرّج)" : TX("Aurora teal to violet (gradient)")],
                    ["rosegold", APL.lang === "ar" ? "ذهبي وردي (تدرّج)" : TX("Rose gold (gradient)")],
                    ["candy", APL.lang === "ar" ? "وردي إلى سماوي (تدرّج)" : TX("Candy pink to sky (gradient)")],
                    ["fire", APL.lang === "ar" ? "نار ذهبي إلى أحمر (تدرّج)" : TX("Fire gold to red (gradient)")],
                    ["lavender", APL.lang === "ar" ? "لافندر إلى سماوي (تدرّج)" : TX("Lavender to sky (gradient)")],
                    ["cosmic", APL.lang === "ar" ? "كوني فوشيا إلى نيلي (تدرّج)" : TX("Cosmic magenta to indigo (gradient)")],
                    ["mint", APL.lang === "ar" ? "نعناع إلى سماوي (تدرّج)" : TX("Mint to aqua (gradient)")],
                    ["neon", APL.lang === "ar" ? "أخضر فسفوري نيون (تدرّج)" : TX("Neon green (gradient)")],
                    ["goldshine", APL.lang === "ar" ? "ذهبي لامع (تدرّج)" : TX("Shining gold (gradient)")],
                    ["mihrabgold", APL.lang === "ar" ? "ذهبي الميحراب (#F1D394)" : TX("Mihrab gold (#F1D394)")]
                ], HT("اختر لون خط وتوهج نصوص ويدجت الحكمة.")),
                toggle(APL.t("Prayer Alerts"), "prayerAlerts",
                    APL.t("A short spoken alert at each prayer time. Not the full call to prayer. Off: no alert, and the launcher does not open at the prayer time.")),
                choice(APL.lang === "ar" ? "مستوى صوت تنبيه الصلاة" : TX("Prayer Alert Volume"), "prayerAlertVolume",
                    [[0.3, "30%"], [0.5, "50%"], [0.7, "70%"], [0.92, APL.lang === "ar" ? "92% (الافتراضي)" : TX("92% (default)")], [1, "100%"]],
                    APL.lang === "ar" ? "مستوى صوت تنبيه الصلاة نفسه، يشمل التنبيه في الخلفية. جرّبه بزر اختبار التنبيه بعده." : TX("The level of the prayer alert itself, including the background alert. Try it with the test button right after.")),
                action(APL.t("Test the Isha Alert"), function () {
                    if (APL.prayerAlert) APL.prayerAlert.test();
                }, APL.t("Plays the short alert of the Isha prayer."), "speaker"),
                action(APL.t("Black Screen"), function () {
                    APL.settings.close();
                    setTimeout(function () { if (APL.prayerPage) APL.prayerPage.blackout(); }, 260);
                }, APL.t("A black layer inside the launcher, not the screen's own light off. Any button brings the picture back."), "moon")
            ], APL.t("Prayer times, alerts, Islamic occasions and the black screen.")),

            /* -------- Tasks & Countdown (this build) -------- */
            menu(APL.t("Tasks"), "clock", [
                action(APL.t("Open Tasks"), function () {
                    APL.settings.close();
                    setTimeout(function () { if (APL.tasksPage) APL.tasksPage.open(); }, 180);
                }, APL.t("Schedule tasks inside the launcher and see the live countdown until the next task."), "clock"),
                action(APL.t("Add New Task"), function () {
                    APL.settings.close();
                    setTimeout(function () { if (APL.tasksPage) APL.tasksPage.open("add"); }, 180);
                }, APL.t("Add a task with custom title, time, and daily or one-time schedule."), "clock"),
                info(APL.t("Next Task"), function () {
                    var nx = APL.tasks && APL.tasks.next();
                    if (!nx) {
                        /* v8.9.108: a task whose time passed today is overdue, not "no upcoming tasks" */
                        var msd = APL.tasks && APL.tasks.missed ? APL.tasks.missed() : null;
                        if (msd) return APL.t("Missed: ") + msd.title + " (" + APL.tasks.dayLabel(msd.targetDay, msd.repeat) + " " + APL.tasks.hhmm(msd.time) + ")";
                        return APL.t("No upcoming tasks");
                    }
                    return nx.title + " (" + APL.tasks.dayLabel(nx.targetDay, nx.repeat) + " " +
                           APL.tasks.hhmm(nx.time) + ") · " + APL.tasks.left(nx.ms);
                }, APL.t("Remaining time until the next scheduled task.")),
                toggle(APL.t("Show Next Task Countdown"), "showNextTask",
                    APL.t("Shows how much time is left until the next task on the Home Screen.")),
                toggle(APL.t("Show When List Is Empty"), "showEmptyTaskHint",
                    APL.t("Shows a compact Tasks line on the Home Screen even when no upcoming task is scheduled.")),
                toggle(APL.t("Task Alerts"), "taskAlerts",
                    APL.t("Plays a sound alert through Vetro even if another app is open.")),
                action(APL.t("Test Task Alert"), function () {
                    if (APL.prayerAlert) APL.prayerAlert.test("task");
                }, APL.t("Plays the task alert chime now."), "speaker")
            ], APL.t("Add tasks inside the launcher and show the time remaining until the next task.")),

            /* -------- Remote and Devices -------- */
            menu(APL.t("Remote and Devices"), "remote", [
                choice(APL.t("Play/Pause Button"), "pauseKey", [
                    ["samsunghome", APL.t("Samsung Home (Smart Hub)")],
                    ["controlcenter", APL.t("Control Center")],
                    ["playpause", APL.t("Play and Pause")]
                ], APL.t("What the play/pause button does on the remote: open Samsung's Smart Hub, open the launcher's Control Center, or play and pause.")),
                vetro(action(APL.t("Set Up the Remote Buttons"), function () { APL.overlay.setUpButtons(); },
                    APL.t("Sends Home and ⏯ to Salah Launcher in Vetro, as APL Launcher Setup does. For a launcher installed from a phone with Apps2Samsung, or when Home opens Samsung's home again."), "remote")),
                vetro(action(APL.t("Alexa on the Microphone Button"), function () { APL.settings.close(); APL.services.alexaMic(); },
                    APL.t("Do this once: in the Voice menu, choose Amazon Alexa and sign in to your Amazon account. Then hold the microphone button on the remote and talk to Alexa."), "mic")),
                toggle("Alexa (Echo Dot)", "alexaBridge", APL.t("Say “Alexa, discover my devices” once. Then: “Alexa, turn on TizenTube”, “Alexa, turn off the screen”, “Alexa, turn on the AirPods”, “Alexa, turn on game mode”.")),
                toggle(APL.t("Channel Up / Down"), "channelKeys",
                    APL.t("Opens Salah Launcher Settings with Channel Up or Channel Down. Samsung may keep these buttons for itself. Inside the Mushaf they bookmark the selected ayah, in the Hijri calendar they flip the month, and in the question windows they skip the step.")),
                action("Bluetooth", openAudio, APL.t("Connect or pair AirPods, headphones or a speaker."), "bluetooth")
            ], APL.t("The remote's buttons, Alexa, Bluetooth.")),

            /* -------- Account -------- */
            menu(APL.t("Users and Accounts"), "person", [
                action(APL.t("Household Profiles"), function () { APL.settings.close(); if (APL.profilesUI) APL.profilesUI.open(); },
                    APL.t("Choose, add, rename or delete a profile. Each one keeps its own Home Screen, preferences and recent apps."), "person"),
                info(APL.t("Current Profile"), function () { return sys.pref("profileName") || "—"; }, APL.t("The profile chosen at the top right."))
            ], APL.t("Household profiles.")),

            /* -------- Picture (everything seen in the videos) -------- */
            menu(APL.t("Picture"), "display", [
                { type: "tvmode", label: APL.t("Picture Mode"), desc: APL.t("Dynamic, Standard, Eco, Movie. Changes right away. Each mode keeps its own settings.") },
                toggle(APL.t("Keep Picture Mode"), "pictureKept",
                    APL.t("After a power cut the screen comes back on Dynamic. With this on, Salah Launcher puts the mode you had back once, at the next start. Off by default.")),
                tv("backlight", APL.t("Backlight"), APL.t("Screen brightness. ◀ ▶ to adjust, live.")),
                tv("contrast", APL.t("Contrast"), APL.t("◀ ▶ to adjust, live.")),
                tv("sharpness", APL.t("Sharpness"), APL.t("◀ ▶ to adjust, live.")),
                tv("color", APL.t("Color"), APL.t("Color saturation. ◀ ▶ to adjust, live.")),
                menu(APL.t("Eye Care"), "eye", [
                    n("eyeSaver", APL.t("Eye Saver Mode"), APL.t("Reduces blue light."), ON_OFF),
                    n("adaptive", APL.t("Adaptive Picture"), APL.t("Adjusts the picture to the light in the room."), ON_OFF)
                ], APL.t("Eye protection and adaptive picture.")),
                menu(APL.t("Expert Settings"), "sliders", [
                    n("tint", APL.t("Tint (G/R)"), APL.t("◀ ▶ to adjust, live."), null, tintText),
                    n("contrastUp", APL.t("Contrast Enhancer"), APL.t("Adjusts the picture's contrast automatically."), [[0, APL.t("Disabled")], [1, APL.t("Low")], [3, APL.t("High")]]),
                    n("shadow", APL.t("Shadow Detail"), APL.t("Brightens or darkens the dark areas."), null, signed),
                    n("gamma", APL.t("Gamma"), APL.t("BT.1886 curve: darker or brighter in the midtones."), null, signed),
                    n("colorSpace", APL.t("Color Space"), APL.t("Auto follows the source, Native uses all the colors of the screen."), [[0, APL.t("Auto")], [1, APL.t("Native")]]),
                    n("colorTone", APL.t("Color Tone"), APL.t("Cool leans blue, warm leans red."), [[1, APL.t("Cool")], [2, APL.t("Standard")], [5, APL.t("Warm1")], [6, APL.t("Warm2")]]),
                    n("clarity", APL.t("Picture Clarity"), APL.t("Smooths moving pictures."), [[0, APL.t("Disabled")], [2, APL.t("Auto")], [4, APL.t("Custom")]]),
                    n("blur", APL.t("Blur Reduction"), APL.t("In Custom mode."), null),
                    n("judder", APL.t("Judder Reduction"), APL.t("In Custom mode."), null)
                ], APL.t("Fine-tuning of the picture.")),
                info(APL.t("Screen Resolution"), sys.display),
                info("HDR", function () { return sys.hdr(); })
            ], APL.t("Picture Mode, colors and fine-tuning.")),

            /* -------- Gaming -------- */
            menu(APL.t("Gaming"), "gamepad", [
                { type: "game", label: APL.t("Game Mode"), desc: APL.t("Reduces latency for consoles and PCs on HDMI and USB-C. OK to change. Each input keeps its own: turn it on once on the console's input and it comes back every time you switch to it.") },
                /* v8.9.341: a Game Mode call that failed during an input switch used to vanish in an
                   empty catch. Here it says which input, when, and why - and says nothing when all is well. */
                /* v8.9.342: which route opened Samsung's own screen, or why none did - the same answer
                   the press itself shows, kept so it can be read later. */
                info(APL.t("Samsung screen: last attempt"), function () {
                    var r = null;
                    try { r = JSON.parse(global.localStorage.getItem("apl.samsungHome") || "null"); } catch (eR) { r = null; }
                    if (!r) return APL.t("none yet");
                    /* v8.9.344: an attempt that is still running says so; a failure names how many
                       routes were tried, and a route that answered late turns the record to success. */
                    if (r.pending && Date.now() - (r.at || 0) < 45000) return APL.t("opening…");
                    if (r.ok) return APL.t("opened via {route}", { route: String(r.route || "") });
                    var n = (r.tries || []).length;
                    if (n) return APL.t("did not open after {n} routes: {why}", { n: n, why: String(r.why || "").slice(0, 120) });
                    return APL.t("did not open: {why}", { why: String(r.why || "").slice(0, 120) });
                }, APL.t("Which route opened Samsung's own screen, and why none did when it failed.")),
                info(APL.t("Last Game Mode error"), function () {
                    var e = null;
                    /* v8.9.342: the copy on the screen's own storage first, so the row still answers
                       after a reload; the in-memory one is the fallback. */
                    try { e = JSON.parse(global.localStorage.getItem("apl.gameErr") || "null"); } catch (eG) { e = null; }
                    if (!e) { try { e = global.__aplGameError || null; } catch (eG2) { e = null; } }
                    if (!e) return APL.t("none");
                    var t = "";
                    try { t = new Date(e.at).toTimeString().slice(0, 8); } catch (eT) {}
                    return "IN" + e.input + " · " + t + " · " + String(e.why || "").slice(0, 80);
                }, APL.t("Shown only when switching the input failed to apply Game Mode.")),
            ], APL.t("Game Mode.")),

            /* -------- Sound -------- */
            menu(APL.t("Sound"), "speaker", [
                { type: "volume", label: APL.t("Volume"), desc: APL.t("◀ ▶ to adjust. The screen's real setting.") },
                { type: "mute", label: APL.t("Mute"), desc: APL.t("Turns the sound off or back on.") },
                toggle(APL.t("Sound Effects"), "uiSounds", APL.t("Little clicks when moving through the menus, like on Apple TV.")),
                info(APL.t("Digital Output Audio Format"), function () { return sys.audio.outputMode(); }),
                action(APL.t("Sound Output"), openAudio, APL.t("Screen speakers, AirPods, Bluetooth headphones and speakers."), "speaker"),
                n("soundMode", APL.t("Sound Mode"), APL.t("Amplify boosts voices and volume."), [[1, APL.t("Standard")], [5, APL.t("Amplify")]]),
                n("autoVolume", APL.t("Auto Volume"), APL.t("Evens out the volume between sources."), [[0, APL.t("Disabled")], [1, APL.t("Normal")], [2, APL.t("Night")]]),
                menu(APL.t("Expert Settings"), "sound", [
                    n("balance", APL.t("Balance"), APL.t("◀ ▶ toward the left or the right."), null, balanceText),
                    n("eq0", APL.t("Equalizer: 100 Hz"), APL.t("Bass."), null, eqText),
                    n("eq1", APL.t("Equalizer: 300 Hz"), "", null, eqText),
                    n("eq2", APL.t("Equalizer: 1 kHz"), APL.t("Voices."), null, eqText),
                    n("eq3", APL.t("Equalizer: 3 kHz"), "", null, eqText),
                    n("eq4", APL.t("Equalizer: 10 kHz"), APL.t("Treble."), null, eqText),
                    n("delay", APL.t("Digital Output Audio Delay"), APL.t("Fixes the lag between picture and sound."), null, delayText),
                    n("earc", APL.t("HDMI-eARC Mode"), APL.t("For a soundbar on HDMI-eARC."), ON_OFF),
                    n("feedback", APL.t("Sound Feedback"), APL.t("The sounds of the Samsung menus."), [[0, APL.t("Disabled")], [1, APL.t("Low")], [2, APL.t("Medium")], [3, APL.t("High")]])
                ], APL.t("Balance, equalizer, eARC, audio delay."))
            ], APL.t("Sound Output, Sound Mode, equalizer.")),

            /* -------- Screen Saver (launcher) -------- */
            menu(APL.t("Screen Saver"), "photo", [
                choice(APL.t("Start After"), "screensaverDelay",
                    [[0, APL.t("Never")], [2, APL.t("2 minutes")], [5, APL.t("5 minutes")], [10, APL.t("10 minutes")], [15, APL.t("15 minutes")], [30, APL.t("30 minutes")]],
                    APL.t("Idle time on the Home Screen before the screen saver starts.")),
                choice(APL.t("Type"), "screensaverStyle", [["wallpaper", APL.t("Wallpapers")], ["mihrab", "\u0627\u0644\u0645\u062d\u0631\u0627\u0628 \u0627\u0644\u062d\u064a"], ["art", APL.t("App artwork")], ["black", APL.t("Black screen")], ["clock", APL.t("Large clock over the artwork")], ["dark", APL.t("Clock on black")]],
                    APL.t("Wallpapers: the pictures of the Home Screen (local, plus the online ones if you chose them in Appearance › Home Wallpapers), crossfading every 20 seconds. The Apple Aerial videos are gone.")),
                toggle(APL.t("Radio Button in the Screen Saver"), "mihrabRadio",
                    APL.t("In the Living Mihrab screen saver, OK starts or stops the Quran radio and the screen saver stays. Any other key leaves it. Off: every key leaves it.")),
                toggle(APL.t("Slow zoom of the Living Mihrab picture"), "mihrabPan",
                    APL.t("Off by default. On: the picture of the Living Mihrab zooms and drifts slowly. It looks nice but keeps the TV processor busy all the time. The picture changes every 10 minutes either way.")),
                toggle(APL.t("Slow zoom of the screen saver picture"), "saverPan",
                    APL.t("Off by default. On: the wallpaper or artwork of the screen saver zooms and drifts slowly. It looks nice but keeps the TV processor busy the whole time the saver is on.")),
                toggle(APL.t("Shift the Living Mihrab"), "mihrabShift",
                    APL.t("Off by default. On: the Living Mihrab moves its icons, texts and widget a little about every minute, so no spot stays lit for hours (for OLED screens).")),
                /* v8.9.120: the iqama minutes, here too. Same source as Prayer page > Adjust Prayer Times (APL.prayer.iqamaOf / setIqama, pref iqamaMin). */
                menu(APL.t("Iqama Time"), "moon", ["fajr", "dhuhr", "asr", "maghrib", "isha"].map(function (k) {
                    var nm = { fajr: ["Fajr", "الفجر"], dhuhr: ["Dhuhr", "الظهر"], asr: ["Asr", "العصر"], maghrib: ["Maghrib", "المغرب"], isha: ["Isha", "العشاء"] }[k];
                    return choiceFn(APL.lang === "ar" ? nm[1] : TX(nm[0]),
                        function () { return APL.prayer && APL.prayer.iqamaOf ? APL.prayer.iqamaOf(k) : 0; },
                        function (v) { if (APL.prayer && APL.prayer.setIqama) APL.prayer.setIqama(k, v); },
                        [[0, APL.t("Off")]].concat([5, 10, 15, 20, 25, 30, 40, 45, 60].map(function (m) { return [m, APL.t("{n} min", { n: m })]; })),
                        APL.t("Minutes from the adhan to the iqama. The same setting as Adjust Prayer Times on the Prayer page."));
                }), APL.t("Minutes from the adhan to the iqama, for each prayer.")),
                toggle(APL.t("Show the Iqama Time on the Mihrab Screen"), "mihrabIqama",
                    APL.t("On: between the adhan and the iqama, the Living Mihrab shows the time left to the iqama beside the next prayer. Off by default.")),
                choice(APL.t("Move the Clock"), "screensaverClockMove",
                    [[0, APL.t("Off")], [1, APL.t("Every minute")], [2, APL.t("Every 2 minutes")], [3, APL.t("Every 3 minutes")], [4, APL.t("Every 4 minutes")], [5, APL.t("Every 5 minutes")]],
                    APL.t("For OLED screens: the clock goes round the four corners, a few pixels off each time, so no spot stays lit for hours.") +
                    (APL.sys.isOled && APL.sys.isOled() ? " " + APL.t("This screen is an OLED: it's on unless you turn it off.") : "")),
                action(APL.t("Preview"), function () { APL.settings.close(); if (APL.screensaver) APL.screensaver.start(); }, APL.t("Starts the screen saver now. Press any button to exit."))
            ], APL.t("Apple TV–style screen saver.")),

            /* -------- Connection -------- */
            menu(APL.t("Connection"), "wifi", [
                menu(APL.t("Network"), "wifi", [
                    info(APL.t("Status"), function () { return sys.network().connected ? APL.t("Connected") : APL.t("Disconnected"); }),
                    info(APL.t("Connection Type"), function () { return sys.network().type; }),
                    info(APL.t("Network Name"), function () { return sys.network().ssid; }),
                    info(APL.t("Signal Strength"), function () { var n = sys.network(); return n.type === "Wi-Fi" ? n.signal + " / 5" : "—"; }),
                    info(APL.t("IP Address"), function () { return sys.network().ip; }),
                    info(APL.t("MAC Address"), function () { return sys.network().mac; }),
                    info(APL.t("Gateway"), function () { return sys.network().gateway; }),
                    info(APL.t("DNS Server"), function () { return sys.network().dns; })
                ], APL.t("Network status and addresses.")),
                action("AirPlay", function () { APL.settings.close(); APL.controlCenter.openAirPlay(); }, APL.t("Stream from an iPhone, iPad or Mac."), "airplay"),
                menu("HDMI", "hdmi", [
                    /* v8.9.188: on by default, as the owner asked: opening an HDMI input from the launcher turns the
                       screen's Game Mode on for that input, so a console or a PC gets the low-latency picture without
                       anyone hunting through the TV's own menus. It is the same call the Gaming row makes. */
                    toggle(APL.t("Game Mode on HDMI"), "gameOnHdmi",
                        APL.t("On (the default): opening an HDMI input from the launcher turns the screen's Game Mode on for that input, so a console or a PC plays with less delay. Off: the input is left exactly as the screen has it.")),
                    n("hdmiBlack", APL.t("HDMI Black Level"), APL.t("Change it if blacks look gray or crushed."), [[0, APL.t("Normal")], [1, APL.t("Auto")], [2, APL.t("Low")]])
                ], APL.t("HDMI input settings."))
            ], APL.t("Network, AirPlay, HDMI.")),

            /* -------- Apps -------- */
            menu(APL.t("Apps"), "apps", [
                toggle(APL.t("Online App Icons"), "onlineIcons",
                    APL.t("Off unless you turn it on. Apps that have no tile of their own get their real icon from the App Store catalogue, found by the app's exact name. Only app icons are asked for, one installed app at a time. They are kept on the screen. Posters and logos are still never searched.")),
                action(APL.t("Download Missing Icons Now"), function () {
                    if (APL.sys.pref("onlineIcons") !== true) { APL.toast(APL.t("Turn on Online App Icons first."), true); return; }
                    APL.toast(APL.t("Looking for icons…"), true);
                    if (APL.refreshArt) APL.refreshArt();
                }, APL.t("Looks again for the apps that still have the screen's small icon."), "apps"),
                action(APL.t("Delete Downloaded Icons"), function () {
                    if (APL.autoArt && APL.autoArt.clear) APL.autoArt.clear();
                    if (APL.refreshHome) APL.refreshHome();
                    APL.toast(APL.t("Downloaded icons deleted."), true);
                }, APL.t("Removes the icons kept on the screen. The screen's own icons come back."), "apps"),
                action(APL.t("System Components"), function () {
                    APL.settings.close();
                    if (APL.systemPage) APL.systemPage.open();
                }, APL.t("Some Samsung services and plugins look like apps. They are hidden here; nothing is deleted or disabled on the screen."), "shield"),
                action(APL.t("Save Settings and App Order"), function () {
                    APL.settings.close();
                    if (APL.backup) APL.backup.open();
                }, APL.t("The backup follows each profile: its layout, its hidden apps, its statistics."), "backup"),
                info(APL.t("Installed Apps"), function () { return String(apps.length); }),
                vetro(toggle(APL.t("Close Unused Apps"), "idleClose",
                    APL.t("An app left in the background for more than 10 minutes closes on its own, TizenTube included: the screen keeps its memory and stays smooth. The app in front is never closed, nor are the Home Screen, the TV inputs and AirPlay."))),
                vetro(action(APL.t("Free Up Memory"), function () { APL.freeMemory(); },
                    APL.t("Closes the apps left open behind the launcher (Netflix, Disney+, Samsung's YouTube…). They reopen normally, but start over from the beginning. TizenTube stays ready."), "trash"))
            ], APL.t("Local artwork, apps left open, memory.")),

            /* -------- Vetro Root Controls -------- */
            menu(APL.t("Vetro Root Controls"), "shield", [
                info(APL.t("Root Agent Status"), function () {
                    /* v8.9.185: three answers, not one false for two different things. The row asked vetroAlive(), which
                       answers "may a root command run now", so a Vetro that had just answered in 433 ms showed as
                       "Not Responding" when its root helper was down. The wording follows Vetro's own dashboard:
                       "Root not connected", or "Root not supported on this firmware" when the firmware refuses root. */
                    if (!sys.vetroRootState) return sys.vetroAlive().then(function (ok) { return ok ? APL.t("Connected (Root Ready)") : APL.t("Not Responding"); });
                    return sys.vetroRootState(4000, true).then(function (r) {
                        if (r.state === "ready") return APL.t("Connected (Root Ready)");
                        if (r.state === "root-down") {
                            var sig = r.root || {};
                            var head = (sig.mode && sig.mode !== "tv-integration") ? APL.t("Vetro answers · app-only, no root")
                                     : sig.unsupported ? APL.t("Vetro answers · the firmware refuses root")
                                     : APL.t("Vetro answers · root not connected");
                            return head + (r.why ? " · " + r.why : "");
                        }
                        return APL.t("Not Responding");
                    });
                }, APL.t("Status of Vetro's background root agent on port 8099.")),

                info(APL.t("Link to Vetro"), function () { return sys.vetroLink(); },
                    APL.t("How the launcher talks to Vetro through the private bridge.")),

                action(APL.t("Vetro Health"), function () {
                    APL.toast(APL.t("Checking Vetro…"), true);
                    function ask(path, ms) {
                        return sys.bridge("GET", path, "", ms).then(function (r) {
                            try { return JSON.parse(r.body); } catch (e) { return null; }
                        }, function () { return null; });
                    }
                    function ago(t) {
                        if (!t) return "never";
                        var sec = Math.max(0, Math.round((Date.now() - t) / 1000));
                        return sec < 90 ? sec + " s ago" : Math.round(sec / 60) + " min ago";
                    }
                    Promise.all([(sys.vetroStatus ? sys.vetroStatus(4000, true) : Promise.resolve(null)), ask("/bridge-info", 10000), ask("/__vetro-health", 12000), ask("/status", 10000)]).then(function (r) {
                        var d = r[0], info = r[1], live = r[2], st = r[3], L = [], keysShown = false;
                        /* v8.9.183: the direct read first - the route that needs no bridge - with the address it used,
                           the time it took, and, when it failed, every address tried with its own reason and time. */
                        if (!d) {
                            L.push(APL.t("Direct read: not available in this build"));
                        } else if (d.via === "direct") {
                            /* v8.9.185: the verdict first, then the raw keys Vetro answered with, so one screenshot
                               says which field was true and which was not. */
                            var sig = d.root || (sys.vetroRootSignals ? sys.vetroRootSignals(d.status) : {});
                            L.push(APL.t("Direct read: OK") + " · " + (d.host || "127.0.0.1") + " · " + d.ms + " ms · Vetro " +
                                   ((d.status && d.status.app && d.status.app.version) || "?"));
                            L.push("Root: " + (sig.up ? APL.t("root connected") : APL.t("root NOT connected") + (sig.why ? " — " + sig.why : "")));
                            if (sig.keys) { L.push("Root keys: " + sig.keys); keysShown = true; }
                        } else {
                            /* v8.9.355: Vetro answering with its agent down is not "the read failed" - the
                               numbers are there, the root is what is missing. Said plainly, with the code. */
                            if (d.status && d.status.app) {
                                var sigD = d.root || (sys.vetroRootSignals ? sys.vetroRootSignals(d.status) : {});
                                L.push(APL.t("Direct read: Vetro answered") + " · " + (d.host || "127.0.0.1") + " · " + d.ms + " ms · Vetro " +
                                       ((d.status.app && d.status.app.version) || "?") + " — " +
                                       APL.t("the root agent is not connected") + (sigD.failure ? " (" + sigD.failure + ")" : ""));
                                if (sigD.keys) { L.push("Root keys: " + sigD.keys); keysShown = true; }
                            } else L.push(APL.t("Direct read: FAILED") + " (" + d.ms + " ms)");
                            var tries = d.attempts || [];
                            if (tries.length) tries.forEach(function (a) { L.push("  " + a.host + " — " + a.why + " · " + a.ms + " ms"); });
                            else L.push("  " + (d.why || "?"));
                            if (d.via === "bridge") L.push("  " + APL.t("Vetro's state was read through the bridge instead"));
                        }
                        L.push("");
                        if (!info) {
                            L.push(APL.t("Bridge: NOT ANSWERING"));
                            L.push(APL.t("The launcher's background service did not reply."));
                            L.push(APL.t("Open the launcher again, or restart the screen."));
                        } else {
                            L.push("Bridge: " + (info.bridgeVersion || "old build") + " (running " + Math.round((info.uptimeMs || 0) / 60000) + " min)");
                            if (info.ports) L.push("Ports: trusted " + (info.ports.trusted ? "OK" : "closed") + " · plain " + (info.ports.plain ? "OK" : "closed") + " · shortcut " + (info.ports.shortcut ? "OK" : "closed"));
                            L.push("Vetro now: " + (live ? (live.ok ? "ANSWERING (" + live.ms + " ms)" : "NOT ANSWERING" + (live.error ? " — " + live.error : "")) : "unknown (old bridge)"));
                            L.push("Address: " + ((live && live.reached) || info.reached || "none") + " · port " + (info.port || sys.vetroPort()));
                            if (st && st.app) {
                                var bsig = sys.vetroRootSignals ? sys.vetroRootSignals(st) : null;
                                L.push("Vetro: version " + (st.app.version || "?") + " · root " + (bsig && bsig.up ? "connected" : "NOT connected" + (bsig && bsig.why ? " — " + bsig.why : "")));
                                if (bsig && bsig.keys && !keysShown) L.push("Root keys: " + bsig.keys);
                            }
                            L.push("Last good answer: " + ago(info.vetroLastOkAt));
                            /* v8.9.337: the root's own state, and the difference between silence and slowness */
                            if (info.rootUp) L.push("Root: answered" + (info.rootUpAt ? " since " + ago(info.rootUpAt) : "") + (info.lastRootAnswerMs ? " · last " + (info.lastRootAnswerMs || 0) + " ms" : ""));
                            else L.push("Root: has not answered yet" + (info.rootTimeouts ? " (waiting " + Math.round(info.rootTimeouts.full / 1000) + " s per command)" : ""));
                            if (info.rootNoAnswer) L.push("Root silence: " + info.rootNoAnswer + " time(s), each retried once");
                            if (info.rootRetries) L.push("Root retries: " + info.rootRetries);
                            if (info.lastRemoteReq) L.push("Last request from the network: " + ago(info.lastRemoteReq.at) + " · " + info.lastRemoteReq.ip + " " + info.lastRemoteReq.method + " " + info.lastRemoteReq.path + " → " + info.lastRemoteReq.code + " (" + (info.remoteReqCount || 0) + " total)");
                            L.push("Heartbeat failures in a row: " + (info.heartbeatFailures || 0));
                            L.push("Replies lost: " + (info.replyDrops || 0));
                            if (info.recovery) L.push("Auto-recovery: " + info.recovery.attempts + " attempt(s), last " + ago(info.recovery.lastAt) + (info.recovery.target ? " → " + info.recovery.target : ""));
                        }
                        var node = document.createElement("pre");
                        node.style.cssText = "width:900px;max-height:560px;margin:-8px auto 26px;padding:20px;box-sizing:border-box;overflow:hidden;border-radius:16px;background:rgba(255,255,255,.09);color:#d7f5e7;text-align:left;font:18px/1.45 monospace;white-space:pre-wrap;";
                        node.textContent = L.join("\n");
                        APL.alert({ title: APL.t("Vetro Health"), message: APL.t("Read-only check. It changes nothing on the screen."), node: node, buttons: [{ label: APL.t("OK") }] });
                    });
                }, APL.t("Shows if the bridge and Vetro are answering, how fast, and the last good answer."), "info"),

                (function () {
                    var it = vetro(action(APL.t("Persistence Guard"), openGuardStatus,
                        APL.t("Keeps the alert daemon and this launcher alive when the system cleans memory. The launcher comes back only when nothing else is on the screen."), "shield"));
                    it.get = guardRowStatus;
                    return it;
                })(),

                (function () {
                    var it = vetro(action(APL.t("Keep AirPlay Disabled"), openAirPlayKeepOff,
                        APL.t("Deactivates AirPlay and keeps it deactivated even if the system turns it back on. Off by default; switching it off leaves AirPlay exactly as it is."), "power"));
                    it.get = airplayRowStatus;
                    return it;
                })(),

                /* -------- v1.2.85: more Vetro tools (each runs only when chosen) -------- */
                action(APL.t("Reconnect to Vetro"), function () {
                    APL.toast(APL.t("Reconnecting to Vetro…"), true);
                    sys.vetroReconnect().then(function (text) {
                        APL.alert({ title: APL.t("Reconnect to Vetro"), message: text, buttons: [{ label: APL.t("OK") }] });
                    }, function (e) { APL.toast((e && e.message) || APL.t("Vetro is not responding")); });
                }, APL.t("Clears the launcher's remembered Vetro state and checks the link again. Changes nothing on the screen."), "info"),

                vetro(action(APL.t("Root Access Test"), function () {
                    /* v8.9.345: this is the explicit "test now" button. It runs the live command once and
                       reports the three outcomes apart: root answered, root answered as a normal user, and
                       no answer inside the wait. A timeout is never shown as "root works". */
                    APL.toast(APL.t("Testing root access…"), true);
                    var t0 = Date.now();
                    sys.rootTest().then(function (d) {
                        var root = String(d.uid) === "0";
                        var msg = (root ? APL.t("✓ Root access confirmed (uid 0)") : APL.t("✗ Commands do not run as root (uid {u})", { u: d.uid || "?" })) + "\n" +
                                  APL.t("Kernel:") + " " + (d.kernel || "?") + "\n" +
                                  APL.t("Answer time:") + " " + (d.ms || 0) + " ms";
                        APL.alert({ title: APL.t("Root Access Test"), message: msg, buttons: [{ label: APL.t("OK") }] });
                    }, function (e) {
                        var why = (e && e.message) || "";
                        var timedOut = /timeout|no answer/i.test(why);
                        var secs = Math.round((Date.now() - t0) / 1000);
                        APL.alert({
                            title: APL.t("Root Access Test"),
                            message: timedOut
                                ? APL.t("No answer in {s} seconds. This does not mean root works - it means the command did not come back.", { s: secs })
                                : APL.t("The test did not run: {e}", { e: why || "?" }),
                            buttons: [{ label: APL.t("OK") }]
                        });
                    });
                }, APL.t("Runs one harmless read-only command through Vetro to confirm it really has root. It is the only place that runs a live test; the status line shows the last recorded answer."), "shield")),

                vetro(action(APL.t("Vetro Apps Overview"), function () {
                    APL.toast(APL.t("Reading Vetro's app list…"), true);
                    sys.vetroOverview().then(function (o) {
                        var msg = APL.t("Apps known to Vetro:") + " " + o.total + "\n" +
                                  APL.t("Disabled:") + " " + o.disabled + "\n" +
                                  APL.t("Start at boot:") + " " + o.onboot + "\n" +
                                  APL.t("Restart on their own:") + " " + o.autorestart;
                        APL.alert({ title: APL.t("Vetro Apps Overview"), message: msg, buttons: [{ label: APL.t("OK") }] });
                    }, function (e) { APL.toast((e && e.message) || APL.t("Vetro is not responding")); });
                }, APL.t("Read-only counts from Vetro's app inventory. Changes nothing."), "info")),

                vetro(action(APL.t("Restart Vetro Service"), function () {
                    APL.alert({
                        title: APL.t("Restart Vetro Service?"),
                        message: APL.t("Starts Vetro's background service again. Use it only if Vetro stopped answering. The launcher, the radio and the alerts are not touched."),
                        focus: 0,
                        buttons: [
                            { label: APL.t("Cancel") },
                            { label: APL.t("Restart"), run: function () {
                                APL.toast(APL.t("Starting Vetro's service…"), true);
                                sys.restartVetroService().then(function () {
                                    APL.toast(APL.t("Vetro's service was started. Give it up to a minute."), true);
                                }, function (e) {
                                    /* v8.9.147: the reason, in a box that can be read - a one-line toast used to cut
                                       it to "unknown error" with nothing to act on. */
                                    APL.alert({ title: APL.t("Restart Vetro Service"),
                                                message: (e && e.message) || APL.t("Vetro is not responding"),
                                                buttons: [{ label: APL.t("OK") }] });
                                });
                            } }
                        ]
                    });
                }, APL.t("Starts Vetro's background service (never its screen). The bridge also does this by itself after several silent minutes."), "power")),

                toggle(APL.t("Vetro Notices"), "vetroNotices",
                    APL.t("Shows a short message when Vetro stops answering and when it is back. Nothing else changes.")),

                vetro(action(APL.t("Hardware & SoC Monitor"), function () {
                    APL.toast(APL.t("Reading hardware sensors…"), true);
                    sys.getTelemetryMonitor().then(function (d) {
                        var temp = (d.soctemp_c && d.soctemp_c !== "N/A") ? d.soctemp_c : APL.t("Sensors protected");
                        var msg = APL.t("Processor:") + " " + (d.soc || "Samsung Smart TV SoC") + "\n" +
                                  APL.t("SoC Temperature:") + " " + temp + "\n" +
                                  APL.t("CPU Cores:") + " " + d.cpu_cores + " (" + d.cpu_freq + ")\n" +
                                  APL.t("CPU Load:") + " " + d.load + "\n" +
                                  APL.t("Available RAM:") + " " + (d.mem_avail || "N/A") + " / " + (d.mem_total || "N/A") + "\n" +
                                  APL.t("System Uptime:") + " " + d.uptime;
                        APL.alert({ title: APL.t("Hardware & SoC Monitor"), message: msg, buttons: [{ label: APL.t("OK") }] });
                    }).catch(function (e) { APL.toast(e.message); });
                }, APL.t("Shows live CPU temperature, processor frequency and system uptime."), "info")),

                /* -------- Remote Button Remapper Submenu -------- */
                vetro(menu(APL.t("Remote Button Remapper"), "remote", [
                    choice(APL.t("Shahid Button"), "remap_shahid", getRemapAppChoices(),
                        APL.t("Select app to open when pressing Shahid on the remote."),
                        applyRemap(231, [578, 648, 447, 582], "Shahid")),

                    choice(APL.t("Netflix Button"), "remap_netflix", getRemapAppChoices(),
                        APL.t("Select app to open when pressing Netflix on the remote."),
                        applyRemap(226, [574, 102, 583, 448], "Netflix")),

                    choice(APL.t("Prime Video Button"), "remap_prime", getRemapAppChoices(),
                        APL.t("Select app to open when pressing Prime Video on the remote."),
                        applyRemap(228, [575, 584, 449], "Prime Video")),

                    choice(APL.t("Disney+ Button"), "remap_disney", getRemapAppChoices(),
                        APL.t("Select app to open when pressing Disney+ on the remote."),
                        applyRemap(229, [576, 585, 450], "Disney+")),

                    choice(APL.t("Samsung TV Plus Button"), "remap_tvplus", getRemapAppChoices(),
                        APL.t("Select app to open when pressing TV Plus on the remote."),
                        applyRemap(230, [577, 586, 451], "TV Plus")),

                    menu(APL.t("Color Buttons (Legacy Remotes)"), "remote", [
                        choice(APL.t("Red Button (A)"), "remap_red", getRemapAppChoices(),
                            APL.t("Select app for the red color button."),
                            applyRemap(398, [], "Red")),

                        choice(APL.t("Green Button (B)"), "remap_green", getRemapAppChoices(),
                            APL.t("Select app for the green color button."),
                            applyRemap(399, [], "Green")),

                        choice(APL.t("Yellow Button (C)"), "remap_yellow", getRemapAppChoices(),
                            APL.t("Select app for the yellow color button."),
                            applyRemap(400, [], "Yellow")),

                        choice(APL.t("Blue Button (D)"), "remap_blue", getRemapAppChoices(),
                            APL.t("Select app for the blue color button."),
                            applyRemap(401, [], "Blue"))
                    ], APL.t("For older Samsung remotes with Red, Green, Yellow, and Blue buttons.")),

                    action(APL.t("Capture Any Remote Button"), function () {
                        APL.toast(APL.t("Press any button on the physical remote now… (10s)"), true);
                        sys.captureRemoteKey(10000).then(function (res) {
                            if (!res) return;           // cancelled with Back: no capture, no alert
                            var code = res.code;
                            var labelName = res.device || code;
                            var choices = getRemapAppChoices().filter(function (c) { return c[0] !== "default"; });
                            // v1.2.92: Cancel puts the old bindings back (they were set aside while the button was being read)
                            var btns = [{ label: APL.t("Cancel"), run: function () { sys.resumeRemap(); } }];
                            choices.forEach(function (app) {
                                btns.push({
                                    label: app[1],
                                    run: function () {
                                        sys.setRemapRule(code, app[0], res.device || ("Custom " + code)).then(function () {
                                            APL.toast(APL.t("Button mapped to {name}", { name: app[1] }), true);
                                        }).catch(function (e) { APL.toast(e.message); });
                                    }
                                });
                            });
                            APL.alert({
                                title: APL.t("Button Captured: {c}", { c: labelName }),
                                message: APL.t("Choose an action for this button:"),
                                buttons: btns
                            });
                        }).catch(function (e) { APL.toast(e.message); });
                    }, APL.t("Listens to the physical remote and captures any key press to remap it."), "remote"),

                    action(APL.t("Restore Default Remote Buttons"), function () {
                        APL.alert({
                            title: APL.t("Restore Remote Buttons?"),
                            message: APL.t("Removes all button mappings and restores default factory remote functions."),
                            buttons: [
                                { label: APL.t("Cancel") },
                                { label: APL.t("Restore"), destructive: true, run: function () {
                                    sys.clearAllRemapRules().then(function () {
                                        sys.setPref("remap_shahid", "default");
                                        sys.setPref("remap_netflix", "default");
                                        sys.setPref("remap_prime", "default");
                                        sys.setPref("remap_disney", "default");
                                        sys.setPref("remap_tvplus", "default");
                                        sys.setPref("remap_red", "default");
                                        sys.setPref("remap_green", "default");
                                        sys.setPref("remap_yellow", "default");
                                        sys.setPref("remap_blue", "default");
                                        APL.toast(APL.t("All buttons restored to default"), true);
                                    }).catch(function (e) { APL.toast(e.message); });
                                } }
                            ]
                        });
                    }, APL.t("Clears all custom remote bindings."), "remote")
                ], APL.t("Map Netflix, Prime Video, Disney+, TV Plus, and Color buttons to any app."))),

                /* -------- Root Safety & Updates -------- */
                vetro(toggle(APL.t("Block Samsung Auto-Updates"), "blockFirmwareUpdate",
                    APL.t("Prevents Samsung from pushing silent firmware updates that remove root access."))),

                vetro(toggle(APL.t("Keep Removed Apps Removed"), "keepRemovedApps",
                    APL.t("Prevents Samsung Apps Store from automatically reinstalling deleted bloatware apps."))),

                /* -------- Privacy & Bloatware Blocking -------- */
                vetro(action(APL.t("Block Samsung Tracking and Ads"), function () { APL.services.cutAll(); },
                    APL.t("Stops Samsung recognition and telemetry services (ACR, CIS, Canalysis) from starting."), "shield")),

                vetro(toggle(APL.t("Vetro DNS Ad Blocker"), "dnsAdBlock",
                    APL.t("Blocks Samsung ad, tracking, and ACR telemetry domains via Vetro's local DNS filter."))),

                vetro(toggle(APL.t("Disable Voice Assistants & Mic"), "disableVoice",
                    APL.t("Disables Bixby and microphone background services to save memory."))),

                vetro(toggle(APL.t("Disable HbbTV Interactive Tracking"), "disableHbbtv",
                    APL.t("Stops interactive broadcast tracking services and red-button overlays."))),

                /* -------- Performance & Memory -------- */
                vetro(toggle(APL.t("Keep Home in Memory"), "keepHome",
                        APL.t("Off by default. When on, the launcher does not reload itself at night and does not free its caches while another app is in front, so coming back to Home is faster. It uses more memory: turn it off if the screen gets slow."))),

                vetro(action(APL.t("Free Up Memory"), function () { APL.freeMemory(); },
                    APL.t("Closes background apps left open behind the launcher and drops system caches."), "trash")),

                vetro(action(APL.t("Clear System Temp & Caches"), function () {
                    sys.clearSystemCache().then(function (msg) {
                        APL.toast(msg, true);
                    }, function (e) { APL.toast(e.message); });
                }, APL.t("Cleans /tmp, PulseAudio stale sockets, and flushes kernel buffers."), "trash")),

                vetro(action(APL.t("Clear Leftovers & Staging"), function () {
                    sys.clearLeftovers().then(function () {
                        APL.toast(APL.t("Installer leftovers and app cache files cleaned"), true);
                    }, function (e) { APL.toast(e.message); });
                }, APL.t("Clears old package installers, Prime Video temporary pictures, and stale caches."), "trash")),

                vetro(toggle(APL.t("Disable Samsung Ambient Mode"), "disableAmbient",
                    APL.t("Prevents Samsung Ambient service from waking in the background and wasting RAM."))),

                vetro(toggle(APL.t("Disable AirPlay Service"), "disableAirPlay",
                    APL.t("Frees memory by stopping Apple AirPlay receiver service if not in use."))),

                vetro(toggle(APL.t("Close Apps at Start-Up"), "bootCleanup",
                    APL.t("Once per full power-on, closes what the system opens on its own: Netflix, TV Plus, Disney+, Samsung Internet, Art Mode, the pieces of the Samsung home screen and the blocked services. Frees about 350 MB."))),

                vetro(toggle(APL.t("Close Unused Apps"), "idleClose",
                    APL.t("An app left in the background for more than 10 minutes closes on its own: the screen keeps its memory and stays smooth."))),

                /* -------- Audio & Background Alerts -------- */
                vetro(action(APL.t("Restart Alert & Audio Daemon"), function () {
                    sys.restartAlertDaemon().then(function () {
                        APL.toast(APL.t("Root daemon and audio streams restarted"), true);
                    }, function (e) { APL.toast(e.message); });
                }, APL.t("Restarts the background root alert supervisor and repairs PulseAudio routes."), "sound")),

                vetro(action(APL.t("Sync Alert Sound Files"), function () {
                    sys.syncAlertSounds().then(function () {
                        APL.toast(APL.t("Sound files verified and synchronized"), true);
                    }, function (e) { APL.toast(e.message); });
                }, APL.t("Syncs Azan prayer and task audio files to persistent root storage (/opt/usr/home/owner/APL/bg/sounds/)."), "speaker")),

                vetroUnlessLG(action(APL.t("Play a Test Alert"), function () {
                    APL.alert({
                        title: APL.t("Play a Test Alert"),
                        message: APL.t("Choose how you want to test the alert sound:"),
                        buttons: [
                            { label: APL.t("Cancel") },
                            { label: APL.t("Play Now"), run: function () {
                                APL.toast(APL.t("Playing test alert…"), true);
                                if (APL.prayerAlert && APL.prayerAlert.test) {
                                    APL.prayerAlert.test("dhuhr");
                                } else if (APL.bgAudio && APL.bgAudio.playAlert) {
                                    APL.bgAudio.playAlert("dhuhr").catch(function (e) { APL.toast(e.message); });
                                }
                            } },
                            /* v8.9.210 (LG): nothing waits in the background on webOS, so the eight-second test is not offered there */
                            ...(global.IS_WEBOS ? [] : [{ label: APL.t("Play in 8s (Background Test)"), run: function () {
                                /* v8.7.35: the TV's root daemon waits and plays, so it works while another app is in front */
                                if (!APL.prayerAlert || !APL.prayerAlert.testLater) { APL.toast(APL.t("Daemon could not play alert")); return; }
                                APL.prayerAlert.testLater("dhuhr", 8).then(function (ok) {
                                    if (APL.toast) APL.toast(ok ? APL.t("Open YouTube or an HDMI input now… alert will play in 8 seconds") : APL.t("Daemon could not play alert"), ok);
                                }, function (e) {
                                    if (APL.toast) APL.toast((e && e.message) || APL.t("Alert failed"));
                                });
                            } }])
                        ]
                    });
                }, global.IS_WEBOS
                    ? APL.t("Plays the adhan sound now, inside the launcher (the only place it can play on this screen).")
                    : APL.t("Plays the short alert sound through the root supervisor daemon even outside the launcher."), "speaker")),

                vetroUnlessLG(action(APL.t("Alert Readiness Check"), function () {
                    /* v8.9.210 (LG): there is no daemon, socket or system alarm here, so the Samsung report would be three
                       lines about things the platform cannot have. On LG the check says what is true and stops. */
                    if (global.IS_WEBOS) {
                        var alLG = (APL.prayerAlert && APL.prayerAlert.alarmState) ? APL.prayerAlert.alarmState() : null;
                        var lgMsg = (alLG && alLG.off ? APL.t("• Alerts are switched off in settings.")
                                                      : APL.t("• Alerts are switched on for the prayer times in Settings.")) + "\n" +
                            APL.t("• On this screen (LG) the adhan plays while the launcher is open. webOS gives an app no alarm and no background service, so nothing can open the launcher at a prayer time or play behind another app.");
                        APL.alert({ title: APL.t("Alert Readiness Check"), message: lgMsg, buttons: [{ label: APL.t("OK") }] });
                        return;
                    }
                    APL.toast(APL.t("Checking Vetro, daemon and Pulse…"), true);
                    if (APL.bgAudio && APL.bgAudio.health) {
                        /* v8.9.101: a stopped keeper is started again here, then the result is shown */
                        Promise.all([withFallback((APL.bgAudio.ensureRunning || APL.bgAudio.health)(), 30000, { keeper: false, why: "no answer in 30 s" }),
                                       withFallback(APL.bgAudio.soundsOk ? APL.bgAudio.soundsOk() : Promise.resolve(true), 15000, false),
                                       /* v8.9.124: measure the alert route now, so the lines below say which one is actually in use */
                                       withFallback((APL.prayerAlert && APL.prayerAlert.routeCheck) ? APL.prayerAlert.routeCheck() : Promise.resolve("alarm"), 30000, "unknown"),
                                       /* v8.9.319: the probe is the daemon's, not this screen's: the bridge hands over the lines the
                                          daemon wrote at the last alerts. Read-only, and an empty list is a fine answer. */
                                       (sys.bridge ? withFallback(sys.bridge("GET", "/bridge-info", "", 8000).then(function (r) {
                                           var o = null;
                                           try { o = JSON.parse(String((r && (r.body || r.text)) || "{}")); } catch (e) { o = null; }
                                           return { lines: (o && o.alertProbe) || [], path: (o && o.alertProbePath) || "", boots: (o && o.boots) || [], failed: !o };
                                       }, function () { return { lines: [], path: "", boots: [], failed: true }; }), 12000, { lines: [], path: "", boots: [], failed: true }) : Promise.resolve({ lines: [], path: "", boots: [], failed: true }))]).then(function (both) {
                            var st = both[0], soundsGood = !!both[1], route = both[2];
                            var probeLog = (both[3] && both[3].lines) || [], probePath = (both[3] && both[3].path) || "";
                            var boots = (both[3] && both[3].boots) || [];
                            var al = (APL.prayerAlert && APL.prayerAlert.alarmState) ? APL.prayerAlert.alarmState() : null;
                            if (al) al.route = route;
                            /* v8.9.136: the last alert in words, so the manager can see on the TV what was playing and what came back */
                            function srcName(s) { return APL.t(s === "radio" ? "Radio" : s === "recording" ? "Recording" : s === "quran" ? "Quran" : String(s)); }
                            function alertName(k) {
                                var t = String(k || "");
                                if (t === "maghrib_ramadan") return APL.t("Maghrib (Ramadan)");
                                if (t === "task") return APL.t("Task");
                                if (t === "cannon" || t === "ramadan-cannon") return APL.t("Ramadan cannon");
                                return t ? APL.t(t.charAt(0).toUpperCase() + t.slice(1)) : "—";
                            }
                            /* v8.9.186: the lines an older viewer reads, not a developer's log. The system-alarm line now
                               answers the question the marker asks: a week of alarms is registered only on the system-alarm
                               route (js/prayer-alert.js alarmSyncSystem), so with the root daemon in charge none is
                               registered and none is needed - while on the alarm route zero registered means the alert
                               cannot fire at all, and that is a warning, not a tick. */
                            /* v8.9.317: what the last alert saw from the inside - the three raw foreground values, whether
                               the input's own app was among them, that app's own row in the screen's inventory, the keeper's
                               state, the daemon's last line and who started the launcher. Technical values stay Latin. */
                            function probeLines() {
                                var d = {};
                                try { d = JSON.parse(global.localStorage.getItem("apl.alarmDiag") || "{}") || {}; } catch (e) { d = {}; }
                                var al = d.alarms || {}, adds = d.alarmAdds || [];
                                var out = "";
                                /* v8.9.319: the screen shows what the daemon wrote; it does not read the screen itself. */
                                var pl = probeLog.length ? String(probeLog[probeLog.length - 1]) : "";
                            var probeFailed = !!(both[3] && both[3].failed);
                                /* v8.9.323: the last start the app reported, and how it thinks it was started */
                                if (boots.length) {
                                    var bl = boots[boots.length - 1], bt = "";
                                    try { bt = new Date(bl.at).toTimeString().slice(0, 8); } catch (e) {}
                                    /* v8.9.326: the kind in words, not the raw value */
                                    var kt = (APL.prayerAlert && APL.prayerAlert.bootKindText) ? APL.prayerAlert.bootKindText(bl.kind) : String(bl.kind || "?");
                                    out += APL.t("• Last launcher start: {k} at {t}", { k: kt, t: bt }) + "\n";
                                }
                                /* v8.9.335: a bridge that could not be read is a different fact from a
                                   daemon that has written nothing. Both said "no line" before. */
                                if (probeFailed) out += APL.t("• Alert probe: the daemon's log could not be read") + "\n";
                                else if (!pl) out += APL.t("• Alert probe: no line from the daemon yet") + "\n";
                                if (pl) {
                                    var t0 = "", rest = pl;
                                    var sp = pl.indexOf(" ");
                                    if (sp > 0) {
                                        rest = pl.slice(sp + 1);
                                        try {
                                            /* v8.9.325: seconds on the wire; a millisecond value is brought down, never shown wrong */
                                            var sec = Number(pl.slice(0, sp));
                                            if (sec >= 1e12) sec = Math.round(sec / 1000);
                                            t0 = new Date(sec * 1000).toTimeString().slice(0, 8);
                                        } catch (e) {}
                                    }
                                    out += APL.t("• Last alert probe (from the daemon) at {t}", { t: t0 }) + "\n  " + rest.slice(0, 200) + "\n";
                                    if (probePath) out += "  " + APL.t("read from:") + " " + String(probePath) + "\n";
                                }
                                /* v8.9.318: what the alarm list itself said - "none", a number, or "this screen does
                                   not say" - and whether the count came back after a zero. */
                                if (al.still === "unknown") out += APL.t("• Alarm list: this screen does not say which alarms are ours") + (al.why ? " (" + String(al.why) + ")" : "") + "\n";
                                else if (al.still > 0) out += APL.t("• Alarm list: {n} of our alarms are still on the screen", { n: arN(al.still) }) + "\n";
                                if (al.cameBack === true) out += APL.t("• Alarm list: the count came back after it was zero — an alarm was added again") + "\n";
                                else if (al.cameBack === "unknown") out += APL.t("• Alarm list: the count was zero and this pass could not read it — not known whether an alarm came back") + "\n";
                                /* v8.9.376 (review, رعد): the numbers that say whether an unnamed add left a hole in the
                                   week: adds that came back without an id, how many of those were read back off the screen,
                                   how many are gaps, and how many are taken as in place after the second try. */
                                if (d.unnamed || d.recovered || d.gap || d.assumed) {
                                    out += "  " + APL.t("alarm adds: unnamed {u} · read back {r} · gaps {g} · in place after two tries {a}", {
                                        u: arN(d.unnamed || 0), r: arN(d.recovered || 0), g: arN(d.gap || 0), a: arN(d.assumed || 0)
                                    }) + "\n";
                                }
                                if (al.periods && al.periods.length && al.periods.some(function (x) { return x > 0; })) out += "  " + APL.t("periods:") + " " + al.periods.join(", ") + "\n";
                                if (adds.length) {
                                    var last = adds[adds.length - 1], whenA = "";
                                    try { whenA = new Date(last.at).toTimeString().slice(0, 8); } catch (e) {}
                                    out += "  " + APL.t("last alarm added:") + " " + String(last.key || "") + " " + APL.t("by") + " " + String(last.src || "") + " " + APL.t("at") + " " + whenA + "\n";
                                }
                                return out;
                            }
                            var SEP = APL.lang === "ar" ? "، " : ", ";
                            var alarmLine = !al ? "" :
                                !al.api ? APL.t("✗ System Alarm API: not on this TV") :
                                al.off ? APL.t("• System alarms: off with the alerts") :
                                al.route === "daemon" ? (al.scheduled > 0
                                    ? APL.t("• System alarms: not needed — the root service plays the alert ({n} registered)", { n: arN(al.scheduled) })
                                    : APL.t("• System alarms: not needed — the root service plays the alert (none registered)")) :
                                al.scheduled > 0 ? APL.t("✓ System alarms: ready ({n} registered)", { n: arN(al.scheduled) }) :
                                APL.t("⚠ System alarms: available, but none is registered — no alert while another app is on the screen");
                            var msg = (st.repaired ? APL.t("Repaired: the alert keeper was restarted") + "\n" : "") +
                                      (st.keeper ? APL.t("✓ Root Alert Keeper: Running & Ready") : APL.t("✗ Root Alert Keeper: Stopped")) + "\n" +
                                      (st.supervisor ? APL.t("✓ Audio Supervisor: Connected") : APL.t("✗ Audio Supervisor: Disconnected")) + "\n" +
                                      (st.pulse ? APL.t("✓ PulseAudio Sound Socket: Present") : APL.t("✗ PulseAudio Sound Socket: Missing")) + "\n" +
                                      (soundsGood ? APL.t("✓ Alert Sound Files: Verified & Synced") : APL.t("✗ Alert Sound Files: Not on the TV yet")) + "\n" +
                                      (st.permsFix ? APL.t("The daemon file had unsafe permissions: the app rewrites it with safe ones. Run the check again.") + "\n" : "") +
                                      (alarmLine ? alarmLine + "\n" : "") +
                                      ((!st.keeper && (st.cfg ? (st.cfg.PRAYER_ALERTS === false && st.cfg.TASK_ALERTS === false) : (sys.pref("prayerAlerts") === false && sys.pref("taskAlerts") === false))) ? APL.t("Prayer alerts and task alerts are both switched off in settings, so the keeper has nothing to run.") + "\n" : "") +
                                      (al ? (al.off ? APL.t("• Alert route: off. No alert, and the launcher does not open at the prayer time")
                                                    : (al.route === "daemon" ? APL.t("• Alert route: root daemon — the alert plays in the background and the launcher stays closed")
                                                    : (al.route === "unknown" ? APL.t("• Alert route: not measured — the bridge did not answer")
                                                                    : APL.t("• Alert route: system alarm — the launcher opens at the prayer time")))) + "\n" : "") +
                                      (al && al.stored ? APL.t("• Root state: remembered as {s} · last check {w} ago", { s: al.stored.root ? APL.t("there") : APL.t("not there"), w: ageText(al.stored.at) }) + "\n" : "") +
                                      /* v8.9.374: a write the TV refused is not a stored answer, and the screen says so */
                                      (al && al.routeStoredOk === false ? APL.t("⚠ The route could not be saved on this TV, so it is only remembered until the app closes") + "\n" : "") +
                                      (al && al.last ? APL.t("Last alert: {k} · was playing: {p} · resumed after: {r}", { k: alertName(al.last.key),
                                          p: (al.last.wasPlaying && al.last.wasPlaying.length) ? al.last.wasPlaying.map(srcName).join(SEP) : APL.t("nothing"),
                                          r: (al.last.resumed && al.last.resumed.length) ? al.last.resumed.map(srcName).join(SEP) : APL.t("nothing") }) + "\n" : "") +
                                      /* v8.9.335: no status without a measurement. "Standby (24/7)" was a
                                         sentence printed whether or not anything was running; the keeper's
                                         own pid says the same thing and can be checked. */
                                      (st && st.keeper ? APL.t("• Alert engine: running (pid {p})", { p: String(st.keeper) }) + "\n" : "") +
                                      pushLines() +
                                      probeLines() +
                                      APL.t("• HDMI Audio Route: Recovers automatically on switch") +
                                      /* a system value keeps its own line: never inside an Arabic sentence */
                                      (st.why ? "\n\n" + APL.t("Why:") + "\n" + String(st.why).slice(0, 120) : "") +
                                      (al && al.lastError ? "\n\n" + APL.t("Last alarm error:") + "\n" + String(al.lastError).slice(0, 160) : "") +
                                      /* v8.9.374: the check ends with a sentence that says what is wrong and when it last worked */
                                      ((!st.keeper || route === "unknown" || (both[3] && both[3].failed))
                                          ? "\n\n" + bridgeSentence() + "\n" + APL.t("Until it answers, the prayer alert opens the launcher to play the adhan.")
                                          : "");
                            APL.alert({ title: APL.t("Alert Readiness Check"), message: msg, buttons: [{ label: APL.t("OK") }] });
                        }, function (e) { APL.toast(e.message); });
                    }
                }, global.IS_WEBOS
                    ? APL.t("Shows whether the alert sound files are on this screen and how the adhan plays on an LG TV.")
                    : APL.t("Shows if Vetro (8099), the daemon, the Pulse socket and pactl are ready for prayer and task alerts."), "info")),

                /* v8.9.122: the alarm path does not need root, so this row is not a vetro() row: one real system alarm
                   a minute from now is the only honest proof that the TV fires it at all. */
                action(APL.t("Test the Background Alarm in 60s"), function () {
                    /* v8.9.210 (LG): there is no system alarm on webOS, so the test cannot run there - say so instead of
                       scheduling nothing and reporting a failure the viewer cannot act on. */
                    if (global.IS_WEBOS) { APL.toast(APL.t("Not on this screen (LG): webOS gives an app no system alarm.")); return; }
                    if (!APL.prayerAlert || !APL.prayerAlert.alarmTest) { APL.toast(APL.t("The alarm path is not loaded")); return; }
                    APL.toast(APL.t("Scheduling a real alarm a minute from now…"), true);
                    APL.prayerAlert.alarmTest(60).then(function (r) {
                        APL.alert({ title: APL.t("Background Alarm Test"),
                            message: r.ok ? APL.t("Alarm scheduled. Open another app or an HDMI input now and wait a minute: the adhan should start by itself.")
                                          : APL.t("The alarm could not be scheduled: {w}", { w: r.why || "" }),
                            buttons: [{ label: APL.t("OK") }] });
                    }, function (e) { APL.toast((e && e.message) || APL.t("The alarm path is not loaded")); });
                }, APL.t("Schedules one real system alarm a minute from now, to prove the background alert on this TV."), "timer"),

                vetro(action(APL.t("Network exposure check"), function () {
                    APL.toast(APL.t("Checking the network address…"), true);
                    APL.sys.lanExecProbe().then(function (r) {
                        /* v8.9.377 (main): a warning without what to do about it is noise. The open line says what it
                           means and what to do, in one sentence each. */
                        /* v8.9.377 (main, after review): no claim about what can be run. "Open" means what Vetro's own
                           policy says: the plain port is available to devices that are not paired. Anything the status
                           does not say is "not measured from here", with the real check offered as an optional line. */
                        var line = r.verdict === "open" ? APL.t("⚠ Vetro's own status says the plain port is available to devices that are not paired. Turn on pairing in Vetro's settings, or close the port.")
                                 : r.verdict === "protected" ? APL.t("✓ Vetro's command port is protected: it asks for a token ({s})", { s: String(r.status || "") })
                                 : r.verdict === "closed" ? APL.t("✓ Vetro's command port does not answer from the network")
                                 : APL.t("• Not measured from here — the real check needs a command from another device on the network. ({w})", { w: String(r.why || "") });
                        APL.alert({ title: APL.t("Network exposure"), message: line, buttons: [{ label: APL.t("OK") }] });
                    }, function (e) { APL.toast((e && e.message) || APL.t("Could not check")); });
                }, APL.t("Asks this TV's own network address, with one read-only request, whether Vetro's command port answers without a pairing token. Nothing is executed."), "info")),

                /* v8.9.378 (main, 30 Dec): Vetro's shards on the diagnostic screen - read only, and the line says where
                   they are turned off. The launcher never writes them: a switch Vetro does not read is the very thing this
                   inventory removes. */
                /* v8.9.378 (main, 30 Dec): the game-mode error record is written on every failure and had no reader on
                   any screen - a record nobody reads is the same fault as a button that does nothing. One line, on the
                   screen that already exists: when it happened and what the TV said. */
                info(APL.t("Last game mode error"), function () {
                    var e = APL.sys && APL.sys.gameError ? APL.sys.gameError() : null;
                    if (!e) return APL.t("No errors recorded");
                    var when = "";
                    try { when = new Date(Number(e.at) || 0).toTimeString().slice(0, 8); } catch (e2) {}
                    /* v8.9.378 (review, رعد): the reason is shown, the path is not. A record that could carry a token, a
                       key or a device name is shown as its kind, never raw. */
                    var raw = String(e.why || e.message || e.err || "");
                    var why = /token|secret|passw|hash|key=|bearer/i.test(raw) ? APL.t("an access error (details hidden)")
                            : /(^|\s)\//.test(raw) || /\/[\w.\-]+/.test(raw) ? APL.t("a file or path error (details hidden)")
                            : raw.slice(0, 80);
                    return (when ? when + " · " : "") + why;
                }, APL.t("What the TV said the last time Game Mode could not be set. Written on the TV, read here.")),

                /* v8.9.378 (main, 30 Dec): the pairing state on the diagnostic screen, from Vetro's own answer. Read
                   only, and "could not read it" when the answer does not carry it - never a guess. */
                vetro(action(APL.t("Vetro pairing"), function () {
                    APL.toast(APL.t("Reading the pairing state…"), true);
                    APL.sys.vetroPairingState().then(function (p) {
                        /* v8.9.378 (main, from Vetro's auth.js): the mode is shown, not only on/off - "auto" with an
                           unseen TV app is an open door, and saying "off" would hide it. */
                        var line = !p || !p.known ? APL.t("• Pairing: could not read the state from Vetro")
                                 : (p.on ? APL.t("• Pairing: on") : APL.t("• Pairing: off")) +
                                   APL.t(" (mode={m}", { m: String(p.mode || "?") }) +
                                   (p.devices === null || p.devices === undefined ? "" : APL.t(", paired devices: {n}", { n: arN(p.devices) })) +
                                   ")" +
                                   (p.mode === "auto" && !p.seen ? "\n" + APL.t("⚠ auto, and the TV app has not been seen yet: the door is open until it is") : "");
                        APL.alert({ title: APL.t("Vetro pairing"), message: line, buttons: [{ label: APL.t("OK") }] });
                    }, function (e) { APL.toast((e && e.message) || APL.t("Could not check")); });
                }, APL.t("Shows whether Vetro asks for a pairing token, read only. With pairing off, any device on the same network has root on this TV."), "info")),

                vetro(action(APL.t("Vetro shards"), function () {
                    APL.toast(APL.t("Reading Vetro's shards…"), true);
                    APL.sys.vetroShards().then(function (r) {
                        var line = !r || !r.known ? APL.t("• Vetro shards: not read from here — Vetro did not answer with its list.")
                                 : r.on.length ? APL.t("• Active Vetro shards: {n} ({list})", { n: arN(r.on.length), list: r.on.join(", ") })
                                 : APL.t("• Vetro shards: none active");
                        APL.alert({ title: APL.t("Vetro shards"), message: line + "\n" + APL.t("They are turned off from Vetro's panel, not from here."),
                                    buttons: [{ label: APL.t("OK") }] });
                    }, function (e) { APL.toast((e && e.message) || APL.t("Could not check")); });
                }, APL.t("Shows which Vetro shards are running, read only. They are turned off from Vetro's panel; this launcher never changes them."), "info")),

                vetro(action(APL.t("Audio Diagnostic Report"), function () {
                    if (APL.bgAudio && APL.bgAudio.diagnostic) {
                        APL.bgAudio.diagnostic().then(function (text) {
                            APL.alert({ title: APL.t("Diagnostic Report"), message: text.slice(0, 500), buttons: [{ label: APL.t("OK") }] });
                        }, function (e) { APL.toast(e.message); });
                    }
                }, APL.t("Full report of background audio routing, GStreamer, Pulse streams and daemon log."), "info")),

                /* -------- System UI & Power Controls -------- */
                vetro(action(APL.t("Set Up the Remote Buttons"), function () { APL.overlay.setUpButtons(); },
                    APL.t("Sends Home and ⏯ to Salah Launcher in Vetro, as APL Launcher Setup does."), "remote")),

                vetro(action(APL.t("Restore Home to Smart Hub"), function () {
                    APL.alert({
                        title: APL.t("Restore Home Button"),
                        message: APL.t("Do you want to restore the Home button to Samsung's default Smart Hub?"),
                        buttons: [
                            { label: APL.t("Cancel") },
                            { label: APL.t("Restore"), destructive: true, run: function () {
                                sys.restoreHomeSmartHub().then(function () {
                                    APL.toast(APL.t("Home button restored to Smart Hub"), true);
                                }, function (e) { APL.toast(e.message); });
                            } }
                        ]
                    });
                }, APL.t("Returns Home button control back to Samsung Smart Hub if you want to use original TV menus."), "power")),

                vetro(action(APL.t("Restart System UI"), function () {
                    APL.alert({
                        title: APL.t("Restart System UI?"),
                        message: APL.t("Restarts Tizen Web engine and system viewer without a full reboot."),
                        focus: 0,
                        buttons: [
                            { label: APL.t("Cancel") },
                            { label: APL.t("Restart"), destructive: true, run: function () {
                                sys.restartSystemUI();
                            } }
                        ]
                    });
                }, APL.t("Restarts Tizen's Smart Hub and Web UI."), "power")),

                vetro(action(APL.t("Reboot TV"), function () {
                    APL.alert({
                        title: APL.t("Reboot TV?"),
                        message: APL.t("Completely restarts your television using Vetro root privileges."),
                        focus: 0,
                        buttons: [
                            { label: APL.t("Cancel") },
                            { label: APL.t("Reboot"), destructive: true, run: function () {
                                sys.rebootTV().catch(function (e) { APL.toast(e.message); });
                            } }
                        ]
                    });
                }, APL.t("Full reboot of the screen via root."), "power")),

                /* v8.7.59: the last row of this page. An info screen about Vetro itself.
                   v8.9.217 (LG): Vetro is a Samsung TV tool, so on an LG screen this row is left out - the rest of the page
                   (the alert check, the in-app adhan test, the diagnostics) stays, because those work there. */
                ...(global.IS_WEBOS ? [] : [action(APL.t("About Vetro"), function () { openVetroInfo(); },
                    APL.t("What Vetro is, what it adds to this launcher, how to make Salah Launcher the default screen, how to install it, and what to be careful about."), "info")])
            ], APL.t("Vetro root agent, TV reboot, system cache, memory optimization, background daemon, remote button mapping.")),

            /* -------- General & Privacy -------- */
            menu(APL.t("General & Privacy"), "sliders", [
                choice(APL.t("Language"), "language", [["auto", APL.t("Automatic")], ["ar", "العربية"], ["en", "English"], ["fr", "Français"]],
                    APL.t("Automatic follows the screen's language. The launcher restarts to apply it."),
                    function (v) { if (v !== language) setTimeout(function () { global.location.reload(); }, 400); }),
                choice(APL.t("Clock Format"), "clockFormat", [["12", APL.t("12-Hour Time")], ["24", APL.t("24-Hour Time")]],
                    APL.t("Time format on the Home Screen and in Control Center.")),
                choice(APL.t("Digits"), "digitStyle", [["west", APL.t("Western (1 2 3)")], ["arabic", APL.t("Arabic (١ ٢ ٣)")]],
                    APL.t("One choice for the prayer widget, the clock and the weather. Only in Arabic.")),
                choice(APL.t("Date on Home Screen"), "homeDate",
                    [["full", APL.t("Gregorian and Hijri")], ["greg", APL.t("Gregorian only")], ["off", APL.t("Off")]],
                    APL.t("The weekday and the date beside the clock on the Home Screen.")),
                choice(APL.t("Second Clock"), "secondClock",
                    APL.homeClock ? APL.homeClock.zoneOptions() : [["off", APL.t("Off")]],
                    APL.t("The time of another country, across the clock card from your own time.")),
                menu(APL.t("Performance"), "sliders", [
                    toggle(APL.t("Light Mode"), "lightMode",
                        APL.t("Fewer background jobs: no artwork search, no content cards, no heavy effects. The wallpapers, the prayer times and the radio stay.")),
                    toggle(APL.t("Auto Light Effects"), "autoPerf",
                        APL.t("Off by default. When on, if the remote feels slow, the heavy effects turn off by themselves until the next restart.")),
                    toggle("\u0648\u064a\u062f\u062c\u062a \u0627\u0644\u0635\u0644\u0627\u0629 \u0641\u064a \u0635\u0641\u062d\u0629 \u0627\u0644\u0627\u0633\u062a\u0645\u0627\u0639", "qaPrayerWidget",
                        "\u064a\u0638\u0647\u0631 \u0648\u064a\u062f\u062c\u062a \u0627\u0644\u0635\u0644\u0627\u0629 \u0627\u0644\u0643\u0627\u0645\u0644 (\u0627\u0644\u0645\u0648\u0627\u0642\u064a\u062a \u0648\u0627\u0644\u0637\u0642\u0633 \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0648\u0627\u0644\u0645\u0646\u0627\u0633\u0628\u0627\u062a) \u0623\u0633\u0641\u0644 \u0645\u0634\u063a\u0644 \u0627\u0644\u0642\u0631\u0622\u0646. \u0645\u0641\u0639\u0651\u0644 \u0627\u0641\u062a\u0631\u0627\u0636\u064a\u0627\u064b."),
                    toggle("\u0645\u0624\u0642\u062a\u0627\u062a \u062e\u0641\u064a\u0641\u0629", "liteTimers",
                        "\u0645\u0624\u0642\u062a\u0627\u062a \u0634\u0627\u0634\u0629 \u0627\u0644\u0645\u062d\u0631\u0627\u0628 \u0627\u0644\u062d\u064a\u0629 \u062a\u0639\u0645\u0644 \u0639\u0644\u0649 \u0645\u0624\u0642\u062a \u0645\u0634\u062a\u0631\u0643 \u0648\u062a\u062a\u0648\u0642\u0641 \u0648\u0642\u062a \u063a\u064a\u0627\u0628 \u0627\u0644\u0644\u0627\u0646\u0634\u0631 (\u064a\u0648\u062a\u064a\u0648\u0628 \u0623\u0648 HDMI). \u0645\u0641\u0639\u0651\u0644 \u0627\u0641\u062a\u0631\u0627\u0636\u064a\u0627\u064b. \u0644\u0627 \u064a\u0645\u0633 \u0627\u0644\u0623\u0630\u0627\u0646 \u0648\u0644\u0627 \u0627\u0644\u0631\u0627\u062f\u064a\u0648 \u0648\u0644\u0627 \u0627\u0644\u0645\u0647\u0627\u0645. \u0627\u0644\u062a\u063a\u064a\u064a\u0631 \u064a\u0633\u0631\u064a \u0639\u0646\u062f \u0641\u062a\u062d \u0627\u0644\u0634\u0627\u0634\u0629 \u0627\u0644\u0645\u0631\u0629 \u0627\u0644\u0642\u0627\u062f\u0645\u0629."),

                    /* v8.9.119: the glitch diagnosis - a summary line in the Error Log every 5 minutes, and a stamp the
                       owner presses the moment he sees the tear. Both read the same numbers: frames, DOM, heap, listeners. */
                    toggle(HT("تشخيص الجليتش (سجل)"), "diagGlitch",
                        HT("يسجّل في سجل الأخطاء كل ٥ دقايق: الفريمات اللي فاتت، أسوأ فرق بين فريمين، عدد عناصر الصفحة، الذاكرة، عدد المستمعين، وأبطأ مهمة دورية. بيسيب علامة كمان لما تدوس «سجّلت الجليتش». مقفول افتراضيًا ومش بيعمل حاجة وهو مقفول.")),
                    action(HT("سجّل الجليتش الآن"), function () {
                        try { if (APL.timers && APL.timers.mark) APL.timers.mark(); } catch (e0) {}
                        APL.toast(HT("اتسجل في سجل الأخطاء بالساعة والأرقام"), true);
                    }, HT("دوس عليه في نفس اللحظة اللي تشوف فيها التكسير، عشان تعرف هل كان في فرق فريم في نفس الثانية ولا لأ."), "clock"),                    /* v8.9.98: what the launcher keeps on the screen, the memory it uses, and a clean restart */
                    info(APL.t("Launcher Storage"), function () { return perfStorage().total; }),
                    info(APL.t("Image Cache"), function () { return perfStorage().images; }),
                    info(APL.t("Memory in Use"), function () { return perfMemory(); }),
                    action(APL.t("Clear Image Cache"), function () {
                        try { if (APL.genArt && APL.genArt.clear) APL.genArt.clear(); } catch (e0) {}
                        ["apl.onlineIcons", "apl.onlineIconsMiss", "apl.appArt.v1"].forEach(function (k) { try { global.localStorage.removeItem(k); } catch (e1) {} });
                        if (APL.toast) APL.toast(APL.t("Image cache cleared"), true);
                        try { if (APL.refreshHome) APL.refreshHome(); } catch (e2) {}
                    }, APL.t("Deletes the saved app pictures. They are made again when needed."), "trash"),
                    action(APL.t("Restart the Launcher"), function () {
                        APL.alert({ title: APL.t("Restart the Launcher"), focus: 0,
                            message: APL.t("The launcher reloads now. Radio and Quran playback stop."),
                            buttons: [{ label: APL.t("Cancel") },
                                      { label: APL.t("Restart"), run: function () { setTimeout(function () { global.location.reload(); }, 300); } }] });
                    }, APL.t("A clean reload of the launcher, for when the screen feels slow."), "sliders"),
                    toggle(APL.t("Nightly Refresh"), "softReload",
                        APL.t("Once a night, around 4 AM, the launcher reloads itself to free memory, only if the radio is stopped, no alert is due within 10 minutes and nobody has used the screen for 30 minutes.")),
                    menu("\u0645\u064a\u0632\u0627\u062a \u0627\u0644\u062a\u062d\u0633\u064a\u0646 \u0627\u0644\u062b\u0642\u064a\u0644\u0629", "sliders", [
                        toggle("\u0627\u0644\u062a\u0645\u0648\u064a\u0647 \u0648\u0627\u0644\u0632\u062c\u0627\u062c", "visualEffects", "\u062a\u0645\u0648\u064a\u0647 \u0648\u0632\u062c\u0627\u062c \u0639\u0644\u0649 \u0627\u0644\u0648\u0627\u062c\u0647\u0629. \u0623\u062d\u0644\u0649 \u0634\u0643\u0644\u064b\u0627 \u0628\u0633 \u0623\u0628\u0637\u0623."),
                        toggle("\u0632\u062c\u0627\u062c \u0648\u062d\u0631\u0643\u0629 \u0645\u062d\u0633\u0651\u0646\u0629", "richFx", "\u0632\u062c\u0627\u062c \u0645\u0645\u0648\u0651\u0647 \u0648\u062d\u0631\u0643\u0629 \u0627\u0646\u0633\u064a\u0627\u0628\u064a\u0629. \u0644\u0644\u0645\u0639\u0627\u0644\u062c\u0627\u062a \u0627\u0644\u0633\u0631\u064a\u0639\u0629 \u0628\u0633."),
                        toggle("\u062e\u0644\u0641\u064a\u0627\u062a \u062f\u064a\u0646\u0627\u0645\u064a\u0643\u064a\u0629 (\u0628\u0648\u0633\u062a\u0631\u0627\u062a)", "cleanFrameBackdrops", "\u0628\u0648\u0633\u062a\u0631 \u0644\u0644\u062a\u0637\u0628\u064a\u0642 \u0627\u0644\u0644\u064a \u0645\u0639\u0646\u062f\u0648\u0634 \u062e\u0644\u0641\u064a\u0629. \u0645\u062d\u062a\u0627\u062c \u0646\u062a."),
                        toggle("\u062d\u0631\u0643\u0629 \u0627\u0644\u062e\u0644\u0641\u064a\u0629 \u0627\u0644\u0628\u0637\u064a\u0626\u0629", "bgMotion", "\u0643\u0627\u0645\u064a\u0631\u0627 \u0628\u0637\u064a\u0626\u0629 \u0641\u0648\u0642 \u0635\u0648\u0631 \u0627\u0644\u0631\u0626\u064a\u0633\u064a\u0629. \u0628\u062a\u0634\u063a\u0651\u0644 \u0627\u0644\u0634\u0627\u0634\u0629 \u0643\u062a\u064a\u0631."),
                        toggle("\u062a\u0645\u064a\u064a\u0632 \u0627\u0644\u0639\u0646\u0635\u0631 \u0627\u0644\u0645\u062d\u062f\u062f", "focusFx", "\u062d\u0644\u0642\u0629 \u062d\u0648\u0627\u0644\u064a\u0646 \u0627\u0644\u0623\u064a\u0642\u0648\u0646\u0629 \u0627\u0644\u0645\u062d\u062f\u062f\u0629 \u0648\u062a\u0639\u062a\u064a\u0645 \u0627\u0644\u0628\u0627\u0642\u064a."),
                        toggle("\u0623\u064a\u0642\u0648\u0646\u0627\u062a \u0623\u0648\u0646\u0644\u0627\u064a\u0646", "onlineIcons", "\u0623\u064a\u0642\u0648\u0646\u0627\u062a \u062d\u0642\u064a\u0642\u064a\u0629 \u0645\u0646 \u0643\u062a\u0627\u0644\u0648\u062c \u0627\u0644\u062a\u0637\u0628\u064a\u0642\u0627\u062a. \u0645\u062d\u062a\u0627\u062c \u0646\u062a."),
                        toggle("\u0644\u0648\u0646 \u0645\u0646 \u0627\u0644\u062e\u0644\u0641\u064a\u0629", "wallTint", "\u0644\u0645\u0633\u0629 \u0644\u0648\u0646 \u062e\u0641\u064a\u0641\u0629 \u0645\u0646 \u0635\u0648\u0631\u0629 \u0627\u0644\u062e\u0644\u0641\u064a\u0629 \u0627\u0644\u0645\u062d\u0644\u064a\u0629."),
                        toggle("\u062d\u0631\u0643\u0629 \u0627\u0644\u0645\u062d\u0631\u0627\u0628 \u0627\u0644\u062d\u064a", "ambientFx", "\u062a\u062f\u0631\u0651\u062c \u0627\u0644\u0633\u0645\u0627 \u0648\u0644\u0645\u0639\u0629 \u0627\u0644\u0623\u0630\u0627\u0646 \u0627\u0644\u0645\u062a\u062d\u0631\u0643\u0629."),
                        toggle(HT("ويدجت حكم ومواعظ (٥ دقائق)"), "hekamWidget", HT("يعرض كارت حكمة أو موعظة منفصل على الشاشة الرئيسية ويتغير تلقائياً كل ٥ دقائق (أوفلاين).")),
                        choice(HT("محتوى الويدجت"), "hekamWidgetMode", [
                            ["hk", HT("حكمة بس")],
                            ["hd", HT("أحاديث بس")],
                            ["both", HT("الاتنين: الحديث تحت الحكمة")]
                        ], HT("نفس الكارت والمقاس والمكان؛ الاختيار ده بيحدد المحتوى: حكمة، حديث من رياض الصالحين، أو الاتنين مع بعض.")),
                        choice(HT("موضع ويدجت الحكمة"), "hekamPos", [
                            ["above-dock", HT("فوق التطبيقات بالمنتصف")],
                            ["top-center", HT("أعلى المنتصف")],
                            ["top-right", HT("أعلى اليمين")],
                            ["top-left", HT("أعلى اليسار")],
                            ["bottom-center", HT("أسفل المنتصف")],
                            ["bottom-right", HT("أسفل اليمين")],
                            ["bottom-left", HT("أسفل اليسار")],
                            ["inline", HT("متصل بشريط الصلاة")]
                        ], HT("موضع كارت الحكمة على الشاشة.")),
                        choice(HT("حجم ويدجت الحكمة"), "hekamScale", [
                            [100, HT("100% عادي")],
                            [125, HT("125% كبير")],
                            [150, HT("150% كبير جداً")],
                            [175, HT("175% ضخم")],
                            [200, HT("200% أقصى حجم")]
                        ], HT("حجم كارت الحكمة على الشاشة.")),
                        choice(HT("لون خط ويدجت الحكمة"), "hekamColor", [
                    ["auto", APL.lang === "ar" ? "تلقائي (يتبع لون اللانشر)" : TX("Auto (follows the launcher)")],
                            ["gold", HT("ذهبي ملكي براق")],
                            ["white", HT("أبيض ناصع كريستالي")],
                            ["sky", HT("أزرق سماوي نيون")],
                            ["galaxy", HT("موف المجرة متوهج")],
                            ["green", HT("أخضر فسفوري إسلامي")],
                            ["violetpink", HT("بنفسجي إلى وردي (تدرّج)")],
                    ["ocean", APL.lang === "ar" ? "أزرق محيطي (تدرّج)" : TX("Ocean cyan to blue (gradient)")],
                    ["sunset", APL.lang === "ar" ? "غروب برتقالي إلى وردي (تدرّج)" : TX("Sunset amber to pink (gradient)")],
                    ["aurora", APL.lang === "ar" ? "شفق تركوازي إلى بنفسجي (تدرّج)" : TX("Aurora teal to violet (gradient)")],
                    ["rosegold", APL.lang === "ar" ? "ذهبي وردي (تدرّج)" : TX("Rose gold (gradient)")],
                    ["candy", APL.lang === "ar" ? "وردي إلى سماوي (تدرّج)" : TX("Candy pink to sky (gradient)")],
                    ["fire", APL.lang === "ar" ? "نار ذهبي إلى أحمر (تدرّج)" : TX("Fire gold to red (gradient)")],
                    ["lavender", APL.lang === "ar" ? "لافندر إلى سماوي (تدرّج)" : TX("Lavender to sky (gradient)")],
                    ["cosmic", APL.lang === "ar" ? "كوني فوشيا إلى نيلي (تدرّج)" : TX("Cosmic magenta to indigo (gradient)")],
                    ["mint", APL.lang === "ar" ? "نعناع إلى سماوي (تدرّج)" : TX("Mint to aqua (gradient)")],
                    ["neon", APL.lang === "ar" ? "أخضر فسفوري نيون (تدرّج)" : TX("Neon green (gradient)")],
                    ["goldshine", APL.lang === "ar" ? "ذهبي لامع (تدرّج)" : TX("Shining gold (gradient)")],
                    ["mihrabgold", APL.lang === "ar" ? "ذهبي الميحراب (#F1D394)" : TX("Mihrab gold (#F1D394)")]
                        ], HT("اختر لون خط وتوهج نصوص ويدجت الحكمة.")),
                        action("\u0627\u0642\u0641\u0644 \u0643\u0644 \u0627\u0644\u0645\u064a\u0632\u0627\u062a \u0627\u0644\u062b\u0642\u064a\u0644\u0629", function () { ["visualEffects","richFx","cleanFrameBackdrops","bgMotion","focusFx","liveShelf","onlineIcons","wallTint","ambientFx","hekamWidget"].forEach(function (k) { APL.sys.setPref(k, false); }); APL.toast(APL.lang === "ar" ? "\u0627\u062a\u0642\u0641\u0644\u062a \u0643\u0644 \u0627\u0644\u0645\u064a\u0632\u0627\u062a \u0627\u0644\u062b\u0642\u064a\u0644\u0629" : APL.t("All heavy features turned off"), true); },
                            "\u0628\u062a\u0642\u0641\u0644 \u0643\u0644 \u0627\u0644\u0645\u064a\u0632\u0627\u062a \u0627\u0644\u0644\u064a \u0641\u0648\u0642 \u0645\u0631\u0629 \u0648\u0627\u062d\u062f\u0629.", "shield")
                    ], "\u0643\u0644 \u0645\u064a\u0632\u0629 \u0644\u0648\u062d\u062f\u0647\u0627\u060c \u0648\u0643\u0644\u0647\u0627 \u0645\u0642\u0641\u0648\u0644\u0629 \u0627\u0641\u062a\u0631\u0627\u0636\u064a\u064b\u0627."),
                    menu(APL.lang === "ar" ? "إشعارات الكاميرا" : TX("Camera notifications"), "shield", [
                        toggleFn(APL.lang === "ar" ? "إشعارات الكاميرا" : TX("Camera notifications"),
                            function () {
                                var v = sys.pref("ezvizOn");
                                return (v === undefined || v === null || v === "") ? true : !!v;
                            },
                            function (on) { sys.setPref("ezvizOn", !!on); },
                            APL.lang === "ar" ? "عند وصول إشعار حركة من كاميرا EZVIZ على الموبايل يظهر إشعار صغير أعلى يمين الشاشة فوق أي تطبيق، من دون فتح أي تطبيق. مفعّل افتراضيًا، ومايشتغلش غير لما يكون فيه موبايل مقترن." : TX("When the EZVIZ app on the phone reports motion, a small notification appears top right over whatever is on screen, without opening anything. On by default, and idle until a phone is paired.")),
                        choice(APL.lang === "ar" ? "مدة عرض الإشعار" : TX("Display duration"), "ezvizHide", [
                            [10, APL.lang === "ar" ? "١٠ ثوانٍ" : TX("10 seconds")],
                            [15, APL.lang === "ar" ? "١٥ ثانية" : TX("15 seconds")],
                            [20, APL.lang === "ar" ? "٢٠ ثانية" : TX("20 seconds")],
                            [30, APL.lang === "ar" ? "٣٠ ثانية" : TX("30 seconds")]
                        ], APL.lang === "ar" ? "المدة التي يبقى فيها الإشعار على الشاشة." : TX("How long the notification stays on screen.")),
                        /* The two windows are different things and both stay:
                           - "merging": a short window (seconds) where a burst becomes ONE card that
                             says how many others came with it ("(+3)"). It never loses a motion
                             silently; it folds it into the next card's count.
                           - "the gap": minutes. A motion inside it is DROPPED - not counted, not shown
                             late - and the first motion after it is the one that shows.
                           Keeping them as one setting would have changed the meaning of a row the
                           owner already uses, so they are two rows with two explanations. */
                        /* v8.9.336: the smallest gap is 5 minutes and the longest merge window is 2,
                           so the two can never both apply. With a gap on, the merge row is not shown
                           at all and one line says why - the code still accepts both values, but the
                           screen never presents a pair that cannot work together. */
                        ((parseInt(sys.pref("ezvizGap"), 10) || 0) > 0
                            ? info(APL.lang === "ar" ? "الفاصل شغال — دمج الإشعارات مش بيتطبق" : TX("Gap is on - notification merging does not apply"),
                                   function () { return APL.lang === "ar" ? "مش بيتطبق" : TX("Not applied"); },
                                   APL.lang === "ar" ? "لما «الفاصل بين الإشعارات» يكون أي مدة، الحركة جوّه الفاصل بتتلغي خالص، فمفيش دمج أصلاً. اختار «بدون فاصل» لو عايز الدمج يرجع." : TX("While a gap is set, a motion inside it is dropped outright, so there is nothing to merge. Choose \"No gap\" to bring merging back."))
                            : choice(APL.lang === "ar" ? "دمج الإشعارات المتقاربة" : TX("Merge close notifications"), "ezvizCool", [
                                [15, APL.lang === "ar" ? "١٥ ثانية" : TX("15 seconds")],
                                [30, APL.lang === "ar" ? "٣٠ ثانية" : TX("30 seconds")],
                                [60, APL.lang === "ar" ? "دقيقة واحدة" : TX("1 minute")],
                                [120, APL.lang === "ar" ? "دقيقتان" : TX("2 minutes")]
                            ], APL.lang === "ar" ? "خلال هذه الفترة تُدمج الإشعارات: يظهر الأخير ومعه عدد الإشعارات الأخرى، فمفيش حركة بتضيع." : TX("Inside this window notifications are merged: the latest one is shown with a count of the rest, so no motion is lost."))),
                        choice(APL.lang === "ar" ? "الفاصل بين الإشعارات" : TX("Gap between notifications"), "ezvizGap", [
                            [0, APL.lang === "ar" ? "بدون فاصل" : TX("No gap")],
                            [5, APL.lang === "ar" ? "٥ دقائق" : TX("5 minutes")],
                            [10, APL.lang === "ar" ? "١٠ دقائق" : TX("10 minutes")],
                            [15, APL.lang === "ar" ? "١٥ دقيقة" : TX("15 minutes")],
                            [20, APL.lang === "ar" ? "٢٠ دقيقة" : TX("20 minutes")],
                            [30, APL.lang === "ar" ? "٣٠ دقيقة" : TX("30 minutes")]
                        ], APL.lang === "ar" ? "أي حركة جوه الفاصل بتتلغي ومابتظهرش متأخرة، وأول حركة بعده هي اللي بتظهر. الإعداد لكل الكاميرات، ولو الفاصل خلص والإشعار لسه على الشاشة الجديد يظهر عادي. الفاصل بيلغي الدمج: طول ما الفاصل مش «بدون فاصل» مفيش عدّاد +N خالص." : TX("A motion inside the gap is dropped, never shown late; the first one after it is the one that shows. One setting for every camera, and a card that is still on screen does not block the next one. The gap cancels merging: while a gap is set there is no (+N) count at all.")),
                        toggle(APL.lang === "ar" ? "اهتزاز الموبايل" : TX("Phone vibration"), "ezvizVib",
                            APL.lang === "ar" ? "اهتزاز الموبايل عند وصول الإشعار، إذا كان يدعمه. معطّل افتراضيًا." : TX("The phone vibrates with the notification when it is supported. Off by default.")),
                        choice(APL.lang === "ar" ? "طريقة الصورة" : TX("Picture method"), "ezvizImgMode",
                            [["path", APL.lang === "ar" ? "مسار الملف" : TX("File path")],
                             ["inline", APL.lang === "ar" ? "مضمّنة في الإشعار" : TX("Inside the notification")],
                             ["native", APL.lang === "ar" ? "مسار مباشر" : TX("Plain path")]],
                            APL.lang === "ar" ? "لو الصورة مش ظاهرة في الكارت: جرّب الثلاثة بالترتيب — مسار الملف، ثم مضمّنة، ثم مسار مباشر. اللي تظهر بيه سيبها عليه." : TX("If the picture does not appear in the card, try the three in order: the file path, then inside the notification, then a plain path. Leave it on the one that shows.")),
                        toggle(APL.lang === "ar" ? "لقطة الكاميرا" : TX("Camera snapshot"), "ezvizImg",
                            APL.lang === "ar" ? "تظهر لقطة الكاميرا داخل الإشعار كصورة صغيرة. معطّلة افتراضيًا، وتُحذف اللقطة بعد اختفاء الإشعار." : TX("The camera's snapshot appears inside the notification as a small picture. Off by default; the picture is deleted when the notification goes.")),
                        ezAction(APL.lang === "ar" ? "كود الاقتران" : TX("Pairing code"), "pair",
                            APL.lang === "ar" ? "يعرض كودًا من ستة أرقام صالحًا لخمس دقائق، وعنوان التلفزيون على الشبكة. يُدخل الكود في الموبايل مرة واحدة." : TX("Shows a 6-digit code valid for five minutes and the TV's address. The code is typed on the phone once."),
                            function () {
                                /* Once a phone is paired the row says so instead of asking for a
                                   press: the code is spent and off the screen (his request). */
                                var s = "";
                                try { s = (APL.ezviz && APL.ezviz.pairedText) ? APL.ezviz.pairedText() : ""; } catch (e) { s = ""; }
                                return s || (APL.lang === "ar" ? "اضغط" : TX("Press OK"));
                            }),
                        ezAction(APL.lang === "ar" ? "حالة الاتصال" : TX("Connection status"), "showStatus",
                            APL.lang === "ar" ? "هل مستقبِل الإشعارات يعمل وعلى أي منفذ، وعدد الموبايلات المقترنة، وعدد الإشعارات التي ظهرت، وآخر نتيجة." : TX("Whether the notification receiver is listening and on which port, how many phones are paired, how many notifications were shown, and the last result."),
                            function () {
                                var s = "";
                                try { s = (APL.ezviz && APL.ezviz.stateText) ? APL.ezviz.stateText() : ""; } catch (e) { s = ""; }
                                return s || (APL.lang === "ar" ? "اضغط للفحص" : TX("Press to check"));
                            }),
                        ezAction(APL.lang === "ar" ? "اختبار قناة الروت" : TX("Root channel test"), "channelTest",
                            APL.lang === "ar" ? "أمر واحد بسيط (id) بمهلة ٣٠ ثانية على كل طريق: القناة المباشرة، والجسر، والصفحة. بيقول إذا كان أي طريق بيشغّل أمر على الشاشة." : TX("One simple command (id) with a 30-second limit on every route: the direct channel, the bridge, and the page. It says whether any route can run a command on this screen."),
                            APL.lang === "ar" ? "اضغط" : TX("Press OK")),
                        ezAction(APL.lang === "ar" ? "آخر الإشعارات الواصلة" : TX("Notifications received"), "recent",
                            APL.lang === "ar" ? "آخر ٥ إشعارات وصلت من الموبايل: الوقت، والكاميرا، وطول النص، ونوع الصورة وحجمها، ونتيجة تحميلها لو كانت رابط، ونتيجة الكارت، وليه طلع فاضي." : TX("The last five notifications from the phone: time, camera, text length, picture kind and size, the link's answer when there was one, the card's result, and why it came up empty."),
                            function () { return (APL.ezviz && APL.ezviz.recentText) ? APL.ezviz.recentText() : (APL.lang === "ar" ? "اضغط" : TX("Press OK")); }),
                        choice(APL.lang === "ar" ? "عرض الكارت التجريبي" : TX("Test card width"), "ezvizTestW", [
                            [640, "640"],
                            [1280, "1280"],
                            [1920, "1920"],
                            [2560, "2560"]
                        ], APL.lang === "ar" ? "عرض الصورة اللي الكارت التجريبي بيبعتها. دوس الأربعة وصوّر الشاشة، ونعرف إذا الكارت بيكبر مع المحتوى." : TX("The width of the picture the test card sends. Try all four and photograph the screen: that answers whether the card grows with the content.")),
                        ezAction(APL.lang === "ar" ? "كارت تجريبي (بدون موبايل)" : TX("Test card (no phone)"), "testCard",
                            APL.lang === "ar" ? "يبعت كارت من الشاشة نفسها بنفس مسار إشعار الكاميرا بالظبط، ولو فيه صورة محفوظة بيستخدمها. الفاصل مايمنعوش، واللوج بيسجل إنه تجريبي." : TX("Posts a card from this screen through exactly the same path a camera alert takes, and uses the saved picture when there is one. The gap never blocks it, and the log says it was a test."),
                            APL.lang === "ar" ? "اضغط" : TX("Press OK")),
                        ezAction(APL.lang === "ar" ? "إلغاء كل الموبايلات المقترنة" : TX("Unpair every phone"), "unpairAll",
                            APL.lang === "ar" ? "بيمسح كل التوكنات المحفوظة، فأي موبايل مقترن لازم يقترن من جديد بكود جديد." : TX("Clears every saved token, so a paired phone has to pair again with a new code."),
                            APL.lang === "ar" ? "اضغط" : TX("Press OK")),
                        ezAction(APL.lang === "ar" ? "تشخيص الجسر" : TX("Bridge diagnostics"), "diagnose",
                            APL.lang === "ar" ? "ثلاث حاجات: هل خدمة الجسر مثبتة، وهل تقوم، وهل بورت الاتصال يفتح — ومع كل واحدة سببها لو فشلت." : TX("Three things: whether the bridge service is installed, whether it starts, and whether its port opens - each with its reason when it fails."),
                            APL.lang === "ar" ? "اضغط" : TX("Press OK"))
                    ], APL.lang === "ar" ? "إشعار صغير فوق أي تطبيق عند وصول إشعار حركة من كاميرا EZVIZ على الموبايل. الشبكة المحلية فقط، ومفعّل افتراضيًا، ومايشتغلش غير لما يكون فيه موبايل مقترن." : TX("A small notification over any app when the EZVIZ app on the phone reports motion. Home network only, on by default, and idle until a phone is paired.")),
                    action(APL.lang === "ar" ? "إرسال إشعار تجريبي" : TX("Send a test notification"), ezRow("test"),
                        APL.lang === "ar" ? "يرسل إشعارًا تجريبيًا واحدًا ويخبرك بنتيجة الإرسال. جرّبه واللانشر مفتوح، ثم جرّبه ويوتيوب يعمل." : TX("Sends one test notification and reports the result. Try it here, then again with YouTube playing."), "info"),
                                                            action(APL.t("Error Log"), function () { if (APL.errorLog) APL.errorLog.show(); },
                        APL.t("The last errors of the launcher and of the bridge, with the time."), "info"),
                    action(APL.t("What's New"), function () { if (APL.whatsNew) APL.whatsNew.show(); },
                        APL.t("What changed in this version."), "info"),
                    action(APL.t("TV Check"), function () { if (APL.tvCheck) APL.tvCheck.show(); },
                        APL.t("One screen that checks the launcher on the TV: OK, needs attention, or not working, with a short reason. Can be saved to a USB stick."), "info"),
                    action("آخر نسخة شغالة", function () { if (APL.safeRestore) APL.safeRestore.panel(); },
                        "نسخة احتياطية من اللانشر على التلفزيون، والرجوع ليها لو النسخة الجديدة وقفت في التشغيل.", "info"),
                    action(APL.t("Clear Error Log"), function () { if (APL.errorLog) APL.errorLog.clear(); },
                        APL.t("Empties the launcher's error list."), "info"),
                    info("\u0648\u0642\u062a \u062a\u0634\u063a\u064a\u0644 \u0627\u0644\u0644\u0627\u0646\u0634\u0631", function () {
                        var bl = [], i, a = 0, b = 0, last;
                        try { bl = JSON.parse(window.localStorage.getItem("apl.bootlog") || "[]"); } catch (e) { bl = []; }
                        if (!bl.length) return "\u0644\u0645 \u064a\u064f\u0633\u062c\u064e\u0651\u0644 \u0628\u0639\u062f: \u064a\u064f\u0633\u062c\u064e\u0651\u0644 \u0641\u064a \u0627\u0644\u062a\u0634\u063a\u064a\u0644 \u0627\u0644\u062a\u0627\u0644\u064a";
                        function sec(ms) { return (Math.round(ms / 100) / 10).toFixed(1) + (APL.lang === "ar" ? " \u062b" : " s"); }
                        for (i = 0; i < bl.length; i++) { a += bl[i].load || 0; b += bl[i].ready || 0; }
                        last = bl[bl.length - 1];
                        if (APL.lang !== "ar") return "Last time: load " + sec(last.load) + " | ready " + sec(last.ready) + "  -  Average (" + bl.length + "): load " + sec(a / bl.length) + " | ready " + sec(b / bl.length);
                        return "\u0622\u062e\u0631 \u0645\u0631\u0629: \u062a\u062d\u0645\u064a\u0644 " + sec(last.load) + " | \u062c\u0627\u0647\u0632\u064a\u0629 " + sec(last.ready) + "  -  \u0627\u0644\u0645\u062a\u0648\u0633\u0637 (" + bl.length + "): \u062a\u062d\u0645\u064a\u0644 " + sec(a / bl.length) + " | \u062c\u0627\u0647\u0632\u064a\u0629 " + sec(b / bl.length);
                    }, "\u062a\u062d\u0645\u064a\u0644 = \u0648\u0635\u0648\u0644 \u0643\u0648\u062f \u0627\u0644\u0644\u0627\u0646\u0634\u0631\u060c \u062c\u0627\u0647\u0632\u064a\u0629 = \u0638\u0647\u0648\u0631 \u0627\u0644\u0634\u0627\u0634\u0629 \u0627\u0644\u0631\u0626\u064a\u0633\u064a\u0629. \u0623\u0631\u0642\u0627\u0645 \u0622\u062e\u0631 5 \u062a\u0634\u063a\u064a\u0644\u0627\u062a \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u062a\u0644\u0641\u0632\u064a\u0648\u0646\u060c \u0644\u0644\u0645\u0642\u0627\u0631\u0646\u0629 \u0642\u0628\u0644 \u0623\u064a \u062a\u0639\u062f\u064a\u0644 \u0648\u0628\u0639\u062f\u0647."),
                    info(APL.t("Last start type"), function () {
                        var bl = [], l, ar = APL.lang === "ar";
                        try { bl = JSON.parse(window.localStorage.getItem("apl.bootlog") || "[]"); } catch (e) { bl = []; }
                        l = bl[bl.length - 1];
                        if (!l || l.gap === undefined) return ar ? "\u0644\u0645 \u064a\u064f\u0633\u062c\u064e\u0651\u0644 \u0628\u0639\u062f" : "Not recorded yet";
                        return (ar ? "\u0627\u0644\u0641\u062c\u0648\u0629 \u0645\u0646\u0630 \u0622\u062e\u0631 \u0646\u0628\u0636\u0629: " : "Gap since last heartbeat: ") + (l.gap < 0 ? "-" : l.gap + (ar ? " \u062b" : " s")) +
                            (ar ? " | \u0643\u0627\u0646 \u0645\u062e\u0641\u064a\u0627\u064b: " : " | was hidden: ") + (l.hid ? (ar ? "\u0646\u0639\u0645" : "yes") : (ar ? "\u0644\u0627" : "no")) +
                            (ar ? " | \u0627\u0644\u0646\u0648\u0639: " : " | type: ") + (l.nav === 1 ? "reload" : l.nav === 0 ? "navigate" : "?");
                    }, APL.t("Tells a reload of the page from a cold start of the app after the system closed it.")),
                    choice(APL.lang === "ar" ? "تشخيص: ويدجت صفحة الاستماع" : TX("Diagnostic: Listening-Page Widget"), "qaDebug", [
                        ["off", APL.lang === "ar" ? "إيقاف (الافتراضي)" : TX("Off (default)")],
                        ["outline", APL.lang === "ar" ? "رسم حدود كل عنصر داخل الويدجت (أحمر)" : TX("Outline every element in the widget (red)")],
                        ["nofilter", APL.lang === "ar" ? "إلغاء الظلال والفلاتر داخل الويدجت" : TX("Remove shadows and filters in the widget")],
                        ["plaintext", APL.lang === "ar" ? "نص أبيض عادي (من غير تدرج لون)" : TX("Plain white text (no colour gradient)")],
                        ["noocc", APL.lang === "ar" ? "إخفاء صف المناسبات السفلي" : TX("Hide the lower occasions row")],
                        ["nobdf", APL.lang === "ar" ? "إلغاء التمويه الخلفي (backdrop) داخل الويدجت" : TX("Backdrop blur off in the widget")],
                        ["noradius", APL.lang === "ar" ? "إلغاء الزوايا المدوّرة والقص" : TX("No rounded corners / clipping")],
                        ["nolayer", APL.lang === "ar" ? "إلغاء طبقات التسريع (will-change/transform)" : TX("No layer promotion (will-change/transform)")],
                        ["up10", APL.lang === "ar" ? "رفع الويدجت 10 بكسل" : TX("Move the widget up 10px")],
                        ["noscale", APL.lang === "ar" ? "إلغاء تصغير الويدجت (بدون scale)" : TX("No widget down-scale")]],
                        APL.lang === "ar" ? "للبحث عن الخط الأسود تحت ويدجت الاستماع: جرّب خيار خيار وشوف أنهي واحد بيخفّيه. لا يغيّر أي حاجة تانية." : TX("To find the dark line under the listening-page widget: try one option at a time and see which one removes it. Changes nothing else.")),
                    info(APL.t("Note"), function () { return APL.t("Light Mode was not measured on a television: no figure is claimed for it."); })
                ], APL.t("Fewer background jobs.")),
                n("homeApp", APL.t("Start on Salah Launcher"), APL.t("The screen opens Salah Launcher at power-on, about a second after the picture, instead of the TV input. Off: the screen starts as before."), ON_OFF),
                vetro(toggle(APL.t("Close Apps at Start-Up"), "bootCleanup", APL.t("Once per full power-on, closes what the system opens on its own: Netflix, TV Plus, Disney+, Samsung Internet, Art Mode, the pieces of the Samsung home screen and the blocked services. Frees about 350 MB."))),
                menu(APL.t("Power and Energy Saving"), "leaf", [
                    n("ecoSensor", APL.t("Brightness Optimization"), APL.t("Lowers the brightness in a dark room."), ON_OFF),
                    n("energy", APL.t("Power Saving Mode"), APL.t("Reduces power consumption."), ON_OFF)
                ], APL.t("Brightness and power consumption.")),
                menu(APL.t("Accessibility"), "access", [
                    action(APL.t("Elderly Mode"), function () { applyElderlyPreset(); },
                        APL.t("Turns on Large Text, High Contrast and Reduce Motion together."), "access"),
                    toggle(APL.t("Reduce Motion"), "reduceMotion", APL.t("Removes the launcher's zooms and fades.")),
                    /* v8.9.108 (audit A14): the Hijri date can start at Maghrib, as many printed calendars do. */
                    toggle(APL.t("Hijri date changes at Maghrib"), "hijriAtMaghrib", APL.t("Off: the date changes at midnight. On: it moves to the next Hijri day after today's Maghrib.")),
                    /* v8.9.108 (audit B65): three levels on one setting instead of an on/off switch. */
                    choice(APL.t("Large Text"), "fontScale", [["100", APL.t("Normal 100%")], ["125", APL.t("Large 125%")], ["150", APL.t("Largest 150%")]],
                        APL.t("Bigger rows in Settings and bigger prayer times."), function () { APL.sys.setPref("bigText", String(APL.sys.pref("fontScale")) !== "100"); }),
                    toggle(APL.t("High Contrast"), "highContrast", APL.t("Darker panels and clearer outlines in Settings.")),
                    toggle("\u0627\u0644\u0631\u0627\u062f\u064a\u0648 \u0641\u064a \u0627\u0644\u062e\u0644\u0641\u064a\u0629", "radioBackground", "\u0627\u0644\u0631\u0627\u062f\u064a\u0648 \u064a\u0643\u0645\u0651\u0644 \u0644\u0645\u0627 \u062a\u0641\u062a\u062d HDMI \u0623\u0648 \u062a\u0637\u0628\u064a\u0642 \u062a\u0627\u0646\u064a (\u0644\u0648 \u0627\u062a\u0642\u0637\u0639 \u0647\u064a\u0631\u062c\u0639 \u0644\u0648\u062d\u062f\u0647). \u0644\u0648 \u0645\u0634 \u0634\u063a\u0627\u0644 \u0639\u0644\u0649 \u0634\u0627\u0634\u062a\u0643 \u0627\u0642\u0641\u0644\u0647."),
                    toggle("استماع تلاوة القرآن في الخلفية", "quran_bg_playback", "استمرار تشغيل تلاوة القرآن الكريم عند الخروج من اللانشر أو فتح تطبيقات أخرى (يتطلب دعم الشاشة)."),
                    toggle("\u0644\u0648\u0646 \u0645\u0646 \u0627\u0644\u062e\u0644\u0641\u064a\u0629", "wallTint", "\u0628\u064a\u0637\u0644\u0651\u0639 \u0644\u0645\u0633\u0629 \u0644\u0648\u0646 \u062e\u0641\u064a\u0641\u0629 \u0645\u0646 \u0635\u0648\u0631\u0629 \u0627\u0644\u062e\u0644\u0641\u064a\u0629 \u0627\u0644\u0645\u062d\u0644\u064a\u0629 \u0639\u0644\u0649 \u0627\u0644\u0634\u0627\u0634\u0629 \u0627\u0644\u0631\u0626\u064a\u0633\u064a\u0629."),
                    action("\u0642\u064A\u0648\u062F \u0648\u0636\u0639 \u0627\u0644\u0637\u0641\u0644", function () { if (APL.kidLimits) APL.kidLimits.show(); },
                        /* v8.9.108 (review 1): the parent must read the limit of this lock before trusting it: the
                           Samsung keys stay outside the launcher, so Home and Source leave the child profile. */
                        "\u062A\u0637\u0628\u064A\u0642\u0627\u062A \u0645\u0633\u0645\u0648\u062D\u0629\u060C \u062D\u062F \u064A\u0648\u0645\u064A\u060C \u0642\u0641\u0644 \u0627\u0644\u0635\u0644\u0627\u0629 \u0648\u0627\u0644\u0646\u0648\u0645. \u0644\u0644\u0643\u0628\u0627\u0631 \u0641\u0642\u0637. \u062A\u0646\u0628\u064A\u0647: \u0623\u0632\u0631\u0627\u0631 \u0633\u0627\u0645\u0633\u0648\u0646\u062C (Home / Source) \u0645\u0634 \u0645\u062A\u0642\u0641\u0644\u0629.", "shield")
                ], APL.t("Launcher animations.")),
                menu(APL.t("Samsung Services"), "shield", [
                    vetro(action(APL.t("Block All"), function () { APL.services.cutAll(); },
                        APL.t("Stops the Samsung services below from starting. They go away at the screen's next full restart. Nothing is uninstalled."), "shield")),
                    vetro(action(APL.t("Restore All"), function () { APL.services.restoreAll(); },
                        APL.t("Brings back what was blocked here, at the screen's next start-up."), "shield"))
                ].concat(APL.services.groups.map(function (g) {
                    return { type: "service", label: g.label, group: g, desc: g.desc };
                })), APL.t("Stops what the launcher no longer needs from starting.")),
                { type: "samsung", label: APL.t("Samsung Settings"), desc: APL.t("For what the screen keeps for its own menus: changing Wi-Fi, time, language, Samsung account, parental controls, privacy.") }
            ], APL.t("Clock, start-up, energy, accessibility, Samsung Settings.")),

            /* -------- Support -------- */
            menu(APL.t("Support"), "info", [
                menu(APL.t("Launcher Update"), "update", [
                    info(APL.t("Version"), function () {
                        var u = APL.updater;
                        return u ? (u.fromBundle() ? APL.t("{v} (auto-update)", { v: u.running() }) : u.running()) : sys.version;
                    }, APL.t("The version running. “auto-update”: downloaded on its own from GitHub.")),
                    toggle(APL.t("Automatic updates"), "autoUpdate",
                        APL.t("The launcher checks GitHub once every 24 hours and tells you when a new version is out. It never installs on its own.")),
                    info(APL.t("Latest on GitHub"), function () {
                        var u = APL.updater, v = u && u.latest ? u.latest() : "";
                        return v || "-";
                    }, APL.t("Updates come from the Salah Launcher repository on GitHub: abdok30303-coder/apl-plus-musalla.")),
                    action(APL.t("Check for Update"), function () { if (APL.updater) APL.updater.check(true); },
                        APL.t("Checks right away for a new version."), "update"),
                    action(APL.t("Install Update"), function () { if (APL.updater) APL.updater.install(); },
                        APL.t("Downloads the newest version from GitHub and installs it here, then restarts the launcher."), "update"),
                    /* 28 Dec 2026: the update that runs on the TV itself. TV-Store is the only thing on a non-root TV
                       that can install a package: it holds the signing key and the TV's own installer door. */
                    action(APL.t("Update from TV-Store"), function () { if (APL.updater) APL.updater.storeOrPage(); },
                        APL.t("Opens Apps2Samsung's TV-Store on the launcher's own page: press OK there and the TV installs the update itself, with the same certificate, so the settings stay."), "update"),
                    info(APL.t("Last install result"), function () {
                        var u = APL.updater, r = u && u.report ? u.report() : "";
                        return r || "-";
                    }, APL.t("What happened the last time Install Update ran: the step and the reason if it failed."))
                ], APL.t("Automatic updates from GitHub.")),
                action(APL.t("Support Salah Launcher"), function () {
                    var page = (window.APL_SITE && window.APL_SITE.support && window.APL_SITE.support.url) || "", qr = document.createElement("div");
                    if (!page) { APL.toast(APL.t("Support link is not set")); return; }
                    qr.className = "aplalert__qr";
                    if (APL.qr) qr.appendChild(APL.qr.canvas(page, 360));
                    var url = document.createElement("div");
                    url.className = "aplalert__qrurl";
                    url.textContent = page.replace(/^(?:https?:\/\/|mailto:)/i, "");   /* a mailto: address is shown bare, without the scheme */
                    qr.appendChild(url);
                    APL.alert({ title: APL.t("Support Salah Launcher"), message: APL.t("Scan the code with your phone's camera. Thank you!"),
                                node: qr, buttons: [{ label: APL.t("OK") }] });
                }, APL.t("Salah Launcher is free and open source. If it is useful to you, you can support its development: OK shows a code to scan with your phone."), "heart"),
                /* v8.9.120: the support address, big, with a code the phone scans to write the mail. */
                action(APL.t("Contact Support"), function () { if (APL.supportPage) APL.supportPage.open(); },
                    APL.t("The support address in large letters, and a code your phone scans to open the mail app ready to write."), "info"),
                menu(APL.t("About This Screen"), "info", [
                    info(APL.t("Name"), function () { return sys.product().name; }),
                    info(APL.t("Model"), function () { return sys.product().model; }),
                    info(APL.t("Software Version"), function () { return sys.product().firmware; }),
                    info(APL.t("Tizen Version"), function () { return sys.product().tizen; }),
                    info(APL.t("Resolution"), sys.display),
                    info(APL.t("Storage"), sys.storage),
                    info(APL.t("IP Address"), function () { return sys.network().ip; }),
                    info(APL.t("Link to Vetro"), function () { return sys.vetroLink(); },
                        APL.t("How the launcher talks to Vetro. Through the bridge it reads the screen's settings; without it, orders still go out but the settings show Unavailable.")),
                    /* v8.9.137: the last input switch in the screen's own words: what was asked for, which route opened
                       it, and what the TV said it was showing. Read-only; it is how a screen that does not switch says why. */
                    /* v8.9.268: PASS or FAIL for the adhan card's way back, per kind of source, kept on the TV */
                    action(APL.t("Adhan Return Log"), function () {
                        var L = (sys.backLog ? sys.backLog() : []);
                        APL.alert({
                            title: APL.t("Adhan Return Log"),
                            message: L.length ? L.join("\n") : APL.t("No adhan has tried to go back to a source since this version was installed."),
                            buttons: [{ label: APL.t("OK") }]
                        });
                    }, APL.t("The last five times the adhan card tried to go back to what was on screen: PASS when the screen took it, FAIL when it gave up after twenty seconds."), "info"),
                    action(APL.t("HDMI Switch Record"), function () {
                        var rec = (sys.hdmiRecord ? sys.hdmiRecord() : null);
                        if (!rec) {
                            APL.alert({ title: APL.t("HDMI Switch Record"),
                                message: APL.t("No input switch has been tried since this version was installed."),
                                buttons: [{ label: APL.t("OK") }] });
                            return;
                        }
                        var L = [APL.t("Input asked for: {n}", { n: rec.input || "?" }),
                                 APL.t("Last step: {s}", { s: rec.stage || "?" }),
                                 rec.route ? APL.t("Opened by: {r}", { r: rec.route }) : APL.t("No route opened it")];
                        (rec.steps || []).slice(-8).forEach(function (x) {
                            var info = x.info || {}, more = [];
                            if (info.error) more.push("error: " + String(info.error).slice(0, 90));
                            if (info.now) more.push("tv: " + info.now);
                            if (info.hidden !== undefined) more.push("hidden: " + info.hidden);
                            if (info.why) more.push(String(info.why).slice(0, 60));
                            L.push(new Date(x.at).toTimeString().slice(0, 8) + "  " + x.stage + (more.length ? "  (" + more.join(", ") + ")" : ""));
                        });
                        APL.alert({ title: APL.t("HDMI Switch Record"), message: L.join("\n"), buttons: [{ label: APL.t("OK") }] });
                    }, APL.t("What the launcher asked the screen for, which route opened the input, and what the screen said it was showing. Read-only; the last twelve steps of the last switch."), "info"),
                    /* v8.9.267: the HDMI picture recording is gone. Tizen's TVWindow API has no capture and no
                       recording call (getAvailableWindows/setSource/getSource/show/hide/getRect only), captureScreen
                       is a partner/B2B still image, and HDCP blocks any programmatic grab. A button that cannot work
                       is worse than no button: the two rows and their screen are removed, not hidden. */
                    info("Salah Launcher", function () { return APL.t("Version {v}", { v: sys.version }); }, APL.t("Based on APL Launcher by Knikt (Gero Corp.)")), 
                    info(APL.t("Sources"), function () { return "TMDB, YouTube, App Store, Apple Music"; },
                        APL.t("Movies and shows: This product uses the TMDB API but is not endorsed or certified by TMDB."))
                ], APL.t("Model, software and storage."))
            ], APL.t("Launcher updates, about.")),

            action(APL.t("Sources"), function () { APL.openSources(); },
                APL.t("Connected devices: HDMI, TV Access, SmartThings, Emby…"), "source"),
            action(APL.t("Sleep Now"), function () { sys.sleepNow().catch(function (e) { APL.toast(e.message); }); },
                APL.t("Turns off the screen."), "moon")

        ], APL.t("All the screen's settings, the Apple TV way."));
    }

    /* v8.9.108 (audit B19): one switch for the three settings an older viewer needs together. */
    function applyElderlyPreset() {
        try {
            APL.sys.setPref("bigText", true);
            APL.sys.setPref("fontScale", "125");
            APL.sys.setPref("highContrast", true);
            APL.sys.setPref("reduceMotion", true);
            APL.toast(APL.t("Elderly Mode: large text, high contrast, less motion"), true);
        } catch (e) {}
    }
    APL.settingsTree = build;
    APL.settingsTree.applyElderlyPreset = applyElderlyPreset;
})(window);
