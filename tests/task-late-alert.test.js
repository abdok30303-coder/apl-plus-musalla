/* node tests/task-late-alert.test.js - audit item 12: a task alert that missed its 120 s window is shown late as "Missed: <title>",
   once; and a Vetro sync that failed while hidden is retried when the screen comes back. Summer date on purpose. */
"use strict";
var fs = require("fs"), assert = require("assert");
var src = fs.readFileSync(__dirname + "/../app/js/tasks.js", "utf8");
var syncBlk = src.slice(src.indexOf("    var retryAt = 0, retryStep = 0;"), src.indexOf("    /* v8.9.108 (audit 12): the alert window"));
var alertBlk = src.slice(src.indexOf("    /* v8.9.108 (audit 12): the alert window"), src.indexOf("    function tick() {"));
assert.ok(syncBlk.length > 500 && alertBlk.length > 800, "blocks found");
var BASE = Date.UTC(2026, 6, 1, 7, 0, 0);          /* 2026-07-01 10:00 in Cairo (+3) */
function world(opts) {
    opts = opts || {};
    var st = { now: BASE, toasts: [], notifies: 0, plays: 0, syncCalls: 0, ls: {}, vis: null, timers: [], bgLast: opts.bgLast || null, bgOk: opts.bgOk !== false };
    var G = { localStorage: { getItem: function (k) { return k in st.ls ? st.ls[k] : null; }, setItem: function (k, v) { st.ls[k] = String(v); } },
        setTimeout: function (fn) { st.timers.push(fn); return 1; } };
    var doc = { addEventListener: function (t, fn) { if (t === "visibilitychange") st.vis = fn; }, hidden: false };
    var APL = { toast: function (m) { st.toasts.push(m); }, t: function (s, v) { return v ? s.replace("{title}", v.title) : s; }, prayerAlert: { play: function () { st.plays++; } },
        bgAudio: { available: function () { return Promise.resolve(st.bgOk); }, syncTaskSchedule: function () { st.syncCalls++; return Promise.resolve(); },
            lastFired: function () { return Promise.resolve(st.bgLast); } } };
    var RD = Date; function FDate(a) { return a === undefined ? new RD(st.now) : new RD(a); } FDate.now = function () { return st.now; }; FDate.UTC = RD.UTC;
    var code = "var tasks = T.tasks, lastFired = '', syncedSig = '', syncingVetro = false, LAST_FIRED_KEY = 'k';\n" +
        "function recurs(t) { return !!t.repeat; } function occursOn() { return true; } function taskTime(t) { return t.time; }\n" +
        "function at(day, tm) { return tm === '10:00' ? new Date(" + BASE + ") : null; }\n" +
        "function taskAt(t, day) { return at(day, taskTime(t)); } function todayKey() { return '2026-07-01'; }\n" +
        "function dateToIso() { return '2026-07-01'; } function pad(n) { return (n < 10 ? '0' : '') + n; } function hhmmText(h) { return h; } function notify() { st.notifies++; }\n" +
        "function dayPlus(n, b) { return b; } var sys = { pref: function () { return true; } }; var Date = FDate;\n" + syncBlk + alertBlk +
        "\nreturn { check: checkDueTasks, sync: syncToVetro, failed: function () { return syncFailed; }, last: function () { return lastFired; } };";
    var T = { tasks: opts.tasks || [{ id: "a", title: "Medicine", time: "10:00", date: "2026-07-01" }] };
    var api = new Function("global", "document", "APL", "st", "T", "FDate", code)(G, doc, APL, st, T, FDate);
    return { st: st, api: api, T: T };
}
function lateAt(sec) { return BASE + sec * 1000; }

var w;
(async function () {
    function flush() { return new Promise(function (r) { setTimeout(r, 5); }); }
    /* on time: unchanged behaviour, "Task time", sound played */
    var w0 = world(); w0.st.now = lateAt(30); w0.api.check(); await flush();
    assert.strictEqual(w0.st.toasts.length, 1); assert.strictEqual(w0.st.toasts[0].indexOf("Missed"), -1, "within the window it is the normal alert");
    console.log("ok   on time (30 s): the normal alert, not 'Missed'");
    
    /* the screen was off 5 minutes: shown late, once */
    w = world(); w.st.now = lateAt(300); w.api.check(); await flush();
    assert.strictEqual(w.st.toasts.length, 1, "shown late"); assert.ok(/^Missed: Medicine/.test(w.st.toasts[0]), "says Missed + title: " + w.st.toasts[0]);
    w.st.now = lateAt(330); w.api.check(); await flush(); assert.strictEqual(w.st.toasts.length, 1, "never twice");
    console.log("ok   screen off 5 minutes: shown late as 'Missed', once");

    /* the background service already rang it: only remembered */
    var b = world({ bgLast: { task: "a@2026-07-01_10:00" } }); b.st.now = lateAt(300); b.api.check(); await flush();
    assert.strictEqual(b.st.toasts.length, 0, "the daemon rang it: no late duplicate"); b.api.check(); await flush(); assert.strictEqual(b.st.toasts.length, 0);
    console.log("ok   already rung by the background service: not shown again");

    /* the clock jumped forward 20 minutes past the task: still late-shown; after an hour, dropped (too old) */
    var c = world(); c.st.now = lateAt(20 * 60); c.api.check(); await flush(); assert.strictEqual(c.st.toasts.length, 1, "a 20 minute jump is shown late");
    var d = world(); d.st.now = lateAt(61 * 60); d.api.check(); await flush(); assert.strictEqual(d.st.toasts.length, 0, "over an hour old: not shown");
    console.log("ok   clock jump: 20 min late is shown, over an hour is not");

    /* a done task is never late-shown; a repeating task done today neither */
    var e = world({ tasks: [{ id: "a", title: "X", time: "10:00", date: "2026-07-01", done: true }] }); e.st.now = lateAt(300); e.api.check(); await flush(); assert.strictEqual(e.st.toasts.length, 0);
    console.log("ok   done tasks are not late-shown");

    /* sync retry: a failed sync (Vetro not ready) is retried when the screen returns */
    var s = world({ bgOk: false }); s.api.sync(true); await flush(); await flush();
    assert.strictEqual(s.api.failed(), true, "the failed sync is remembered"); assert.strictEqual(s.st.syncCalls, 0);
    s.st.bgOk = true; s.st.vis();                       /* the screen comes back */
    await flush(); await flush(); assert.strictEqual(s.st.syncCalls, 1, "retried once on return"); assert.strictEqual(s.api.failed(), false, "and the failure flag is cleared");
    s.st.vis(); await flush(); await flush(); assert.strictEqual(s.st.syncCalls, 1, "a later return with a good sync does not resync");
    console.log("ok   failed sync while hidden: retried once when the screen returns");
})().catch(function (e) { console.error(e); process.exit(1); });
