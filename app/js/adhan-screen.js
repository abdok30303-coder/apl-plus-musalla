/* ============================================================
   adhan-screen.js — the small adhan window a prayer alarm opens.

   A Tizen alarm always brings the app to the front (developer.tizen.org: "When an alarm is triggered, the
   application is launched"), so without root the launcher has to show something at the prayer time. This is that
   screen: a mihrab arch drawn with one inline SVG, the prayer name in gold, the prayer-time line and one hint line.

   It stays up exactly as long as the adhan itself. js/prayer-alert.js calls done() from its finish(), i.e. the
   moment the audio ends, and the app then hides itself so the TV goes back to the screen that was there before the
   alarm. hide() is Samsung multitasking (supported on Tizen 6.5 premium model groups), exit() is the fallback.

   Weight: no image, no library, no web font of its own — one SVG string and a few text nodes, so the sound is asked
   for before anything is painted.
   ============================================================ */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;

    var NAMES = { fajr: "Fajr", dhuhr: "Dhuhr", asr: "Asr", maghrib: "Maghrib", maghrib_ramadan: "Maghrib", cannon: "Maghrib", isha: "Isha" };
    var root = null, nameEl = null, stateEl = null, holdTimer = 0, closeTimer = 0, opts = null, styled = false, zombie = null;

    function t(s) { return APL.t ? APL.t(s) : s; }
    function el(tag, cls) { var e = global.document.createElement(tag); if (cls) e.className = cls; return e; }

    /* the mihrab: one path, a thinner inner line and a dotted ornament line between them, all gold on navy */
    var SCENE =
        '<svg class="adh__scene" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
        '<defs>' +
        '<linearGradient id="adhBg" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#0e1d2e"/><stop offset=".5" stop-color="#0a1421"/><stop offset="1" stop-color="#05090f"/></linearGradient>' +
        '<radialGradient id="adhGlow" cx=".5" cy=".46" r=".5">' +
        '<stop offset="0" stop-color="#c9a227" stop-opacity=".26"/><stop offset=".55" stop-color="#8a6f1e" stop-opacity=".08"/>' +
        '<stop offset="1" stop-color="#000000" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="adhRay" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#ffeec2" stop-opacity=".5"/><stop offset="1" stop-color="#ffeec2" stop-opacity="0"/></linearGradient>' +
        '<linearGradient id="adhGold" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#f8e6b2"/><stop offset=".45" stop-color="#d9b258"/><stop offset="1" stop-color="#9c7228"/></linearGradient>' +
        '<linearGradient id="adhBase" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#f3dda0"/><stop offset=".55" stop-color="#c9a03f"/><stop offset="1" stop-color="#8a6420"/></linearGradient>' +
        '<linearGradient id="adhInner" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#132639"/><stop offset=".5" stop-color="#0b1725"/><stop offset="1" stop-color="#060c14"/></linearGradient>' +
        '<radialGradient id="adhVig" cx=".5" cy=".5" r=".72">' +
        '<stop offset=".6" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity=".38"/></radialGradient>' +
        '</defs>' +
        '<rect width="1920" height="1080" fill="url(#adhBg)"/>' +
        '<ellipse cx="960" cy="500" rx="760" ry="600" fill="url(#adhGlow)"/>' +
        /* the mihrab: the arch closes on a gold base instead of running off the bottom of the screen.
           the interior is one filled path, the frame is three open lines, and the base is a bar with a step
           under it, the way the reference design stands its mihrab on a plinth. */
        '<path d="M690 984 L690 540 C690 356 812 246 960 196 C1108 246 1230 356 1230 540 L1230 984 Z" ' +
        'fill="url(#adhInner)" stroke="none"/>' +
        '<path d="M690 992 L690 540 C690 356 812 246 960 196 C1108 246 1230 356 1230 540 L1230 992" ' +
        'fill="none" stroke="url(#adhGold)" stroke-width="3.2" stroke-linecap="square"/>' +
        '<path d="M716 984 L716 544 C716 368 830 266 960 222 C1090 266 1204 368 1204 544 L1204 984" ' +
        'fill="none" stroke="url(#adhGold)" stroke-width="1.5" opacity=".9"/>' +
        '<path d="M703 992 L703 542 C703 362 821 256 960 209 C1099 256 1217 362 1217 542 L1217 992" ' +
        'fill="none" stroke="#e3c06a" stroke-width="1.5" stroke-dasharray="2 10" stroke-linecap="round" opacity=".65"/>' +
        /* the base: the arch stands on a gold plinth, a step under it and a soft glow on the floor,
           the way the reference design closes its mihrab instead of letting it run off the screen. */
        '<ellipse cx="960" cy="1018" rx="300" ry="13" fill="#d9b258" opacity=".10"/>' +
        '<rect x="636" y="984" width="648" height="16" fill="url(#adhBase)"/>' +
        '<rect x="636" y="984" width="648" height="2.2" fill="#fbeec4" opacity=".6"/>' +
        '<rect x="660" y="1000" width="600" height="7" fill="#a87c2c" opacity=".9"/>' +
        '<rect width="1920" height="1080" fill="url(#adhVig)"/>' +
        '</svg>';

    /* the house eight-pointed star: two squares, thin gold stroke, nothing else */
    /* the house eight-pointed star: two squares, gold, with a small inner star */
    var STAR = '<svg viewBox="0 0 40 40" fill="none">' +
               '<rect x="8.6" y="8.6" width="22.8" height="22.8" stroke="currentColor" stroke-width="1.1"/>' +
               '<rect x="8.6" y="8.6" width="22.8" height="22.8" stroke="currentColor" stroke-width="1.1" transform="rotate(45 20 20)"/>' +
               '<rect x="13.4" y="13.4" width="13.2" height="13.2" stroke="currentColor" stroke-width=".9" transform="rotate(45 20 20)" opacity=".8"/>' +
               '<circle cx="20" cy="20" r="2.1" fill="currentColor" opacity=".85"/>' +
               '</svg>';

    var CSS = ".adh{position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483000;overflow:hidden;opacity:0;transition:opacity .22s ease;" +
        "display:flex;align-items:center;justify-content:center;background:#070d15}" +
        ".adh.is-on{opacity:1}" +
        ".adh__scene{position:absolute;top:0;left:0;width:100%;height:100%;display:block}" +
        ".adh__inner{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;" +
        "transform:translateY(34px);padding:0 40px}" +
        ".adh__star{display:block;width:92px;height:92px;margin-bottom:30px;color:#e8c878;opacity:.96;" +
        "filter:drop-shadow(0 0 14px rgba(213,173,83,.45))}" +
        ".adh__name{display:inline-block;white-space:nowrap;font-family:'APL Noto Naskh',serif;font-weight:700;font-size:152px;line-height:1.08;color:#f0d79a;" +
        "text-shadow:0 0 34px rgba(213,173,83,.32)}" +
        "@supports ((-webkit-background-clip:text) or (background-clip:text)){" +
        ".adh__name{background-image:linear-gradient(180deg,#fbeec4 0%,#e0bb68 52%,#b8892f 100%);" +
        "-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;text-shadow:none;" +
        "filter:drop-shadow(0 0 26px rgba(213,173,83,.35))}}" +
        ".adh__state{font-family:'APL Cairo',sans-serif;font-weight:400;font-size:46px;margin-top:18px;color:#dccca4}";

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
        var scene = el("div", "adh__scene-wrap");
        scene.innerHTML = SCENE;
        var inner = el("div", "adh__inner");
        var star = el("div", "adh__star");
        star.innerHTML = STAR;
        nameEl = el("div", "adh__name");
        stateEl = el("div", "adh__state");
        /* no key hints on the screen. OK and Return still close it, but silently: the way back is
           automatic the moment the adhan ends, so nothing has to be explained on a TV screen at prayer time. */
        inner.appendChild(star); inner.appendChild(nameEl); inner.appendChild(stateEl);
        root.appendChild(scene); root.appendChild(inner);
        global.document.body.appendChild(root);
        root.addEventListener("keydown", onKey, true);
        return root;
    }

    function onKey(e) {
        /* v8.9.126: only a card that is still open answers the remote. Before this, a closing card kept the
           capture listener and called preventDefault(), so after an alarm the first OK/Return presses went nowhere. */
        if (!root) return;
        var K = APL.KEY || {};
        var code = e && (e.keyCode || e.which);
        if (code === (K.ENTER || 13) || code === (K.RETURN || 10009) || code === (K.ESC || 27)) {
            try { e.preventDefault(); e.stopPropagation(); } catch (e2) {}
            close("key");
        }
    }

    /* Tizen: hide() keeps the app warm and puts the TV back on the screen that was there before the alarm.
       exit() is the fallback when hide() is not available on this firmware.
       v8.9.374: before exiting, the app writes /tmp/apl-launcher-exit. The persistence guard restarts a launcher it finds
       dead, and without this marker that is what it did after every alarm adhan on this firmware: the adhan ended, the
       app exited, the guard started it again, and the owner heard a second startup sound and got the launcher in front
       of the screen he was watching. daemon.sh launcher_exit_intended reads the marker and holds for 5 minutes. */
    function markIntentionalExit() {
        try {
            if (!APL.sys || !APL.sys.exec) return;
            APL.sys.exec("printf '%s' \"$(date +%s)\" > /tmp/apl-launcher-exit 2>/dev/null; true");
        } catch (e) {}
    }
    function hideOrExit() {
        var how = "";
        try {
            var app = global.tizen && global.tizen.application ? global.tizen.application.getCurrentApplication() : null;
            if (app && typeof app.hide === "function") { app.hide(); how = "hide"; }
        } catch (e) { how = ""; }
        if (!how) {
            markIntentionalExit();
            try { global.tizen.application.getCurrentApplication().exit(); how = "exit"; } catch (e2) {}
        }
        return how;
    }

    /* v8.9.138: hide() alone left the TV on the launcher (user, 10 Dec 2026), so the input the screen was on is
       asked for first, through the same request the HDMI tile sends. Only when there is nothing to go back to, or
       the screen does not take it, does the app leave the old way. */
    function leave() {
        var how = "", back = "";
        /* v8.9.139: whatever happens on the way back, the app still has to leave. A switch that never settles
           (a screen that takes the question and never answers it) would otherwise leave the TV on the card. */
        var left = false, guard = 0;
        function out(why) {
            if (left) return;
            left = true;
            if (guard) { clearTimeout(guard); guard = 0; }
            if (why) back = (back ? back + " " : "") + why;
            try { if (APL.prayerAlert && APL.prayerAlert.alarmDiag) APL.prayerAlert.alarmDiag({ back: back }); } catch (e) {}
            hideOrExit();
        }
        try {
            var S = APL.sys;
            if (S && S.backToScreen) {
                var b = S.backTarget ? S.backTarget() : null;
                back = b && b.name ? b.name : "";
                how = "source";
                /* v8.9.139 (review): 12 s was shorter than a read-back that timed out on every question, so the
                   card could close while the way back was still working. 20 s leaves room for the whole switch. */
                guard = setTimeout(function () { guard = 0; try { if (S.backMarkFail) S.backMarkFail("timeout-20s"); } catch (eM) {} out("failed"); }, 20000);
                S.backToScreen().then(function (route) {
                    if (guard) { clearTimeout(guard); guard = 0; }
                    if (route) { left = true; return; }
                    out("failed");
                }, function () { if (guard) { clearTimeout(guard); guard = 0; } out("failed"); });
            }
        } catch (e) {
            /* v8.9.139 (review): a throw on the way in (no backToScreen, a broken target) must not leave the 12 s
               guard armed behind it: it would call hideOrExit() a second time, after the user is already back. */
            if (guard) { clearTimeout(guard); guard = 0; }
            left = true;
            how = ""; back = "";
        }
        if (!how) how = hideOrExit();
        try { if (APL.prayerAlert && APL.prayerAlert.alarmDiag) APL.prayerAlert.alarmDiag({ adhanClosed: Date.now(), how: how, back: back }); } catch (e3) {}
        return how;
    }

    /* v8.9.126: the card must not survive a trip to the background. hide() pauses timers, so a node left to a
       240ms timer could still be on top when the TV comes back, eating the first presses. It is taken out at once
       when the app leaves, and on the way back to the front as a second safety net. */
    function detach(node) {
        try { if (node && node.parentNode) node.parentNode.removeChild(node); } catch (e) {}
        if (zombie === node) zombie = null;
    }

    function close(reason) {
        if (!root) return "";
        clearTimeout(holdTimer); clearTimeout(closeTimer);
        holdTimer = closeTimer = 0;
        var o = opts || {};
        try { root.classList.remove("is-on"); } catch (e) {}
        var node = root;
        root = null; nameEl = stateEl = null; opts = null;
        /* the fade stays, but the card stops taking keys and clicks the moment it starts closing */
        try { node.removeEventListener("keydown", onKey, true); } catch (e4) {}
        try { node.style.pointerEvents = "none"; } catch (e5) {}
        zombie = node;
        setTimeout(function () { detach(node); }, 240);
        var how = (o.onDone ? o.onDone(reason) : leave());
        if (how === "hide" || how === "exit" || how === "source") detach(node);
        return how || "";
    }

    /* the mihrab is only 540px wide inside the gold line: a name that is wider than that would spill over the
       arch, so the size steps down until it fits. Arabic stays at full size; a long Latin name shrinks. */
    function fit(label) {
        if (!nameEl || !nameEl.style) return 0;
        var size = 152;
        nameEl.style.fontSize = size + "px";
        var max = 470;
        var guard = 0;
        while (nameEl.scrollWidth > max && size > 60 && guard++ < 40) {
            size -= 4;
            nameEl.style.fontSize = size + "px";
        }
        return size;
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
        fit(label);
        /* the house font arrives a beat later on a cold start: measure again once it is ready */
        var me = nameEl;
        setTimeout(function () { if (me === nameEl) fit(me.textContent); }, 220);
        try { if (global.document.fonts && global.document.fonts.ready) global.document.fonts.ready.then(function () { if (me === nameEl) fit(me.textContent); }); } catch (e0) {}
        stateEl.textContent = t("It is time for the adhan");
        /* v8.9.138: what the screen is on now, so the TV can be taken back there when the adhan ends.
           v8.9.141 (review D3): read it ONCE here, before the card covers the screen - the first adhan after hours of
           idleness had no fresh record at all, so the TV stayed on the launcher. */
        try {
            if (APL.sys && APL.sys.captureBackSource) APL.sys.captureBackSource();
            else if (APL.sys && APL.sys.refreshScreenBack) APL.sys.refreshScreenBack();
        } catch (e1) {}
        try { root.classList.add("is-on"); } catch (e) {}
        /* the window follows the audio, not a guess: done() is called from finish() the moment the sound ends.
           This timer is only a guard for an audio element that never reports 'ended'. */
        var hold = Math.max(5000, Math.min(60000, Number(o.holdMs) || 22000));
        holdTimer = setTimeout(function () { done("timeout"); }, hold + 4000);
        return true;
    }

    /* the adhan ended: one short beat so the screen does not vanish mid-frame, then leave the app */
    function done(reason) {
        if (!root) return "";
        clearTimeout(holdTimer); holdTimer = 0;
        if (stateEl) stateEl.textContent = t("The adhan has ended");
        closeTimer = setTimeout(function () { close(reason || "done"); }, 320);
        return "done";
    }

    /* a card that was already closed when the TV went to the background: take it out on the way back */
    try {
        if (global.document && global.document.addEventListener) {
            global.document.addEventListener("visibilitychange", function () {
                if (global.document.hidden) return;
                if (zombie) detach(zombie);
            });
        }
    } catch (e6) {}

    APL.adhanScreen = {
        show: show,
        done: done,
        close: close,
        leave: leave,
        isOpen: function () { return !!root; },
        nameOf: function (key) { return NAMES[key] ? t(NAMES[key]) : t("Prayer"); }
    };
})(window);
