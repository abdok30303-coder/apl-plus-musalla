/* ============================================================
   data-usage.js - how much internet data the LAUNCHER used (v8.7.70)

   What this can and cannot know on a Tizen 6.5 web app:
   - MEASURED: the data the launcher itself requests with XMLHttpRequest / fetch
     (prayer times, weather, updates, other data). The size is the Content-Length
     the server sent (the bytes on the wire) or, when the server hides it, the size
     of the body we received. Headers and TLS add a few percent that are not counted.
   - ESTIMATED: pictures (the browser reports their size only for same-site files, so
     a remote picture counts as an average size), and the radio and Quran audio, which
     play through the TV's native player or an audio element that gives no byte counter:
     the playing time times an assumed bitrate.
   - NOT KNOWN to the web app itself: everything outside the launcher (YouTube, Netflix
     and the other apps, the TV's own updates). Tizen's web API has no data-usage counter.
   - WHOLE TV, only when the root service (Vetro, through APL.sys.exec) answers: the
     network interface counters in /proc/net/dev are read every 15 minutes and the
     difference is added to the day. Those are real byte counts for the whole screen
     (all apps, download and upload, also the home network), but a reboot resets them,
     so the bytes between the last reading and a reboot are lost. Without Vetro this part
     is simply not shown and the launcher-only numbers stay.
   Nothing leaves the TV. Totals are kept per day for 62 days in localStorage.
   ============================================================ */
