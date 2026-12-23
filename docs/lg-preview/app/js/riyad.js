/* riyad.js - رياض الصالحين (lazy-loaded from the Prayer page, next to "حكم ومواعظ").
   Same design as the Wisdom page, by the letter: the doors are the Wisdom home's own tile grid (built in
   prayer-page.js with the page's adhh-tile classes), and the hadiths of a door and the hadith itself live in
   the Wisdom reading window's frame - the same box, ornament, medallion, type sizes and foot lines, copied
   value for value from js/hikam.js (rd-* instead of hk-* so the two windows never share a class).
   The text is the package's own file (data/riyad/riyad.json): text only, no pictures, nothing fetched.
   Every hadith keeps its own wording, its own door and its own word glosses exactly as the file has them.
   Remote only: list: Up/Down move, OK opens the hadith, Back to the doors.
   hadith: Left/Right previous and next hadith of the same door, OK next, Up/Down the next and previous door,
   Back to the list. */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;
    function TX(s) { return APL.tx ? APL.tx(s) : s; }
    function ar() { return APL.lang === "ar"; }
    function T(a, e) { return ar() ? a : TX(e); }
    function dg(x) { return APL.digits ? APL.digits(String(x)) : String(x); }
    function el(tag, cls, txt) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (txt != null) e.textContent = String(txt);
        return e;
    }
    function esc(s) {
        return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    var KEY = "apl.riyad.v1", FILE = "data/riyad/riyad.json";
    var data = null, waiting = [], box = null, st = null, handler = null, upHandler = null, cssDone = false;

    /* the eight-pointed star of the Wisdom medallion (two squares, thin gold line) */
    var STAR = '<svg viewBox="0 0 100 100" class="rd-star" aria-hidden="true"><g fill="none" stroke="#D4AF37" stroke-width="1.1" stroke-linejoin="round">' +
        '<rect x="14" y="14" width="72" height="72"/><rect x="14" y="14" width="72" height="72" transform="rotate(45 50 50)"/>' +
        '<circle cx="50" cy="50" r="33" stroke-opacity=".55" stroke-dasharray="1.2 2.6"/><circle cx="50" cy="50" r="21" stroke-opacity=".8"/></g></svg>';
    /* the ornament under the hadith: thin lines, an eight-pointed star, two dots (no plus, no four-point star) */
    var ORN = '<svg viewBox="0 0 220 24" class="rd-orn" aria-hidden="true"><g fill="none" stroke="#D4AF37" stroke-width="1.2" stroke-linecap="round">' +
        '<path d="M6 12h78M136 12h78" stroke-opacity=".7"/><path transform="translate(98 0) scale(.24)" d="M50.0 0.0L61.5 22.3L85.4 14.6L77.7 38.5L100.0 50.0L77.7 61.5L85.4 85.4L61.5 77.7L50.0 100.0L38.5 77.7L14.6 85.4L22.3 61.5L0.0 50.0L22.3 38.5L14.6 14.6L38.5 22.3z" fill="#D4AF37" fill-opacity=".9" stroke="none"/>' +
        '<circle cx="88" cy="12" r="2" fill="#D4AF37" stroke="none"/><circle cx="132" cy="12" r="2" fill="#D4AF37" stroke="none"/></g></svg>';

    /* One icon per door, inline SVG, a thin gold line on the launcher's own 24 grid, no cross and no plus anywhere.
       Nothing is fetched and no picture ships: these strings are the icons. */
    var DICON = {
        1: '<path d="M12 20.4S3.9 15.3 3.9 9.9A4.5 4.5 0 0 1 12 7.2a4.5 4.5 0 0 1 8.1 2.7c0 5.4-8.1 10.5-8.1 10.5z"/>',
        2: '<path d="M4.5 9.5h11a4.2 4.2 0 0 1 0 8.4H9.5"/><path d="M8.2 5.5l-4 4 4 4"/>',
        3: '<path d="M2.6 19.4l5.6-9.2 3.4 5.4 2.1-3.1 5.3 6.9z"/><path d="M8.2 10.2l1.9 3.1"/>',
        4: '<path d="M2.6 12s3.7-6.2 9.4-6.2S21.4 12 21.4 12s-3.7 6.2-9.4 6.2S2.6 12 2.6 12z"/><circle cx="12" cy="12" r="2.6"/>',
        5: '<path d="M7 3.6h10M7 20.4h10"/><path d="M8.2 3.6c0 4.2 3.8 5.6 3.8 8.4 0 2.8-3.8 4.2-3.8 8.4"/><path d="M15.8 3.6c0 4.2-3.8 5.6-3.8 8.4 0 2.8 3.8 4.2 3.8 8.4"/>',
        6: '<path d="M12 20.4v-6.6"/><path d="M12 13.8c0-3.1 2.3-5.6 5.6-5.6 0 3.4-2.3 5.6-5.6 5.6z"/><path d="M12 15.6c0-2.7-2-4.9-4.9-4.9 0 3 2 4.9 4.9 4.9z"/><path d="M7.6 20.4h8.8"/>',
        7: '<path d="M12 3.4l4.6 9.6-4.6 7.6-4.6-7.6z"/><path d="M12 10.2v5.6"/><circle cx="12" cy="13" r="0.9"/>',
        8: '<path d="M4.2 5.4h15.6v11H9.6l-5.4 4z"/><path d="M8 9.2h8M8 12.6h5"/>',
        9: '<circle cx="12" cy="3.7" r="1.6"/><path d="M12 5.3v1.2"/><path d="M4.6 8.8c4.8-2 10-2 14.8 0"/><path d="M4.6 8.8l-1.8 4.4h3.6z"/><path d="M19.4 8.8l-1.8 4.4h3.6z"/>',
        10: '<circle cx="8.2" cy="8.2" r="3.6"/><path d="M10.8 10.8l8.2 8.2"/><path d="M15.4 15.4l2.3-2.3M17.7 17.7l2.3-2.3"/>',
        11: '<path d="M3.6 11.6L12 4.6l8.4 7"/><path d="M5.6 11v8.6h12.8V11"/><path d="M12 17.4s-2.7-1.6-2.7-3.3a1.55 1.55 0 0 1 2.7-.9 1.55 1.55 0 0 1 2.7.9c0 1.7-2.7 3.3-2.7 3.3z"/>',
        12: '<circle cx="8.6" cy="8.2" r="2.7"/><path d="M3.4 20c0-3.1 2.3-5.2 5.2-5.2s5.2 2.1 5.2 5.2"/><circle cx="17" cy="9.6" r="2.2"/><path d="M13.6 19.8c.4-2.4 1.7-3.9 3.4-3.9 1.8 0 3 1.2 3.4 3.2"/>',
        13: '<circle cx="12" cy="3.8" r="1.4"/><path d="M12 5.2v1.2"/><path d="M8.6 6.4h6.8l1.4 9H7.2z"/><path d="M7.2 15.4h9.6l-1 3.4H8.2z"/><circle cx="12" cy="10.8" r="1.5"/>',
        14: '<circle cx="12" cy="7.2" r="2.8"/><path d="M5.6 16.4c1.8-1.6 3.6-2.4 6.4-2.4s4.6.8 6.4 2.4"/><path d="M4.6 19.6h14.8"/>',
        15: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.6v9.2"/><path d="M8.4 13.2L12 16.8l3.6-3.6"/>',
        16: '<path d="M5.4 9.4h10.2v4.8a3.8 3.8 0 0 1-3.8 3.8H9.2a3.8 3.8 0 0 1-3.8-3.8z"/><path d="M15.6 10.8h1.6a2.3 2.3 0 0 1 0 4.6h-1.6"/><path d="M4.4 20.4h12.4"/>',
        17: '<path d="M6.4 20.4V4.6h11.2v15.8"/><path d="M4.4 20.4h15.2"/><circle cx="14.8" cy="12.6" r="1.1"/>',
        18: '<circle cx="12" cy="12" r="8.4"/><path d="M15.6 8.4l-2.1 5.1-5.1 2.1 2.1-5.1z"/>',
        19: '<circle cx="12.0" cy="3.8" r="1.15"/><circle cx="16.5" cy="5.7" r="1.15"/><circle cx="18.4" cy="10.2" r="1.15"/><circle cx="16.5" cy="14.7" r="1.15"/><circle cx="12.0" cy="16.6" r="1.15"/><circle cx="7.5" cy="14.7" r="1.15"/><circle cx="5.6" cy="10.2" r="1.15"/><circle cx="7.5" cy="5.7" r="1.15"/><path d="M12 16.9v2.2"/><circle cx="12" cy="20.2" r="1.3"/>',
        20: '<circle cx="12" cy="12" r="8.4"/><path d="M6.1 17.9L17.9 6.1"/>'
    };
    function iconSvg(id) {
        return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            (DICON[id] || DICON[1]) + '</svg>';
    }

    /* The frame: every value below is the Wisdom window's own (js/hikam.js, ensureCss), so the two windows look alike. */
    /* v8.9.119: one saved theme for the Wisdom window and the hadith window (Settings > Appearance) */
    function readerTheme() {
        var t = APL.sys && APL.sys.pref ? APL.sys.pref("readerTheme") : "";
        return (t === "emerald" || t === "royal" || t === "calm-blue" || t === "calm-olive") ? t : "classic";
    }
    /* v8.9.119: the reader's own type size and ink colour, the same two prefs the Wisdom window reads.
       readerFontSize is the size a short text gets (56 = the size it always had); long texts keep their step-down. */
    function sizePref() { var v = Number(APL.sys && APL.sys.pref ? APL.sys.pref("readerFontSize") : 0); return (v >= 32 && v <= 56) ? v / 56 : 1; }
    /* v8.9.119: the two approved designs (navy & gold, dark olive) carry their own reading scale: the hadith is set
       at 58px / weight 600 / line-height 1.9. A hadith longer than the card still steps down to fit. */
    function themeBase() { var t = readerTheme(); return (t === "calm-blue" || t === "calm-olive") ? 58 : 0; }
    var INK = { cream: "#F3E7CF", gold: "#E8C86A", sand: "#DCC9A2", ivory: "#FFF4E0" };
    function inkPref() { var c = APL.sys && APL.sys.pref ? APL.sys.pref("readerFontColor") : ""; return INK[c] || ""; }
    function applyReaderTheme() {
        if (!box) return;
        var t = readerTheme();
        if (t === "classic") box.removeAttribute("data-rt"); else box.setAttribute("data-rt", t);
    }
    /* v8.9.119: CH+ / CH- change the hadith window's theme and save it. It is the same saved pref (readerTheme)
       that the Wisdom window and Settings > Appearance use, so changing it here changes it there too. */
    var RT = ["classic", "emerald", "royal", "calm-blue", "calm-olive"];
    var RTNAME = { classic: ["الحالي", "Current"], emerald: ["زمردي ليلي", "Emerald night"], royal: ["كحلي ملكي", "Royal navy"],
        "calm-blue": ["كحلي وذهبي", "Navy and gold"], "calm-olive": ["زيتوني غامق", "Dark olive"] };
    function cycleTheme(dir) {
        var cur = readerTheme();
        var next = RT[(RT.indexOf(cur) + (dir > 0 ? 1 : RT.length - 1)) % RT.length];
        if (APL.sys && APL.sys.setPref) APL.sys.setPref("readerTheme", next);
        applyReaderTheme();
        var n = RTNAME[next] || ["", ""];
        if (APL.toast) APL.toast(T("ثيم الحديث: ", "Hadith theme: ") + T(n[0], n[1]), true);
        return next;
    }
    var themeHooked = false;
    function hookTheme() {
        if (themeHooked || !(APL.sys && APL.sys.onPref)) return;
        themeHooked = true;
        APL.sys.onPref("readerTheme", applyReaderTheme);
        APL.sys.onPref("readerFontSize", function () { if (st && st.view === "read") paintRead(); });
        APL.sys.onPref("readerFontColor", function () { if (st && st.view === "read") paintRead(); });
    }
    function ensureCss() {
        if (cssDone) return; cssDone = true;
        var s = el("style"); s.setAttribute("data-riyad", "1");
        s.appendChild(document.createTextNode(
            "@font-face{font-family:'RdAmiri';src:url(fonts/amiri.woff2) format('woff2');font-weight:400;font-display:swap}" +
            ".rd-box{--rd:232,182,76;position:fixed;left:120px;top:60px;right:120px;bottom:60px;z-index:9000;display:flex;flex-direction:column;overflow:hidden;" +
            "background:radial-gradient(ellipse 70% 62% at 50% 38%,rgba(var(--rd),.20) 0%,rgba(var(--rd),.05) 55%,transparent 80%),linear-gradient(180deg,#241a20 0%,#1a1116 50%,#0f0a0d 100%);" +
            "border:2px solid #b17c6a;border-radius:28px;color:#f5ead6;transition:background .6s ease}" +
            "body.perf .rd-box{background:#1c1317}" +
            ".rd-head{position:relative;z-index:2;padding:22px 52px 0;display:flex;align-items:center;justify-content:space-between;gap:24px}" +
            ".rd-head h1{margin:0;font-size:34px;font-weight:600;color:#E8C86A;letter-spacing:.5px;overflow:hidden;line-height:1.22;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere}" +
            ".rd-head span{flex:0 0 auto;font-size:28px;font-weight:700;background:rgba(0,0,0,.45);padding:4px 18px;border-radius:999px;font-variant-numeric:tabular-nums}" +
            ".rd-stage{position:relative;flex:1;min-height:0;display:flex;justify-content:center}" +
            ".rd-niche{position:absolute;top:6px;bottom:14px;width:1300px;border:2px solid rgba(232,182,76,.62);border-bottom-width:1px;border-radius:650px 650px 22px 22px / 380px 380px 22px 22px;" +
            "box-shadow:inset 0 0 110px rgba(var(--rd),.16),inset 0 0 0 1px rgba(212,175,55,.4),0 30px 60px rgba(0,0,0,.7);background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.012))}" +
            ".rd-niche::before{content:'';position:absolute;inset:14px;border:1px solid rgba(232,182,76,.30);border-radius:636px 636px 12px 12px / 366px 366px 12px 12px}" +
            ".rd-col{position:relative;z-index:1;width:1000px;flex:0 0 1000px;min-height:0;display:flex;flex-direction:column;align-items:center;margin:0 auto}" +
            /* a hadith runs longer than a wisdom: the reading column takes the Wisdom plaque's width, not its 1000px */
            ".rd-col--wide{width:1380px;flex:0 0 1380px}" +
            ".rd-medal{position:relative;z-index:1;width:168px;height:168px;margin:14px auto 0;display:flex;align-items:center;justify-content:center;flex:0 0 auto}" +
            ".rd-star{position:absolute;inset:0;width:100%;height:100%;animation:rdspin 90s linear infinite}" +
            ".rd-medal::before{content:'';position:absolute;inset:-56px;border-radius:50%;opacity:.25;background:radial-gradient(circle,rgba(212,175,55,.9),transparent 68%)}" +
            ".rd-ico{position:relative;color:#f3d489;display:flex;filter:drop-shadow(0 2px 10px rgba(var(--rd),.6))}.rd-ico svg{width:92px;height:92px}" +
            ".rd-body{position:relative;flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}" +
            ".rd-text{font-family:'RdAmiri',serif;line-height:1.75;flex:0 1 auto;min-height:0;max-width:1180px;margin:0 auto;text-align:justify;text-align-last:center;overflow-y:auto;overflow-x:hidden;color:#fffaf0;text-shadow:0 2px 12px rgba(0,0,0,.75);scrollbar-width:none;-ms-overflow-style:none}" +
            ".rd-text::-webkit-scrollbar{width:0;height:0}" +
            /* the English translation reads left to right, in a Latin face, at the same size and colour as the Arabic */
            ".rd-text.rd-en{direction:ltr;text-align:left;text-align-last:left;font-family:Georgia,'Times New Roman','RdAmiri',serif;line-height:1.62}" +
            /* a hadith longer than the screen scrolls: a gold rail on the edge and a clear "more" mark below */
            ".rd-rail{position:absolute;left:2px;top:6%;bottom:6%;width:6px;border-radius:3px;background:rgba(232,182,76,.18)}" +
            ".rd-rail__t{position:absolute;left:0;width:6px;border-radius:3px;background:#E8C86A;box-shadow:0 0 12px rgba(232,200,106,.8);transition:top .18s ease,height .18s ease}" +
            ".rd-more{position:absolute;left:50%;bottom:-10px;transform:translateX(-50%);font-size:24px;font-weight:700;line-height:1;color:#E8C86A;padding:6px 14px;border-radius:999px;background:rgba(20,14,18,.85);box-shadow:0 0 16px rgba(0,0,0,.7)}" +
            "body.perf .rd-rail__t{transition:none}" +
            ".rd-foot2{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;padding-bottom:30px}" +
            ".rd-orn{width:220px;height:24px;opacity:.9}" +
            ".rd-src{margin-top:8px;font-size:30px;font-weight:700;color:#E8C86A;text-align:center;max-width:1180px;line-height:1.45}" +
            ".rd-srcnote{display:block;font-size:24px;font-weight:400;color:#cfc7b4}" +
            ".rd-foot{position:relative;z-index:2;padding:6px 52px 18px;font-size:28px;font-weight:700;color:#fff;text-align:center}" +
            ".rd-srcline{position:relative;z-index:2;padding:2px 52px 0;font-size:22px;font-weight:600;color:rgba(232,200,106,.82);text-align:center;letter-spacing:.2px}" +
            ".rd-pat{position:absolute;inset:0;pointer-events:none;opacity:.9;background:radial-gradient(circle at 50% 50%,rgba(var(--rd),.13) 0 2px,transparent 3px) 0 0/46px 46px}" +
            ".rd-in{animation:rdin .55s cubic-bezier(.2,.7,.2,1)}" +
            "@keyframes rdin{from{opacity:.25;transform:translateY(14px)}to{opacity:1;transform:none}}" +
            "@keyframes rdspin{to{transform:rotate(360deg)}}" +
            "body.perf .rd-star,body.perf .rd-in{animation:none}" +
            /* the hadiths of a door: the Wisdom home's tile glass, one row each */
            ".rd-box.rd-list .rd-niche{display:none}" +
            ".rd-box.rd-list .rd-col{padding-top:14px}" +
            ".rd-rows{width:100%;flex:1;min-height:0;display:flex;flex-direction:column;gap:12px;overflow-y:auto;overflow-x:hidden;padding:8px 0 10px;scrollbar-width:none;-ms-overflow-style:none}" +
            ".rd-rows::-webkit-scrollbar{width:0;height:0}" +
            ".rd-row{position:relative;flex:0 0 auto;display:flex;align-items:center;gap:22px;padding:16px 26px;border-radius:18px;box-sizing:border-box;direction:ltr;" +
            "background:linear-gradient(160deg,rgba(255,255,255,.15) 0%,rgba(255,255,255,.055) 52%,rgba(232,182,76,.07) 100%);border:1px solid rgba(232,182,76,.3);" +
            "box-shadow:inset 0 1px 0 rgba(255,255,255,.22),inset 0 -1px 0 rgba(0,0,0,.18),0 12px 30px rgba(0,0,0,.3)}" +
            ".rd-row__n{flex:0 0 auto;min-width:86px;font-size:30px;font-weight:700;color:#e8c98a;text-align:center;font-variant-numeric:tabular-nums}" +
            ".rd-row__w{min-width:0;flex:1;direction:rtl;text-align:right}" +
            ".rd-row__b{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;font-size:26px;font-weight:600;line-height:1.42;color:#f6f1e6;white-space:normal;overflow-wrap:anywhere}" +
            ".rd-row__s{display:block;font-size:20px;color:rgba(232,182,76,.9);font-weight:600;margin-top:4px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}" +
            /* the tile focus: gold fill and a 4px gold edge, the same colours as the Wisdom home; a full-width row does not scale */
            ".rd-row.is-focused{border:4px solid #E8C86A;background:linear-gradient(160deg,#F0D27A,#D4AF37);box-shadow:0 0 0 4px rgba(20,14,18,.9),0 0 40px rgba(232,200,106,.9),0 20px 40px rgba(0,0,0,.55)}" +
            ".rd-row.is-focused .rd-row__n,.rd-row.is-focused .rd-row__b,.rd-row.is-focused .rd-row__s{color:#14100a}" +
            ".rd-empty{padding:40px;text-align:center;font-size:28px;opacity:.8}" +
            "body.rd-modal .aplpage__title,body.rd-modal .aplpage__sub{visibility:hidden}" +
            /* v8.9.119: a long press on OK opens the hadith's short meaning in the same frame. The text comes only from the
               data (a "meaning" field); with no meaning the panel says so. The launcher never writes a meaning itself. */
            ".rd-mean{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);z-index:6;width:1180px;max-width:calc(100% - 90px);box-sizing:border-box;border-radius:32px;padding:30px 44px 34px;background:linear-gradient(160deg,rgba(30,26,22,.94),rgba(16,14,12,.97));border:2px solid rgba(232,200,106,.55);box-shadow:0 30px 70px rgba(0,0,0,.62),inset 0 1px 0 rgba(255,255,255,.10);color:#F7F1E3;text-align:right;direction:rtl}" +
            ".rd-mean__h{display:flex;align-items:center;justify-content:space-between;gap:16px;margin:0 0 14px;color:#F2D492;font-size:28px;font-weight:700}" +
            ".rd-mean__t{font-family:'RdAmiri',serif;font-size:34px;line-height:1.85;max-height:46vh;overflow-y:auto;scrollbar-width:none;-ms-overflow-style:none}" + ".rd-mean__t::-webkit-scrollbar{width:0;height:0}" + ".rd-mean__s{margin-top:16px;font-size:28px;font-weight:600;color:rgba(201,191,169,.92);line-height:1.4}" +
            ".rd-mean__e{color:#C9BFA9;font-size:30px;line-height:1.7}" +
            /* v8.9.119: the source page under the source line, and the «excerpt» note when the commentary was cut */
            ".rd-mean__u{margin-top:6px;font-size:28px;font-weight:600;color:rgba(201,191,169,.78);direction:ltr;text-align:left;word-break:break-all;line-height:1.35}" +
            ".rd-mean__cut{margin-top:10px;font-size:28px;font-weight:700;color:#E8C86A;opacity:.95}" +
            ".rd-mean__hint{color:rgba(242,212,146,.72);font-size:22px;font-weight:600}" +
            ".rd-mean--none .rd-mean__t{color:#C9BFA9}" +
            /* v8.9.119: the word glosses of a hadith with no commentary: word in gold, meaning beside it, scrolled
               inside the panel; the «لا شرح متاح» line is a small note under them, never the panel's headline */
            ".rd-mean__gl{margin:0 0 10px;font-size:28px;font-weight:700;color:#F2D492}" +
            ".rd-mean__gl-list{max-height:46vh;overflow-y:auto;scrollbar-width:none;-ms-overflow-style:none;display:flex;flex-direction:column;gap:10px}" +
            ".rd-mean__gl-list::-webkit-scrollbar{width:0;height:0}" +
            ".rd-mean__gl-list.is-more{-webkit-mask-image:linear-gradient(180deg,#000 calc(100% - 30px),transparent);mask-image:linear-gradient(180deg,#000 calc(100% - 30px),transparent)}" +
            ".rd-mean__grow{display:flex;gap:20px;align-items:baseline;font-family:'RdAmiri',serif;font-size:32px;line-height:1.6}" +
            ".rd-mean__gk{flex:0 0 auto;min-width:220px;color:#E8C86A;font-weight:700}" +
            ".rd-mean__gv{flex:1;color:#F7F1E3}" +
            ".rd-mean__na{margin-top:12px;font-size:28px;font-weight:600;color:#C9BFA9;opacity:.85}" +
            ".rd-in-mean{animation:rdmean .22s ease}" +
            "@keyframes rdmean{from{opacity:0;transform:translateX(-50%) translateY(10px)}to{opacity:1;transform:translateX(-50%)}}" +
            "body.perf .rd-in-mean{animation:none}"));
        document.head.appendChild(s);
    }

    function loadJSON(path, cb) {
        function xhr() {
            var r = new XMLHttpRequest();
            r.open("GET", path, true);
            r.onload = function () { try { cb(null, JSON.parse(r.responseText)); } catch (err) { cb(err); } };
            r.onerror = function () { cb(new Error("XHR failed")); };
            r.send();
        }
        if (APL.fetchJSON) APL.fetchJSON(path, 10000).then(function (d) { cb(null, d); }, xhr); else xhr();
    }

    /* one load for the page grid and the window */
    function load(cb) {
        if (data) { cb(true); return; }
        waiting.push(cb);
        if (waiting.length > 1) return;
        loadJSON(FILE, function (e, d) {
            /* the file ships as one deflate stream: APL.packData turns it back into the objects below */
            if (!e && d && APL.packData) d = APL.packData.riyad(d);
            var ok = !e && d && d.hadiths && d.doors;
            if (ok) data = d;
            var q = waiting; waiting = [];
            for (var i = 0; i < q.length; i++) { try { q[i](!!ok); } catch (err) {} }
        });
    }
    /* English: the sunnah.com translation that ships inside the data file, shown only when the app's language is
       English and that hadith has one. A hadith whose translation could not be verified keeps its Arabic text. */
    function enOf(it) { return (!ar() && it && it.en) ? it.en : ""; }
    function bodyOf(it) { return enOf(it) || ((it && it.text) || ""); }
    function doors() { return (data && data.doors) || []; }
    function hadithsOf(di) {
        var out = [], d = (data && data.hadiths) || [], i;
        for (i = 0; i < d.length; i++) if (d[i] && d[i].door === di) out.push(d[i]);
        return out;
    }
    function nameOf(d) {
        if (!d) return "";
        return ar() ? (d.name_ar || d.name || "") : TX(d.name_en || d.name_ar || d.name || "");
    }
    function doorOf(di) {
        var d = doors(), i;
        for (i = 0; i < d.length; i++) if (d[i].id === di) return d[i];
        return null;
    }

    function readStore() { try { var o = JSON.parse(global.localStorage.getItem(KEY) || "null"); return (o && typeof o === "object") ? o : {}; } catch (e) { return {}; } }
    function saveStore(o) { try { global.localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
    function remember() { if (st) saveStore({ door: st.di, had: st.hi }); }

    function showFocus(list, i) {
        for (var k = 0; k < list.length; k++) list[k].classList.remove("is-focused");
        var n = list[i]; if (!n) return;
        n.classList.add("is-focused");
        if (n.scrollIntoView) { try { n.scrollIntoView({ block: "nearest" }); } catch (e) { n.scrollIntoView(false); } }
    }
    function restart(node, cls) { if (!node) return; node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); }
    /* the first words of a hadith, for the list: enough to know which one it is, never the whole text */
    function snip(t, n) {
        var s = String(t || "").replace(/\s+/g, " ").trim();
        if (s.length <= n) return s;
        s = s.slice(0, n);
        var sp = s.lastIndexOf(" ");
        if (sp > n * 0.6) s = s.slice(0, sp);
        return s + "\u2026";
    }

    /* ---------------- the hadiths of a door ---------------- */
    function paintList() {
        st.view = "list";
        var items = st.items;
        box.classList.add("rd-list");
        st.h1.textContent = nameOf(doorOf(st.di)) || T("باب", "Door");
        st.hs.textContent = dg(items.length) + " " + T("حديثًا", "hadiths");
        st.foot.textContent = T("موافق: فتح الحديث · ▲▼ التنقل · رجوع للأبواب", "OK: open the hadith · Up Down: move · Back: the doors");
        st.col.className = "rd-col rd-col--wide";
        st.col.innerHTML = "";
        var rows = el("div", "rd-rows");
        st.focusEls = [];
        if (!items.length) rows.appendChild(el("div", "rd-empty", T("لا أحاديث في هذا الباب بعد", "No hadiths in this door yet")));
        items.forEach(function (it, j) {
            var r = el("div", "rd-row"), prev = j ? items[j - 1] : null, newBab = !prev || prev.bab !== it.bab;
            r.innerHTML = '<span class="rd-row__n">' + dg(it.id) + '</span><span class="rd-row__w"><span class="rd-row__b">' + esc(bodyOf(it)) + '</span>' +
                '<span class="rd-row__s">' + esc(newBab ? (it.bab || "") : T("موافق للقراءة", "OK to read")) + '</span></span>';
            rows.appendChild(r);
            st.focusEls.push(r);
        });
        st.col.appendChild(rows);
        st.fi = Math.max(0, Math.min(st.focusEls.length - 1, st.fi || 0));
        if (st.focusEls.length) showFocus(st.focusEls, st.fi);
        restart(st.col, "rd-in");
        remember();
    }

    /* ---------------- one hadith ---------------- */
    /* ---------------- the short meaning (long press on OK) ----------------
       The launcher never writes a meaning: it shows data[].meaning when the data agent has put one there, and says
       "no explanation available" when it has not. Nothing is invented, and nothing is fetched. */
    function meaningOf(it) {
        if (!it) return "";
        /* v8.9.119: the full commentary (meaning_full, from an-Nawawi / Ibn Uthaymeen / Dalil al-Falihin) comes first;
           the older short meaning stays as the fallback so the records that have only that still read the same */
        var m = it.meaning_full || it.meaning;
        if (m && typeof m === "object") m = m.ar || m.text || "";
        return typeof m === "string" ? m.trim() : "";
    }
    function hideMean() {
        if (!st) return;
        st.mean = false;
        st.gl = null;
        if (st.meanEl && st.meanEl.parentNode) st.meanEl.parentNode.removeChild(st.meanEl);
        st.meanEl = null;
    }
    function showMean() {
        if (!st || st.view !== "read" || !box) return;
        hideMean();
        var it = st.items[st.hi], m = meaningOf(it);
        var p = el("div", "rd-mean rd-in-mean" + (m ? "" : " rd-mean--none"));
        var h = el("div", "rd-mean__h");
        var hl = el("span", "", T("شرح الحديث", "The hadith explained"));
        var hint = el("span", "rd-mean__hint", T("أي زر يقفل", "any key closes"));
        h.appendChild(hl); h.appendChild(hint);
        p.appendChild(h);
        if (!m) {
            /* v8.9.119: no commentary for this hadith, so the panel shows what the file does have - the hadith's own
               word glosses (the field "gloss": pairs of word and meaning) - and «لا شرح متاح» becomes one small line
               underneath them instead of the big line across the middle of the window. */
            var gl = it.gloss || [];
            if (gl.length) {
                p.appendChild(el("div", "rd-mean__gl", T("معاني الكلمات الغريبة", "Difficult words") + " (" + dg(gl.length) + ")"));
                var gwrap = el("div", "rd-mean__gl-list");
                gwrap.setAttribute("dir", "rtl");
                gl.forEach(function (pair) {
                    var row = el("div", "rd-mean__grow");
                    row.appendChild(el("span", "rd-mean__gk", String(pair[0] || "")));
                    row.appendChild(el("span", "rd-mean__gv", String(pair[1] || "")));
                    gwrap.appendChild(row);
                });
                p.appendChild(gwrap);
            }
            p.appendChild(el("div", "rd-mean__na", T("لا شرح متاح", "No explanation available")));
            box.appendChild(p);
            st.meanEl = p; st.mean = true;
            /* a hadith can carry 20+ glosses: the list scrolls with up/down and the hint says so */
            st.gl = gwrap || null;
            if (gwrap && gwrap.scrollHeight > gwrap.clientHeight + 1) {
                hint.textContent = T("▲▼ للتمرير · أي زر يقفل", "Up Down: scroll · any key closes");
                gwrap.className += " is-more";   /* the last row fades, so a cut row reads as «more below» */
            }
            return;
        }
        var t = el("div", "rd-mean__t", m);
        t.setAttribute("dir", "rtl");
        p.appendChild(t);
        /* the source, from the data: «المصدر: الدرر السنية» or «إسلام ويب» by the record's own source_url */
        if (m && it.meaningSrc) p.appendChild(el("div", "rd-mean__s", T("المصدر: ", "Source: ") + it.meaningSrc));
        /* v8.9.119: the source page, as a small line under the source (the TV has no browser: the address is shown, not opened) */
        if (m && it.meaningUrl) {
            var u = el("div", "rd-mean__u", it.meaningUrl);
            u.setAttribute("dir", "ltr");
            p.appendChild(u);
        }
        /* a cut commentary says so, so nobody thinks the explanation ends there */
        if (m && it.meaningCut) p.appendChild(el("div", "rd-mean__cut", T("مقتطف، والباقي في المصدر", "An excerpt; the rest is at the source")));
        box.appendChild(p);
        st.meanEl = p; st.mean = true;
    }
    function paintRead() {
        var it = st.items[st.hi], i;
        hideMean();
        st.view = "read";
        box.classList.remove("rd-list");
        st.h1.textContent = nameOf(doorOf(st.di)) || T("باب", "Door");
        st.hs.textContent = dg(st.hi + 1) + " / " + dg(st.items.length);
        st.foot.textContent = T("◀▶ الحديث السابق والتالي · ▲▼ باب · أزرار القنوات: الثيم · رجوع للقائمة", "Left Right: previous and next hadith · Up Down: door · channel keys: theme · Back: the list");
        st.col.className = "rd-col rd-col--wide";
        st.col.innerHTML = "";
        var medal = el("div", "rd-medal"), ico = el("div", "rd-ico");
        medal.innerHTML = STAR;
        ico.innerHTML = iconSvg(st.di);
        medal.appendChild(ico);
        var body = el("div", "rd-body"), tx = el("div", "rd-text");
        var shown = bodyOf(it), inEnglish = !!enOf(it);
        tx.setAttribute("dir", inEnglish ? "ltr" : "rtl");
        if (inEnglish) tx.className = "rd-text rd-en";
        tx.textContent = shown;
        body.appendChild(tx);
        var f2 = el("div", "rd-foot2");
        var orn = el("div"); orn.innerHTML = ORN; f2.appendChild(orn.firstChild);
        var src = el("div", "rd-src", it.bab || "");
        var note = el("span", "rd-srcnote", T("رياض الصالحين · النووي", "Riyad as-Salihin, by al-Nawawi"));
        src.appendChild(note);
        /* the translation is shown as published, with its own source line, the same way the page marks its sources */
        if (inEnglish) src.appendChild(el("span", "rd-srcnote", T("الترجمة: sunnah.com", "Translation: sunnah.com")));
        f2.appendChild(src);
        st.col.appendChild(medal); st.col.appendChild(body); st.col.appendChild(f2);
        st.text = tx; st.bodyEl = body;
        /* the Wisdom window's own type scale, then step down until the whole hadith fits - nothing is cut.
           A hadith longer than the screen drops the medallion first, so the text gets the height the medallion held. */
        var n = shown.length, fs = Math.round((themeBase() || Math.round(fontFor(n) * 1.12)) * sizePref());
        tx.style.fontSize = fs + "px";
        var ink = inkPref(); if (ink) tx.style.color = ink;
        var fsFloor = Math.min(fs, 34);
        while (fs > fsFloor && tx.scrollHeight > tx.clientHeight + 1) { fs -= 2; tx.style.fontSize = fs + "px"; }
        /* still taller than the screen at the smallest comfortable size (the long stories): read it by scrolling */
        st.rail = null; st.more = null;
        if (tx.scrollHeight > tx.clientHeight + 1) {
            var rail = el("div", "rd-rail"), thumb = el("div", "rd-rail__t");
            rail.appendChild(thumb); body.appendChild(rail);
            st.rail = rail; st.thumb = thumb;
            var more = el("div", "rd-more", "\u25bc"); body.appendChild(more); st.more = more;
            st.foot.textContent = T("▲▼ للتمرير · ◀▶ الحديث السابق والتالي · رجوع للقائمة", "Up Down: scroll · Left Right: previous and next hadith · Back: the list");
            tx.scrollTop = 0;
            updateRail();
        }
        restart(body, "rd-in");
        remember();
    }
    /* even lines: the text block never runs past the arch's inner edge, and the column is as wide as it can be
       while the last line still fills most of the line above it (a hadith does not end on one short word).
       The same rule for a short hadith and for a long one - only the font size differs. */
    /* the rail: where the reader is in a long hadith, and whether there is more below */
    function updateRail() {
        if (!st || !st.thumb || !st.text) return;
        var t = st.text, h = t.clientHeight, sh = t.scrollHeight;
        if (!sh) return;
        var track = st.rail.clientHeight || h;
        var th = Math.max(40, Math.round(track * h / sh));
        var max = sh - h;
        var pos = max > 0 ? (t.scrollTop / max) : 0;
        st.thumb.style.height = th + "px";
        st.thumb.style.top = Math.round(pos * (track - th)) + "px";
        var atEnd = t.scrollTop >= max - 2;
        if (st.more) st.more.style.display = atEnd ? "none" : "block";
    }
    function scrollText(dir) {
        if (!st || !st.text) return false;
        var t = st.text, h = t.clientHeight, sh = t.scrollHeight;
        if (sh <= h + 1) return false;
        var max = sh - h;
        if (dir > 0 && t.scrollTop >= max - 2) return false;
        if (dir < 0 && t.scrollTop <= 1) return false;
        /* whole lines, so a line is never cut in half at the top of the screen */
        var lh = parseFloat(window.getComputedStyle(t).lineHeight) || 40;
        var step = Math.max(lh, Math.floor((h * 0.8) / lh) * lh);
        t.scrollTop = Math.max(0, Math.min(max, t.scrollTop + dir * step));
        updateRail();
        return true;
    }
    function fontFor(n) { return n <= 90 ? 68 : n <= 170 ? 56 : n <= 260 ? 47 : n <= 350 ? 41 : 36; }

    /* ---------------- keys ---------------- */
    function onKey(e) {
        var c = e.keyCode, K = APL.KEY;
        if (c === 447 || c === 448 || c === 449) return;
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        if (!st) return;
        /* v8.9.119: CH+ / CH- = the reader theme (classic / emerald / royal), saved at once */
        if (c === 427 || c === 428) { cycleTheme(c === 427 ? 1 : -1); return; }
        var now = Date.now();
        if (e.repeat && st._lk === c && now - st._lt < 220) return;   /* a held key moves at a readable pace */
        st._lk = c; st._lt = now;
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) {
            if (st.view === "read") { st.fi = st.hi; paintList(); return; }
            close(); return;
        }
        if (st.view === "list") {
            var m = st.focusEls.length;
            if (c === K.DOWN || c === K.RIGHT) { if (m) { st.fi = Math.min(m - 1, st.fi + 1); showFocus(st.focusEls, st.fi); } }
            else if (c === K.UP || c === K.LEFT) { if (m) { st.fi = Math.max(0, st.fi - 1); showFocus(st.focusEls, st.fi); } }
            else if (c === K.ENTER || c === 34) { if (m) { st.hi = st.fi; paintRead(); } }
        } else if (st.view === "read") {
            var last = st.items.length - 1;
            /* the meaning panel: up/down scroll the word glosses when they run past the panel, any other key closes it */
            if (st.mean) {
                if (st.gl && (c === K.DOWN || c === K.UP)) {
                    var glEl = st.gl, glMax = glEl.scrollHeight - glEl.clientHeight;
                    if (glMax > 1) {
                        var glStep = Math.round(glEl.clientHeight * 0.8);
                        glEl.scrollTop = Math.max(0, Math.min(glMax, glEl.scrollTop + (c === K.DOWN ? glStep : -glStep)));
                        return;
                    }
                }
                hideMean(); return;
            }
            /* a long hadith is read by scrolling first: down at the end, or up at the top, moves to the next hadith */
            if (c === K.RIGHT) { st.hi = st.hi >= last ? 0 : st.hi + 1; paintRead(); }
            else if (c === K.LEFT) { st.hi = st.hi <= 0 ? last : st.hi - 1; paintRead(); }
            else if (c === K.ENTER || c === 34) {
                /* v8.9.119: a tap moves on (or scrolls) on keyup; a hold of 650 ms opens the short meaning instead */
                if (st.mean) { hideMean(); return; }
                if (e.repeat) return;
                st._enterPending = true; st._held = false;
                st._hold = setTimeout(function () { if (!st) return; st._hold = null; st._held = true; showMean(); }, 650);
                return;
            }
            else if (c === K.DOWN) {
                if (scrollText(1)) { /* scrolled */ }
                else { st.hi = st.hi >= last ? 0 : st.hi + 1; paintRead(); }
            }
            else if (c === K.UP || c === 33) {
                if (scrollText(-1)) { /* scrolled */ }
                else { st.hi = st.hi <= 0 ? last : st.hi - 1; paintRead(); }
            }
        }
        if (APL.sound && APL.sound.tick && c >= 37 && c <= 40) APL.sound.tick();
    }

    function onKeyUp(e) {
        if (!st) return;
        var K = APL.KEY;
        if (e.keyCode !== K.ENTER && e.keyCode !== 34) return;
        if (st._hold) { clearTimeout(st._hold); st._hold = null; }
        if (!st._enterPending) return;
        st._enterPending = false;
        if (st._held) { st._held = false; return; }   /* the hold already opened the meaning */
        if (st.view !== "read") { if (st.focusEls && st.focusEls.length) { st.hi = st.fi; paintRead(); } return; }
        if (scrollText(1)) return;
        st.hi = st.hi >= st.items.length - 1 ? 0 : st.hi + 1;
        paintRead();
    }

    function openDoor(di, startHi) {
        ensureCss();
        if (box) close();
        load(function (ok) {
            if (!ok) return;
            st = { view: "list", di: di, hi: startHi || 0, fi: startHi || 0 };
            st.items = hadithsOf(di);
            box = el("div", "rd-box apl-gbox rd-list");
            hookTheme(); applyReaderTheme();
            var pat = el("div", "rd-pat"); box.appendChild(pat);
            var head = el("div", "rd-head"); st.h1 = el("h1"); st.hs = el("span");
            head.appendChild(st.h1); head.appendChild(st.hs);
            var stage = el("div", "rd-stage"), niche = el("div", "rd-niche"), col = el("div", "rd-col rd-col--wide");
            stage.appendChild(niche); stage.appendChild(col);
            /* v8.9.267: the source is named on the page itself, in both languages, on every screen of it:
               the hadith text and the English translation come from sunnah.com. */
            var srcLine = el("div", "rd-srcline",
                T("المصدر: sunnah.com — النص والترجمة الإنجليزية", "Source: sunnah.com - the text and the English translation"));
            var foot = el("div", "rd-foot");
            box.appendChild(head); box.appendChild(srcLine); box.appendChild(stage); box.appendChild(foot);
            st.col = col; st.foot = foot;
            document.body.appendChild(box); document.body.classList.add("rd-modal");
            handler = onKey; document.addEventListener("keydown", handler, true);
            upHandler = onKeyUp; document.addEventListener("keyup", upHandler, true);
            if (startHi || startHi === 0) { paintRead(); } else { paintList(); }
        });
    }

    function close() {
        if (!box) return;
        document.removeEventListener("keydown", handler, true);
        if (upHandler) { document.removeEventListener("keyup", upHandler, true); upHandler = null; }
        if (box.parentNode) box.parentNode.removeChild(box);
        document.body.classList.remove("rd-modal");
        remember();
        box = null; st = null;
    }

    /* open a door and jump straight to one of its hadiths (index inside the door) */
    function openHadith(di, hi) { openDoor(di, Math.max(0, hi || 0)); }

    APL.riyad = {
        ready: function () { return !!data; },
        open: function (di) { openDoor(typeof di === "number" ? di : 1); },
        openDoor: openDoor,
        openHadith: openHadith,
        close: close,
        load: load,
        doors: doors,
        name: nameOf,
        count: function (di) { return hadithsOf(di).length; },
        icon: iconSvg
    };
})(window);
