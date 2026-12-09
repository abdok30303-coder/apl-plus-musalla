/* v8.9.136: a prayer alert must not bring back what it paused. The manager heard the Isha alert and then the radio's
   own adhan (the station broadcasts it at the same minute), which sounds like takbeer after the alert. Only a
   non-prayer alert resumes now, and every alert leaves a line for Settings > Alert Readiness Check saying what was
   playing and what came back. Runs the real prayer-alert.js against stubbed players. */
var fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("ok   " + m); }

function player(name) {
    var st = { playing: true, resumed: 0, paused: 0 };
    return {
        name: name, _st: st,
        isPlaying: function () { return st.playing; },
        pauseForAlert: function () { st.paused++; st.playing = false; return Promise.resolve(true); },
        resumeAfterAlert: function () { st.resumed++; st.playing = true; return Promise.resolve(true); }
    };
}

function world(opts) {
    var store = {}, timers = [], audioEl = null, toasts = [];
    function noop() {}
    function addEl(tag) {
        var el = { tag: tag, style: {}, handlers: {}, src: "", volume: 1, preload: "", className: "",
            setAttribute: noop, appendChild: noop,
            addEventListener: function (t, h) { el.handlers[t] = h; },
            removeEventListener: function (t, h) { if (el.handlers[t] === h) delete el.handlers[t]; },
            play: function () { return (opts && opts.failPlay) ? Promise.reject(new Error("no sound")) : Promise.resolve(); }, pause: noop };
        if (tag === "audio") audioEl = el;
        return el;
    }
    var doc = {
        readyState: "complete", hidden: false,
        addEventListener: noop, removeEventListener: noop,
        createElement: addEl,
        body: { appendChild: noop, classList: { add: noop, remove: noop } },
        querySelector: function () { return null; }, querySelectorAll: function () { return []; },
        documentElement: { classList: { contains: function () { return false; }, add: noop, remove: noop } }
    };
    var radio = player("radio"), pack = player("recording"), quran = player("quran");
    var APL = {
        lang: "ar",
        t: function (k) { return k; },
        digits: function (x) { return String(x); },
        toast: function (m) { toasts.push(m); },
        sys: { pref: function () { return undefined; } },
        prayer: { list: function () { return []; }, todayKey: function () { return "2026-12-09"; } },
        bgAudio: null, radio: radio, audioPack: pack, quranAudio: quran,
        adhanScreen: { show: noop, done: noop }
    };
    var win = {
        APL: APL, document: doc,
        localStorage: {
            getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
            setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; }
        },
        setTimeout: function (fn, ms) { timers.push({ fn: fn, ms: ms || 0 }); return timers.length; },
        clearTimeout: function (id) { if (timers[id - 1]) timers[id - 1].fn = null; },
        setInterval: function () { return 0; }, clearInterval: noop,
        addEventListener: noop, removeEventListener: noop,
        Date: Date, Math: Math, JSON: JSON, String: String, Number: Number, Object: Object, Array: Array,
        parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN, RegExp: RegExp, Error: Error, Promise: Promise,
        console: console, Uint8Array: Uint8Array, Intl: Intl
    };
    win.window = win;
    vm.runInNewContext(src, win);
    function flush(n) { var p = Promise.resolve(); for (var i = 0; i < (n || 4); i++) p = p.then(function () {}); return p; }
    function runShort() { timers.forEach(function (t) { if (t.fn && t.ms <= 1000) { var f = t.fn; t.fn = null; f(); } }); }
    function ended() { if (audioEl && audioEl.handlers.ended) audioEl.handlers.ended(); }
    return { P: APL.prayerAlert, APL: APL, radio: radio, pack: pack, quran: quran, toasts: toasts,
             flush: flush, runShort: runShort, ended: ended, audio: function () { return audioEl; }, store: store };
}

