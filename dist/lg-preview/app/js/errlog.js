/* ============================================================
   errlog.js — Error Log (v1.2.92). Loaded FIRST.

   Keeps the last 50 errors of the launcher (script errors and
   promises nobody caught) with the time, the file and the line, so
   a problem can be read in Settings > Performance > Error Log
   instead of being guessed. The same error twice in a row is
   counted, not repeated. Saved at most every 2 s (one small JSON).
   The bridge keeps its own list (bridge/service.js, /bridge-info).
   ============================================================ */
(function (global) {
    "use strict";

    var KEY = "apl.errlog", MAX = 50, buf = [], dirty = false, timer = null;
    try {
        buf = JSON.parse(global.localStorage.getItem(KEY) || "[]");
        if (!Array.isArray(buf)) buf = [];
        buf = buf.filter(function (x) { return x && typeof x === "object" && typeof x.m === "string"; }).slice(-MAX);   // a damaged save must not break push() or the Error Log page
    } catch (e) { buf = []; }

    function flush() {
        timer = null;
        if (!dirty) return;
        dirty = false;
        try { global.localStorage.setItem(KEY, JSON.stringify(buf)); } catch (e) {}
    }

    function push(kind, msg, where) {
        try {
            var m = String(msg || "").replace(/\s+/g, " ").slice(0, 160);
            var w = String(where || "").slice(0, 80);
            for (var i = buf.length - 1, lim = Math.max(0, buf.length - 5); i >= lim; i--) {   // alternating errors must dedupe too; the where keeps same-message different-file apart
                var e2 = buf[i];
                if (e2.m === m && e2.k === kind && e2.w === w) { e2.n = (e2.n || 1) + 1; e2.t = Date.now(); break; }
            }
            if (i < lim) {
                buf.push({ t: Date.now(), k: kind, m: m, w: w, n: 1 });
                if (buf.length > MAX) buf.splice(0, buf.length - MAX);
            }
            dirty = true;
            if (!timer) timer = setTimeout(flush, 2000);
        } catch (e) {}
    }

    /* v8.9.97: the 2 s debounce must not eat the last error before an abrupt exit: write it when the page is hidden or closing */
    try {
        global.document.addEventListener("visibilitychange", function () { if (global.document.hidden) flush(); });
        global.addEventListener("pagehide", flush, false);
    } catch (eF) {}

    // Not in the capture phase: a missing picture is not a script error and does not come here.
    global.addEventListener("error", function (ev) {
        var f = ev && ev.filename ? String(ev.filename).replace(/^.*\//, "") + ":" + (ev.lineno || 0) : "";
        /* the bundle's line numbers move with every build: the first stack frame names the function that threw */
        try {
            var st = ev && ev.error && ev.error.stack ? String(ev.error.stack).split("\n") : [], fm = null;
            for (var si = 0; si < st.length && !fm; si++) fm = /^\s*at\s+([^\s(]+)\s+\(/.exec(st[si]);
            if (fm) f = (f ? f + " " : "") + fm[1];
        } catch (eS) {}
        push("error", (ev && ev.message) || "error", f);
    }, false);
    global.addEventListener("unhandledrejection", function (ev) {
        var r = ev && ev.reason;
        var txt = r && r.message ? r.message : (typeof r === "string" ? r : (r && r.name) || "rejected");
        var wl = "";
        if (r && r.stack) { var sl = String(r.stack).split("\n"); if (sl.length > 1) wl = sl[1].replace(/^.*\//, "").trim(); }
        push("promise", txt, wl);
    }, false);

    global.APL_ERRLOG = {
        list: function () { return buf.slice(); },
        clear: function () { buf = []; dirty = false; if (timer) { clearTimeout(timer); timer = null; } try { global.localStorage.removeItem(KEY); } catch (e) {} },
        push: push
    };
})(window);
