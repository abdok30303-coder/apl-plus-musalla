/* ============================================================
   switcher.js — App Switcher, as on Apple TV.

   Two quick presses on Home: the open apps as large cards.
   ◀ ▶ to choose, OK to return to it as it was, ▲ to close it.
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL, sys = APL.sys;
    var root, rowEl, nav, isOpen = false;

    function el(tag, cls) { var e = document.createElement(tag); e.className = cls; return e; }

    /* The Home Screen's open apps, most recent first. */
    function openApps() {
        return sys.runningApps().then(function (ids) {
            var recent = sys.pref("recentApps") || [];
            var list = APL.allApps().filter(function (a) {
                return !a.virtual && ids.indexOf(a.id) !== -1;
            });
            function rank(a) { var i = recent.indexOf(a.id); return i === -1 ? 999 : i; }
            return list.sort(function (a, b) { return rank(a) - rank(b); });
        });
    }

    function card(app) {
        var c = el("div", "sw__card");
        c._app = app;
        var head = el("div", "sw__head");
        var name = el("span", "sw__name");
        // TizenBrew is only there to run TizenTube: that's the one we show
        var shown = app.id === "xvvl3S1bvH.TizenBrewStandalone" ? (APL.allApps().filter(function (a) { return a.id === "apl.tizentube"; })[0] || app) : app;
        name.textContent = shown.name;
        head.appendChild(name);
        var pic = el("div", "sw__pic");
        var art = shown.bg || shown.tile || shown.icon;
        pic.style.background = art ? "#111 center / cover no-repeat url('" + art + "')" : (app.accent || "#222");
        c.appendChild(head); c.appendChild(pic);
        // The app's small widgets: last channel, movie in progress…
        if (APL.widgets) {
            APL.widgets.cardsFor(app.id).then(function (cards) {
                if (!cards.length) return;
                var w = el("div", "sw__widgets");
                cards.forEach(function (x) { w.appendChild(APL.widgets.cardEl(x)); });
                pic.appendChild(w);
            });
        }
        return c;
    }

    function buildDom() {
        root = el("section", "sw");
        rowEl = el("div", "sw__row");
        var hint = el("div", "sw__hint");
        hint.textContent = APL.t("OK: return to the app · ▲: close it · Yellow: close all · Back: Home");
        root.appendChild(rowEl); root.appendChild(hint);
        document.body.appendChild(root);
        nav = new APL.Nav({
            onFocus: function (i, t) {
                // The chosen card stays in the middle of the screen
                rowEl.style.transform = "translateX(" + (960 - t.offsetLeft - t.offsetWidth / 2) + "px)";
            },
            onSelect: function (i, t) { var a = t._app; close(); APL.openApp(a); },
            onBack: close,
            onKey: function (code) {
                if (code === APL.KEY.YELLOW) { closeAll(); return true; }     // v1.2.92
                if (code !== APL.KEY.UP) return false;
                var t = nav.current();
                if (t) closeApp(t);
                return true;
            }
        });
    }

    /* v1.2.92: Yellow closes every open app in one go (one command), then returns to the Home Screen. */
    function closeAll() {
        var ids = nav.tiles.map(function (t) { return t._app && t._app.id; }).filter(function (id) {
            return safeId(id) && id.indexOf("APLMusalla") === -1 && id.indexOf("APLauncher") === -1;
        });
        if (ids.length) {
            (sys.closeApps ? sys.closeApps(ids) : sys.exec(ids.map(function (id) { return "app_launcher -k " + id + " >/dev/null 2>&1"; }).join("; ") + "; true")).catch(function () {});
        }
        close();
        APL.toast(APL.t("All apps closed"), true);
    }

    /* v8.9.108 (review 1): the same filter closeAll has used since v1.2.92. An id with a space, a quote or a
       semicolon must never reach the shell command, whichever path closes the app. */
    function safeId(id) { return typeof id === "string" && /^[A-Za-z0-9._-]+$/.test(id); }
    function closeApp(t) {
        var a = t._app, i = nav.tiles.indexOf(t);
        if (!a || !safeId(a.id)) { close(); return; }
        (sys.closeApp ? sys.closeApp(a.id) : sys.exec("app_launcher -k " + a.id + " >/dev/null 2>&1; true")).catch(function () {});
        rowEl.removeChild(t);
        var rest = nav.tiles.filter(function (x) { return x !== t; });
        if (!rest.length) { close(); return; }
        nav.index = -1;
        nav.tiles = rest;
        nav.focus(Math.min(i, rest.length - 1));
    }

    function open() {
        return openApps().then(function (list) {
            if (!list.length) { APL.toast(APL.t("No open apps"), true); return; }
            if (!root) buildDom();
            rowEl.innerHTML = "";
            var cards = list.map(function (a) { var c = card(a); rowEl.appendChild(c); return c; });
            root.classList.add("is-open");
            isOpen = true;
            nav.setTiles(cards);
            nav.focus(0);
            APL.pushNav(nav);
        }, function () {
            /* v8.9.108 (audit): Tizen refused the list (system.js runningApps rejects "unavailable"): say so instead of a silent press.
               Nothing was opened or pushed, so the focus stays on the screen the user was on. */
            APL.toast(APL.t("Can't read the open apps right now, try again"), false);
        });
    }

    function close() {
        if (!isOpen) return;
        isOpen = false;
        root.classList.remove("is-open");
        APL.popNav(nav);
    }

    APL.switcher = { open: open, close: close, isOpen: function () { return isOpen; } };
})(window);
