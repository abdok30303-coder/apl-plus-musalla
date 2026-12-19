/* hikam.js - the Wisdom & Sermons reading window (lazy-loaded from the Prayer page, "حكم ومواعظ").
   It is the tasbih window's sibling: the same frame and the same remote-only keys, but a page to READ instead of beads to count.
   The text is the offline Kalem Tayeb library (data/hekam/, 35,218 wisdoms, already used by the Home Screen widget and the
   Prayer page reader). Nothing is written here: every wisdom shown is a record of that library, with its own source line.
   Source line: the wisdom's own reference when the library has one; otherwise the name of the library section it comes from
   (the section is named after the book or the author), shown as "From: <section>" so it is never mistaken for a page reference.
   Remote only: OK / Right = next wisdom, Left = previous, Up / Down = previous / next section group, Back = leave.
   Offline: nothing is fetched from the network; a section file is read from the package when a group is opened. */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;
    function TX(s) { return APL.tx ? APL.tx(s) : s; }
    function ar() { return APL.lang === "ar"; }
    function T(a, e) { return ar() ? a : TX(e); }
    function dg(x) { return APL.digits ? APL.digits(String(x)) : String(x); }
    function el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }

    var KEY = "apl.hikam.v1", MAXLEN = 450;

    /* The groups: twelve themed ones, then one tile for each remaining section that has text. secs = ids in data/hekam/sections.json. The names are the user-facing labels; the order is the tile order. */
    var GROUPS = [
        { id: "salaf",    ar: "أقوال السلف",                 en: "Sayings of the early generations", icon: "lantern",  secs: [12, 143, 69, 74, 104] },
        { id: "zuhd",     ar: "الزهد والرقائق",              en: "Asceticism and heart-softening",   icon: "leaf",     secs: [70] },
        { id: "maathur",  ar: "حكم ومواعظ مأثورة",           en: "Wisdom and sermons",               icon: "book",     secs: [20] },
        { id: "qayyim",   ar: "ابن القيم",                   en: "Ibn al-Qayyim",                    icon: "heart",    secs: [66] },
        { id: "jawzi",    ar: "ابن الجوزي وابن رجب",         en: "Ibn al-Jawzi and Ibn Rajab",       icon: "moonStar", secs: [68, 78] },
        { id: "taymiyya", ar: "ابن تيمية وابن عثيمين",       en: "Ibn Taymiyyah and Ibn Uthaymeen",  icon: "shield",   secs: [73, 189] },
        { id: "adab",     ar: "الآداب والأخلاق",             en: "Manners and character",            icon: "heartCircle",  secs: [138, 169] },
        { id: "tazkiya",  ar: "التربية والتزكية",            en: "Education and self-purification",  icon: "drop",     secs: [136, 187] },
        { id: "himma",    ar: "السعادة وعلو الهمة",          en: "Happiness and high ambition",      icon: "peak",     secs: [133, 135] },
        { id: "ilm",      ar: "العلم وأهله",                 en: "Knowledge and its people",         icon: "pen",      secs: [195, 214] },
        { id: "durar",    ar: "درر العلماء والدعاة",         en: "Gems from scholars and preachers", icon: "pearl",    secs: [110, 190, 76] },
        { id: "dunya",    ar: "فوائد ابن أبي الدنيا",        en: "Benefits from Ibn Abi al-Dunya",   icon: "cloud",    secs: [82] },
        /* the rest of the library: sections of their own that no group above covers (v8.9.110, all sections on one page) */
        { id: "zawajir",  ar: "الزواجر عن الكبائر",          en: "Warnings against major sins",      icon: "scale",      secs: [146] },
        { id: "salat",    ar: "تعظيم قدر الصلاة",            en: "Honouring prayer",                 icon: "prayerRug",  secs: [170] },
        { id: "sira",     ar: "أحداث السيرة النبوية",        en: "The Prophet's biography",          icon: "mosque",     secs: [131] },
        { id: "ghazali",  ar: "الإمام الغزالي",              en: "Imam al-Ghazali",                  icon: "sunrise",    secs: [80] },
        { id: "muqaddam", ar: "محمد إسماعيل المقدم",         en: "Muhammad Ismail al-Muqaddam",      icon: "mic",        secs: [215] },
        { id: "hazm",     ar: "الإمام ابن حزم",              en: "Imam Ibn Hazm",                    icon: "scroll",     secs: [121] },
        { id: "albani",   ar: "الألباني",                    en: "Al-Albani",                        icon: "search",     secs: [200] }
    ];

    var box, st, handler, cssDone = false, secIndex = null, cache = {}, cacheOrder = [];

    /* accent colour (r,g,b) per group: the glow behind the niche and the medallion take it; the gold lines stay gold */
    var HUES = { salaf: "214,160,80", zuhd: "112,190,128", maathur: "232,182,76", qayyim: "226,112,134", jawzi: "122,152,234", taymiyya: "86,190,190",
                 adab: "190,132,224", tazkiya: "98,172,232", himma: "240,152,92", ilm: "232,222,150", durar: "172,204,110", dunya: "152,152,204", zawajir: "226,112,112", salat: "98,172,232", sira: "112,190,128", ghazali: "240,152,92", muqaddam: "190,132,224", hazm: "232,182,76", albani: "86,190,190", rand: "232,182,76" };
    var STAR = '<svg viewBox="0 0 100 100" class="hk-star" aria-hidden="true"><g fill="none" stroke="#D4AF37" stroke-width="1.1" stroke-linejoin="round">' +
        '<rect x="14" y="14" width="72" height="72"/><rect x="14" y="14" width="72" height="72" transform="rotate(45 50 50)"/>' +
        '<circle cx="50" cy="50" r="33" stroke-opacity=".55" stroke-dasharray="1.2 2.6"/><circle cx="50" cy="50" r="21" stroke-opacity=".8"/></g></svg>';
    var ORN = '<svg viewBox="0 0 220 24" class="hk-orn" aria-hidden="true"><g fill="none" stroke="#D4AF37" stroke-width="1.2" stroke-linecap="round">' +
        '<path d="M6 12h78M136 12h78" stroke-opacity=".7"/><path transform="translate(98 0) scale(.24)" d="M50.0 0.0L61.5 22.3L85.4 14.6L77.7 38.5L100.0 50.0L77.7 61.5L85.4 85.4L61.5 77.7L50.0 100.0L38.5 77.7L14.6 85.4L22.3 61.5L0.0 50.0L22.3 38.5L14.6 14.6L38.5 22.3z" fill="#D4AF37" fill-opacity=".9" stroke="none"/>' +
        '<circle cx="88" cy="12" r="2" fill="#D4AF37" stroke="none"/><circle cx="132" cy="12" r="2" fill="#D4AF37" stroke="none"/></g></svg>';
    var SKINS = ["majlis", "minbar", "mushaf", "lawha"], SKEY = "apl.hikam.skin.v1", SKIN_MUL = { majlis: 1.12, minbar: 1.32, mushaf: .92, lawha: 1.0 }, trMap = null, trTried = false;
    function getSkin() { var v; try { v = localStorage.getItem(SKEY); } catch (e) {} return SKINS.indexOf(v) >= 0 ? v : SKINS[0]; }
    function putSkin(v) { try { localStorage.setItem(SKEY, v); } catch (e) {} }
    var MB = '<svg viewBox="0 0 64 64" class="hk-mb hk-ex" aria-hidden="true"><g fill="none" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"><path d="M10 58h44M14 58V40h36v18M18 40l-4-4h36l-4 4M22 36V26h20v10M32 8l8 10H24zM24 18h16v8H24z"/><path d="M14 52h8M14 46h14M14 40h20" stroke-opacity=".7"/></g></svg>';
    var LW = '<svg viewBox="0 0 260 30" class="hk-lw" aria-hidden="true"><g fill="none" stroke="#D4AF37" stroke-width="1.4"><path d="M6 15h96M158 15h96" stroke-opacity=".7"/><path transform="translate(118 3) scale(.24)" d="M50.0 0.0L61.5 22.3L85.4 14.6L77.7 38.5L100.0 50.0L77.7 61.5L85.4 85.4L61.5 77.7L50.0 100.0L38.5 77.7L14.6 85.4L22.3 61.5L0.0 50.0L22.3 38.5L14.6 14.6L38.5 22.3z" fill="#D4AF37" fill-opacity=".9" stroke="none"/><circle cx="108" cy="15" r="3"/><circle cx="152" cy="15" r="3"/></g></svg>';
    /* v8.9.119: the same saved theme as the hadith window (Settings > Appearance) */
    function readerTheme() {
        var t = APL.sys && APL.sys.pref ? APL.sys.pref("readerTheme") : "";
        return (t === "emerald" || t === "royal" || t === "calm-blue" || t === "calm-olive") ? t : "classic";
    }
    /* v8.9.119: the same two prefs the hadith window reads: the reader's type size and ink colour */
    function sizePref() { var v = Number(APL.sys && APL.sys.pref ? APL.sys.pref("readerFontSize") : 0); return (v >= 32 && v <= 56) ? v / 56 : 1; }
    /* v8.9.119: the same reading scale as the hadith window in the two approved designs (58px / 600 / 1.9).
       v8.9.144: 58px is their floor now, not their only size - as a flat size, multiplied by the smallest saved
       readerFontSize, it was the 33px wisdom the owner photographed at three metres. */
    function themeBase() { var t = readerTheme(); return (t === "calm-blue" || t === "calm-olive") ? 58 : 0; }
    var INK = { cream: "#F3E7CF", gold: "#E8C86A", sand: "#DCC9A2", ivory: "#FFF4E0" };
    function inkPref() { var c = APL.sys && APL.sys.pref ? APL.sys.pref("readerFontColor") : ""; return INK[c] || ""; }
    function applyReaderTheme() {
        if (!box) return;
        var t = readerTheme();
        if (t === "classic") box.removeAttribute("data-rt"); else box.setAttribute("data-rt", t);
    }
    var themeHooked = false;
    function hookTheme() {
        if (themeHooked || !(APL.sys && APL.sys.onPref)) return;
        themeHooked = true;
        APL.sys.onPref("readerTheme", applyReaderTheme);
        APL.sys.onPref("readerFontSize", function () { if (st) paint(); });
        APL.sys.onPref("readerFontColor", function () { if (st) paint(); });
    }
    function ensureCss() {
        if (cssDone) return; cssDone = true;
        var s = el("style"); s.setAttribute("data-hikam", "1");
        s.appendChild(document.createTextNode(
            "@font-face{font-family:'HkAmiri';src:url(fonts/amiri.woff2) format('woff2');font-weight:400;font-display:swap}" +
            ".hk-box{--hk:232,182,76;position:fixed;left:120px;top:60px;right:120px;bottom:60px;z-index:9000;display:flex;flex-direction:column;overflow:hidden;" +
            "background:radial-gradient(ellipse 70% 62% at 50% 38%,rgba(var(--hk),.20) 0%,rgba(var(--hk),.05) 55%,transparent 80%),linear-gradient(180deg,#241a20 0%,#1a1116 50%,#0f0a0d 100%);" +
            "border:2px solid #b17c6a;border-radius:28px;color:#f5ead6;transition:background .6s ease}" +
            "body.perf .hk-box{background:#1c1317}" +
            ".hk-head{position:relative;z-index:2;padding:12px 40px 0;display:flex;align-items:center;justify-content:space-between;direction:ltr}" +
            ".hk-head h1{margin:0;font-size:30px;font-weight:600;color:#E8C86A;letter-spacing:.5px}.hk-head span{font-size:22px;opacity:.7;font-variant-numeric:tabular-nums}" +
            ".hk-stage{position:relative;flex:1;min-height:0;display:flex;justify-content:center}" +
            ".hk-niche{position:absolute;top:2px;bottom:6px;width:1720px;width:min(1720px,92vw);border:2px solid rgba(232,182,76,.62);border-bottom-width:1px;border-radius:22px;" +
            "box-shadow:inset 0 0 110px rgba(var(--hk),.16),0 0 40px rgba(0,0,0,.45);background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.012))}" +
            ".hk-niche::before{content:'';position:absolute;inset:14px;border:1px solid rgba(232,182,76,.30);border-radius:12px}" +
            ".hk-medal{position:relative;z-index:1;width:132px;height:132px;margin:6px auto 0;display:flex;align-items:center;justify-content:center;flex:0 0 auto}" +
            ".hk-star{position:absolute;inset:0;width:100%;height:100%;animation:hkspin 90s linear infinite}" +
            ".hk-medal::before{content:'';position:absolute;inset:-18px;border-radius:50%;background:radial-gradient(circle,rgba(var(--hk),.40),transparent 68%);opacity:.65}" +
            ".hk-medal.hk-pulse::before{animation:hkglow .9s ease-out}" +
            ".hk-ico{position:relative;color:#f3d489;display:flex;filter:drop-shadow(0 2px 10px rgba(var(--hk),.6))}.hk-ico svg{width:50px;height:50px}" +
            ".hk-col{position:relative;z-index:1;width:1640px;width:min(1640px,86vw);flex:0 1 auto;min-height:0;display:flex;flex-direction:column;align-items:center;margin:0 auto}" +
            ".hk-body{flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:18px 26px 0;box-sizing:border-box}" +
            ".hk-page{position:relative;width:100%;overflow:hidden}" +
            ".hk-bar{position:absolute;left:0;top:0;bottom:0;width:5px;border-radius:3px;background:rgba(255,255,255,.08);opacity:0;transition:opacity .3s}" +
            ".hk-bar-thumb{position:absolute;left:0;width:5px;border-radius:3px;background:rgba(232,182,76,.8)}" +
            ".hk-text{font-family:'HkAmiri',serif;line-height:1.75;width:100%;color:#f5efe0;text-shadow:0 1px 2px rgba(0,0,0,.9),0 3px 10px rgba(0,0,0,.6)}" +
            ".hk-foot2{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;padding-bottom:8px}" +
            ".hk-orn{width:180px;height:16px;opacity:.9}" +
            ".hk-src{margin-top:4px;font-size:22px;line-height:1.4;color:#f3dda6;text-align:center;max-width:1400px}.hk-srcnote{display:block;font-size:18px;opacity:.65;color:#f5ead6}" +
            ".hk-foot{position:relative;z-index:2;padding:4px 40px 10px;font-size:22px;opacity:.62;text-align:center}" +
            ".hk-pat{position:absolute;inset:0;pointer-events:none;opacity:.9;transition:opacity .6s}" +
            ".hk-box[data-pat='0'] .hk-pat{background:radial-gradient(circle at 50% 50%,rgba(var(--hk),.13) 0 2px,transparent 3px) 0 0/46px 46px}" +
            ".hk-box[data-pat='1'] .hk-pat{background:repeating-linear-gradient(45deg,rgba(var(--hk),.07) 0 1px,transparent 1px 34px)}" +
            ".hk-box[data-pat='2'] .hk-pat{background:repeating-conic-gradient(from 0deg at 50% 46%,rgba(var(--hk),.045) 0 3deg,transparent 3deg 15deg)}" +
            ".hk-box[data-pat='3'] .hk-pat{background:repeating-radial-gradient(circle at 50% 120%,rgba(var(--hk),.09) 0 2px,transparent 2px 38px)}" +
            ".hk-star2{position:absolute;inset:-14px;width:calc(100% + 28px);height:calc(100% + 28px);animation:hkspin 140s linear infinite reverse;opacity:.6}" +
            ".hk-ex{display:none}.hk-bk{display:none}" +
            /* minbar: huge calm type, a stepped minbar mark, no frame */
            ".hk-s-minbar .hk-niche,.hk-s-minbar .hk-medal{display:none}.hk-s-minbar .hk-col{width:1500px;flex:0 0 1500px}" +
            ".hk-s-minbar .hk-mb{display:block;width:112px;height:112px;margin:22px auto 0;flex:0 0 auto;filter:drop-shadow(0 2px 12px rgba(var(--hk),.6))}" +
            ".hk-s-minbar .hk-text{color:#fff4dc}.hk-s-minbar .hk-stage:before,.hk-s-minbar .hk-stage:after{content:'';position:absolute;left:8%;right:8%;height:1px;background:linear-gradient(90deg,transparent,rgba(var(--hk),.7),transparent)}.hk-s-minbar .hk-stage:before{top:4px}.hk-s-minbar .hk-stage:after{bottom:8px}" +
            /* mushaf: an open book, the picture and the source on the left page, the wisdom on the right page, a page turns on change */
            ".hk-s-mushaf .hk-niche{display:none}.hk-s-mushaf .hk-bk{display:block;position:absolute;top:8px;bottom:12px;width:1040px;border-radius:20px;" +
            "background:linear-gradient(180deg,#f1e4c4,#e3d0a6);box-shadow:0 0 0 4px #D4AF37,0 0 0 9px rgba(20,14,18,.9),0 34px 70px rgba(0,0,0,.75)}" +
            ".hk-s-mushaf .hk-bk:before{content:'';position:absolute;inset:16px;border:2px double rgba(120,80,30,.55);border-radius:10px}" +
            ".hk-s-mushaf .hk-col{width:960px;flex:0 0 960px}" +
            ".hk-s-mushaf .hk-medal{margin:30px auto 0}.hk-s-mushaf .hk-foot2{padding-bottom:44px}" +
            ".hk-s-mushaf .hk-body{padding:10px 40px;box-sizing:border-box;transform-origin:left center}" +
            ".hk-s-mushaf .hk-text{color:#3a2412;text-shadow:none}.hk-s-mushaf .hk-src{color:#5a3a16}.hk-s-mushaf .hk-srcnote{color:#6d4a22;opacity:.85}.hk-s-mushaf .hk-ico{color:#7a4d1c;filter:none}" +
            ".hk-s-mushaf .hk-star g{stroke:#8a5a22}.hk-s-mushaf .hk-star2{display:none}.hk-s-mushaf .hk-orn path,.hk-s-mushaf .hk-orn circle{stroke:#8a5a22}.hk-s-mushaf .hk-orn path[fill]{fill:#8a5a22}" +
            ".hk-s-mushaf .hk-body.hk-in{animation:hkturn .7s cubic-bezier(.3,.6,.2,1)}" +
            "@keyframes hkturn{0%{opacity:0;transform:perspective(1400px) rotateY(-70deg)}100%{opacity:1;transform:none}}" +
            /* lawha: a golden plaque, the wisdom, and its English translation underneath when there is one */
            ".hk-s-lawha .hk-niche,.hk-s-lawha .hk-medal{display:none}.hk-s-lawha .hk-col{width:1380px;flex:0 0 1380px;margin:24px auto 18px;border:3px solid #D4AF37;border-radius:14px;" +
            "background:linear-gradient(180deg,rgba(60,42,22,.82),rgba(28,18,12,.9));box-shadow:0 0 0 7px rgba(28,18,12,.9),0 0 0 9px rgba(232,182,76,.65),0 0 60px rgba(var(--hk),.25),inset 0 0 80px rgba(232,182,76,.12)}" +
            ".hk-s-lawha .hk-col:before,.hk-s-lawha .hk-col:after{content:'';position:absolute;top:10px;width:30px;height:30px;background:#D4AF37;clip-path:polygon(50.0% 0.0%,61.5% 22.3%,85.4% 14.6%,77.7% 38.5%,100.0% 50.0%,77.7% 61.5%,85.4% 85.4%,61.5% 77.7%,50.0% 100.0%,38.5% 77.7%,14.6% 85.4%,22.3% 61.5%,0.0% 50.0%,22.3% 38.5%,14.6% 14.6%,38.5% 22.3%)}.hk-s-lawha .hk-col:before{left:16px}.hk-s-lawha .hk-col:after{right:16px}" +
            ".hk-tr{display:none;max-width:1180px;margin:10px auto 0;font:400 30px/1.4 sans-serif;color:#e6d3a8;text-align:center;direction:ltr}.hk-tr small{display:block;font-size:19px;opacity:.65;margin-top:4px}" +
            ".hk-s-lawha .hk-tr.hk-has{display:block}.hk-lw{display:none}.hk-s-lawha .hk-lw{display:block;width:260px;height:30px;margin:22px auto 0;flex:0 0 auto}" +
            ".hk-src{font-size:30px;font-weight:700;color:#E8C86A}.hk-srcnote{font-size:24px;opacity:1;color:#cfc7b4;font-weight:400}.hk-foot{font-size:28px;font-weight:700;color:#fff;opacity:1}" +
            ".hk-head span{font-size:28px;font-weight:700;background:rgba(0,0,0,.45);padding:4px 18px;border-radius:999px}" +
            ".hk-niche{border-color:#D4AF37}.hk-s-lawha .hk-col{border-color:#D4AF37}" +
            /* depth: strong drop shadow, a 1px inner gold line, a gold halo behind a fixed 92px icon in every look */
            /* v8.9.148: the medallion is 168px on a 1080p window and a share of it on a smaller one - at 720p it was eating
               182 of the 600 pixels the frame leaves, which is a third of the reading room */
            ".hk-medal{width:var(--hk-medal,168px);height:var(--hk-medal,168px);margin:2px auto 0}.hk-ico svg{width:calc(var(--hk-medal,168px)*.55);height:calc(var(--hk-medal,168px)*.55)}.hk-medal::before{inset:-56px;opacity:.25;background:radial-gradient(circle,rgba(212,175,55,.9),transparent 68%)}" +
            ".hk-s-lawha .hk-medal{display:flex;width:calc(var(--hk-medal,168px)*.89);height:calc(var(--hk-medal,168px)*.89);margin:10px auto 0}.hk-s-lawha .hk-star,.hk-s-lawha .hk-star2{opacity:.55}" +
            ".hk-s-minbar .hk-medal{display:flex;width:calc(var(--hk-medal,168px)*.89);height:calc(var(--hk-medal,168px)*.89)}.hk-s-minbar .hk-mb{display:none}" +
            ".hk-niche{box-shadow:inset 0 0 110px rgba(var(--hk),.16),inset 0 0 0 1px rgba(212,175,55,.4),0 30px 60px rgba(0,0,0,.7)}" +
            /* v8.9.144: a wisdom too long for the card gives up the medallion before it gives up its size -
               the text gets the height the medallion held, the way the hadith window already does */
            ".hk-box.hk-long .hk-medal{display:none}" +
            ".hk-box.hk-tight .hk-text{line-height:1.6}" +
            ".hk-in{animation:hkin .55s cubic-bezier(.2,.7,.2,1)}" +
            "@keyframes hkin{from{opacity:.6;transform:translateY(10px)}to{opacity:1;transform:none}}" +
            "@keyframes hkglow{0%{opacity:1;transform:scale(1.25)}100%{opacity:.65;transform:scale(1)}}" +
            "@keyframes hkspin{to{transform:rotate(360deg)}}" +
            "body.perf .hk-star,body.perf .hk-in,body.perf .hk-medal.hk-pulse::before{animation:none}" +
            "body.hk-modal .aplpage__title,body.hk-modal .aplpage__sub{visibility:hidden}"));
        document.head.appendChild(s);
    }

    function loadJSON(path, cb) {
        function xhr() {
            var r = new XMLHttpRequest();
            r.open("GET", path, true);
            /* v8.9.143: a stalled request ends in cb(err) instead of hanging the reader on "جارٍ القراءة…" */
            r.timeout = 10000;
            /* v8.9.143: only the parse is guarded. It used to guard the callback too, so a throw inside a caller's
               callback came back as "could not read this section" and hid the real reason. */
            r.onload = function () { var d = null, err = null; try { d = JSON.parse(r.responseText); } catch (e2) { err = e2; } cb(err, d); };
            r.onerror = function () { cb(new Error("XHR failed")); };
            r.ontimeout = function () { cb(new Error("XHR timeout")); };
            r.send();
        }
        if (APL.fetchJSON) APL.fetchJSON(path, 10000).then(function (d) { cb(null, d); }, xhr); else xhr();
    }

    /* the same wisdom order for the whole day, a different order the next day (a small seeded shuffle, no stored lists) */
    function seed(str) { var h = 2166136261, i; for (i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = (h * 16777619) >>> 0; } return h >>> 0; }
    function rng(a) { return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
    function dayKey() { try { return String(APL.today ? APL.today() : "") || new Date().toISOString().slice(0, 10); } catch (e) { return ""; } }
    function order(n, key) {
        var a = [], i, r = rng(seed(key)), j, t;
        for (i = 0; i < n; i++) a.push(i);
        for (i = n - 1; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; }
        return a;
    }

    /* v8.9.143: a stored position is data, not trust - a whole number inside the section, else the nearest end / 0 */
    function clampPos(p, n) { p = Number(p); if (p !== p) p = 0; return Math.max(0, Math.min(n - 1, Math.floor(p))); }
    /* v8.9.143: a stored section index must be a whole number inside the list, else the fallback (a float or a stale
       index used to reach secs[1.5] = undefined and show "could not read this section") */
    function wholeIn(v, n, dflt) { return (typeof v === "number" && isFinite(v) && Math.floor(v) === v && v >= 0 && v < n) ? v : dflt; }

    function readStore() { try { var o = JSON.parse(global.localStorage.getItem(KEY) || "null"); return (o && typeof o === "object") ? o : {}; } catch (e) { return {}; } }
    function saveStore(o) { try { global.localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
    function remember() {
        if (!st || !st.g) return;
        if (st.rand) return;
        var o = readStore(); if (o.day !== dayKey()) o = { day: dayKey() };
        o[st.g.id] = { s: st.si, p: st.pos };
        saveStore(o);
    }

    function secName(sec) {
        if (APL.hekamSecName) { try { return APL.hekamSecName(sec); } catch (e) {} }
        return sec.name;
    }
    function cleanRef(r) { return String(r || "").replace(/\(\(|\)\)/g, "").replace(/\s+/g, " ").trim(); }

    function useSection(si, pos, cb) {
        var sec = st.secs[si];
        if (!sec) { cb(false); return; }
        var finish = function (d) {
            var good = [], k, it;
            for (k = 0; k < d.items.length; k++) {
                it = d.items[k];
                if (it && it.text && String(it.text).length <= MAXLEN) good.push(it);
            }
            if (!good.length) { cb(false); return; }
            st.si = si; st.sec = sec; st.items = good;
            st.ord = order(good.length, dayKey() + ":" + st.g.id + ":" + sec.id);
            st.pos = clampPos(pos, good.length);
            cb(true);
        };
        if (cache[sec.id]) { finish(cache[sec.id]); return; }
        loadJSON("data/hekam/" + sec.file, function (e, d) {
            if (!st || !box) return;
            if (e || !d || !Array.isArray(d.items) || !d.items.length) { cb(false); return; }
            cache[sec.id] = d; cacheOrder.push(sec.id);
            while (cacheOrder.length > 2) delete cache[cacheOrder.shift()];
            finish(d);
        });
    }

    /* ---------------- the reading size (v8.9.144) ----------------
       The size is set for a television about three metres away, not for a hand-held screen. The old ladder topped
       out at 68px and fell to 36px for the long wisdoms, and its step-down loop could take a wisdom all the way to
       26px - phone text on a TV. The ladder below is the size each length is meant to get; the room the look really
       leaves (the column width and the height under the medallion) caps it, and FS_MIN is a floor that keeps even the
       longest wisdom legible. Nothing is ever cut: if the floor still does not fit, the medallion goes first and the
       line height tightens as a last resort. */
    /* 17 Dec 2026 (owner): «الحكم ... بتبقي خطها صغير». Measured on 8.9.144 across 24 wisdoms from five doors and the
       random button: median 58px, minimum 39px, seven of the twenty-four under 48px, two of them forced into hk-tight.
       The reader was never opening small from one door and big from another - every path runs this same function -
       it was the long passages giving up the screen. The floor is 48 now (44 on the mushaf look, where the column is
       narrower), the long tiers start higher (60 and 52 instead of 56 and 44), and the forced shrink is the last
       resort at 36px instead of 24: a television three metres away reads 48, not 39. */
    /* v8.9.148: the owner read 48px on the television and said «يسطي الخط برضه صغير في الحكمة الكبيره» - the floor
       is 66 at 1920x1080 now, and the same share of the window elsewhere */
    var FS_MIN = 66, FS_MAX = 96, LONG_AT = 170;
    function fontFor(n) { return n <= 90 ? 96 : n <= LONG_AT ? 80 : n <= 260 ? 66 : n <= 350 ? 60 : 52; }
    /* Amiri sets about 0.38em per letter and a line is 1.75em tall, so a wisdom of n letters fits the w x h the look
       leaves when fs <= sqrt(w*h / (0.665*n)); the 2px step-down below is the safety net when a line breaks early */
    function roomSize(w, h, n) { return (w > 0 && h > 0) ? Math.floor(Math.sqrt((w * h) / (0.665 * Math.max(1, n)))) : 0; }
    function floorFor(skin, pref) { return Math.round((skin === "mushaf" ? FS_MIN - 6 : FS_MIN) * Math.max(pref, 0.85)); }
    /* v8.9.148: the numbers above are the 1920x1080 ones, and a television that is not 1080p has less of everything -
       the same share of the window is what a viewer three metres away reads, so the ladder and the floor follow the
       window height (720p gets 32px of the 48, 4K gets 134px of the 96, never below 30px or above 134px) */
    function winScale() {
        var d = global.document, h = (d && d.documentElement && d.documentElement.clientHeight) || Number(global.innerHeight) || 1080;
        return Math.max(0.62, Math.min(2, h / 1080));
    }
    /* The medallion's height is only usable in a look with straight sides: the mihrab arch narrows exactly where the
       medallion sits, so the room it frees there is behind the frame's curve. The calm cards, the minbar, the plaque
       and the open book can give it up; the arch keeps it. */
    /* 17 Dec 2026 (owner, 5:51am): «الحكمة بقت طالعه بره البرواز». Giving the medallion's height to the text on
       every look pushed the first line past the frame's inner edge - the frame is part of the page, not spare
       room. The medallion is kept where it was kept before, and the text shrinks inside the frame instead. */
    function canDropMedallion() {
        var t = readerTheme();
        return t === "calm-blue" || t === "calm-olive" || st.skin === "minbar" || st.skin === "lawha" || st.skin === "mushaf";
    }
    /* 17 Dec 2026 (owner): «الفيضان مرفوض». The old check only asked the text box whether its content was taller
       than itself - but the box grows with its text, so a passage could grow past the frame's inner edge and the
       check still said "fits". The frame is the measure now: the text's own box, the body it sits in, and the
       source line under it all have to hold it. */
    function overflows() {
        if (!st || !st.text || !st.bodyEl) return false;
        var t = st.text;
        if (t.scrollHeight && t.clientHeight && t.scrollHeight > t.clientHeight + 1) return true;
        try {
            var tr = t.getBoundingClientRect(), br = st.bodyEl.getBoundingClientRect();
            if (!tr.height || !br.height) return false;
            if (tr.bottom > br.bottom + 1 || tr.top < br.top - 1) return true;
            var inner = box ? box.getBoundingClientRect() : null;
            if (inner && (tr.bottom > inner.bottom - 2 || tr.top < inner.top + 2)) return true;
        } catch (e) {}
        return false;
    }
    function restart(node, cls) { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); }

    /* ---------------- the page (v8.9.148) ----------------
       19 Dec 2026 (owner): «لما بفتح حكمة مبعرفش اقراها من صغر الغط». Measured in tools/preview/hikam-harness.html at
       1920x1080 with the library's own wisdoms: the reader set a 445-letter passage at 39px, an 854-letter one at 28px
       and the longest in the library (4,044 letters) at 14px - a phone size on a television, because sizeText() lowered
       the size until the whole passage fitted the frame (the room formula alone allows 14px for 4,044 letters).
       The floor is a floor for every passage now: the frame never takes the size under it, and the part that does not
       fit becomes another page, cut at a whole line so no line is ever half shown. The size may still step down to the
       floor to keep a passage on one page; below the floor it pages instead of shrinking. */
    function textHeight() { return (st && st.text) ? (st.text.scrollHeight || st.text.offsetHeight || 0) : 0; }
    function lineHeightPx() {
        var fs = parseFloat(st.text.style.fontSize) || FS_MIN, lh = 0;
        try { if (global.getComputedStyle) lh = parseFloat(global.getComputedStyle(st.text).lineHeight); } catch (e) {}
        if (!lh || !isFinite(lh)) lh = Math.round(fs * 1.75);
        return lh;
    }
    /* does the whole passage fit the room the look leaves? read from the text's own height and the room the body
       holds - nothing is touched here, so this can be asked at any time, from the reader or from a test */
    function fits() {
        if (!st || !st.text || !st.bodyEl) return true;
        var avail = st.bodyEl.clientHeight || 0, need = textHeight();
        return !avail || !need || need <= avail + 1;
    }
    function applyScroll() {
        if (!st || !st.text) return;
        var y = Math.max(0, Math.min(st.scroll || 0, st.scrollMax || 0));
        st.scroll = y;
        st.text.style.transform = y ? "translateY(" + (-y) + "px)" : "";
        /* the thin bar on the side says where in the wisdom the reader is - the owner asked for it instead of a
           page counter («مؤشر تمرير رفيع على الجنب يوضّح هو فين في الحكمة») */
        if (st.bar && st.barThumb) {
            var track = st.pageH || 0, total = track + (st.scrollMax || 0);
            var thumb = Math.round(Math.max(10, track && total ? Math.min(track, track * track / total) : 10));
            st.bar.style.opacity = (st.scrollMax > 2) ? "1" : "0";
            st.barThumb.style.height = thumb + "px";
            st.barThumb.style.top = Math.round(st.scrollMax > 0 ? (y / st.scrollMax) * Math.max(0, track - thumb) : 0) + "px";
        }
        if (st.headS && st.items) st.headS.textContent = st.rand ? "" : dg(st.pos + 1) + " / " + dg(st.items.length);
    }
    /* how much of the passage the frame shows at once, and how far it can be scrolled */
    function measure() {
        if (!st || !st.text || !st.pageEl || !st.bodyEl) return;
        st.text.style.transform = ""; st.pageEl.style.height = "";
        var lh = lineHeightPx(), avail = st.bodyEl.clientHeight || 0, need = textHeight();
        st.lh = lh; st.pageH = avail;
        st.scrollMax = Math.max(0, need - avail);
        if (!(st.scroll >= 0)) st.scroll = 0;
        if (st.scroll > st.scrollMax) st.scroll = st.scrollMax;
        st.pageEl.style.height = Math.min(avail || need, need) + "px";
        applyScroll();
    }
    function scrollBy(px) {
        if (!st || !st.scrollMax) return false;
        var y = Math.max(0, Math.min(st.scroll + px, st.scrollMax));
        if (y === st.scroll) return false;
        st.scroll = y; applyScroll(); return true;
    }
    function atEnd() { return !st || !st.scrollMax || st.scroll >= st.scrollMax - 2; }
    function atTop() { return !st || !st.scrollMax || st.scroll <= 2; }
    function lineStep() { return Math.round((st && st.lh ? st.lh : 40) * 2); }

    /* size one wisdom into the room the current look leaves. Called on every paint, and again once the font has
       loaded: the old loop measured once, before Amiri was ready, and a slow TV kept whatever that first frame said. */
    function sizeText() {
        if (!box || !st || !st.text || !st.bodyEl || !st.pageEl) return;
        var n = Math.max(1, String(st.text.textContent || "").length), pref = sizePref(), sc = winScale();
        var want = Math.round(Math.max(themeBase(), fontFor(n) * (SKIN_MUL[st.skin] || 1)) * pref * sc);
        /* v8.9.148: the type is big and fixed - the owner asked for it twice («كبّر الخط وسيب النص يكمل سطور/يتنقل»,
           «متصغّرش الخط أبدًا عشان النص يدخل»). The size is the larger of what the ladder asks and the floor, and a
           passage longer than the frame is scrolled, never set smaller */
        var floor = Math.max(24, Math.round(floorFor(st.skin, pref) * sc)), fs = Math.min(Math.round(FS_MAX * sc), Math.max(want, floor));
        box.classList.remove("hk-tight");
        if (n > LONG_AT && canDropMedallion()) box.classList.add("hk-long"); else box.classList.remove("hk-long");
        st.text.style.fontSize = fs + "px";
        var dh = (global.document && global.document.documentElement && global.document.documentElement.clientHeight) || Number(global.innerHeight) || 1080;
        /* v8.9.148: a long passage keeps the medallion out of its way - the owner asked for it smaller and higher
           when the text is long («الميدالية: صغّرها أكتر أو خليها أعلى/أخفّ لما النص طويل») */
        var medal = Math.round(Math.max(88, Math.min(168, dh * 0.1555)));
        if (n > LONG_AT) medal = Math.round(medal * 0.5); else if (n > 260) medal = Math.round(medal * 0.78);
        box.style.setProperty("--hk-medal", medal + "px");
        measure();
    }
    /* the first paint can land before Amiri has loaded (a TV decodes the woff2 slowly), so the size is measured
       again once the font is ready and on the next frame; the node check keeps a later wisdom from being re-sized. */
    function refit() {
        if (!st || !st.text) return;
        var node = st.text, tries = 0;
        var again = function () {
            if (!st || st.text !== node || tries++ > 4) return;
            sizeText();
        };
        later(again);
        if (global.document && global.document.fonts && global.document.fonts.ready && global.document.fonts.ready.then) {
            global.document.fonts.ready.then(function () { tries = 0; again(); });
        }
    }
    function later(fn) {
        if (typeof global.requestAnimationFrame === "function") global.requestAnimationFrame(fn);
        else if (typeof global.setTimeout === "function") global.setTimeout(fn, 60);
    }

    function paint() {
        if (!box || !st) return;
        /* v8.9.143: never dereference a position the section cannot hold - a bad stored index used to throw here */
        if (!st.items || !st.ord || !st.items[st.ord[st.pos]]) return;
        var it = st.items[st.ord[st.pos]], ref = cleanRef(it.ref), g = st.g;
        box.style.setProperty("--hk", HUES[g.id] || "232,182,76");
        box.setAttribute("data-pat", String(st.gi % 4));
        box.className = "hk-box apl-gbox hk-s-" + st.skin;
        st.headT.textContent = T(g.ar, g.en);
        st.headS.textContent = st.rand ? "" : dg(st.pos + 1) + " / " + dg(st.items.length);
        if (st.iconFor !== g.id) { st.ico.innerHTML = APL.icon ? APL.icon(g.icon, 50, 1.4) : ""; st.iconFor = g.id; }
        st.text.textContent = it.text;
        st.text.style.color = inkPref() || "";
        var _pk = st.pos + "|" + ((st.items && st.items[st.ord[st.pos]] && st.items[st.ord[st.pos]].id) || "");
        if (st.paintKey !== _pk) { st.scroll = 0; st.paintKey = _pk; }
        sizeText();
        refit();
        st.src.textContent = "";
        if (ref) { st.src.appendChild(document.createTextNode(T("المصدر: ", "Source: ") + ref)); }
        else {
            st.src.appendChild(document.createTextNode(T("من: ", "From: ") + secName(st.sec)));
            var nt = el("span", "hk-srcnote");
            nt.textContent = T("مصدر عام: اسم قسم المكتبة، وليس مرجع الصفحة", "General source: the library section, not a page reference");
            st.src.appendChild(nt);
        }
        st.text.setAttribute("dir", "rtl");
        st.src.setAttribute("dir", ar() ? "rtl" : "auto");
        var tr = trMap && trMap[st.sec.id] && trMap[st.sec.id][it.id];
        st.tr.className = "hk-tr" + (tr ? " hk-has" : "");
        st.tr.textContent = "";
        if (tr) { st.tr.appendChild(document.createTextNode(tr)); var sm = el("small"); sm.textContent = T("ترجمة للمعنى", "Translation of the meaning"); st.tr.appendChild(sm); }
        restart(st.medal, "hk-pulse");
        remember();
    }

    function step(d) {
        if (!st || !st.items) return;
        var n = st.items.length, p = st.pos + d;
        if (p >= 0 && p < n) { st.pos = p; paint(); return; }
        /* past the end of a section: the next section of the same group (or back round to the first), starting at its beginning */
        if (st.secs.length > 1) {
            var ni = (st.si + (d > 0 ? 1 : st.secs.length - 1)) % st.secs.length, keep = st;
            useSection(ni, 0, function (ok) {
                if (!ok || st !== keep) return;
                if (d < 0) st.pos = st.items.length - 1;
                paint();
            });
            return;
        }
        st.pos = d > 0 ? 0 : n - 1; paint();
    }

    var RAND_G = { id: "rand", ar: "حكمة عشوائية", en: "Random wisdom", icon: "bookStar", secs: [] };
    /* v8.9.110: a random wisdom from the whole library. Sections are chosen by their size, so every wisdom is as likely as any other. */
    function openRandom(tries) {
        var idx = secIndex || [], tot = 0, i, r, sec = null, keep = st;
        for (i = 0; i < idx.length; i++) if (idx[i] && idx[i].count > 0) tot += idx[i].count;
        if (!tot) { st.text.textContent = T("تعذّر تحميل قائمة الأقسام", "Could not read the section list"); return; }
        r = Math.floor(Math.random() * tot);
        for (i = 0; i < idx.length; i++) { if (idx[i] && idx[i].count > 0) { if (r < idx[i].count) { sec = idx[i]; break; } r -= idx[i].count; } }
        st.rand = true; st.gi = 0; st.g = RAND_G; st.secs = [sec]; st.items = null;
        st.headT.textContent = T(RAND_G.ar, RAND_G.en); st.headS.textContent = "";
        if (st.foot) st.foot.textContent = T("موافق / ▶ حكمة عشوائية أخرى · زر القناة أو ◀ تغيير الشكل · رجوع", "OK / Right: another random wisdom · CH or Left: change look · Back");
        useSection(0, 0, function (ok) {
            if (st !== keep) return;
            if (!ok) { if ((tries || 0) < 3) openRandom((tries || 0) + 1); else st.text.textContent = T("تعذّر تحميل القسم", "Could not read this section"); return; }
            st.pos = Math.floor(Math.random() * st.items.length);
            paint();
        });
    }

    function openGroup(gi) {
        st.rand = false;
        if (st.foot) st.foot.textContent = T("موافق / ▶ التالي · زر القناة أو ◀ تغيير الشكل · ▲▼ قسم · رجوع", "OK / Right: next · CH or Left: change look · Up Down: section · Back");
        var g = GROUPS[(gi + GROUPS.length) % GROUPS.length], idx = secIndex || [], byId = {}, secs = [], i;
        for (i = 0; i < idx.length; i++) if (idx[i] && idx[i].id) byId[idx[i].id] = idx[i];
        for (i = 0; i < g.secs.length; i++) if (byId[g.secs[i]] && byId[g.secs[i]].count) secs.push(byId[g.secs[i]]);
        st.gi = (gi + GROUPS.length) % GROUPS.length; st.g = g; st.secs = secs; st.items = null;
        st.headT.textContent = T(g.ar, g.en); st.headS.textContent = "";
        st.text.textContent = T("جارٍ القراءة…", "Reading…"); st.text.style.fontSize = "40px"; st.src.textContent = "";
        if (!secs.length) { st.text.textContent = T("القسم غير متاح في هذه الحزمة", "This section is not in this package"); return; }
        var o = readStore(), saved = (o.day === dayKey() && o[g.id]) ? o[g.id] : null;
        /* a new day starts a group in a different section, so the same first wisdom does not greet the reader every time */
        var sv = saved ? wholeIn(saved.s, secs.length, -1) : -1;
        var si = sv >= 0 ? sv : seed(dayKey() + g.id) % secs.length;
        var keep = st, tried = 0;
        /* v8.9.143: one unreadable section used to leave the whole group on "could not read this section"; it now
           steps to the next section (at most three, like openRandom), and the first section that works is the one shown */
        var attempt = function (k, p) {
            useSection(k, p, function (ok) {
                if (st !== keep) return;
                if (ok) { paint(); return; }
                tried++;
                if (tried < Math.min(secs.length, 3)) { attempt((k + 1) % secs.length, 0); return; }
                st.text.textContent = T("تعذّر تحميل القسم", "Could not read this section");
            });
        };
        attempt(si, (sv >= 0 && saved) ? saved.p : 0);
    }

    function onKey(e) {
        var c = e.keyCode, K = APL.KEY;
        if (c === 447 || c === 448 || c === 449) return;
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        if (!st) return;
        var now = Date.now();
        if (e.repeat && st._lk === c && now - st._lt < 220) return;   /* a held key moves at a readable pace */
        st._lk = c; st._lt = now;
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) { close(); return; }
        /* v8.9.148: a long passage is read by scrolling it - Down/Up move two lines at a time, PageDown/PageUp a
           view at a time, and only at the end (or the top) of the passage do they move to the next (previous) wisdom */
        if (c === K.DOWN && scrollBy(lineStep())) { if (APL.sound && APL.sound.tick) APL.sound.tick(); return; }
        if (c === K.UP && scrollBy(-lineStep())) { if (APL.sound && APL.sound.tick) APL.sound.tick(); return; }
        if (c === 34 && scrollBy(st.pageH || 400)) { if (APL.sound && APL.sound.tick) APL.sound.tick(); return; }
        if (c === 33 && scrollBy(-(st.pageH || 400))) { if (APL.sound && APL.sound.tick) APL.sound.tick(); return; }
        if (st.rand && (c === K.ENTER || c === K.RIGHT || c === K.DOWN || c === K.UP || c === 34 || c === 33)) { openRandom(0); if (APL.sound && APL.sound.tick) APL.sound.tick(); return; }
        if (c === K.ENTER || c === K.RIGHT) step(1);
        else if (c === K.DOWN) step(1);      /* at the end of the passage Down moves on */
        else if (c === K.UP) step(-1);       /* at the top of it Up goes back */
        else if (c === K.LEFT || c === 427 || c === 428) { var dsk = (c === 428) ? SKINS.length - 1 : 1; st.skin = SKINS[(SKINS.indexOf(st.skin) + dsk) % SKINS.length]; putSkin(st.skin); if (st.items) paint(); }   /* CH Up/Down and Left change the look */
        else if (c === 34) step(1);
        else if (c === 33) step(-1);
        if (APL.sound && APL.sound.tick && c >= 37 && c <= 40) APL.sound.tick();
    }

    function open(gi, done) {
        ensureCss(); if (box) close();
        st = { done: done || null, gi: 0, skin: getSkin() };
        box = el("div", "hk-box apl-gbox");
        hookTheme(); applyReaderTheme();
        var head = el("div", "hk-head"), h1 = el("h1"), sp = el("span");
        head.appendChild(h1); head.appendChild(sp);
        var stage = el("div", "hk-stage"), niche = el("div", "hk-niche"), col = el("div", "hk-col");
        var medal = el("div", "hk-medal"), ico = el("div", "hk-ico");
        
        /* v8.9.148: the text sits in a window of its own (.hk-page) - a passage longer than the frame turns pages
           inside that window instead of being set smaller to fit it */
        var bodyEl = el("div", "hk-body"), pageEl = el("div", "hk-page"), tx = el("div", "hk-text");
        var bar = el("div", "hk-bar"), barThumb = el("div", "hk-bar-thumb");
        bar.appendChild(barThumb); pageEl.appendChild(tx); pageEl.appendChild(bar); bodyEl.appendChild(pageEl);
        var f2 = el("div", "hk-foot2"), src = el("div", "hk-src");
        f2.innerHTML = ORN; f2.appendChild(src);
        col.appendChild(medal); col.appendChild(bodyEl); col.appendChild(f2);
        var pat = el("div", "hk-pat"), bk = el("div", "hk-bk"), mb = el("div"), lw = el("div"), trE = el("div", "hk-tr");
        mb.innerHTML = MB; lw.innerHTML = LW;
        col.insertBefore(mb.firstChild, medal); col.insertBefore(lw.firstChild, medal);
        medal.innerHTML = STAR + STAR.replace("hk-star\"", "hk-star2\"");
        medal.appendChild(ico);
        f2.appendChild(trE); st.tr = trE;
        stage.appendChild(niche); stage.appendChild(bk); stage.appendChild(col);
        box.insertBefore(pat, box.firstChild);
        var foot = el("div", "hk-foot");
        foot.textContent = T("موافق / ▶ التالي · زر القناة أو ◀ تغيير الشكل · ▲▼ قسم · رجوع", "OK / Right: next · CH or Left: change look · Up Down: section · Back");
        box.appendChild(head); box.appendChild(stage); box.appendChild(foot); st.foot = foot;
        st.headT = h1; st.headS = sp; st.text = tx; st.pageEl = pageEl; st.src = src; st.bodyEl = bodyEl; st.medal = medal; st.ico = ico; st.scroll = 0; st.scrollMax = 0; st.bar = bar; st.barThumb = barThumb;
        document.body.appendChild(box); document.body.classList.add("hk-modal");
        handler = onKey; document.addEventListener("keydown", handler, true);
        if (!trTried) { trTried = true; loadJSON("data/hekam/tr_en.json", function (e, d) { if (!e && d && d.v === 1 && d.t) { trMap = d.t; if (st && st.items) paint(); } }); }
        var keep = st, start = typeof gi === "number" ? gi : 0;
        tx.textContent = T("جارٍ القراءة…", "Reading…"); tx.style.fontSize = "40px";
        var go = function () { if (st === keep) { if (start === -1) openRandom(0); else openGroup(start); } };
        if (secIndex) { go(); return; }
        loadJSON("data/hekam/sections.json", function (e, d) {
            if (st !== keep) return;
            /* v8.9.143: the list is filtered once, here - a null row in it used to throw later in openGroup */
            var good = (!e && Array.isArray(d)) ? d.filter(function (x) { return x && x.id; }) : [];
            if (!good.length) { tx.textContent = T("تعذّر تحميل قائمة الأقسام", "Could not read the section list"); return; }
            secIndex = good; go();
        });
    }
    function close() {
        if (!box) return;
        document.removeEventListener("keydown", handler, true);
        if (box.parentNode) box.parentNode.removeChild(box);
        document.body.classList.remove("hk-modal");
        remember();
        box = null; var d = st && st.done; st = null; if (d) d();
    }

    /* real record counts per group, from the library's own section list (not typed in): cb(array of numbers, same order as GROUPS) */
    function counts(cb) {
        var go = function (idx) {
            var byId = {}, i, out = [];
            for (i = 0; i < idx.length; i++) if (idx[i] && idx[i].id) byId[idx[i].id] = idx[i].count || 0;
            GROUPS.forEach(function (g) { var n = 0; g.secs.forEach(function (id) { n += byId[id] || 0; }); out.push(n); });
            cb(out);
        };
        if (secIndex) { go(secIndex); return; }
        loadJSON("data/hekam/sections.json", function (e, d) {
            /* v8.9.143: the callback is always called. A failed or empty list answers with zeros (the tiles show no
               number, exactly as they do for a section with no records) plus a flag the caller may use for a message. */
            var good = (!e && Array.isArray(d)) ? d.filter(function (x) { return x && x.id; }) : [];
            if (good.length) { secIndex = good; go(good); return; }
            cb(GROUPS.map(function () { return 0; }), true);
        });
    }
    APL.hikam = { open: open, close: close, groups: GROUPS, counts: counts, _clampPos: clampPos, _wholeIn: wholeIn, _loadJSON: loadJSON,
                  _fit: { fontFor: fontFor, roomSize: roomSize, floorFor: floorFor, min: FS_MIN, max: FS_MAX, scale: winScale },
                  _size: sizeText, _paint: paint, _overflows: overflows, _page: function () { return st ? { scroll: st.scroll || 0, scrollMax: st.scrollMax || 0, pageH: st.pageH || 0, lh: st.lh || 0 } : null; },
                  _turn: scrollBy, _scroll: scrollBy, _end: atEnd, _state: function () { return st; } };   /* v8.9.148: measured in tools/preview/hikam-harness.html */
})(window);
