/* ============================================================
   prayer-flow.js (v3.5.0) - PRAYER LOCK TIME (was "Prayer Flow"): adhan -> iqama countdown -> Living Mihrab lock -> resume.
   Off by default (Settings > Prayer and Quran > Prayer Lock Time). v8.9.120: the lock screen is the Living Mihrab itself, on the Home
   Screen (screensaver.start({ style: "mihrab", lock: true })), instead of the dark "quiet" screen; the saved choices (apl.pflow) are unchanged. Works only when an iqama time is set for the prayer
   (Prayer page > Adjust Prayer Times > Iqama minutes) and the launcher is in front.
   1) From the adhan: a calm full-screen countdown "iqama in mm:ss".
   2) At the iqama: the Living Mihrab fills the screen for N minutes (10 / 15 / 20), so nobody has to turn the TV off.
   3) Then it lifts by itself and says a short dua. Any key lifts it at once (volume / mute keys are left alone).
   Not touched on purpose: radio, daemon, HDMI, permissions, audio core (it never plays or pauses sound).
   Untested on the TV.
   ============================================================ */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL || !APL.prayer || !APL.prayer.iqama) return;
    var KEY = "apl.pflow", MINS = [10, 15, 20], S = load(), box = null, shown = "", pending = null, skip = "", poll = 0, sec = 0, locked = false;

    function load() {
        var o = null;
        try { o = JSON.parse(global.localStorage.getItem(KEY) || "null"); } catch (e) { o = null; }
        if (!o || typeof o !== "object") o = {};
        o.on = o.on === true; o.min = MINS.indexOf(o.min) >= 0 ? o.min : 10;
        return o;
    }
    function save() { try { global.localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
    function dg(x) { try { return APL.digits ? APL.digits(String(x)) : String(x); } catch (e) { return String(x); } }
    function sk(k) { return k + ":" + new Date().toDateString(); }
    function p2(n) { return (n < 10 ? "0" : "") + n; }
    function mmss(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return dg(Math.floor(s / 60) + ":" + p2(s % 60)); }

    function ensure() {
        if (box) return;
        box = document.createElement("div"); box.className = "pflow";
        box.innerHTML = "<div class=\"pflow__a\"></div><div class=\"pflow__b\"></div>";
        document.body.appendChild(box);
    }
    function show(phase, a, b) {
        ensure();
        box.className = "pflow is-open pflow--" + phase;
        box.children[0].textContent = a || ""; box.children[1].textContent = b || "";
        shown = phase;
    }
    function hide() { if (box) box.className = "pflow"; shown = ""; global.clearInterval(sec); sec = 0; }

    /* v8.9.269: the iqama screen is closed through its own stop(); the screen saver stays the fallback */
    function iqamaOpen() { try { return !!(APL.iqama && APL.iqama.isActive && APL.iqama.isActive()); } catch (e) { return false; } }
    function unlock() {
        if (!locked) return;
        locked = false;
        try { if (iqamaOpen() && APL.iqama.stop) APL.iqama.stop("unlocked"); } catch (e) {}
        try { if (APL.screensaver && APL.screensaver.isActive()) APL.screensaver.stop(); } catch (e2) {}
    }
    function check() {
        if (!S.on || global.document.hidden) { if (shown) hide(); unlock(); return; }
        /* the lock screen was left (any key, or an app took the screen): this prayer's lock is over, it must not start again */
        if (locked && !iqamaOpen() && !(APL.screensaver && APL.screensaver.isActive())) { locked = false; if (pending) skip = sk(pending.key); return; }
        var q = null, now = Date.now();
        try { q = APL.prayer.iqama(); } catch (e) { q = null; }
        if (q && sk(q.key) !== skip) {
            pending = { key: q.key, end: q.at.getTime() };
            var prevPhase = shown;
            show("iqama", APL.enx("الإقامة بعد ") + mmss(q.ms), q.name);
            if (!sec || prevPhase !== "iqama") {
                if (sec) global.clearInterval(sec);
                sec = global.setInterval(check, 1000);
            }
            return;
        }
        if (pending && now >= pending.end && now < pending.end + S.min * 60000 && sk(pending.key) !== skip) {
            var body = global.document.body.classList, blocked = body.contains("has-mushaf-read") || body.contains("quran-audio-active") || body.contains("reels-active") || !!(APL.talawat && APL.talawat.isReelsOpen && APL.talawat.isReelsOpen());
            /* v8.9.269: the iqama window is the launcher's own screen now (js/iqama.js): the mihrab, the prayer's
               name and a countdown read from the wall clock, with a soft lock and a three-second Back to leave. The
               screen saver is kept as the fallback for a build that has no iqama module. */
            if (!locked && !blocked && ((APL.iqama && APL.iqama.start) || (APL.screensaver && APL.screensaver.start))) {
                if (shown) hide();                                   /* the countdown screen gives way to the Mihrab */
                if (APL.iqama && APL.iqama.start) {
                    APL.iqama.start({ key: pending.key, until: pending.end + S.min * 60000 });
                    locked = !!APL.iqama.isActive();
                } else {
                    APL.screensaver.start({ style: "mihrab", lock: true });
                    locked = !!APL.screensaver.isActive();
                }
                if (sec) global.clearInterval(sec);
                sec = locked ? global.setInterval(check, 15000) : 0;
            } else if (!locked && shown) hide();                     /* the Mushaf or the recitation page is open: no lock, and no stale countdown */
            return;
        }
        if (pending && now >= pending.end + S.min * 60000) {
            pending = null;
            var wasLocked = locked;
            unlock();
            if (shown || wasLocked) { hide(); try { APL.toast("تقبّل الله صلاتكم", true); } catch (e) {} }
            return;
        }
        if (shown) hide();
    }
    global.addEventListener("keydown", function (e) {
        if (!shown) return;
        if (e.keyCode === 447 || e.keyCode === 448 || e.keyCode === 449) return;
        e.preventDefault(); e.stopImmediatePropagation();
        if (pending) skip = sk(pending.key);
        hide();
    }, true);
    global.document.addEventListener("visibilitychange", check);
    poll = global.setInterval(function () { if (S.on) check(); }, 15000);

    function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */
    function X(a, e) { return APL.lang === "ar" ? a : TX(e); }
    function panel(focus) {
        APL.alert({
            title: X("وقت قفل الصلاة", "Prayer Lock Time"), focus: focus || 0,
            message: X("عدّاد الإقامة بعد الأذان، وبعدها تظهر شاشة المحراب الحي على الرئيسية طول مدة القفل، وترجع لوحدها.\nلازم تحدد دقايق الإقامة الأول (الإعدادات > شاشة التوقف > وقت الإقامة).\nأي زرار بيرجّع الشاشة فورًا.", "An iqama countdown after the adhan, then the Living Mihrab fills the Home Screen for the lock time and everything returns by itself.\nSet the iqama minutes first (Settings > Screen Saver > Iqama Time).\nAny button brings the screen back at once."),
            buttons: [
                { label: X("وقت قفل الصلاة: ", "Prayer Lock Time: ") + (S.on ? X("شغّال", "On") : X("مقفول", "Off")), run: function () { S.on = !S.on; save(); if (!S.on) hide(); panel(0); } },
                { label: X("مدة القفل: ", "Lock duration: ") + dg(S.min) + X(" دقيقة", " min"), run: function () { S.min = MINS[(MINS.indexOf(S.min) + 1) % MINS.length]; save(); panel(1); } },
                { label: X("خلاص", "Done") }
            ]
        });
    }
    APL.prayerFlow = { panel: panel, state: function () { return S; } };
})(window);