(function (global) {
    "use strict";
    function LT(v, a, b) { return APL.lang === "ar" ? v[a] : TX(v[b]); }
    function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */
    var APL = global.APL = global.APL || {};
    var KEY = "apl.dataUsage.v1";
    var KEEP_DAYS = 62;
    var RADIO_KBPS = 128;          /* assumed: stations are mostly 64 to 128 kbps MP3, so this can be up to 2x too high */
    var QURAN_KBPS = 128;          /* assumed: the per-ayah recitation files are 32 to 128 kbps */
    var IMG_GUESS = 150 * 1024;    /* assumed size of a remote picture whose real size the browser hides */
    var TICK_MS = 5000;
    var SRC = ["radio", "quran", "images", "updates", "data"];
    var NAMES = {
        radio: ["الراديو", "Radio"],
        quran: ["استماع القرآن", "Quran audio"],
        images: ["الصور والخلفيات", "Pictures and wallpapers"],
        updates: ["التحديثات", "Updates"],
        data: ["بيانات أخرى (مواقيت وطقس)", "Other data (prayer times, weather)"]
    };
    /* measured sources are exact payload sizes; the others are estimates */
    var EST = { radio: true, quran: true, images: true, updates: false, data: false };

    var store = null, dirty = false;

    function dayKey(d) {
        d = d || new Date();
        return d.getFullYear() + "-" + (d.getMonth() < 9 ? "0" : "") + (d.getMonth() + 1) + "-" + (d.getDate() < 10 ? "0" : "") + d.getDate();
    }
    function load() {
        if (store) return store;
        try { store = JSON.parse(global.localStorage.getItem(KEY) || "null"); } catch (e) { store = null; }
        if (!store || typeof store !== "object" || !store.days) store = { since: dayKey(), days: {} };
        return store;
    }
    function prune() {
        var s = load(), keys = Object.keys(s.days).sort(), i;
        for (i = 0; i < keys.length - KEEP_DAYS; i++) delete s.days[keys[i]];
    }
    function save() {
        if (!dirty) return;
        try { prune(); global.localStorage.setItem(KEY, JSON.stringify(store)); dirty = false; } catch (e) {}
    }
    function add(src, bytes) {
        bytes = Math.round(Number(bytes) || 0);
        if (bytes <= 0 || SRC.indexOf(src) < 0) return;
        var s = load(), k = dayKey();
        if (!s.days[k]) s.days[k] = {};
        s.days[k][src] = (s.days[k][src] || 0) + bytes;
        dirty = true;
    }

    /* ---------- measured: XMLHttpRequest and fetch ---------- */
    /* cgn-21: a prefix match treated https://example.com.evil.test/... as same-origin (its bytes vanished from the
       stats), and protocol-relative //host/... URLs were skipped entirely. Compare the real boundary after the origin. */
    function isRemote(url) {
        var u = String(url || ""), o;
        if (/^\/\//.test(u)) { try { u = String(global.location.protocol || "https:") + u; } catch (e0) { u = "https:" + u; } }
        if (!/^https?:\/\//i.test(u)) return false;
        try { o = String(global.location.origin || ""); } catch (e1) { o = ""; }
        if (!o || o === "null" || u.indexOf(o) !== 0) return true;
        var next = u.charAt(o.length);
        return next !== "" && next !== "/" && next !== "?" && next !== "#";
    }
    function classify(url) {
        var u = String(url || "");
        if (/github|githubusercontent|apl-plus-musalla|\/releases\//i.test(u)) return "updates";
        /* v8.7.98: the ayah look-ahead prefetch in quran-audio.js (preloadAhead) is a plain XHR, so its bytes
           landed in "data". everyayah.com is the default reciter CDN; the SSSAAA.mp3 pattern also covers a custom
           base with the same naming. Any other naming still falls through to "data", unchanged. */
        if (/everyayah|\/\d{6}\.mp3(?:[?#]|$)/i.test(u)) return "quran";
        return "data";
    }
    function bodyBytes(x) {
        try {
            var t = x.responseType;
            if (t === "arraybuffer") return x.response ? x.response.byteLength : 0;
            if (t === "blob") return x.response ? x.response.size : 0;
            if (t === "json") return x.response ? unescape(encodeURIComponent(JSON.stringify(x.response))).length : 0;
            if (t === "" || t === "text") return x.responseText ? unescape(encodeURIComponent(x.responseText)).length : 0;
        } catch (e) {}
        return 0;
    }
    if (global.XMLHttpRequest && global.XMLHttpRequest.prototype && !global.XMLHttpRequest.prototype.__aplUsage) {
        var xp = global.XMLHttpRequest.prototype, origOpen = xp.open;
        xp.__aplUsage = true;
        xp.open = function (method, url) {
            var self = this;
            try {
                self.__aplUrl = String(url || "");
                if (!self.__aplHooked) {
                    self.__aplHooked = true;
                    self.addEventListener("loadend", function () {
                        try {
                            if (!isRemote(self.__aplUrl) || self.status < 200) return;
                            var cl = Number(self.getResponseHeader("Content-Length"));
                            add(classify(self.__aplUrl), cl > 0 ? cl : bodyBytes(self));
                        } catch (e) {}
                    });
                }
            } catch (e1) {}
            return origOpen.apply(self, arguments);
        };
    }
    if (typeof global.fetch === "function" && !global.fetch.__aplUsage) {
        var origFetch = global.fetch;
        var wrapped = function (input, init) {
            var url = (input && input.url) || String(input || "");
            var p = origFetch.apply(global, arguments);
            try {
                if (isRemote(url) && p && p.then) {
                    p.then(function (res) {
                        try {
                            var ct = String(res.headers.get("content-type") || ""), cl = Number(res.headers.get("content-length"));
                            if (/^(audio|video)\//i.test(ct)) return;
                            if (cl > 0) { add(classify(url), cl); return; }
                            res.clone().blob().then(function (b) { add(classify(url), b.size); }, function () {});
                        } catch (e) {}
                    }, function () {});
                }
            } catch (e2) {}
            return p;
        };
        wrapped.__aplUsage = true;
        global.fetch = wrapped;
    }

    /* ---------- estimated: pictures (Resource Timing) ---------- */
    try {
        if (global.PerformanceObserver) {
            var po = new global.PerformanceObserver(function (list) {
                var es = list.getEntries(), i, e, b;
                for (i = 0; i < es.length; i++) {
                    e = es[i];
                    if (e.initiatorType !== "img" && e.initiatorType !== "css") continue;
                    if (!isRemote(e.name)) continue;
                    b = e.transferSize || e.encodedBodySize || 0;
                    if (b <= 0 && e.duration >= 40) b = IMG_GUESS;      /* a quick one was most likely the cache */
                    add("images", b);
                }
            });
            po.observe({ entryTypes: ["resource"] });
            if (global.performance && global.performance.setResourceTimingBufferSize) global.performance.setResourceTimingBufferSize(500);
        }
    } catch (ePo) {}

    /* ---------- estimated: radio and Quran audio, playing time x bitrate ---------- */
    function online() { return global.navigator.onLine !== false; }
    function tick() {
        try {
            if (online()) {
                if (APL.radio && APL.radio.isPlaying && APL.radio.isPlaying()) add("radio", TICK_MS / 1000 * RADIO_KBPS * 125);
                if (APL.quranAudio && APL.quranAudio.isPlaying && APL.quranAudio.isPlaying()) {
                    /* v8.7.98: while ayahs play from the Web Audio chain the <audio> element does not re-fetch them, and the
                       preload XHR (now classified as quran) is their only real download: adding this estimate too would count
                       the same bytes twice. Off the chain the element still fetches the URL itself, so the estimate stays. */
                    var chained = false;
                    try { chained = !!(APL.quranAudio.preloadInfo && APL.quranAudio.preloadInfo().chained); } catch (eC) {}
                    if (!chained) add("quran", TICK_MS / 1000 * QURAN_KBPS * 125);
                }
            }
        } catch (e) {}
        save();
    }
    global.setInterval(tick, TICK_MS);
    try { global.addEventListener("pagehide", function () { dirty = true; save(); }); } catch (eP) {}
    try { document.addEventListener("visibilitychange", function () { if (document.hidden) save(); }); } catch (eV) {}

    /* ---------- whole TV through the root service (when it answers) ---------- */
    var TV_EVERY_MS = 15 * 60 * 1000, tvBackoffUntil = 0, tvBusy = false;
    function tvStore() {
        var s = load();
        if (!s.tv) s.tv = { last: null, days: {} };
        return s.tv;
    }
    function parseNetDev(out) {
        var rx = 0, tx = 0, up = 0, lines = String(out || "").split("\n"), i, m, a, name;
        for (i = 0; i < lines.length; i++) {
            m = /^UP=(\d+)/.exec(lines[i]);
            if (m) { up = parseInt(m[1], 10); continue; }
            m = /^\s*([A-Za-z0-9_.\-]+):\s*(.*)$/.exec(lines[i]);
            if (!m) continue;
            name = m[1];
            if (name === "lo" || /^(dummy|sit|tunl|ip6tnl|ip6gre|bond|ifb|p2p|docker|veth)/.test(name)) continue;
            a = m[2].split(/\s+/);
            if (a.length < 9) continue;
            rx += parseFloat(a[0]) || 0;
            tx += parseFloat(a[8]) || 0;
        }
        return { rx: rx, tx: tx, up: up };
    }
    function sampleTv(force) {
        var now = Date.now();
        if (!(APL.sys && typeof APL.sys.exec === "function") || tvBusy || (!force && now < tvBackoffUntil)) return Promise.resolve(false);
        if (APL.sys.noVetro && APL.sys.noVetro()) return Promise.resolve(false);
        tvBusy = true;
        return APL.sys.exec("echo UP=$(cut -d. -f1 /proc/uptime); cat /proc/net/dev").then(function (r) {
            tvBusy = false;
            var c = parseNetDev(r && r.output);
            if (!(c.rx + c.tx > 0)) { tvBackoffUntil = Date.now() + 3600000; return false; }
            var t = tvStore(), k = dayKey(), d, dr, dt;
            if (t.last && c.up >= t.last.up && c.rx >= t.last.rx && c.tx >= t.last.tx) { dr = c.rx - t.last.rx; dt = c.tx - t.last.tx; }
            else { dr = t.last ? c.rx : 0; dt = t.last ? c.tx : 0; }      /* first reading: no baseline yet; after a reboot: the counters started again from 0 */
            t.last = { rx: c.rx, tx: c.tx, up: c.up };
            if (!t.days[k]) t.days[k] = [0, 0];
            t.days[k][0] += Math.round(dr); t.days[k][1] += Math.round(dt);
            t.on = true; t.at = Date.now(); dirty = true; save();
            tvBackoffUntil = Date.now() + TV_EVERY_MS;
            return true;
        }, function () {
            tvBusy = false;
            tvBackoffUntil = Date.now() + 3600000;
            return false;
        });
    }
    global.setTimeout(function () { sampleTv(false); }, 60000);
    global.setInterval(function () { sampleTv(false); }, TV_EVERY_MS);

    /* ---------- totals ---------- */
    function total(fromKey, toKey) {
        var s = load(), out = { all: 0, by: {}, tv: null }, k, i, v, t = s.tv;
        for (i = 0; i < SRC.length; i++) out.by[SRC[i]] = 0;
        for (k in s.days) {
            if (k < fromKey || k > toKey) continue;
            for (i = 0; i < SRC.length; i++) { v = s.days[k][SRC[i]] || 0; out.by[SRC[i]] += v; out.all += v; }
        }
        if (t && t.on) {
            out.tv = { rx: 0, tx: 0 };
            for (k in t.days) { if (k >= fromKey && k <= toKey) { out.tv.rx += t.days[k][0]; out.tv.tx += t.days[k][1]; } }
        }
        return out;
    }
    /* v8.9.108 (review §17 class): days back are calendar days, not 6*24h of milliseconds. Subtracting fixed
       hours across a daylight-saving change lands on 23:00 of the day before and the window gains or loses a day. */
    function back(now, days) { return dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, 12, 0, 0)); }
    function range(view) {
        var now = new Date(), today = dayKey(now), ago = back(now, 6);
        /* v8.8.3: "month" is the last 30 days rolling, not the calendar month (user request) */
        var ago30 = back(now, 29);
        return view === "day" ? [today, today] : (view === "month" ? [ago30, today] : [ago, today]);
    }
    function summary(view) {
        var r = range(view || "week");
        return total(r[0], r[1]);
    }
    function fmt(b) {
        var n, t;
        function trim(x) { return String(x).replace(/\.0+$/, ""); }
        if (b < 1024 * 1024) { n = Math.max(0, Math.round(b / 1024)); t = n + " KB"; if (APL.lang === "ar") t = n + " ك.ب"; }
        else if (b < 1024 * 1024 * 1024) { n = trim((b / 1048576).toFixed(b < 10485760 ? 1 : 0)); t = n + " MB"; if (APL.lang === "ar") t = n + " م.ب"; }
        else { n = trim((b / 1073741824).toFixed(b < 10737418240 ? 1 : 0)); t = n + " GB"; if (APL.lang === "ar") t = n + " ج.ب"; }
        return APL.digits ? APL.digits(t) : t;
    }
    /* root mode is on only when the counters were really read in the last 36 hours */
    function rootOn() {
        var t = load().tv;
        return !!(t && t.on && t.at && Date.now() - t.at < 36 * 3600000);
    }
    function figure(view) {
        var t = summary(view);
        return rootOn() && t.tv ? t.tv.rx + t.tv.tx : t.all;
    }
    /* one line for the hint under the Radio button: which mode, then today / 7 days / month */
    function hintText() {
        sampleTv(false);
        var ar = APL.lang === "ar", root = rootOn();
        var mode = root ? (ar ? "كل تطبيقات التلفزيون" : TX("all TV apps")) : (ar ? "اللانشر فقط" : TX("launcher only"));
        return (ar ? "إجمالي الإنترنت (" : TX("Internet total (")) + mode + (ar ? "): اليوم " : TX("): today ")) + fmt(figure("day")) +
            (ar ? " · الأسبوع " : TX(" · week ")) + fmt(figure("week")) + (ar ? " · ٣٠ يوم " : TX(" · 30 days ")) + fmt(figure("month"));
    }
    /* v8.7.70: the one line at the bottom of the page: the launcher's own use over the last 7 days */
    function weekLine() {
        var ar = APL.lang === "ar";
        return (ar ? "استهلاك اللانشر من الإنترنت هذا الأسبوع (آخر ٧ أيام): " : TX("Launcher internet use, last 7 days: ")) + fmt(summary("week").all);
    }
    var VIEWS = ["day", "week", "month"];
    var VIEW_NAME = { day: ["اليوم", "Today"], week: ["آخر ٧ أيام", "Last 7 days"], month: ["آخر ٣٠ يوم", "Last 30 days"] };
    function getView() {
        var v = "";
        try { v = global.localStorage.getItem("apl.dataUsage.view") || ""; } catch (e) {}
        return VIEWS.indexOf(v) >= 0 ? v : "week";
    }
    function setView(v) { try { global.localStorage.setItem("apl.dataUsage.view", v); } catch (e) {} }
    function text(view) {
        var ar = APL.lang === "ar", t = summary(view), lines = [], i, name;
        var vs = ["month", "week", "day"], vn = ar ? ["آخر ٣٠ يوم", "الأسبوع (آخر ٧ أيام)", "اليوم"] : ["Last 30 days", "Week (last 7 days)", "Today"], q;
        lines.push((ar ? "الإجمالي (" : TX("Total (")) + (rootOn() ? (ar ? "كل تطبيقات التلفزيون" : TX("all TV apps")) : (ar ? "اللانشر فقط" : TX("launcher only"))) + "):");
        for (q = 0; q < 3; q++) lines.push("   " + vn[q] + ": " + fmt(figure(vs[q])));
        lines.push("");
        lines.push((ar ? "التفاصيل: " : TX("Details: ")) + LT(VIEW_NAME[view], 0, 1));
        if (t.tv) {
            lines.push((ar ? "التلفزيون كله (فعلي، عبر خدمة الروت): " : TX("Whole TV (measured through the root service): ")) + fmt(t.tv.rx + t.tv.tx));
            lines.push("   " + (ar ? "تنزيل: " : TX("Download: ")) + fmt(t.tv.rx) + "   " + (ar ? "رفع: " : TX("Upload: ")) + fmt(t.tv.tx));
            lines.push("");
        }
        lines.push((ar ? "اللانشر وحده: " : TX("The launcher alone: ")) + fmt(t.all));
        for (i = 0; i < SRC.length; i++) {
            if (!t.by[SRC[i]]) continue;
            name = NAMES[SRC[i]][ar ? 0 : 1];
            lines.push("   " + name + ": " + (EST[SRC[i]] ? "~" : "") + fmt(t.by[SRC[i]]));
        }
        lines.push("");
        lines.push(ar
            ? (t.tv ? "رقم التلفزيون كله عدّاد حقيقي للشبكة (كل التطبيقات وتحديثات اللانشر، ويشمل الشبكة المنزلية)، لكنه يبدأ من أول تشغيل القياس ويتصفّر مع إعادة تشغيل الشاشة. " : "قياس التلفزيون كله يحتاج خدمة الروت (Vetro) وهي غير متاحة الآن، فيظهر استهلاك اللانشر وحده. ") + "الأرقام مع ~ تقديرية (الراديو والقرآن حسب مدة التشغيل ومعدل بث مفترض، والصور بمتوسط حجم). الباقي أحجام فعلية دون الترويسات."
            : (t.tv ? "The whole-TV figure is the network's own byte counter (all apps, launcher updates included, and it includes the home network). It starts when measuring began and a TV restart resets it. " : "Measuring the whole TV needs the root service (Vetro), which is not answering now, so only the launcher's own use is shown. ") + "Figures with ~ are estimates (radio and Quran by playing time at an assumed bitrate, pictures by an average size). The rest are real sizes, without headers.");
        return lines.join("\n");
    }
    /* v8.7.71: the Internet panel is its own page now (one overlay that updates in place), not an alert that closed and
       reopened on every choice (that flicker and the focus jump were the glitch). Three big figures (month, last 7 days,
       today) that are also the choices, the details of the chosen one, the note, then Reset and Close. */
    var dp = null;
    function dEl(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function dRow(list, label, value, cls) {
        var r = dEl("div", "dpanel__row" + (cls ? " " + cls : ""));
        r.appendChild(dEl("span", "dpanel__rl", label)); r.appendChild(dEl("span", "dpanel__rv", APL.lang === "ar" ? "\u200F" + value : value));
        list.appendChild(r);
    }
    function dFill() {
        var ar = APL.lang === "ar", view = dp.view, t = summary(view), i, name, vs = ["month", "week", "day"], q;
        var names = ar ? ["آخر ٣٠ يوم", "آخر ٧ أيام", "اليوم"] : ["Last 30 days", "Last 7 days", "Today"];
        dp.title.textContent = ar ? "استهلاك الإنترنت" : TX("Internet data used");
        dp.mode.textContent = rootOn() ? (ar ? "كل تطبيقات التلفزيون (قياس فعلي)" : TX("All TV apps (measured)")) : (ar ? "اللانشر فقط" : TX("Launcher only"));
        for (q = 0; q < 3; q++) {
            dp.cardL[q].textContent = names[q];
            dp.cardV[q].textContent = (ar ? "\u200F" : "") + fmt(figure(vs[q]));
            dp.cards[q].classList.toggle("is-sel", vs[q] === view);
        }
        dp.head.textContent = (ar ? "التفاصيل · " : TX("Details · ")) + names[vs.indexOf(view)];
        dp.list.innerHTML = "";
        dp.check.textContent = ar ? "فحص لكل تطبيق" : TX("Check per app");
        if (dp.probe !== null) {
            dp.head.textContent = ar ? "فحص عدّ الإنترنت لكل تطبيق (قراءة فقط)" : TX("Per-app internet check (read-only)");
            dp.list.appendChild(dEl("div", "dpanel__probe", dp.probe));
            dp.note.textContent = "";
            dp.reset.textContent = dp.armed ? (ar ? "اضغط OK مرة أخرى للتصفير" : TX("Press OK again to reset")) : (ar ? "تصفير العدّاد" : TX("Reset the counter"));
            dp.close.textContent = ar ? "إغلاق" : TX("Close");
            return;
        }
        if (t.tv) {
            dRow(dp.list, ar ? "التلفزيون كله" : TX("Whole TV"), fmt(t.tv.rx + t.tv.tx), "is-strong");
            dRow(dp.list, ar ? "تنزيل" : TX("Download"), fmt(t.tv.rx), "is-sub");
            dRow(dp.list, ar ? "رفع" : TX("Upload"), fmt(t.tv.tx), "is-sub");
        }
        dRow(dp.list, ar ? "اللانشر وحده" : TX("The launcher alone"), fmt(t.all), "is-strong");
        for (i = 0; i < SRC.length; i++) {
            if (!t.by[SRC[i]]) continue;
            name = NAMES[SRC[i]][ar ? 0 : 1];
            dRow(dp.list, name, (EST[SRC[i]] ? "~" : "") + fmt(t.by[SRC[i]]), "is-sub");
        }
        dp.note.textContent = ar
            ? (t.tv ? "رقم التلفزيون كله عدّاد حقيقي للشبكة ويتصفّر مع إعادة تشغيل الشاشة. " : "قياس التلفزيون كله يحتاج خدمة الروت (Vetro) وهي غير متاحة الآن. ") + "الأرقام مع ~ تقديرية (الراديو والقرآن حسب مدة التشغيل، والصور بمتوسط حجم)."
            : (t.tv ? "The whole-TV figure is the network's own byte counter and a TV restart resets it. " : "Measuring the whole TV needs the root service (Vetro), which is not answering now. ") + "Figures with ~ are estimates (radio and Quran by playing time, pictures by an average size).";
        dp.reset.textContent = dp.armed ? (ar ? "اضغط OK مرة أخرى للتصفير" : TX("Press OK again to reset")) : (ar ? "تصفير العدّاد" : TX("Reset the counter"));
        dp.close.textContent = ar ? "إغلاق" : TX("Close");
    }
    function dClose() {
        if (!dp || !dp.open) return;
        dp.open = false; dp.armed = false; dp.gen = (dp.gen || 0) + 1;
        dp.root.classList.remove("is-open");
        APL.popNav(dp.nav);
    }
    function dBuild() {
        var root = dEl("div", "dpanel"), box = dEl("div", "dpanel__box"), top = dEl("div", "dpanel__top"), cards = dEl("div", "dpanel__cards"), q, c, foot = dEl("div", "dpanel__foot");
        dp = { root: root, view: "week", open: false, armed: false, probe: null, cards: [], cardL: [], cardV: [] };
        dp.title = dEl("h2", "dpanel__title"); dp.mode = dEl("div", "dpanel__mode");
        top.appendChild(dp.title); top.appendChild(dp.mode); box.appendChild(top);
        for (q = 0; q < 3; q++) {
            c = dEl("div", "dpanel__card"); dp.cardL[q] = dEl("div", "dpanel__cl"); dp.cardV[q] = dEl("div", "dpanel__cv");
            c.appendChild(dp.cardL[q]); c.appendChild(dp.cardV[q]); cards.appendChild(c); dp.cards.push(c);
        }
        box.appendChild(cards);
        dp.head = dEl("div", "dpanel__head"); dp.list = dEl("div", "dpanel__list"); dp.note = dEl("div", "dpanel__note");
        box.appendChild(dp.head); box.appendChild(dp.list); box.appendChild(dp.note);
        dp.check = dEl("div", "dpanel__btn"); dp.reset = dEl("div", "dpanel__btn is-destructive"); dp.close = dEl("div", "dpanel__btn");
        foot.appendChild(dp.check); foot.appendChild(dp.reset); foot.appendChild(dp.close); box.appendChild(foot);
        root.appendChild(box); document.body.appendChild(root);
        dp.nav = new APL.Nav({
            rows: true,
            onFocus: function (i) { if (dp.armed && i !== 4) { dp.armed = false; dFill(); } },
            onSelect: function (i) {
                var vs = ["month", "week", "day"];
                if (i < 3) { dp.view = vs[i]; setView(dp.view); dp.probe = null; dFill(); return; }
                if (i === 3) {
                    dp.probe = APL.lang === "ar" ? "جاري الفحص..." : TX("Checking..."); dFill();
                    var gen = (dp.gen = (dp.gen || 0) + 1);      /* cgn-22 #3: an old probe must not overwrite a panel that was closed and reopened */
                    probeRun().then(function (t) { if (dp.open && dp.gen === gen) { dp.probe = t; dFill(); } });
                    return;
                }
                if (i === 4) {
                    if (!dp.armed) { dp.armed = true; dFill(); return; }
                    store = { since: dayKey(), days: {} }; dirty = true; save(); dp.armed = false; dFill(); return;
                }
                dClose();
            },
            onBack: dClose
        });
    }
    function panel(focus) {
        var ar = APL.lang === "ar";
        if (typeof APL.Nav !== "function" || typeof APL.pushNav !== "function") return;
        function show() {
            if (!dp) dBuild();
            if (dp.open) { dFill(); return; }
            dp.view = getView(); dp.armed = false; dp.probe = null; dp.open = true;
            dFill();
            dp.root.classList.add("is-open");
            dp.nav.setTiles(dp.cards.concat([dp.check, dp.reset, dp.close]));
            dp.nav.focus(typeof focus === "number" && focus >= 0 && focus < 5 && focus !== 0 ? focus : ({ month: 0, week: 1, day: 2 })[dp.view]);
            APL.pushNav(dp.nav);
        }
        sampleTv(true).then(show, show);
    }
    /* v8.7.71: read-only check of which per-app counting sources exist on this TV (through Vetro). It changes nothing and only
       reports what is there; it does not count anything per app. */
    var PROBE_CMD = "echo '@@uname'; uname -r 2>&1 | head -1; echo '@@id'; id 2>&1 | head -1; " +
        "echo '@@qtaguid'; ls /proc/net/xt_qtaguid 2>&1 | head -3; " +
        "echo '@@owner'; grep -i owner /proc/net/ip_tables_matches 2>&1 | head -2; " +
        "echo '@@tools'; which iptables ip6tables nft ss netstat 2>&1 | head -6; " +
        "echo '@@cfg'; (zcat /proc/config.gz 2>/dev/null | grep -E '^CONFIG_(NETFILTER_XT_MATCH_OWNER|CGROUP_NET_CLASSID|CGROUP_BPF|BPF_SYSCALL|NETFILTER_XT_MATCH_CGROUP)=' | head -6); " +
        "echo '@@ss'; ss -tin 2>&1 | head -6; " +
        "echo '@@end'";
    function probeParse(out) {
        var sec = {}, cur = "", lines = String(out || "").split("\n"), i, m;
        for (i = 0; i < lines.length; i++) {
            m = /^@@(\w+)/.exec(lines[i]);
            if (m) { cur = m[1]; sec[cur] = []; continue; }
            if (cur && lines[i].replace(/\s+/g, "")) sec[cur].push(lines[i]);
        }
        function txt(k) { return (sec[k] || []).join("\n"); }
        var bad = /no such file|not found|cannot|can't|permission denied|not permitted/i;
        var r = {
            kernel: (sec.uname || [""])[0], who: ((/uid=\d+(\([^)]*\))?\s+gid=\d+(\([^)]*\))?/.exec((sec.id || [""])[0]) || [""])[0]),
            qtaguid: !!(sec.qtaguid && sec.qtaguid.length && !bad.test(txt("qtaguid"))),
            owner: /owner/i.test(txt("owner")),
            iptables: /iptables/.test(txt("tools")),
            ss: /\/ss\b/.test(txt("tools")),
            ssBytes: /bytes_(received|acked|sent)/.test(txt("ss")),
            ssWorks: !!(sec.ss && sec.ss.length > 1 && !bad.test(txt("ss"))),
            classid: /CGROUP_NET_CLASSID=y/.test(txt("cfg")),
            bpf: /CGROUP_BPF=y/.test(txt("cfg")) && /BPF_SYSCALL=y/.test(txt("cfg")),
            ownerCfg: /MATCH_OWNER=[ym]/.test(txt("cfg")),
            cfgSeen: (sec.cfg || []).length > 0
        };
        return r;
    }
    function probeText(r) {
        var ar = APL.lang === "ar", L = [], yes = ar ? "موجود" : TX("found"), no = ar ? "غير موجود" : TX("not found"), good = [];
        function row(name, ok) { L.push((ok ? "✓ " : "✗ ") + name + ": " + (ok ? yes : no)); }
        L.push((ar ? "النواة: " : TX("Kernel: ")) + (r.kernel || "?") + "   " + (r.who || ""));
        L.push("");
        row("xt_qtaguid (" + (ar ? "عدّاد الأندرويد لكل تطبيق" : TX("Android per-app counters")) + ")", r.qtaguid);
        row("iptables", r.iptables);
        row((ar ? "قاعدة owner (حسب المستخدم) في iptables" : TX("iptables owner match (per user)")), r.owner || r.ownerCfg);
        row("ss (" + (ar ? "مقابس الشبكة" : TX("network sockets")) + ")", r.ss && r.ssWorks);
        row((ar ? "ss يعرض بايتات كل اتصال" : TX("ss shows bytes per connection")), r.ssBytes);
        row((ar ? "تصنيف الشبكة لكل cgroup" : TX("cgroup network class id")), r.classid);
        row("eBPF cgroup", r.bpf);
        if (!r.cfgSeen) L.push(ar ? "(إعدادات النواة غير متاحة للقراءة)" : TX("(the kernel settings could not be read)"));
        L.push("");
        if (r.qtaguid) good.push(ar ? "عدّاد xt_qtaguid" : TX("xt_qtaguid counters"));
        if (r.iptables && (r.owner || r.ownerCfg)) good.push(ar ? "عدّادات iptables حسب المستخدم" : TX("iptables per-user counters"));
        if (r.ss && r.ssBytes) good.push(ar ? "قراءة بايتات الاتصالات من ss (جزئية)" : TX("reading connection bytes from ss (partial)"));
        if (good.length) L.push((ar ? "قد يمكن العدّ لكل تطبيق عبر: " : TX("Per-app counting may be possible through: ")) + good.join(", ") + (ar ? ". هذا فحص توفّر فقط، لم يُجرَّب العدّ نفسه." : TX(". This only checks what exists. Counting itself is not tested.")));
        else L.push(ar ? "لم أجد مصدراً جاهزاً لحساب كل تطبيق. المتاح هو الإجمالي للتلفزيون كله." : TX("No ready source for per-app counting was found. Only the whole-TV total is available."));
        return L.join("\n");
    }
    function probeRun() {
        var ar = APL.lang === "ar";
        if (!(APL.sys && typeof APL.sys.exec === "function")) return Promise.resolve(ar ? "خدمة Vetro غير متاحة." : TX("Vetro is not available."));
        return APL.sys.exec(PROBE_CMD).then(function (r) { return probeText(probeParse(r && r.output)); },
            function (e) { return (e && e.message) || (ar ? "خدمة Vetro لا ترد." : TX("Vetro is not responding.")); });
    }
    APL.dataUsage = { add: add, summary: summary, text: text, panel: panel, fmt: fmt, sampleTv: sampleTv, parseNetDev: parseNetDev, rootOn: rootOn, hintText: hintText, weekLine: weekLine, probe: probeRun, probeParse: probeParse, probeText: probeText };
})(window);