(async function () {
    var w = world(), P = w.P;
    ok(typeof P._isPrayerAlert === "function", "the prayer-alert rule is exposed for testing");
    ["fajr", "dhuhr", "asr", "maghrib", "isha", "maghrib_ramadan"].forEach(function (k) {
        ok(P._isPrayerAlert(k) === true, k + " is a prayer alert");
    });
    ["task", "cannon", "ramadan-cannon", "", "nonsense"].forEach(function (k) {
        ok(P._isPrayerAlert(k) === false, "\"" + k + "\" is not a prayer alert");
    });
    ok(P._sourcesPlaying().join(",") === "radio,recording,quran", "what is playing is reported for the diagnostic line (got " + P._sourcesPlaying().join(",") + ")");

    /* ---- a prayer alert: the paused players stay paused ---- */
    P.play("isha");
    await w.flush(5);
    w.runShort();
    await w.flush(2);
    ok(w.audio() && /isha\.wav$/.test(w.audio().src || ""), "the Isha alert sound is the one that starts (got " + (w.audio() && w.audio().src) + ")");
    ok(w.radio._st.paused === 1 && w.pack._st.paused === 1 && w.quran._st.paused === 1, "the radio, the recording and the recitation were paused for the alert");
    w.ended();
    await w.flush(3);
    ok(w.radio._st.resumed === 0, "after the Isha alert the radio is NOT resumed automatically (got " + w.radio._st.resumed + ")");
    ok(w.pack._st.resumed === 0, "after the Isha alert the recording is NOT resumed (got " + w.pack._st.resumed + ")");
    ok(w.quran._st.resumed === 0, "after the Isha alert the recitation is NOT resumed (got " + w.quran._st.resumed + ")");
    ok(w.toasts.filter(function (m) { return /resumed|استئناف/.test(m); }).length === 0, "and nothing says it came back: the TV is quiet after the alert");

    var d = P.alarmDiag();
    ok(d && d.lastAlert && d.lastAlert.key === "isha", "the diagnostic line names the alert that just ended (got " + (d && d.lastAlert && d.lastAlert.key) + ")");
    ok(d.lastAlert.wasPlaying.join(",") === "radio,recording,quran", "the line records what was playing before the alert (got " + d.lastAlert.wasPlaying.join(",") + ")");
    ok(d.lastAlert.resumed.length === 0, "the line records that nothing came back (got " + JSON.stringify(d.lastAlert.resumed) + ")");
    var st = P.alarmState();
    ok(st.last && st.last.key === "isha" && Array.isArray(st.last.resumed), "Alert Readiness Check can read that line");

    /* ---- every other alert keeps the old behaviour ---- */
    var w2 = world(), P2 = w2.P;
    P2.play("task");
    await w2.flush(5);
    w2.runShort();
    await w2.flush(2);
    ok(/task-alert\.wav$/.test(w2.audio().src || ""), "the task chime is a different sound (got " + w2.audio().src + ")");
    w2.ended();
    await w2.flush(3);
    ok(w2.radio._st.resumed === 1 && w2.pack._st.resumed === 1 && w2.quran._st.resumed === 1, "a task alert still brings the paused players back");
    var d2 = P2.alarmDiag();
    ok(d2.lastAlert.key === "task" && d2.lastAlert.resumed.join(",") === "radio,recording,quran", "and the line says so (got " + JSON.stringify(d2.lastAlert) + ")");

    /* ---- nothing playing: the line still exists, empty ---- */
    var w3 = world(), P3 = w3.P;
    w3.radio._st.playing = false; w3.pack._st.playing = false; w3.quran._st.playing = false;
    P3.play("maghrib");
    await w3.flush(5);
    w3.runShort();
    await w3.flush(2);
    w3.ended();
    await w3.flush(3);
    var d3 = P3.alarmDiag();
    ok(d3.lastAlert.key === "maghrib" && d3.lastAlert.wasPlaying.length === 0 && d3.lastAlert.resumed.length === 0, "a quiet TV records an empty line, not a crash (got " + JSON.stringify(d3.lastAlert) + ")");

    /* ---- an alert whose sound never plays gives the paused players back ---- */
    var w4 = world({ failPlay: true }), P4 = w4.P;
    P4.play("isha");
    await w4.flush(6);
    w4.runShort();
    await w4.flush(4);
    ok(w4.radio._st.resumed === 1 && w4.pack._st.resumed === 1 && w4.quran._st.resumed === 1,
        "an alert that never played gives the paused players back (got radio " + w4.radio._st.resumed + ", recording " + w4.pack._st.resumed + ", quran " + w4.quran._st.resumed + ")");

    /* ---- the guard is the rule, not an accident of the call sites ---- */
    var fin = src.slice(src.indexOf("function finish(force)"), src.indexOf("function pauseAudioPack()"));
    ok(/if \(force \|\| !isPrayerAlert\(ended\)\)/.test(fin), "finish() resumes only inside the non-prayer branch (or when the alert never played)");
    ok(/finish\(true\)/.test(src), "a daemon failure that already paused the sources gives them back through finish(true)");
    ok((fin.match(/resumeAfterAlert/g) || []).length === 6, "all three resumes live inside that one branch (guard + call each)");

    console.log(fails ? ("FAILED " + fails) : "PASS: a prayer alert resumes nothing and records what it paused; every other alert is unchanged");
    process.exit(fails ? 1 : 0);
})();
