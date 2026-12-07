/* ============================================================
   home-status.js — the small lines under the clock on the Home
   Screen: the weather, then the next prayer and the time left.

   Each feature writes its own line; this file owns the box, so a
   feature that has nothing to say (no network, times not fetched
   yet) simply leaves its line empty and nothing moves.
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL;
    if (!APL || !APL.sys) return;

    var box = null;
    var rows = {};              // id -> { el, order }
    function tx(s) { return APL.tx ? APL.tx(s) : s; }

    function build() {
        if (box) return box;
        box = document.createElement("div");
        box.className = "statusx";
        document.body.appendChild(box);
        return box;
    }

    var lastSig = null;

    /* one row, with its click (weather and prayer open the Prayer and Quran page) */
    function makeLine(id) {
        var r = rows[id];
        if (!r || r.html === null || r.html === undefined || r.html === "") return null;
        var line = document.createElement("div");
        line.className = "statusx__row statusx__row--" + id;
        line.innerHTML = r.html;
        /* Chromium < 105 has no :has(): mark rows that hold the prayer widget (replaces .statusx__row:has(.pw)) */
        try { if (line.querySelector(".pw")) line.className += " statusx__row--haspw"; } catch (eHp) {}
        if (id === "weather") {
            line.style.cursor = "pointer";
            line.addEventListener("click", function () {
                if (APL.prayerPage && typeof APL.prayerPage.openWeather === "function") {
                    APL.prayerPage.open();
                    APL.prayerPage.openWeather();
                }
            });
        } else if (id === "prayer") {
            line.style.cursor = "pointer";
            line.addEventListener("click", function () {
                if (APL.prayerPage) APL.prayerPage.open();
            });
        } else if (id === "hekam") {
            line.style.cursor = "pointer";
            line.addEventListener("click", function () {
                if (APL.prayerPage && APL.prayerPage.openHekam) {
                    APL.prayerPage.open();
                    APL.prayerPage.openHekam();
                }
            });
        }
        return line;
    }

    /* v7.1.1 full-width view: the next four occasions (the same ones as the Prayer and Quran page; the Monday/Thursday fast
       and the White Days repeat all the time, so they stay out), as plain cards */
    function occasionsHtml() {
        var o = null, html = "";
        try { o = APL.islamic ? APL.islamic.occasions() : null; } catch (e) { o = null; }
        if (!o || !o.all) return "";
        o.all.filter(function (st) { return st.ev && st.ev.key !== "white" && st.ev.key !== "monthu"; }).slice(0, 4).forEach(function (st) {
            var big, unit = "", now = false;
            if (st.kind === "soon") { big = APL.digits(String(st.days)); unit = APL.t("days"); }
            else if (st.kind === "today") { big = APL.t("Today"); now = true; }
            else if (st.kind === "tonight") { big = APL.t("Tonight"); now = true; }
            else { big = APL.digits(String(st.left)); unit = APL.t("days left"); now = true; }
            html += '<div class="sx-ev' + (now ? " is-now" : "") + '"><div class="sx-ev__name">' + esc(st.name) + '</div>' +
                '<div class="sx-ev__val"><span class="sx-ev__num">' + big + '</span>' + (unit ? '<span class="sx-ev__unit">' + unit + "</span>" : "") + '</div>' +
                '<div class="sx-ev__date">' + (st.exact ? "" : "\u2248 ") + esc(APL.digits(String(st.dateText || ""))) + "</div>" +
                (st.fadl && APL.lang === "ar" ? '<div class="sx-ev__fadl">' + esc(st.fadl) + "</div>" : "") + "</div>";
        });
        return html;
    }

    /* v7.2.1: "verse of the day" for the full-screen widget: one verse of the verified local mushaf (data/quran), short ones only.
       Loaded once, only when this option is on (meta.json 8 KB + one juz file). No tafsir here: the OCR tafsir has no reliable verse mapping. */
    var ayahCache = null, ayahLoading = false;
    function getJ(path, cb) {
        var r = new XMLHttpRequest();
        r.open("GET", global.APL_ASSET ? global.APL_ASSET(path) : path, true); r.timeout = 15000;
        r.onload = function () { try { cb(null, JSON.parse(r.responseText)); } catch (e) { cb(e); } };
        r.onerror = r.ontimeout = r.onabort = function () { cb(new Error("quran")); };
        r.send();
    }
    function dayKey() {
        /* v8.9.108 (audit): the app's one "today" (APL.today, the city's day); the device date only as the fallback */
        try { var t = APL.today ? String(APL.today() || "") : ""; if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t; } catch (e) {}
        var d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
    }
    function ayahFail() {   /* claude-9a M1: an uncached failure used to re-issue both XHRs on every repaint */
        ayahLoading = false;
        ayahCache = { day: dayKey(), text: "", name: "", n: 0, s: 0 };
    }
    function loadAyah() {
        if (ayahLoading || (ayahCache && ayahCache.day === dayKey())) return;
        ayahLoading = true;
        var d = new Date(), doy = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(d.getFullYear(), 0, 0)) / 864e5);   /* claude-9a L2: Egypt has DST again - floor() drops a day across the spring switch */
        var idx = (doy * 97 + d.getFullYear() * 13) % 6236;
        getJ("data/quran/meta.json", function (e, m) {
            if (e || !m || !m.juz || !m.surahs || m.juz.length !== 30) { ayahFail(); return; }   /* claude-9a L3: a short juz table used to load juz 1 for every ayah */
            var j = 0, i;
            for (i = 0; i < 30; i++) if (m.juz[i] <= idx) j = i;
            getJ("data/quran/juz/" + (j + 1 < 10 ? "0" : "") + (j + 1) + ".json", function (e2, jd) {
                ayahLoading = false;
                if (e2 || !jd || !jd.verses) { ayahFail(); return; }
                var k = idx, v = jd.verses[k - jd.start], tries = 0, s = 0;
                while (v && v.length > 240 && tries < 40 && k + 1 - jd.start < jd.verses.length) { k++; tries++; v = jd.verses[k - jd.start]; }
                if (!v) { ayahFail(); return; }
                for (i = 0; i < 114; i++) if (m.surahs[i] && m.surahs[i][1] <= k) s = i;
                var n = k - m.surahs[s][1] + 1;
                if (n === 1 && s !== 0 && m.opening && v.indexOf(m.opening) === 0) v = v.slice(m.opening.length).replace(/^\s+/, "");
                ayahCache = { day: dayKey(), text: v, name: m.surahs[s][0], n: n, s: s + 1 };
                lastSig = null; paint();
            });
        });
    }
    function ayahHtml() {
        if (!ayahCache || ayahCache.day !== dayKey()) { loadAyah(); return ayahCache ? ayahBlock() : ""; }
        return ayahBlock();
    }
    function ayahBlock() {
        var a = ayahCache; if (!a || !a.text) return "";
        return '<div class="sx-ev sx-ayah"><div class="sx-ayah__t">\uFD3F ' + esc(a.text) + ' \uFD3E</div><div class="sx-ayah__s">' + APL.enx("سورة ") + esc(a.name) + APL.enx(" · آية ") + APL.digits(String(a.n)) + '</div></div>';
    }

    /* v8.2.0/v8.5.0: fifth choice, today's ayah + its Saadi tafsir excerpt (verified data/tafsir/NN.json). */
    var tfxCache = null, tfxLoading = false;
    function loadTfx() {
        var a = ayahCache; if (tfxLoading || !a || !a.s) return;
        if (tfxCache && tfxCache.day === a.day) return;
        tfxLoading = true;
        getJ("data/tafsir/" + a.s + ".json", function (e2, t) {
            tfxLoading = false;
            var tx = !e2 && t && t.ayahs && t.ayahs[String(a.n)] ? String(t.ayahs[String(a.n)]) : "";
            if (tx.length > 280) tx = tx.slice(0, 275) + "…";
            tfxCache = { day: a.day, text: tx };
            lastSig = null; paint();
        });
    }
    function tafHtml() {
        var h = ayahHtml(), a = ayahCache; if (!a) return h;
        if (!tfxCache || tfxCache.day !== a.day) { loadTfx(); return h; }
        if (!tfxCache.text) return h;   /* v8.9.97: no short tafsir for this ayah: show the ayah alone, never a label under the scholar's name */
        return h + '<div class="sx-ev sx-ayah"><div class="sx-ayah__t">' + tfxCache.text + '</div><div class="sx-ayah__s">تيسير الكريم الرحمن في تفسير كلام المنان · الشيخ السعدي</div></div>';
    }

    /* v8.9.9 audit: the old persHtml line went away (dead code; it also carried an emoji the TV shows as a tofu box). The personal-occasions column is persListHtml below. */

    /* v8.5.0: wisdom from Kalem Tayeb (data/hekam/excerpts.json)
       v8.6.4: the wisdom shown is picked AT RANDOM (never the same one twice in a row): when the data is first read, every time the
       launcher comes back to the Home Screen (APL.hekamOnHome, called from APL.refreshWidgets) and on every 5-minute rotation.
       Before, the widget always started from the first item of the file and then walked through the list in order.
       v8.7.39: the pool is the WHOLE Kalem Tayeb library - 35,219 wisdoms over 53 sections (data/hekam/sec_*.json,
       indexed by data/hekam/sections.json) - not only the 1,000-item excerpts sample. A pick chooses a section at
       random, weighted by how many wisdoms it holds (so every wisdom has the same chance), loads just that one file
       (at most 3 stay in memory; a section file can reach ~1.8 MB) and takes one wisdom from it. Wisdoms over 500
       letters (about 7% of the library) are too long for a Home-screen widget and are skipped here; every one of
       them is still readable in the full reader (Prayer & Quran > Hekam). If the index cannot be read, the old
       excerpts file stays the fallback. */
    var hekamCache = null, hekamLoading = false, hekamCur = null, hekamLastPick = 0;
    var hkIndex = null, hkIndexLoading = false, hkTotal = 0;
    var hkSecCache = {}, hkSecOrder = [], hkSecLoading = {};
    var HK_MAXLEN = 500;
    function esc(v) { return String(v === null || v === undefined ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
    function pickFromSection(sec, d) {
        var items = d && d.items;
        if (!items || !items.length) return null;
        var n2 = items.length, st0 = Math.floor(Math.random() * n2), t;
        for (t = 0; t < n2; t++) {   /* claude-9a M4: random sampling could miss every short wisdom in a long-text section */
            var x = items[(st0 + t) % n2];
            if (!x || !x.text) continue;
            var tx = String(x.text);
            if (tx.length > HK_MAXLEN) continue;
            if (hekamCur && ((x.id !== undefined && x.id === hekamCur.id) || tx === hekamCur.text)) continue;
            hekamCur = { id: x.id, text: tx, ref: x.ref || "", sec: sec.name || "" };
            hekamLastPick = Date.now();
            return hekamCur;
        }
        return null;
    }
    function loadHekamSection(sec) {
        if (hkSecLoading[sec.id]) return;
        hkSecLoading[sec.id] = true;
        getJ("data/hekam/" + sec.file, function (e, d) {
            delete hkSecLoading[sec.id];
            if (e || !d || !d.items || !d.items.length) return;
            hkSecCache[sec.id] = d;
            hkSecOrder.push(sec.id);
            while (hkSecOrder.length > 3) delete hkSecCache[hkSecOrder.shift()];
            if (pickFromSection(sec, d)) {
                lastSig = null;
                if ((APL.sys && APL.sys.pref("hekamWidget") === true) || hekamActive()) updateHekamWidget();
                paint();
            }
        });
    }
    /* v8.9.134: the widget's own rhythm (Settings > Prayer > the wisdom widget).
       five = a new wisdom every five minutes and every time the Home Screen comes back (the way it always worked);
       day  = one wisdom and one hadith for the whole day, the same after a restart, a new pair after midnight;
       open = a new pair each time the Home Screen comes back, and nothing on a timer. */
    var DAYKEY = "apl.hk.day.v1";
    function rotateMode() { var m = APL.sys && APL.sys.pref ? APL.sys.pref("hekamRotate") : ""; return (m === "day" || m === "open") ? m : "five"; }
    function dayRead() { try { var o = JSON.parse(global.localStorage.getItem(DAYKEY) || "null"); return (o && o.day === dayKey()) ? o : null; } catch (e) { return null; } }
    function dayPut(k, v) { try { var o = dayRead() || { day: dayKey() }; o[k] = v; global.localStorage.setItem(DAYKEY, JSON.stringify(o)); } catch (e) {} }
    function hekamPick() {
        if (rotateMode() === "day") {
            var dd = dayRead();
            if (dd && dd.hk && dd.hk.text) { hekamCur = dd.hk; hekamLastPick = Date.now(); return hekamCur; }
        }
        var out = hekamPickAny();
        if (out && rotateMode() === "day") dayPut("hk", { id: out.id, text: out.text, ref: out.ref || "", sec: out.sec || "" });
        return out;
    }
    function hekamPickAny() {
        if (hkIndex && hkIndex.length && hkTotal > 0) {
            var r = Math.floor(Math.random() * hkTotal), sec = hkIndex[hkIndex.length - 1];
            for (var i = 0; i < hkIndex.length; i++) { r -= hkIndex[i].count; if (r < 0) { sec = hkIndex[i]; break; } }
            var d = hkSecCache[sec.id];
            if (!d) {
                /* claude-9a M3: a miss used to mark the pick done and show the OLD wisdom for a whole
                   rotation. Load it for next time, and rotate from a cached section meanwhile. */
                loadHekamSection(sec);
                var q;
                for (q = hkSecOrder.length - 1; q >= 0; q--) {
                    var alt = hkSecCache[hkSecOrder[q]];
                    if (alt) { var got = pickFromSection({ id: hkSecOrder[q], name: "" }, alt); if (got) return got; }
                }
                return hekamCur;
            }
            var oi = hkSecOrder.indexOf(sec.id);
            if (oi !== -1) { hkSecOrder.splice(oi, 1); hkSecOrder.push(sec.id); }
            return pickFromSection(sec, d) || hekamCur;
        }
        var items = hekamCache && hekamCache.items;
        if (!items || !items.length) return null;
        var j = Math.floor(Math.random() * items.length);
        if (items.length > 1 && items[j] === hekamCur) j = (j + 1 + Math.floor(Math.random() * (items.length - 1))) % items.length;
        hekamCur = items[j];
        hekamLastPick = Date.now();
        return hekamCur;
    }
    function hekamActive() {
        return !!(document.body && (document.body.classList.contains("screensaver-active") || document.body.classList.contains("mihrab-active")));
    }
    function hekamFullMode() {
        return APL.sys.pref("prayerWidgetFull") === true && APL.sys.pref("prayerWidgetShow") === "hekam";
    }
    /* v8.7.55: English UI: the wisdom pool is data/hekam/en.json (English only, read on demand); the Kalem Tayeb library stays Arabic-only.
       If the file cannot be read the Arabic library is the fallback. */
    var hkEnLoading = false;
    function hkTxt(it) { return String(it.text || "") + (APL.lang !== "ar" && it.ref ? " \u2014 " + it.ref : ""); }
    function loadHekam() {
        if (hekamLoading || hekamCache || hkIndex || hkIndexLoading || hkEnLoading) return;
        if (APL.lang !== "ar") {
            hkEnLoading = true;
            getJ("data/hekam/en.json", function (e, d) {
                hkEnLoading = false;
                if (!e && d && d.items && d.items.length) {
                    hekamCache = { day: dayKey(), items: d.items };
                    hekamPick();
                    lastSig = null;
                    if ((APL.sys && APL.sys.pref("hekamWidget") === true) || hekamActive()) updateHekamWidget();
                    paint();
                    return;
                }
                loadHekamAr();
            });
            return;
        }
        loadHekamAr();
    }
    function loadHekamAr() {
        if (hekamLoading || hekamCache || hkIndex || hkIndexLoading) return;
        hkIndexLoading = true;
        getJ("data/hekam/sections.json", function (e, d) {
            hkIndexLoading = false;
            if (!e && d && d.length) {
                hkIndex = [];
                var i;
                for (i = 0; i < d.length; i++) if (d[i] && d[i].count > 0 && d[i].file) hkIndex.push(d[i]);
                hkTotal = 0;
                for (i = 0; i < hkIndex.length; i++) hkTotal += hkIndex[i].count;
                if (hkIndex.length) {
                    hekamPick();
                    lastSig = null;
                    if ((APL.sys && APL.sys.pref("hekamWidget") === true) || hekamActive()) updateHekamWidget();
                    paint();
                    return;
                }
            }
            /* the section index could not be read: the old 1,000-wisdom excerpts file is the fallback */
            hekamLoading = true;
            getJ("data/hekam/excerpts.json", function (e2, d2) {
                hekamLoading = false;
                if (e2 || !d2 || !d2.length) return;
                hekamCache = { day: dayKey(), items: d2 };
                hekamPick();
                lastSig = null;
                if ((APL.sys && APL.sys.pref("hekamWidget") === true) || hekamActive()) updateHekamWidget();
                paint();
            });
        });
    }
    function hekamHtml() {
        if (!hekamCache && !hkIndex) { loadHekam(); return ""; }   /* v8.9.8: the real app reads the wisdom from the sectioned index (hkIndex), not only the single list */
        var cur = hekamCur || hekamPick();
        if (!cur) return "";
        /* v8.9.9: no category caption under the wisdom — only the source citation, and only where there is one */
        var cite = cur.ref ? '<div class="sx-ayah__s">' + esc(cur.ref) + '</div>' : "";
        return '<div class="sx-ev sx-ayah"><div class="sx-ayah__t">' + esc(cur.text) + '</div>' + cite + '</div>';
    }
    /* v8.6.4: the launcher is back on the Home Screen (from an app, HDMI or a page): a new random wisdom. Calls that arrive in a burst
       (visibilitychange + focus + the 400 ms / 1.5 s looks) pick only once (4 s), and nothing is picked while a page covers the Home Screen. */
    function hekamOnHome(force) {
        try {
            if (document.hidden || hekamActive()) return;
            var cl = document.body.classList;
            if (cl.contains("has-quran") || cl.contains("has-aplpage") || cl.contains("has-settings") || cl.contains("has-cc") || cl.contains("has-search") || cl.contains("blackout-active") || cl.contains("has-blackout")) return;
            var widgetOn = APL.sys.pref("hekamWidget") === true, fullOn = hekamFullMode();
            if (!widgetOn && !fullOn && !frameWide()) return;
            if (!hkIndex && !hekamCache) { loadHekam(); return; }
            if (!force && Date.now() - hekamLastPick < 4000) return;
            hekamPick();
            hadithPick();   /* v8.9.134: the hadith moves with the wisdom on the same rhythm */
            if (widgetOn) updateHekamWidget();
            if (fullOn || hkInFrame()) { lastSig = null; paint(); }
        } catch (e) {}
    }

    /* v8.5.0: standalone Hekam widget on Home Screen with screen placement and custom scaling */
    var hekamBox = null;
    function buildHekamBox() {
        if (hekamBox) return hekamBox;
        hekamBox = document.createElement("div");
        hekamBox.id = "hekam-standalone-widget";
        hekamBox.className = "hekam-widget";
        hekamBox.style.cursor = "pointer";
        hekamBox.addEventListener("click", function () {
            if (APL.prayerPage && APL.prayerPage.openHekam) {
                APL.prayerPage.open();
                APL.prayerPage.openHekam();
            }
        });
        document.body.appendChild(hekamBox);
        return hekamBox;
    }

    function hkCres() { try { return APL.ramadanWidget && APL.ramadanWidget.decoOn && APL.ramadanWidget.decoOn() ? APL.ramadanWidget.crescent : ""; } catch (e) { return ""; } }
    /* v8.9.118: the hadith widget - the wisdom widget's twin with a hadith from Riyad as-Salihin inside.
       Same card, same glass, same gold type, same size/place/colour and the same 5-minute rotation and on/off switch;
       hekamWidgetMode only picks the content: hk = wisdom, hd = hadith only, both = the hadith under the wisdom. */
    var hadithCache = null, hadithCur = null, hadithLoading = false, hadithBox = null, lastFitH = null, hadithBaseBottom = null;
    var HADITH_MAXLEN = 220;      /* a Home-screen card, not a page: the long stories stay in the reader */
    var HK_GRADS = ["violetpink", "ocean", "sunset", "aurora", "rosegold", "candy", "fire", "lavender", "cosmic", "mint", "neon", "goldshine"];
    function widgetMode() { var m = APL.sys && APL.sys.pref("hekamWidgetMode"); return (m === "hd" || m === "both") ? m : "hk"; }
    /* the card needs only the short hadiths it can hold, so it reads its own small file (widget.json) instead of
       the whole book: Home never waits on a 1.6 MB inflate to draw one card. Both files come from the same packer. */
    function loadHadith() {
        if (hadithCache || hadithLoading) return;
        hadithLoading = true;
        getJ("data/riyad/widget.json", function (e, d) {
            hadithLoading = false;
            if (e || !d || !d.w || !d.w.length) return;
            hadithCache = [];
            /* v8.9.134: [id, Arabic, English] - the English is the translation the book ships (sunnah.com), so an
               English screen shows an English hadith instead of Arabic inside an English launcher */
            for (var i = 0; i < d.w.length; i++) hadithCache.push({ id: d.w[i][0], text: d.w[i][1], en: d.w[i][2] || "" });
            updateHadithWidget();
        });
    }
    function hadithPick() {
        if (rotateMode() === "day") {
            var dd = dayRead();
            if (dd && dd.hd && dd.hd.text) { hadithCur = dd.hd; return hadithCur; }
        }
        var out = hadithPickAny();
        if (out && rotateMode() === "day") dayPut("hd", { id: out.id, text: out.text, en: out.en || "" });
        return out;
    }
    function hadithPickAny() {
        if (!hadithCache) { loadHadith(); return null; }
        var pool = [], i, t;
        for (i = 0; i < hadithCache.length; i++) { t = String(hadithCache[i].text || ""); if (t.length > 20 && t.length <= HADITH_MAXLEN) pool.push(hadithCache[i]); }
        if (!pool.length) for (i = 0; i < hadithCache.length; i++) pool.push(hadithCache[i]);
        if (!pool.length) return null;
        var j = Math.floor(Math.random() * pool.length);
        if (pool.length > 1 && hadithCur && pool[j].id === hadithCur.id) j = (j + 1) % pool.length;
        hadithCur = pool[j];
        return hadithCur;
    }
    /* v8.9.134: the card in the screen's language. The Arabic is the book's own text; the English is the translation the
       book ships. A hadith with no verified English stays in Arabic rather than showing an invented one. */
    function hadithText(it) { if (!it) return ""; if (APL.lang !== "ar" && it.en) return String(it.en); return String(it.text || ""); }
    /* v8.9.134: the source line under the hadith: the book and the hadith's own number in it. The number is the book's id
       in data/riyad, so the line can always be checked against the text that ships. */
    function hadithRef(it) {
        if (!it || it.id === undefined || it.id === null) return "";
        var n = APL.digits ? APL.digits(String(it.id)) : String(it.id);
        return (APL.lang === "ar" ? "\u0631\u064a\u0627\u0636 \u0627\u0644\u0635\u0627\u0644\u062d\u064a\u0646 \u00b7 \u062d\u062f\u064a\u062b " : tx("Riyad as-Salihin \u00b7 Hadith ")) + n;
    }
    function hadithTrNote() { return APL.lang === "ar" ? "" : tx("Translation: sunnah.com"); }
    function buildHadithBox() {
        if (hadithBox) return hadithBox;
        hadithBox = document.createElement("div");
        hadithBox.id = "hadith-standalone-widget";
        hadithBox.className = "hekam-widget";
        hadithBox.style.cursor = "pointer";
        hadithBox.addEventListener("click", function () {
            try { if (APL.prayerPage && APL.prayerPage.openRiyad) { APL.prayerPage.open(); APL.prayerPage.openRiyad(); return; } } catch (e) {}
            try { if (APL.riyad && APL.riyad.open) APL.riyad.open(); } catch (e2) {}
        });
        document.body.appendChild(hadithBox);
        return hadithBox;
    }
    /* both: the hadith sits directly under the wisdom, in the wisdom's own column, a fixed gap below it */
    function placeHadithUnderWisdom() {
        if (!hadithBox || !hekamBox || !hadithBox.parentNode) return false;
        /* the 2500 ms fit timer must re-fit the WISDOM, not the hadith: in "both" the hadith only follows the wisdom.
           Without this it kept re-fitting the hadith as a standalone card and the two boxes fought each other. */
        if (lastFit && lastFit[0] === hadithBox) lastFit[0] = hekamBox;
        var sb = stageBox(), hh = hadithBox.offsetHeight || 0;
        /* a dock-anchored wisdom rises by the hadith's height + the gap, so the pair stays above the dock instead of running into it.
           The rise is measured from the wisdom's own offset once (hadithBaseBottom), otherwise every repaint would lift it again. */
        if (hh && /above-dock|bottom-/.test(hekamBox.className)) {
            if (hadithBaseBottom === null && !hekamBox.style.bottom) {
                var r0 = hekamBox.getBoundingClientRect();
                hadithBaseBottom = Math.round(sb.h - (r0.bottom - sb.y) / sb.k);
            }
            if (hadithBaseBottom !== null) {
                hekamBox.style.bottom = (hadithBaseBottom + hh + 18) + "px";
                hekamBox.style.top = "auto";
            }
        }
        var r = hekamBox.getBoundingClientRect();
        /* horizontally the hadith copies the wisdom's own measured placement (fitHekam put it in the gap the home panel
           leaves free) and its width, so the pair stays in line and the hadith never slides under the prayer card;
           only the vertical position is taken from the wisdom's rect, right under it */
        hadithBox.style.left = hekamBox.style.left || "";
        hadithBox.style.right = hekamBox.style.right || "";
        hadithBox.style.transform = "";
        hadithBox.style.width = "";
        hadithBox.style.maxWidth = hekamBox.style.maxWidth || "";
        hadithBox.style.minWidth = hekamBox.style.minWidth || "";
        hadithBox.style.top = (((r.bottom - sb.y) / sb.k) + 18) + "px";
        hadithBox.style.bottom = "auto";
        return true;
    }
    function updateHadithWidget() {
        var mode = widgetMode();
        var ssActive = document.body.classList.contains("screensaver-active") || document.body.classList.contains("mihrab-active");
        var on = (APL.sys && APL.sys.pref("hekamWidget") === true) || ssActive;
        if (!on || mode === "hk") {
            if (rows.hadith) { delete rows.hadith; lastSig = null; paint(); }
            if (hadithBox && hadithBox.parentNode) { hadithBox.parentNode.removeChild(hadithBox); hadithBox = null; }
            lastFitH = null;
            return;
        }
        var it = hadithCur || hadithPick();
        if (!it) { loadHadith(); return; }
        /* the full-screen widget is one frame of rows: the hadith rides in it as a row of its own, exactly like the wisdom */
        if (!ssActive && frameWide()) {
            if (hadithBox && hadithBox.parentNode) { hadithBox.parentNode.removeChild(hadithBox); hadithBox = null; }
            lastFitH = null;
            rows.hadith = { html: '<div class="sx-ev sx-ayah"><div class="sx-ayah__t">' + esc(hadithText(it)) + '</div><div class="sx-ayah__s">' + esc(hadithRef(it)) + '</div></div>', order: 25 };
            lastSig = null; paint();
            return;
        }
        var pos = (APL.sys.pref("hekamPos") || "above-dock");
        var scale = Number(APL.sys.pref("hekamScale")) || 100;
        var color = APL.sys.pref("hekamColor") || "auto";
        if (color === "auto") { color = "white"; try { var ag = APL.uiAutoGrad && APL.uiAutoGrad(); if (ag) color = (ag === "gold" ? "goldshine" : ag); } catch (eA) {} }
        if (pos === "inline" && !ssActive) {
            if (hadithBox && hadithBox.parentNode) { hadithBox.parentNode.removeChild(hadithBox); hadithBox = null; }
            lastFitH = null;
            rows.hadith = { html: '<div class="statusx__card hc__row hc__row--hekam hk-wide" style="--hekam-s:' + (scale / 100) + '">' +
                '<div class="hc__cell"><span class="hc__label hc__label--hekam">' + APL.enx("\u062d\u062f\u064a\u062b \u0627\u0644\u064a\u0648\u0645") + '</span></div>' +
                '<div class="hc__date hc__date--hekam"><span class="hc__greg hc__greg--hekam hc__text--green"' + (APL.lang !== "ar" ? ' dir="ltr"' : '') + '>' + esc(hadithText(it)) + '</span>' +
                '<span class="hc__src">' + esc(hadithRef(it)) + '</span></div>' +
            '</div>', order: 26 };
            lastSig = null; paint();
            return;
        }
        if (rows.hadith) { delete rows.hadith; lastSig = null; paint(); }
        var hb = buildHadithBox();
        hb.className = "hekam-widget" + (ssActive ? "" : " hekam-widget--" + pos) + " hekam-widget--color-" + color + (HK_GRADS.indexOf(color) >= 0 ? " hekam-widget--grad" : "");
        hb.style.setProperty("--hekam-scale", String(scale / 100));
        var href = hadithRef(it), htrn = hadithTrNote(), latin = APL.lang !== "ar" && !!it.en;
        hb.innerHTML = '<div class="hekam-w__inner">' +
            '<div class="hekam-w__text"' + (latin ? ' dir="ltr" style="text-align:left"' : '') + '>' + esc(hadithText(it)) + '</div>' +
            (href ? '<div class="hekam-w__src"' + (latin ? ' dir="ltr"' : '') + '>' + esc(href) + (htrn ? ' <span class="hekam-w__trn">' + esc(htrn) + '</span>' : '') + '</div>' : '') +
        '</div>';
        if (mode === "both" && hekamBox && hekamBox.parentNode) {
            placeHadithUnderWisdom();
            lastFitH = [hb, scale, pos, ssActive];
        } else {
            lastFitH = null;
            fitHekam(hb, scale, pos, ssActive);
        }
    }
    /* one entry point for every existing caller: the wisdom, the hadith, or both */
    function updateHekamWidget() {
        /* leaving "both": the wisdom goes back to its own place (placeHadithUnderWisdom had lifted it) */
        if (widgetMode() !== "both" && hekamBox) { hekamBox.style.bottom = ""; hekamBox.style.top = ""; hadithBaseBottom = null; }
        if (widgetMode() === "hd") {
            if (rows.hekam) { delete rows.hekam; lastSig = null; paint(); }
            if (hekamBox && hekamBox.parentNode) { hekamBox.parentNode.removeChild(hekamBox); hekamBox = null; }
        } else {
            paintHekamWidget();
        }
        updateHadithWidget();
    }
    function paintHekamWidget() {
        var ssActive = document.body.classList.contains("screensaver-active") || document.body.classList.contains("mihrab-active");
        var on = (APL.sys && APL.sys.pref("hekamWidget") === true) || ssActive;
        if (!on) {
            if (rows.hekam) { delete rows.hekam; lastSig = null; paint(); }
            if (hekamBox && hekamBox.parentNode) { hekamBox.parentNode.removeChild(hekamBox); hekamBox = null; }
            if (APL.timers && APL.timers.cancel) APL.timers.cancel("hekamWidget");
            return;
        }
        if (!hkIndex && !hekamCache) { loadHekam(); return; }
        var it = hekamCur || hekamPick();
        if (!it) return;
        /* v8.9.8: in the full-screen widget the wisdom is a layer of the unified frame: no standalone card, no inline row, whatever the placement */
        if (!ssActive && frameWide()) {
            if (hekamBox && hekamBox.parentNode) { hekamBox.parentNode.removeChild(hekamBox); hekamBox = null; }
            if (rows.hekam) delete rows.hekam;
            lastSig = null; paint();
            return;
        }
        var pos = (APL.sys.pref("hekamPos") || "above-dock");
        var scale = Number(APL.sys.pref("hekamScale")) || 100;

        if (pos === "inline" && !ssActive) {
            if (hekamBox && hekamBox.parentNode) { hekamBox.parentNode.removeChild(hekamBox); hekamBox = null; }
            /* v8.7.33: the whole wisdom shows here too - a longer wisdom takes a smaller font and a wider
               row instead of the old two-line cut with "..." */
            var tlen = hkTxt(it).length;
            var sizeCls = tlen > 220 ? " hk-long" : tlen > 150 ? " hk-mid" : "";
            var html = '<div class="statusx__card hc__row hc__row--hekam' + (sizeCls ? " hk-wide" : "") + '" style="--hekam-s:' + (scale / 100) + '">' +
                '<div class="hc__cell">' +
                    '<span class="hc__time"><span class="hc__t"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:.85em;height:.85em;vertical-align:-.08em"><path d="M7 3h10l4 6-9 12L3 9z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M3 9h18M12 21L8.5 9l2-6M12 21L15.5 9l-2-6" fill="none" stroke="currentColor" stroke-width="1.2"/></svg></span></span>' +
                    '<span class="hc__label hc__label--hekam">' + APL.enx("حكمة اليوم") + '</span>' +
                '</div>' +
                '<div class="hc__date hc__date--hekam">' +
                    '<span class="hc__greg hc__greg--hekam hc__text--green' + sizeCls + '"' + (APL.lang !== "ar" ? ' dir="ltr"' : '') + '>' + hkCres() + esc(hkTxt(it)) + '</span>' +
                '</div>' +
            '</div>';
            rows.hekam = { html: html, order: 25 };
            lastSig = null;
            paint();
            return;
        }

        // Detached standalone box
        if (rows.hekam) { delete rows.hekam; lastSig = null; paint(); }
        var color = APL.sys.pref("hekamColor") || "auto";
        /* v8.7.83: with Launcher Text Color = Auto, the wisdom widget wears the same gradient (its own colour setting is kept, only overridden while Auto is on) */
        /* v8.7.83 (refined): only while the wisdom colour is "auto" (never picked, or Auto picked): a manual wisdom colour always wins */
        if (color === "auto") { color = "white"; try { var ag = APL.uiAutoGrad && APL.uiAutoGrad(); if (ag) color = (ag === "gold" ? "goldshine" : ag); } catch (eA) {} }
        var hb = buildHekamBox();
        hb.className = "hekam-widget" + (ssActive ? "" : " hekam-widget--" + pos) + " hekam-widget--color-" + color;
        if (["violetpink","ocean","sunset","aurora","rosegold","candy","fire","lavender","cosmic","mint","neon","goldshine"].indexOf(color) >= 0) hb.className += " hekam-widget--grad";
        hb.style.setProperty("--hekam-scale", String(scale / 100));
        hb.innerHTML = '<div class="hekam-w__inner">' +
            '<div class="hekam-w__text"' + (APL.lang !== "ar" ? ' dir="ltr" style="text-align:left"' : '') + '>' + hkCres() + esc(hkTxt(it)) + '</div>' +
        '</div>';
        fitHekam(hb, scale, pos, ssActive);
    }
    /* v8.7.33: the whole wisdom ALWAYS shows - the four-line "..." clamp is gone from custom.css.
       A long wisdom first widens the window (up to nearly the whole screen), then makes the font smaller,
       down to a readable minimum; if a wisdom still needs more room the window grows taller instead of
       cutting the text. The same fit now also runs in the screen saver and the live mihrab, where a fixed
       font size used to override it. */
    /* v8.7.34: the wisdom window must never sit on the clock or the prayer widget. After the text fits, the window is
       placed in the free space: the gap between the widgets on its own row (next to its corner if that gap is wide
       enough, else the widest gap). The width is the gap, the font shrinks to the readable minimum, and only
       then does the window grow taller, always inside the free column. Measured live, so it works for any
       widget layout, left-to-right or right-to-left, 720p or 1080p. */
    var lastFit = null, obsSig = "";
    /* Rectangles in the 1920x1080 stage's own pixels (the PC preview scales the stage; on the TV the scale is 1). */
    function stageBox() {
        var bd = document.body, r = bd.getBoundingClientRect(), w = bd.offsetWidth || global.innerWidth || 1920;
        return { k: (r.width / w) || 1, x: r.left, y: r.top, w: w, h: bd.offsetHeight || global.innerHeight || 1080 };
    }
    function stageRect(e, sb) {
        var r = e.getBoundingClientRect();
        return { l: (r.left - sb.x) / sb.k, t: (r.top - sb.y) / sb.k, r: (r.right - sb.x) / sb.k, b: (r.bottom - sb.y) / sb.k };
    }
    function hekamObstacles() {
        var out = [], sb = stageBox();
        [".status", ".statusx"].forEach(function (sel) {
            var e = document.querySelector(sel);
            if (!e) return;
            var cs = global.getComputedStyle(e);
            if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return;
            var r = stageRect(e, sb);
            if (r.r - r.l > 4 && r.b - r.t > 4) out.push(r);
        });
        return out;
    }
    function gapsFor(obs, top, bottom, lo, hi, gap) {
        var segs = [[lo, hi]];
        obs.forEach(function (o) {
            if (o.b <= top || o.t >= bottom) return;
            var cl = o.l - gap, cr = o.r + gap, next = [];
            segs.forEach(function (g) {
                if (cr <= g[0] || cl >= g[1]) { next.push(g); return; }
                if (cl > g[0]) next.push([g[0], cl]);
                if (cr < g[1]) next.push([cr, g[1]]);
            });
            segs = next;
        });
        return segs;
    }
    function fitHekam(hb, scale, pos, ssActive) {
        lastFit = [hb, scale, pos, ssActive];
        try {
            var txt = hb.querySelector(".hekam-w__text");
            if (!txt) return;
            var sbx = stageBox(), vw = sbx.w, vh = sbx.h;
            var mihrab = !!(document.body && document.body.classList.contains("mihrab-active"));
            var centered = ssActive || pos === "above-dock" || pos === "top-center" || pos === "bottom-center";
            /* v8.9.134: a bigger base for older eyes (28px at 100% instead of 24) and an 18px readable floor;
               a long text still steps down to fit, so nothing is ever cut */
            var fs = mihrab ? 30 : ssActive ? 25 : Math.round(28 * (scale / 100));
            var min = Math.max(18, Math.round(vh / 60));
            var maxH = Math.round(vh * (ssActive ? 0.5 : 0.25));   /* v8.7.82: the wisdom box is capped lower so a long text shrinks instead of covering the screen */
            var wNorm = Math.round(vw * (centered ? 0.6 : 0.42));
            var wWide = Math.round(vw * (centered ? 0.92 : 0.8));
            var free = !ssActive && !mihrab;
            var margin = Math.round(vw * 0.034), gap = Math.round(vw * 0.0125), minW = Math.round(vw * 0.22);
            hb.style.left = ""; hb.style.right = ""; hb.style.transform = ""; hb.style.maxHeight = "";
            var cap = wNorm, wide = false, rect, i, segs, anchor, pick, k, len;
            txt.style.fontSize = fs + "px";
            for (i = 0; i < 5; i++) {
                hb.style.maxWidth = cap + "px";
                if (free) {
                    rect = stageRect(hb, sbx);
                    segs = gapsFor(hekamObstacles(), rect.t - 6, rect.b + 6, margin, vw - margin, gap);   /* claude-9a H1: stageRect names are l/t/r/b - .top/.bottom were undefined, so every obstacle carved a gap and the box was squeezed */
                    anchor = centered ? vw / 2 : (/left/.test(pos) ? margin : vw - margin);
                    pick = null;
                    for (k = 0; k < segs.length; k++) if (segs[k][0] <= anchor + 1 && segs[k][1] >= anchor - 1 && segs[k][1] - segs[k][0] >= minW) pick = segs[k];
                    if (!pick) for (k = 0; k < segs.length; k++) if (!pick || segs[k][1] - segs[k][0] > pick[1] - pick[0]) pick = segs[k];
                    if (pick) {
                        len = Math.floor(pick[1] - pick[0]);
                        var want = Math.min(len, wide ? wWide : wNorm);
                        hb.style.maxWidth = want + "px";
                        hb.style.minWidth = Math.min(want, 440) + "px";
                        if (centered) { hb.style.left = Math.round((pick[0] + pick[1]) / 2) + "px"; }
                        else if (/left/.test(pos)) { hb.style.left = Math.round(pick[0]) + "px"; hb.style.right = "auto"; }
                        else { hb.style.right = Math.round(vw - pick[1]) + "px"; hb.style.left = "auto"; }
                    }
                }
                /* 1) widen the window (inside the free gap) before touching the font */
                if (!wide && hb.offsetHeight > maxH) { wide = true; cap = wWide; if (!free) { hb.style.maxWidth = cap + "px"; } continue; }
                /* 2) shrink the font, never below the readable minimum */
                while (fs > min && hb.offsetHeight > maxH) {
                    fs -= 1;
                    txt.style.fontSize = fs + "px";
                }
                if (!free) break;
                /* 3) the height may have changed, so the free gap may have changed too: look again (a few rounds) */
                var r2 = stageRect(hb, sbx), s2 = gapsFor(hekamObstacles(), r2.t - 6, r2.b + 6, margin, vw - margin, gap), ok = false;
                for (k = 0; k < s2.length; k++) if (r2.l >= s2[k][0] - 2 && r2.r <= s2[k][1] + 2) ok = true;   /* claude-9a H1: undefined .left/.right kept ok false, so all 5 rounds always ran */
                if (ok) break;
            }
            /* v8.7.82: still tall at the minimum font: the box never covers the screen. It keeps a 24px gap above the Ramadan tip and the text is clamped to the lines that fit (the ellipsis shows it continues; the next wisdom is a few minutes away) */
            try {
                var rwEl = document.querySelector(".rw.is-on"), lim = maxH;
                if (free && rwEl && document.body.classList.contains("rw-on")) {
                    var hr = hb.getBoundingClientRect(), rr2 = rwEl.getBoundingClientRect();
                    if (rr2.top > hr.top) lim = Math.min(lim, Math.round((rr2.top - 24 - hr.top) / (hr.height / (hb.offsetHeight || 1) || 1)));
                }
                txt.style.display = ""; txt.style.webkitLineClamp = ""; txt.style.overflow = "";
                if (hb.offsetHeight > lim) {
                    var lh = parseFloat(window.getComputedStyle(txt).lineHeight) || fs * 1.6, pad = hb.offsetHeight - txt.offsetHeight, lines = Math.max(2, Math.floor((lim - pad) / lh));
                    txt.style.display = "-webkit-box"; txt.style.webkitBoxOrient = "vertical"; txt.style.webkitLineClamp = String(lines); txt.style.overflow = "hidden";
                }
            } catch (e2) {}
            /* still tall at the minimum font: the window stays tall inside its column; nothing is ever cut */
            if (lastFitH && hadithBox && hadithBox.parentNode) placeHadithUnderWisdom();   /* the hadith follows the wisdom after every fit */
        } catch (e) {}
    }
    /* the widgets next to it can change size (prayer card, tasks): look again every few seconds, only when they moved */
    /* claude-9a M5: the shared timer instead of a private interval (it already skips while hidden, like the check below did) */
    APL.timers.every("hekam-fit", 2500, function () {
        try {
            if (lastFitH && hadithBox && hadithBox.parentNode && !document.hidden) placeHadithUnderWisdom();
            if (!lastFit || !lastFit[0] || !lastFit[0].parentNode || document.hidden) return;
            var sig = hekamObstacles().map(function (o) { return [o.l, o.t, o.r, o.b].map(Math.round).join(","); }).join(";") + "|" + (global.innerWidth || 0);
            if (sig === obsSig) return;
            obsSig = sig;
            fitHekam(lastFit[0], lastFit[1], lastFit[2], lastFit[3]);
            if (lastFitH && hadithBox && hadithBox.parentNode) placeHadithUnderWisdom();
        } catch (e) {}
    });
    /* v8.9.118: the window/layout changed (Tizen resize, a mode switch): re-fit the wisdom and put the hadith back under it */
    global.addEventListener("resize", function () {
        try {
            if (lastFit && lastFit[0] && lastFit[0].parentNode) fitHekam(lastFit[0], lastFit[1], lastFit[2], lastFit[3]);
            if (lastFitH && hadithBox && hadithBox.parentNode) placeHadithUnderWisdom();
        } catch (e) {}
    });
    function rotateHekam() {
        /* day: the five-minute timer only looks for the change of day - the same pair all day, a new one after midnight */
        if (rotateMode() === "day") { if (dayRead()) return; hekamCur = null; hadithCur = null; }
        hekamPick();
        hadithPick();
        updateHekamWidget();
        if (hekamFullMode() || hkInFrame()) { lastSig = null; paint(); }
    }
    function armHekamWidget() {
        var ssActive = document.body.classList.contains("screensaver-active") || document.body.classList.contains("mihrab-active");
        var show2 = APL.sys && APL.sys.pref("prayerWidgetShow");
        if ((APL.sys && APL.sys.pref("hekamWidget") === true) || ssActive || (frameWide() && show2 !== "ayah" && show2 !== "tafsir")) {   /* the dome in the unified widget rotates the wisdom too - unless it shows the ayah/tafsir (claude-9a H2) */
            updateHekamWidget();
            if (APL.timers && APL.timers.cancel) APL.timers.cancel("hekamWidget");
            /* open: nothing on a timer - the pair changes when the Home Screen comes back (hekamOnHome) */
            if (rotateMode() !== "open" && APL.timers && APL.timers.every) APL.timers.every("hekamWidget", document.body.classList.contains("mihrab-active") ? 120000 : 300000, rotateHekam);   /* v8.7.69: the Living Mihrab changes the wisdom every 2 minutes */
        } else {
            if (APL.timers && APL.timers.cancel) APL.timers.cancel("hekamWidget");
            if (rows.hekam) { delete rows.hekam; lastSig = null; paint(); }
            if (hekamBox && hekamBox.parentNode) { hekamBox.parentNode.removeChild(hekamBox); hekamBox = null; }
        }
        updateHadithWidget();
    }

    function paint() {
        if (!box) return;
        var ids = Object.keys(rows).sort(function (a, b) { return rows[a].order - rows[b].order; });
        var wide = APL.sys.pref("prayerWidgetFull") === true && !!rows.prayer && !!rows.prayer.html && rows.prayer.html.indexOf("pw pw--") >= 0;
        var show = APL.sys.pref("prayerWidgetShow"), occ = wide ? (show === "ayah" ? ayahHtml() : show === "tafsir" ? tafHtml() : show === "hekam" ? hekamHtml() : "") : "";
        /* v1.2.96: nothing changed since the last paint (the usual case on the 15 s refresh): leave the DOM alone */
        /* v8.9.9: in the unified widget the dome IS the wisdom's home -
           it asks for the wisdom whether or not the separate floating widget is enabled (hkInFrame gated it on that pref) */
        var hk = (wide && !occ) ? hekamHtml() : "";   /* claude-9a H2: with the dome on ayah/tafsir this fetched and parsed 1.8 MB sections for a wisdom that is never shown */
        var dome = occ || hk, isl = wide ? islListHtml() : "", pers = wide ? persListHtml() : "";
        var sig = (wide ? "W" : "N") + dome + "\u0004" + isl + "\u0004" + pers + "\u0004" + (document.querySelector(".rw.is-on") ? "R" : "") + "\u0003" + ids.map(function (id) { return id + "\u0001" + rows[id].html; }).join("\u0002");
        if (sig === lastSig) return;
        lastSig = sig;
        try { var keepRw = box.querySelector(".rw"); if (keepRw) document.body.appendChild(keepRw); } catch (eK) {}   /* v8.9.8: the Ramadan / Eid card is rescued before the box is rebuilt */
        try { var keepSt = box.querySelector(".status"); if (keepSt) document.body.appendChild(keepSt); } catch (eS) {}   /* v8.9.86: belt and suspenders - the clock never dies with a box rebuild */
        box.innerHTML = "";
        try { if (wide && hekamBox && hekamBox.parentNode && !document.body.classList.contains("screensaver-active") && !document.body.classList.contains("mihrab-active")) { hekamBox.parentNode.removeChild(hekamBox); hekamBox = null; } } catch (eH) {}
        box.classList.toggle("statusx--wide", wide);
        try { document.body.classList.toggle("sx-unified", wide); } catch (eU) {}   /* v8.9.8: the clock card joins the one-surface widget */
        if (wide) {
            /* v8.9.9 (the dome look): the wisdom sits in the dome, the prayers are one strip, and one glass panel holds the clock, the tasks and the occasions.
               The Ramadan / Eid card takes the top corner (where the month calendar was in the mock-up); it is the only place that card shows. */
            var d, l, ln;
            if (dome) {
                d = document.createElement("div"); var dl = dome.replace(/<[^>]*>/g, "").length; d.className = "sx-dome " + (dl > 360 ? "sx-dome--xs" : dl > 250 ? "sx-dome--s" : dl > 150 ? "sx-dome--m" : "sx-dome--l");
                d.innerHTML = '<div class="sx-dome__cres">' + CRES_SVG + '</div><div class="sx-dome__in">' + dome + '</div>';
                box.appendChild(d);
                /* / main: long wisdom must fit inside the dome in every state - shrink until the whole text is inside (never clipped) */
                /* v8.9.89: the first fit ran before the box had a height or before the Quran font loaded, so the text showed at its full CSS size and shrank 350 ms later. It stays invisible until a real fit has run (or 500 ms at most), and it fits again once the fonts are in. */
                var domeIn = d.querySelector(".sx-dome__in"), domeShown = false;
                var showDome = function () { if (!domeShown) { domeShown = true; try { domeIn.style.visibility = ""; } catch (eV) {} } };
                try { domeIn.style.visibility = "hidden"; } catch (eH0) {}
                var fitDome = function () {
                    try {
                        var inn = d.querySelector(".sx-dome__in"), t = d.querySelector(".sx-ayah__t") || inn.firstChild; if (!inn || !t || !inn.clientHeight) return;
                        var fs = parseFloat(window.getComputedStyle(t).fontSize) || 24, n = 0;
                        /* v8.9.97: in tafsir mode the dome holds the ayah AND the tafsir side by side; only the first block was measured, so a long tafsir clipped at the top.
                           Now the tallest block decides, every text block shrinks together, and the floor is 22px (18px for the tafsir, which is the secondary text). */
                        var blocks = inn.querySelectorAll(".sx-ayah__t"), two = inn.children.length > 1, floor = 22, tall = function () { var m = 0, q; for (q = 0; q < inn.children.length; q++) m = Math.max(m, inn.children[q].offsetHeight); return m; };
                        while (inn.firstElementChild && tall() > inn.clientHeight && fs > (two ? 18 : floor) && n++ < 40) {
                            fs -= 1.5;
                            for (var bi = 0; bi < blocks.length; bi++) { blocks[bi].style.fontSize = (bi === 0 ? Math.max(fs, floor) : fs) + "px"; blocks[bi].style.lineHeight = "1.4"; }
                        }   /* floor 22px: below that it is unreadable on the TV; long text clips rather than shrinks to nothing */
                        showDome();
                    } catch (eF) { showDome(); }
                };
                fitDome();
                try { window.requestAnimationFrame(fitDome); } catch (eR) {}
                try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitDome); } catch (eFo) {}
                setTimeout(fitDome, 350); setTimeout(showDome, 500);
            }
            qaClock();
            var corner = document.createElement("div"); corner.className = "sx-corner";
            /* v8.9.9: during Ramadan/Eid the calendar leaves and the card takes its exact box.
               The calendar stays rendered (invisible) as the sizer, so the card gets the same footprint to the pixel; long text clips inside. */
            var rwOnNow = !!document.querySelector(".rw.is-on");
            if (rwOnNow) corner.className = "sx-corner sx-corner--rw";
            corner.innerHTML = rwOnNow ? calHtml() : ""; box.appendChild(corner);   /*: no calendar at all; the corner holds only the Ramadan / Eid wisdom (the hidden calendar is just the size template), empty otherwise */
            var strip = document.createElement("div"); strip.className = "sx-strip";
            l = makeLine("prayer"); if (l) strip.appendChild(l);
            box.appendChild(strip);
            /* v8.9.84: no separate countdown line - it lives inside the prayer strip itself,
               under the prayer times; the freed space above goes to a bigger dome */
            var cnt = document.createElement("div"); cnt.className = "sx-count"; cnt.id = "sxCount";
            cnt.innerHTML = '<span class="sx-count__nx"></span><span class="sx-count__dot" aria-hidden="true"></span><span class="sx-count__sn"></span>';
            strip.appendChild(cnt); updateCount(); armCount();
            var panel = document.createElement("div"); panel.className = "sx-panel";
            function cell(cls, title, ico, inner) {
                var c = document.createElement("div"); c.className = "sx-pc " + cls;
                c.innerHTML = (title ? '<div class="sx-pc__h">' + ico + '<span>' + title + '</span></div>' : "") + (inner || "");
                panel.appendChild(c); return c;
            }
            cell("sx-pc--isl", APL.enx("مناسبات إسلامية"), ICO_CRES, isl);
            cell("sx-pc--pers", APL.enx("مناسباتي"), ICO_STAR, pers);
            var tc = cell("sx-pc--tasks", "", "", ""); ln = makeLine("tasks"); if (ln) tc.appendChild(ln);
            var cc = cell("sx-pc--clock", "", "", ""); ln = makeLine("weather"); if (ln) cc.appendChild(ln);   /* v8.9.9: the weather stays in the wide panel */
            box.appendChild(panel);
            adoptRw();
            return;
        }
        ids.forEach(function (id) { var line = makeLine(id); if (line) box.appendChild(line); });
        /* v8.9.9: over the Quran player the clock sits inside the weather cell, right under the weather */
        qaClock();
    }
    var clockNode = null;   /* v8.9.86: the one clock element, remembered so a lost one can always be put back */
    function qaClock() {
        try {
            var stEl = document.querySelector(".status");
            if (stEl) clockNode = stEl;
            else if (clockNode) { document.body.appendChild(clockNode); stEl = clockNode; }   /* v8.9.86: the clock was detached by a box rebuild - bring it back to the page */
            if (!stEl) return;
            var qaOn = document.body.classList.contains("quran-audio-active");
            if (qaOn) {
                /* v8.9.85 / v8.9.86: the clock joins ONLY the visible listening-page bar.
                   Never park it in the hidden Home widget while the slot is not built yet: the next paint()
                   rebuilds the box with innerHTML="" and the clock element would be destroyed for good
                   (this is why the clock never showed on the real TV). */
                var wRow = document.querySelector(".qa-widget-slot .statusx__row--weather");
                if (wRow && (stEl.parentNode !== wRow || wRow.firstChild !== stEl)) wRow.insertBefore(stEl, wRow.firstChild);
            } else if (stEl.parentNode !== document.body) {
                document.body.appendChild(stEl);
            }
        } catch (e) {}
    }
    /* v8.9.9: the approved mock-up keeps a رزنامة (this month's calendar) in the corner.
       A live Ramadan/Eid card takes the corner over it (adoptRw runs after and replaces it). */
    function calHtml() {
        try {
            var now = new global.Date(), y = now.getFullYear(), mo = now.getMonth(), today = now.getDate(), g = null;
            try { g = APL.islamic && APL.islamic.gregorian ? APL.islamic.gregorian(now) : null; } catch (e) {}
            var title = g ? g.month + " " + APL.digits(String(g.year)) : APL.digits(String(mo + 1) + "/" + y);
            var start = (new global.Date(y, mo, 1).getDay() + 1) % 7, days = new global.Date(y, mo + 1, 0).getDate(), cells = "", i;
            for (i = 0; i < start; i++) cells += '<span class="sx-cal__d"></span>';
            for (i = 1; i <= days; i++) cells += '<span class="sx-cal__d' + (i === today ? " is-today" : "") + '">' + APL.digits(String(i)) + "</span>";
            return '<div class="sx-cal"><div class="sx-cal__t">' + APL.enx("رزنامة") + '</div><div class="sx-cal__m">' + title + '</div><div class="sx-cal__g">' + cells + "</div></div>";
        } catch (e) { return ""; }
    }
    /* v8.9.9: the approved countdown line, one full-width line with live seconds, both parts equally visible:
       "الصلاة التالية: المغرب 01:23:15 · منذ العشاء 00:10:29". */
    function updateCount() {
        var el = document.getElementById("sxCount");
        if (!el || !APL.prayer || !APL.prayer.countdown) return;
        var cd = APL.prayer.countdown(), t1 = "", t2 = "";
        if (cd.next) t1 = APL.t("Next prayer") + ": " + cd.next.name + " " + APL.prayer.durText(cd.next.ms);
        if (cd.prev) t2 = APL.t("Since {prayer}", { prayer: cd.prev.name }) + " " + APL.prayer.durText(cd.prev.ms);
        if (el.firstChild && el.firstChild.textContent !== t1) el.firstChild.textContent = t1;
        if (el.lastChild && el.lastChild.textContent !== t2) el.lastChild.textContent = t2;
    }
    /* claude-9a L15: the shared timer instead of a private interval (it already skips while hidden) */
    var cntArmed = false;
    function armCount() {
        if (cntArmed) return;
        cntArmed = true;
        APL.timers.every("sx-count", 1000, function () {
            if (!document.body.classList.contains("sx-unified")) return;
            updateCount();
        });
    }
    /* v8.9.9: small inline SVG marks for the panel titles (emoji do not render on the TV) */
    var CRES_SVG = '<svg viewBox="0 0 40 52" aria-hidden="true"><path d="M20 2A11 11 0 1 0 31 14A9 9 0 1 1 20 2Z" fill="currentColor"/><path d="M20 24V34M12 34H28L30 44H10Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    var ICO_CRES = '<svg class="sx-pc__i" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3a9 9 0 1 0 6 13A7.5 7.5 0 1 1 15 3Z" fill="currentColor"/><path d="M19 4l.8 1.8 1.9.2-1.4 1.3.4 1.9-1.7-1-1.7 1 .4-1.9L16.3 6l1.9-.2z" fill="currentColor"/></svg>';
    var ICO_STAR = '<svg class="sx-pc__i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.6 6.1 6.4.6-4.8 4.3 1.4 6.4L12 16l-5.6 3.4 1.4-6.4L3 8.7l6.4-.6z" fill="currentColor"/></svg>';
    /* v8.9.9: the two occasion columns of the panel: the next Islamic occasions and the next personal ones (name, and when) */
    function islListHtml() {
        var o = null, html = "";
        try { o = APL.islamic ? APL.islamic.occasions() : null; } catch (e) { o = null; }
        /* v8.9.9: while the Ramadan/Eid card is on, it already covers that period — never list the same occasion in the column too */
        var rwOn = !!document.querySelector(".rw.is-on");
        if (o && o.all) o.all.filter(function (st) { return st.ev && st.ev.key !== "white" && st.ev.key !== "monthu" && !(rwOn && (st.ev.key === "ramadan" || st.ev.key === "fitr" || st.ev.key === "adha")); }).slice(0, 3).forEach(function (st) {
            var when = st.kind === "today" ? APL.t("Today") : st.kind === "tonight" ? APL.t("Tonight") : st.kind === "soon" ? (st.exact ? "" : "\u2248 ") + APL.digits(String(st.dateText || "")) : APL.digits(String(st.left)) + " " + APL.t("days left");
            html += '<div class="sx-oc"><div class="sx-oc__n">' + esc(st.name) + '</div><div class="sx-oc__d">' + esc(when) + '</div></div>';
        });
        return html;
    }
    function persListHtml() {
        var n = []; try { n = APL.personal && APL.personal.list ? APL.personal.list(3) : []; } catch (e) { n = []; }
        if (!n.length) return '<div class="sx-oc sx-oc--empty"><div class="sx-oc__d">' + esc(APL.enx("مفيش مناسبات شخصية متسجّلة")) + '</div></div>';
        return n.map(function (x) {
            var when = x.days === 0 ? APL.enx("النهارده") : x.days === 1 ? APL.enx("بكرة") : (APL.lang === "ar" ? "باقي " + APL.digits(String(x.days)) + " يوم" : APL.digits(String(x.days)) + " " + APL.t("days"));
            return '<div class="sx-oc"><div class="sx-oc__n">' + esc(x.name) + '</div><div class="sx-oc__d">' + esc(when) + '</div></div>';
        }).join("");
    }
    /* v8.9.8: the unified widget holds the Ramadan / Eid card as one of its layers (only while it is on); outside the wide widget the card goes back to its own place */
    function frameWide() {
        return APL.sys.pref("prayerWidgetFull") === true && !!rows.prayer && !!rows.prayer.html && rows.prayer.html.indexOf("pw pw--") >= 0;
    }
    function hkInFrame() {
        return APL.sys.pref("prayerWidgetFull") === true && APL.sys.pref("hekamWidget") === true && APL.sys.pref("prayerWidgetShow") !== "hekam";
    }
    function adoptRw() {
        try {
            if (!box || !box.classList.contains("statusx--wide") || box.classList.contains("statusx--qa")) return;
            var rw = document.querySelector(".rw");
            var corner = box.querySelector(".sx-corner");
            if (!rw || !corner || rw.parentNode === corner) return;
            corner.appendChild(rw);
            rw.style.top = ""; rw.style.left = ""; rw.style.right = ""; rw.style.width = ""; rw.style.height = "";
            rw.classList.remove("rw--short"); rw.classList.remove("rw--tiny");   /* those belong to the floating placement, not the corner box */
        } catch (e) {}
    }

    /* html: a string, or null to hide the line. order: 0 = first (top). */
    function set(id, html, order) {
        build();
        rows[id] = { html: html, order: order === undefined ? 10 : order };
        paint();
    }

    APL.sys.onPref("prayerWidgetFull", function () { lastSig = null; paint(); });
    APL.sys.onPref("prayerWidgetShow", function () { lastSig = null; paint(); if (hekamFullMode() && !hekamCache) loadHekam(); });
    APL.sys.onPref("hekamWidget", function () { armHekamWidget(); });
    APL.sys.onPref("hekamWidgetMode", function () { armHekamWidget(); });
    APL.sys.onPref("hekamRotate", function () { armHekamWidget(); });
    APL.sys.onPref("hekamPos", function () { updateHekamWidget(); });
    APL.sys.onPref("hekamScale", function () { updateHekamWidget(); });
    APL.sys.onPref("hekamColor", function () { updateHekamWidget(); });
    APL.sys.onPref("uiTextColor", function () { updateHekamWidget(); });
    APL.hekamRefresh = function () { updateHekamWidget(); };
    APL.sys.onPref("personalRemindDays", function () {});
    APL.updateHekam = updateHekamWidget;
    APL.hekamOnHome = hekamOnHome;
    APL.armHekam = armHekamWidget;
    APL.hekamRepaint = function () { try { updateHekamWidget(); } catch (e) {} };
    APL.hekamRefit = function () { try { if (lastFit && lastFit[0] && lastFit[0].parentNode) fitHekam(lastFit[0], lastFit[1], lastFit[2], lastFit[3]); } catch (e) {} };   /* v8.7.40: the Ramadan widget moved the wisdom widget */
    /* v8.7.14: the full-screen prayer widget (the same prayer / weather / tasks row and the occasions strip as the Home Screen
       "full view"), built as a loose element for the Quran listening page. Independent of the Home option; null if the prayer times are not ready. */
    function wideNode() {
        try {
            var pr = rows.prayer && rows.prayer.html;
            if (!pr || pr.indexOf("pw pw--") < 0) {
                pr = APL.prayer && APL.prayer.widgetHtml ? APL.prayer.widgetHtml({ variant: "home" }) : "";
                if (!pr) return null;
            }
            var node = document.createElement("div"), top = document.createElement("div"), saved = rows.prayer, tmp = { html: pr, order: 20 }, l;
            node.className = "statusx statusx--wide statusx--qa";
            top.className = "sx-top";
            rows.prayer = tmp;
            try {
                ["prayer", "weather", "tasks"].forEach(function (id) { l = makeLine(id); if (l) { l.style.cursor = "default"; top.appendChild(l); } });
                /* v8.9.85: the listening-page bar also carries the next Islamic occasions and his own occasions */
                var occCell = function (cls, title, inner) {
                    var r = document.createElement("div");
                    r.className = "statusx__row statusx__row--" + cls;
                    r.innerHTML = '<div class="qa-occ"><div class="qa-occ__h">' + esc(title) + '</div>' + inner + '</div>';
                    return r;
                };
                var wRowEl = top.querySelector(".statusx__row--weather");
                var islH = islListHtml(); if (islH) top.insertBefore(occCell("occ", APL.enx("مناسبات إسلامية"), islH), wRowEl);
                top.insertBefore(occCell("pers", APL.enx("مناسباتي"), persListHtml()), wRowEl);
            }
            finally { if (saved) rows.prayer = saved; else delete rows.prayer; }
            node.appendChild(top);
            var occ = ""; try { occ = occasionsHtml(); } catch (eOc) {}
            if (occ) { var strip = document.createElement("div"); strip.className = "sx-occ"; strip.innerHTML = occ; node.appendChild(strip); }
            return node;
        } catch (e) { return null; }
    }
    APL.homeStatus = { set: set, wideNode: wideNode, qaClock: qaClock, adopt: function () { if (box && box.classList.contains("statusx--wide")) { lastSig = null; paint(); } }, clear: function (id) { if (rows[id]) { delete rows[id]; paint(); } } };

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { build(); armHekamWidget(); });
    else { build(); armHekamWidget(); }
})(window);
