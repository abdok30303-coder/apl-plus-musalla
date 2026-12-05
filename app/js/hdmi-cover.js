/* ============================================================
   hdmi-cover.js — v8.9.130: an input shown inside the launcher with a cover layer over it.

   Settings › HDMI Cover turns this on. Instead of switching the screen to the input, the launcher keeps the
   screen: the TV draws the input in its own window BEHIND this page (tizen.tvwindow show … "BEHIND") and this
   page paints a coloured pane over it, at the strength and colour chosen in Settings.

   What this is not: a blur. Tizen publishes no pixels of an input, so the page can only cover the picture
   (dim it or hide it), never look inside it. The pane covers the whole input all the time, not the parts of it
   someone might object to.

   v8.9.132 (owner's TV): the pane covers one window in the middle of the screen, not the whole screen. The
   rest of the screen is a launcher-styled frame that stays: the clock, the input's name, and the card with the
   way out. Nothing in this path switches the screen to the input: if there is no signal, or the window cannot
   be drawn, the launcher stays where it was and says why.
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL, sys = APL.sys;
    var root = null, pane = null, win = null, nav = null, titleEl = null, subEl = null, btnClose = null;
    var clockEl = null, clockTimer = 0;
    var active = false, busy = false, entry = null, onFallback = null, dim = 40, colour = "0, 0, 0";
    var COLOUR_NAME = { black: "Black", navy: "Navy", gray: "Dark gray" };

    function el(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
    }
    function note(stage, info) { try { if (sys.noteSourceStep) sys.noteSourceStep(stage, info); } catch (e) {} }
    /* dir="auto": an English line inside the Arabic interface keeps its full stop at its own end. */
    function isolate(e) { try { if (e && e.setAttribute) e.setAttribute("dir", "auto"); } catch (eI) {} }

    function readPrefs() {
        var d = Number(sys.pref("hdmiCoverDim"));
        dim = isFinite(d) ? Math.max(0, Math.min(90, Math.round(d))) : 40;
        var map = sys.coverColours || { black: "0, 0, 0" };
        colour = map[sys.pref("hdmiCoverColor")] || map.black;
    }

    function build() {
        root = el("div", "hdmicov");
        root.id = "hdmiCover";

        /* v8.9.132 (owner: "the whole screen goes black, keep the launcher on screen"): the input is shown
           through one window in the middle of the screen, and the rest of the screen is a launcher-styled frame
           that never goes away: the clock, the input's name, the strength, and the card with the way out. The
           pane covers that window only, so nothing can turn the whole screen black any more. */
        var top = el("div", "hdmicov__chrome hdmicov__chrome--top");
        clockEl = el("p", "hdmicov__clock", "");
        titleEl = el("p", "hdmicov__title", "");
        var rule = el("div", "hdmicov__rule");
        top.appendChild(clockEl);
        top.appendChild(rule);
        top.appendChild(titleEl);
        root.appendChild(top);

        /* The one part of the screen the input shows through, and the one part the pane covers. */
        win = el("div", "hdmicov__win");
        pane = el("div", "hdmicov__pane");
        win.appendChild(pane);
        root.appendChild(win);

        /* The frame around the window, in three pieces: nothing behind them can show through. */
        root.appendChild(el("div", "hdmicov__chrome hdmicov__chrome--left"));
        root.appendChild(el("div", "hdmicov__chrome hdmicov__chrome--right"));

        var bottom = el("div", "hdmicov__chrome hdmicov__chrome--bottom");
        var card = el("div", "hdmicov__card");
        subEl = el("p", "hdmicov__sub", "");
        card.appendChild(subEl);

        var btns = el("div", "hdmicov__btns");
        /* v8.9.130: one button, and it asks for the code. There is no second way off this screen: the owner's
           decision is that nothing opens the input or closes the cover without the code. */
        btnClose = el("button", "hdmicov__btn", APL.t("Close the cover"));
        btns.appendChild(btnClose);
        card.appendChild(btns);
        /* v8.9.132 (owner: "a message with OK to close the cover, and it never goes away"): the line used to say
           "OK: the button you are on", which is what the button does, not what gets you out. It says what the
           code does now, so the screen is not a dead end with no explanation. */
        var hintEl = el("p", "hdmicov__hint", APL.t("To close it: press OK, then type your code."));
        card.appendChild(hintEl);
        bottom.appendChild(card);
        root.appendChild(bottom);
        isolate(titleEl); isolate(subEl); isolate(hintEl); isolate(btnClose); isolate(clockEl);
        document.body.appendChild(root);

        nav = new APL.Nav({
            onSelect: function () { guarded(function () { close("ok"); }); },
            onBack: function () { guarded(function () { close("back"); }); }
        });
        nav.root = root;
        nav.setTiles([btnClose]);

        /* The TV hides the launcher the moment anything else comes to the front. A cover left behind would keep
           the input in a window nobody is looking at, so it goes with the page. */
        document.addEventListener("visibilitychange", function () {
            if (document.visibilityState === "hidden" && (active || busy)) close("hidden");
        }, false);
    }

    /* The clock in the frame: the launcher is still there, and it shows the time it always shows. */
    function clockText() {
        var d = new Date(), h = d.getHours(), m = d.getMinutes();
        var out = (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
        try { if (APL.digits) out = APL.digits(out); } catch (e) {}
        return out;
    }
    function startClock() {
        if (!clockEl) return;
        clockEl.textContent = clockText();
        try {
            if (typeof global.setInterval === "function" && !clockTimer) {
                clockTimer = global.setInterval(function () { try { clockEl.textContent = clockText(); } catch (e) {} }, 20000);
            }
        } catch (e) {}
    }
    function stopClock() {
        try { if (clockTimer && typeof global.clearInterval === "function") global.clearInterval(clockTimer); } catch (e) {}
        clockTimer = 0;
    }

    function paint() {
        readPrefs();
        root.style.display = "block";
        pane.style.background = "rgba(" + colour + ", " + (dim / 100) + ")";
        document.documentElement.classList.add("hdmicov-on");
        document.body.classList.add("hdmicov-on");
        startClock();
        note("overlay-pane", { dim: dim, colour: sys.pref("hdmiCoverColor"), where: "window" });
    }
    function unpaint() {
        try { document.documentElement.classList.remove("hdmicov-on"); } catch (e) {}
        try { document.body.classList.remove("hdmicov-on"); } catch (e) {}
        stopClock();
        if (root) root.style.display = "none";
    }

    function shown(c, result) {
        busy = false;
        active = true;
        titleEl.textContent = c.name || c.port || "HDMI";
        subEl.textContent = (result && result.signal === false)
            ? APL.t("No signal on this input right now. The cover stays over it.")
            : APL.t("The picture is behind a {dim}% {colour} cover.", { dim: dim, colour: APL.t(COLOUR_NAME[sys.pref("hdmiCoverColor")] || "Black") });
        APL.pushNav(nav);
        nav.setTiles([btnClose]);
        nav.focus(0);
    }

    /* v8.9.132 (owner's TV, 8.9.131): the cover never switches the screen to the input, not even when it fails.
       8.9.131 fell back to the usual route, and on a screen with nothing coming in that left the TV on Samsung's
       "no signal" and the launcher gone. A failure now keeps the launcher and says why. */
    function keepLauncher(reason, message) {
        busy = false;
        active = false;
        unpaint();
        note("overlay-kept-launcher", { reason: reason });
        sys.coverEnd().catch(function () {});
        APL.toast(message || APL.t("The cover could not be shown, so the launcher stays on screen."), true);
    }
    function fail(e) {
        keepLauncher(String((e && e.message) || e));
    }

    /* Open an input with the cover. The second argument is kept for the callers' sake and is never used: the
       cover path never hands the screen to the input (v8.9.132). */
    function open(c, fallback) {
        if (busy || active) return;
        busy = true;
        entry = c;
        onFallback = null;
        if (!root) build();
        /* The pane goes up before the picture arrives, so the input is never uncovered for a moment. */
        paint();
        sys.coverBegin({ sourceType: c.sourceType, type: c.type, number: c.number, port: c.port, label: c.name })
            .then(function (result) {
                if (result && result.kept) {
                    keepLauncher("no-signal", APL.t("Nothing is coming in on {name} right now, so the launcher stays on screen.", { name: c.name }));
                    return;
                }
                shown(c, result);
            }, fail);
    }

    /* Leave the cover: the window goes, the page is the launcher again. */
    function close(reason) {
        if (!active && !busy) return;
        var wasActive = active;
        active = false;
        busy = false;
        /* A code screen left open over a cover that is going away would keep the remote for nothing. */
        try { if (APL.pinPad && APL.pinPad.isOpen()) APL.pinPad.cancel(); } catch (eP) {}
        if (wasActive && nav) { try { APL.popNav(nav); } catch (e) {} }
        unpaint();
        note("overlay-close", { how: reason || "back" });
        sys.coverEnd().catch(function () {});
    }

    /* ---------- the routes the cover closes ----------
       v8.9.130 (owner's decision): while the cover is on, nothing inside the launcher may reach Samsung's sources
       screen or open the input outside the cover. This covers the launcher's own Sources screen and the Smart Hub
       tile. It cannot cover the remote's Source and Home keys: those go to the TV, and Tizen publishes no way to
       take them. That is written down in the setting and in the CHANGELOG. */
    function blocksSources() { return !!sys.pref("hdmiCover"); }
    function refuse(what) {
        note("overlay-sources-blocked", { what: what || "sources" });
        APL.toast(APL.t("The cover is on: this is closed while it is on. Turn the cover off in Settings first."), true);
    }

    /* ---------- the code ----------
       Leaving the cover, and turning it on or off, needs the four-digit code the owner set. The cover is the
       one screen where a stray press would uncover the input, so Back is gated too. With no code saved (a build
       before this one, or storage wiped) it opens: a lock with no key must never trap the screen. */
    /* A code was set on this screen and the hash is gone: nothing typed can be right, so say so instead of
       opening a pad that can never succeed. The way back is the uninstall, as the docs say. */
    function missingCode(lock) {
        if (!lock.isSet() && lock.wasSet && lock.wasSet()) {
            note("overlay-code-missing", {});
            APL.toast(APL.t("The saved code is missing. Reinstall the app to reset the cover."), true);
            return true;
        }
        return false;
    }
    function waitMessage(lock) {
        var secs = Math.ceil(lock.waitMs() / 1000);
        APL.toast(APL.t("Too many wrong tries. Wait {n} seconds.", { n: secs }), true);
    }

    function guarded(run) {
        var lock = APL.coverLock;
        if (!lock || lock.unlocked()) { run(); return; }
        if (!APL.pinPad) { run(); return; }
        if (missingCode(lock)) return;
        if (lock.waitMs() > 0) { waitMessage(lock); return; }
        var tries = 0;
        function attempt() {
            APL.pinPad.ask({
                title: APL.t("Enter the code to close the cover"),
                sub: APL.t("The cover stays until the right code is typed.")
            }).then(function (code) {
                if (code === null) { if (nav) { try { nav.focus(0); } catch (e) {} } return; }
                return lock.verify(code).then(function (ok) {
                    if (ok) { note("overlay-unlock", { ok: true, tries: tries }); run(); return; }
                    tries++;
                    note("overlay-unlock", { ok: false, tries: tries, wait: lock.waitMs() });
                    if (lock.waitMs() > 0) { waitMessage(lock); return; }
                    APL.toast(APL.t("Wrong code."), true);
                    attempt();
                });
            });
        }
        attempt();
    }

    /* One code prompt, retried until it is right or Back is pressed. */
    function askCode(title, onOk) {
        var lock = APL.coverLock, tries = 0;
        if (!lock || !APL.pinPad) return;
        if (!lock.isSet()) { onOk(); return; }
        if (lock.waitMs() > 0) { waitMessage(lock); return; }
        function attempt() {
            APL.pinPad.ask({ title: title }).then(function (code) {
                if (code === null) return;
                return lock.verify(code).then(function (ok) {
                    if (ok) { onOk(); return; }
                    tries++;
                    note("overlay-unlock", { ok: false, tries: tries, where: "settings", wait: lock.waitMs() });
                    if (lock.waitMs() > 0) { waitMessage(lock); return; }
                    APL.toast(APL.t("Wrong code."), true);
                    attempt();
                });
            });
        }
        attempt();
    }

    function rebuildMenu() {
        /* The menu's rows follow the lock, so it is rebuilt where the owner is standing. */
        try { APL.settings.open(APL.t("HDMI Cover")); } catch (e) {}
    }

    /* Settings › HDMI Cover, the one option. The first time it is turned on the owner sets the code; after that
       the code has to be typed to change it in either direction. */
    function toggleSetting() {
        var lock = APL.coverLock;
        if (!lock || !APL.pinPad) return;
        var next = !sys.pref("hdmiCover");
        function apply() {
            sys.setPref("hdmiCover", next);
            if (next) lock.unlock(); else lock.lock();
            APL.toast(next ? APL.t("The HDMI cover is on. The code opens it.") : APL.t("The HDMI cover is off."));
            rebuildMenu();
        }
        if (!lock.isSet()) {
            APL.pinPad.setup().then(function (pin) {
                if (!pin) return;
                return lock.set(pin).then(function (saved) {
                    if (!saved) { APL.toast(APL.t("The code could not be saved."), true); return; }
                    note("overlay-code-set", {});
                    apply();
                });
            });
            return;
        }
        /* Already unlocked in this session (the code was typed to open the settings): no second prompt. */
        if (lock.unlocked()) { apply(); return; }
        askCode(next ? APL.t("Enter the code to turn the cover on") : APL.t("Enter the code to turn the cover off"), apply);
    }

    /* While the cover is on and the session is locked, the menu shows one row: this one. It opens the session so
       the strength and colour rows appear, and it leaves the cover on. */
    function unlockSettings() {
        var lock = APL.coverLock;
        if (!lock || !APL.pinPad) return;
        if (lock.unlocked()) { rebuildMenu(); return; }
        askCode(APL.t("Enter the code to open the cover settings"), function () {
            APL.toast(APL.t("The cover settings are open."));
            rebuildMenu();
        });
    }

    /* ---------- the full explanation ----------
       The row in Settings shows five short points; this is the rest, on its own screen, opened only when asked for. */
    var infoRoot = null, infoNav = null;
    var INFO_LINES = [
        /* v8.9.131 (owner): how the quality drops, not only that it does - the three causes, each one honest
           about what is certain and what is not. The owner's own TV is the test. */
        "Why the picture quality changes: it is drawn inside the launcher's own window instead of the TV's native video path, so it may lose some sharpness or colour, and HDR probably does not work in this path.",
        "The picture is scaled to the app window (1920\u00d71080) inside the app, so it is not a direct pass-through.",
        "The remote controls the launcher, not the device on the input: you cannot change the receiver's channels from it.",
        "These are the honest expectations, not measurements: trying it on your own TV is what settles how it looks.",
        "What it does: it shows an HDMI input in a window on the launcher's screen, with a dimming layer over that window.",
        "The strength and the colour of that layer are yours to set.",
        "What it does not do: it does not blur or hide chosen parts of the picture. The layer covers all of it.",
        "It does not stop the input being reached from outside the launcher: the remote's Source and Home keys go to Samsung's own screens, and no app can take them.",
        "While the cover is on, the launcher's own Sources screen and Smart Hub are closed.",
        "The first time you turn it on, you choose a four-digit code, kept on this TV only.",
        "Forgot the code? Uninstall the app and install it again: the code and these settings go with it.",
        "Off by default. While it is off, an input opens exactly as it did before.",
        "If the TV refuses to draw the window, or nothing is coming in on the input, the launcher stays on screen and says why."
    ];
    function showInfo() {
        if (infoRoot) return;
        infoRoot = el("div", "covinfo");
        infoRoot.id = "coverInfo";
        var card = el("div", "covinfo__card");
        var h = el("p", "covinfo__title", APL.t("How the cover behaves"));
        card.appendChild(h);
        var body = el("div", "covinfo__body");
        for (var i = 0; i < INFO_LINES.length; i++) {
            var line = el("p", "covinfo__line", APL.t(INFO_LINES[i]));
            isolate(line);
            body.appendChild(line);
        }
        card.appendChild(body);
        var hint = el("p", "covinfo__hint", APL.t("Back: close this"));
        card.appendChild(hint);
        infoRoot.appendChild(card);
        document.body.appendChild(infoRoot);
        infoRoot.classList.add("is-open");
        infoNav = new APL.Nav({ onBack: function () { hideInfo(); }, onSelect: function () { hideInfo(); } });
        infoNav.root = infoRoot;
        APL.pushNav(infoNav);
        note("overlay-info", {});
    }
    function hideInfo() {
        if (!infoRoot) return;
        try { APL.popNav(infoNav); } catch (e) {}
        if (infoRoot.parentNode) infoRoot.parentNode.removeChild(infoRoot);
        infoRoot = null;
        infoNav = null;
    }

    APL.hdmiCover = { open: open, close: close, isActive: function () { return active; },
        toggleSetting: toggleSetting, unlockSettings: unlockSettings,
        blocksSources: blocksSources, refuse: refuse, showInfo: showInfo };
})(window);
