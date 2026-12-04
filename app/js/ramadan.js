/* ============================================================
   ramadan.js (v7.0.0) - FULL RAMADAN MODE.
   Automatic while the Hijri month is Ramadan (APL.islamic.hijriToday().m === 9, so Settings > Hijri offset applies),
   or forced On / Off from Settings > Prayer and Quran > Ramadan Mode.
   - Look: body class "ramadan" (a soft golden wash + a small chip). Static CSS, no animation, nothing heavy.
   - Chip: Ramadan day + a live countdown: suhoor ends (Fajr) / iftar (Maghrib) / Isha / Taraweeh.
   - Reminders (toasts, once a day each): suhoor 45 min before Fajr, iftar at Maghrib, Taraweeh 15 min after Isha.
   - Cannon: existing local PCM WAV, isolated one-shot Pulse sample via Vetro.
     background/ramadan-cannon.sh waits for the existing prayer alert, never changes
     volume/mute, never touches daemon/radio/AVPlay. HTML5 fallback for preview/unreachable Vetro.
   - 30-day khatma: one tap sets the daily goal to 21 pages (js/khatma.js) and the panel shows where you should be today.
   Not touched on purpose: radio, daemon, HDMI, permissions, audio core.
   Untested on the TV (and Ramadan itself is not here yet: use "Try it now" in the panel).
   ============================================================ */
