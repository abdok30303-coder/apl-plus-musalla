/* session-resume.js — reopen where he was (his report, Telegram 43790811).
   His TV (QN85B, Tizen 6.5, outside Samsung's multitasking models) tears the
   WebView down when an HDMI input takes the screen, and Vetro's Extra
   performance mode closes background apps after 15 idle minutes, so leaving
   for HDMI used to mean starting the launcher from scratch. Vetro's keep-open
   exemption (vetro_guard in the root daemon) stops the cleaner; for the cases
   the platform still kills us, this module remembers the open page and
   reopens it after boot.
   Only whole pages are remembered (prayer, tasks, settings, control center);
   a modal open over a page resumes to its host page. */
(function (global) {
    "use strict";
    var APL = global.APL = global.APL || {};
    if (APL.sessionResume) return;
    var KEY = "apl.session.resume";
    var PAGES = [
        ["prayerPage", "prayer"],
        ["tasksPage", "tasks"],
        ["settings", "settings"],
        ["controlCenter", "controlcenter"]
    ];
    function store(v) { try { global.localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
    function read() {
        try {
            var raw = global.localStorage.getItem(KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (e) { return null; }
    }
    function mark(id) { store({ id: id, t: Date.now() }); }
    function clear(id) {
        var o = read();
        if (o && o.id === id) { try { global.localStorage.removeItem(KEY); } catch (e) {} }
    }
    function sync(id, o) {
        try { if (o.isOpen && o.isOpen()) mark(id); else clear(id); } catch (e) {}
    }
    /* Wrap every public visibility-changing method once, so open/close/toggle
       from any path (keys, hotkeys, other modules) keeps the mark true. */
    function hook() {
        PAGES.forEach(function (p) {
            var o = APL[p[0]];
            if (!o || o.__srHooked) return;
            o.__srHooked = 1;
            ["open", "close", "toggle"].forEach(function (m) {
                if (typeof o[m] !== "function") return;
                var f = o[m];
                o[m] = function () {
                    var r = f.apply(this, arguments);
                    sync(p[1], o);
                    return r;
                };
            });
        });
    }
    /* Clear BEFORE opening: a page that crashes the app can never boot-loop it. */
    function boot() {
        var o = read();
        try { global.localStorage.removeItem(KEY); } catch (e) {}
        if (!o || !o.id) return;
        var opener = null;
        PAGES.forEach(function (p) {
            if (p[1] === o.id && APL[p[0]] && typeof APL[p[0]].open === "function") opener = APL[p[0]].open;
        });
        if (opener) {
            global.setTimeout(function () {
                try { opener(); } catch (e) {}
            }, 1500);
        }
    }
    APL.sessionResume = { mark: mark, clear: clear, boot: boot };
    hook();
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", function () { global.setTimeout(boot, 400); });
    } else {
        global.setTimeout(boot, 400);
    }
})(window);
