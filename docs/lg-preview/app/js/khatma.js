/* ============================================================
   khatma.js (v7.0.0) - MUSHAF READER + KHATMA TRACKER + FRIDAY AL-KAHF.
   - Position = a page of the Madani Mushaf (604 pages, 30 juz). Resume page, pages read per day,
     daily goal (pages a day), streak, number of finished khatmas, Ramadan 30-day plan.
   - v7.0.0: APL.quran is the default offline Hafs text reader + indexes + live search.
     The following picture-only mode is preserved ONLY as a fallback if quran.js is absent.
   - Legacy reader screen: shows the page picture if the user put page pictures on the TV
     (folder APL-Quran, files 001.jpg ... 604.jpg, or .png / .webp). The launcher does NOT carry
     any Quran text or pictures (package stays light, nothing online). Without pictures the
     screen still tracks the page / juz and works as a reading counter.
   - Friday: the Al-Kahf pages are 293-304; the Al-Kahf button plays the streamed audio (APL.audioPack)
     and the pages show the "Friday" mark. Marks the Friday as done when the reader passes page 304.
   Keys in the reader: OK = I read this page (and next), LEFT = next page, RIGHT = previous page,
   UP / DOWN = next / previous juz, Back = close. Menu button on the info panel.
   Not touched on purpose: radio, daemon, HDMI, permissions, audio core.
   Untested on the TV.
   ============================================================ */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL || !APL.Nav) return;
    var KEY = "apl.khatma", PAGES = 604, KAHF_FROM = 293, KAHF_TO = 304;
    /* first page of each juz in the Madani Mushaf (604 pages) */
    var JUZ = [1, 22, 42, 62, 82, 102, 121, 142, 162, 182, 201, 222, 242, 262, 282, 302, 322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562, 582];
    var PLANS = [21, 10, 7, 4, 2];
    var DIRS = ["/opt/usr/home/owner/content/Documents", "/opt/usr/home/owner/media/Documents",
        "/opt/usr/home/owner/content/Downloads", "/opt/usr/home/owner/media/Downloads"];
    var EXTS = ["jpg", "png", "webp"], FOLDER = "APL-Quran";
    var S = load(), root = null, nav = null, el = {}, open = false, hit = null;

    function p2(n) { return (n < 10 ? "0" : "") + n; }
    /* v8.9.108 (review 1): the khatma logged its pages on the device's date while the prayer times, the qada
       counter, the tracker and the adhkar store all use the city's day (APL.today). On a TV set to another zone
       "pages today", the streak and the Friday reminder for Al-Kahf could all land a day off. */
    function cityDate() {
        var t = "";
        try { t = (APL && APL.today) ? String(APL.today() || "") : ""; } catch (e) { t = ""; }
        var p = t.split("-");
        return (p.length === 3 && /^\d{4}$/.test(p[0])) ? new Date(+p[0], (+p[1] || 1) - 1, +p[2] || 1) : new Date();
    }
    function dayKey(d) { d = d || cityDate(); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
    function dg(x) { try { return APL.digits ? APL.digits(String(x)) : String(x); } catch (e) { return String(x); } }
    /* v8.9.99: the Kahf page range in the Friday line keeps the old Arabic-Indic numerals in Arabic (٢٩٣ – ٣٠٤)
       whatever the Digits setting says, and Western numerals in English. Every other number on this screen keeps dg(). */
    function dgAr(x) {
        var s = String(x);
        try { if (APL.lang !== "ar") return s; } catch (e) { return s; }
        return s.replace(/\d/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".charAt(+d); });
    }
    function say(m) { try { APL.toast(m, true); } catch (e) {} }
    function load() {
        var o = null;
        try { o = JSON.parse(global.localStorage.getItem(KEY) || "null"); } catch (e) { o = null; }
        if (!o || typeof o !== "object") o = {};
        o.page = Math.max(1, Math.min(PAGES, parseInt(o.page, 10) || 1));
        o.plan = PLANS.indexOf(o.plan) >= 0 ? o.plan : 21;
        o.log = (o.log && typeof o.log === "object") ? o.log : {};
        o.done = parseInt(o.done, 10) || 0;
        o.kahf = (o.kahf && typeof o.kahf === "object") ? o.kahf : {};
        o.start = o.start || dayKey();
        return o;
    }
    function save() {
        try {
            /* keep only the last 400 days of the log */
            if (Object.keys(S.log).length > 400) {      /* claude-10a M8: sort only when the trim can apply (page turns call save() many times a second) */
                var ks = Object.keys(S.log).sort();
                while (ks.length > 400) { delete S.log[ks.shift()]; }
            }
            global.localStorage.setItem(KEY, JSON.stringify(S));
        } catch (e) {}
    }
    function juzOf(p) { var j = 1; for (var i = 0; i < JUZ.length; i++) if (p >= JUZ[i]) j = i + 1; return j; }
    function today() { return S.log[dayKey()] || 0; }
    function streak() {
        var n = 0, d = cityDate();
        if (!S.log[dayKey(d)]) d.setDate(d.getDate() - 1);          /* today may still be empty */
        while (S.log[dayKey(d)] > 0 && n < 400) { n++; d.setDate(d.getDate() - 1); }
        return n;
    }
    function isFriday() { return cityDate().getDay() === 5; }
    function planDays() { return Math.ceil(PAGES / S.plan); }
    /* v8.9.108 (audit A13): a day that passed without reading used to leave no trace, so the panel kept saying
       "باقي X صفحة" as if the plan were on time. behind() compares what the plan asked for since the khatma
       started with what the log actually holds; catchUpNeed() is what today has to be to be back on the plan. */
    function daysSinceStart() {
        var a = String(S.start || dayKey()).split("-"), b = dayKey().split("-");
        var d1 = new Date(+a[0], (+a[1] || 1) - 1, +a[2] || 1), d2 = new Date(+b[0], (+b[1] || 1) - 1, +b[2] || 1);
        var n = Math.round((d2 - d1) / 86400000) + 1;
        return (isFinite(n) && n > 0) ? n : 1;
    }
    function readSinceStart() {
        var n = 0, keys = Object.keys(S.log), i, k, from = String(S.start || ""), to = dayKey();
        for (i = 0; i < keys.length; i++) { k = keys[i]; if (k >= from && k <= to) n += (parseInt(S.log[k], 10) || 0); }
        return n;
    }
    /* v8.9.108 (review 1): changing the plan used to re-count every past day at the new rate, so raising the
       plan after a month made the "behind" figure jump as if the reader had been behind from day one. The due
       figure is now frozen at the moment of the change and only the days after it use the new rate. */
    function duePages() {
        var due = daysSinceStart() * S.plan;
        if (S.planAt && typeof S.dueAt === "number" && isFinite(S.dueAt)) {
            var p = String(S.planAt).slice(0, 10).split("-"), now = new Date();
            var from = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
            var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            var after = Math.round((today - from) / 86400000);
            if (!isFinite(after) || after < 0) after = 0;
            due = S.dueAt + after * S.plan;
        }
        return Math.min(PAGES, due);
    }
    function behind() { return Math.max(0, duePages() - readSinceStart()); }
    function catchUpNeed() { return Math.min(PAGES - S.page + 1, S.plan + behind()); }
    function addRead(n) {
        if (n <= 0) return;
        var k = dayKey();
        S.log[k] = (S.log[k] || 0) + n;
        save();
    }
    function goTo(p, silent) {
        p = Math.max(1, Math.min(PAGES, p));
        var wasKahf = S.page >= KAHF_FROM && S.page <= KAHF_TO;
        S.page = p;
        if (isFriday() && wasKahf && p > KAHF_TO && !S.kahf[dayKey()]) { S.kahf[dayKey()] = 1; say("تمّت سورة الكهف النهاردة، جمعة مباركة"); }
        save();
        if (!silent) paint();
    }
    /* v8.9.108 (review 1): a new khatma starts a new count. The due figure frozen by a plan change belongs to the
       khatma it was made in, so it is cleared here; without that, the first "behind" of a fresh khatma was
       measured against the old khatma's frozen due and read as hundreds of pages behind on day one. */
    function restart() {
        S.page = 1; S.start = dayKey(); S.planAt = null; S.dueAt = null; save();
    }
    function readPage(skipCount) {
        if (!skipCount) addRead(1);   /* v8.9.108 (review 12/42): the juz button counts the pages itself, so the closing call must not add one more */
        if (S.page >= PAGES) {
            S.done++; restart();
            say("مبروك! ختمة كاملة. عدد الختمات: " + dg(S.done));
            paint(); return;
        }
        var g = today() === S.plan;
        goTo(S.page + 1);
        if (g) say("وصلت هدف النهاردة: " + dg(S.plan) + " صفحة");
    }

    /* ---------- the page picture (optional, from the TV storage) ---------- */
    function pad3(n) { return (n < 10 ? "00" : n < 100 ? "0" : "") + n; }
    function candidates(p) {
        var out = [], i, j;
        if (hit) { out.push("file://" + hit.dir + "/" + FOLDER + "/" + pad3(p) + "." + hit.ext); }
        for (i = 0; i < DIRS.length; i++) for (j = 0; j < EXTS.length; j++) out.push("file://" + DIRS[i] + "/" + FOLDER + "/" + pad3(p) + "." + EXTS[j]);
        return out;
    }
    var noPicsAt = 0;   /* claude-10a H3: all candidates failed recently: do not re-probe 12 file:// paths on every page turn (retry after 30 s, in case pictures were just copied) */
    function loadPicture(p) {
        if (!hit && noPicsAt && Date.now() - noPicsAt < 30000) { el.pic.style.display = "none"; el.ph.style.display = ""; return; }
        var list = candidates(p), idx = 0, img = new Image(), token = (loadPicture.t = (loadPicture.t || 0) + 1);
        el.pic.style.display = "none"; el.ph.style.display = "";
        img.onload = function () {
            if (token !== loadPicture.t) return;
            var m = /^file:\/\/(.*)\/APL-Quran\/\d+\.(\w+)$/.exec(img.src);
            if (m) hit = { dir: m[1], ext: m[2] };
            noPicsAt = 0;
            el.pic.src = img.src; el.pic.style.display = ""; el.ph.style.display = "none";
        };
        img.onerror = function () {
            if (token !== loadPicture.t) return;
            idx++;
            if (idx < list.length) { img.src = list[idx]; return; }
            if (!hit) noPicsAt = Date.now();
            hit = null;      /* a remembered folder that stopped working: probe everything again next time */
        };
        img.src = list[0];
    }

    /* ---------- the reader screen ---------- */
    function build() {
        root = document.createElement("div");
        root.className = "khr";
        root.innerHTML = "<div class=\"khr__top\"><span class=\"khr__juz\"></span><span class=\"khr__kahf\"></span><span class=\"khr__goal\"></span></div>" +
            "<div class=\"khr__mid\"><img class=\"khr__pic\" alt=\"\"><div class=\"khr__ph\"></div></div>" +
            "<div class=\"khr__bar\"><i></i></div><div class=\"khr__hint\"></div>";
        document.body.appendChild(root);
        el.juz = root.querySelector(".khr__juz"); el.kahf = root.querySelector(".khr__kahf"); el.goal = root.querySelector(".khr__goal");
        el.pic = root.querySelector(".khr__pic"); el.ph = root.querySelector(".khr__ph");
        el.bar = root.querySelector(".khr__bar i"); el.hint = root.querySelector(".khr__hint");
        nav = new APL.Nav({
            onKey: function (code) {
                if (code === APL.KEY.ENTER) { readPage(); return true; }
                if (code === APL.KEY.LEFT) { goTo(S.page + 1); return true; }
                if (code === APL.KEY.RIGHT) { goTo(S.page - 1); return true; }
                if (code === APL.KEY.UP) { var j = juzOf(S.page); goTo(JUZ[Math.min(29, j)]); return true; }
                if (code === APL.KEY.DOWN) { var k = juzOf(S.page); goTo(S.page > JUZ[k - 1] ? JUZ[k - 1] : JUZ[Math.max(0, k - 2)]); return true; }
                return false;
            },
            onBack: close
        });
    }
    function paint() {
        if (!open) return;
        var j = juzOf(S.page), kahf = S.page >= KAHF_FROM && S.page <= KAHF_TO;
        el.juz.textContent = APL.enx("الجزء " + dg(j) + " • صفحة " + dg(S.page) + " / " + dg(PAGES));
        el.kahf.textContent = kahf ? APL.enx(isFriday() ? "سورة الكهف • يوم الجمعة" : "سورة الكهف") : "";
        var bh = behind();
        el.goal.textContent = APL.enx("النهاردة " + dg(today()) + " / " + dg(S.plan)) + (bh ? APL.enx(" · متأخر " + dg(bh)) : "");
        el.ph.innerHTML = "<div class=\"khr__num\">" + dg(S.page) + "</div><div class=\"khr__sub\">" + APL.enx("ضع صور المصحف في مجلد ") + FOLDER + " (001.jpg ... 604.jpg)" + APL.enx(" لعرض الصفحة هنا") + "</div>";
        el.bar.style.width = (S.page / PAGES * 100).toFixed(1) + "%";
        el.hint.textContent = APL.enx("OK: قرأت الصفحة • ◄ ► صفحة • ▲ ▼ جزء • رجوع: خروج");
        loadPicture(S.page);
    }
    function openReader(page) {
        /* v7: use the embedded Hafs text reader; preserve the legacy picture fallback. */
        if (APL.quran && APL.quran.open) { APL.quran.open(page); return; }
        try { if (APL.settings && APL.settings.close) APL.settings.close(); } catch (e) {}
        if (!root) build();
        if (page) goTo(page, true);
        open = true; root.classList.add("is-open");
        APL.pushNav(nav); paint();
    }
    function close() {
        if (!open) return;      /* claude-10a L28: a second close() must not pop the nav twice */
        open = false;
        if (root) root.classList.remove("is-open");
        APL.popNav(nav);
        save();
    }

    /* ---------- the Khatma panel (Settings > Prayer and Quran) ---------- */
    function remainingText() {
        var left = PAGES - S.page + 1, days = Math.ceil(left / S.plan);
        return APL.enx("باقي " + dg(left) + " صفحة (حوالي " + dg(days) + " يوم بالمعدّل ده)");
    }
    /* v8.9.108 (review 1): when the plan was changed the "behind" figure used to jump with no explanation. The
       panel now says from which day the current rate has been counting, so the number has a reason on screen. */
    function planLine() {
        if (!S.planAt || typeof S.planAt !== "string") return "";
        var p = S.planAt.split("-");
        if (p.length !== 3) return "";
        var day = dg(+p[2]) + "/" + dg(+p[1]);
        return S.planAt === dayKey() ? "\nالمعدّل الحالي ساري من النهاردة" : "\nالمعدّل الحالي (" + dg(S.plan) + " صفحة) ساري من " + day;
    }
    function panelText() {
        var kahfDone = !!S.kahf[dayKey()];
        return "الصفحة " + dg(S.page) + " • الجزء " + dg(juzOf(S.page)) + "\n" + remainingText() +
            "\nقرأت النهاردة: " + dg(today()) + " صفحة (الهدف " + dg(S.plan) + ")" +
            (behind() ? "\nمتأخر " + dg(behind()) + " صفحة — عشان تلحق، اقرأ النهاردة " + dg(catchUpNeed()) + " صفحة" : "\nماشي على الخطة") +
            planLine() +
            "\nأيام متتالية: " + dg(streak()) + " • ختمات كاملة: " + dg(S.done) +
            (isFriday() ? "\nالنهاردة الجمعة: سورة الكهف" + (kahfDone ? " ✔" : " (صفحات " + dgAr(KAHF_FROM) + " – " + dgAr(KAHF_TO) + ")") : "");
    }
    function panel(focus) {
        var msg = panelText();
        var b = [
            { label: "افتح المصحف", run: function () { openReader(); } },
            { label: "قرأت صفحة", run: function () { readPage(); panel(1); } },
            { label: "قرأت جزء كامل", run: function () {
                /* v8.9.108 (review 6/24): a complete juz is 20 pages. The old count was "from here to the start of
                   the next juz", which is 20 only on the juz's first page: from page 30 it added 12, from 41 it
                   added 1, so the progress and the streak were under-counted (and a wrong press on page 1 added 20). */
                /* a juz is 20 pages; the last one is 23 (582-604), and only what is left is counted */
                var j = juzOf(S.page), end = (j < 30 ? JUZ[j] : PAGES + 1), size = (j < 30 ? 20 : (PAGES - JUZ[29] + 1));
                var n = Math.max(1, Math.min(size, PAGES - S.page + 1));
                addRead(n);
                if (end > PAGES) { S.page = PAGES; readPage(true); } else goTo(end, true);
                save(); panel(2);
            } },
            /* v8.9.108 (review 1): the button went straight to S.plan and skipped setPlan, so the due figure was
               never frozen when the plan was changed from here - the one place it is changed. */
            { label: "هدف اليوم: " + dg(S.plan) + " صفحة (ختمة في " + dg(planDays()) + " يوم)", run: function () { setPlan(PLANS[(PLANS.indexOf(S.plan) + 1) % PLANS.length]); panel(3); } },
            { label: "سورة الكهف: " + (isFriday() ? "شغّل التلاوة" : "الجمعة بس (شغّل برضه)"), run: function () { kahfPlay(); } },
            { label: "روح لصفحة الكهف", run: function () { openReader(KAHF_FROM); } },
            { label: "ابدأ ختمة جديدة", run: function () { restart(); panel(0); } },
            { label: "خلاص" }
        ];
        APL.alert({ title: "المصحف والختمة", message: msg, focus: focus || 0, buttons: b });
    }
    function kahfPlay() {
        try {
            if (APL.audioPack && APL.audioPack.play) APL.audioPack.play("kahf");
            else say("تلاوة الكهف مش متاحة");
        } catch (e) { say("تلاوة الكهف مش متاحة"); }
    }

    /* ---------- a quiet Friday reminder on the Home Screen (once, a toast) ---------- */
    function fridayNudge() {
        try {
            var k = "apl.khatma.fnudge", d = dayKey();
            if (!isFriday() || S.kahf[d] || global.localStorage.getItem(k) === d) return;
            var h = new Date().getHours();
            if (h < 9 || h > 16 || (APL.sys && APL.sys.profiles && APL.sys.profiles.isKid && APL.sys.profiles.isKid())) return;
            global.localStorage.setItem(k, d);
            say("النهاردة الجمعة: سورة الكهف (الإعدادات > الصلاة والقرآن > المصحف والختمة)");
        } catch (e) {}
    }
    global.setTimeout(fridayNudge, 45000);
    /* v8.6.5: the shared timer (js/timers.js): skipped while the launcher is not in front */
    if (APL.timers && APL.timers.every) APL.timers.every("fridayNudge", 30 * 60 * 1000, fridayNudge);
    else global.setInterval(fridayNudge, 30 * 60 * 1000);

    APL.khatma = {
        open: openReader, panel: panel, state: function () { return S; },
        goTo: goTo, readPage: readPage, /* v7: same counters/position for the offline Hafs reader */
        juzOf: juzOf, streak: streak, today: today, planDays: planDays, addRead: addRead,
        isFriday: isFriday, kahfPlay: kahfPlay, pages: PAGES, _panelText: panelText, _restart: restart,
        setPlan: function (n) {
            if (PLANS.indexOf(n) < 0 || n === S.plan) return;
            S.dueAt = Math.min(PAGES, daysSinceStart() * S.plan); S.planAt = dayKey();
            S.plan = n; save();
        },
        duePages: duePages,
        planForDays: function (days) { return Math.ceil(PAGES / days); },
        behind: behind, catchUpNeed: catchUpNeed, daysSinceStart: daysSinceStart, readSinceStart: readSinceStart
    };
})(window);
