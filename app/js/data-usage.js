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
        data: ["بيانات (مواقيت وطقس وغيرها)", "Data (prayer times, weather, other)"]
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
    function isRemote(url) { return /^https?:\/\//i.test(String(url || "")) && String(url).indexOf(global.location.origin) !== 0; }
    function classify(url) {
        var u = String(url || "");
        if (/github|githubusercontent|apl-plus-musalla|\/releases\//i.test(u)) return "updates";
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
                if (APL.quranAudio && APL.quranAudio.isPlaying && APL.quranAudio.isPlaying()) add("quran", TICK_MS / 1000 * QURAN_KBPS * 125);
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
    function range(view) {
        var now = new Date(), today = dayKey(now), ago = dayKey(new Date(now.getTime() - 6 * 86400000));
        var m = now.getFullYear() + "-" + (now.getMonth() < 9 ? "0" : "") + (now.getMonth() + 1) + "-01";
        return view === "day" ? [today, today] : (view === "month" ? [m, today] : [ago, today]);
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
        var mode = root ? (ar ? "كل تطبيقات التلفزيون" : "all TV apps") : (ar ? "اللانشر فقط" : "launcher only");
        return (ar ? "إجمالي الإنترنت (" : "Internet total (") + mode + (ar ? "): اليوم " : "): today ") + fmt(figure("day")) +
            (ar ? " · الأسبوع " : " · week ") + fmt(figure("week")) + (ar ? " · الشهر " : " · month ") + fmt(figure("month"));
    }
    /* v8.7.70: the one line at the bottom of the page: the launcher's own use over the last 7 days */
    function weekLine() {
        var ar = APL.lang === "ar";
        return (ar ? "استهلاك اللانشر من الإنترنت هذا الأسبوع (آخر ٧ أيام): " : "Launcher internet use, last 7 days: ") + fmt(summary("week").all);
    }
    var VIEWS = ["day", "week", "month"];
    var VIEW_NAME = { day: ["اليوم", "Today"], week: ["آخر ٧ أيام", "Last 7 days"], month: ["هذا الشهر", "This month"] };
    function getView() {
        var v = "";
        try { v = global.localStorage.getItem("apl.dataUsage.view") || ""; } catch (e) {}
        return VIEWS.indexOf(v) >= 0 ? v : "week";
    }
    function setView(v) { try { global.localStorage.setItem("apl.dataUsage.view", v); } catch (e) {} }
    function text(view) {
        var ar = APL.lang === "ar", t = summary(view), lines = [], i, name;
        var vs = ["month", "week", "day"], vn = ar ? ["الشهر", "الأسبوع (آخر ٧ أيام)", "اليوم"] : ["Month", "Week (last 7 days)", "Today"], q;
        lines.push((ar ? "الإجمالي (" : "Total (") + (rootOn() ? (ar ? "كل تطبيقات التلفزيون" : "all TV apps") : (ar ? "اللانشر فقط" : "launcher only")) + "):");
        for (q = 0; q < 3; q++) lines.push("   " + vn[q] + ": " + fmt(figure(vs[q])));
        lines.push("");
        lines.push((ar ? "التفاصيل: " : "Details: ") + VIEW_NAME[view][ar ? 0 : 1]);
        if (t.tv) {
            lines.push((ar ? "التلفزيون كله (فعلي، عبر خدمة الروت): " : "Whole TV (measured through the root service): ") + fmt(t.tv.rx + t.tv.tx));
            lines.push("   " + (ar ? "تنزيل: " : "Download: ") + fmt(t.tv.rx) + "   " + (ar ? "رفع: " : "Upload: ") + fmt(t.tv.tx));
            lines.push("");
        }
        lines.push((ar ? "اللانشر وحده: " : "The launcher alone: ") + fmt(t.all));
        for (i = 0; i < SRC.length; i++) {
            if (!t.by[SRC[i]]) continue;
            name = NAMES[SRC[i]][ar ? 0 : 1];
            lines.push("   " + name + ": " + (EST[SRC[i]] ? "~" : "") + fmt(t.by[SRC[i]]));
        }
        lines.push("");
        lines.push(ar
            ? (t.tv ? "رقم التلفزيون كله عدّاد حقيقي للشبكة (كل التطبيقات، ويشمل الشبكة المنزلية)، لكنه يبدأ من أول تشغيل القياس ويتصفّر مع إعادة تشغيل الشاشة. " : "قياس التلفزيون كله يحتاج خدمة الروت (Vetro) وهي غير متاحة الآن، فيظهر استهلاك اللانشر وحده. ") + "الأرقام مع ~ تقديرية (الراديو والقرآن حسب مدة التشغيل ومعدل بث مفترض، والصور بمتوسط حجم). الباقي أحجام فعلية دون الترويسات."
            : (t.tv ? "The whole-TV figure is the network's own byte counter (all apps, and it includes the home network). It starts when measuring began and a TV restart resets it. " : "Measuring the whole TV needs the root service (Vetro), which is not answering now, so only the launcher's own use is shown. ") + "Figures with ~ are estimates (radio and Quran by playing time at an assumed bitrate, pictures by an average size). The rest are real sizes, without headers.");
        return lines.join("\n");
    }
    function panel(focus) {
        var ar = APL.lang === "ar";
        if (typeof APL.alert !== "function") return;
        var view = getView();
        function show() {
            APL.alert({
                title: (ar ? "استهلاك الإنترنت · " : "Internet data used · ") + VIEW_NAME[view][ar ? 0 : 1],
                message: text(view),
                focus: focus || 0,
                buttons: [
                    { label: (ar ? "استهلاك الشهر" : "This month") + ": " + fmt(figure("month")), run: function () { setView("month"); panel(0); } },
                    { label: (ar ? "استهلاك الأسبوع" : "Last 7 days") + ": " + fmt(figure("week")), run: function () { setView("week"); panel(1); } },
                    { label: (ar ? "استهلاك اليوم" : "Today") + ": " + fmt(figure("day")), run: function () { setView("day"); panel(2); } },
                    { label: ar ? "تصفير العدّاد" : "Reset the counter", run: function () { store = { since: dayKey(), days: {} }; dirty = true; save(); panel(3); } },
                    { label: ar ? "خلاص" : "Close" }
                ]
            });
        }
        sampleTv(true).then(show, show);
    }
    APL.dataUsage = { add: add, summary: summary, text: text, panel: panel, fmt: fmt, sampleTv: sampleTv, parseNetDev: parseNetDev, rootOn: rootOn, hintText: hintText, weekLine: weekLine };
})(window);
