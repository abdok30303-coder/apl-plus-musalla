/* ============================================================
   webos-boot.js — the LG webOS boot line (branch feat/lg-webos).

   Loaded first, before every other script, and does nothing on a Tizen screen.
   It answers two questions for the rest of the launcher:
     IS_WEBOS     - is this an LG TV?  (PalmSystem / webOSSystem, and no tizen)
     APL_PLATFORM - "webos" | "tizen" | "browser"
   It also turns LG's own remote codes into the Samsung codes the launcher
   already reads, so the navigation code is the same on both platforms, and
   it marks a browser build as a preview so it can never be mistaken for a
   real one.
   ============================================================ */
(function (global) {
    "use strict";

    var PS = global.PalmSystem || global.webOSSystem || null;
    var isWebOS = !!PS && !global.tizen;
    global.IS_WEBOS = isWebOS;
    global.APL_PLATFORM = isWebOS ? "webos" : (global.tizen ? "tizen" : "browser");

    /* ---------- LG remote codes -> the codes navigation.js already knows ----------
       Back on LG is 461 (the launcher reads 10009 on Samsung); the colour keys and
       the media keys are the same numbers on both. A synthesised event carries the
       Samsung code so nothing downstream has to know which TV it is. */
    var MAP = { 461: 10009, 10009: 10009 };
    function synth(code, src) {
        var e;
        try {
            e = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Unidentified" });
        } catch (err) { return false; }
        try {
            Object.defineProperty(e, "keyCode", { get: function () { return code; } });
            Object.defineProperty(e, "which", { get: function () { return code; } });
            Object.defineProperty(e, "timeStamp", { get: function () { return src.timeStamp; } });
        } catch (err) {}
        /* v8.9.262 (LG): the event goes to the element that holds the keys, not to body. A capture listener bound to an
           element inside the page (the recitation screen binds its own, js/talawat.js) never sees an event dispatched
           at body: the path is window -> document -> html -> body, and that element is not on it. The focused element is
           where the key would have gone, so it is where the Samsung code is delivered. */
        var target = null;
        try { target = global.document.activeElement; } catch (eA) { target = null; }
        if (!target || target === global.document.body) target = null;
        if (!target) target = global.document.body || global.document.documentElement;
        target.dispatchEvent(e);
        return true;
    }
    if (isWebOS) {
        global.addEventListener("keydown", function (e) {
            var to = MAP[e.keyCode];
            if (!to || to === e.keyCode) return;
            e.preventDefault();
            e.stopPropagation();
            synth(to, e);
        }, true);
    }

    /* ---------- the preview speaks Arabic first ----------
       The page is for an Arabic reader: with no language chosen yet, the preview starts in Arabic and the
       language row in Settings switches to English. On the TV nothing is seeded - the screen's own language
       decides, as it always has. */
    if (!isWebOS) {
        try {
            var raw = global.localStorage.getItem("apl.prefs");
            var p = raw ? JSON.parse(raw) : null;
            if (!p || typeof p !== "object") p = {};
            if (!p.language) {
                p.language = "ar";
                global.localStorage.setItem("apl.prefs", JSON.stringify(p));
            }
        } catch (e) {}
    }

    /* ---------- a preview says so, on the screen ----------
       One small bar, bottom-left, that never takes a key press: a browser build must
       never be mistaken for the package on the TV. */
    /* v8.9.265 (LG preview): the launcher hides the mouse pointer because a TV has none - body{cursor:none} in
       launcher.css. In the browser preview that leaves a person on a PC with no pointer at all, so the preview puts
       it back. Preview only: the style is added from this file, which returns at once on webOS. */
    function previewCursor() {
        if (global.IS_WEBOS || !global.document) return;
        try {
            if (global.document.getElementById("apl-preview-cursor")) return;
            var st = global.document.createElement("style");
            st.id = "apl-preview-cursor";
            st.textContent = "html,body{cursor:default !important} body *{cursor:auto} " +
                "a,button,[role=button],[onclick],.tile,.dock *,.aplx-row,.aplpage *,.cc *,.settings *{cursor:pointer} " +
                "input,textarea,[contenteditable]{cursor:text}";
            (global.document.head || global.document.documentElement).appendChild(st);
        } catch (e) {}
    }
    /* v8.9.266 (LG preview): a TV remote has a Back key; a browser keyboard has nothing that reaches the launcher,
       so a person previewing on a PC could not go back at all. Escape (and Backspace outside a text field) now sends
       the same key the webOS Back key becomes - 10009 - to the element that holds the focus, and a small button in
       the corner does the same with the mouse. Preview only: this whole block returns at once on webOS. */
    function previewBack() {
        if (global.IS_WEBOS || !global.document) return;
        function send() {
            var target = null;
            try { target = global.document.activeElement; } catch (eA) { target = null; }
            if (!target || target === global.document.body) target = global.document.body || global.document.documentElement;
            var ev;
            try { ev = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Unidentified" }); } catch (eK) { return; }
            try {
                Object.defineProperty(ev, "keyCode", { get: function () { return 10009; } });
                Object.defineProperty(ev, "which", { get: function () { return 10009; } });
            } catch (eD) {}
            target.dispatchEvent(ev);
        }
        global.addEventListener("keydown", function (e) {
            var k = e.key || "", c = e.keyCode;
            var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || "") ||
                         !!(e.target && e.target.isContentEditable);
            var isEsc = k === "Escape" || k === "Esc" || c === 27;
            var isBs = (k === "Backspace" || c === 8) && !typing;
            if (!isEsc && !isBs) return;
            e.preventDefault();
            e.stopPropagation();
            send();
        }, true);
        try {
            if (global.document.getElementById("apl-preview-back")) return;
            var b = global.document.createElement("button");
            b.id = "apl-preview-back";
            b.type = "button";
            b.textContent = "\u21b2 \u0631\u062c\u0648\u0639";
            b.title = "Back (Esc)";
            b.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:2147483647;font:600 14px/1 -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;" +
                "padding:11px 18px;border-radius:999px;border:1px solid rgba(255,255,255,.28);background:rgba(18,18,22,.86);" +
                "color:#ececf0;cursor:pointer;direction:rtl";
            b.addEventListener("mousedown", function (eM) { eM.preventDefault(); });
            b.addEventListener("click", function (eC) { eC.preventDefault(); send(); });
            (global.document.body || global.document.documentElement).appendChild(b);
        } catch (eB) {}
    }
    function badge() {
        try {
            if (global.IS_WEBOS || !global.document) return;
            var b = global.document.createElement("div");
            b.id = "apl-preview-badge";
            b.textContent = "LG preview · شيم · مش نسخة التلفزيون";
            b.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:2147483647;pointer-events:none;" +
                "font:600 15px/1.6 -apple-system,system-ui,sans-serif;color:#fff;background:rgba(180,30,30,.86);" +
                "padding:3px 12px;border-radius:8px;letter-spacing:.2px";
            global.document.body.appendChild(b);
        } catch (e) {}
    }
    /* ---------- a browser window is not 1920 x 1080 ----------
       The launcher is drawn for the TV's page size, so in a browser it is laid out at 1920 x 1080 and
       scaled to whatever the window is. Without this the Top Shelf art and the tiles come out at TV
       size in a 1280 x 720 window and overflow. Preview only: on the TV the page already is 1920 x 1080. */
    /* The launcher sizes its own layers from window.innerWidth/innerHeight (the TV page is 1920 x 1080).
       A browser window that reports 1280 x 720 makes those layers 1280 wide inside a 1920 page: the wallpaper
       covered two thirds of the screen and the dock sat off the bottom. The window reports the TV page size
       here, and the page is scaled to fit - the app then draws exactly what it draws on the TV. */
    var realW = global.innerWidth || 1920, realH = global.innerHeight || 1080;
    if (!isWebOS) {
        try {
            Object.defineProperty(global, "innerWidth", { configurable: true, get: function () { return 1920; } });
            Object.defineProperty(global, "innerHeight", { configurable: true, get: function () { return 1080; } });
        } catch (e) {}
    }
    function fit() {
        if (isWebOS || !global.document) return;
        var d = global.document.documentElement;
        var vv = global.visualViewport;
        /* v8.9.262: index.html carries <meta viewport width=1920,height=1080> for the TV. In a narrower browser window
           the browser already scales that page itself, and scaling it a second time here left the 1920 stage shifted
           half off the window (its box ran from -640 to 640 in a 1280 window, so a screenshot showed the right half
           black and the reel layer cut at the left edge). In the preview the meta is replaced with the window's own
           width first, so there is exactly one scale: this one. */
        try {
            var mv = global.document.querySelector("meta[name=viewport]");
            if (mv && !mv.__aplFixed) {
                mv.setAttribute("content", "width=device-width, initial-scale=1, user-scalable=no");
                mv.__aplFixed = 1;
            }
        } catch (eM) {}
        var w = (vv && vv.width) || realW, h = (vv && vv.height) || realH;
        var s = Math.min(w / 1920, h / 1080);
        d.style.width = "1920px";
        d.style.height = "1080px";
        d.style.transformOrigin = "top left";
        d.style.transform = "scale(" + s + ")";
        d.style.overflow = "hidden";
        /* v8.9.263: the page is right-to-left, and in a right-to-left box that is wider than the window the overflow
           hangs to the LEFT: a 1920 stage in a 1280 window sat at x = -640, so a screenshot showed the left half of
           the picture missing and black on the right. A fixed stage anchored at left 0 cannot do that. */
        d.style.position = "fixed";
        d.style.left = "0";
        d.style.top = "0";
        d.style.right = "auto";
        /* v8.9.262: and the stage cannot be panned by a focus() inside it - a fixed body is out of the scrolling
           flow, so the picture stays at 0 even when a layer inside the page takes the keys. */
        try {
            var b = global.document.body;
            if (b) {
                b.style.position = "fixed";
                b.style.left = "0";
                b.style.top = "0";
                b.style.width = "1920px";
                b.style.height = "1080px";
                b.style.margin = "0";
                b.style.overflow = "hidden";
            }
            if (global.scrollTo) global.scrollTo(0, 0);
        } catch (eB) {}
    }
    if (global.document) {
        if (global.document.readyState === "loading") global.document.addEventListener("DOMContentLoaded", function () { fit(); badge(); previewCursor(); previewBack(); });
        else { fit(); badge(); previewCursor(); previewBack(); }
        if (!isWebOS) global.addEventListener("resize", function () {
            var vv = global.visualViewport;
            if (vv) { realW = vv.width; realH = vv.height; }
            fit();
        });
    }
})(window);
