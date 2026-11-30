/* lazy-load.js - v8.7.98
   Tiny dynamic <script> loader (same technique as boot.js's fallback loader). Keeps settings-tree.js and
   adhkar-more.js out of the eager app.bundle.js. Both files stay in the .wgt unchanged, loaded on demand. */
(function (global) {
    "use strict";
    var APL = global.APL = global.APL || {};
    var done = {};      /* path -> true once loaded */
    var pending = {};   /* path -> callbacks waiting on an in-flight load */

    APL.lazyLoad = function (path, cb) {
        if (done[path]) { if (cb) cb(true); return; }
        if (pending[path]) { if (cb) pending[path].push(cb); return; }
        pending[path] = cb ? [cb] : [];
        var s = document.createElement("script");
        s.src = path;
        function finish(ok) {
            if (ok) done[path] = true;   /* on failure stay retryable */
            var cbs = pending[path] || [];
            delete pending[path];
            for (var i = 0; i < cbs.length; i++) { try { cbs[i](ok); } catch (e) {} }
        }
        s.onload = function () { finish(true); };
        s.onerror = function () { finish(false); };
        (document.body || document.documentElement).appendChild(s);
    };
})(window);
