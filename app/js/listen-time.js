/* ============================================================
   listen-time.js - hours and minutes of Quran listening, today and this month (v8.7.70)

   Counts the radio, the Quran audio page and Surat Al-Kahf (the audio pack), but only
   while the sound is really running: the player must say it is playing AND its play
   position must have moved since the last check (a paused, stalled or buffering stream
   does not count). Eid takbeer IS counted since v8.7.74 (any audio pack item); adhan/alert sounds are not. The radio and the Quran never play
   together, and if they ever did the time is counted once.
   Kept on the screen only (localStorage "apl.listen.v1"), per day, for 62 days.
   ============================================================ */
(function (global) {
    "use strict";
    function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */
    var APL = global.APL = global.APL || {};
    var KEY = "apl.listen.v1", TICK = 2000, MAXSTEP = 6000, KEEP = 62;
    var store = null, dirty = false, lastT = 0, last = { radio: -2, quran: -2, kahf: -2 }, lastSave = 0, n = 0, wasOn = false;

    function pad(x) { return (x < 10 ? "0" : "") + x; }
    function dayKey(d) {
        /* v8.9.108 (audit): no date given = "today" = the app's one city day (APL.today); the device date is the fallback */
        if (!d) { try { var t = APL.today ? String(APL.today() || "") : ""; if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t; } catch (e) {} d = new Date(); }
        return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    }
    /* cgn-416: a hand-corrupted storage value must never stop the counter */
    function plain(o) { return !!o && typeof o === "object" && !Array.isArray(o) && Object.prototype.toString.call(o) === "[object Object]"; }
    function num(v) { return (typeof v === "number" && isFinite(v) && v > 0) ? v : 0; }
    function load() {
        if (store) return store;
        try { store = JSON.parse(global.localStorage.getItem(KEY) || "null"); } catch (e) { store = null; }
        if (!plain(store) || !plain(store.days)) store = { days: {} };
        return store;
    }
    function save() {
        if (!dirty) return;
        try {
            var keys = Object.keys(store.days).sort(), i;
            for (i = 0; i < keys.length - KEEP; i++) delete store.days[keys[i]];
            global.localStorage.setItem(KEY, JSON.stringify(store)); dirty = false;
        } catch (e) {}
    }
    /* is this source really producing sound right now? */
    function running(name, api, playingFn, wall) {
        var on = false, c = -1, moved;
        try { on = !!playingFn(); } catch (e) { on = false; }
        if (!on) { last[name] = -2; return false; }
        if (wall) return true;                    /* v8.7.74: used for the Quran page, mushaf and Al-Kahf too (their play position is not a reliable signal on the TV). v8.7.71: a live stream is counted by the wall clock while it plays (the TV's player clock is not needed) */
        try { c = api && api.clock ? Number(api.clock()) : -1; } catch (e2) { c = -1; }
        if (!(c >= 0)) { return true; }           /* the player gives no position: trust its playing flag */
        moved = last[name] !== -2 && c !== last[name];
        last[name] = c;
        return moved;
    }
    function tick() {
        var now = Date.now(), step = lastT ? Math.min(now - lastT, MAXSTEP) : 0, any = false, r;
        lastT = now;
        try {
            r = running("radio", APL.radio, function () { var s = APL.radio && APL.radio.state && APL.radio.state(); return s && s.playing && !s.pausedForAlert && !s.starting; }, true);
            any = running("quran", APL.quranAudio, function () { return APL.quranAudio && APL.quranAudio.isPlaying && APL.quranAudio.isPlaying(); }, true) || r || any;
            if (running("kahf", APL.audioPack, function () { var s = APL.audioPack && APL.audioPack.state && APL.audioPack.state(); return s && s.playing; }, true)) any = true;
        } catch (e) {}
        if (any && step > 0) {
            var s = load(), k = dayKey();
            s.days[k] = num(s.days[k]) + step;
            dirty = true;
        }
        n++;
        if (!any && wasOn) { dirty = true; lastSave = now; save(); wasOn = false; }   /* v8.7.71: flush the moment playing stops */
        if (any) wasOn = true;
        if (dirty && now - lastSave > 10000) { lastSave = now; save(); }   /* and every 10 s while playing */
        refreshBadges();
    }
    function totals() {
        var s = load(), today = dayKey(), month = today.slice(0, 7), k, m = 0;
        for (k in s.days) { if (k.slice(0, 7) === month) m += num(s.days[k]); }
        return { day: num(s.days[today]), month: m };
    }
    function hm(ms) {
        var mins = Math.floor(ms / 60000), h = Math.floor(mins / 60), mm = mins % 60, ar = APL.lang === "ar";
        var t = ar ? (h + " س " + pad(mm) + " د") : (h + "h " + pad(mm) + "m");
        return APL.digits ? APL.digits(t) : t;
    }
    function badgeText() {
        var t = totals(), ar = APL.lang === "ar";
        return (ar ? "ساعات سماع القرآن اليوم " : TX("Quran listening today ")) + hm(t.day) + "  ·  " + (ar ? "وهذا الشهر " : TX("this month ")) + hm(t.month);
    }
    function refreshBadges() {
        try {
            var els = document.querySelectorAll(".listen-badge:not(.listen-badge--now)"), i, txt;
            if (!els.length) return;
            txt = badgeText();
            for (i = 0; i < els.length; i++) if (els[i].textContent !== txt) els[i].textContent = txt;
        } catch (e) {}
    }
    /* v8.9.108 (audit): on the shared APL.timers. { hidden: true } on purpose: the radio keeps playing when the launcher is not in front and
       that listening must still count (a skipped tick would lose it: one resumed tick adds 6 s at most). Falls back to setInterval. */
    if (APL.timers && APL.timers.every) APL.timers.every("listenTime", TICK, tick, { hidden: true }); else global.setInterval(tick, TICK);
    try { global.addEventListener("pagehide", function () { dirty = true; save(); }); } catch (e1) {}
    try { document.addEventListener("visibilitychange", function () { if (document.hidden) { dirty = true; save(); } }); } catch (e2) {}
    APL.listenTime = { totals: totals, badgeText: badgeText, hm: hm, tick: tick, add: function (ms) { var s = load(), k = dayKey(); s.days[k] = num(s.days[k]) + num(ms); dirty = true; save(); } };
})(window);
