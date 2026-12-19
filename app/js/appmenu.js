/* ============================================================
   appmenu.js — Apple TV's small menu when you hold OK on an app,
   and the confirmation box ("Delete “X”?").

   APL.contextMenu.open(tileEl, [{ label, icon, destructive, run }])
   APL.alert({ title, message, buttons: [{ label, destructive, run }], focus })
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL;

    function el(tag, cls) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        return e;
    }

    /* ---------- context menu ---------- */
    var menuRoot, menuPanel, menuNav, menuItems = [], menuOpen = false, menuOpener = null;

    /* v8.9.108 (Voice Guide): where the DOM focus was before a menu or box opened, so closing puts it back on that tile */
    function giveBack(el) {
        try { if (el && el.isConnected !== false && document.body.contains(el) && typeof el.focus === "function") el.focus({ preventScroll: true }); } catch (e) {}
    }
    /* v8.9.167 (owner, 19 Dec 2026, measured on his screen: "keys 0"): if nothing was focused when the dialog opened,
       giveBack() focused nothing - body cannot take focus - and the remote did nothing after it closed. The first tile
       on the Home Screen takes the focus instead, so the screen is never left without one. */
    function refocusHome() {
        try {
            var ae = document.activeElement;
            if (ae && ae !== document.body && ae !== document.documentElement) return;
            var t = document.querySelector("#row0 .tile, #rows .tile, .home .tile, #home [tabindex='0'], [tabindex='0']");
            if (t && typeof t.focus === "function") t.focus({ preventScroll: true });
        } catch (e) {}
    }

    function buildMenu() {
        menuRoot = el("div", "appmenu");
        menuPanel = el("div", "appmenu__panel");
        menuPanel.setAttribute("role", "menu");
        menuRoot.appendChild(menuPanel);
        document.body.appendChild(menuRoot);
        menuNav = new APL.Nav({
            onSelect: function (i) {
                var item = menuItems[i];
                closeMenu();
                if (item && item.run) item.run();
            },
            onBack: closeMenu
        });
    }

    function openMenu(anchor, items) {
        if (!menuRoot) buildMenu();
        menuItems = items;
        if (!menuOpen) menuOpener = document.activeElement;
        menuPanel.innerHTML = "";
        var rows = items.map(function (it) {
            var row = el("div", "appmenu__item" + (it.destructive ? " is-destructive" : ""));
            var label = el("span", "appmenu__label");
            label.textContent = it.label;
            row.setAttribute("role", "menuitem");
            row.appendChild(label);
            var ico = el("span", "appmenu__icon");
            ico.setAttribute("aria-hidden", "true");
            ico.innerHTML = APL.icon(it.icon || "info", 34, 1.9);
            row.appendChild(ico);
            menuPanel.appendChild(row);
            return row;
        });

        // Below the icon if there is room, otherwise above it (as on tvOS).
        menuRoot.classList.remove("is-open", "is-above");
        menuRoot.style.visibility = "hidden";
        menuRoot.style.display = "block";
        /* v8.9.115: a long menu (the Tools list) must fit one screen. A panel taller than the screen makes the page
           scroll under it when the focus moves, which is what moved the focused row and drew a scroll bar at its edge. */
        menuPanel.style.removeProperty("--cm-rh");
        menuPanel.style.removeProperty("--cm-fs");
        // Position in the 1920×1080 screen (the PC preview shrinks it: scale back).
        var a = anchor.getBoundingClientRect(), o = document.body.getBoundingClientRect();
        var k = (o.width / (document.body.offsetWidth || o.width)) || 1;
        var r = { left: (a.left - o.left) / k, top: (a.top - o.top) / k, bottom: (a.bottom - o.top) / k };
        var w = menuPanel.offsetWidth, h = menuPanel.offsetHeight;
        var MAXH = 1000;
        if (h > MAXH && items.length) {
            var rh = Math.max(46, Math.floor((MAXH - 24) / items.length));
            menuPanel.style.setProperty("--cm-rh", rh + "px");
            menuPanel.style.setProperty("--cm-fs", Math.max(21, Math.min(31, Math.round(rh * 0.40))) + "px");
            h = menuPanel.offsetHeight;
        }
        var top = r.bottom + 26, above = false;
        if (top + h > 1040) { top = r.top - 26 - h; above = true; }
        top = Math.max(40, Math.min(top, 1040 - h));
        var left = Math.max(60, Math.min(1920 - 60 - w, r.left));
        menuPanel.style.left = Math.round(left) + "px";
        menuPanel.style.top = Math.round(top) + "px";
        menuRoot.classList.toggle("is-above", above);
        menuRoot.style.visibility = "";
        void menuRoot.offsetWidth;
        menuRoot.classList.add("is-open");

        menuNav.setTiles(rows);
        menuNav.focus(0);
        APL.pushNav(menuNav);
        menuOpen = true;
        /* nothing under the menu may scroll while it is open (the page scrolling is what moved the focused row) */
        document.documentElement.classList.add("apl-menu-open");
    }

    function closeMenu() {
        if (!menuOpen) return;
        menuOpen = false;
        document.documentElement.classList.remove("apl-menu-open");
        menuRoot.classList.remove("is-open");
        APL.popNav(menuNav);
        setTimeout(function () { if (!menuOpen) menuRoot.style.display = "none"; }, 220);
        giveBack(menuOpener); menuOpener = null;
    }

    /* ---------- confirmation box (tvOS alert) ---------- */
    var alertRoot, alertTitle, alertMsg, alertMore, alertExtra, alertBtns, alertNav, alertSpec = null, alertOpener = null, alertHidden = [];

    /* v8.9.108 (Voice Guide): the rest of the page is hidden from a screen reader while the box is open (only what this code hid is restored) */
    function hideRest(on) {
        var i, n;
        if (on) {
            alertHidden = [];
            for (i = 0; i < document.body.children.length; i++) {
                n = document.body.children[i];
                if (n === alertRoot || n.hasAttribute("aria-hidden") || /^(SCRIPT|STYLE|LINK)$/.test(n.tagName)) continue;
                n.setAttribute("aria-hidden", "true"); alertHidden.push(n);
            }
        } else {
            alertHidden.forEach(function (x) { x.removeAttribute("aria-hidden"); });
            alertHidden = [];
        }
    }

    function buildAlert() {
        alertRoot = el("div", "aplalert");
        alertRoot.setAttribute("role", "dialog");
        alertRoot.setAttribute("aria-modal", "true");
        alertRoot.setAttribute("aria-labelledby", "aplalert-title");
        alertRoot.setAttribute("aria-describedby", "aplalert-msg");
        var box = el("div", "aplalert__box");
        alertTitle = el("h2", "aplalert__title");
        alertMsg = el("p", "aplalert__msg");
        alertTitle.id = "aplalert-title"; alertMsg.id = "aplalert-msg";
        alertMore = el("div", "aplalert__more");                // v8.7.34: "more below" hint for a long message
        alertMsg.addEventListener("scroll", updateMore);
        alertExtra = el("div", "aplalert__extra");              // spec.node: a picture under the message (a QR code)
        alertBtns = el("div", "aplalert__buttons");
        box.appendChild(alertTitle); box.appendChild(alertMsg); box.appendChild(alertMore); box.appendChild(alertExtra); box.appendChild(alertBtns);
        alertRoot.appendChild(box);
        document.body.appendChild(alertRoot);
        alertNav = new APL.Nav({
            onSelect: function (i) {
                var b = alertSpec && alertSpec.buttons[i];
                closeAlert();
                if (b && b.run) b.run();
            },
            onBack: closeAlert,
            /* v8.7.34: a long message (What's New) scrolls with Up / Down. Down scrolls until the end, then moves on
               to the buttons as before; Up scrolls back up and otherwise does what it always did. */
            onKey: function (code) {
                if (!alertMsg || (code !== 38 && code !== 40)) return false;
                var room = alertMsg.scrollHeight - alertMsg.clientHeight;
                if (room <= 12) return false;
                var top = alertMsg.scrollTop, step = Math.max(120, Math.round(alertMsg.clientHeight * 0.7));
                if (code === 40 && top < room - 2) { alertMsg.scrollTop = Math.min(room, top + step); updateMore(); return true; }
                if (code === 38 && top > 2) { alertMsg.scrollTop = Math.max(0, top - step); updateMore(); return true; }
                return false;
            }
        });
    }

    function updateMore() {
        if (!alertMore || !alertMsg) return;
        var room = alertMsg.scrollHeight - alertMsg.clientHeight, top = alertMsg.scrollTop;
        /* v8.7.40: only when the text really runs past the box (more than a few pixels), never for rounding */
        var real = alertMsg.style.display !== "none" && room > 12;
        var down = real && top < room - 6, up = real && top > 6;
        alertMore.textContent = down ? (up ? "\u25B2 \u25BC  " : "\u25BC  ") + APL.t("Press Down to read more") : (up ? "\u25B2  " + APL.t("Press Up to go back") : "");
        alertMore.style.display = (down || up) ? "block" : "none";
    }

    function openAlert(spec) {
        if (!alertRoot) buildAlert();
        if (!alertSpec) { alertOpener = document.activeElement; hideRest(true); }
        alertSpec = spec;
        alertTitle.textContent = APL.enx ? APL.enx(spec.title || "") : (spec.title || "");
        alertMsg.textContent = (APL.enx ? APL.enx(spec.message || "") : (spec.message || "")).replace(/\s+$/, "");
        alertMsg.style.display = spec.message ? "" : "none";
        alertMsg.scrollTop = 0;
        alertExtra.innerHTML = "";
        if (spec.node) alertExtra.appendChild(spec.node);
        alertExtra.style.display = spec.node ? "" : "none";
        alertBtns.innerHTML = "";
        var btns = spec.buttons.map(function (b) {
            var e = el("div", "aplalert__btn" + (b.destructive ? " is-destructive" : ""));
            e.textContent = APL.enx ? APL.enx(b.label) : b.label;
            alertBtns.appendChild(e);
            return e;
        });
        alertRoot.classList.add("is-open");
        updateMore();
        global.setTimeout(updateMore, 60);
        alertNav.setTiles(btns);
        alertNav.focus(spec.focus || 0);
        APL.pushNav(alertNav);
    }

    function closeAlert() {
        if (!alertSpec) return;
        alertSpec = null;
        alertRoot.classList.remove("is-open");
        APL.popNav(alertNav);
        hideRest(false); giveBack(alertOpener); alertOpener = null;
        refocusHome();
    }

    APL.contextMenu = { open: openMenu, close: closeMenu, isOpen: function () { return menuOpen; } };
    APL.alert = openAlert;
    APL.alert.close = closeAlert;
    APL.alert.isOpen = function () { return !!alertSpec; };
})(window);
