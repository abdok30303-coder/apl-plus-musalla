/* ============================================================
   hdmi-cover.js — v8.9.130: an input shown inside the launcher with a cover layer over it.

   Settings › HDMI Cover turns this on. Instead of switching the screen to the input, the launcher keeps the
   screen: the TV draws the input in its own window BEHIND this page (tizen.tvwindow show … "BEHIND") and this
   page paints a coloured pane over it, at the strength and colour chosen in Settings.

   What this is not: a blur. Tizen publishes no pixels of an input, so the page can only cover the picture
   (dim it or hide it), never look inside it. The pane covers the whole input all the time, not the parts of it
   someone might object to.

   If the window API refuses, or the window reports no picture, the input is opened the usual way instead and
   the reason is written into the same log as the HDMI hand-off steps (Settings › About This Screen ›
   HDMI Handoff Status).
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL, sys = APL.sys;
    var root = null, pane = null, nav = null, titleEl = null, subEl = null, btnClose = null, btnNormal = null;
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
        pane = el("div", "hdmicov__pane");
        root.appendChild(pane);

        var card = el("div", "hdmicov__card");
        titleEl = el("p", "hdmicov__title", "");
        subEl = el("p", "hdmicov__sub", "");
        card.appendChild(titleEl);
        card.appendChild(subEl);

        var btns = el("div", "hdmicov__btns");
        btnClose = el("button", "hdmicov__btn", APL.t("Close the cover"));
        btnNormal = el("button", "hdmicov__btn hdmicov__btn--alt", APL.t("Open the input without the cover"));
        btns.appendChild(btnClose);
        btns.appendChild(btnNormal);
        card.appendChild(btns);
        var hintEl = el("p", "hdmicov__hint", APL.t("Back: close the cover · OK: the button you are on"));
        card.appendChild(hintEl);
        root.appendChild(card);
        isolate(titleEl); isolate(subEl); isolate(hintEl); isolate(btnClose); isolate(btnNormal);
        document.body.appendChild(root);

        nav = new APL.Nav({
            onSelect: function (i) { guarded(function () { if (i === 1) normalRoute(); else close("ok"); }); },
            onBack: function () { guarded(function () { close("back"); }); }
        });
        nav.root = root;
        nav.setTiles([btnClose, btnNormal]);

        /* The TV hides the launcher the moment anything else comes to the front. A cover left behind would keep
           the input in a window nobody is looking at, so it goes with the page. */
        document.addEventListener("visibilitychange", function () {
            if (document.visibilityState === "hidden" && (active || busy)) close("hidden");
        }, false);
    }

    function paint() {
        readPrefs();
        root.style.display = "block";
        pane.style.background = "rgba(" + colour + ", " + (dim / 100) + ")";
        document.documentElement.classList.add("hdmicov-on");
        document.body.classList.add("hdmicov-on");
        note("overlay-pane", { dim: dim, colour: sys.pref("hdmiCoverColor") });
    }
    function unpaint() {
        try { document.documentElement.classList.remove("hdmicov-on"); } catch (e) {}
        try { document.body.classList.remove("hdmicov-on"); } catch (e) {}
        if (root) root.style.display = "none";
    }

    function shown(c) {
        busy = false;
        active = true;
        titleEl.textContent = c.name || c.port || "HDMI";
        subEl.textContent = APL.t("The picture is behind a {dim}% {colour} cover.", { dim: dim, colour: APL.t(COLOUR_NAME[sys.pref("hdmiCoverColor")] || "Black") });
        APL.pushNav(nav);
        nav.setTiles([btnClose, btnNormal]);
        nav.focus(0);
    }

    function fail(e) {
        busy = false;
        unpaint();
        note("overlay-fallback", { reason: String((e && e.message) || e) });
        sys.coverEnd().catch(function () {}).then(function () {
            if (onFallback) { try { onFallback(); } catch (e2) {} }
            APL.toast(APL.t("The cover could not be shown. Opening the input the usual way."), true);
        });
    }

    /* Open an input with the cover. onFallback runs the normal switch when the cover cannot be shown. */
    function open(c, fallback) {
        if (busy || active) return;
        busy = true;
        entry = c;
        onFallback = fallback || null;
        if (!root) build();
        /* The pane goes up before the picture arrives, so the input is never uncovered for a moment. */
        paint();
        sys.coverBegin({ sourceType: c.sourceType, type: c.type, number: c.number, port: c.port, label: c.name })
            .then(function () { shown(c); }, fail);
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

    /* The second button: leave the cover and open the input the usual way. The window is taken down first,
       so the two routes never fight over the screen. */
    function normalRoute() {
        var c = entry, wasActive = active;
        active = false;
        busy = false;
        try { if (APL.pinPad && APL.pinPad.isOpen()) APL.pinPad.cancel(); } catch (eP) {}
        if (wasActive && nav) { try { APL.popNav(nav); } catch (e) {} }
        unpaint();
        note("overlay-close", { how: "normal" });
        sys.coverEnd().catch(function () {}).then(function () {
            if (c && onFallback) { try { onFallback(); } catch (e2) {} }
        });
    }

    /* ---------- the code ----------
       Leaving the cover, and turning it on or off, needs the four-digit code the owner set. The cover is the
       one screen where a stray press would uncover the input, so Back is gated too. With no code saved (a build
       before this one, or storage wiped) it opens: a lock with no key must never trap the screen. */
    function guarded(run) {
        var lock = APL.coverLock;
        if (!lock || !lock.isSet() || lock.unlocked()) { run(); return; }
        if (!APL.pinPad) { run(); return; }
        var tries = 0;
        function attempt() {
            APL.pinPad.ask({
                title: APL.t("Enter the code to close the cover"),
                sub: APL.t("The cover stays until the right code is typed.")
            }).then(function (code) {
                if (code === null) { if (nav) { try { nav.focus(0); } catch (e) {} } return; }
                if (lock.verify(code)) { note("overlay-unlock", { ok: true, tries: tries }); run(); return; }
                tries++;
                note("overlay-unlock", { ok: false, tries: tries });
                APL.toast(APL.t("Wrong code."), true);
                attempt();
            });
        }
        attempt();
    }

    /* One code prompt, retried until it is right or Back is pressed. */
    function askCode(title, onOk) {
        var lock = APL.coverLock, tries = 0;
        if (!lock || !APL.pinPad) return;
        if (!lock.isSet()) { onOk(); return; }
        function attempt() {
            APL.pinPad.ask({ title: title }).then(function (code) {
                if (code === null) return;
                if (lock.verify(code)) { onOk(); return; }
                tries++;
                note("overlay-unlock", { ok: false, tries: tries, where: "settings" });
                APL.toast(APL.t("Wrong code."), true);
                attempt();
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
                if (!lock.set(pin)) { APL.toast(APL.t("The code could not be saved."), true); return; }
                note("overlay-code-set", {});
                apply();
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

    APL.hdmiCover = { open: open, close: close, isActive: function () { return active; },
        toggleSetting: toggleSetting, unlockSettings: unlockSettings };
})(window);
