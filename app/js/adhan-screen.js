/* ============================================================
   adhan-screen.js — the small adhan window a prayer alarm opens.

   A Tizen alarm always brings the app to the front (developer.tizen.org: "When an alarm is triggered, the
   application is launched"), so without root the launcher has to show something at the prayer time. Instead of
   the Home screen this is one compact card: the prayer name, the adhan state and one hint line.

   It stays up exactly as long as the adhan itself. js/prayer-alert.js calls done() from its finish(), i.e. the
   moment the audio ends, and the app then hides itself so the TV goes back to the screen that was there before the
   alarm. hide() is Samsung multitasking (supported on Tizen 6.5 premium model groups), with exit() as the fallback.
   ============================================================ */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;

    var NAMES = { fajr: "Fajr", dhuhr: "Dhuhr", asr: "Asr", maghrib: "Maghrib", maghrib_ramadan: "Maghrib", cannon: "Maghrib", isha: "Isha" };
    var root = null, nameEl = null, stateEl = null, holdTimer = 0, closeTimer = 0, opts = null, styled = false;

    function t(s) { return APL.t ? APL.t(s) : s; }
    function el(tag, cls) { var e = global.document.createElement(tag); if (cls) e.className = cls; return e; }

    /* the ornament is the house eight-pointed star: two squares, thin gold stroke, nothing else */
    var STAR = '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round">' +
               '<rect x="9.4" y="9.4" width="21.2" height="21.2"/>' +
               '<rect x="9.4" y="9.4" width="21.2" height="21.2" transform="rotate(45 20 20)"/></svg>';

    var CSS = ".adh{position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;" +
        "background:radial-gradient(120% 90% at 50% 38%,rgba(26,22,12,.93),rgba(6,8,12,.97));opacity:0;transition:opacity .22s ease}" +
        ".adh.is-on{opacity:1}" +
        ".adh__card{min-width:700px;max-width:900px;padding:52px 76px 44px;border-radius:30px;text-align:center;" +
        "background:linear-gradient(180deg,rgba(32,36,44,.97),rgba(15,18,24,.98));border:1px solid rgba(201,162,39,.42);" +
        "box-shadow:0 30px 90px rgba(0,0,0,.66),inset 0 1px 0 rgba(255,255,255,.05)}" +
        ".adh__star{display:block;width:54px;height:54px;margin:0 auto 16px;color:#c9a227;opacity:.95}" +
        ".adh__name{font-size:76px;line-height:1.15;font-weight:600;color:#f3e6c4}" +
        ".adh__line{width:130px;height:1px;margin:20px auto 22px;background:linear-gradient(90deg,rgba(201,162,39,0),rgba(201,162,39,.6),rgba(201,162,39,0))}" +
        ".adh__state{font-size:34px;color:#cfd6e0}" +
        ".adh__hint{margin-top:24px;font-size:28px;color:#8d97a5}";

    function inject() {
        if (styled) return;
        styled = true;
        try {
            var s = global.document.createElement("style");
            s.id = "adh-style";
            s.appendChild(global.document.createTextNode(CSS));
            (global.document.head || global.document.body).appendChild(s);
        } catch (e) {}
    }

    function build() {
        inject();
        root = el("div", "adh");
        var card = el("div", "adh__card");
        var star = el("div", "adh__star");
        star.innerHTML = STAR;
        nameEl = el("div", "adh__name");
        stateEl = el("div", "adh__state");
        var hint = el("div", "adh__hint");
        hint.textContent = t("Press OK or Return to close");
        card.appendChild(star); card.appendChild(nameEl);
        card.appendChild(el("div", "adh__line"));
        card.appendChild(stateEl); card.appendChild(hint);
        root.appendChild(card);
        global.document.body.appendChild(root);
        root.addEventListener("keydown", onKey, true);
        return root;
    }

    function onKey(e) {
        var K = APL.KEY || {};
        var code = e && (e.keyCode || e.which);
        if (code === (K.ENTER || 13) || code === (K.RETURN || 10009) || code === (K.ESC || 27)) {
            try { e.preventDefault(); e.stopPropagation(); } catch (e2) {}
            close("key");
        }
    }

    /* Tizen: hide() keeps the app warm and puts the TV back on the screen that was there before the alarm.
       exit() is the fallback when hide() is not available on this firmware. */
    function leave() {
        var how = "";
        try {
            var app = global.tizen && global.tizen.application ? global.tizen.application.getCurrentApplication() : null;
            if (app && typeof app.hide === "function") { app.hide(); how = "hide"; }
        } catch (e) { how = ""; }
        if (!how) {
            try { global.tizen.application.getCurrentApplication().exit(); how = "exit"; } catch (e2) {}
        }
        try { if (APL.prayerAlert && APL.prayerAlert.alarmDiag) APL.prayerAlert.alarmDiag({ adhanClosed: Date.now(), how: how }); } catch (e3) {}
        return how;
    }

    function close(reason) {
        if (!root) return "";
        clearTimeout(holdTimer); clearTimeout(closeTimer);
        holdTimer = closeTimer = 0;
        var o = opts || {};
        try { root.classList.remove("is-on"); } catch (e) {}
        var node = root;
        root = null; nameEl = stateEl = null; opts = null;
        setTimeout(function () { try { node.parentNode.removeChild(node); } catch (e) {} }, 240);
        var how = (o.onDone ? o.onDone(reason) : leave());
        return how || "";
    }

    function show(o) {
        o = o || {};
        if (root) close("reopen");
        opts = o;
        build();
        var key = String(o.key || "isha");
        var label = NAMES[key] ? t(NAMES[key]) : t("Prayer");
        if (APL.lang === "ar" && o.name) label = o.name;
        nameEl.textContent = label;
        stateEl.textContent = t("It is time for the adhan");
        try { root.classList.add("is-on"); } catch (e) {}
        /* the window follows the audio, not a guess: done() is called from finish() the moment the sound ends.
           This timer is only a guard for an audio element that never reports 'ended'. */
        var hold = Math.max(5000, Math.min(60000, Number(o.holdMs) || 22000));
        holdTimer = setTimeout(function () { done("timeout"); }, hold + 4000);
        return true;
    }

    /* the adhan ended: one short beat so the card does not vanish mid-frame, then leave the app */
    function done(reason) {
        if (!root) return "";
        clearTimeout(holdTimer); holdTimer = 0;
        if (stateEl) stateEl.textContent = t("The adhan has ended");
        closeTimer = setTimeout(function () { close(reason || "done"); }, 320);
        return "done";
    }

    APL.adhanScreen = {
        show: show,
        done: done,
        close: close,
        leave: leave,
        isOpen: function () { return !!root; },
        nameOf: function (key) { return NAMES[key] ? t(NAMES[key]) : t("Prayer"); }
    };
})(window);