(function (global) {
    "use strict";
    function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */
    var APL = global.APL;
    if (!APL || !APL.islamic) return;
    var KEY = "apl.ramadan", S = load(), chip = null, timer = 0, wash = null, forced = false;

    function load() {
        var o = null;
        try { o = JSON.parse(global.localStorage.getItem(KEY) || "null"); } catch (e) { o = null; }
        if (!o || typeof o !== "object") o = {};
        if (["auto", "on", "off"].indexOf(o.mode) < 0) o.mode = "auto";
        o.cannon = o.cannon !== false; o.tar = o.tar !== false; o.sehri = o.sehri !== false;
        o.fired = (o.fired && typeof o.fired === "object") ? o.fired : {};
        return o;
    }
    function save() { try { global.localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
    function p2(n) { return (n < 10 ? "0" : "") + n; }
    function dayKey() {
        /* v8.9.108 (audit): the app's one "today" (APL.today, the city's day); the device date only as the fallback */
        try { var t = APL.today ? String(APL.today() || "") : ""; if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t; } catch (e) {}
        var d = new Date(); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
    function dg(x) { try { return APL.digits ? APL.digits(String(x)) : String(x); } catch (e) { return String(x); } }
    function say(m) { try { APL.toast(m, true); } catch (e) {} }
    function hijri() { try { return APL.islamic.hijriToday(); } catch (e) { return null; } }
    function inRamadan() { var h = hijri(); return !!(h && h.m === 9); }
    function active() { return S.mode === "on" || (S.mode === "auto" && inRamadan()); }
    function dayNo() { var h = hijri(); return (S.mode === "on" && !inRamadan()) ? 1 : (h ? Math.max(1, Math.min(30, h.d)) : 1); }

    function times() {
        var out = {}, L = [];
        try { L = APL.prayer && APL.prayer.list ? APL.prayer.list() : []; } catch (e) { L = []; }
        for (var i = 0; i < L.length; i++) if (L[i].at) out[L[i].key] = L[i].at.getTime();
        return out;
    }
    function hm(ms) {
        var m = Math.max(0, Math.round(ms / 60000)), h = Math.floor(m / 60);
        return h ? dg(h + ":" + p2(m % 60)) : dg(m) + (APL.lang === "ar" ? " د" : TX(" min"));
    }
    function status(now) {
        var t = times();
        if (!t.fajr || !t.maghrib) return "";
        var A = APL.lang === "ar";
        if (now < t.fajr) return (A ? "السحور ينتهي بعد " : TX("Suhoor ends in ")) + hm(t.fajr - now);
        if (now < t.maghrib) return (A ? "الإفطار بعد " : TX("Iftar in ")) + hm(t.maghrib - now);
        if (t.isha && now < t.isha) return (A ? "العشاء بعد " : TX("Isha in ")) + hm(t.isha - now);
        if (t.isha && now < t.isha + 90 * 60000) return A ? "وقت التراويح" : TX("Taraweeh time");
        var n = null;
        try { n = APL.prayer.next(); } catch (e) { n = null; }
        return n && n.ms ? (A ? "الفجر بعد " : TX("Fajr in ")) + hm(n.ms) : "";
    }

    function ensureUi() {
        if (!chip) {
            chip = document.createElement("div"); chip.className = "ramchip";
            document.body.appendChild(chip);
        }
        if (!wash) { wash = document.createElement("div"); wash.className = "ramwash"; document.body.appendChild(wash); }
    }
    function paint() {
        var on = active();
        document.body.classList.toggle("ramadan", on);
        if (!on) { if (chip) chip.style.display = "none"; if (wash) wash.style.display = "none"; return; }
        ensureUi();
        wash.style.display = ""; chip.style.display = "";
        var s = status(Date.now());
        chip.textContent = APL.enx("\uD83C\uDF19 رمضان • يوم " + dg(dayNo()) + (s ? " • " + s : ""));
    }

    var cannonAudio = null, cannonLast = Q("لسه ما اتجرّبش على التلفزيون", "Not tried on the TV yet"), cannonPending = false;
    function htmlCannon() {
        try {
            var src = global.APL_ASSET ? global.APL_ASSET("sounds/ramadan-cannon.wav") : "sounds/ramadan-cannon.wav";
            if (!cannonAudio) { cannonAudio = new global.Audio(src); cannonAudio.preload = "auto"; }
            cannonAudio.currentTime = 0;
            var p = cannonAudio.play();
            cannonLast = Q("طلب تشغيل HTML5؛ سماعه على التلفزيون مش مؤكّد", "HTML5 play requested; hearing it on the TV is not confirmed");
            if (p && p.catch) p.catch(function () { cannonLast = Q("HTML5 رفض التشغيل؛ جرّب Vetro", "HTML5 refused to play; try Vetro"); });
        } catch (e) { cannonLast = Q("تعذّر تشغيل المدفع من HTML5", "Could not play the cannon from HTML5"); }
    }
    function packageDir() {
        return new Promise(function (resolve, reject) {
            function accept(p) {
                try { p = decodeURI(String(p || "")).replace(/^file:\/\//, "").replace(/\/$/, ""); } catch (e) { p = ""; }
                if (/^\/[A-Za-z0-9_.\/-]+$/.test(p) && p !== "/") { resolve(p); return true; }
                return false;
            }
            function fallback() {
                var p = (global.location && global.location.pathname) || "";
                if (!accept(p.replace(/\/[^\/]*$/, ""))) reject(new Error("package path unavailable"));
            }
            try {
                if (global.tizen && global.tizen.filesystem) {
                    global.tizen.filesystem.resolve("wgt-package", function (dir) { if (!accept(dir.toURI())) fallback(); }, fallback, "r");
                } else fallback();
            } catch (e) { fallback(); }
        });
    }
    function cannonStatus() {
        var sys = APL.sys;
        if (!sys || sys.PREVIEW || !sys.exec) return Promise.resolve(cannonLast);
        return sys.exec("cat /run/apl-bg/cannon.status 2>/dev/null; true").then(function (r) {
            if (r && r.ok === true && Number(r.exit_code) === 0) {
                var status = String(r.output || "").trim();
                if (/^CANNON_[A-Z_]+$/.test(status)) cannonLast = status;
            }
            return cannonLast;
        }, function () { return cannonLast; }).then(function (st) {
            /* v8.7.31: also what the background player last logged about the cannon (which file it used, or that it was not found) */
            if (!APL.bgAudio || !APL.bgAudio.log) return st;
            return APL.bgAudio.log().then(function (t) {
                var l = String(t || "").split("\n").filter(function (x) { return /cannon/i.test(x); }).slice(-3).map(function (x) { return x.slice(-150); });
                return l.length ? st + "\n" + l.join("\n") : st;
            }, function () { return st; });
        });
    }
    function cannon(manual) {
        if ((!S.cannon && !manual) || cannonPending) return;
        var sys = APL.sys;
        if (!sys || sys.PREVIEW || !sys.exec) { htmlCannon(); return; }
        cannonPending = true;
        cannonLast = Q("بنطلب تشغيل المدفع؛ الأذان ليه الأولوية", "Requesting the cannon; the adhan has priority");
        packageDir().then(function (dir) {
            var cmd = "W='" + dir + "'; [ -r \"$W/background/ramadan-cannon.sh\" ] && [ -r \"$W/sounds/ramadan-cannon.wav\" ] || { echo CANNON_FILE_MISSING; exit 1; }; " +
                "command -v pactl >/dev/null 2>&1 || { echo CANNON_NO_PACTL; exit 1; }; " +
                "nohup sh -c 'cat \"$1/background/ramadan-cannon.sh\" | sh -s -- \"$1/sounds/ramadan-cannon.wav\" \"$2\"' apl-cannon \"$W\" '" +
                (manual ? "test" : "iftar") + "' >/dev/null 2>&1 </dev/null & echo APL_CANNON_QUEUED";
            return sys.exec(cmd);
        }).then(function (r) {
            if (!r || r.ok !== true || Number(r.exit_code) !== 0 || !/APL_CANNON_QUEUED/.test(String(r.output || ""))) throw new Error("native cannon unavailable");
            cannonLast = Q("CANNON_QUEUED — طلب التشغيل اتبعت؛ ده مش تأكيد سماع الصوت", "CANNON_QUEUED: the play request was sent; this does not confirm the sound was heard");
            global.setTimeout(function () { cannonStatus(); }, manual ? 10000 : 20000);
        }).catch(function () { htmlCannon(); }).then(function () { cannonPending = false; });
    }
    function once(name, fn) {
        var k = dayKey() + ":" + name;
        if (S.fired[k]) return;
        var keys = Object.keys(S.fired);
        if (keys.length > 12) { keys.forEach(function (x) { if (x.indexOf(dayKey()) !== 0) delete S.fired[x]; }); }
        S.fired[k] = 1; save(); fn();
    }
    function remind(now) {
        if (global.document.hidden) return;
        var t = times();
        if (!t.fajr || !t.maghrib) return;
        if (S.sehri && now >= t.fajr - 45 * 60000 && now < t.fajr - 5 * 60000) once("sehri", function () { say(APL.lang === "ar" ? "باقي " + hm(t.fajr - now) + " على الفجر: وقت السحور" : "" + hm(t.fajr - now) + " until Fajr: time for suhoor"); });
        /* v8.9.97: a gentle heads-up 10 minutes before iftar (the toast shows the exact time left) */
        if (now >= t.maghrib - 10 * 60000 && now < t.maghrib - 60000) once("iftar10", function () { say(APL.lang === "ar" ? "باقي " + hm(t.maghrib - now) + " على الإفطار" : "" + hm(t.maghrib - now) + " until iftar"); });
        if (now >= t.maghrib && now < t.maghrib + 5 * 60000) once("iftar", function () { say(APL.lang === "ar" ? "حان موعد الإفطار، تقبّل الله صيامكم" : TX("Time to break your fast. May Allah accept your fasting")); });
        if (S.tar && t.isha && now >= t.isha + 15 * 60000 && now < t.isha + 60 * 60000) once("tar", function () { say(APL.lang === "ar" ? "حان وقت صلاة التراويح" : TX("Time for Taraweeh prayer")); });
    }

    function tick() {
        var on = active();
        paint();
        forced = S.mode === "on" && !inRamadan();   /* preview outside Ramadan: look only, no reminders */
        if (on && !forced) remind(Date.now());
        global.clearTimeout(timer);
        timer = global.setTimeout(tick, on ? 30000 : 10 * 60000);
    }

    /* ---------- the panel ---------- */
    function Q(ar, en) { return APL.lang === "ar" ? ar : en; }
    function onoff(b) { return b ? Q("شغّال", "On") : Q("مقفول", "Off"); }
    function modeName(m) { return m === "on" ? Q("شغّال دايمًا", "Always on") : (m === "off" ? Q("مقفول", "Off") : Q("تلقائي (في رمضان بس)", "Auto (Ramadan only)")); }
    function panel(focus) {
        var kh = APL.khatma, d = dayNo(), msg = Q("الحالة: ", "Status: ") + (active() ? Q("شغّال", "on") : Q("مش في رمضان دلوقتي", "not Ramadan right now")) +
            (inRamadan() ? Q(" • يوم ", " • day ") + dg(d) + Q(" من رمضان", " of Ramadan") : "");
        if (kh) {
            var st = kh.state(), shouldBe = Math.min(kh.pages, d * 21);
            msg += Q("\nالختمة: صفحة ", "\nKhatma: page ") + dg(st.page) + (active() ? Q(" (المفروض توصل صفحة " + dg(shouldBe) + " النهاردة لو ختمة ٣٠ يوم)", " (should be at page " + dg(shouldBe) + " today for a 30-day khatma)") : "");
        }
        msg += Q("\nمدفع أوفلاين بمسار Pulse مستقل عن الأذان وباقي الأصوات، والأذان ليه الأولوية. مفيش تغيير في صوت التلفزيون أو ملفاته.\nالحالة: ", "\nOffline cannon on its own Pulse path, separate from the adhan and other sounds; the adhan has priority. No change to the TV volume or files.\nStatus: ") + cannonLast + "\nUntested on the TV";
        APL.alert({
            title: Q("وضع رمضان", "Ramadan Mode"), message: msg, focus: focus || 0,
            buttons: [
                { label: Q("الوضع: ", "Mode: ") + modeName(S.mode), run: function () { S.mode = S.mode === "auto" ? "on" : (S.mode === "on" ? "off" : "auto"); save(); tick(); panel(0); } },
                { label: Q("مدفع الإفطار: ", "Iftar cannon: ") + onoff(S.cannon), run: function () { S.cannon = !S.cannon; save(); panel(1); } },
                { label: Q("تنبيه السحور: ", "Suhoor alert: ") + onoff(S.sehri), run: function () { S.sehri = !S.sehri; save(); panel(2); } },
                { label: Q("تنبيه التراويح: ", "Taraweeh alert: ") + onoff(S.tar), run: function () { S.tar = !S.tar; save(); panel(3); } },
                { label: Q("ختمة رمضان (٣٠ يوم)", "Ramadan khatma (30 days)"), run: function () { if (kh) { kh.setPlan(21); say(Q("هدف الختمة: ٢١ صفحة في اليوم", "Khatma goal: 21 pages a day")); } panel(4); } },
                { label: Q("جرّبه دلوقتي (مدفع + تنبيه)", "Try it now (cannon + alert)"), run: function () {
                    say(APL.lang === "ar" ? "حان موعد الإفطار، تقبّل الله صيامكم" : TX("Time to break your fast. May Allah accept your fasting"));
                    if (APL.prayerAlert && APL.prayerAlert.play) {
                        APL.prayerAlert.play("maghrib_ramadan");
                    } else {
                        cannon(true);
                    }
                    panel(5);
                } },
                { label: Q("جرّبه دلوقتي (المدفع بس)", "Try it now (cannon only)"), run: function () {
                    if (APL.prayerAlert && APL.prayerAlert.play) APL.prayerAlert.play("cannon"); else cannon(true);
                    panel(6);
                } },
                { label: Q("حالة تشغيل المدفع", "Cannon status"), run: function () { cannonStatus().then(function (s) { APL.alert({ title: Q("حالة المدفع", "Cannon status"), message: s + Q("\nطلب تشغيل ناجح مش ضمان إن الصوت مسموع؛ جرّبه على الشاشة.\nCANNON_FINISHED = مسار Pulse خلّص الطلب.\nNO_PACTL / NO_PULSE = المسار مش متاح.\nSKIPPED_ALERT_BUSY = الأذان ليه الأولوية.", "\nA successful request does not guarantee the sound was heard; try it on the screen.\nCANNON_FINISHED = the Pulse path finished the request.\nNO_PACTL / NO_PULSE = the path is not available.\nSKIPPED_ALERT_BUSY = the adhan has priority."), buttons: [{ label: Q("رجوع", "Back"), run: function () { panel(7); } }] }); }); } },
                { label: Q("افتح المصحف", "Open the Mushaf"), run: function () { if (kh) kh.open(); } },
                { label: Q("خلاص", "Done") }
            ]
        });
    }

    global.document.addEventListener("visibilitychange", function () { if (!global.document.hidden) tick(); });
    global.setTimeout(tick, 4000);
    /* ============================================================
       v8.7.40 - THE RAMADAN WIDGET (Home Screen, above the apps row).
       A glass card: a big crescent (or, mostly in the first 5 days, a fanous lantern) and beside it a Ramadan dua, a tip, or
       - in the last ten nights - a dua / virtue of Laylat al-Qadr. Content: data/ramadan/ramadan.json (offline; Quran and
       hadith only, each with its source). On by itself while the Hijri month is Ramadan (APL.islamic, the same date as
       everywhere else), off with Settings > Prayer and Quran > Ramadan Widget; Ramadan Widget Preview shows it outside Ramadan.
       It sits in the shelf state only (hidden while the grid / full screen / a page / the screen saver is up), on the side of the
       screen opposite the focused app's description, and moves the wisdom widget up while it is shown (body.rw-on).
       ============================================================ */
    var RW = { el: null, data: null, loading: false, cur: null, recent: [], lantern: false, on: false, key: "" };
    function rwPref(k) { try { return APL.sys.pref(k); } catch (e) { return undefined; } }
    function rwAr() { return APL.lang === "ar"; }
    /* v8.7.42: the widget runs in three phases that are never mixed (ph in the data):
         "a"  the day before Ramadan and days 1-20: general duas, tips and virtues of Ramadan
         "b"  days 21-30 (the last ten nights): Laylat al-Qadr and night-prayer content only
         "c"  the first 3 days of Eid al-Fitr: Eid tips only
         "d"  Eid al-Adha (10-13 Dhul Hijjah: the Eid day and the three days of Tashreeq): Eid al-Adha content only
       The Islamic day starts at Maghrib, so after today's Maghrib the "effective" Hijri date is tomorrow's: the night of the 21st
       (the first of the last ten) starts at Maghrib on the 20th, the first night of Ramadan at Maghrib on the 29th/30th of Sha'ban,
       and the Eid eve at Maghrib on the last day of Ramadan. The dates come from islamic.js (Egypt: the announced month starts first,
       the crescent estimate for months not announced yet, then the Hijri Date Adjustment). Without prayer times it uses the civil date. */
    /* v8.9.108 (review 1): the Ramadan day is the city's day (APL.today), the same one the prayer times and the
       calendar use. Counting from the device's date made the chip a day off on a TV set to another zone, at the
       very boundary it exists to announce. */
    function rwHijriAt(plus) {
        try {
            var base = null;
            try {
                var t = (APL && APL.today) ? String(APL.today() || "") : "", p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
                if (p) base = new Date(+p[1], +p[2] - 1, +p[3]);
            } catch (e1) { base = null; }
            if (!base) base = new Date();
            base.setDate(base.getDate() + plus);
            return APL.islamic.toHijri(base.getFullYear(), base.getMonth() + 1, base.getDate());
        } catch (e) { return null; }
    }
    function rwState() {
        if (rwPref("ramadanWidget") === false) return null;
        var pv = parseInt(rwPref("ramadanWidgetPreview"), 10) || 0;
        if (pv === 40) return { ph: "pre", day: 0, preview: true };
        if (pv === 31) return { ph: "c", day: 1, preview: true };
        if (pv === 32) return { ph: "d", day: 1, preview: true };   /* v8.9.8: Eid al-Adha preview */
        if (pv > 0) return { ph: pv >= 21 ? "b" : "a", day: Math.min(30, pv), preview: true };
        var t = times(), shift = (t.maghrib && Date.now() >= t.maghrib) ? 1 : 0;
        var e = rwHijriAt(shift);
        if (!e) return null;
        if (e.m === 9) return { ph: e.d >= 21 ? "b" : "a", day: Math.max(1, Math.min(30, e.d)), preview: false };
        if (e.m === 10 && e.d <= 3) return { ph: "c", day: e.d, preview: false };
        if (e.m === 12 && e.d >= 10 && e.d <= 13) return { ph: "d", day: e.d - 9, preview: false };   /* v8.9.8: Eid al-Adha: the 10th of Dhul Hijjah (from Maghrib of the 9th) and the three days of Tashreeq */
        var n = rwHijriAt(shift + 1);
        if (n && n.m === 9 && n.d === 1) return { ph: "pre", day: 0, preview: false };
        return null;
    }
    var RW_CRESCENT = '<svg viewBox="0 0 120 120" aria-hidden="true"><defs>' +
        '<linearGradient id="rwcg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".55" stop-color="#f3c969"/><stop offset="1" stop-color="#c8902a"/></linearGradient>' +
        '<radialGradient id="rwcgl" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd978" stop-opacity=".55"/><stop offset="1" stop-color="#ffd978" stop-opacity="0"/></radialGradient></defs>' +
        '<circle cx="60" cy="60" r="58" fill="url(#rwcgl)"/>' +
        '<path d="M78 14A47 47 0 1 0 106 80A38 38 0 1 1 78 14Z" fill="url(#rwcg)"/>' +
        '<path d="M92 34l3.2 7.4 8 .8-6 5.4 1.8 7.9-7-4.1-7 4.1 1.8-7.9-6-5.4 8-.8z" fill="#fff3c4"/></svg>';
    var RW_LANTERN = '<svg viewBox="0 0 120 120" aria-hidden="true"><defs>' +
        '<linearGradient id="rwlg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".55" stop-color="#f3c969"/><stop offset="1" stop-color="#b9821f"/></linearGradient>' +
        '<linearGradient id="rwlb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".95"/><stop offset="1" stop-color="#ff9d3c" stop-opacity=".75"/></linearGradient>' +
        '<radialGradient id="rwlgl" cx=".5" cy=".55" r=".5"><stop offset="0" stop-color="#ffd978" stop-opacity=".5"/><stop offset="1" stop-color="#ffd978" stop-opacity="0"/></radialGradient></defs>' +
        '<circle cx="60" cy="62" r="58" fill="url(#rwlgl)"/>' +
        '<circle cx="60" cy="9" r="4.5" fill="none" stroke="url(#rwlg)" stroke-width="2.5"/><path d="M60 13.5V20" stroke="url(#rwlg)" stroke-width="2.5"/>' +
        '<path d="M40 31Q60 12 80 31Z" fill="url(#rwlg)"/><rect x="38" y="31" width="44" height="6" rx="3" fill="url(#rwlg)"/>' +
        '<path d="M41 37H79L86 80H34Z" fill="url(#rwlb)" stroke="url(#rwlg)" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<path d="M52 37L49 80M68 37L71 80M60 37V80" stroke="#b9821f" stroke-width="1.6" opacity=".8"/>' +
        '<rect x="32" y="80" width="56" height="7" rx="3" fill="url(#rwlg)"/><path d="M42 87H78L60 106Z" fill="url(#rwlg)"/>' +
        '<path d="M60 106V112" stroke="url(#rwlg)" stroke-width="2.5"/><circle cx="60" cy="114" r="3" fill="url(#rwlg)"/></svg>';
    function rwBuild() {
        if (RW.el) return RW.el;
        var d = global.document.createElement("div");
        d.className = "rw";
        d.innerHTML = '<div class="rw__art"></div><div class="rw__body"><div class="rw__top"><span class="rw__kind"></span><span class="rw__day"></span></div>' +
            '<div class="rw__text"></div><div class="rw__tr"></div><div class="rw__src"></div></div>';
        global.document.body.appendChild(d);
        RW.el = d;
        return d;
    }
    function rwLoad() {
        if (RW.data || RW.loading) return;
        RW.loading = true;
        var r = new XMLHttpRequest();
        r.open("GET", global.APL_ASSET ? global.APL_ASSET("data/ramadan/ramadan.json") : "data/ramadan/ramadan.json", true);
        r.timeout = 15000;
        r.onload = function () {
            RW.loading = false;
            try { var j = JSON.parse(r.responseText); if (j && j.items && j.items.length) { RW.data = j.items; rwSync(true); } } catch (e) {}
        };
        r.onerror = r.ontimeout = function () { RW.loading = false; };
        r.send();
    }
    /* v8.7.87: two live items inside the same widget (same look, same size): the Iftar / Suhoor countdown, and on the odd nights of the last ten the
       Laylat al-Qadr reminder. They are shown every third rotation (25 s each), the countdown is refreshed every 30 s while it is on screen. */
    function hmx(ms) {
        var m = Math.max(0, Math.round(ms / 60000)), h = Math.floor(m / 60), r = m % 60, a = APL.lang === "ar";
        if (!h) return dg(m) + (a ? " دقيقة" : TX(" min"));
        return dg(h) + (a ? " س " : "h ") + dg(r) + (a ? " د" : "m");
    }
    function rwCountItem(st) {
        var t = times(), now = Date.now(), ar = rwAr(), f = t.fajr, m = t.maghrib, ms, toIftar;
        if (!f || !m || (st.ph !== "a" && st.ph !== "b")) return null;
        if (now < f) { ms = f - now; toIftar = false; }
        else if (now < m) { ms = m - now; toIftar = true; }
        else { var nf = new Date(f); nf.setDate(nf.getDate() + 1); ms = nf.getTime() - now; toIftar = false; }   /* same wall-clock Fajr tomorrow (DST-safe) */
        var h = hmx(ms);
        return toIftar
            ? { k: "count", ph: st.ph, ar: "باقي " + h + " على أذان المغرب والإفطار", en: h + " until the Maghrib call and Iftar", sar: "عدّاد الإفطار", sen: "Iftar countdown" }
            : { k: "count", ph: st.ph, ar: "باقي " + h + " على أذان الفجر ونهاية السحور", en: h + " until Fajr and the end of Suhoor", sar: "عدّاد السحور", sen: "Suhoor countdown" };
    }
    function rwOddItem(st) {
        if (st.ph !== "b") return null;
        var t = times(), now = Date.now(), after = !!(t.maghrib && now >= t.maghrib), n = st.preview ? st.day : (after ? st.day : st.day + 1);
        if ([21, 23, 25, 27, 29].indexOf(n) < 0) return null;
        var ar = rwAr(), when = st.preview || after;
        return { k: "odd", ph: "b",
            ar: (when ? "الليلة هي ليلة " : "الليلة بعد المغرب هي ليلة ") + dg(n) + " من رمضان، من الليالي الوترية في العشر الأواخر، وهي أرجى ليالي ليلة القدر. أكثر من الدعاء: اللهم إنك عفو تحب العفو فاعف عني.",
            en: (when ? "Tonight is the " : "Tonight, after Maghrib, is the ") + n + ordSuffix(n) + " night of Ramadan, an odd night of the last ten and among the most likely for Laylat al-Qadr. Make much dua: O Allah, You are Forgiving and love to forgive, so forgive me.",
            sar: "الليالي الوترية في العشر الأواخر", sen: "Odd nights of the last ten" };
    }
    function ordSuffix(n) { return n % 10 === 1 && n !== 11 ? "st" : n % 10 === 3 && n !== 13 ? "rd" : "th"; }
    function rwPick(st) {
        var items = RW.data, ph = st.ph === "pre" ? "a" : st.ph, r = Math.random(), kind = null, pool, i;
        function inPh(x) { return x.ph === ph && RW.recent.indexOf(x) < 0; }
        if (ph === "a") kind = r < 0.3 ? "dua" : (r < 0.64 ? "fadl" : "tip");
        pool = items.filter(function (x) { return inPh(x) && (!kind || x.k === kind); });
        if (!pool.length) pool = items.filter(inPh);
        if (!pool.length) { RW.recent = RW.recent.filter(function (x) { return x.ph !== ph; }); pool = items.filter(function (x) { return x.ph === ph; }); }
        if (!pool.length) return null;
        i = pool[Math.floor(Math.random() * pool.length)];
        RW.recent.push(i);
        if (RW.recent.length > 40) RW.recent.shift();
        return i;
    }
    /* v8.7.41: centred above the apps row. Measured live: never over the focused app's name / description (it slides to the free side),
       and always a clear 16px gap under the status column (prayer card, tasks): it is pushed down toward the apps row and shortened. */
    function rwInFrame() { return !!(RW.el && ((RW.el.closest && RW.el.closest(".statusx")) || (RW.el.parentNode && String(RW.el.parentNode.className).indexOf("statusx") > -1))); }   /* v8.9.8: inside the unified Home widget the card is a layer, placed by the widget (v8.9.9: the corner slot counts too — it lives inside .statusx but the card's own parent is .sx-corner) */
    function rwGap() {
        var el = RW.el, doc = global.document;
        if (rwInFrame()) return;
        if (!el || el.className.indexOf("is-on") < 0 || el.offsetWidth < 1) return;
        el.style.top = ""; el.style.height = ""; el.style.left = "440px"; el.style.right = "auto";
        el.classList.remove("rw--short"); el.classList.remove("rw--tiny"); el.style.width = "";
        var sc = el.getBoundingClientRect().width / el.offsetWidth || 1, g = 24 * sc, er = el.getBoundingClientRect(), si = doc.querySelector(".shelfinfo"), sx = doc.querySelector(".statusx");
        try {
            if (si && parseFloat(global.getComputedStyle(si).opacity) > 0.05 && (si.textContent || "").replace(/\s+/g, "") !== "") {
                var rg = doc.createRange(); rg.selectNodeContents(si); var rr = rg.getBoundingClientRect();
                if (rr.width > 0 && rr.bottom > er.top && rr.top < er.bottom) {
                    if (rr.left + rr.width / 2 < (er.left + er.width / 2)) { if (er.left < rr.right + g) el.style.left = (440 + (rr.right + g - er.left) / sc) + "px"; }
                    else if (er.right > rr.left - g) el.style.left = (440 - (er.right - rr.left + g) / sc) + "px";
                }
            }
        } catch (e) {}
        er = el.getBoundingClientRect();
        /* v8.7.77: the bottom is tied to the REAL top of the apps row (the dock), not to a fixed number: on the TV the dock and the prayer card
           are not where the desktop layout puts them. The widget always ends 16px above the dock and never touches the prayer card. */
        var dk = doc.querySelector(".dock"), dr = dk ? dk.getBoundingClientRect() : null, base = parseFloat(global.getComputedStyle(el).top) || 0, tb = dr && dr.width > 0 ? dr.top - g : er.bottom;
        if (dk) { var tl = dk.querySelectorAll(".tile"), ti; for (ti = 0; ti < tl.length; ti++) { var tr0 = tl[ti].getBoundingClientRect(); if (tr0.width > 0 && tr0.top - g < tb) tb = tr0.top - g; } }
        var it0;
        for (it0 = 0; it0 < 3 && Math.abs(er.bottom - tb) > 1; it0++) { base -= (er.bottom - tb) / sc; el.style.top = base + "px"; er = el.getBoundingClientRect(); }
        if (sx) {
            var sr = sx.getBoundingClientRect();
            if (sr.width > 0 && sr.right > er.left && sr.left < er.right && er.top < sr.bottom + g) {
                /* 1. not enough height under the prayer card: slide the widget sideways, clear of the card, if there is room for 640px or more */
                var sw = global.innerWidth || 1920, W = el.offsetWidth, room, nl = null, nw = null;
                if (sr.left + sr.width / 2 < sw / 2) { room = (sw - 30 * sc) - (sr.right + g); if (room / sc >= 640) { nw = Math.min(W, room / sc); nl = sr.right + g; } }
                else { room = (sr.left - g) - 30 * sc; if (room / sc >= 640) { nw = Math.min(W, room / sc); nl = sr.left - g - nw * sc; } }
                if (nl !== null) {
                    el.style.width = nw + "px";
                    el.style.left = (440 + (nl - er.left) / sc) + "px";
                    er = el.getBoundingClientRect();
                    try {
                        var si2 = doc.querySelector(".shelfinfo");
                        if (si2 && parseFloat(global.getComputedStyle(si2).opacity) > 0.05 && (si2.textContent || "").replace(/\s+/g, "") !== "") {
                            var rg2 = doc.createRange(); rg2.selectNodeContents(si2); var r2 = rg2.getBoundingClientRect();
                            if (r2.width > 0 && r2.bottom > er.top && r2.top < er.bottom && r2.left < er.right && r2.right > er.left) nl = null;
                        }
                    } catch (e) {}
                }
                /* 2. no room beside it (or the focused app's description is there): keep it centred and shorten it between the card and the dock */
                if (nl === null) {
                    el.style.width = ""; el.style.left = "440px";
                    var avail = Math.floor((tb - (sr.bottom + g)) / sc), h = Math.max(70, Math.min(172, avail));
                    el.style.top = (base + (172 - h)) + "px"; el.style.height = h + "px";
                    if (h < 160) el.classList.add("rw--short");
                    if (h < 112) el.classList.add("rw--tiny");
                }
            }
        }
    }
    function rwFit() {
        var t = RW.el && RW.el.querySelector(".rw__text"), b = RW.el && RW.el.querySelector(".rw__body");
        if (!t || !b) return;
        var fs = 28, tr = RW.el.querySelector(".rw__tr");
        t.style.fontSize = fs + "px"; if (tr) tr.style.fontSize = Math.round(fs * 0.68) + "px";
        var floor = RW.el.classList.contains("rw--short") ? 12 : 15;
        while (fs > floor && b.scrollHeight > b.clientHeight + 1) {
            fs -= 1;
            t.style.fontSize = fs + "px"; if (tr) tr.style.fontSize = Math.max(floor - 1, Math.round(fs * 0.68)) + "px";
        }
        /* a very long item (e.g. Sayyid al-Istighfar): still too tall at the smallest size, so the English line goes and the Arabic text with its source stays */
        if (tr && tr.style.display !== "none" && b.scrollHeight > b.clientHeight + 1) { tr.style.display = "none"; }
    }
    function rwPaint(st, fresh) {
        var el = rwBuild(), ar = rwAr(), it = RW.cur, kindTxt, dayTxt;
        if (!it) return;
        el.className = "rw rw--" + (RW.lantern ? "lantern" : "crescent") + (it.k === "qadr" ? " rw--qadr" : "") + " is-on";
        el.querySelector(".rw__art").innerHTML = RW.lantern ? RW_LANTERN : RW_CRESCENT;
        kindTxt = it.k === "count" ? (ar ? "الإفطار والسحور" : TX("Iftar and Suhoor")) : it.k === "odd" ? (ar ? "ليلة وترية" : TX("Odd night")) : it.k === "qadr" ? (ar ? "ليلة القدر" : TX("Laylat al-Qadr")) : it.k === "eid" ? (ar ? "العيد" : TX("Eid")) : it.k === "qiyam" ? (ar ? "قيام الليل" : TX("Night prayer")) : it.k === "fadl" ? (ar ? "فضل رمضان" : TX("Virtue of Ramadan")) : it.k === "dua" ? (ar ? "دعاء" : TX("Dua")) : (ar ? "نصيحة رمضانية" : TX("Ramadan tip"));
        dayTxt = st.ph === "pre" ? (ar ? "رمضان غدًا إن شاء الله" : TX("Ramadan begins tomorrow, God willing")) :
            st.ph === "c" ? ((ar ? "عيد الفطر · اليوم " : TX("Eid al-Fitr · Day ")) + dg(st.day)) :
            st.ph === "d" ? ((ar ? "عيد الأضحى · اليوم " : TX("Eid al-Adha · Day ")) + dg(st.day)) :
            (ar ? "رمضان · اليوم " : TX("Ramadan · Day ")) + dg(st.day) + (st.ph === "b" ? (ar ? " · العشر الأواخر" : TX(" · last ten nights")) : "");
        if (st.preview) dayTxt += ar ? " · معاينة" : TX(" · preview");
        el.querySelector(".rw__kind").textContent = kindTxt;
        el.querySelector(".rw__day").textContent = dayTxt;
        var tx = el.querySelector(".rw__text"), tr = el.querySelector(".rw__tr");
        /* v8.7.55: English UI: the widget is fully English (the English text is the main text, no Arabic, same phase rules) */
        tx.textContent = ar ? it.ar : (it.en || it.ar); tx.setAttribute("dir", ar ? "rtl" : "ltr");
        tr.textContent = ""; tr.style.display = "none";
        el.querySelector(".rw__src").textContent = ar ? it.sar : it.sen;
        rwGap(); rwFit();
        global.setTimeout(function () { rwGap(); rwFit(); }, 400);
    }
    /* v8.7.75: Ramadan decorations along the top of the Home Screen (above the wallpaper, under every widget) and a small crescent in
       the wisdom window. Both follow the same switch as the Ramadan widget: on by themselves while it is Ramadan (and the
       day before it), off with Ramadan Widget = Off, and shown outside Ramadan by Ramadan Widget Preview. Not in the Eid days. */
    var RD = { el: null, on: false, gt: "" };
    function rdOn() { if (rwPref("ramadanDeco") === false) return false; var st = rwState(); return !!st && st.ph !== "c" && st.ph !== "d"; }
    var RD_CRES = '<svg class="hk-cres" viewBox="0 0 120 120" aria-hidden="true"><path d="M78 14A47 47 0 1 0 106 80A38 38 0 1 1 78 14Z" fill="#f3c969"/><path d="M92 34l3.2 7.4 8 .8-6 5.4 1.8 7.9-7-4.1-7 4.1 1.8-7.9-6-5.4 8-.8z" fill="#fff3c4"/></svg>';
    /* the Egyptian Ramadan bunting (khayameya-style fabric triangles on ropes), drawn here in SVG: four flag designs reused with <use> */
    function rdCoins(cols) {
        var o = "", i, f = [0.14, 0.34, 0.54, 0.74, 0.92], x, y;
        for (i = 0; i < f.length; i++) {
            x = -28 + 28 * f[i] - 3; y = 70 * f[i]; o += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="2.8" fill="' + cols[i % cols.length] + '"/>';
            x = 28 - 28 * f[i] + 3; o += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="2.8" fill="' + cols[(i + 2) % cols.length] + '"/>';
        }
        return o;
    }
    function rdDefs() {
        var C = ["#f3c969", "#fff3c4", "#e9b43a", "#ffffff", "#f3c969"], T = "M-28 0H28L0 70Z";
        return '<defs>' +
            '<linearGradient id="rdg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b0"/><stop offset=".55" stop-color="#f0c35a"/><stop offset="1" stop-color="#c8902a"/></linearGradient>' +
            '<radialGradient id="rdh" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff0b0" stop-opacity=".95"/><stop offset=".5" stop-color="#ffd978" stop-opacity=".4"/><stop offset="1" stop-color="#ffd978" stop-opacity="0"/></radialGradient>' +
            '<g id="rdf1"><path d="' + T + '" fill="#c81e1e" stroke="#f3c969" stroke-width="1.5"/><path d="M-19 5H19L0 49Z" fill="none" stroke="#fbe9c4" stroke-width="1.8"/>' +
              '<ellipse cx="0" cy="22" rx="7" ry="11" fill="#f6c93a"/><path d="M1 12Q-11 24 0 36" stroke="#fbe9c4" stroke-width="3" fill="none"/><circle cx="0" cy="43" r="3" fill="#fbe9c4"/>' + rdCoins(C) + '</g>' +
            '<g id="rdf2"><path d="' + T + '" fill="#b3202a" stroke="#f3c969" stroke-width="1.5"/>' +
              '<path d="M0 8L5 18L16 14L11 24L21 29L10 33L12 44L2 38L-3 48L-6 37L-17 40L-11 30L-21 25L-10 21L-12 10L-2 16Z" fill="#fbf1de"/><circle cx="0" cy="27" r="5" fill="#c81e1e"/><circle cx="0" cy="27" r="2" fill="#f3c969"/>' + rdCoins(C) + '</g>' +
            '<g id="rdf3"><path d="' + T + '" fill="#8f1620" stroke="#f3c969" stroke-width="1.5"/>' +
              '<path d="M-18 6Q-6 18 -18 26Q-4 30 -8 42M18 6Q6 18 18 26Q4 30 8 42" stroke="#fbe9c4" stroke-width="4" fill="none" stroke-linecap="round"/>' +
              '<path d="M-10 4L0 22L10 4" stroke="#f3c969" stroke-width="3.5" fill="none"/><path d="M-5 38L0 50L5 38" stroke="#f3c969" stroke-width="3" fill="none"/>' + rdCoins(C) + '</g>' +
            '<g id="rdf4"><path d="' + T + '" fill="#d9442a" stroke="#f3c969" stroke-width="1.5"/>' +
              '<path d="M-20 6L0 30L20 6M-14 22L0 40L14 22" stroke="#f6c93a" stroke-width="3.5" fill="none"/><path d="M-8 6L0 17L8 6" stroke="#fbe9c4" stroke-width="3" fill="none"/>' +
              '<circle cx="0" cy="50" r="3.5" fill="#fbe9c4"/>' + rdCoins(C) + '</g>' +
            /* gold hanging pieces (the reference: laser-cut lanterns, stars and a crescent on thin strings) */
            '<g id="rdL1"><circle cx="0" cy="3" r="3.5" fill="none" stroke="url(#rdg)" stroke-width="2"/><path d="M-9 14Q0 5 9 14Z" fill="url(#rdg)"/><rect x="-11" y="14" width="22" height="4" rx="2" fill="url(#rdg)"/>' +
              '<path d="M-10 18C-24 28 -22 46 -10 54H10C22 46 24 28 10 18Z" fill="url(#rdg)" stroke="#a9741a" stroke-width="1"/><path d="M-4 20C-12 30 -11 44 -4 52M4 20C12 30 11 44 4 52M0 18V54" stroke="#a9741a" stroke-width="1.4" fill="none"/>' +
              '<rect x="-12" y="54" width="24" height="4" rx="2" fill="url(#rdg)"/><path d="M-5 58L0 68L5 58Z" fill="url(#rdg)"/></g>' +
            '<g id="rdL2"><circle cx="0" cy="3" r="3.5" fill="none" stroke="url(#rdg)" stroke-width="2"/><path d="M-14 20L0 8L14 20Z" fill="url(#rdg)"/>' +
              '<path d="M-16 20H16V58H-16Z" fill="url(#rdg)" stroke="#a9741a" stroke-width="1"/><path d="M-10 25H10V54H-10Z" fill="#7a4d10" fill-opacity=".55"/><path d="M-5 25V54M0 25V54M5 25V54" stroke="#ffe9a0" stroke-width="1.6"/>' +
              '<rect x="-18" y="58" width="36" height="4" rx="2" fill="url(#rdg)"/></g>' +
            '<g id="rdS"><path d="M0-15L4.4-4.7L15-4.6L6.4 2.2L9.5 12.4L0 6.3L-9.5 12.4L-6.4 2.2L-15-4.6L-4.4-4.7Z" fill="url(#rdg)" stroke="#a9741a" stroke-width=".8"/></g>' +
            '<g id="rdM"><path d="M14-34A38 38 0 1 0 36 22A31 31 0 1 1 14-34Z" fill="url(#rdg)" stroke="#a9741a" stroke-width="1"/></g>' +
            '</defs>';
    }
    /* thin strings with small gold beads, at different lengths; the piece hangs from the end */
    var rdN = 0;
    /* the top rope of the bunting: a quadratic curve per 480 px (y 2 at the posts, 44 at the control point, so about 23 at the lowest) */
    function rdRopeY(x) { var t = (x % 480) / 480; return (1 - t) * (1 - t) * 2 + 2 * (1 - t) * t * 44 + t * t * 2; }
    function rdHang(x, len, id, dy) {
        var y0 = rdRopeY(x), yEnd = y0 + len, o = '<path d="M' + x + ' ' + y0.toFixed(1) + 'V' + yEnd.toFixed(1) + '" stroke="#e9b43a" stroke-width="1.6" stroke-opacity=".9"/>', y,
            cy = yEnd + (dy || 0) + (id.charAt(2) === "L" ? 34 : 0), r = id === "rdM" ? 62 : id === "rdS" ? 30 : 40;
        for (y = y0 + 12; y < yEnd - 6; y += 15) o += '<circle cx="' + x + '" cy="' + y.toFixed(1) + '" r="2.4" fill="#f3c969"/>';
        /* the glow is its own circle so a CSS opacity animation can pulse it, each piece on its own beat */
        var st = 'style="animation-delay:-' + ((rdN * 0.61) % 2).toFixed(2) + 's;animation-duration:' + (1.4 + (rdN % 4) * 0.4).toFixed(1) + 's"';
        o += '<circle class="rd-glow" cx="' + x + '" cy="' + cy.toFixed(1) + '" r="' + Math.round(r * 1.25) + '" fill="url(#rdh)" ' + st + '/>';
        rdN++;
        return o + '<g class="rd-piece" ' + st + '><use href="#' + id + '" xlink:href="#' + id + '" transform="translate(' + x + ' ' + (yEnd + (dy || 0)).toFixed(1) + ')"/></g>';
    }
    function rdRope(y0, yc, off, step, firstId) {
        var o = "", seg, k, t, x, y, dx, dy, ang, n = 0, x0, x1;
        for (seg = -1; seg < 4; seg++) {
            x0 = off + seg * 480; x1 = x0 + 480;
            o += '<path d="M' + x0 + ' ' + y0 + 'Q' + (x0 + 240) + ' ' + yc + ' ' + x1 + ' ' + y0 + '" stroke="#d9a63a" stroke-width="3.5" fill="none"/>';
            for (k = 0; k < step.n; k++) {
                t = step.t0 + k * step.dt; if (t > 0.96) break;
                x = x0 + 480 * t; y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * yc + t * t * y0;
                dx = 480; dy = 2 * (1 - t) * (yc - y0) + 2 * t * (y0 - yc); ang = Math.atan2(dy, dx) * 180 / Math.PI;
                if (x < -30 || x > 1950) continue;
                o += '<use href="#rdf' + (1 + ((n + firstId) % 4)) + '" xlink:href="#rdf' + (1 + ((n + firstId) % 4)) + '" transform="translate(' + x.toFixed(1) + ' ' + (y + 1).toFixed(1) + ') rotate(' + ang.toFixed(1) + ')"/>';
                n++;
            }
        }
        return o;
    }
    function rdBuild() {
        if (RD.el) return RD.el;
        var el = global.document.createElement("div");
        el.id = "rw-deco"; el.setAttribute("aria-hidden", "true");
        el.innerHTML = '<svg viewBox="0 0 1920 230" preserveAspectRatio="none" aria-hidden="true" xmlns:xlink="http://www.w3.org/1999/xlink">' + rdDefs() +
            rdRope(2, 44, 0, { n: 5, t0: 0.1, dt: 0.2 }, 0) + rdRope(30, 70, 240, { n: 4, t0: 0.12, dt: 0.25 }, 2) +
            rdHang(96, 105, "rdL1") + rdHang(192, 55, "rdS", 12) + rdHang(288, 135, "rdL2") + rdHang(384, 70, "rdS", 12) + rdHang(576, 85, "rdM", 30) + rdHang(672, 55, "rdS", 12) + rdHang(768, 120, "rdL1") + rdHang(864, 60, "rdS", 12) +
            rdHang(1056, 130, "rdL2") + rdHang(1152, 70, "rdS", 12) + rdHang(1248, 110, "rdL1") + rdHang(1344, 55, "rdS", 12) + rdHang(1536, 140, "rdL2") + rdHang(1632, 65, "rdS", 12) + rdHang(1728, 115, "rdL1") + rdHang(1824, 75, "rdS", 12) + '</svg>';
        global.document.body.appendChild(el);
        RD.el = el; return el;
    }
    /* v8.7.75: the greeting under the clock card: "Ramadan Kareem" in Ramadan (and the day before it), "Eid Mubarak" in the 3 Eid days */
    function rdGreetText() {
        var st = rwState(), ar = APL.lang === "ar";
        if (!st) return "";
        return (st.ph === "c" || st.ph === "d") ? (ar ? "عيد مبارك" : TX("Eid Mubarak")) : (ar ? "رمضان كريم" : TX("Ramadan Kareem"));
    }
    /* v8.7.87: a small ornament hanging over the clock card: a lantern (fanous) in Ramadan, a star at Eid. It is a separate fixed element that only READS the card's position,
       so the card is never moved, resized or restyled. Shown only on the Home screen and only for those occasions (Ramadan decorations setting still applies). */
    var DC = { el: null, kind: "" };
    var DC_LANTERN = '<svg viewBox="0 0 40 70" width="34" height="60" aria-hidden="true"><line x1="20" y1="0" x2="20" y2="14" stroke="#c9a24a" stroke-width="1.6"/><path d="M14 14h12l-2 6H16z" fill="#e8c46a"/><path d="M12 20h16l3 8v16l-3 8H12l-3-8V28z" fill="#f3c969" fill-opacity="0.35" stroke="#e8c46a" stroke-width="2"/><ellipse cx="20" cy="38" rx="4.2" ry="7" fill="#ffd978"/><path d="M12 52h16l-3 6H15z" fill="#e8c46a"/><circle cx="20" cy="62" r="2.6" fill="#e8c46a"/></svg>';
    var DC_STAR = '<svg viewBox="0 0 48 48" width="46" height="46" aria-hidden="true"><g fill="#ffd978" stroke="#e8c46a" stroke-width="1.3" stroke-linejoin="miter"><rect x="9" y="9" width="30" height="30"/><rect x="9" y="9" width="30" height="30" transform="rotate(45 24 24)"/></g><circle cx="24" cy="24" r="5.5" fill="#b8862b" fill-opacity=".55" stroke="#e8c46a" stroke-width="1.3"/></svg>';
    var DC_MOON = '<svg viewBox="0 0 48 48" width="46" height="46" aria-hidden="true"><path d="M31 6a19 19 0 1 0 11 33A15 15 0 0 1 31 6z" fill="#ffd978" stroke="#e8c46a" stroke-width="1.4" stroke-linejoin="round"/><path d="M38 14l1.4 2.9 3.2.4-2.3 2.2.6 3.2-2.9-1.5-2.9 1.5.6-3.2-2.3-2.2 3.2-.4z" fill="#fff3c4"/></svg>';
    var DC2 = { el: null, kind: "" };
    function dcSync() {
        var body = global.document.body, st = rwState(), card = global.document.querySelector(".status"), digits = global.document.getElementById("hcT"), kind = "";
        if (st && rwPref("ramadanDeco") !== false) kind = (st.ph === "c" || st.ph === "d") ? "star" : "lantern";
        if (!kind || !card) { if (DC.el) DC.el.style.display = "none"; if (DC2.el) DC2.el.style.display = "none"; return; }
        var k = body.offsetWidth ? body.getBoundingClientRect().width / body.offsetWidth : 1, r = card.getBoundingClientRect(), bx = body.getBoundingClientRect(), by = bx.top, bl = bx.left;
        if (!r.width || !k) return;
        var top = (r.top - by) / k;
        /* 1) the lantern (Ramadan only): hangs at the right of the card top edge */
        if (kind === "lantern") {
            if (!DC.el) { DC.el = global.document.createElement("div"); DC.el.id = "rw-clockdeco"; DC.el.setAttribute("aria-hidden", "true"); body.appendChild(DC.el); }
            if (DC.kind !== kind) { DC.kind = kind; DC.el.innerHTML = DC_LANTERN; DC.el.className = "dc-lantern"; }
            DC.el.style.display = "block";
            DC.el.style.left = Math.round((r.left + r.width - bl) / k - 70) + "px";
            DC.el.style.top = Math.round(Math.max(0, top - 54)) + "px";
        } else if (DC.el) { DC.el.style.display = "none"; DC.kind = ""; }
        /* 2) above the clock digits: the crescent in Ramadan, the 8-point star and the crescent at Eid */
        if (!DC2.el) { DC2.el = global.document.createElement("div"); DC2.el.id = "rw-clockdeco2"; DC2.el.setAttribute("aria-hidden", "true"); body.appendChild(DC2.el); }
        if (DC2.kind !== kind) { DC2.kind = kind; DC2.el.innerHTML = kind === "star" ? DC_STAR + DC_MOON : DC_MOON; DC2.el.className = "dc-" + kind; }
        var d = digits ? digits.getBoundingClientRect() : r, w = kind === "star" ? 96 : 46;
        try { if (digits && digits.firstChild && global.document.createRange) { var rg = global.document.createRange(); rg.selectNodeContents(digits); var rr = rg.getBoundingClientRect(); if (rr.width) d = rr; } } catch (eRg) {}
        DC2.el.style.display = "block";
        DC2.el.style.left = Math.round((d.left + d.width / 2 - bl) / k - w / 2) + "px";
        DC2.el.style.top = Math.round((d.top - by) / k - 54) + "px";
    }
    function rdSync() {
        try { dcSync(); } catch (eDc) {}
        var on = rdOn(), body = global.document.body, gt = rdGreetText();
        if (on) { rdBuild(); body.classList.add("rd-on"); } else { body.classList.remove("rd-on"); }
        var ge = global.document.getElementById("hcGreet");
        if (ge && ge.textContent !== gt) ge.textContent = gt;
        if (on !== RD.on || gt !== RD.gt) { RD.on = on; RD.gt = gt; try { if (APL.hekamRepaint) APL.hekamRepaint(); } catch (e) {} }
    }
    function rwSync(rotate) {
        var st = rwState(), body = global.document.body;
        rdSync();
        if (!st) {
            if (RW.el) { RW.el.className = "rw"; }
            if (RW.on) { RW.on = false; body.classList.remove("rw-on"); try { if (APL.hekamRefit) APL.hekamRefit(); } catch (e) {} }
            return;
        }
        if (!RW.data) { rwLoad(); return; }
        var key = st.ph + st.day + (st.preview ? "p" : "") + (rwAr() ? "a" : "e");
        if (rotate || !RW.cur || key !== RW.key) {
            if (rotate || !RW.cur || RW.cur.ph !== (st.ph === "pre" ? "a" : st.ph)) {
                RW.n = (RW.n || 0) + 1;
                var dyn = (RW.n % 3 === 1) ? rwCountItem(st) : ((RW.n % 3 === 2) ? rwOddItem(st) : null);
                RW.cur = dyn || rwPick(st);
                /* the lantern: sometimes in the first 5 days (most of the time then), never after them */
                RW.lantern = (st.ph === "pre" || (st.ph === "a" && st.day <= 5)) && (!RW.el || RW.el.className.indexOf("is-on") < 0 || Math.random() < 0.7);
            }
            RW.key = key;
        }
        rwPaint(st);
        try { if (APL.homeStatus && APL.homeStatus.adopt && !rwInFrame()) APL.homeStatus.adopt(); } catch (eA) {}
        if (!RW.on) { RW.on = true; body.classList.add("rw-on"); try { if (APL.hekamRefit) APL.hekamRefit(); } catch (e) {} }
    }
    /* v8.7.77: the apps row can move after the widget was placed (the TV lays it out later, the focused tile grows): a light live check every
       1.5 s while the widget shows; it only re-places the widget when its bottom is less than 8px above the row or it touches the prayer card. */
    function rwLive() {
        var el = RW.el, doc = global.document;
        if (!el || el.className.indexOf("is-on") < 0 || doc.hidden || el.offsetWidth < 1 || rwInFrame()) return;
        var dk = doc.querySelector(".dock"); if (!dk) return;
        var er = el.getBoundingClientRect(), dr = dk.getBoundingClientRect(), sc = er.width / el.offsetWidth || 1, top = dr.top, tl = dk.querySelectorAll(".tile"), i, sx = doc.querySelector(".statusx"), bad = false;
        for (i = 0; i < tl.length; i++) { var t0 = tl[i].getBoundingClientRect(); if (t0.width > 0 && t0.top < top) top = t0.top; }
        if (dr.width > 0 && er.bottom > top - 8 * sc) bad = true;
        if (sx) { var sr = sx.getBoundingClientRect(); if (sr.width > 0 && sr.right > er.left && sr.left < er.right && er.top < sr.bottom + 8 * sc && er.bottom > sr.top) bad = true; }
        if (bad) { rwGap(); rwFit(); }
    }
    /* v8.9.108 (audit): both timers run on the shared APL.timers (skipped while the launcher is hidden, one wake-up for the lot); the raw
       setInterval stays only as the fallback when timers.js is missing. rwLive and the count refresh still check document.hidden themselves. */
    function rwEvery(name, ms, fn) { if (APL.timers && APL.timers.every) APL.timers.every(name, ms, fn); else global.setInterval(fn, ms); }
    rwEvery("ramadanLive", 1500, rwLive);
    rwEvery("ramadanCount", 30000, function () {
        try { if (RW.cur && RW.cur.k === "count" && !global.document.hidden && RW.el && RW.el.className.indexOf("is-on") > -1) { var st = rwState(), c = st && rwCountItem(st); if (c) { RW.cur = c; rwPaint(st); } } } catch (e) {}
    });
    function rwRotate() { if (!global.document.hidden) rwSync(true); }
    if (APL.timers && APL.timers.every) APL.timers.every("ramadanWidget", 25000, rwRotate);
    else global.setInterval(rwRotate, 25000);
    ["ramadanDeco"].forEach(function (k) { try { APL.sys.onPref(k, function () { rdSync(); }); } catch (e) {} });
    ["eidFireworks"].forEach(function (k) { try { APL.sys.onPref(k, function () { if (rwPref(k) === false) { try { APL.fireworks.stop(); } catch (e) {} } else { FW.was = false; fwEidAt = 0; } }); } catch (e) {} });
    ["ramadanWidget", "ramadanWidgetPreview"].forEach(function (k) { try { APL.sys.onPref(k, function () { RW.cur = null; fwEidAt = 0; rwSync(true); }); } catch (e) {} });
    global.document.addEventListener("visibilitychange", function () { if (!global.document.hidden) rwSync(false); });
    global.setTimeout(function () { rwSync(false); }, 5000);
    /* ============================================================
       v8.7.75 - EID FIREWORKS. Only in the 3 days of Eid al-Fitr (rwState phase "c", the same Eid detection as the Eid greeting and widget;
       Settings > Ramadan Widget Preview "Eid" shows them any day; Ramadan Widget = Off turns them off). Once each time the Home Screen
       opens (the app starts on it, or you come back to it from a page), 2.5 seconds after it is up: a few rockets rise from the bottom and
       burst near the top. One canvas (1280x720 stretched to the screen, 30 frames a second), no images, about 7 seconds; it is removed
       the moment the Home Screen is left, the page is hidden or the show ends, and nothing runs in between except a 500 ms home check.
       ============================================================ */
    var FW = { max: 0, flashes: [], cv: null, raf: 0, t0: 0, last: 0, rockets: [], parts: [], wait: 0, was: false, plan: 0, until: 0 };
    var FW_COVER = ["mode-grid", "mode-full", "has-aplpage", "has-settings", "has-cc", "has-search", "has-quran", "blackout-active", "has-blackout", "screensaver-active", "mihrab-active"];
    function fwHome() {
        var b = global.document.body, cl = b.classList, i;
        if (global.document.hidden || !cl.contains("mode-shelf")) return false;
        for (i = 0; i < FW_COVER.length; i++) if (cl.contains(FW_COVER[i])) return false;
        return !global.document.documentElement.classList.contains("apl-away");
    }
    function fwStop() {
        if (FW.raf) { global.cancelAnimationFrame(FW.raf); FW.raf = 0; }
        if (FW.wait) { global.clearTimeout(FW.wait); FW.wait = 0; }
        if (FW.cv && FW.cv.parentNode) FW.cv.parentNode.removeChild(FW.cv);
        FW.cv = null; FW.rockets = []; FW.parts = []; FW.flashes = [];
    }
    var FW_COLS = ["255,190,70", "255,80,90", "90,190,255", "140,255,150", "255,110,220", "255,235,190"], FW_W = 1280, FW_H = 720, FW_CAP = 600;
    /* launch times of the 10 rockets, a little uneven so the show does not tick like a clock */
    var FW_AT = [0, 380, 800, 1150, 1650, 2000, 2500, 2850, 3350, 3800];
    function fwLaunch() {
        FW.rockets.push({ x: 110 + ((FW.plan * 3 + 1) % 5) * 215 + Math.random() * 150, y: FW_H, ty: 110 + Math.random() * 190, vx: (Math.random() - 0.5) * 0.6, c: FW_COLS[Math.floor(Math.random() * FW_COLS.length)], willow: Math.random() < 0.3 });
    }
    function fwAdd(o) { if (FW.parts.length < FW_CAP) { FW.parts.push(o); if (FW.parts.length > FW.max) FW.max = FW.parts.length; } }
    /* a burst: a short white flash, then a round shell of thin sparks of nearly the same speed (a few faster or slower), which drag and gravity
       bend down; a "willow" burst has gold sparks that live longer and droop more; a few slow glitter sparks stay in the middle */
    function fwBurst(r) {
        var n = r.willow ? 56 : 78, i, a, sp, base = 2.8 + Math.random() * 2.2, col = r.willow ? "255,200,90" : r.c;
        FW.flashes.push({ x: r.x, y: r.y, l: 1, big: 70 + base * 14 });
        for (i = 0; i < n; i++) {
            a = i / n * 6.2832 + Math.random() * 0.09; sp = base * (0.9 + Math.random() * 0.2) * (Math.random() < 0.12 ? 0.55 : 1);
            fwAdd({ x: r.x, y: r.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, d: r.willow ? 0.0075 + Math.random() * 0.004 : 0.011 + Math.random() * 0.007, c: col, g: r.willow ? 0.075 : 0.05, w: 0.9 + Math.random() * 0.9 });
        }
        for (i = 0; i < 10; i++) {
            a = Math.random() * 6.2832; sp = Math.random() * 1.2;
            fwAdd({ x: r.x, y: r.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.85, d: 0.02, c: "255,245,215", g: 0.03, w: 1.2, tw: true });
        }
    }
    function fwFrame(ts) {
        FW.raf = 0;
        if (!FW.cv) return;
        if (!fwHome()) { fwStop(); return; }
        FW.raf = global.requestAnimationFrame(fwFrame);
        if (ts - FW.last < 33) return;
        FW.last = ts;
        var g = FW.cv.getContext("2d"), i, r, p, el = ts - FW.t0, k, f, gr, col;
        g.globalCompositeOperation = "destination-out"; g.fillStyle = "rgba(0,0,0,0.2)"; g.fillRect(0, 0, FW_W, FW_H);
        g.globalCompositeOperation = "lighter"; g.lineCap = "round";
        while (FW.plan < FW_AT.length && el > FW_AT[FW.plan]) { fwLaunch(); FW.plan++; }
        for (i = FW.rockets.length - 1; i >= 0; i--) {
            r = FW.rockets[i];
            g.strokeStyle = "rgba(255,225,170,0.8)"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(r.x - r.vx * 3, r.y + 14); g.lineTo(r.x, r.y); g.stroke();
            fwAdd({ x: r.x, y: r.y + 4, vx: (Math.random() - 0.5) * 0.7, vy: 0.5 + Math.random() * 0.8, life: 0.5, d: 0.07, c: "255,190,110", g: 0.05, w: 0.9 });
            r.y -= 12 * (0.55 + 0.45 * (r.y - r.ty) / (FW_H - r.ty)) + 2; r.x += r.vx;
            if (r.y <= r.ty) { fwBurst(r); FW.rockets.splice(i, 1); }
        }
        for (i = FW.flashes.length - 1; i >= 0; i--) {
            f = FW.flashes[i]; gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.big * (1.4 - f.l * 0.4));
            gr.addColorStop(0, "rgba(255,250,235," + (0.75 * f.l).toFixed(2) + ")"); gr.addColorStop(1, "rgba(255,230,180,0)");
            g.fillStyle = gr; g.fillRect(f.x - f.big * 1.5, f.y - f.big * 1.5, f.big * 3, f.big * 3);
            f.l -= 0.25; if (f.l <= 0) FW.flashes.splice(i, 1);
        }
        for (i = FW.parts.length - 1; i >= 0; i--) {
            p = FW.parts[i]; k = p.life;
            col = k > 0.82 ? "255,250,235" : (k < 0.22 ? "255,120,40" : p.c);   /* white hot at first, its own colour, then a dying ember */
            g.strokeStyle = "rgba(" + col + "," + (p.tw && ((FW.plan + i) % 3 === 0) ? 0.2 : Math.min(1, k * 1.5)).toFixed(2) + ")";
            g.lineWidth = p.w * (0.6 + k * 0.6); g.beginPath(); g.moveTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2); g.lineTo(p.x, p.y); g.stroke();
            p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.978; p.vy *= 0.982; p.life -= p.d;
            if (p.life <= 0) FW.parts.splice(i, 1);
        }
        if (FW.plan >= FW_AT.length && !FW.rockets.length && !FW.parts.length && !FW.flashes.length) { FW.cv.className = "fw-end"; FW.raf = 0; FW.wait = global.setTimeout(fwStop, 700); }
    }
    function fwPlay() {
        fwStop();
        var cv = global.document.createElement("canvas");
        cv.id = "rw-fireworks"; cv.width = FW_W; cv.height = FW_H; cv.setAttribute("aria-hidden", "true");
        global.document.body.appendChild(cv);
        FW.cv = cv; FW.plan = 0; FW.max = 0; FW.t0 = global.performance && global.performance.now ? global.performance.now() : Date.now(); FW.last = 0;
        FW.raf = global.requestAnimationFrame(function (ts) { FW.t0 = ts; fwFrame(ts); });
    }
    function fwEid() { if (rwPref("eidFireworks") === false) return false; var st = rwState(); return !!st && st.ph === "c"; }
    /* v8.9.9 audit: the 500 ms Home check used to work out the Hijri date every time, all year, for a 3-day feature.
       Outside Eid there is nothing to do, and the Eid state is now reused for 5 s (the fireworks start 2.5 s after
       the Home Screen is up anyway, so a few seconds at the Maghrib boundary change nothing). */
    var fwEidAt = 0, fwEidVal = false;
    function fwEidCached() {
        var n = Date.now();
        if (n - fwEidAt < 5000) return fwEidVal;
        fwEidAt = n; fwEidVal = fwEid(); return fwEidVal;
    }
    function fwCheck() {
        if (global.document.hidden) return;
        if (!FW.cv && !FW.wait && !FW.was && !fwEidCached()) return;
        var home = fwHome();
        if (home && !FW.was) {
            FW.was = true;
            if (fwEidCached()) { fwStop(); FW.wait = global.setTimeout(function () { FW.wait = 0; if (fwHome() && fwEid()) fwPlay(); }, 2500); }
        } else if (!home && FW.was) { FW.was = false; fwStop(); }
    }
    global.setInterval(fwCheck, 500);
    global.document.addEventListener("visibilitychange", function () { if (global.document.hidden) { FW.was = false; fwStop(); } });
    APL.fireworks = { maxParts: function () { return FW.max; }, play: fwPlay, stop: fwStop, running: function () { return !!FW.cv; } };
    APL.ramadanWidget = { decoOn: rdOn, crescent: RD_CRES, sync: function () { rwSync(true); }, state: rwState,
        /* for the tests: show item i and say whether its text fits the card at the smallest font */
        _show: function (i) { RW.cur = RW.data[i]; rwPaint(rwState()); var t = RW.el.querySelector(".rw__text"), bd = RW.el.querySelector(".rw__body"); return { fs: parseInt(t.style.fontSize, 10), over: bd.scrollHeight > bd.clientHeight + 1, n: RW.data.length }; } };

    APL.ramadan = { panel: panel, active: active, day: dayNo, state: function () { return S; }, cannon: cannon, cannonStatus: cannonStatus, cannonOn: function () { return S.cannon !== false; } };
})(window);
