/* session-resume.js — reopen where he was (his report, Telegram 43790811).
   His TV (QN85B, Tizen 6.5, outside Samsung's multitasking models) tears the
   WebView down when an HDMI input takes the screen, and Vetro's Extra
   performance mode closes background apps after 15 idle minutes, so leaving
   for HDMI used to mean starting the launcher from scratch. Vetro's keep-open
   exemption (vetro_guard in the root daemon) stops the cleaner; for the cases
   the platform still kills us, this module remembers the open page and
   reopens it after boot.
   Only whole pages are remembered (prayer, tasks, settings, control center, and
   the Quran reader, which comes back on the page the khatma already stores);
   a modal open over a page resumes to its host page. */
(function (global) {
    "use strict";
    var APL = global.APL = global.APL || {};
    if (APL.sessionResume) return;
    var KEY = "apl.session.resume";
    /* v8.9.108 (review 1): the mark carries its own time but nothing read it, so a page left open a week ago
       reopened by itself after the next boot. Six hours is longer than any HDMI trip and shorter than a night. */
    var MAX_AGE = 6 * 3600 * 1000;
    /* v8.9.108 (review 1): the reader was missing, so after an HDMI trip the launcher came back to the Home
       screen and the page he was reading was lost, even though the khatma keeps it. APL.quran is the reader that
       actually opens when js/quran.js is present (khatma.open hands over to it), and it reports its own state
       through diagnostics().opened, so the mark follows the screen he is really on. */
    var PAGES = [
        { id: "prayer", mod: "prayerPage" },
        { id: "tasks", mod: "tasksPage" },
        { id: "settings", mod: "settings" },
        { id: "controlcenter", mod: "controlCenter" },
        { id: "quran", mod: "quran", probe: function (o) {
            try { return !!(o.diagnostics && o.diagnostics().opened); } catch (e) { return false; }
        } }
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
    function isOpenNow(p, o) {
        if (p.probe) return !!p.probe(o);
        return !!(o.isOpen && o.isOpen());
    }
    function sync(p, o) {
        try { if (isOpenNow(p, o)) mark(p.id); else clear(p.id); } catch (e) {}
    }
    /* Wrap every public visibility-changing method once, so open/close/toggle
       from any path (keys, hotkeys, other modules) keeps the mark true. */
    function hook() {
        PAGES.forEach(function (p) {
            var o = APL[p.mod];
            if (!o || o.__srHooked) return;
            o.__srHooked = 1;
            ["open", "close", "toggle"].forEach(function (m) {
                if (typeof o[m] !== "function") return;
                var f = o[m];
                o[m] = function () {
                    var r = f.apply(this, arguments);
                    sync(p, o);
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
        if (!o.t || !(Date.now() - o.t >= 0) || Date.now() - o.t > MAX_AGE) return;   /* stale or clock-skewed: start clean */
        var opener = null;
        PAGES.forEach(function (p) {
            if (p.id === o.id && APL[p.mod] && typeof APL[p.mod].open === "function") opener = APL[p.mod].open;
        });
        if (opener) {
            global.setTimeout(function () {
                try { opener(); } catch (e) {}
            }, 1500);
        }
    }
    APL.sessionResume = { mark: mark, clear: clear, boot: boot, _maxAge: MAX_AGE };
    hook();
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", function () { global.setTimeout(boot, 400); });
    } else {
        global.setTimeout(boot, 400);
    }
})(window);
