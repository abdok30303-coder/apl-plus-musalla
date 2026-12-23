/* ============================================================
   talawat.js — "تلاوات مختارة" (Selected recitations), a page of the Prayer and Quran page.

   It plays the content of شبكة تلاوة (tilawah.net) inside the launcher: the same content its
   Android app carries — the reciters (346), every recording of theirs, the 114 surahs with
   their recordings, the radio stations, the live channels, and each reciter's complete
   mushafs. Nothing is invented and nothing is copied: the page reads the site's own public
   API (api/v1, CORS *), streams the audio from its storage, and keeps only the lists on the
   TV so a second open is instant.

   Light on purpose: lazy-loaded by prayer-page.js, one page of a list at a time, no images in
   the rows, no library, no work per frame. The remote only: arrows, OK, Back, digits 1-5 for
   the tabs, ⏯ for play/pause. Arabic / English follow APL.lang (French through APL.tx).
   ============================================================ */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;
    var ar = function () { return APL.lang === "ar"; };
    function TX(s) { return APL.tx ? APL.tx(s) : s; }          /* French: the English text is the key into lang-fr.js */
    function T(a, e) { return ar() ? a : TX(e); }
    function dg(x) { return APL.digits ? APL.digits(String(x)) : String(x); }
    function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return c === "&" ? "&amp;" : (c === "<" ? "&lt;" : (c === ">" ? "&gt;" : "&quot;")); }); }

    var API = "https://tilawah.net/api/v1";
    var CK = "apl.talawat.v1.";             /* the catalogs kept on the TV */
    var TTL = 7 * 24 * 3600 * 1000;         /* a week: the lists move slowly, and an old list is better than none */

    /* ---------- the cache ---------- */
    function cacheGet(k) {
        try {
            var raw = global.localStorage.getItem(CK + k);
            if (!raw) return null;
            var o = JSON.parse(raw);
            if (!o || typeof o !== "object" || !o.t || !("d" in o)) return null;
            if (Date.now() - o.t > TTL) return null;
            return o.d;
        } catch (e) { return null; }
    }
    function cacheSet(k, d) {
        try { global.localStorage.setItem(CK + k, JSON.stringify({ t: Date.now(), d: d })); } catch (e) {}
    }

    /* ---------- the network: one GET, JSON, bounded ---------- */
    function get(path, cb) {
        var x = new XMLHttpRequest(), done = false;
        function fin(ok, data) { if (done) return; done = true; cb(!!ok, data || null); }
        try {
            x.open("GET", API + path, true);
            x.timeout = 15000;
            x.onload = function () {
                if (x.status >= 200 && x.status < 300) { try { fin(true, JSON.parse(x.responseText)); } catch (e) { fin(false); } }
                else fin(false);
            };
            x.onerror = function () { fin(false); };
            x.ontimeout = function () { fin(false); };
            x.send();
        } catch (e) { fin(false); }
    }

    /* ---------- the state ---------- */
    var box, headT, headS, tabsEl, bodyEl, footEl, nowEl, nowBar, nowTxt, nowSub, nowTime, nowFill, listEl, letterEl, favStripEl, handler;
    var st = null;
    var D = { authors: null, surahs: null, stations: null, live: null };   /* the catalogs, once loaded */
    var AUTH_META = null;
    var VIEW = null;                        /* the reciter / surah page open on top of the tab */
    var audio = null, audioKind = "", audioUrl = "", tick = 0, playing = false;
    /* the recitation keeps playing when the page closes, the way the listening page does: the sound is
       left running, the bar and the timer go with the page, and the page takes it back when it reopens */
    var leftPlaying = false, bgTick = 0, lastTitle = "", lastSub = "", lastPos = -1, lastMove = 0;

    /* The order is the app's own (tilawah.net's home feed and its tabs): what it opens on, then the
       reciters, the surahs, the stations and the live channels. */
    var TABS = [
        { id: "home", ar: "مختارة", en: "Featured" },
        { id: "reciters", ar: "القراء", en: "Reciters" },
        { id: "munshids", ar: "ابتهالات وتواشح", en: "Supplications" },
        { id: "surahs", ar: "السور", en: "Surahs" },
        { id: "stations", ar: "الإذاعات", en: "Stations" },
        { id: "live", ar: "البث المباشر", en: "Live" },
        { id: "mushafs", ar: "المصاحف", en: "Mushafs" },
        { id: "fav", ar: "مفضلتي", en: "My list" },
        { id: "about", ar: "عن الصفحة", en: "About" }
    ];
    var LETTERS = ["ا", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ", "ر", "ز", "س", "ش", "ص", "ض", "ط", "ظ", "ع", "غ", "ف", "ق", "ك", "ل", "م", "ن", "ه", "و", "ي"];

    function normName(s) {
        var t = String(s || "").replace(/[\u064B-\u0652\u0670\u0640]/g, "").replace(/\s+/g, " ").trim();
        t = t.replace(/^ال/, "");
        t = t.charAt(0).replace(/[أإآٱ]/, "ا").replace(/[ىئ]/, "ي").replace(/ؤ/, "و").replace(/ة/, "ه");
        return t;
    }
    /* the letter strip follows the same key the list is sorted by: the name a reciter is looked up
       by, which is the last part of his name (الحصري, المنشاوي, الأخضر), not his first name. */
    /* the letter is the first letter of the name as shown: أحمد under ا, محمود under م, عبد الجليل under ع.
       sortName already folds أ إ آ to ا, so the hamzas land together. */
    function letterOf(name) {
        var n = sortName(name), c = n.charAt(0);
        return LETTERS.indexOf(c) >= 0 ? c : "";
    }

    /* ---------- the CSS (injected once) ---------- */
    /* The look is the launcher's own: the pane, the cards and the focused plate come from custom.css
       (.aplpage--glass and .aplx-row), the same rules the Prayer and Quran page and the radio list use.
       Nothing here draws a second glass: one blur on the page pane (and .perf's solid gradient), plain
       translucent cards, and a white plate on the focused row - the shape and the cost of the other pages. */
    var CSS = ".tlw-box{position:fixed;top:0;right:0;bottom:0;left:0;z-index:9000;display:flex;flex-direction:column;padding:56px 90px 48px;" +
        "background:linear-gradient(160deg,rgba(22,42,88,.88),rgba(6,13,32,.95))}" +
        ".tlw-box *{box-sizing:border-box}" +
        ".tlw-head{flex:none;display:flex;align-items:flex-start;justify-content:space-between;gap:40px}" +
        ".tlw-titlewrap{display:flex;flex-direction:column;gap:10px}" +
        ".tlw-tabs{flex:none;display:flex;gap:12px;margin:26px 0 0}" +
        ".tlw-tab{padding:10px 28px;border-radius:24px;font-size:25px;font-weight:700;color:rgba(255,255,255,.92);white-space:nowrap;" +
        "background:rgba(255,255,255,.14);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),inset 0 0 0 1px rgba(255,255,255,.05)}" +
        ".tlw-tab.is-on{color:#ffd36b}" +
        ".tlw-tab.is-focused{background:#fff;color:#1d1d1f;box-shadow:0 16px 36px rgba(0,0,0,.28)}" +
        ".tlw-letters{flex:none;display:flex;gap:8px;margin:16px 0 0;flex-wrap:nowrap;overflow:hidden}" +
        ".tlw-let{min-width:44px;text-align:center;padding:5px 10px;border-radius:18px;font-size:23px;color:rgba(255,255,255,.92);" +
        "background:rgba(255,255,255,.12);box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 0 0 0 1px rgba(255,255,255,.04)}" +
        ".tlw-let.is-on{color:#ffd36b}" +
        ".tlw-let.is-focused{background:#fff;color:#1d1d1f}" +
        ".tlw-list{flex:1;overflow-y:auto;overflow-x:hidden;margin-top:26px;position:relative}" +
        ".tlw-list::-webkit-scrollbar{display:none}" +
        ".tlw-row{display:flex;align-items:center;gap:20px;margin:0 0 12px;font-size:26px}" +
        ".tlw-row .tlw-name{color:#fff}" +
        ".tlw-row .tlw-sub{color:rgba(255,255,255,.7)}" +
        ".tlw-row.is-focused .tlw-name{color:#8a6a12}" +
        ".tlw-row.is-focused .tlw-sub{color:#6e6e73}" +
        ".tlw-row.is-focused .tlw-mono{background:rgba(0,0,0,.06);color:#1d1d1f;box-shadow:none}" +
        ".tlw-row.is-focused .tlw-badge{background:rgba(0,0,0,.08);color:#1d1d1f}" +
        ".tlw-row.is-focused .tlw-side{color:#6e6e73}" +
        ".tlw-mono{flex:none;width:52px;height:52px;border-radius:26px;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:800;" +
        "color:#ffd36b;background:rgba(255,255,255,.10);box-shadow:inset 0 0 0 1px rgba(255,255,255,.10)}" +
        ".tlw-main{flex:1;min-width:0}" +
        ".tlw-name{display:block;font-weight:700;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
        ".tlw-sub{display:block;font-size:20px;line-height:1.3;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
        ".tlw-side{flex:none;font-size:22px;color:rgba(255,255,255,.72);direction:ltr;unicode-bidi:isolate}" +
        ".tlw-row.is-playing .tlw-name{color:#ffd36b}" +
        ".tlw-row.is-playing.is-focused .tlw-name{color:#8a6a12}" +
        ".tlw-reel{position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483000;overflow:hidden;background:#0b0906}" +
        ".tlw-reel.is-off{display:none}" +
        ".tlw-reel__bg{position:absolute;top:0;right:0;bottom:0;left:0;background:url(images/wallpapers/wp33-quran-page.webp) center/cover no-repeat;" +
        "-webkit-filter:sepia(.70) contrast(1.12) brightness(.56) saturate(.80);filter:sepia(.70) contrast(1.12) brightness(.56) saturate(.80)}" +
        ".tlw-reel__scrim{position:absolute;top:0;right:0;bottom:0;left:0;background:linear-gradient(180deg,rgba(0,0,0,.66) 0%,rgba(0,0,0,.20) 26%,rgba(0,0,0,.34) 60%,rgba(0,0,0,.80) 100%)}" +
        ".tlw-reel__vig{position:absolute;top:0;right:0;bottom:0;left:0;background:radial-gradient(100% 72% at 50% 45%,rgba(0,0,0,0) 26%,rgba(0,0,0,.66) 72%,rgba(0,0,0,.94) 100%)}" +
        ".tlw-reel__warm{position:absolute;top:0;right:0;bottom:0;left:0;background:rgba(150,96,40,.17);pointer-events:none}" +
        ".tlw-reel__roll{position:absolute;left:0;right:0;height:120px;pointer-events:none;opacity:.10;" +
        "background:linear-gradient(180deg,rgba(255,255,255,0),rgba(255,255,255,.55),rgba(255,255,255,0));animation:tlwRoll 9s linear infinite}" +
        "@keyframes tlwRoll{0%{transform:translateY(-140px)}100%{transform:translateY(1200px)}}" +
        ".tlw-reel__flick{position:absolute;top:0;right:0;bottom:0;left:0;background:#000;opacity:.12;pointer-events:none;animation:tlwFlick 3.6s ease-in-out infinite}" +
        ".tlw-reel__scr{position:absolute;top:0;bottom:0;width:1px;pointer-events:none;opacity:.10;" +
        "background:linear-gradient(180deg,rgba(255,255,255,0),rgba(255,255,255,.30) 42%,rgba(255,255,255,0))}" +
        ".tlw-reel__scr--a{left:23%;animation:tlwScrA 24s linear infinite}" +
        ".tlw-reel__scr--b{left:72%;width:1px;animation:tlwScrB 33s linear infinite}" +
        ".tlw-reel__bar{position:absolute;left:0;right:0;height:46px;background:#050407;pointer-events:none}" +
        ".tlw-reel__bar--t{top:0}" +
        ".tlw-reel__bar--b{bottom:0}" +
        "@keyframes tlwFlick{0%,100%{opacity:.10}14%{opacity:.22}28%{opacity:.12}41%{opacity:.25}55%{opacity:.11}68%{opacity:.21}82%{opacity:.13}94%{opacity:.23}}" +
        "@keyframes tlwScrA{0%{transform:translateX(0);opacity:.04}9%{opacity:.26}17%{opacity:.05}100%{transform:translateX(150px);opacity:.08}}" +
        "@keyframes tlwShake{0%,100%{transform:translate(0,0)}50%{transform:translate(1px,-1px)}}" +
        "@keyframes tlwScrB{0%{transform:translateX(0);opacity:.07}38%{opacity:.30}57%{opacity:.05}100%{transform:translateX(-95px);opacity:.10}}" +
        ".tlw-reel__grain{position:absolute;top:0;right:0;bottom:0;left:0;opacity:.50;pointer-events:none;" +
        "background-image:repeating-linear-gradient(0deg,rgba(255,255,255,.10) 0 2px,rgba(0,0,0,0) 2px 5px),repeating-linear-gradient(90deg,rgba(0,0,0,.13) 0 2px,rgba(0,0,0,0) 2px 6px),radial-gradient(circle at 30% 20%,rgba(255,255,255,.08),rgba(0,0,0,0) 60%)}" +
        ".tlw-reel__top{position:absolute;top:52px;left:80px;right:80px;display:flex;justify-content:space-between;align-items:baseline;color:#f0dfbe;font-size:26px;opacity:.9}" +
        ".tlw-reel__n{font-size:24px;color:#ffd36b;direction:ltr;unicode-bidi:isolate}" +
        ".tlw-reel__player{position:absolute;left:120px;right:120px;bottom:96px;display:flex;flex-direction:column;gap:14px}" +
        ".tlw-reel__pbar2{height:8px;border-radius:5px;background:rgba(255,255,255,.20);overflow:hidden}" +
        ".tlw-reel__pfill2{height:100%;width:0;background:linear-gradient(90deg,#c6a972,#ffd36b)}" +
        ".tlw-reel__prow{display:flex;justify-content:center;gap:26px;align-items:center;direction:ltr}" +   /* back on the left, forward on the right, in both languages */
        /* v8.9.259: the controls are thin gold circles on the dark picture: a soft glass disc, one hairline ring,
           and a shape drawn with paths - no box, no digit, no shadow. They read from three metres and then leave. */
        ".tlw-reel__pbtn{display:inline-flex;align-items:center;justify-content:center;width:104px;height:104px;border-radius:50%;" +
        "background:radial-gradient(circle at 50% 34%,rgba(255,211,107,.12),rgba(20,16,10,.34));" +
        "border:2px solid rgba(255,211,107,.40);box-shadow:none;color:#ffd36b;direction:ltr;padding:0}" +
        ".tlw-reel__pbtn svg{display:block;width:46px;height:46px}" +
        ".tlw-reel__pstate{width:122px;height:122px;border-color:rgba(255,211,107,.60);" +
        "background:radial-gradient(circle at 50% 34%,rgba(255,211,107,.18),rgba(20,16,10,.40))}" +
        ".tlw-reel__pstate svg{width:56px;height:56px}" +
        ".tlw-reel__player{transition:opacity .35s ease}" +
        ".tlw-src{margin:18px 0 6px;display:flex;flex-direction:column;gap:8px}" +
        ".tlw-src__h{font-size:26px;color:#ffd36b;opacity:.95;margin-bottom:2px}" +
        ".tlw-src__row{padding:10px 18px}" +
        ".tlw-reel__vinyl{position:absolute;left:140px;right:140px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;align-items:center;gap:26px}" +
        ".tlw-reel__pbar{width:100%;height:10px;border-radius:6px;background:rgba(255,255,255,.18);overflow:hidden;box-shadow:inset 0 1px 2px rgba(0,0,0,.5)}" +
        ".tlw-reel__pfill{height:100%;width:0;background:linear-gradient(90deg,#c6a972,#ffd36b);border-radius:6px}" +
        ".tlw-reel__disc{width:236px;height:236px;border-radius:50%;position:relative;animation:tlwSpin 4s linear infinite;" +
        "animation-play-state:running;will-change:transform;" +
        "background:" +
        "radial-gradient(circle at 50% 50%,#0a0908 0 12%,#151210 12.5% 13.5%,#0b0a09 14% 100%)," +
        "repeating-radial-gradient(circle at 50% 50%,rgba(255,255,255,.045) 0 1px,rgba(0,0,0,0) 1px 4px)," +
        "repeating-radial-gradient(circle at 50% 50%,rgba(0,0,0,.55) 0 2px,rgba(255,255,255,.03) 2px 5px)," +
        "radial-gradient(circle at 50% 50%,#2a2522 0 18%,#141110 19% 52%,#1d1916 53% 56%,#100e0c 57% 100%);" +
        "box-shadow:0 16px 40px rgba(0,0,0,.65),inset 0 0 0 2px rgba(198,169,114,.30)}" +
        ".tlw-reel__disc::before{content:'';position:absolute;top:0;right:0;bottom:0;left:0;border-radius:50%;" +
        "background:conic-gradient(from 0deg,rgba(255,255,255,0) 0deg,rgba(255,255,255,.16) 40deg,rgba(255,255,255,0) 95deg," +
        "rgba(255,255,255,0) 200deg,rgba(255,255,255,.10) 240deg,rgba(255,255,255,0) 300deg)}" +
        ".tlw-reel__disc::after{content:'';position:absolute;left:50%;top:50%;width:76px;height:76px;margin:-38px 0 0 -38px;border-radius:50%;" +
        "background:radial-gradient(circle,#e8d8b0 0 34%,#c6a972 35% 62%,#8a6a12 63% 100%);" +
        "box-shadow:inset 0 0 0 2px rgba(0,0,0,.35),0 0 0 1px rgba(0,0,0,.5)}" +
        ".tlw-reel__disc i{position:absolute;left:50%;top:50%;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;" +
        "background:radial-gradient(circle,#f4f2ee 0 45%,#9a9a96 46% 100%);z-index:2}" +
        ".tlw-reel__vname{color:#fbf1dc;font-size:46px;text-align:center}" +
        ".tlw-reel__vwho{color:#ffd36b;font-size:30px;text-align:center;margin-top:-12px}" +
        ".tlw-reel__ayah--work{font-size:84px;line-height:1.5}" +
        ".tlw-reel__work{color:#fbf1dc;font-family:inherit}" +
        ".tlw-reel__ayah{position:absolute;left:140px;right:140px;top:50%;transform:translateY(-50%);text-align:center;color:#fbf1dc;" +
        "font-family:\"APL Hafs\",\"AmiriQuran\",serif;font-size:66px;line-height:1.85;text-shadow:0 6px 30px rgba(0,0,0,.75)}" +
        ".tlw-reel__ayah .w{opacity:.42;transition:opacity .14s linear}" +
        ".tlw-reel__ayah .w.on{opacity:1}" +
        ".tlw-reel__m{color:#ffd36b;font-size:.66em;opacity:.92;margin:0 .16em;white-space:nowrap}" +
        ".tlw-reel__foot{position:absolute;bottom:40px;left:80px;right:80px;text-align:center;color:rgba(240,223,190,.72);font-size:21px}" +
        ".tlw-favs{flex:none;display:flex;gap:10px;flex-wrap:nowrap;overflow:hidden;margin:14px 0 0}" +
        ".tlw-favp{padding:7px 20px;border-radius:18px;font-size:22px;font-weight:700;color:#ffd36b;white-space:nowrap;" +
        "background:rgba(255,211,107,.14);box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 0 0 0 1px rgba(255,211,107,.28)}" +
        ".tlw-favp.is-focused,.tlw-favp:focus{background:#fff;color:#1d1d1f}" +
        ".tlw-row.is-fav .tlw-name{color:#ffd36b}" +
        ".tlw-kb{display:flex;flex-direction:column;gap:10px;margin:6px 0 16px;align-items:center}" +
        ".tlw-kb__row{display:flex;gap:10px;justify-content:center}" +
        ".tlw-kb__k{min-width:74px;text-align:center;padding:10px 6px;border-radius:18px;font-size:26px;color:rgba(255,255,255,.92);" +
        "background:rgba(255,255,255,.12);box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 0 0 0 1px rgba(255,255,255,.04)}" +
        ".tlw-kb__k--w{min-width:150px;font-size:22px}" +
        ".tlw-kb__k.is-focused{background:#fff;color:#1d1d1f}" +
        ".tlw-badge{flex:none;font-size:19px;font-weight:800;padding:3px 12px;border-radius:12px;background:rgba(255,80,80,.22);color:#ff9d9d}" +
        ".tlw-filter{display:flex;gap:10px;flex-wrap:nowrap;overflow:hidden;margin:0 0 14px;padding:0 4px}" +
        ".tlw-fpill{font-size:20px;padding:6px 18px;border-radius:16px;background:rgba(255,255,255,.12);color:rgba(255,255,255,.85);white-space:nowrap;" +
        "box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 0 0 0 1px rgba(255,255,255,.04)}" +
        ".tlw-fpill.is-on{color:#ffd36b;background:rgba(255,255,255,.18)}" +
        ".tlw-secs{display:grid;grid-template-columns:1fr 1fr;grid-gap:14px;gap:14px;margin:6px 0 18px}" +
        ".tlw-sec{position:relative;display:flex;flex-direction:column;justify-content:space-between;gap:10px;min-height:132px;padding:20px 26px!important;border-radius:30px!important;font-size:25px}" +
        ".tlw-sec__name{font-weight:700;line-height:1.3}" +
        ".tlw-sec__n{font-size:20px;color:rgba(255,255,255,.7)}" +
        ".tlw-sec__go{position:absolute;bottom:14px;left:22px;font-size:24px;color:#ffd36b}" +
        ".tlw-sec.is-focused .tlw-sec__name{color:#1d1d1f}" +
        ".tlw-sec.is-focused .tlw-sec__n{color:#6e6e73}" +
        ".tlw-sec.is-focused .tlw-sec__go{color:#1d1d1f}" +
        ".tlw-note{font-size:22px;color:rgba(255,255,255,.7);padding:10px 4px}" +
        ".tlw-now{position:relative;flex:none;display:flex;align-items:center;gap:18px;margin-top:14px;padding:12px 26px;border-radius:28px;" +
        "background:rgba(255,255,255,.14);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),inset 0 0 0 1px rgba(255,255,255,.05)}" +
        ".tlw-now.is-off{display:none}" +
        ".tlw-now__ico{flex:none;font-size:24px;color:#ffd36b;width:26px;text-align:center}" +
        ".tlw-now__txt{flex:1;min-width:0}" +
        ".tlw-now__t{display:block;font-size:25px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
        ".tlw-now__s{display:block;font-size:20px;color:rgba(255,255,255,.66);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
        ".tlw-now__time{flex:none;font-size:21px;direction:ltr;unicode-bidi:isolate;color:rgba(255,255,255,.8)}" +
        ".tlw-bar{position:absolute;left:26px;right:26px;bottom:6px;height:4px;border-radius:2px;background:rgba(255,255,255,.14)}" +
        ".tlw-bar b{display:block;height:100%;width:0;border-radius:2px;background:#ffd36b}" +
        ".tlw-foot{flex:none;margin-top:18px;font-size:19px;color:rgba(255,255,255,.58);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
        ".tlw-qr{display:flex;gap:44px;margin-top:18px}" +
        ".tlw-qr__c{text-align:center}" +
        ".tlw-qr__c canvas{display:block;background:#fff;border-radius:18px;padding:10px}" +
        ".tlw-qr__c span{display:block;margin-top:10px;font-size:21px;color:rgba(255,255,255,.8)}" +
        ".tlw-about p{font-size:24px;line-height:1.6;margin:8px 0;color:rgba(255,255,255,.88)}" +
        ".tlw-about b{color:#ffd36b}" +
        /* Visual Effects off: the solid pane the other pages fall back to, and no blur anywhere */
        ".tlw-noblur{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}" +
        ".perf .tlw-tab,.perf .tlw-let,.perf .tlw-now{background:rgba(255,255,255,.16)}" +
        ".perf .tlw-tab.is-focused,.perf .tlw-let.is-focused{background:#fff;color:#1d1d1f}";

    function ensureCss() { if (document.getElementById("tlw-css")) return; var s = el("style"); s.id = "tlw-css"; s.appendChild(document.createTextNode(CSS)); document.head.appendChild(s); }

    /* ---------- favourites and history, on the TV only ---------- */
    var HIST_KEY = "apl.talawat.v1.hist", HIST_MAX = 60;
    function histPush(a, who) {
        try {
            var l = JSON.parse(global.localStorage.getItem(HIST_KEY) || "[]");
            if (!l || !l.length) l = [];
            l = l.filter(function (x) { return x.id !== a.id; });
            l.unshift(brief(a, who));
            global.localStorage.setItem(HIST_KEY, JSON.stringify(l.slice(0, HIST_MAX)));
        } catch (e) {}
    }
    function histList() { try { var v = JSON.parse(global.localStorage.getItem(HIST_KEY) || "[]"); return v && v.length ? v : []; } catch (e) { return []; } }

    /* ---------- a list has an order, never the API's answer order ---------- */
    /* the surah a recording belongs to: the API's own list, or the "066- ..." prefix of a mushaf file */
    function surahNo(a) {
        if (a && a.surahs && a.surahs.length && a.surahs[0].id) return +a.surahs[0].id;
        var m = /^\s*0*(\d{1,3})\s*[-–.]/.exec(String(a && a.title || ""));
        if (m) { var n = +m[1]; if (n >= 1 && n <= 114) return n; }
        return 999;
    }
    /* the mushaf's order (1 al-Fatiha to 114 an-Nas); a recording that names no surah comes after them */
    function sortAudios(list) {
        return list.slice().sort(function (a, b) {
            var na = surahNo(a), nb = surahNo(b);
            if (na !== nb) return na - nb;
            var da = a.duration || 0, db = b.duration || 0;
            if (da !== db) return db - da;
            return String(a.title || "").localeCompare(String(b.title || ""));
        });
    }

    /* ---------- helpers on the list ---------- */
    function clearList() { listEl.innerHTML = ""; }
    function note(txt) { var d = el("div", "tlw-note", esc(txt)); listEl.appendChild(d); return d; }
    function mmss(sec) {
        sec = Math.max(0, Math.round(sec || 0));
        var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
        function p2(n) { return (n < 10 ? "0" : "") + n; }
        return (h ? h + ":" + p2(m) : m) + ":" + p2(s);
    }
    function count(n) { return dg(n) + "\u00A0" + T("تسجيل", "recordings"); }

    /* ---------- focus ---------- */
    function items() { return st && st.items ? st.items : []; }
    function focusTab(i) {
        var tabs = tabsEl.children;
        st.tab = Math.max(0, Math.min(tabs.length - 1, i));
        for (var j = 0; j < tabs.length; j++) tabs[j].classList.toggle("is-focused", j === st.tab);
        keepInView(tabs[st.tab], tabsEl);
    }
    function keepInView(e, host, pad) {
        if (!e || !host) return;
        var er = e.getBoundingClientRect(), hr = host.getBoundingClientRect();
        var air = pad || 8;
        if (er.top - air < hr.top) host.scrollTop -= (hr.top - er.top) + air;
        else if (er.bottom + air > hr.bottom) host.scrollTop += (er.bottom - hr.bottom) + air;
        else if (host === listEl && er.top - hr.top < 0) host.scrollTop += er.top - hr.top;
    }
    /* the reciters are 346 and only a window of them is on the screen, so the focus index is the
       index in the list, not in the rows: the window moves with it */
    function windowed() { return !!(st && st.rlist && st.tabId === "reciters" && !VIEW); }
    function focusItem(i) {
        var l = items(), total = windowed() ? st.rlist.length : l.length;
        if (!total) return;
        st.f = Math.max(0, Math.min(total - 1, i));
        if (windowed()) { paintReciterWindow(st.f); l = items(); }
        var at = windowed() ? st.f - st.vfrom : st.f;
        for (var j = 0; j < l.length; j++) l[j].classList.toggle("is-focused", j === at);
        keepInView(l[at], listEl, 84);        /* the focused row shows whole, with a row of air above and below */
        if (!windowed() && st.f >= l.length - 2) moreIfNeeded();
        paintFoot();
    }
    /* the end of a page asks for the next one: one page at a time, never the whole list */
    function moreIfNeeded() {
        if (!st || !st.more) return;
        if (st.f >= items().length - 2) { var m = st.more; st.more = null; m(); }
    }
    function focusLetter(i) {
        var ls = letterEl.children;
        st.lf = Math.max(0, Math.min(ls.length - 1, i));
        for (var j = 0; j < ls.length; j++) ls[j].classList.toggle("is-focused", j === st.lf);
        /* the list filters as the focus moves: no OK needed on a letter */
        var L = st.lf === 0 ? "" : (st.letters || [])[st.lf - 1] || "";
        if (L !== (st.letter || "")) { st.letter = L; drawReciters(); paintFoot(); }
    }

    /* ---------- the tabs ---------- */
    function buildTabs() {
        tabsEl.innerHTML = "";
        TABS.forEach(function (t, i) {
            var b = el("div", "tlw-tab", esc(T(t.ar, t.en)));
            b.setAttribute("data-tab", t.id);
            b.addEventListener("click", function () { st.zone = 0; openTab(t.id, i); });
            tabsEl.appendChild(b);
        });
    }

    /* ---------- playing ---------- */
    function stopAudio() {
        if (tick) { clearInterval(tick); tick = 0; }
        if (bgTick) { clearInterval(bgTick); bgTick = 0; }
        if (audio) {
            try { audio.pause(); } catch (e) {}
            try { audio.removeAttribute("src"); audio.load(); } catch (e) {}
            if (audio.parentNode) audio.parentNode.removeChild(audio);
        }
        audio = null; audioKind = ""; audioUrl = ""; playing = false;
        if (nowEl) nowEl.classList.add("is-off");
    }
    /* An MP3 / icecast stream plays in an <audio>; an HLS playlist (.m3u8) goes in a <video>
       element, the only place a Tizen screen may play it natively. If it cannot, the bar says
       so in plain words instead of looking stuck. */
    function playUrl(url, title, sub) {
        if (!url) { if (APL.toast) APL.toast(T("مفيش رابط صوت للتسجيل ده", "This recording has no audio link"), true); return; }
        if (url === audioUrl && audio) { toggle(); return; }
        stopAudio();
        audioUrl = url;
        var hls = /\.m3u8(\?|$)/i.test(url);
        audioKind = hls ? "hls" : "audio";
        /* the same element the Quran listening page uses on this screen: new Audio(), not attached to the page.
           A media element in the document at 2 px and almost invisible is not played by every Tizen build. */
        audio = hls ? document.createElement("video") : new Audio();
        try { audio.setAttribute("playsinline", ""); } catch (e) {}
        audio.preload = "auto";
        audio.volume = 1;
        audio.src = url;              /* the src the element never had: ns=0 meant nothing was ever loaded */
        try { audio.load(); } catch (eL) {}
        audio.addEventListener("playing", function () { playing = true; paintNow(); });
        audio.addEventListener("pause", function () { playing = false; paintNow(); });
        audio.addEventListener("error", function () { failed("error"); });
        /* the reason a stream stops is written on the bar, so one look at the screen tells which event it was */
        audio.addEventListener("stalled", function () { why("stalled"); });
        audio.addEventListener("waiting", function () { why("waiting"); });
        audio.addEventListener("abort", function () { why("abort"); });
        audio.addEventListener("ended", function () { playing = false; paintNow(); });
        audio.addEventListener("timeupdate", function () { paintTime(); });
        lastTitle = title || ""; lastSub = sub || "";
        lastPos = -1; lastMove = 0;
        nowTxt.textContent = lastTitle;
        nowSub.textContent = lastSub;
        nowEl.classList.remove("is-off");
        nowEl.classList.toggle("is-hls", hls);
        paintNow();
        try { var p = audio.play(); if (p && p.catch) p.catch(function () { failed(); }); } catch (e) { failed(); }
        if (tick) clearInterval(tick);
        tick = setInterval(paintTime, 1000);
        markPlaying();
    }
    /* what stopped, when, and what the element thought it was doing: the bar shows it in plain words */
    function why(tag) {
        if (!audio || !nowSub) return;
        try {
            nowSub.textContent = T("تشخيص: ", "Diagnosis: ") + tag + " · t=" + Math.round(audio.currentTime || 0) + "s · rs=" +
                (audio.readyState) + " · ns=" + (audio.networkState);
        } catch (e) {}
    }
    function failed(tag) {
        if (!audio) return;
        why(tag || "error");
        playing = false;
        leftPlaying = false;
        if (bgTick) { clearInterval(bgTick); bgTick = 0; }
        nowTxt.textContent = T("تعذّر تشغيل ده على التلفزيون", "This one cannot play on the TV");
        nowSub.textContent = audioKind === "hls" ? T("البث بصيغة HLS، والتلفزيون مش بيفتحها من الصفحة", "It streams as HLS, which this screen does not open here") : T("جرّب تسجيلاً آخر", "Try another recording");
        nowTime.textContent = "";
        if (nowFill) nowFill.style.width = "0%";
        paintNow();
    }
    function toggle() {
        if (!audio) return;
        try { if (audio.paused) { audio.play(); } else { audio.pause(); } } catch (e) {}
    }
    function paintNow() {
        if (!nowEl) return;
        (nowEl.__ico || nowEl).textContent = playing ? "\u25B6" : "\u2016";
    }
    function paintTime() {
        if (!audio) return;
        var d = audio.duration, c = audio.currentTime || 0;
        /* a stream that stops moving is stopped, not left looking as if it plays */
        if (!audio.paused) {
            if (c !== lastPos) { lastPos = c; lastMove = Date.now(); }
            else if (lastMove && Date.now() - lastMove > 20000 && audio.readyState >= 3) {
                why("stall");
                stopAudio(); leftPlaying = false;
                if (APL.toast) APL.toast(T("التلاوة وقفت: الصوت مابقاش يمشي", "The recitation stopped: the sound stopped moving"), true);
                return;
            }
        } else { lastPos = -1; lastMove = 0; }
        if (isFinite(d) && d > 0) {
            nowTime.textContent = mmss(c) + " / " + mmss(d);
            if (nowFill) nowFill.style.width = Math.min(100, Math.round(c * 100 / d)) + "%";
        } else {
            nowTime.textContent = mmss(c);
            if (nowFill) nowFill.style.width = "0%";
        }
    }
    function markPlaying() {
        var l = items(), i;
        for (i = 0; i < l.length; i++) {
            var on = l[i].__url && l[i].__url === audioUrl;
            l[i].classList.toggle("is-playing", !!on);
        }
    }

    /* ---------- the catalogs ---------- */
    /* The reciters: the app's own list pages 36 at a time and leaves 52 out (the ones that only
       carry a complete mushaf), so the page keeps a snapshot of all 346 beside it
       (data/talawat-authors.json, built from the site's sitemap) and merges the two by slug.
       The snapshot draws at once, the live list corrects it in the background. */
    var AUTH_SRC = { bundled: null, api: null };
    var SORT_RANK = (function () {
        var o = {}, L = LETTERS.join("");
        for (var i = 0; i < L.length; i++) o[L.charAt(i)] = i + 1;
        return o;
    })();
    function sortName(s) {
        return String(s || "").replace(/[\u064B-\u0652\u0670\u0640\u0640]/g, "").replace(/\s+/g, " ")
            .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627").replace(/[\u0649\u0626]/g, "\u064A")
            .replace(/\u0624/g, "\u0648").replace(/\u0629/g, "\u0647").trim();
    }
    function rankKey(t) {
        var k = "", i, r;
        for (i = 0; i < t.length; i++) {
            r = SORT_RANK[t.charAt(i)];
            k += (r === undefined ? "\uFFFF" : ("000" + r).slice(-3));
        }
        return k;
    }
    /* a reciter is looked up by the name he is known by, which in these names is the last part
       (الحصري, المنشاوي, الأخضر), not the first (إبراهيم, محمود). That part sorts first; the rest of
       the name breaks the tie, so the list reads like a phone book, not like the API's answer. */
    /* the list is alphabetical by the name as it is shown, and the strip uses the same key:
       the first letter of the name */
    function sortKey(name) { return rankKey(sortName(name)) + "|" + sortName(name); }
    function mergeAuthors() {
        var by = {}, k, out = [];
        (AUTH_SRC.bundled || []).forEach(function (a) { by[a.s] = { slug: a.s, name: a.n, audios_count: a.c || 0 }; });
        (AUTH_SRC.api || []).forEach(function (a) { by[a.slug] = { slug: a.slug, name: a.name, audios_count: a.audios_count || 0, photo: a.photo }; });
        for (k in by) if (Object.prototype.hasOwnProperty.call(by, k)) out.push(by[k]);
        out.sort(function (a, b) { var ka = sortKey(a.name), kb = sortKey(b.name); return ka < kb ? -1 : (ka > kb ? 1 : 0); });
        return out;
    }
    function loadBundled(done) {
        if (AUTH_SRC.bundled) { done(true); return; }
        var x = new XMLHttpRequest(), settled = false;
        function fin(ok, d) {
            if (settled) return; settled = true;
            if (ok && d && d.authors && d.authors.length) AUTH_SRC.bundled = d.authors;
            done(!!(AUTH_SRC.bundled));
        }
        try {
            x.open("GET", "data/talawat-authors.json", true);
            x.timeout = 10000;
            x.onload = function () { if (x.status === 200 || x.status === 0) { try { fin(true, JSON.parse(x.responseText)); } catch (e) { fin(false); } } else fin(false); };
            x.onerror = function () { fin(false); };
            x.ontimeout = function () { fin(false); };
            x.send();
        } catch (e) { fin(false); }
    }
    function refreshAuthors() {
        if (AUTH_SRC.api && AUTH_SRC.api.length) return;
        var cached = cacheGet("authors");
        if (cached && cached.length) { AUTH_SRC.api = cached; D.authors = mergeAuthors(); repaintReciters(); return; }
        get("/authors?page=1", function (ok, d) {
            if (!ok || !d || !d.data) return;
            var list = d.data.slice(), last = (d.meta && d.meta.last_page) || 1, left = last - 1;
            if (!left) { AUTH_SRC.api = list; D.authors = mergeAuthors(); cacheSet("authors", list); repaintReciters(); return; }
            for (var p = 2; p <= last; p++) {
                (function (page) {
                    get("/authors?page=" + page, function (ok2, d2) {
                        if (ok2 && d2 && d2.data) list = list.concat(d2.data);
                        left--;
                        if (left <= 0) { AUTH_SRC.api = list; D.authors = mergeAuthors(); cacheSet("authors", list); repaintReciters(); }
                    });
                })(p);
            }
        });
    }
    /* the list is redrawn only while the reader is still on the reciters tab, at the top */
    function repaintReciters() {
        if (!box || !st || VIEW || st.tabId !== "reciters") return;
        if (st.f > 0) return;
        buildLetters();
        drawReciters();
        focusItem(0);
    }
    function loadAuthors(done) {
        if (D.authors && D.authors.length) { done(true); return; }
        loadBundled(function (ok) {
            if (AUTH_SRC.bundled) D.authors = mergeAuthors();
            done(!!(D.authors && D.authors.length));
            refreshAuthors();
            /* the second source's reciters join when its file lands, without holding the list back */
            loadMajlis(function (okM) { if (okM) { mergeMajlisAuthors(); refreshAuthors(); } });
        });
    }
    /* a reciter the second source has and the first does not still appears, with his own sections */
    function mergeMajlisAuthors() {
        var all = (window.APL_MAJLIS && window.APL_MAJLIS.reciters) || [];
        if (!all.length || !D.authors) return;
        var have = {}, i;
        for (i = 0; i < D.authors.length; i++) have[normAr(D.authors[i].name)] = 1;
        var added = 0;
        all.forEach(function (m) {
            var k = normAr(m.name);
            if (!k || have[k] || majlisFor(m.name)) return;
            have[k] = 1;
            D.authors.push({ slug: "majlis:" + m.slug, name: m.name, audios_count: m.count || 0, majlisOnly: 1 });
            added++;
        });
        if (!added) return;
        D.authors.sort(function (a, b) { var ka = sortKey(a.name), kb = sortKey(b.name); return ka < kb ? -1 : (ka > kb ? 1 : 0); });
        AUTH_SRC.bundled = D.authors.slice();
    }
    function loadSimple(name, path, done) {
        if (D[name]) { done(true); return; }
        var cached = cacheGet(name);
        if (cached) { D[name] = cached; done(true); return; }
        get(path, function (ok, d) {
            if (!ok || !d) { done(false); return; }
            D[name] = d;
            cacheSet(name, d);
            done(true);
        });
    }

    /* ---------- the home tab: a list he can play from at once ----------
       The featured recordings the source itself picks, then the most listened of the well-known reciters.
       Nothing not worth hearing: under four minutes, barely played, or a name repeated more than twice. */
    var FAMOUS = ["mhmd-sdyk-almnshaoy", "mhmod-khlyl-alhsry", "aabdalbast-aabdalsmd",
        "mstf-asmaaayl", "alshhat-mhmd-anor", "mhmod-aaly-albna", "mhmd-mhmod-altblaoy",
        "abo-alaaynyn-shaayshaa", "mhmd-rfaat", "ahmd-bn-aaly-alaagmy", "alsyd-mtoly-aabdalaaal"];
    function curatedReady() { return !!(D.curated && D.curated.length); }
    function loadCurated(done) {
        if (curatedReady()) { done(true); return; }
        var cached = cacheGet("curated");
        if (cached && cached.length) { D.curated = cached; D.top100 = cacheGet("top100") || []; done(true); return; }
        var pool = [], left = FAMOUS.length;
        FAMOUS.forEach(function (slug) {
            get("/authors/" + encodeURIComponent(slug), function (ok, d) {
                if (ok && d && d.audios) {
                    d.audios.forEach(function (a) {
                        if (!(a.duration >= 180)) return;                      /* no short clips */
                        if (/الفقرة|مقتطف|جزء من/.test(a.title || "")) return;  /* no excerpt pieces */
                        pool.push({ a: a, who: d.author || { name: a.author && a.author.name } });
                    });
                }
                if (--left <= 0) finish();
            });
        });
        function finish() {
            pool.sort(function (x, y) { return (y.a.plays_count || 0) - (x.a.plays_count || 0); });
            var per = {}, out = [], i, who;
            for (i = 0; i < pool.length && out.length < 18; i++) {
                who = (pool[i].who && pool[i].who.name) || "";
                if ((per[who] || 0) >= 2) continue;                            /* one reciter twice, not ten times */
                per[who] = (per[who] || 0) + 1;
                out.push({ audio: pool[i].a, who: pool[i].who });
            }
            D.curated = out;
            /* then the hundred most listened of everything these reciters have, each recording once,
               and never one already in the list above */
            var seen = {}, extra = [], j;
            ((D.home && D.home.featured_audios) || []).concat((D.home && D.home.latest_audios) || []).forEach(function (a) { seen[a.id] = 1; });
            out.forEach(function (x) { seen[x.audio.id] = 1; });
            for (j = 0; j < pool.length && extra.length < 100; j++) {
                if (seen[pool[j].a.id]) continue;
                seen[pool[j].a.id] = 1;
                extra.push({ audio: pool[j].a, who: pool[j].who });
            }
            D.top100 = extra;
            cacheSet("curated", out);
            cacheSet("top100", extra);
            done(!!out.length);
        }
    }

    /* ---------- the home tab: the feed the app opens on ---------- */
    function sectionLabel(txt) {
        var d = el("div", "tlw-note", esc(txt));
        d.style.fontSize = "24px"; d.style.color = "#ffd36b"; d.style.paddingTop = "4px";
        return d;
    }
    function drawHome() {
        clearList(); st.items = [];
        if (!D.home) { note(T("جارٍ تحميل المختارات…", "Loading the featured recordings…")); return; }
        var f = uniqAudios(D.home.featured_audios || []), l = uniqAudios(D.home.latest_audios || []), n = 0;
        /* the order the owner settled on: the network's own picks first, then the curated ones, then the hundred */
        if (f.length) {
            listEl.appendChild(sectionLabel(T("مختارة من شبكة تلاوة", "Featured on Tilawah")));
            sortAudios(f).forEach(function (a) { addAudioRow(a, a.author || null); n++; });
        }
        if (curatedReady()) {
            listEl.appendChild(sectionLabel(T("مختارة بأذن", "Picked by ear")));
            D.curated.forEach(function (x) { addAudioRow(x.audio, x.who || null); n++; });
        }
        if (D.top100 && D.top100.length) {
            listEl.appendChild(sectionLabel(T("الأكثر استماعًا على الموقع", "Most listened on the site")));
            D.top100.forEach(function (x) { addAudioRow(x.audio, x.who || null); n++; });
        }
        var lw = l.filter(function (a) { return (a.duration || 0) >= 180; });
        if (lw.length) {
            listEl.appendChild(sectionLabel(T("أحدث ما أضيف", "Latest added")));
            sortAudios(lw).forEach(function (a) { addAudioRow(a, a.author || null); n++; });
        }
        if (!n) { note(T("مفيش مختارات الآن", "Nothing featured right now")); return; }
        st.footNote = dg(n) + " " + T("تسجيل", "recordings");
        paintFoot();
    }

    /* ---------- the reciters list ---------- */
    function drawReciters() {
        var all = D.authors || [];
        st.items = [];
        buildFavStrip();
        var letter = st.letter || "";
        if (letter && (st.letters || []).indexOf(letter) < 0) { letter = st.letter = ""; }
        var list = letter ? all.filter(function (a) { return letterOf(a.name) === letter; }) : all;
        clearList();
        st.items = [];
        st.more = null;
        st.rlist = list;
        st.vfrom = -1;
        if (!all.length) { note(T("جارٍ تحميل القراء…", "Loading the reciters…")); return; }
        if (!list.length) { note(T("مفيش قارئ بالحرف ده", "No reciter with this letter")); return; }
        paintReciterWindow(st.f || 0);
        st.footNote = dg(list.length) + " " + T("قارئ", "reciters") + (letter ? " · " + letter : "");
        paintFoot();
    }
    /* sideways on a reciter: the letter next to his, and the first reciter under it */
    function jumpLetter(dir) {
        var list = st.rlist || [], letters = st.letters || [];
        if (!list.length || !letters.length) return;
        var cur = list[Math.max(0, Math.min(list.length - 1, st.f))];
        var here = cur ? letterOf(cur.name) : "";
        var at = letters.indexOf(here);
        if (at < 0) at = dir > 0 ? -1 : letters.length;
        var next = at + dir;
        if (next < 0 || next >= letters.length) {           /* past the ends: the first and the last reciter */
            st.letter = "";
            drawReciters(); focusItem(dir > 0 ? list.length - 1 : 0);
            st.lf = 0; focusLetter(0);
            return;
        }
        var L = letters[next];
        st.letter = L;
        drawReciters();
        var first = 0;
        for (var i = 0; i < (st.rlist || []).length; i++) { if (letterOf(st.rlist[i].name) === L) { first = i; break; } }
        focusItem(first);
        st.zone = 2;
        st.lf = next + 1;
        focusLetter(st.lf);
    }
    /* the window: the rows around the focus, never the 346. The DOM stays the same size while the
       focus moves inside it, and it is only rebuilt when the focus leaves the window. */
    var WIN = 19;
    function paintReciterWindow(f) {
        var list = st.rlist || [], n = list.length;
        if (!n) return;
        f = Math.max(0, Math.min(n - 1, f));
        var size = Math.min(WIN, n);
        var from = Math.max(0, Math.min(n - size, f - Math.floor(size / 2)));
        if (from === st.vfrom && st.items.length) return;
        st.vfrom = from;
        clearList();
        st.items = [];
        for (var i = from; i < from + size; i++) addReciterRow(list[i]);
    }
    function addReciterRow(a) {
        var row = el("div", "aplx-row tlw-row",
            '<span class="tlw-mono">' + esc(normName(a.name).charAt(0) || "?") + "</span>" +
            '<span class="tlw-main"><span class="tlw-name">' + esc(a.name) + "</span>" +
            '<span class="tlw-sub">' + (a.audios_count ? esc(count(a.audios_count)) : T("افتح قائمة تسجيلاته", "Open his recordings")) + "</span></span>" +
            '<span class="tlw-side">' + (ar() ? "\u2039" : "\u203A") + "</span>");
        var run = function () { openAuthor(a); };
        row.addEventListener("click", run);
        row.__run = run;
        row.__reciter = a;
        if (rfavHas(a.slug)) row.classList.add("is-fav");
        listEl.appendChild(row);
        st.items.push(row);
    }

    /* the small header row of a reciter or a surah page: a monogram, the name, and a line kept for the counts */
    function headRow(mono, name, sub) {
        var row = el("div", "aplx-row tlw-row");
        row.appendChild(el("span", "tlw-mono", esc(mono)));
        var main = el("span", "tlw-main");
        main.appendChild(el("span", "tlw-name", esc(name)));
        var s2 = el("span", "tlw-sub", esc(sub || ""));
        main.appendChild(s2);
        row.appendChild(main);
        row.__sub = s2;
        return row;
    }
    /* ---------- one reciter ---------- */
    function openAuthor(a) {
        if (letterEl) letterEl.style.display = "none";
        VIEW = { kind: "author", a: a, audios: [], page: 0, last: 1, total: 0, mushafs: [], sections: null };
        drawAuthor();
    }
    /* the reciter's page is the app's: a header with his picture, his name and his whole count, then
       "الأقسام" - the groups the API really gives for him (the type and the rewaya of a mushaf), each
       with its own count, and last "كل تسجيلاته" so no recording is left outside a section. */
    /* a reciter who only exists in the second source: his own sections, straight from the package */
    function drawMajlisAuthor(v) {
        if (!v.majlis || !v.majlis.tracks) {
            /* v8.9.267 (LG): his tracks are a file of their own now, read before the screen is built */
            clearList(); st.items = []; st.zone = 2; st.f = 0;
            st.head = headRow(normName(v.a.name).charAt(0) || "?", v.a.name, T("جارٍ تحميل تسجيلاته…", "Loading his recordings…"));
            listEl.appendChild(st.head);
            majlisTracks(v.majlis, function (ok) {
                if (!box || VIEW !== v) return;
                if (!ok) { note(T("تعذّر التحميل · OK للمحاولة تاني", "Couldn't load · OK to retry")); st.retry = function () { drawMajlisAuthor(v); }; return; }
                drawMajlisAuthor(v);
            });
            return;
        }
        clearList(); st.items = []; st.zone = 2; st.f = 0;
        st.head = headRow(normName(v.a.name).charAt(0) || "?", v.a.name, dg((v.majlis.tracks || []).length) + " " + T("تسجيلاً", "recordings"));
        listEl.appendChild(st.head);
        listEl.appendChild(sectionLabel(T("الأقسام", "Sections")));
        var grid = el("div", "tlw-secs");
        var allList = (v.majlis.tracks || []).map(function (t) {
            return { id: "majlis-" + (t.u || "").slice(-18), title: t.t || "", duration: majlisSecs(t.d),
                     original_url: t.u || "", surahs: t.n ? [{ id: t.n }] : [], majlis: 1 };
        });
        [{ label: T("كل تسجيلاته", "All his recordings"), n: allList.length, key: "all", list: allList }]
            .concat((v.majlis.sections || []).map(function (sec) {
                return { label: sec.name, n: sec.n, key: "majlis:" + sec.id, list: majlisAudios(v.majlis, sec.id) };
            })).forEach(function (sec) {
                var c = el("div", "aplx-card tlw-sec",
                    '<span class="tlw-sec__name">' + esc(sec.label) + "</span>" +
                    '<span class="tlw-sec__n">' + dg(sec.n) + " " + T("تلاوة", "recordings") + "</span>" +
                    '<span class="tlw-sec__go">' + (ar() ? "\u2039" : "\u203A") + "</span>");
                var run = function () { openSection(v, sec); };
                c.addEventListener("click", run);
                c.__run = run;
                grid.appendChild(c);
                st.items.push(c);
            });
        listEl.appendChild(grid);
        st.footNote = dg(st.items.length) + " " + T("أقسام · OK للدخول", "sections · OK to open");
        paintFoot();
    }
    function drawAuthor() {
        var v = VIEW;
        if (v && v.a && v.a.majlisOnly) {
            loadMajlis(function (ok) {
                if (!ok || VIEW !== v) return;
                v.majlis = majlisFor(v.a.name);
                if (v.majlis) drawMajlisAuthor(v);      /* loads his tracks itself */
            });
            return;
        }
        clearList();
        st.items = [];
        st.zone = 2; st.f = 0;
        st.head = headRow(normName(v.a.name).charAt(0) || "?", v.a.name, T("جارٍ تحميل أقسامه…", "Loading his sections…"));
        listEl.appendChild(st.head);
        st.loading = true;
        get("/authors/" + encodeURIComponent(v.a.slug), function (ok, d) {
            if (!box || !VIEW || VIEW !== v) return;
            st.loading = false;
            if (!ok || !d || !d.author) { clearList(); note(T("تعذّر التحميل · OK للمحاولة تاني", "Couldn't load · OK to retry")); st.retry = function () { drawAuthor(); }; st.items = []; return; }
            v.total = (d.audios_meta && d.audios_meta.total) || (d.audios || []).length;
            v.last = (d.audios_meta && d.audios_meta.last_page) || 1;
            v.page = 1;
            v.audios = d.audios || [];
            v.muratal = d.muratal_rewayat || [];
            v.mujawad = d.mujawad_rewayat || [];
            v.photo = (d.author && d.author.photo) || v.a.photo || "";
            /* a reciter with one kind of recording gets no sections screen: his recordings, straight away */
            var types = (v.muratal || []).length + (v.mujawad || []).length;
            v.sections = [{ label: T("كل تسجيلاته", "All his recordings"), n: v.total, q: "", key: "all" }];
            if (types <= 1) {
                /* one kind of recording: his list straight away - unless the second source has sections for him */
                loadMajlis(function (ok2) {
                    if (!box || VIEW !== v) return;
                    var m = ok2 ? majlisFor(v.a && v.a.name) : null;
                    if (!m) { openSection(v, v.sections[0]); if (VIEW) VIEW.back = null; return; }
                    v.majlis = m;
                    majlisTracks(m, function (okT) {
                        if (!box || VIEW !== v) return;
                        if (okT) addMajlisSections(v, m);
                        paintAuthor(); focusItem(0);
                    });
                });
                return;
            }
            paintAuthor();
            scanAuthor(v);                       /* the sections are counted from his own list, a moment later */
            loadMushafs(v);
        });
    }
    function paintAuthor() {
        var v = VIEW;
        clearList();
        st.items = [];
        listEl.appendChild(st.head);
        if (st.head && st.head.__sub) st.head.__sub.textContent = dg(v.total) + " " + T("تسجيلاً", "recordings");
        listEl.appendChild(sectionLabel(T("الأقسام", "Sections")));
        var grid = el("div", "tlw-secs");
        (v.sections || []).forEach(function (sec) {
            var c = el("div", "aplx-card tlw-sec",
                '<span class="tlw-sec__name">' + esc(sec.label) + "</span>" +
                '<span class="tlw-sec__n">' + (sec.n === null ? "…" : dg(sec.n) + " " + T("تلاوة", "recordings")) + "</span>" +
                '<span class="tlw-sec__go">' + (ar() ? "\u2039" : "\u203A") + "</span>");
            var run = function () { openSection(v, sec); };
            c.addEventListener("click", run);
            c.__run = run;
            grid.appendChild(c);
            st.items.push(c);
        });
        listEl.appendChild(grid);
        (v.mushafs || []).forEach(function (m) { addMushafRow(m); });
        st.footNote = dg((v.sections || []).length) + " " + T("قسم · OK يفتح القسم", "sections · OK opens one");
        paintFoot();
    }
    /* one section: its recordings in the mushaf's order, a page at a time */
    /* the sections the way مجلس القراء arranges them, read from the recording itself -
       its name first, then its length. Every recording lands in exactly one, so the parts are the whole. */
    function secOf(a) {
        var t = String((a && a.title) || ""), d = (a && a.duration) || 0;
        if (/ابتهال|ابتهالات|دعاء|أدعية|مناجاة|يا ?رب|إلهي|الهي|صلوا|مدح|نشيد|أناشيد|اناشيد|أنشودة|ذكر|تسبيح|استغفار|تكبير|مولد/.test(t)) return "ibtihal";
        if (/محفل|محافل|حفلة|حفل|مجلس|ليلة|مقام|خارج/.test(t) || d >= 2700) return "mahafil";
        if (/إذاع|برنامج|الإذاعة/.test(t)) return "radio";
        if (/مجوّد|مجود/.test(t)) return "mujawad";
        if (d >= 600 && (/سورة|^[0-9]{1,3}\s*-/.test(t) || (a.surahs && a.surahs.length))) return "murattal";
        return "mutafarriqa";
    }
    var SEC_NAMES = {
        mujawad: ["المصحف المجوّد", "Mujawwad mushaf"],
        murattal: ["المصحف المرتل", "Murattal mushaf"],
        mahafil: ["محافل خارجية وحفلات", "Assemblies and concerts"],
        radio: ["التلاوات الإذاعية المتفرقة", "Scattered radio recitations"],
        ibtihal: ["ابتهالات الاستوديو", "Studio supplications"],
        mutafarriqa: ["تسجيلات متنوعة", "Mixed recordings"]
    };
    function buildSections(list) {
        var order = ["mujawad", "murattal", "mahafil", "radio", "ibtihal", "mutafarriqa"], out = [], by = {}, i;
        for (i = 0; i < list.length; i++) { var k = secOf(list[i]); (by[k] = by[k] || []).push(list[i]); }
        order.forEach(function (k) {
            if (!by[k] || !by[k].length) return;
            out.push({ label: T(SEC_NAMES[k][0], SEC_NAMES[k][1]), n: by[k].length, key: k, list: by[k] });
        });
        return out;
    }
    /* one recording once, by its own id, and by its link when the id is missing */
    function audKey(a) { return String((a && (a.id || a.slug || a.url || a.original_url)) || ""); }
    function uniqAudios(list) {
        var seen = {}, out = [];
        (list || []).forEach(function (a) { var k = audKey(a); if (!k || seen[k]) return; seen[k] = 1; out.push(a); });
        return out;
    }
    /* ---------- the second source: the Majlis al-Qurra app's own sections ----------
       Read at build time (tools/make-majlis.py) because the site sends no CORS headers, and
       credited on the About page. Tilawah stays the default and the fallback. */
    /* v8.9.267 (LG): the catalogue used to arrive as one 3.3 MB script holding every track of every reciter - 1.33 MB
       of gzip, 7.5 s before a majlis reciter's page could draw. It is split now (tools/make-majlis.py): this index is
       11 KB and says who exists, his sections and their counts; the tracks of the one reciter being opened are read
       when his page opens (3-414 KB, 1-60 KB of gzip). Same data, same source. */
    function loadMajlis(done) {
        if (window.APL_MAJLIS) { done(true); return; }
        if (MAJLIS_TRIED) { done(false); return; }
        MAJLIS_TRIED = true;
        getLocal("data/majlis/index.json", function (ok, d) {
            if (ok && d && d.reciters) { window.APL_MAJLIS = d; done(true); return; }
            done(false);
        });
    }
    /* his recordings, once per reciter, on demand. Two callers asking at the same moment share one read. */
    function majlisTracks(rec, done) {
        if (!rec) { done(false); return; }
        if (rec.tracks) { done(true); return; }
        if (rec._wait) { rec._wait.push(done); return; }
        rec._wait = [done];
        function fin(ok) {
            var w = rec._wait || [];
            rec._wait = null;
            w.forEach(function (f) { try { f(ok); } catch (e) {} });
        }
        getLocal("data/majlis/" + encodeURIComponent(rec.slug) + ".json", function (ok, d) {
            if (ok && d && d.tracks) rec.tracks = d.tracks;
            fin(!!(ok && rec.tracks));
        });
    }
    function majlisFor(name) {
        var all = (window.APL_MAJLIS && window.APL_MAJLIS.reciters) || [], n = normAr(name);
        if (!n) return null;
        for (var i = 0; i < all.length; i++) {
            var m = normAr(all[i].name);
            if (m === n || m.indexOf(n) >= 0 || n.indexOf(m) >= 0) return all[i];
        }
        return null;
    }
    /* the second source writes its length as "28:57", the page counts in seconds */
    function majlisSecs(d) {
        if (typeof d === "number") return d;
        var p = String(d || "").split(":"), n = 0, i;
        for (i = 0; i < p.length; i++) n = n * 60 + (parseInt(p[i], 10) || 0);
        return n;
    }
    function majlisAudios(rec, sectionId) {
        return (rec.tracks || []).filter(function (t) { return t.s === sectionId; }).map(function (t) {
            return { id: "majlis-" + (t.u || "").slice(-18), title: t.t || "", duration: majlisSecs(t.d),
                     original_url: t.u || "", surahs: t.n ? [{ id: t.n }] : [], majlis: 1 };
        });
    }
    /* a section the reciter already has from Tilawah keeps its name and takes the extra recordings;
       only what Tilawah has nothing like (the four-part, the first recordings, the Saudi radio, the studio
       supplications) becomes a section of its own. Nothing is counted twice. */
    function majlisKind(name) {
        var n = normAr(name);
        /* these four have no twin on Tilawah: they keep a section of their own */
        if (/رياعي|رباعي|بكر|السعوديه|السعودية/.test(n)) return "";
        if (/مجوّد|مجود/.test(n)) return "mujawad";
        if (/مرتل/.test(n)) return "murattal";
        if (/محفل|حفل|مجلس/.test(n)) return "mahafil";
        if (/اذاع|إذاع/.test(n)) return "radio";
        if (/ابتهال/.test(n)) return "ibtihal";
        return "";
    }
    /* the same recording can come from both sources under a different link: his name for it, and its surah */
    function audTitleKey(a) {
        var t = normAr((a && a.title) || ""), s = ((a && a.surahs) || [])[0], sid = "";
        if (s) sid = String(typeof s === "object" ? (s.id != null ? s.id : (s.name || "")) : s);
        return t ? t + "|" + sid : "";
    }
    function addMajlisSections(v, m) {
        var seenUrl = {};
        (v.sections || []).forEach(function (sec) {
            (sec.list || []).forEach(function (a) { var k = audKey(a); if (k) seenUrl[k] = 1; });
        });
        (m.sections || []).forEach(function (sec) {
            var kind = majlisKind(sec.name);
            var host = kind ? (v.sections || []).filter(function (x) { return x.key === kind; })[0] : null;
            var target = host || { label: sec.name, n: 0, key: "majlis:" + sec.id, list: [] };
            /* the same recording once inside the section it goes to: the same surah in the murattal and in the
               mujawwad are two recordings, not a repeat */
            var seenT = {};
            (target.list || []).forEach(function (a) { var kt = audTitleKey(a); if (kt) seenT[kt] = 1; });
            var list = majlisAudios(m, sec.id).filter(function (a) {
                var k = audKey(a), kt = audTitleKey(a);
                if ((k && seenUrl[k]) || (kt && seenT[kt])) return false;
                if (k) seenUrl[k] = 1;
                if (kt) seenT[kt] = 1;
                return true;
            });
            if (!list.length) return;
            if (host) { host.list = (host.list || []).concat(list); host.n = host.list.length; return; }
            target.list = list;
            target.n = list.length;
            v.sections.push(target);
        });
    }
    /* his whole list, a few pages at a time, so the sections can be counted from it exactly */
    function scanAuthor(v) {
        var pages = Math.max(1, Math.min(80, v.last || 1)), got = [], next = 1, live = 0, finished = 0, tries = {};
        function pump() { while (live < 4 && next <= pages) { var p = next++; live++; fetch(p); } }
        function fetch(p) {
            get("/authors/" + encodeURIComponent(v.a.slug) + "?page=" + p, function (ok, d) {
                if ((!ok || !d || !d.audios) && (tries[p] = (tries[p] || 0) + 1) <= 2) { fetch(p); return; }   /* a page that failed is asked again */
                live--; finished++;
                if (ok && d && d.audios) got = got.concat(d.audios);
                if (box && VIEW === v && st.head && st.head.__sub && !v.scan) st.head.__sub.textContent = dg(got.length) + " / " + dg(v.total) + " · " + T("جارٍ ترتيب الأقسام…", "Arranging the sections…");
                if (finished >= pages) { finish(); return; }
                pump();
            });
        }
        function finish() {
            if (!box || VIEW !== v) return;
            v.scan = uniqAudios(got);
            var uniq = uniqAudios(got);
            v.sections = [{ label: T("كل تسجيلاته", "All his recordings"), n: uniq.length, key: "all", list: uniq }].concat(buildSections(uniq));
            paintAuthor(); focusItem(0);
            loadMajlis(function (ok) {
                if (!ok || !box || VIEW !== v) return;
                var m = majlisFor(v.a && v.a.name);
                if (!m) return;
                v.majlis = m;
                majlisTracks(m, function (okT) {
                    if (!okT || !box || VIEW !== v) return;
                    addMajlisSections(v, m);
                    paintAuthor(); focusItem(0);
                });
            });
        }
        pump();
    }
    function openSection(v, sec) {
        VIEW = { kind: "section", a: v.a, sec: sec, audios: [], page: 0, last: 1, total: sec.n || 0, back: v };
        if (sec.list) {
            VIEW.local = sec.list;
            VIEW.page = 1;
            VIEW.last = Math.max(1, Math.ceil(sec.list.length / 30));
            VIEW.total = sec.list.length;
            VIEW.audios = sec.list.slice(0, 30);
            paintSection();
            return;
        }
        drawSection();
    }
    function drawSection() {
        var v = VIEW;
        clearList(); st.items = []; st.zone = 2; st.f = 0;
        st.head = headRow(normName(v.a.name).charAt(0) || "?", v.sec.label, T("جارٍ تحميل التلاوات…", "Loading the recordings…"));
        listEl.appendChild(st.head);
        st.loading = true;
        get("/authors/" + encodeURIComponent(v.a.slug) + (v.sec.q || ""), function (ok, d) {
            if (!box || VIEW !== v) return;
            st.loading = false;
            if (!ok || !d || !d.audios) { clearList(); note(T("تعذّر التحميل · OK للمحاولة تاني", "Couldn't load · OK to retry")); st.retry = function () { drawSection(); }; st.items = []; return; }
            v.total = (d.audios_meta && d.audios_meta.total) || (d.audios || []).length;
            v.last = (d.audios_meta && d.audios_meta.last_page) || 1;
            v.page = 1;
            v.audios = d.audios || [];
            paintSection();
        });
    }
    function paintSection() {
        var v = VIEW;
        clearList(); st.items = [];
        listEl.appendChild(st.head);
        if (st.head && st.head.__sub) st.head.__sub.textContent = dg(v.total) + " " + T("تلاوة", "recordings");
        sortAudios(v.audios).forEach(function (a) { addAudioRow(a, null); });
        if (v.page < v.last) { st.more = function () { loadSectionPage(v); }; addMoreRow(); } else st.more = null;
        st.footNote = dg(v.total) + " " + T("تلاوة · OK للتشغيل", "recordings · OK to play");
        paintFoot();
    }
    function loadSectionPage(v) {
        if (st.loading) return;
        if (v.local) {
            v.page++;
            v.audios = v.local.slice(0, v.page * 30);
            paintSection();
            focusItem(st.f);
            return;
        }
        st.loading = true;
        get("/authors/" + encodeURIComponent(v.a.slug) + (v.sec.q || "") + (v.sec.q ? "&" : "?") + "page=" + (v.page + 1), function (ok, d) {
            st.loading = false;
            if (!box || VIEW !== v) return;
            if (!ok || !d || !d.audios) { removeMoreRow(); st.more = null; return; }
            v.page++;
            v.audios = v.audios.concat(d.audios || []);
            paintSection(); markPlaying(); focusItem(st.f);
        });
    }
    function addMoreRow() {
        removeMoreRow();
        var r = el("div", "aplx-row tlw-row", '<span class="tlw-main"><span class="tlw-name">' + esc(T("المزيد…", "More…")) + "</span></span>");
        var run = function () { if (st.more) st.more(); };
        r.addEventListener("click", run);
        r.__run = run;
        r.__more = true;
        listEl.appendChild(r);
        st.items.push(r);
    }
    function removeMoreRow() {
        var l = st.items || [], keep = [];
        for (var i = 0; i < l.length; i++) {
            if (l[i].__more) { if (l[i].parentNode) l[i].parentNode.removeChild(l[i]); }
            else keep.push(l[i]);
        }
        st.items = keep;
    }
    function addAudioRow(a, who) {
        var url = a.url || a.original_url || "";
        var parts = [];
        if (who && who.name) parts.push(who.name);
        if (a.surahs && a.surahs.length) parts.push(a.surahs.map(function (s) { return s.label || ""; }).filter(Boolean).join(" · "));
        if (a.duration) parts.push(mmss(a.duration));
        if (a.plays_count) parts.push(dg(a.plays_count) + " " + T("استماع", "plays"));
        var row = el("div", "aplx-row tlw-row",
            '<span class="tlw-main"><span class="tlw-name">' + esc(a.title || a.slug) + "</span>" +
            '<span class="tlw-sub">' + esc(parts.join(" · ")) + "</span></span>" +
            '<span class="tlw-side">' + (url ? "\u25B6" : "") + "</span>");
        row.__url = url; row.__audio = a; row.__who = who || null;
        /* the feed's own way in: a recitation there opens on the whole screen, an ayah at a time,
           with no button and no word about it. Every other list plays the recording as it always did. */
        /* every recitation opens on the whole screen, from any tab, by itself */
        var reels = !!url;
        var run = reels
            ? function () { openReelFor(a, who || null); }
            : function () { playUrl(url, a.title || "", who ? who.name : ""); histPush(a, who); markPlaying(); };
        row.addEventListener("click", run);
        row.__run = run;
        /* a long press plays it as reels: the same recording, an ayah at a time */
        var sn = surahNo(a);
        if (sn >= 1 && sn <= 114 && url) row.__reel = function () { openReelFor(a, who || null); };
        listEl.appendChild(row);
        st.items.push(row);
    }
    /* the complete mushafs of this reciter: the site's own list, per rewaya and type, each one a
       downloadable archive. The TV cannot download a whole mushaf, so OK shows a QR to fetch it
       on a phone. Nothing is streamed that the site does not stream. */
    function loadMushafs(v) {
        var jobs = [];
        (v.muratal || []).forEach(function (r) { jobs.push({ rewaya: r.code, name: r.name, type: 0, label: T("مرتل", "Murattal") }); });
        (v.mujawad || []).forEach(function (r) { jobs.push({ rewaya: r.code, name: r.name, type: 1, label: T("مجوّد", "Mujawwad") }); });
        if (!jobs.length) return;
        var left = jobs.length, got = [];
        jobs.forEach(function (j) {
            get("/mushafs?rewaya_id=" + j.rewaya + "&author=" + encodeURIComponent(v.a.slug) + "&type=" + j.type, function (ok, d) {
                if (ok && d && d.data && d.data.length) {
                    d.data.forEach(function (m) {
                        got.push({ name: m.name, rewaya: j.name, label: j.label, link: m.download_link || "" });
                    });
                }
                left--;
                if (left === 0 && box && VIEW === v) {
                    v.mushafs = got;
                    if (st.f <= 0) { paintAuthor(); markPlaying(); }   /* only while the reader is still at the top */
                }
            });
        });
    }
    function addMushafRow(m) {
        var row = el("div", "aplx-row tlw-row",
            '<span class="tlw-main"><span class="tlw-name">' + esc(m.name) + "</span>" +
            '<span class="tlw-sub">' + esc(T("مصحف كامل", "Complete mushaf") + " · " + m.rewaya + " · " + m.label) + "</span></span>" +
            '<span class="tlw-badge" style="background:rgba(255,211,107,.18);color:#ffd36b">QR</span>');
        var run = function () { openQr(m.name, T("امسح الكود تنزّل المصحف كامل على الموبايل", "Scan to download the whole mushaf on a phone"), m.link, VIEW && VIEW.a); };
        row.addEventListener("click", run);
        row.__run = run;
        listEl.appendChild(row);
        st.items.push(row);
    }

    /* ---------- one surah ---------- */
    function openSurah(s) {
        if (letterEl) letterEl.style.display = "none";
        VIEW = { kind: "surah", s: s, audios: [], page: 0, last: 1, total: 0 };
        drawSurah();
    }
    function drawSurah() {
        var v = VIEW;
        clearList(); st.items = []; st.zone = 2; st.f = 0;
        var head = headRow(dg(v.s.id), v.s.name, dg(v.s.ayah) + " " + T("آية", "verses") + " · " + (v.s.revelation || ""));
        listEl.appendChild(head);
        st.head = head;
        note(T("جارٍ تحميل التلاوات…", "Loading the recordings…"));
        get("/surahs/" + v.s.id, function (ok, d) {
            if (!box || VIEW !== v) return;
            if (!ok || !d || !d.audios) { clearList(); note(T("تعذّر التحميل · OK للمحاولة تاني", "Couldn't load · OK to retry")); st.retry = function () { drawSurah(); }; st.items = []; return; }
            v.total = (d.audios_meta && d.audios_meta.total) || (d.audios || []).length;
            v.last = (d.audios_meta && d.audios_meta.last_page) || 1;
            v.page = 1;
            v.audios = d.audios || [];
            paintSurah();
        });
    }
    function paintSurah() {
        var v = VIEW;
        clearList(); st.items = [];
        listEl.appendChild(st.head);
        if (st.head && st.head.__sub) st.head.__sub.textContent = dg(v.total) + " " + T("تلاوة", "recordings") + " · " + (v.s.revelation || "");
        sortAudios(v.audios).forEach(function (a) { addAudioRow(a, a.author || null); });
        if (v.page < v.last) { st.more = function () { loadSurahPage(v); }; addMoreRow(); } else st.more = null;
        st.footNote = dg(v.total) + " " + T("تلاوة · OK للتشغيل", "recordings · OK to play");
        paintFoot();
    }
    function loadSurahPage(v) {
        if (st.loading) return;
        st.loading = true;
        get("/surahs/" + v.s.id + "?page=" + (v.page + 1), function (ok, d) {
            st.loading = false;
            if (!box || VIEW !== v) return;
            if (!ok || !d || !d.audios) { removeMoreRow(); st.more = null; return; }
            v.page++;
            var fresh = d.audios || [];
            v.audios = v.audios.concat(fresh);
            removeMoreRow();
            paintSurah(); markPlaying(); focusItem(st.f);
            return;
        });
    }

    /* ---------- favourite reciters: a long press on the name, as the radio does ---------- */
    var RF_KEY = "apl.talawat.v1.rfav";
    function rfavList() { try { var v = JSON.parse(global.localStorage.getItem(RF_KEY) || "[]"); return v && v.length ? v : []; } catch (e) { return []; } }
    function rfavHas(slug) { var l = rfavList(), i; for (i = 0; i < l.length; i++) if (l[i].slug === slug) return true; return false; }
    function rfavToggle(a) {
        var l = rfavList(), i, had = false;
        for (i = 0; i < l.length; i++) if (l[i].slug === a.slug) { l.splice(i, 1); had = true; break; }
        if (!had) l.unshift({ slug: a.slug, name: a.name });
        try { global.localStorage.setItem(RF_KEY, JSON.stringify(l.slice(0, 40))); } catch (e) {}
        if (APL.toast) APL.toast(had ? T("اتشال من المفضلين", "Removed from favourites") : T("اتضاف للمفضلين", "Added to favourites"), true);
        if (st && st.tabId === "reciters" && !VIEW) { buildLetters(); drawReciters(); focusItem(0); }
        return !had;
    }
    /* the favourites strip sits above the letters, as the radio's does */
    function buildFavStrip() {
        if (!favStripEl) return;
        favStripEl.innerHTML = "";
        var l = rfavList();
        if (!l.length) { favStripEl.style.display = "none"; return; }
        favStripEl.style.display = "";
        l.forEach(function (a) {
            var pill = el("div", "tlw-favp", esc(a.name));
            var run = function () { openAuthor(a); };
            pill.addEventListener("click", run);
            pill.__run = run;
            pill.__reciter = a;
            favStripEl.appendChild(pill);
            st.items.push(pill);
        });
    }

    /* ---------- typing: a small Arabic keyboard and the site's own search ---------- */
    var KB_ROWS = ["ابتثجحخد", "ذرزسشصضط", "ظعغفقكلم", "نهوي"];
    function openSearch() {
        VIEW = { kind: "search", q: "", results: null, busy: false };
        drawSearch();
    }
    function drawSearch() {
        var v = VIEW;
        clearList(); st.items = []; st.zone = 2; st.f = 0;
        st.head = headRow(T("بحث", "Search"), T("ابحث عن قارئ أو تلاوة", "Find a reciter or a recording"), v.q || T("اكتب بالريموت تحت", "Type with the remote below"));
        listEl.appendChild(st.head);
        var pad = el("div", "tlw-kb");
        KB_ROWS.forEach(function (row) {
            var line = el("div", "tlw-kb__row");
            row.split("").forEach(function (ch) { line.appendChild(kbKey(ch, function () { v.q += ch; drawSearch(); })); });
            pad.appendChild(line);
        });
        var acts = el("div", "tlw-kb__row");
        acts.appendChild(kbKey(T("مسافة", "Space"), function () { v.q += " "; drawSearch(); }, true));
        acts.appendChild(kbKey(T("مسح", "Delete"), function () { v.q = v.q.slice(0, -1); drawSearch(); }, true));
        acts.appendChild(kbKey(T("بحث", "Search"), function () { runSearch(v); }, true));
        pad.appendChild(acts);
        listEl.appendChild(pad);
        if (v.results) paintResults(v);
        st.footNote = T("اختر حرفاً · الزر الأخضر يفتح البحث", "pick a letter · the green key opens the search");
        paintFoot();
    }
    function kbKey(label, run, wide) {
        var b = el("div", "tlw-kb__k" + (wide ? " tlw-kb__k--w" : ""), esc(label));
        b.addEventListener("click", run);
        b.__run = run;
        st.items.push(b);
        return b;
    }
    function runSearch(v) {
        var q = String(v.q || "").trim();
        if (!q || v.busy) return;
        v.busy = true;
        get("/search?q=" + encodeURIComponent(q), function (ok, d) {
            v.busy = false;
            if (!box || VIEW !== v) return;
            if (!ok || !d) { APL.toast && APL.toast(T("تعذّر البحث", "The search failed"), true); return; }
            v.results = d.results || [];
            drawSearch();
            focusItem(0);
        });
    }
    function paintResults(v) {
        var res = v.results || [];
        listEl.appendChild(sectionLabel(dg(res.length) + " " + T("نتيجة", "results")));
        res.forEach(function (r) {
            var row = el("div", "aplx-row tlw-row",
                '<span class="tlw-mono">' + esc(normName(r.name).charAt(0) || "?") + "</span>" +
                '<span class="tlw-main"><span class="tlw-name">' + esc(r.name) + "</span>" +
                '<span class="tlw-sub">' + esc(((r.audios || []).length) + " " + T("تلاوة في النتيجة", "recordings in the result")) + "</span></span>" +
                '<span class="tlw-side">' + (ar() ? "\u2039" : "\u203A") + "</span>");
            var run = function () { openAuthor({ slug: r.slug, name: r.name }); };
            row.addEventListener("click", run);
            row.__run = run;
            listEl.appendChild(row);
            st.items.push(row);
            (r.audios || []).slice(0, 3).forEach(function (a) {
                var ar2 = el("div", "aplx-row tlw-row",
                    '<span class="tlw-main"><span class="tlw-name">' + esc(a.title || "") + "</span>" +
                    '<span class="tlw-sub">' + esc([r.name, a.surah_name || ""].filter(Boolean).join(" · ")) + "</span></span>" +
                    '<span class="tlw-side">' + (a.url ? "\u25B6" : "") + "</span>");
                ar2.__url = a.url || ""; ar2.__audio = a; ar2.__who = r;
                var run2 = function () { playUrl(a.url || "", a.title || "", r.name); histPush(a, r); markPlaying(); };
                ar2.addEventListener("click", run2);
                ar2.__run = run2;
                listEl.appendChild(ar2);
                st.items.push(ar2);
            });
        });
    }

    /* ---------- the reels: one ayah at a time, on the whole screen ----------
       The exact way first: everyayah carries one file per ayah for 42 reciters, and the launcher
       already holds the Uthmani text (data/quran, Tanzil) - the ayah on screen IS the ayah being
       played. Any other reciter is one recording for the whole surah, so his ayahs are timed by
       their own length in letters over the recording's length, against the audio element's own
       clock and re-planned at every ayah. */
    var MAJLIS_TRIED = false;
    var REEL = null, REEL_TICK = 260, QURAN = { meta: null, juz: {}, recs: null, byName: {} };
    /* the Quran text ships in the package (js/quran-text.js): a script tag works where a file:// XHR does not */
    var QT = { state: 0, waiting: [] };      /* 0 not asked, 1 loading, 2 ready, 3 failed */
    function quranText(done) {
        var T = global.APL_QURAN_TEXT;
        if (T && T.meta) { QURAN.meta = T.meta; QURAN.all = T.juz || {}; done(true); return; }
        if (QT.state === 2) { done(!!QURAN.meta); return; }
        if (QT.state === 1) { QT.waiting.push(done); return; }
        QT.state = 1; QT.waiting.push(done);
        var sc = document.createElement("script");
        sc.src = "js/quran-text.js";
        sc.onload = function () {
            var t = global.APL_QURAN_TEXT;
            if (t && t.meta) { QURAN.meta = t.meta; QURAN.all = t.juz || {}; QT.state = 2; }
            else QT.state = 3;
            var w = QT.waiting; QT.waiting = [];
            w.forEach(function (f) { try { f(QT.state === 2); } catch (e) {} });
        };
        sc.onerror = function () {
            QT.state = 3;
            var w = QT.waiting; QT.waiting = [];
            w.forEach(function (f) { try { f(false); } catch (e) {} });
        };
        document.head.appendChild(sc);
    }
    function quranMeta(done) {
        if (QURAN.meta) { done(true); return; }
        quranText(function (ok) {
            if (ok) { done(true); return; }
            getLocal("data/quran/meta.json", function (ok2, d) {          /* last resort */
                if (ok2 && d && d.surahs) { QURAN.meta = d; done(true); } else done(false);
            });
        });
    }
    function quranRecs(done) {
        if (QURAN.recs) { done(true); return; }
        getLocal("data/quran/reciters.json", function (ok, d) { if (ok && d) { QURAN.recs = d; } done(!!QURAN.recs); });
    }
    /* a file from the package, not from the network */
    function getLocal(path, cb) {
        var x = new XMLHttpRequest(), done = false;
        function fin(ok, d) { if (done) return; done = true; cb(!!ok, d || null); }
        try {
            x.open("GET", path, true);
            x.timeout = 12000;
            x.onload = function () { if (x.status === 200 || x.status === 0) { try { fin(true, JSON.parse(x.responseText)); } catch (e) { fin(false); } } else fin(false); };
            x.onerror = function () { fin(false); };
            x.ontimeout = function () { fin(false); };
            x.send();
        } catch (e) { fin(false); }
    }
    function juzOf(global) {
        var b = QURAN.meta.juz, i;
        for (i = 0; i < b.length - 1; i++) if (global >= b[i] && global < b[i + 1]) return i + 1;
        return 30;
    }
    function pad3(n) { n = String(n); return ("00" + n).slice(-3); }
    function ayahUrl(rec, surah, ayah) { return "https://everyayah.com/data/" + rec.key + "/" + pad3(surah) + pad3(ayah) + ".mp3"; }

    /* the words of an ayah, and how much of the recitation each one takes: letters, not words */
    function lettersOf(s) {
        var t = String(s || "").replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, "");
        var m = t.match(/[\u0621-\u064A]/g);
        return m ? m.length : 1;
    }
    function stripBasmala(t) {
        var w = String(t || "").split(/\s+/).filter(Boolean);
        if (w.length > 4 && w[0].replace(/[\u064B-\u0652\u0670\u0640]/g, "") === "\u0628\u0633\u0645") return w.slice(4).join(" ");
        return t;
    }
    /* every ayah of a surah, from the Uthmani text in the package (one file per juz, read once) */
    function surahVerses(surah, done) {
        quranMeta(function (ok) {
            var sm = ok && QURAN.meta ? QURAN.meta.surahs[surah - 1] : null;
            if (!sm) { done(null); return; }
            if (QURAN.all) {                       /* the packaged text: nothing to fetch at all */
                var out0 = [], g0, d0;
                for (g0 = sm[1]; g0 <= sm[1] + sm[2] - 1; g0++) {
                    d0 = QURAN.all[juzOf(g0)];
                    out0.push(d0 && d0.verses ? (d0.verses[g0 - d0.start] || "") : "");
                }
                if (surah !== 1 && surah !== 9 && out0.length) out0[0] = stripBasmala(out0[0]);
                done(out0);
                return;
            }
            var first = sm[1], last = sm[1] + sm[2] - 1, i, need = [];
            for (i = juzOf(first); i <= juzOf(last); i++) if (!QURAN.juz[i]) need.push(i);
            var left = need.length;
            function fin() {
                var out = [], g, d;
                for (g = first; g <= last; g++) {
                    d = QURAN.juz[juzOf(g)];
                    out.push(d && d.verses ? (d.verses[g - d.start] || "") : "");
                }
                /* the text carries the basmala at the head of a surah's first ayah; the recitation does not */
                if (surah !== 1 && surah !== 9 && out.length) out[0] = stripBasmala(out[0]);
                done(out);
            }
            if (!left) { fin(); return; }
            need.forEach(function (n) {
                getLocal("data/quran/juz/" + (n < 10 ? "0" : "") + n + ".json", function (ok2, d) {
                    if (ok2 && d) QURAN.juz[n] = d;
                    if (--left <= 0) fin();
                });
            });
        });
    }
    /* is this reciter one of everyayah's 42? the names are the same names, written a little differently */
    var TITLES = ["الشيخ", "القارئ", "الدكتور", "المهندس"];
    function nameTokens(s) {
        var t = String(s || "").replace(/[\u064B-\u0652\u0670\u0640]/g, "")
            .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627").replace(/[\u0649\u0626]/g, "\u064A")
            .replace(/\u0624/g, "\u0648").replace(/\u0629/g, "\u0647")
            .replace(/\u0639\u0628\u062F(?=\S)/g, "\u0639\u0628\u062F ")   /* عبدالباسط is عبد الباسط */
            .replace(/[^\u0621-\u064A\s]/g, " ").replace(/\s+/g, " ").trim();
        return t.split(" ").filter(function (w) { return w.length > 1 && TITLES.indexOf(w) < 0; });
    }
    function reelRec(name) {
        if (!QURAN.recs) return null;
        var mine = nameTokens(name), key = mine.join(" ");
        if (QURAN.byName.hasOwnProperty(key)) return QURAN.byName[key];
        var best = null, bestScore = 0;
        var SKIP = ["مجود", "مرتل", "معلم", "المصحف", "تلاوات"];
        QURAN.recs.forEach(function (r) {
            var theirs = nameTokens(r.name_ar).filter(function (t) { return SKIP.indexOf(t) < 0; });
            if (!theirs.length) return;
            var hit = 0;
            theirs.forEach(function (t) { if (mine.indexOf(t) >= 0) hit++; });
            var score = hit / theirs.length;
            if (score > bestScore) { bestScore = score; best = r; }
        });
        var out = bestScore >= 0.6 ? best : null;
        if (out && bestScore < 1 && mine.length < 2) out = null;   /* one shared word is not the same man */
        QURAN.byName[key] = out;
        return out;
    }

    /* one recitation, on the whole screen: exact when everyayah carries it ayah by ayah,
       timed from the recording itself when it does not */
    /* a recording whose data carries no surah usually names it in its title */
    /* the surah a recording names: whole words only, the longest name wins.
       A one-letter surah (ص، ق، ن) counts only when it stands alone - as a substring it is inside half the language. */
    function normAr(x) {
        return String(x || "")
            .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
            .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627")
            .replace(/[\u0649\u0626]/g, "\u064A")
            .replace(/\u0629/g, "\u0647")
            .replace(/[^\u0621-\u064A0-9]+/g, " ")
            .replace(/^\s+|\s+$/g, "");
    }
    function surahFromTitle(t) {
        if (!QURAN.meta) return 0;
        var n = normAr(t);
        if (!n) return 0;
        var toks = n.split(" "), best = 0, bestLen = 0, i, j;
        for (i = 0; i < QURAN.meta.surahs.length; i++) {
            var nm = normAr(QURAN.meta.surahs[i][0]);
            if (!nm) continue;
            var want = nm.split(" ");
            /* a name's own «ال» is optional in a title, and a title's «ال» is optional in the name */
            if (want[0].length > 2 && want[0].indexOf("ال") === 0) want[0] = want[0].slice(2);
            if (want.length === 1 && want[0].length <= 2) {
                /* ص، ق، ن: only when the title is that letter alone */
                var alone = toks.filter(function (w) { return w !== "سوره" && !/^[0-9]+$/.test(w); });
                if (alone.length === 1 && alone[0] === want[0] && bestLen < 3) { best = i + 1; bestLen = 3; }
                continue;
            }
            for (j = 0; j + want.length <= toks.length; j++) {
                var hit = true, k;
                for (k = 0; k < want.length; k++) {
                    var a = toks[j + k], b = want[k];
                    if (a.indexOf("و") === 0 && a.length > 4) a = a.slice(1);   /* «والضحى» names الضحى */
                    if (a.indexOf("ال") === 0 && a.length > 3) a = a.slice(2);
                    if (a !== b) { hit = false; break; }
                }
                if (hit && nm.length > bestLen) { best = i + 1; bestLen = nm.length; break; }
            }
        }
        return best;
    }
    /* the screen opens first, always: the picture, the layers, the name and the controls are on the TV
       before a single ayah is known. The text follows when it arrives, and the sound starts at once. */
    /* whatever happens inside, the press answers with a screen: never a press with nothing on it */
    function openReelFor(a, who) {
        try { reelRun(a, who); }
        catch (e) {
            var msg = "REELS error: " + ((e && e.message) || e);
            if (REEL && REEL.box) { reelDiag(msg); return; }
            var d = el("div", "tlw-reel");
            d.style.position = "fixed"; d.style.top = "0"; d.style.left = "0"; d.style.right = "0"; d.style.bottom = "0";
            d.style.zIndex = "2147483000"; d.style.background = "#0b0906"; d.style.color = "#fbf1dc";
            d.style.fontSize = "40px"; d.style.padding = "120px 90px"; d.style.direction = "rtl";
            d.innerHTML = '<div>' + esc((a && a.title) || "") + "</div>" +
                '<div style="font-size:22px;color:#8fe3a4;margin-top:26px;direction:ltr">' + esc(msg) + "</div>" +
                '<div style="font-size:24px;margin-top:30px;color:#ffd36b">' + esc(T("رجوع للخروج", "Back to leave")) + "</div>";
            (box || document.body).appendChild(d);
            try { document.body.classList.add("reels-active"); } catch (e2) {}
        }
    }
    /* a supplication, an anthem, a prayer: not Quran, so the screen carries its name and no verse at all */
    function workName(a) {
        var t = String((a && a.title) || "");
        if (!/ابتهال|ابتهالات|نشيد|أناشيد|دعاء|أدعية|مناجاة/.test(t)) return "";
        if ((a.surahs && a.surahs.length) || /^[0-9]{1,3}\s*-/.test(t)) return "";   /* a numbered surah is Quran, whatever else the name says */
        return t;
    }
    function reelRun(a, who) {
        if (!a) return;
        if (!box) return;
        if (REEL && REEL.opening) return;        /* a second call in the same moment is not a second screen */
        if (REEL) { closeReel(); }              /* one screen at a time: a second press never leaves the old one under the new one */                       /* only this page opens the reels: never the mihrab, the prayer screen or the adhan */
        var url = a.url || a.original_url || "";
        if (!url) { if (APL.toast) APL.toast(T("مفيش رابط صوت للتسجيل ده", "This recording has no audio link"), true); return; }
        histPush(a, who || null);
        REEL = {
            mode: "est", rec: null, surah: surahNo(a), name: "",
            who: (who && who.name) || "", count: 0, ayah: 0,
            verses: [], weights: [], plan: [],
            url: url, dur: a.duration || 0, wEls: [], wW: [], wIdx: -1, tick: 0, ready: false
        };
        try { document.body.classList.add("reels-active"); } catch (eR) {}
        REEL.work = workName(a);
        REEL.opening = 1;
        REEL.calls = (REEL.calls || 0) + 1;
        buildReel();
        /* a recording of the Majlis al-Qurra source carries no ayah timing: its segments sit behind a signed-in,
           Turnstile-checked session, so nothing here knows when an ayah starts. It gets the record and the name,
           never a verse: a verse a second out of place is worse than no verse at all. */
        if (a.majlis || /^majlis-/.test(String(a.id || ""))) {
            REEL.mode = "vinyl";
            REEL.name = a.title || "";
            reelVinyl(a, who);
            reelEst();                       /* the sound starts at once, under the record */
            return;
        }
        if (REEL.work) {
            /* the work's name, big and alone: no verse, no ayah number, the sound plays underneath */
            REEL.name = REEL.work;
            reelPaintWork(REEL.work);
            reelEst();
            return;
        }
        reelPaint(T("جارٍ تحضير النص…", "Preparing the text…"), 0);
        reelEst();                                  /* the sound starts now, not after the text */
        REEL.opening = 0;                           /* the screen is up: the next press is a new screen */
        var r = REEL;
        quranMeta(function () {
            var surah = r.surah;
            if (!(surah >= 1 && surah <= 114)) surah = surahFromTitle(a.title);
            if (!(surah >= 1 && surah <= 114) || !QURAN.meta) {
                if (REEL === r) { r.mode = "vinyl"; reelVinyl(a, who); }   /* no surah: the record, never a sentence */
                return;
            }
            r.surah = surah;
            r.name = QURAN.meta.surahs[surah - 1][0];
            surahVerses(surah, function (verses) {
                if (REEL !== r) return;
                var rec = reelRec(r.who);
                /* one screen only: the verse needs the surah, its text AND a file per ayah; anything less is the record */
                if (!verses || !verses.length || !rec) { reelVinyl(a, who); return; }
                r.verses = verses;
                r.weights = verses.map(lettersOf);
                r.count = verses.length;
                r.ready = true;
                if (r.whoEl) r.whoEl.textContent = (r.who ? r.who + " · " : "") + r.name;
                r.rec = rec;
                r.mode = "exact";
                reelExact(1);            /* the file itself says which ayah is being recited */
            });
        });
    }
    var SVG_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5.6 18.4 12 9 18.4Z" fill="#ffd36b"/></svg>';
    var SVG_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7.2" y="5.2" width="3.4" height="13.6" rx="1.7" fill="#ffd36b"/><rect x="13.4" y="5.2" width="3.4" height="13.6" rx="1.7" fill="#ffd36b"/></svg>';
    function buildReel() {
        if (!REEL.box) {
            var b = el("div", "tlw-reel");
            /* the geometry inline: the screen covers the TV whatever the stylesheet did or did not apply */
            b.style.position = "fixed";
            b.style.top = "0"; b.style.left = "0"; b.style.right = "0"; b.style.bottom = "0";
            b.style.width = "100%"; b.style.height = "100%";
            b.style.zIndex = "2147483000";
            b.style.background = "#0b0906";
            b.style.display = "block";
            b.style.overflow = "hidden";
            b.style.direction = "rtl";
            b.style.opacity = "1";
            b.style.filter = "none";
            b.style.mixBlendMode = "normal";
            b.setAttribute("data-reel", "1");
            b.setAttribute("tabindex", "-1");
            /* the solid base first: the TV must never show the page through the reels */
            var base = el("div", "tlw-reel__base");
            base.style.position = "absolute";
            base.style.top = "0"; base.style.left = "0"; base.style.right = "0"; base.style.bottom = "0";
            base.style.background = "#0a0a0c";
            base.style.zIndex = "0";
            b.appendChild(base);
            /* the order the owner asked for: base 0, picture 1, grain and flicker 2, vignette and bars 3, text 4, controls 5 */
            function layer(cls, z) { var d = el("div", cls); d.style.zIndex = String(z); b.appendChild(d); return d; }
            var bg = layer("tlw-reel__bg", 1);
            bg.style.background = "#0a0a0c url('images/wallpapers/wp33-quran-page.webp') center/cover no-repeat";
            bg.style.opacity = "1";
            bg.style.mixBlendMode = "normal";
            bg.style.animation = "tlwShake 6s ease-in-out infinite";   /* a one-pixel drift, the way an old projector moves */
            layer("tlw-reel__warm", 2);
            var grain = layer("tlw-reel__grain", 2);
            grain.style.opacity = ".50";
            grain.style.animationPlayState = "running";
            var flick = layer("tlw-reel__flick", 2);
            flick.style.animationPlayState = "running";
            flick.style.opacity = "";
            layer("tlw-reel__scr tlw-reel__scr--a", 2).style.animationPlayState = "running";
            layer("tlw-reel__scr tlw-reel__scr--b", 2).style.animationPlayState = "running";
            layer("tlw-reel__roll", 2).style.animationPlayState = "running";
            layer("tlw-reel__scrim", 3);
            layer("tlw-reel__vig", 3);
            layer("tlw-reel__bar tlw-reel__bar--t", 3);
            layer("tlw-reel__bar tlw-reel__bar--b", 3);
            var top = el("div", "tlw-reel__top");
            top.style.zIndex = "4";
            var whoEl = el("span", "tlw-reel__who"), nEl = el("span", "tlw-reel__n");
            top.appendChild(whoEl); top.appendChild(nEl); b.appendChild(top);
            var ayahEl = el("div", "tlw-reel__ayah"); ayahEl.style.zIndex = "4"; ayahEl.setAttribute("data-reel-layer", "1");
            b.appendChild(ayahEl);
            /* the player: ten seconds either way, play/pause, and a bar that follows the sound - in both modes */
            var player = el("div", "tlw-reel__player");
            player.style.zIndex = "5";
            var pbar = el("div", "tlw-reel__pbar2"), pfill = el("div", "tlw-reel__pfill2");
            pbar.appendChild(pfill);
            var prow = el("div", "tlw-reel__prow");
            var SVG_BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12a6 6 0 1 1 2.1 4.6" fill="none" stroke="#ffd36b" stroke-width="2.1" stroke-linecap="round"/><path d="M4.2 8.2 6.1 12l3.9-1.2" fill="none" stroke="#ffd36b" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>';
            var SVG_FWD = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 12a6 6 0 1 0-2.1 4.6" fill="none" stroke="#ffd36b" stroke-width="2.1" stroke-linecap="round"/><path d="M19.8 8.2 17.9 12l-3.9-1.2" fill="none" stroke="#ffd36b" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>';
            var back = el("span", "tlw-reel__pbtn", SVG_BACK);
            var state = el("span", "tlw-reel__pbtn tlw-reel__pstate", SVG_PLAY);
            var fwd = el("span", "tlw-reel__pbtn", SVG_FWD);
            prow.appendChild(back); prow.appendChild(state); prow.appendChild(fwd);
            player.appendChild(pbar); player.appendChild(prow);
            b.appendChild(player);
            REEL.playerEl = player; REEL.pfill = pfill; REEL.pstate = state;
            back.addEventListener("click", function () { reelNudge(-10); });
            fwd.addEventListener("click", function () { reelNudge(10); });
            state.addEventListener("click", function () { reelToggle(); });
            var footEl = el("div", "tlw-reel__foot"); footEl.style.zIndex = "5"; b.appendChild(footEl);
            var diag = el("div", "tlw-reel__diag"); diag.style.zIndex = "9"; b.appendChild(diag);
            /* a stale screen from an earlier press never stays under the new one */
            try {
                var old = document.querySelectorAll("[data-reel]");
                for (var oi = 0; oi < old.length; oi++) if (old[oi] !== b && old[oi].parentNode) old[oi].parentNode.removeChild(old[oi]);
            } catch (eOld) {}
            b.addEventListener("click", function () { try { b.focus(); } catch (eF0) {} reelCtlShow(); });
            /* the screen goes inside the page, never on the body: whatever closes the page takes the reels with it,
               and no reel layer is ever left standing over the mihrab or the Home Screen */
            (box || document.body).appendChild(b);
            try { b.focus(); } catch (eF) {}       /* the keys are the reels' from the first moment */
            REEL.box = b; REEL.bgEl = bg; REEL.whoEl = whoEl; REEL.nEl = nEl;
            REEL.ayahEl = ayahEl; REEL.footEl = footEl; REEL.diagEl = diag;
        }
        var r = REEL;
        r.box.classList.remove("is-off");
        reelCtlShow();                       /* three seconds of visible controls, then a clean picture */
        if (box) box.classList.add("tlw-noblur");
        try { r.bgEl.style.backgroundImage = "url('" + reelBgFor(r) + "')"; } catch (eBg) {}
        r.whoEl.textContent = (r.who ? r.who + " · " : "") + (r.name || "");
        r.footEl.textContent = T("OK تشغيل/إيقاف · ◀ ▶ آية قبل/بعد · رجوع للخروج", "OK play/pause · ◀ ▶ previous/next ayah · Back to leave");
        reelDiag("");                      /* nothing on the screen unless something is wrong */
    }
    /* one small green line on the screen: if it shows, the reels are really up */
    function reelDiag(txt) {
        var r = REEL;
        if (!r || !r.diagEl) return;
        r.diagEl.textContent = String(txt || "");
        r.diagEl.style.position = "absolute";
        r.diagEl.style.left = "26px"; r.diagEl.style.bottom = "92px";
        r.diagEl.style.zIndex = "9";
        r.diagEl.style.color = "#8fe3a4";
        r.diagEl.style.fontSize = "20px";
        r.diagEl.style.fontFamily = "monospace";
        r.diagEl.style.direction = "ltr";
        r.diagEl.style.opacity = ".95";
        r.diagEl.style.background = "rgba(0,0,0,.45)";
        r.diagEl.style.padding = "4px 12px";
        r.diagEl.style.borderRadius = "10px";
    }
    /* the ayah as words: each one lights as it is said, and the ayah's own marker closes the line */
    /* an unsynced recording: a bar that follows the sound, a record turning, the name and the reciter */
    /* the reels take their keys from the page's own handler (onKey): one press, one step.
       A second listener here answered the same press and cancelled it out - never again. */
    function reelToggle() {
        if (!audio) return;
        try { if (audio.paused) audio.play(); else audio.pause(); } catch (e) {}
        reelPaintState();
    }
    function reelPaintState() {
        var r = REEL;
        if (!r || !r.pstate) return;
        /* two bars while it plays, one triangle while it is stopped: the shape says it, no word does */
        r.pstate.innerHTML = (audio && !audio.paused) ? SVG_PAUSE : SVG_PLAY;
        reelCtlShow();
    }
    /* the controls are for the hand, not for the eye: three seconds after the last press they leave the picture */
    var ctlTimer = 0;
    function reelCtlShow() {
        var r = REEL;
        if (!r || !r.playerEl) return;
        r.playerEl.style.opacity = "1";
        r.playerEl.style.pointerEvents = "auto";
        if (ctlTimer) { clearTimeout(ctlTimer); ctlTimer = 0; }
        ctlTimer = setTimeout(function () {
            ctlTimer = 0;
            var q = REEL;
            if (!q || !q.playerEl) return;
            q.playerEl.style.opacity = "0";
            q.playerEl.style.pointerEvents = "none";
        }, 3000);
    }
    function reelNudge(sec) {
        var r = REEL;
        if (!r || !audio) return;
        reelCtlShow();
        var t = (audio.currentTime || 0) + sec;
        if (t < 0) {
            if (r.mode === "exact" && r.ayah > 1) { reelSeek(r.ayah - 1); return; }   /* before the start: the ayah before */
            t = 0;
        }
        /* a duration the element does not know yet is not a duration: never clamp against a null, and never
           write currentTime into an element with no metadata (the browser drops that write silently) */
        var d = audio.duration;
        if (d && isFinite(d) && d > 0 && t > d - 0.3) {
            if (r.mode === "exact" && r.ayah < r.count) { reelSeek(r.ayah + 1); return; }   /* past the end: the ayah after */
            t = Math.max(0, d - 0.3);
        }
        if (audio.readyState === 0) {
            r.pendingSeek = t;
            try {
                audio.addEventListener("loadedmetadata", function () {
                    if (REEL !== r || r.pendingSeek == null) return;
                    var want = r.pendingSeek;
                    r.pendingSeek = null;
                    try { audio.currentTime = want; } catch (e) {}
                });
            } catch (e2) {}
            if (APL.toast) APL.toast(T("جارٍ تحضير الصوت…", "Preparing the sound…"), true);
            return;
        }
        try { audio.currentTime = t; } catch (e) {}
        reelPaintState();
    }
    function reelVinyl(a, who) {
        var r = REEL;
        if (!r) return;
        r.mode = "vinyl";
        r.wEls = []; r.wW = []; r.wIdx = -1;
        renderReelContent("vinyl", { a: a, who: who });
        if (r.nEl) r.nEl.textContent = "";
    }
    /* one container, one renderer: whatever the mode, the content is wiped and built once, here and nowhere else */
    function renderReelContent(mode, data) {
        var r = REEL;
        if (!r || !r.ayahEl) return;
        var box = r.ayahEl;
        box.innerHTML = "";
        box.classList.remove("tlw-reel__ayah--work");
        if (mode === "ayah") {
            r.stage = "ayah";
            box.classList.remove("tlw-reel__ayah--vinyl");
            String((data && data.txt) || "").split(/\s+/).filter(Boolean).forEach(function (w) {
                var sp = el("span", "w", esc(w));
                box.appendChild(sp);
                box.appendChild(document.createTextNode(" "));
                r.wEls.push(sp); r.wW.push(lettersOf(w));
            });
            if (data && data.n) box.appendChild(el("span", "tlw-reel__m", "\uFD3F" + dg(data.n) + "\uFD3E"));
            return;
        }
        r.stage = "vinyl";
        box.classList.add("tlw-reel__ayah--work");
        var wrap = el("div", "tlw-reel__vinyl");
        var disc = el("div", "tlw-reel__disc");
        disc.appendChild(el("i", "", ""));
        wrap.appendChild(disc);
        wrap.appendChild(el("div", "tlw-reel__vname", esc((data && data.a && data.a.title) || "")));
        wrap.appendChild(el("div", "tlw-reel__vwho", esc((data && data.who && data.who.name) || "")));
        box.appendChild(wrap);
    }
    function reelPaintWork(name) {
        var r = REEL;
        if (!r || !r.ayahEl) return;
        r.ayahEl.innerHTML = "";
        r.wEls = []; r.wW = []; r.wIdx = -1;
        r.ayahEl.classList.add("tlw-reel__ayah--work");
        r.ayahEl.appendChild(el("span", "tlw-reel__work", esc(name)));
        if (r.nEl) r.nEl.textContent = "";
    }
    function reelPaint(txt, n) {
        var r = REEL;
        if (!r) return;
        if (r.mode === "vinyl") return;          /* the record owns the container; a verse never shares it */
        r.wEls = []; r.wW = []; r.wIdx = -1;
        renderReelContent("ayah", { txt: txt, n: n });
    }
    function reelAudio(url, onEnd) {
        stopAudio();
        audioUrl = url;
        audio = new Audio();
        try { audio.setAttribute("playsinline", ""); } catch (e) {}
        audio.preload = "auto";
        audio.src = url;
        audio.addEventListener("ended", function () { if (REEL && onEnd) onEnd(); });
        audio.addEventListener("error", function () { if (REEL && APL.toast) APL.toast(T("تعذّر تشغيل التلاوة", "This recitation cannot play"), true); });
        try { var p = audio.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
        return audio;
    }
    /* the exact way: one file per ayah, so the ayah on screen is the ayah being said */
    function reelExact(n) {
        var r = REEL;
        if (!r) return;
        if (n < 1) n = 1;
        if (n > r.count) { closeReel(); return; }
        r.ayah = n;
        r.nEl.textContent = dg(n) + " / " + dg(r.count);
        reelPaint(r.verses[n - 1] || "", n);
        reelAudio(ayahUrl(r.rec, r.surah, n), function () { if (REEL) reelExact(REEL.ayah + 1); });
        startReelTick();
    }
    /* the other way: one recording for the whole surah, timed by the ayahs' own length in letters */
    function reelEst() {
        var r = REEL;
        if (!r) return;
        r.ayah = 1;
        r.nEl.textContent = r.count ? (dg(1) + " / " + dg(r.count)) : "";
        if (r.count) reelPaint(r.verses[0] || "", 1);
        var el2 = reelAudio(r.url, function () { closeReel(); });
        if (el2) {
            el2.addEventListener("play", reelPaintState);
            el2.addEventListener("pause", reelPaintState);
        }
        if (el2) {
            el2.addEventListener("loadedmetadata", function () {
                if (REEL !== r || !el2.duration || !isFinite(el2.duration)) return;
                r.dur = el2.duration;
                estPlan(0);
            });
            if (el2.duration && isFinite(el2.duration)) { r.dur = el2.duration; estPlan(0); }
        }
        startReelTick();
    }
    /* the ayahs left, spread over the time left, by their own length in letters. Called again at
       every ayah, so the clock corrects the plan instead of the plan drifting away from the clock. */
    /* the end time of every ayah from `from` on, spread over the time left by each ayah's own length */
    function planTimes(weights, total, from, t) {
        var i, w = 0, acc = t || 0, out = [];
        if (!(total > acc)) return out;
        for (i = from; i < weights.length; i++) w += weights[i] || 1;
        if (!w) return out;
        for (i = from; i < weights.length; i++) { acc += (total - acc) * (weights[i] || 1) / w; w -= (weights[i] || 1); out.push(acc); }
        return out;
    }
    function estPlan(from) {
        var r = REEL;
        if (!r || !audio) return;
        var times = planTimes(r.weights, r.dur || 0, from, audio.currentTime || 0), i;
        for (i = 0; i < times.length; i++) r.plan[from + i] = times[i];
    }
    function reelSeek(n) {
        if (REEL && REEL.work) return;
        if (REEL && REEL.mode === "vinyl") {            /* a record: sideways is fifteen seconds either way */
            if (audio) { try { audio.currentTime = Math.max(0, (audio.currentTime || 0) + (n > (REEL.lastSeek || 1) ? 15 : -15)); } catch (e) {} }
            REEL.lastSeek = n;
            return;
        }          /* nothing to seek in a work that is not Quran */
        var r = REEL;
        if (!r) return;
        if (n < 1) n = 1;
        if (n > r.count) { closeReel(); return; }
        if (r.mode === "exact") { reelExact(n); return; }
        if (!audio) return;
        var start = n > 1 ? (r.plan[n - 2] || 0) : 0;
        try { audio.currentTime = start; } catch (e) {}
        r.ayah = n;
        r.nEl.textContent = dg(n) + " / " + dg(r.count);
        reelPaint(r.verses[n - 1] || "", n);
        estPlan(n - 1);
    }
    function startReelTick() {
        if (!REEL) return;
        if (REEL.tick) clearInterval(REEL.tick);
        REEL.tick = setInterval(reelTick, REEL_TICK);
    }
    /* the clock is the audio element's own currentTime, never a timer of its own */
    function reelTick() {
        if (REEL && REEL.work) return;          /* a supplication keeps its name: no verse is painted over it */
        var r = REEL;
        if (!r || !audio || !r.count) return;
        var t = audio.currentTime || 0, i, d;
        var full = r.dur || audio.duration || 0;
        if (r.pfill && full > 0) r.pfill.style.width = Math.max(0, Math.min(100, (t / full) * 100)).toFixed(1) + "%";
        if (r.mode === "vinyl") { reelPaintState(); return; }
        if (r.mode === "exact") {
            d = audio.duration;
            paintWords(t, 0, d && isFinite(d) ? d : (r.dur || 0));
            return;
        }
        var cur = 0;
        for (i = 0; i < r.count - 1; i++) if (t >= (r.plan[i] || 0)) cur = i + 1;
        if (cur !== r.ayah - 1) {
            r.ayah = cur + 1;
            r.nEl.textContent = dg(r.ayah) + " / " + dg(r.count);
            reelPaint(r.verses[cur] || "", r.ayah);
            estPlan(cur);
        }
        paintWords(t, r.plan[cur - 1] || 0, r.plan[cur] || 0);
    }
    function paintWords(t, t0, t1) {
        var r = REEL;
        if (!r || !r.wEls.length) return;
        var span = (t1 || 0) - (t0 || 0), i, idx = 0, tot = 0, acc = t0 || 0;
        if (span > 0) {
            for (i = 0; i < r.wW.length; i++) tot += r.wW[i];
            idx = r.wEls.length - 1;
            for (i = 0; i < r.wEls.length; i++) {
                acc += span * (r.wW[i] || 1) / tot;
                if (t < acc) { idx = i; break; }
            }
        }
        if (idx === r.wIdx) return;
        for (i = 0; i < r.wEls.length; i++) r.wEls[i].className = i <= idx ? "w on" : "w";
        r.wIdx = idx;
    }
    /* "open" means the screen is really in the document: a page removed from under it never leaves the flag stuck,
       which would otherwise hold the screen saver and the mihrab away for good */
    function reelsOpen() {
        if (REEL && !(REEL.box && REEL.box.parentNode && document.documentElement.contains(REEL.box))) {
            REEL = null;
            try { document.body.classList.remove("reels-active"); } catch (eRO) {}
        }
        return !!REEL;
    }
    /* called by the screen saver and the mihrab: a screen of the page never stands over another screen */
    function closeReels() { if (REEL) closeReel(); try { document.body.classList.remove("reels-active"); } catch (eCR) {} return true; }
    function closeReel() {
        if (box) box.classList.remove("tlw-noblur");
        if (REEL && REEL.tick) { clearInterval(REEL.tick); REEL.tick = 0; }
        /* the recitation is not stopped here: leaving the screen leaves the sound playing, as the page always did */
        leftPlaying = !!(audio && !audio.paused);
        playing = leftPlaying;                                  /* the bar keeps saying what is playing */
        if (REEL && REEL.url) audioUrl = REEL.url;
        if (REEL && REEL.name) lastTitle = (REEL.who ? REEL.who + " · " : "") + REEL.name;
        if (REEL && REEL.box && REEL.box.parentNode) REEL.box.parentNode.removeChild(REEL.box);
        REEL = null;
        try { document.body.classList.remove("reels-active"); } catch (eR2) {}
        try { if (box) box.focus(); } catch (eF2) {}     /* the page takes the keys back */
    }

    /* ---------- the mushafs: the site's own catalogue, by rewaya ---------- */
    function drawMushafTab() {
        clearList(); st.items = [];
        if (!D.rewayat) { note(T("جارٍ تحميل الروايات…", "Loading the rewayat…")); return; }
        var list = (D.rewayat.data || D.rewayat || []);
        list.forEach(function (r) {
            var row = el("div", "aplx-row tlw-row",
                '<span class="tlw-mono">' + esc(T("مصحف", "M")) + "</span>" +
                '<span class="tlw-main"><span class="tlw-name">' + esc(r.name) + "</span>" +
                '<span class="tlw-sub">' + esc(T("مصاحف كاملة بهذه الرواية", "the complete mushafs in this rewaya")) + "</span></span>" +
                '<span class="tlw-side">' + (ar() ? "\u2039" : "\u203A") + "</span>");
            var run = function () { openRewaya(r); };
            row.addEventListener("click", run);
            row.__run = run;
            listEl.appendChild(row);
            st.items.push(row);
        });
        st.footNote = dg(list.length) + " " + T("رواية · OK لعرض مصاحفها", "rewayat · OK for its mushafs");
        paintFoot();
    }
    function openRewaya(r) {
        VIEW = { kind: "rewaya", r: r, list: null };
        drawRewaya();
    }
    function drawRewaya() {
        var v = VIEW;
        clearList(); st.items = []; st.zone = 2; st.f = 0;
        st.head = headRow(T("مصحف", "M"), v.r.name, T("جارٍ تحميل المصاحف…", "Loading the mushafs…"));
        listEl.appendChild(st.head);
        st.loading = true;
        get("/rewayat/" + v.r.id + "/mushafs", function (ok, d) {
            st.loading = false;
            if (!box || VIEW !== v) return;
            if (!ok || !d) { clearList(); note(T("تعذّر التحميل · OK للمحاولة تاني", "Couldn't load · OK to retry")); st.retry = function () { drawRewaya(); }; st.items = []; return; }
            v.list = (d.data || d || []);
            paintRewaya();
        });
    }
    function paintRewaya() {
        var v = VIEW;
        clearList(); st.items = [];
        listEl.appendChild(st.head);
        if (st.head && st.head.__sub) st.head.__sub.textContent = dg(v.list.length) + " " + T("مصحفاً كاملاً", "complete mushafs");
        v.list.forEach(function (m) {
            var row = el("div", "aplx-row tlw-row",
                '<span class="tlw-main"><span class="tlw-name">' + esc(m.name) + "</span>" +
                '<span class="tlw-sub">' + esc((m.type_label || m.type_text || "") + (m.rewaya_id ? "" : "")) + "</span></span>" +
                '<span class="tlw-badge" style="background:rgba(255,211,107,.18);color:#ffd36b">QR</span>');
            var run = function () { openQr(m.name, T("امسح الكود تنزّل المصحف كامل على الموبايل", "Scan to download the whole mushaf on a phone"), m.download_link || ""); };
            row.addEventListener("click", run);
            row.__run = run;
            listEl.appendChild(row);
            st.items.push(row);
        });
        st.footNote = dg(v.list.length) + " " + T("مصحف · OK لعرض كود التنزيل", "mushafs · OK for the download code");
        paintFoot();
    }

    /* ---------- my list: favourites, then what was listened to ---------- */
    function drawFav() {
        clearList(); st.items = [];
        var rf = rfavList(), h = histList(), f = [];
        if (rf.length) {
            listEl.appendChild(sectionLabel(T("القراء المفضلون", "Favourite reciters")));
            rf.forEach(function (a) {
                var row = el("div", "aplx-row tlw-row",
                    '<span class="tlw-mono">' + esc(normName(a.name).charAt(0) || "?") + "</span>" +
                    '<span class="tlw-main"><span class="tlw-name">' + esc(a.name) + "</span></span>" +
                    '<span class="tlw-side">' + (ar() ? "\u2039" : "\u203A") + "</span>");
                var run = function () { openAuthor(a); };
                row.addEventListener("click", run);
                row.__run = run;
                row.__reciter = a;
                listEl.appendChild(row);
                st.items.push(row);
            });
        }
        if (h.length) {
            listEl.appendChild(sectionLabel(T("آخر ما سمعت", "Recently played")));
            h.forEach(function (a) { addSavedRow(a); });
        }
        if (!rf.length && !h.length) { note(T("لسه مفيش حاجة — دوسة طويلة على اسم القارئ تضيفه للمفضلين", "Nothing saved yet - a long press on a reciter's name adds him")); return; }
        st.footNote = dg(rf.length) + " " + T("قارئ مفضل", "favourite reciters") + " · " + dg(h.length) + " " + T("في السجل", "history") + " · " + T("دوسة طويلة تشيل", "a long press removes");
        paintFoot();
    }
    function addSavedRow(a) {
        var row = el("div", "aplx-row tlw-row",
            '<span class="tlw-main"><span class="tlw-name">' + esc(a.title || "") + "</span>" +
            '<span class="tlw-sub">' + esc([a.author, a.duration ? mmss(a.duration) : ""].filter(Boolean).join(" · ")) + "</span></span>" +
            '<span class="tlw-side">' + (a.url ? "\u25B6" : "") + "</span>");
        row.__url = a.url; row.__audio = a; row.__saved = true;
        var run = function () { playUrl(a.url, a.title || "", a.author || ""); histPush(a, null); markPlaying(); };
        row.addEventListener("click", run);
        row.__run = run;
        listEl.appendChild(row);
        st.items.push(row);
    }

    /* ---------- the surahs tab ---------- */
    function drawSurahs() {
        clearList(); st.items = [];
        if (!D.surahs) { note(T("جارٍ تحميل السور…", "Loading the surahs…")); return; }
        var list = (D.surahs.data || D.surahs || []).slice().sort(function (a, b) { return (a.id || 0) - (b.id || 0); });
        list.forEach(function (s) {
            var row = el("div", "aplx-row tlw-row",
                '<span class="tlw-mono">' + dg(s.id) + "</span>" +
                '<span class="tlw-main"><span class="tlw-name">' + esc(s.name) + "</span>" +
                '<span class="tlw-sub">' + esc(dg(s.ayah) + " " + T("آية", "verses") + " · " + (s.revelation || "")) + "</span></span>" +
                '<span class="tlw-side" style="text-align:center">' + dg(s.audios_count) + '<i style="display:block;font-style:normal;font-size:16px;opacity:.7">' + esc(T("تلاوة", "recordings")) + "</i></span>");
            var run = function () { openSurah(s); };
            row.addEventListener("click", run);
            row.__run = run;
            listEl.appendChild(row);
            st.items.push(row);
        });
        st.footNote = dg(list.length) + " " + T("سورة · OK لتلاواتها", "surahs · OK for its recordings");
        paintFoot();
    }

    /* ---------- the stations and the live channels ---------- */
    function drawStations() {
        clearList(); st.items = [];
        if (!D.stations) { note(T("جارٍ تحميل الإذاعات…", "Loading the stations…")); return; }
        var list = (D.stations.data || D.stations || []).slice().sort(function (a, b) { return (a.id || 0) - (b.id || 0); });
        list.forEach(function (s) {
            var row = el("div", "aplx-row tlw-row",
                '<span class="tlw-mono">\u25CF</span>' +
                '<span class="tlw-main"><span class="tlw-name">' + esc(s.name) + "</span>" +
                '<span class="tlw-sub">' + esc(T("إذاعة مباشرة", "Live radio")) + "</span></span>" +
                '<span class="tlw-badge">' + esc(T("مباشر", "LIVE")) + "</span>");
            var run = function () { playUrl(s.link, s.name, T("إذاعة مباشرة", "Live radio")); markPlaying(); };
            row.addEventListener("click", run);
            row.__run = run;
            listEl.appendChild(row);
            st.items.push(row);
        });
        st.footNote = dg(list.length) + " " + T("إذاعة · OK للتشغيل", "stations · OK to play");
        paintFoot();
    }
    function drawLive() {
        clearList(); st.items = [];
        if (!D.live) { note(T("جارٍ تحميل البث…", "Loading the live channels…")); return; }
        var list = (D.live.data || D.live || []).slice().sort(function (a, b) { return ((a.sort_order || 99) - (b.sort_order || 99)) || ((a.id || 0) - (b.id || 0)); });
        list.forEach(function (s) {
            var hls = /\.m3u8(\?|$)/i.test(s.stream_url || "");
            var row = el("div", "aplx-row tlw-row",
                '<span class="tlw-mono">\u25CF</span>' +
                '<span class="tlw-main"><span class="tlw-name">' + esc(s.name) + "</span>" +
                '<span class="tlw-sub">' + esc(hls ? T("بث HLS", "HLS stream") : T("بث مباشر", "Live stream")) + "</span></span>" +
                '<span class="tlw-badge">' + esc(T("مباشر", "LIVE")) + "</span>");
            var run = function () { playUrl(s.stream_url, s.name, T("بث مباشر", "Live stream")); markPlaying(); };
            row.addEventListener("click", run);
            row.__run = run;
            listEl.appendChild(row);
            st.items.push(row);
        });
        st.footNote = dg(list.length) + " " + T("قناة · OK للتشغيل", "channels · OK to play");
        paintFoot();
    }

    /* ---------- about ---------- */
    function drawAbout() {
        clearList(); st.items = []; st.zone = 2; st.aboutMode = true;
        var wrap = el("div", "tlw-about");
        var stat = "";
        if (D.home && D.home.stats) {
            var s0 = D.home.stats;
            stat = '<p style="font-size:30px;color:#ffd36b">' +
                esc(dg(s0.authors_count) + " " + T("قارئ", "reciters") + " · " + dg(s0.audios_count) + " " + T("تسجيل", "recording") + " · " + dg(s0.stations_count) + " " + T("إذاعة", "stations")) +
                "</p>";
        }
        wrap.innerHTML = stat +
            "<p>" + esc(T("المحتوى كله من شبكة تلاوة (tilawah.net): نفس القراء والتسجيلات والسور والإذاعات اللي في تطبيقها.", "All the content is Tilawah's (tilawah.net): the same reciters, recordings, surahs and stations as in its app.")) + "</p>" +
            "<p>" + esc(T("الصفحة بتحمّل القوائم مرة وتخزنها على التلفزيون، وبعد كده بتفتح بسرعة. الصوت بيتشغّل من الشبكة مباشرة، ومفيش أي حاجة بتتنزّل على الشاشة.", "The page loads the lists once and keeps them on the TV, so the next open is quick. The audio streams from the network; nothing is downloaded to the screen.")) + "</p>" +
            "<p>" + esc(T("المصاحف الكاملة بتنزل على الموبايل بكود QR من صفحة القارئ، والتلفزيون بيعرضها وبيشغّل التسجيلات.", "Complete mushafs download on a phone by the QR on a reciter's page; the TV lists them and plays the recordings.")) + "</p>" +
            "<p style=\"font-size:22px;opacity:.9\">" + esc(T("المصادر: شبكة تلاوة (tilawah.net) هي الأساس، وأقسام بعض القراء من تطبيق مجلس القرّاء (minshawihighcouncil.com)، وابتهالات وتواشيح المبتهلين من تسجيلات مرفوعة على أرشيف الإنترنت (archive.org) — كل مصدر باسمه، والحقوق لأصحابها.", "Sources: Tilawah (tilawah.net) is the base, the sections of some reciters come from the Majlis al-Qurra app (minshawihighcouncil.com), and the munshids' supplications from recordings uploaded to the Internet Archive (archive.org) - each named, rights with their owners.")) + "</p>" +
            "<p style=\"font-size:22px;opacity:.9\">" + esc(T("نص المصحف: Tanzil Quran Text (عثماني ١٫١)، برخصة CC BY 3.0 — tanzil.net. التلاوات آية بآية: everyayah.com، ملف لكل آية. التسجيلات والقوائم والإذاعات: شبكة تلاوة tilawah.net.", "Quran text: Tanzil Quran Text (Uthmani 1.1), Creative Commons Attribution 3.0 — tanzil.net. Ayah-by-ayah recitations: everyayah.com, one file per ayah. Recordings, lists and stations: Tilawah, tilawah.net.")) + "</p>" +
            /* what this page cannot do, said plainly: the apps have them, the site's API does not */
            "<p style=\"opacity:.72;font-size:22px\">" + esc(T("مش موجود هنا، وبصراحة: المساعد الذكي · جدول البث اليومي (اللي اتذاع واللي جاي) · المصحف النصي بتقليب الصفحات · توثيق المكان والتاريخ لكل تلاوة.", "Not here, plainly: the AI assistant · the daily broadcast schedule · the text mushaf with page turning · the place and date note on each recording.")) + "</p>";
        /* a row per source, name and link, and OK opens it */
        var srcBox = el("div", "tlw-src");
        srcBox.appendChild(el("div", "tlw-src__h", esc(T("المصادر", "Sources"))));
        [["شبكة تلاوة", "https://tilawah.net"],
         ["مجلس القرّاء", "https://minshawihighcouncil.com"],
         ["أرشيف الإنترنت", "https://archive.org"]].forEach(function (x) {
            var row = el("div", "aplx-row tlw-row tlw-src__row",
                '<span class="tlw-main"><span class="tlw-name">' + esc(x[0]) + "</span>" +
                '<span class="tlw-sub">' + esc(x[1].replace("https://", "")) + "</span></span>" +
                '<span class="tlw-side">' + (ar() ? "\u2039" : "\u203A") + "</span>");
            var run = function () { try { if (APL.openUrl) APL.openUrl(x[1]); } catch (e) {} };
            row.addEventListener("click", run);
            row.__run = run;
            srcBox.appendChild(row);
            st.items.push(row);
        });
        wrap.appendChild(srcBox);
        var qrs = el("div", "tlw-qr");
        qrs.appendChild(qrCell("https://play.google.com/store/apps/details?id=net.tilawah.tilawah_mobile", T("تطبيق تلاوة", "Tilawah app")));
        qrs.appendChild(qrCell("https://play.google.com/store/apps/details?id=com.minshawihighcouncil.minshawify", T("تطبيق المنشاوي", "Al-Minshawi app")));
        qrs.appendChild(qrCell("https://tilawah.net", T("الموقع", "The site")));
        wrap.appendChild(qrs);
        listEl.appendChild(wrap);
        paintFoot();
    }
    function qrCell(url, label) {
        var c = el("div", "tlw-qr__c");
        try {
            if (APL.qr && APL.qr.canvas) { var cv = APL.qr.canvas(url, 190); if (cv) c.appendChild(cv); }
        } catch (e) {}
        c.appendChild(el("span", "", esc(label)));
        return c;
    }
    function openQr(title, sub, url, back) {
        if (letterEl) letterEl.style.display = "none";
        VIEW = { kind: "qr", title: title, sub: sub, url: url, back: back || null };
        clearList(); st.items = []; st.zone = 2;
        var wrap = el("div", "tlw-about");
        wrap.appendChild(el("p", "", "<b>" + esc(title) + "</b>"));
        wrap.appendChild(el("p", "", esc(sub)));
        var qrs = el("div", "tlw-qr");
        var cell = el("div", "tlw-qr__c");
        try { if (APL.qr && APL.qr.canvas && url) { var cv = APL.qr.canvas(url, 240); if (cv) cell.appendChild(cv); } } catch (e) {}
        cell.appendChild(el("span", "", esc(T("امسح بالكاميرا", "Scan with the camera"))));
        qrs.appendChild(cell);
        wrap.appendChild(qrs);
        wrap.appendChild(el("p", "", esc(url)));
        listEl.appendChild(wrap);
        st.footNote = T("رجوع", "Back");
    }

    /* ---------- opening a tab ---------- */
    /* ---------- ابتهالات وتواشح: the munshids of the Egyptian radio, from archive.org ----------
       A section of its own, never mixed into the reciters' grid: a supplication is not a recitation,
       and its recordings carry no ayah timing, so they open on the record and never on a verse. */
    var IBT_TRIED = false;
    function ibtList() { return (window.APL_IBTIHALAT && window.APL_IBTIHALAT.reciters) || []; }
    function loadIbt(done) {
        if (window.APL_IBTIHALAT) { done(true); return; }
        if (IBT_TRIED) { done(false); return; }
        IBT_TRIED = true;
        var sc = document.createElement("script");
        sc.src = "js/ibtihalat-data.js";
        var settled = false;
        function fin(ok) { if (settled) return; settled = true; done(ok); }
        sc.onload = function () { fin(!!window.APL_IBTIHALAT); };
        sc.onerror = function () { fin(false); };
        try { document.head.appendChild(sc); } catch (e) { fin(false); }
        setTimeout(function () { fin(!!window.APL_IBTIHALAT); }, 8000);
    }
    function drawMunshids() {
        clearList(); st.items = [];
        var l = ibtList();
        if (!l.length) { note(T("جارٍ تحميل الابتهالات…", "Loading the supplications…")); return; }
        /* v8.9.267 (LG): a munshid's supplication section now lives in his own file. Read the files this page needs,
           then draw once - the page is never shown with the wrong counts. */
        var need = 0;
        l.forEach(function (r) {
            var m = majlisFor(r.name);
            if (!m || m.tracks) return;
            if (!(m.sections || []).some(function (sec) { return majlisKind(sec.name) === "ibtihal"; })) return;
            need++;
            majlisTracks(m, function (ok) { if (!ok) m.tracks = m.tracks || []; need--; if (!need) drawMunshids(); });
        });
        if (need) { note(T("جارٍ تحميل الابتهالات…", "Loading the supplications…")); return; }
        l.forEach(function (r) {
            var row = el("div", "aplx-row tlw-row",
                '<span class="tlw-main"><span class="tlw-name">' + esc(r.name) + "</span>" +
                '<span class="tlw-sub">' + dg(ibtWithMajlis(r.name, r.tracks).length) + " " + T("ابتهال وتوشيح", "supplications") + "</span></span>" +
                '<span class="tlw-side">' + (ar() ? "\u2039" : "\u203A") + "</span>");
            var run = function () { openMunshid(r); };
            row.addEventListener("click", run);
            row.__run = run;
            listEl.appendChild(row);
            st.items.push(row);
        });
        paintFoot();
    }
    /* a munshid who already has a supplication section in the second source keeps ONE list here:
       the archive.org recordings join his own, and the same recording never appears twice */
    function ibtWithMajlis(name, list) {
        var m = majlisFor(name), extra = [];
        if (m) {
            (m.sections || []).forEach(function (sec) {
                if (majlisKind(sec.name) !== "ibtihal") return;
                extra = extra.concat(majlisAudios(m, sec.id));
            });
        }
        var seen = {}, seenT = {};
        var out = [];
        (list || []).forEach(function (t) {
            var k = t.u, kt = normAr(t.t || "") + "|" + (t.k || "");
            if (k) seen[k] = 1;
            if (kt) seenT[kt] = 1;
            out.push(t);
        });
        extra.forEach(function (a) {
            var k = audKey(a), kt = normAr(a.title || "") + "|";
            if ((k && seen[k]) || (kt && seenT[kt])) return;
            if (k) seen[k] = 1;
            if (kt) seenT[kt] = 1;
            out.push({ t: a.title, u: a.original_url, d: a.duration || 0, k: "ابتهال" });
        });
        return out;
    }
    function openMunshid(r) {
        VIEW = { kind: "munshid", r: r };
        clearList(); st.items = [];
        ibtWithMajlis(r.name, r.tracks).forEach(function (t) {
            addAudioRow({ id: "ibt-" + (t.u || "").slice(-24), title: t.t, duration: t.d || 0,
                          original_url: t.u, majlis: 1, kind: t.k || "" }, { name: r.name });
        });
        st.f = 0;
        focusItem(0);
        paintFoot();
    }

    function openTab(id, idx) {
        VIEW = null;
        if (st) st.aboutMode = false;
        st.tabId = id;
        if (typeof idx === "number") focusTab(idx);
        else { for (var i = 0; i < TABS.length; i++) if (TABS[i].id === id) focusTab(i); }
        letterEl.style.display = id === "reciters" ? "" : "none";
        if (id === "home") {
            drawHome();
            if (!D.home) loadSimple("home", "/home", function (ok) { if (box && st.tabId === "home" && !VIEW) { if (ok) { drawHome(); focusItem(0); } else { clearList(); note(T("تعذّر تحميل المختارات", "Couldn't load the featured recordings")); } } });
            /* the curated list arrives a moment after the featured rows */
            if (!curatedReady()) loadCurated(function (ok) { if (ok && box && st.tabId === "home" && !VIEW) { drawHome(); focusItem(st.f || 0); } });
        } else if (id === "munshids") {
            drawMunshids();
            if (!ibtList().length) loadIbt(function (ok) { if (ok && box && st.tabId === "munshids" && !VIEW) { drawMunshids(); focusItem(0); } });
        } else if (id === "reciters") {
            buildLetters();
            drawReciters();
            if (!D.authors) loadAuthors(function () { if (box && st.tabId === "reciters" && !VIEW) { buildLetters(); drawReciters(); focusItem(0); } });
        } else if (id === "surahs") {
            drawSurahs();
            if (!D.surahs) loadSimple("surahs", "/surahs", function (ok) { if (box && st.tabId === "surahs" && !VIEW) { if (ok) { drawSurahs(); focusItem(0); } else { clearList(); note(T("تعذّر تحميل السور", "Couldn't load the surahs")); } } });
        } else if (id === "stations") {
            drawStations();
            if (!D.stations) loadSimple("stations", "/stations", function (ok) { if (box && st.tabId === "stations" && !VIEW) { if (ok) { drawStations(); focusItem(0); } else { clearList(); note(T("تعذّر تحميل الإذاعات", "Couldn't load the stations")); } } });
        } else if (id === "live") {
            drawLive();
            if (!D.live) loadSimple("live", "/live-streams", function (ok) { if (box && st.tabId === "live" && !VIEW) { if (ok) { drawLive(); focusItem(0); } else { clearList(); note(T("تعذّر تحميل البث", "Couldn't load the live channels")); } } });
        } else if (id === "mushafs") {
            drawMushafTab();
            if (!D.rewayat) loadSimple("rewayat", "/rewayat", function (ok) { if (box && st.tabId === "mushafs" && !VIEW) { if (ok) { drawMushafTab(); focusItem(0); } else { clearList(); note(T("تعذّر تحميل الروايات", "Couldn't load the rewayat")); } } });
        } else if (id === "fav") {
            drawFav();
        } else {
            drawAbout();
            if (!D.home) loadSimple("home", "/home", function (ok) { if (ok && box && st.tabId === "about" && !VIEW) { drawAbout(); } });
        }
        st.f = 0;
        paintFoot();
    }
    /* The strip is built from the data, not from the alphabet: a letter is there only when at least
       one reciter sorts under it, in the Arabic order. No letter leads to an empty list. */
    function lettersPresent() {
        var has = {}, out = [];
        (D.authors || []).forEach(function (a) { var L = letterOf(a.name); if (L) has[L] = 1; });
        LETTERS.forEach(function (L) { if (has[L]) out.push(L); });
        return out;
    }
    function buildLetters() {
        letterEl.innerHTML = "";
        st.letters = lettersPresent();
        var all = el("div", "tlw-let", esc(T("الكل", "All")));
        all.addEventListener("click", function () { st.letter = ""; st.zone = 1; drawReciters(); focusItem(0); });
        letterEl.appendChild(all);
        st.letters.forEach(function (L) {
            var b = el("div", "tlw-let", L);
            b.addEventListener("click", function () { st.letter = L; st.zone = 1; drawReciters(); focusItem(0); });
            letterEl.appendChild(b);
        });
        var idx = st.letter ? st.letters.indexOf(st.letter) + 1 : 0;
        if (idx < 0) idx = 0;
        st.lf = Math.min(idx, letterEl.children.length - 1);
        for (var i = 0; i < letterEl.children.length; i++) letterEl.children[i].classList.toggle("is-focused", i === st.lf);
    }

    function paintFoot() {
        if (!footEl || !st) return;
        var v = VIEW;
        if ((v && v.kind === "qr") || st.aboutMode) { footEl.textContent = T("رجوع للخروج", "Back to close"); return; }
        var hint = T("OK اختيار · رجوع للخروج", "OK select · Back to close");
        if (st.zone === 0) hint = T("OK يفتح التبويب · رجوع للخروج", "OK opens the tab · Back to close");
        footEl.textContent = (st.footNote ? st.footNote + " · " : "") + hint;
    }

    /* ---------- the remote ---------- */
    function onKey(e) {
        var c = e.keyCode, K = APL.KEY || {};
        if (!st) return;
        if (c === 447 || c === 448 || c === 449) return;
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        var now = Date.now();
        if (e.repeat && st._lk === c && (!(c >= 37 && c <= 40) || now - st._lt < 170)) return;
        st._lk = c; st._lt = now;

        if (REEL) {
            if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) { closeReel(); return; }
            if (c === K.ENTER || c === 10252 || c === 415) {
                if (audio) { try { if (audio.paused) audio.play(); else audio.pause(); } catch (e) {} }
                /* the media key also re-syncs the estimate to the clock, for when the reciter repeats a verse */
                if (REEL && REEL.mode !== "exact") { estPlan(REEL.ayah - 1); if (APL.toast) APL.toast(T("تم ضبط المزامنة على الوقت الحالي", "Timing re-synced to the current time"), true); }
                return;
            }
            /* time has no RTL: left is always ten seconds back, right always ten forward, in Arabic and English alike.
               (The list below does flip, because a list has a reading direction; a clock does not.) */
            reelCtlShow();
            if (c === K.LEFT) { reelNudge(-10); return; }
            if (c === K.RIGHT) { reelNudge(10); return; }
            return;
        }
        if (c === 10252 || c === 415) { toggle(); return; }          /* ⏯ / ▶ on the remote */
        if (c === 404) { if (!VIEW) { st.zone = 2; openSearch(); focusItem(0); } return; }   /* green: the search */
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) {
            if (VIEW && VIEW.kind === "qr" && VIEW.back) { openAuthor(VIEW.back); return; }
            if (VIEW && VIEW.kind === "search") { VIEW = null; st.zone = 2; openTab(st.tabId); focusItem(0); return; }
            if (VIEW && VIEW.kind === "rewaya") { VIEW = null; st.zone = 2; openTab("mushafs"); focusItem(0); return; }
            if (VIEW && VIEW.kind === "munshid") { VIEW = null; st.zone = 2; openTab("munshids"); focusItem(st.f || 0); return; }
            if (VIEW && VIEW.kind === "section" && VIEW.back) { var back = VIEW.back; VIEW = null; openAuthor(back.a); return; }
            if (VIEW) { VIEW = null; st.zone = 2; openTab(st.tabId); focusItem(0); return; }
            close(); return;
        }
        if (c >= 49 && c <= 57 && !VIEW) { var ti = c - 49; if (ti < TABS.length) { openTab(TABS[ti].id, ti); st.zone = 0; focusTab(ti); } return; }

        var inTabs = st.zone === 0, inLetters = st.zone === 1, inList = st.zone === 2;
        if (c === K.UP) {
            if (inList) {
                if (VIEW && VIEW.kind === "author") { if (st.f >= 2) { focusItem(st.f - 2); return; } st.zone = 0; focusTab(st.tab); return; }
                if (st.f > 0) { focusItem(st.f - 1); return; }        /* one row up, not a leap */
                if (st.tabId === "reciters" && !VIEW) { st.zone = 1; focusLetter(st.lf); }
                else { st.zone = 0; focusTab(st.tab); }
                return;
            }
            if (inLetters) { st.zone = 0; focusTab(st.tab); return; }
            return;
        }
        if (c === K.DOWN) {
            if (inTabs) {
                if (st.tabId === "reciters" && !VIEW && letterEl.style.display !== "none") { st.zone = 1; focusLetter(st.lf); }
                else { st.zone = 2; focusItem(st.f); }
                return;
            }
            if (inLetters) { st.zone = 2; focusItem(st.f); return; }
            if (inList) {
                if (VIEW && VIEW.kind === "author") { focusItem(st.f + 2); return; }   /* two cards a row */
                focusItem(st.f + 1); return;
            }
            return;
        }
        if (c === K.LEFT || c === K.RIGHT) {
            var dir = (c === K.RIGHT) !== ar() ? 1 : -1;      /* in RTL the right arrow goes to the previous item */
            if (inTabs) {
                /* sideways walks the tabs and stays on the strip, so the next press walks again */
                var ni = (st.tab + dir + TABS.length) % TABS.length;
                openTab(TABS[ni].id, ni);
                st.zone = 0;
                focusTab(ni);
                return;
            }
            if (inLetters) { focusLetter(st.lf + dir); return; }
            if (inList) {
                if (VIEW && VIEW.kind === "author") { focusItem(st.f + dir); return; }   /* the sections are a grid: sideways is one card */
                if (VIEW && VIEW.kind === "section") return;                              /* one column: sideways is not a scroll */
                /* inside a tab, sideways moves to the tab beside it, from a row as well as from the strip */
                var nt = (st.tab + dir + TABS.length) % TABS.length;
                openTab(TABS[nt].id, nt);
                st.zone = 0;
                focusTab(nt);
                return;
                /* on a reciter: sideways is the letter next to his, and it lands on its first reciter */
                if (st.tabId === "reciters" && !VIEW && windowed()) { jumpLetter(dir); return; }
                return;
                return;
            }
            return;
        }
        if (c === K.ENTER) {
            /* a reciter's name: a long press adds him to the favourites, a short press opens him */
            var itr = inList ? items()[st.f] : null;
            if (itr && itr.__reciter) {
                if (st.pend) return;
                st.pend = { el: itr, t: setTimeout(function () { if (!st || !st.pend) return; var p2 = st.pend; st.pend = null; if (p2.el && p2.el.__reciter) rfavToggle(p2.el.__reciter); }, 600) };
                return;
            }
            /* a recitation: a long press plays it as reels, a short press plays the recording */
            /* a recitation: OK opens the whole screen at once, on the keydown itself - no keyup to wait for */
            if (itr && itr.__reel) { itr.__run(); return; }
            if (inTabs) { openTab(TABS[st.tab].id, st.tab); st.zone = st.tabId === "reciters" ? 1 : 2; if (st.zone === 2) focusItem(0); return; }
            if (inLetters) { st.letter = st.lf === 0 ? "" : (st.letters || [])[st.lf - 1] || ""; st.zone = 2; drawReciters(); focusItem(0); paintFoot(); return; }
            if (inList) {
                if (st.retry) { var r = st.retry; st.retry = null; r(); return; }
                var it = items()[st.f];
                if (it && it.__run) it.__run();
                return;
            }
        }
    }

    function onKeyUp(e) {
        var K = APL.KEY || {};
        if (!st || !st.pend) return;
        if (e.keyCode !== K.ENTER) return;
        var p2 = st.pend; st.pend = null; clearTimeout(p2.t);
        if (p2.el && p2.el.__run) p2.el.__run();
    }

    /* ---------- the page ---------- */
    function open() {
        if (box) { return; }
        ensureCss();
        if (!(leftPlaying && audio && !audio.paused)) stopAudio();   /* a recitation left playing is taken back, not restarted */
        box = el("div", "aplpage aplpage--glass is-open tlw-box");
        var head = el("div", "tlw-head"), tw = el("div", "tlw-titlewrap");
        headT = el("h1", "aplpage__title", esc(T("تلاوات مختارة", "Selected recitations")));
        headS = el("p", "aplpage__sub", esc(T("شبكة تلاوة · القراء والتسجيلات والسور والإذاعات", "Tilawah · reciters, recordings, surahs and stations")));
        tw.appendChild(headT); tw.appendChild(headS); head.appendChild(tw);
        tabsEl = el("div", "tlw-tabs");
        favStripEl = el("div", "tlw-favs");
        letterEl = el("div", "tlw-letters");
        bodyEl = el("div", "aplpage__body tlw-list"); listEl = bodyEl;
        /* the playing bar, built node by node (no HTML string: nothing here is parsed) */
        nowEl = el("div", "tlw-now is-off");
        var nowIco = el("span", "tlw-now__ico", "\u25B6");
        var nowTxtWrap = el("span", "tlw-now__txt");
        nowTxt = el("span", "tlw-now__t");
        nowSub = el("span", "tlw-now__s");
        nowTxtWrap.appendChild(nowTxt); nowTxtWrap.appendChild(nowSub);
        nowTime = el("span", "tlw-now__time");
        nowBar = el("span", "tlw-bar");
        nowFill = el("b");
        nowBar.appendChild(nowFill);
        nowEl.appendChild(nowIco); nowEl.appendChild(nowTxtWrap); nowEl.appendChild(nowTime); nowEl.appendChild(nowBar);
        nowEl.__ico = nowIco;
        footEl = el("div", "aplpage__hint tlw-foot");
        box.appendChild(head); box.appendChild(tabsEl); box.appendChild(favStripEl); box.appendChild(letterEl);
        box.appendChild(bodyEl); box.appendChild(nowEl); box.appendChild(footEl);
        box.setAttribute("dir", ar() ? "rtl" : "ltr");
        box.setAttribute("lang", ar() ? "ar" : (APL.lang === "fr" ? "fr" : "en"));
        document.body.appendChild(box);
        handler = onKey;
        document.addEventListener("keydown", handler, true);
        document.addEventListener("keyup", onKeyUp, true);
        box.addEventListener("click", function (ev) {
            var t = ev.target;
            while (t && t !== box && !t.__run && !t.classList.contains("tlw-tab") && !t.classList.contains("tlw-let")) t = t.parentNode;
            if (t && t.__run) t.__run();
        });
        /* the Quran text is read once while the page is quiet, so the first recitation does not parse it on the spot */
        setTimeout(function () {
            quranMeta(function () {
                if (!QURAN.meta) return;
                getLocal("data/quran/juz/01.json", function (ok, d) { if (ok && d) QURAN.juz[1] = d; });
            });
        }, 1200);
        st = { tab: 0, tabId: "home", zone: 2, f: 0, lf: 0, letter: "", items: [], footNote: "" };
        buildTabs();
        openTab("home", 0);
        st.zone = 2;
        focusItem(0);
        /* the bar says again what is still playing, from the moment the page comes back */
        if (leftPlaying && audio) {
            leftPlaying = false;
            if (bgTick) { clearInterval(bgTick); bgTick = 0; }
            playing = !audio.paused;
            lastPos = -1; lastMove = 0;
            nowTxt.textContent = lastTitle; nowSub.textContent = lastSub;
            nowEl.classList.remove("is-off");
            paintNow(); paintTime();
            if (tick) clearInterval(tick);
            tick = setInterval(paintTime, 1000);
            markPlaying();
        }
    }
    /* the page goes, the recitation stays: the bar and the timer belong to the page, the sound does not.
       The reels are a screen of their own, so they stop with it. */
    function leaveAudio() {
        if (REEL || !audio || audio.paused || audio.ended) { stopAudio(); return; }
        leftPlaying = true;
        if (tick) { clearInterval(tick); tick = 0; }
        if (nowEl) nowEl.classList.add("is-off");
        if (!bgTick) bgTick = setInterval(paintTime, 5000);
    }
    function close() {
        closeReel();
        leaveAudio();
        if (handler) document.removeEventListener("keydown", handler, true);
        document.removeEventListener("keyup", onKeyUp, true);
        handler = null;
        if (box && box.parentNode) box.parentNode.removeChild(box);
        box = null; st = null; VIEW = null;
        listEl = null; nowEl = null; footEl = null; tabsEl = null; letterEl = null; bodyEl = null;
    }

    /* another player takes the sound (a sound pack, an app, the adhan): the recitation gives way */
    function pause() {
        if (!audio || audio.paused) return false;
        try { audio.pause(); } catch (e) {}
        playing = false; leftPlaying = false; paintNow();
        return true;
    }
    function stop() { stopAudio(); leftPlaying = false; playing = false; }
    /* the Home Screen's own line ("what is playing") and the screensaver read this, and start nothing */
    function isPlaying() { return !!(audio && !audio.paused && !audio.ended); }
    function nowTitle() { return (lastTitle || T("تلاوة", "Recitation")) + (lastSub ? " · " + lastSub : ""); }

    /* the screen locks, the app goes away: the recitation stops instead of hanging on to a screen that is off */
    var hiddenTimer = 0;
    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) { if (hiddenTimer) { clearTimeout(hiddenTimer); hiddenTimer = 0; } return; }
        if (!audio || audio.paused) return;
        /* a moment of no focus is not the screen locking: three seconds away is */
        if (hiddenTimer) clearTimeout(hiddenTimer);
        hiddenTimer = setTimeout(function () {
            hiddenTimer = 0;
            if (!document.hidden || !audio || audio.paused) return;
            stopAudio();
            leftPlaying = false;
        }, 3000);
    });

    APL.talawat = {
        open: open,
        close: close,
        /* the screen saver and the iqama lock stay away while the reels are on screen */
        isReelsOpen: reelsOpen,
        closeReels: closeReels,
        /* the section rules, so a test can hold them to the whole list */
        __workName: workName,
        __uniq: uniqAudios,
        __reelRec: function (n, list) { var o = QURAN.recs; if (list) { QURAN.recs = list; QURAN.byName = {}; } var r = reelRec(n); if (list) { QURAN.recs = o; QURAN.byName = {}; } return r; },
        __planTimes: planTimes,
        /* the test hands it the real meta so the matching is checked offline */
        __majlisKind: majlisKind,
        __addMajlisSections: addMajlisSections,
        __majlisSecs: majlisSecs,
        __surahFromTitle: function (t, m) { var old = QURAN.meta; if (m) QURAN.meta = m; var n = surahFromTitle(t); QURAN.meta = old; return n; },
        __secOf: secOf,
        /* the real nudge, on a known clock: the test puts a time in and reads what the function did to it */
        __nudge: function (sec, t, dur, mode) {
            var oR = REEL, oA = audio;
            REEL = { mode: mode || "vinyl", ayah: 1, count: 5, box: null, playerEl: null, pstate: null };
            audio = { currentTime: t, duration: dur, paused: false, play: function () {}, pause: function () {} };
            try { reelNudge(sec); return audio.currentTime; } finally { REEL = oR; audio = oA; }
        },
        __sections: buildSections,
        /* the prayer page's own key handler yields while this page is open */
        isOpen: function () { return !!box; },
        /* the recitation, for the rest of the launcher: is it playing, what is it, and the ways to stop it */
        isPlaying: isPlaying,
        nowTitle: nowTitle,
        pause: pause,
        pauseForAlert: function () { return Promise.resolve(pause()); },
        stop: stop
    };
})(window);
