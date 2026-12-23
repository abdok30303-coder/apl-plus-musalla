/* ============================================================
   kid-limits.js (v3.4.0) - CHILD PROFILE follow-up: allowed apps, daily time limit,
   prayer-time lock and bedtime lock. Works ONLY while a child profile is active
   (APL.sys.profiles.isKid()). In every other profile nothing changes.
   - Allowed apps: APL.launchApp / APL.launchDeepLink refuse apps that are not on the list.
   - Daily limit: minutes the child profile was active today (the TV was on and the profile was in use).
   - Locks: from the adhan for N minutes, and a bedtime window. A full-screen cover is shown while locked.
   LIMIT: this cover is inside the launcher. It does NOT block Samsung's own keys (Home / Source / Samsung menus).
   Not touched on purpose: radio, daemon, HDMI, permissions, audio core.
   Untested on the TV.
   ============================================================ */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL || !APL.sys || !APL.sys.profiles) return;
    var EN = {"مقفول": "Off","8 م → 6 ص": "8 PM → 6 AM","9 م → 6 ص": "9 PM → 6 AM","10 م → 6 ص": "10 PM → 6 AM","10 م → 7 ص": "10 PM → 7 AM","خلص وقت النهاردة": "Today's time is up","وقت النوم": "Bedtime","وقت صلاة ": "Prayer time: ","استنى لحد ما الوقت يخلص أو كلّم ماما وبابا": "Wait until the time is over, or talk to mom and dad","باقي 5 دقايق على وقت النهاردة": "5 minutes left for today","التطبيق ده مش مسموح في وضع الطفل": "This app is not allowed in kid mode","مش مسموح": "Not allowed","للكبار بس": "Grown-ups only"," دقيقة": " min"," ساعة": " h","كل التطبيقات": "All apps"," تطبيق": " apps","قيود وضع الطفل": "Kid mode limits","التطبيقات المسموحة: ": "Allowed apps: ","حد الوقت اليومي: ": "Daily time limit: ","قفل وقت الصلاة: ": "Prayer-time lock: "," دقيقة بعد الأذان": " min after the adhan","قفل النوم: ": "Bedtime lock: ","صفّر عداد النهاردة": "Reset today's counter","خلاص": "Done","مفيش قايمة تطبيقات": "No app list available","الصفحة الجاية (": "Next page (","اسمح بكل التطبيقات": "Allow all apps","تطبيقات الطفل": "Kid apps","اضغط OK على التطبيق للسماح أو المنع": "Press OK on an app to allow or block it","بتشتغل بس و وضع الطفل شغال.\nتنبيه: أزرار سامسونج (Home / Source) مش متقفلة.\nاستخدم النهاردة: ": "Works only while kid mode is on.\nNote: the Samsung buttons (Home / Source) are not locked.\nUsed today: ","بتشتغل بس و وضع الطفل شغال.\n": "Works only while kid mode is on.\n","تنبيه: أزرار سامسونج (Home / Source) مش متقفلة.\n": "Note: the Samsung buttons (Home / Source) are not locked.\n","تنبيه: العدّاد بيمشي والتطبيق مفتوح بس (الشاشة دي مش بتدي التطبيق خدمة في الخلفية)، وأزرار التلفزيون (Home) مش متقفلة.\n": "Note: the counter runs only while the launcher is open (this screen gives an app no background service), and the TV own buttons (Home) are not locked.\n","استخدم النهاردة: ": "Used today: "};
    function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */
    function T(a) { return APL.lang === "ar" ? a : TX(EN[a] || a); }
    var P = APL.sys.profiles, KEY = "apl.kidlim", TICK_MS = 15000, MUTE = 449;
    var BED = [
        [0, T("مقفول"), null],
        [1, T("8 م → 6 ص"), [20, 6]],
        [2, T("9 م → 6 ص"), [21, 6]],
        [3, T("10 م → 6 ص"), [22, 6]],
        [4, T("10 م → 7 ص"), [22, 7]]
    ];
    var LIMITS = [0, 30, 60, 90, 120, 180];
    var PRAY = [0, 10, 15, 20, 30];
    var S = load(), cover = null, lastTick = 0, lastFront = 0, warned = false, locked = "";

    function load() {
        var o = {};
        try { o = JSON.parse(global.localStorage.getItem(KEY) || "{}") || {}; } catch (e) { o = {}; }
        return { apps: Array.isArray(o.apps) ? o.apps : null, limit: o.limit | 0, bed: Math.max(0, Math.min(BED.length - 1, o.bed | 0)), pray: o.pray | 0,
                 day: o.day || "", used: Math.max(0, o.used | 0) };
    }
    function save() { try { global.localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
    function p2(n) { return (n < 10 ? "0" : "") + n; }
    function dayKey() {
        /* v8.9.108 (audit): the app's one "today" (APL.today, the city's day), the device date only as the fallback */
        try { var t = APL.today ? String(APL.today() || "") : ""; if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t; } catch (e) {}
        var d = new Date(); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
    function rollDay() { var k = dayKey(); if (S.day !== k) { S.day = k; S.used = 0; warned = false; save(); } }
    function kid() { return !!(P.isKid && P.isKid()); }
    function say(m) { try { APL.toast(m, true); } catch (e) {} }

    /* ---------- why is it locked right now? ("" = not locked) ---------- */
    function reason() {
        if (!kid()) return "";
        rollDay();
        if (S.limit > 0 && S.used >= S.limit * 60) return T("خلص وقت النهاردة");
        var b = BED[S.bed] && BED[S.bed][2];
        if (b) {
            var h = new Date().getHours();
            if (h >= b[0] || h < b[1]) return T("وقت النوم");
        }
        if (S.pray > 0 && APL.prayer && APL.prayer.list) {
            try {
                var now = Date.now(), L = APL.prayer.list();
                for (var i = 0; i < L.length; i++) {
                    if (L[i].key === "sunrise" || !L[i].at) continue;
                    var t = L[i].at.getTime();
                    if (now >= t && now < t + S.pray * 60000) return T("وقت صلاة ") + L[i].name;
                }
            } catch (e) {}
        }
        return "";
    }

    /* ---------- the cover ---------- */
    function ensureCover() {
        if (cover) return cover;
        cover = document.createElement("div");
        cover.style.cssText = "position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483000;background:#0b1220;color:#fff;" +
            "display:none;align-items:center;justify-content:center;flex-direction:column;direction:rtl;text-align:center;font-family:inherit";
        cover.innerHTML = "<div id=\"klT\" style=\"font-size:64px;font-weight:700;margin-bottom:24px\"></div>" +
            "<div id=\"klS\" style=\"font-size:30px;opacity:.8\"></div>";
        document.body.appendChild(cover);
        return cover;
    }
    function paint() {
        var r = reason();
        if (r === locked) { if (r) { var s = cover && cover.querySelector("#klS"); if (s) s.textContent = sub(); } return; }
        locked = r;
        if (r) {
            ensureCover(); cover.querySelector("#klT").textContent = r; cover.querySelector("#klS").textContent = sub();
            cover.style.display = "flex";
        } else if (cover) cover.style.display = "none";
    }
    function sub() { return T("استنى لحد ما الوقت يخلص أو كلّم ماما وبابا"); }

    /* While locked every key is swallowed, except Mute (kid-lock.js owns the 3 s hold to leave child mode). */
    function onKey(e) {
        if (!locked) return;
        if (e.keyCode === MUTE || e.key === "VolumeMute" || e.key === "AudioVolumeMute") return;
        e.preventDefault(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    }
    global.addEventListener("keydown", onKey, true);
    global.addEventListener("keyup", onKey, true);

    /* ---------- tick: count the time, lock, bring the launcher forward when it is locked ---------- */
    function frontOnce() {
        var now = Date.now();
        if (now - lastFront < 60000) return;
        lastFront = now;
        try {
            var t = global.tizen && global.tizen.application;
            if (t) t.launch(t.getCurrentApplication().appInfo.id, function () {}, function () {});
        } catch (e) {}
    }
    function tick() {
        var now = Date.now();
        if (kid()) {
            rollDay();
            if (lastTick) S.used += Math.max(0, Math.min(60, Math.round((now - lastTick) / 1000)));   /* cgn-403: a clock that jumps backwards must not refund the child's used time */
            lastTick = now; save();
            if (S.limit > 0 && !warned && S.used >= S.limit * 60 - 300 && S.used < S.limit * 60) {
                warned = true; say(T("باقي 5 دقايق على وقت النهاردة"));
            }
        } else lastTick = 0;
        paint();
        if (locked && document.hidden) frontOnce();
    }
    setInterval(tick, TICK_MS);
    P.onChange(function () { lastTick = 0; paint(); });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) { lastTick = 0; paint(); } });

    /* ---------- the gate on opening apps ---------- */
    function allowed(id) {
        if (!kid()) return true;
        if (reason()) return false;
        if (S.apps === null) return true;
        return S.apps.indexOf(id) !== -1;
    }
    function denied(id) {
        var r = reason();
        say(r || T("التطبيق ده مش مسموح في وضع الطفل"));
        return Promise.reject(new Error(r || T("مش مسموح")));
    }
    ["launchApp", "launchDeepLink"].forEach(function (name) {
        var orig = APL[name];
        if (typeof orig !== "function") return;
        APL[name] = function (id) { return allowed(id) ? orig.apply(this, arguments) : denied(id); };
    });

    /* ---------- the parents' screens (refused while a child profile is active) ---------- */
    function guard() { if (kid()) { say(T("للكبار بس")); return false; } return true; }
    function fmtLimit(m) { return m ? (m % 60 ? m + T(" دقيقة") : (m / 60) + T(" ساعة")) : T("مقفول"); }
    function nextOf(list, cur) { var i = list.indexOf(cur); return list[(i + 1) % list.length]; }

    function show(focus) {
        if (!guard()) return;
        rollDay();
        var apps = S.apps === null ? T("كل التطبيقات") : S.apps.length + T(" تطبيق");
        APL.alert({
            title: T("قيود وضع الطفل"),
            /* v8.9.216 (LG): the warning line was Samsung's (Home / Source buttons), and it said nothing about the clock
               only running while the launcher is open - which is the honest limit on webOS, where an app gets no
               background service. Each screen now reads its own line. */
            message: T("بتشتغل بس و وضع الطفل شغال.\n") +
                (global.IS_WEBOS ? T("تنبيه: العدّاد بيمشي والتطبيق مفتوح بس (الشاشة دي مش بتدي التطبيق خدمة في الخلفية)، وأزرار التلفزيون (Home) مش متقفلة.\n")
                                 : T("تنبيه: أزرار سامسونج (Home / Source) مش متقفلة.\n")) +
                T("استخدم النهاردة: ") + Math.round(S.used / 60) + T(" دقيقة"),
            focus: focus || 0,
            buttons: [
                { label: T("التطبيقات المسموحة: ") + apps, run: function () { pickApps(0); } },
                { label: T("حد الوقت اليومي: ") + fmtLimit(S.limit), run: function () { S.limit = nextOf(LIMITS, S.limit); save(); show(1); } },
                { label: T("قفل وقت الصلاة: ") + (S.pray ? S.pray + T(" دقيقة بعد الأذان") : T("مقفول")), run: function () { S.pray = nextOf(PRAY, S.pray); save(); show(2); } },
                { label: T("قفل النوم: ") + T(BED[S.bed][1]), run: function () { S.bed = (S.bed + 1) % BED.length; save(); show(3); } },
                { label: T("صفّر عداد النهاردة"), run: function () { S.used = 0; warned = false; save(); show(4); } },
                { label: T("خلاص") }
            ]
        });
    }

    var PAGE = 6;
    function pickApps(page, list) {
        if (!guard()) return;
        if (!list) {
            if (typeof APL.loadApps !== "function") { say(T("مفيش قايمة تطبيقات")); return; }
            APL.loadApps().then(function (a) {
                var seen = {};
                a = (a || []).filter(function (x) { if (!x || !x.id || seen[x.id]) return false; seen[x.id] = 1; return true; });
                a.sort(function (x, y) { return String(x.name || x.id).localeCompare(String(y.name || y.id)); });
                pickApps(page, a);
            }, function () { say(T("مفيش قايمة تطبيقات")); });
            return;
        }
        var chosen = S.apps || [], pages = Math.max(1, Math.ceil(list.length / PAGE)), from = page * PAGE;
        var btns = list.slice(from, from + PAGE).map(function (a, i) {
            var on = S.apps === null || chosen.indexOf(a.id) !== -1;
            return { label: (on ? "● " : "○ ") + (a.name || a.id), run: function () {
                var cur = S.apps === null ? list.map(function (x) { return x.id; }) : S.apps.slice();
                var k = cur.indexOf(a.id);
                if (k === -1) cur.push(a.id); else cur.splice(k, 1);
                S.apps = cur; save(); pickApps(page, list);
            } };
        });
        if (pages > 1) btns.push({ label: T("الصفحة الجاية (") + (page + 1) + "/" + pages + ")", run: function () { pickApps((page + 1) % pages, list); } });
        btns.push({ label: T("اسمح بكل التطبيقات"), run: function () { S.apps = null; save(); pickApps(page, list); } });
        btns.push({ label: T("خلاص"), run: function () { show(0); } });
        APL.alert({ title: T("تطبيقات الطفل"), message: T("اضغط OK على التطبيق للسماح أو المنع"), buttons: btns });
    }

    paint();
    APL.kidLimits = { show: show, reason: reason, allowed: allowed, usedMin: function () { rollDay(); return Math.round(S.used / 60); } };
})(window);
