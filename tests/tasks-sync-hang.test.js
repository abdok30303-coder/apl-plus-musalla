/* node tests/tasks-sync-hang.test.js - a hung Vetro relay must not wedge the task-alert sync:
   available()/syncTaskSchedule() time out, the sync recovers, and the tick always re-checks.
   Proves the bug on the pre-fix tasks.js from git (HEAD) and the fix on the working tree. */
"use strict";
var fs = require("fs"), assert = require("assert"), cp = require("child_process");
var newSrc = fs.readFileSync(__dirname + "/../app/js/tasks.js", "utf8");
/* pinned pre-fix source: HEAD moves past the fix commit, so HEAD: would silently compare the
   new code against itself. 5b413f7 is the last commit with the wedging syncToVetro. */
var oldSrc = cp.execSync("git show 5b413f7:app/js/tasks.js", { cwd: __dirname + "/..", encoding: "utf8" });

function load(src, bgAudio) {
  var store = {}, timeouts = [], tickFn = null, visFn = null;
  var g = { localStorage: { getItem: function (k) { return store[k] === undefined ? null : store[k]; }, setItem: function (k, v) { store[k] = String(v); } },
    document: { addEventListener: function (ev, fn) { if (ev === "visibilitychange") visFn = fn; }, hidden: false } };
  g.APL = { t: function (s) { return s; }, lang: "en", toast: function () {}, homeStatus: { set: function () {}, clear: function () {} },
    sys: { pref: function () { return undefined; }, onPref: function () {} },
    timers: { every: function (name, ms, fn) { if (name === "tasks-tick") tickFn = fn; } },
    prayer: { list: function () { return []; } }, bgAudio: bgAudio };
  function fakeTimeout(fn, ms) { timeouts.push({ fn: fn, ms: ms }); return timeouts.length; }
  new Function("window", "document", "setTimeout", "setInterval", src)(g, g.document, fakeTimeout, function () {});
  return { tasks: g.APL.tasks, tick: tickFn,
    flush: function (ms) { timeouts.filter(function (t) { return t.ms === ms; }).forEach(function (t) { t.fn(); }); },
    visible: function () { if (visFn) visFn(); } };
}
function hang() { return new Promise(function () {}); }
function microtask() { return Promise.resolve(); }

/* ---- 1) old code: a hung available() wedges the sync forever ---- */
(function () {
  var calls = 0;
  var bg = { available: function () { calls++; return hang(); }, syncTaskSchedule: function () { return hang(); } };
  var h = load(oldSrc, bg);
  h.tasks.add({ title: "A", repeat: "daily", time: "09:00" });
  return microtask().then(function () {
    h.tasks.add({ title: "B", repeat: "daily", time: "10:00" });
    return microtask();
  }).then(function () {
    assert.equal(calls, 1, "old: second save must not reach available() (stuck)");
    h.flush(10000);
    h.tasks.add({ title: "C", repeat: "daily", time: "11:00" });
    return microtask();
  }).then(function () {
    assert.equal(calls, 1, "old: still stuck after any wait (this is the bug)");
    console.log("ok   old code: one hang wedges syncingVetro forever (bug proven)");
  });
})().then(function () {
  /* ---- 2) new code: a hung available() times out and the next save retries ---- */
  var calls = 0;
  var bg = { available: function () { calls++; return hang(); }, syncTaskSchedule: function () { return hang(); } };
  var h = load(newSrc, bg);
  h.tasks.add({ title: "A", repeat: "daily", time: "09:00" });
  return microtask().then(function () {
    assert.equal(calls, 1);
    h.tasks.add({ title: "B", repeat: "daily", time: "10:00" });
    return microtask();
  }).then(function () {
    assert.equal(calls, 1, "in-flight sync blocks a parallel one, as before");
    h.flush(10000);                                    // the 10 s watchdog
    return microtask().then(microtask);
  }).then(function () {
    h.visible();                                       // foreground again: backoff clock cleared
    h.tasks.add({ title: "C", repeat: "daily", time: "11:00" });
    return microtask();
  }).then(function () {
    assert.equal(calls, 2, "new: after the timeout the sync retries instead of staying stuck");
    console.log("ok   hung available() times out after 10 s and the next save retries");
  });
}).then(function () {
  /* ---- 3) new code: a hung syncTaskSchedule times out and recovers ---- */
  var sched = 0;
  var bg = { available: function () { return Promise.resolve(true); }, syncTaskSchedule: function () { sched++; return hang(); } };
  var h = load(newSrc, bg);
  h.tasks.add({ title: "A", repeat: "daily", time: "09:00" });
  return microtask().then(microtask).then(function () {
    assert.equal(sched, 1);
    h.flush(10000);
    return microtask().then(microtask);
  }).then(function () {
    h.visible();
    h.tasks.add({ title: "B", repeat: "daily", time: "10:00" });
    return microtask().then(microtask);
  }).then(function () {
    assert.equal(sched, 2, "new: hung schedule push times out and retries");
    console.log("ok   hung syncTaskSchedule() times out after 10 s and retries");
  });
}).then(function () {
  /* ---- 4) failure -> backoff -> foreground -> tick pushes the schedule ---- */
  var sched = 0, failFirst = true;
  var bg = { available: function () { return Promise.resolve(true); },
    syncTaskSchedule: function (entries, on) { sched++; if (failFirst) return Promise.reject(new Error("vetro down")); return Promise.resolve(true); } };
  var h = load(newSrc, bg);
  h.tasks.add({ title: "A", repeat: "daily", time: "09:00" });
  return microtask().then(microtask).then(microtask).then(function () {
    assert.equal(sched, 1, "first push failed");
    failFirst = false;
    h.visible();                                       // retryAt = 0
    h.tick();                                          // backoff cleared: the tick retries now
    return microtask().then(microtask).then(microtask);
  }).then(function () {
    assert.equal(sched, 2, "the tick retried the failed push");
    console.log("ok   a failed push is retried by the tick once the backoff passed");
    /* ---- 5) after a success the tick re-checks but does not push an unchanged schedule ---- */
    h.tick();
    return microtask().then(microtask);
  }).then(function () {
    assert.equal(sched, 2, "unchanged schedule is not pushed again");
    console.log("ok   a matching signature is still skipped (no churn)");
  });
}).then(function () {
  /* ---- 6) the tick no longer gates on syncedSig alone (date rollover resyncs) ---- */
  var m = /function tick\(\) \{[\s\S]*?\n    \}/.exec(newSrc);
  assert.ok(m && m[0].indexOf("syncToVetro(false)") > 0 && m[0].indexOf("!syncedSig") < 0, "tick calls syncToVetro unconditionally");
  console.log("ok   the tick always re-checks the schedule, not only while unsynced");
  console.log("6 checks, 0 fail");
}).catch(function (e) { console.error("FAIL", e && e.message); process.exit(1); });
