/* ============================================================
   webos-touch.js — touch and pointer input for the LG side (branch feat/lg-webos).

   The launcher is a remote-control app: every screen is a list of focusable tiles that the arrows
   move between and OK opens. On a phone the preview had no arrows, so nothing could be reached, and
   the TV's own remote is not the only pointer an LG screen gets (the Magic Remote sends mouse events).

   This file adds nothing to any screen: it turns a finger or a wheel into the key presses the
   launcher already reads, and it turns the browser's own gestures off so a page drawn at 1920 x 1080
   cannot be zoomed, panned or text-selected under the finger.

     swipe up / down / left / right   ->  UP / DOWN / LEFT / RIGHT   (one step per STEP px of travel)
     swipe from the screen edge       ->  Back (10009)
     tap                              ->  a normal click: the navigation layer already focuses the tile
                                          under the pointer and opens it (navigation.js, "click = focus + OK")
     long press                       ->  a normal contextmenu: the navigation layer already opens the
                                          tile's long-press menu
     wheel                            ->  UP / DOWN (or LEFT / RIGHT for a sideways wheel)

   Never on the Samsung path: the file is not part of the Tizen build, and it also refuses to run
   there if it is ever loaded by mistake.
   ============================================================ */
(function (global) {
    "use strict";

    if (global.APL_PLATFORM === "tizen") return;
    if (!global.document || !global.document.addEventListener) return;

    var KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, BACK: 10009 };

    /* The page is 1920 x 1080 however small the window is (webos-boot scales it), and the browser
       reports a touch in that same 1920-wide space. A comfortable finger step on a phone is about a
       centimetre, which is roughly 120 of those units. */
    var STEP = 120;        // px of travel that move the focus one step
    var EDGE = 90;         // px from the screen edge where a sideways swipe means Back
    var EDGE_TRAVEL = 200; // how far that edge swipe has to go
    var TAP_MOVE = 24;     // more than this and the touch is a swipe, not a tap
    var FLICK_MIN = 3;     // a fast gesture moves this many steps...
    var FLICK_EXTRA = 2;   // ...plus up to this many more, so a long list can be crossed

    function key(code) {
        var e;
        try {
            e = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Unidentified" });
        } catch (err) { return; }
        try {
            Object.defineProperty(e, "keyCode", { get: function () { return code; } });
            Object.defineProperty(e, "which", { get: function () { return code; } });
        } catch (err) {}
        (global.document.body || global.document.documentElement).dispatchEvent(e);
    }

    /* ---------- the browser's own gestures are off ----------
       The launcher draws one fixed screen; a pinch, a double-tap zoom or a drag of the page moves the
       whole thing out of the window and there is no way back. */
    function noGestures() {
        try {
            var s = global.document.createElement("style");
            s.textContent = "html,body{touch-action:none;-webkit-user-select:none;user-select:none;" +
                "-webkit-touch-callout:none;overscroll-behavior:none}" +
                "input,textarea{-webkit-user-select:auto;user-select:auto}";
            (global.document.head || global.document.documentElement).appendChild(s);
        } catch (e) {}
        try {
            ["gesturestart", "gesturechange", "gestureend"].forEach(function (n) {
                global.document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false });
            });
        } catch (e) {}
    }

    /* ---------- one finger, one gesture ---------- */
    var g = null;          // the gesture in progress
    var lastWheel = 0;

    function point(t) {
        return { x: t.clientX || 0, y: t.clientY || 0 };
    }

    function start(e) {
        if (e.touches && e.touches.length !== 1) { g = null; return; }   // two fingers: not ours
        var t = (e.touches && e.touches[0]) || e;
        var p = point(t);
        g = { x0: p.x, y0: p.y, x: p.x, y: p.y, t0: Date.now(), steps: 0,
              edge: p.x < EDGE ? -1 : (p.x > 1920 - EDGE ? 1 : 0), back: false };
    }

    function move(e) {
        if (!g) return;
        var t = (e.touches && e.touches[0]) || e;
        var p = point(t);
        var dx = p.x - g.x, dy = p.y - g.y;

        /* Back: a sideways swipe that began at the edge of the screen and is mostly sideways.
           Measured from where the finger went down, not from the last step, and while it is still
           undecided the gesture does not step: an edge swipe must not also walk the focus. */
        if (g.edge && !g.back) {
            var travelX = p.x - g.x0, travelY = p.y - g.y0;
            if (Math.abs(travelX) > EDGE_TRAVEL && Math.abs(travelY) < EDGE_TRAVEL / 2) {
                g.back = true;
                key(KEY.BACK);
            }
            if (e.cancelable) e.preventDefault();
            return;
        }
        if (g.back) return;

        /* Whichever way the finger has travelled furthest wins the axis, so a slightly diagonal
           swipe does not step in both directions. */
        if (Math.abs(dx) >= Math.abs(dy)) {
            while (Math.abs(p.x - g.x) >= STEP) {
                var sx = p.x > g.x ? 1 : -1;
                key(sx > 0 ? KEY.RIGHT : KEY.LEFT);
                g.x += sx * STEP;
                g.steps++;
            }
            g.y = p.y;
        } else {
            while (Math.abs(p.y - g.y) >= STEP) {
                var sy = p.y > g.y ? 1 : -1;
                key(sy > 0 ? KEY.DOWN : KEY.UP);
                g.y += sy * STEP;
                g.steps++;
            }
            g.x = p.x;
        }
        if (e.cancelable) e.preventDefault();
    }

    function end(e) {
        if (!g) return;
        var gg = g;
        g = null;
        if (gg.back) return;
        var t = (e.changedTouches && e.changedTouches[0]) || null;
        var p = t ? point(t) : { x: gg.x, y: gg.y };
        var moved = Math.abs(p.x - gg.x0) + Math.abs(p.y - gg.y0);
        if (moved <= TAP_MOVE) return;                    // a tap: the browser's own click does the rest

        /* A swipe must not also count as a tap on whatever is under the finger when it lifts. */
        if (e.cancelable) e.preventDefault();

        /* A flick: the finger crossed the screen quickly, so keep going a little after it lifts. */
        var ms = Math.max(1, Date.now() - gg.t0);
        if (gg.steps >= FLICK_MIN && (moved / ms) > 1.2) {
            var dx = p.x - gg.x0, dy = p.y - gg.y0, i, n = Math.min(FLICK_EXTRA, Math.floor(gg.steps / 3) + 1);
            var horiz = Math.abs(dx) >= Math.abs(dy);
            for (i = 0; i < n; i++) {
                if (horiz) key(dx > 0 ? KEY.RIGHT : KEY.LEFT);
                else key(dy > 0 ? KEY.DOWN : KEY.UP);
            }
        }
    }

    /* ---------- a mouse wheel, for a desktop browser ---------- */
    function wheel(e) {
        var now = Date.now();
        if (now - lastWheel < 70) return;
        var dx = e.deltaX || 0, dy = e.deltaY || 0;
        if (!dx && !dy) return;
        lastWheel = now;
        if (Math.abs(dx) > Math.abs(dy)) key(dx > 0 ? KEY.RIGHT : KEY.LEFT);
        else key(dy > 0 ? KEY.DOWN : KEY.UP);
        if (e.cancelable) e.preventDefault();
    }

    function install() {
        noGestures();
        var d = global.document;
        d.addEventListener("touchstart", start, { passive: true });
        d.addEventListener("touchmove", move, { passive: false });
        d.addEventListener("touchend", end, { passive: true });
        d.addEventListener("touchcancel", function () { g = null; }, { passive: true });
        global.addEventListener("wheel", wheel, { passive: false });
    }

    if (global.document.readyState === "loading") global.document.addEventListener("DOMContentLoaded", install);
    else install();
})(window);
