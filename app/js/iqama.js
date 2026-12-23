/* ============================================================
   iqama.js — the iqama mihrab: a screen of the launcher's own, shown between the adhan and the iqama.

   What it is: a full-screen mihrab drawn with one inline SVG (the same gold-on-navy language as the adhan card),
   the prayer's name, and a countdown to the iqama that is read from Date.now() at every tick - never from a count
   of ticks, because a launcher that is sent to the background stops its intervals and would come back with a
   countdown that is minutes behind the clock.

   What it is NOT: an overlay over another app. Tizen Web has no public API for drawing over a running application,
   and pretending otherwise would be a lie in a settings row. This screen lives inside the launcher, and it is shown
   when the launcher is the thing on the TV.

   The lock is soft, and it says so: the keys are captured (tvinputdevice.registerKey plus a capture-phase keydown)
   so a press does not start a tile behind the screen, but the TV's own keys - Home, Power, Source - are not ours to
   stop. The way out is deliberate: hold Back for three seconds. A single Back does nothing, so a child leaning on
   the remote does not dismiss the screen by accident.
   ============================================================ */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;

    var NAMES = { fajr: ["الفجر", "Fajr"], dhuhr: ["الظهر", "Dhuhr"], asr: ["العصر", "Asr"],
                  maghrib: ["المغرب", "Maghrib"], maghrib_ramadan: ["المغرب", "Maghrib"], cannon: ["المغرب", "Maghrib"],
                  isha: ["العشاء", "Isha"] };
    var EXIT_HOLD_MS = 3000;

    var root = null, nameEl = null, leftEl = null, until = 0, tick = 0, exitTimer = 0, keyHandler = null,
        styled = false, screenSaverWas = null;

    function ar() { return String(APL.lang || "en").indexOf("ar") === 0; }
    function T(a, e) { return ar() ? a : (APL.tx ? APL.tx(e) : e); }
    function el(tag, cls, txt) { var e = global.document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    function dg(s) { return APL.digits ? APL.digits(String(s)) : String(s); }
    function nameOf(key) { var n = NAMES[String(key || "").toLowerCase()]; return n ? T(n[0], n[1]) : T("الصلاة", "Prayer"); }

    /* the countdown, always from the wall clock */
    function leftMs() { return Math.max(0, until - Date.now()); }
    function mmss(ms) {
        var s = Math.max(0, Math.ceil(ms / 1000));
        var m = Math.floor(s / 60), r = s % 60;
        if (m >= 60) { var h = Math.floor(m / 60); return dg(h) + ":" + dg(pad(m % 60)) + ":" + dg(pad(r)); }
        return dg(pad(m)) + ":" + dg(pad(r));
    }

    var CSS = ".iqm{position:fixed;top:0;right:0;bottom:0;left:0;z-index:12000;display:flex;flex-direction:column;" +
        "align-items:center;justify-content:center;background:radial-gradient(120% 90% at 50% 8%,#12305e 0%,#0a1a38 52%,#050a17 100%);" +
        "color:#F6E7C2;overflow:hidden;direction:rtl}" +
        ".iqm__scene{position:absolute;top:0;left:0;width:100%;height:100%;opacity:.95}" +
        ".iqm__in{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;gap:10px;padding:0 80px;text-align:center}" +
        ".iqm__name{font-size:76px;font-weight:700;color:#E8C86A;letter-spacing:1px;text-shadow:0 6px 26px rgba(0,0,0,.55)}" +
        ".iqm__label{font-size:30px;font-weight:600;color:rgba(246,231,194,.82)}" +
        ".iqm__left{font-size:132px;font-weight:700;color:#F6E7C2;font-variant-numeric:tabular-nums;line-height:1.05;text-shadow:0 8px 30px rgba(0,0,0,.55)}" +
        ".iqm__hint{margin-top:18px;font-size:24px;font-weight:600;color:rgba(246,231,194,.62)}";

    function ensureCss() {
        if (styled) return;
        styled = true;
        var s = global.document.createElement("style");
        s.id = "apl-iqama-css";
        s.textContent = CSS;
        global.document.head.appendChild(s);
    }

    /* one arch, one inner line, one ornament line: the same mihrab the adhan card draws, sized for the screen */
    var SCENE = '<svg class="iqm__scene" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
        '<path d="M480 1080V520a480 480 0 0 1 960 0v560" fill="none" stroke="#C6A972" stroke-width="10" opacity=".85"/>' +
        '<path d="M540 1080V524a420 420 0 0 1 840 0v556" fill="none" stroke="#E8C86A" stroke-width="4" opacity=".55"/>' +
        '<path d="M510 1080V522a450 450 0 0 1 900 0v558" fill="none" stroke="#E8C86A" stroke-width="3" stroke-dasharray="3 14" opacity=".45"/>' +
        '<path d="M420 1080h1080" stroke="#C6A972" stroke-width="8" opacity=".5"/>' +
        '</svg>';

    function paint() {
        if (!root) return;
        var ms = leftMs();
        if (leftEl) leftEl.textContent = mmss(ms);
        if (ms <= 0) stop("iqama");
    }

    function blockKeys(e) {
        var c = e && e.keyCode;
        try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
        /* the emergency exit: Back held for three seconds. A single press does nothing at all. */
        if (c === 10009 || c === 8 || c === 27) {
            if (!exitTimer) exitTimer = global.setTimeout(function () { exitTimer = 0; stop("held-back"); }, EXIT_HOLD_MS);
        }
        return false;
    }
    function unblockKeys() { if (exitTimer) { global.clearTimeout(exitTimer); exitTimer = 0; } }

    function registerKeys() {
        try {
            var tz = global.tizen && global.tizen.tvinputdevice;
            if (tz && tz.registerKey) ["MediaPlayPause", "MediaPlay", "MediaPause", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "Info", "Exit"].forEach(function (k) {
                try { tz.registerKey(k); } catch (e) {}
            });
        } catch (e2) {}
    }
    function screenSaver(off) {
        try {
            var w = global.webapis && global.webapis.appcommon;
            if (!w || !w.setScreenSaver) return;
            if (off) { if (screenSaverWas === null) screenSaverWas = true; w.setScreenSaver(false); }
            else if (screenSaverWas !== null) { w.setScreenSaver(true); screenSaverWas = null; }
        } catch (e) {}
    }

    function start(o) {
        o = o || {};
        stop("");
        ensureCss();
        until = Number(o.until) || (Date.now() + 20 * 60000);
        root = el("div", "iqm");
        root.setAttribute("data-iqama", "1");
        root.innerHTML = SCENE;
        var wrap = el("div", "iqm__in");
        nameEl = el("div", "iqm__name", nameOf(o.key || (o.name || "")));
        var label = el("div", "iqm__label", T("الإقامة بعد", "The iqama in"));
        leftEl = el("div", "iqm__left", "");
        var hint = el("div", "iqm__hint", T("اضغط رجوع ٣ ثواني للخروج", "Hold Back for three seconds to leave"));
        wrap.appendChild(nameEl); wrap.appendChild(label); wrap.appendChild(leftEl); wrap.appendChild(hint);
        root.appendChild(wrap);
        global.document.body.appendChild(root);
        keyHandler = blockKeys;
        global.document.addEventListener("keydown", keyHandler, true);
        global.document.addEventListener("keyup", unblockKeys, true);
        registerKeys();
        screenSaver(true);
        paint();
        tick = global.setInterval(paint, 1000);
        return true;
    }

    function stop(why) {
        if (tick) { global.clearInterval(tick); tick = 0; }
        unblockKeys();
        if (keyHandler) {
            try { global.document.removeEventListener("keydown", keyHandler, true); } catch (e) {}
            try { global.document.removeEventListener("keyup", unblockKeys, true); } catch (e2) {}
            keyHandler = null;
        }
        if (root && root.parentNode) { try { root.parentNode.removeChild(root); } catch (e3) {} }
        root = null; nameEl = null; leftEl = null;
        screenSaver(false);
        if (why && APL.prayerFlow && APL.prayerFlow.iqamaEnded) { try { APL.prayerFlow.iqamaEnded(why); } catch (e4) {} }
        return true;
    }

    APL.iqama = {
        start: start,
        stop: stop,
        isActive: function () { return !!root; },
        leftMs: leftMs,
        /* the test reads the clock arithmetic without a screen */
        _mmss: mmss,
        _nameOf: nameOf,
        exitHoldMs: EXIT_HOLD_MS
    };
})(window);
