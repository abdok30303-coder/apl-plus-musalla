/* ============================================================
   boot.js — launcher start-up (local only, custom build).

   The original loader could run a version of the launcher downloaded
   from GitHub (a bundle kept in localStorage, images read from
   raw.githubusercontent.com). This custom build has NO automatic
   update and reads NOTHING from the network at start-up: the launcher
   always runs the code that is inside the installed .wgt.

   What is kept, unchanged, for the rest of the code:
     APL_ASSET(path)  → the path as it is (no rewriting to a web URL)
     APL_UPDATE       → the object js/system.js and js/diag.js read,
                        reporting the installed version only
   Scripts are still loaded in the order written by tools/make-build.py
   (js/build.js), so a missing file is reported by tools/verify.py.
   ============================================================ */
(function (global) {
    "use strict";

    var LOADER = 1;
    var BUILD = global.APL_BUILD || { version: "0", scripts: [], images: [] };

    /* A bundle left by an earlier version of the original project is dropped:
       it would replace this custom build with upstream code. */
    try { global.localStorage.removeItem("apl.bundle"); } catch (e) {}

    /* Every image is in the package: nothing is ever re-pointed to a web URL. */
    global.APL_ASSET = function (p) { return p; };
    global.APL_UPDATE = {
        LOADER: LOADER,
        REPO: "abdok30303-coder/apl-plus-musalla", BRANCH: "main", RAW: "https://raw.githubusercontent.com/abdok30303-coder/apl-plus-musalla/main/",
        cmp: function () { return 0; },
        installed: BUILD.version,
        running: BUILD.version,
        fromBundle: false,
        custom: true
    };

    /* v1.1.2: all scripts come in ONE file (js/app.bundle.js, made by tools/make-bundle.py):
       one request instead of ~50 one after the other. If the bundle cannot be loaded for any
       reason, the separate files are loaded one by one, in the same order, as before. */
    var list = BUILD.scripts || [], i = 0;
    var TIMEOUT_MS = 6000;
    /* Files the launcher cannot run without. If one of these fails or hangs, loading stops and a
       plain error screen says which file, instead of a black screen or a half-started launcher. */
    var CRITICAL = { "js/safe-store.js": 1, "js/i18n.js": 1, "js/catalog.js": 1, "js/system.js": 1, "js/navigation.js": 1, "js/apps.js": 1, "js/launcher.js": 1 };
    function fail(src, why) {
        try { (global.APL_BOOT_FAILED = global.APL_BOOT_FAILED || []).push(src); } catch (eF) {}
        try { if (global.console && console.error) console.error("boot: " + why + " " + src); } catch (eC) {}
    }
    /* v8.9.171 (owner, 19 Dec 2026): the guard around the loader below only covers loading the scripts. A bundle that
       throws while it RUNS is not caught by it, so the page keeps a failure screen of its own: window.onerror and
       window.onunhandledrejection draw it, and a watchdog draws it at 8 s if the Home Screen is still not ready. One
       sentence, the version, and a button. */
    var failed = false;
    function failureScreen(why) {
        /* v8.9.172 (review): once the Home Screen is up, nothing covers it - not a late throw from a background timer,
           not the watchdog. launcher.js sets APL_BOOT_OK after it has drawn the rows. */
        if (global.APL_BOOT_OK) return;
        if (failed) return;
        failed = true;
        try {
            var old = document.getElementById("apl-boot-fail");
            if (old && old.parentNode) old.parentNode.removeChild(old);
            var d = document.createElement("div");
            d.id = "apl-boot-fail";
            d.style.cssText = "position:fixed;left:0;top:0;right:0;bottom:0;z-index:99999;background:#101418;color:#fff;font:30px/1.6 sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:60px";
            var a = document.createElement("div");
            a.style.cssText = "font-size:40px;margin-bottom:18px";
            a.textContent = "تعذر تشغيل المشغل";
            var b = document.createElement("div");
            b.style.cssText = "opacity:.75;font-size:24px;margin-bottom:8px";
            b.textContent = "Salah Launcher could not start";
            var v = document.createElement("div");
            v.style.cssText = "opacity:.55;font-size:20px;margin-bottom:34px";
            v.textContent = "v" + (BUILD.version || "?");
            var btn = document.createElement("div");
            btn.style.cssText = "font-size:28px;padding:18px 46px;border-radius:16px;background:#1f6feb;color:#fff;cursor:pointer";
            btn.textContent = "جرب تاني";
            btn.onclick = function () { try { global.location.reload(); } catch (e) {} };
            d.appendChild(a); d.appendChild(b); d.appendChild(v); d.appendChild(btn);
            (document.body || document.documentElement).appendChild(d);
        } catch (e) {}
    }
    try { global.onerror = function (msg) { failureScreen(msg); return false; }; } catch (eO) {}
    try {
        if (global.addEventListener) global.addEventListener("unhandledrejection", function (e) {
            failureScreen((e && e.reason && (e.reason.message || e.reason)) || "promise");
        });
    } catch (eR) {}
    try { setTimeout(function () { if (!global.APL_BOOT_OK) failureScreen("watchdog"); }, 8000); } catch (eW) {}

    function bootError(src, why) {
        try {
            var d = document.createElement("div");
            d.style.cssText = "position:fixed;left:0;top:0;right:0;bottom:0;z-index:99999;background:#101418;color:#fff;font:32px sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:60px";
            d.innerHTML = "<div style='font-size:44px;margin-bottom:24px'>تعذر تشغيل المشغّل</div><div>Salah Launcher could not start</div><div style='margin-top:24px;font-size:26px;opacity:.75'></div>";
            d.lastChild.textContent = src + " (" + why + ") - " + (BUILD.version || "");
            document.body.appendChild(d);
        } catch (eB) {}
    }
    function separate() {
        if (separate.started) return; separate.started = true;   /* never twice */
        var done = global.APL_BUNDLE_DONE || {};
        (function next() {
            while (i < list.length && done[list[i]]) i++;   /* already ran inside the half-loaded bundle: do not run again */
            if (i >= list.length) return;
            var s = document.createElement("script"), src = list[i++], once = false, timer = 0;
            function step(ok, why) {
                if (once) return; once = true;
                if (timer) clearTimeout(timer);
                if (ok) { next(); return; }
                fail(src, why);   /* cgn-18: a missing file used to pass in silence */
                if (CRITICAL[src]) { bootError(src, why); return; }
                next();
            }
            s.src = src;
            s.onload = function () { step(true); };
            s.onerror = function () { step(false, "failed to load"); };
            timer = setTimeout(function () { step(false, "timed out"); }, TIMEOUT_MS);
            document.body.appendChild(s);
        })();
    }
    /* v8.9.170 (owner, 19 Dec 2026): the whole start-up is wrapped, so a throw anywhere in it still puts a screen in
       front of the person instead of a black page with the loader stopped. */
    try {
    if (BUILD.bundle) {
        var b = document.createElement("script");
        b.src = BUILD.bundle;
        b.onerror = separate;
        /* v1.2.101: time from the start of the page to the end of the bundle (shown in Settings > Performance > Error Report) */
        b.onload = function () {
            try { global.APL_BOOT_MS = Math.round(global.performance.now()); } catch (e) {}
            /* cgn-18: a bundle that loads but throws before its end marker leaves a half-started
               launcher with no recovery - onload fires either way, so check the marker. */
            if (!global.APL_BUNDLE_END) {
                try { if (global.console && console.error) console.error("boot: app.bundle.js did not run to its end; loading the separate files"); } catch (eC) {}
                separate();
            }
        };
        document.body.appendChild(b);
    } else {
        separate();
    }
    } catch (eBoot) {
        try { fail("boot", (eBoot && eBoot.message) || "throw"); } catch (eF) {}
        try { failureScreen((eBoot && eBoot.message) || "throw"); } catch (eB2) {}
    }
})(window);
