/* node tests/prayer-sync-hang.test.js - a hung Vetro relay must not wedge the prayer-alert sync:
   available()/syncPrayerSchedule() time out, the sync recovers, and the tick always re-checks.
   Proves the bug on the pre-fix prayer.js from git (HEAD) and the fix on the working tree. */
"use strict";
var fs = require("fs"), assert = require("assert"), cp = require("child_process");
var newSrc = fs.readFileSync(__dirname + "/../app/js/prayer.js", "utf8");
/* pinned pre-fix source: HEAD moves past the fix commit, so HEAD: would silently compare the
   new code against itself. bb42024 is the last commit with the wedging syncToVetro. */
var oldSrc = cp.execSync("git show bb42024:app/js/prayer.js", { cwd: __dirname + "/..", encoding: "utf8" });

function load(src, bgAudio) {
  var store = {}, timeouts = [], prefHandlers = {}, visFn = null;
  var doc = { addEventListener: function (ev, fn) { if (ev === "visibilitychange") visFn = fn; },
    documentElement: { style: { setProperty: function () {} } }, hidden: false };
  var g = { localStorage: { getItem: function (k) { return store[k] === undefined ? null : store[k]; }, setItem: function (k, v) { store[k] = String(v); } },
    addEventListener: function () {}, removeEventListener: function () {},
    document: doc };
  g.APL = { t: function (s) { return s; }, lang: "en", toast: function () {},
    homeStatus: { set: function () {}, clear: function () {} },
    sys: { pref: function () { return undefined; }, onPref: function (k, fn) { prefHandlers[k] = fn; } },
    timers: { every: function () {} }, bgAudio: bgAudio };
  function fakeTimeout(fn, ms) { timeouts.push({ fn: fn, ms: ms }); return timeouts.length; }
  new Function("window", "document", "setTimeout", "setInterval", src)(g, doc, fakeTimeout, function () {});
  return { fire: function () { prefHandlers.prayerAlerts(); },          // syncToVetro(true)
    flush: function (ms) { timeouts.filter(function (t) { return t.ms === ms; }).forEach(function (t) { t.fn(); }); },
    visible: function () { if (visFn) visFn(); } };
}
function hang() { return new Promise(function () {}); }
function microtask() { return Promise.resolve(); }

/* ---- 1) old code: a hung available() wedges the prayer sync forever ---- */
(function () {
  var calls = 0;
  var bg = { available: function () { calls++; return hang(); }, syncPrayerSchedule: function () { return hang(); } };
  var h = load(oldSrc, bg);
  h.fire();
  return microtask().then(function () {
    assert.equal(calls, 1);
    h.fire();                                             // syncingVetro is stuck true
    return microtask();
  }).then(function () {
    assert.equal(calls, 1, "old: the second sync never reaches available() (stuck)");
    h.flush(10000);                                       // old code has no watchdog here
    h.visible(); h.fire();
    return microtask();
  }).then(function () {
    assert.equal(calls, 1, "old: still stuck after any wait (this is the bug)");
    console.log("ok   old code: one hang wedges syncingVetro forever (bug proven)");
  });
})().then(function () {
  /* ---- 2) new code: a hung available() times out and the next sync retries ---- */
  var calls = 0;
  var bg = { available: function () { calls++; return hang(); }, syncPrayerSchedule: function () { return hang(); } };
  var h = load(newSrc, bg);
  h.fire();
  return microtask().then(function () {
    assert.equal(calls, 1);
    h.flush(10000);                                       // the 10 s watchdog
    return microtask().then(microtask);
  }).then(function () {
    h.visible();                                          // foreground again: backoff clock cleared
    h.fire();
    return microtask();
  }).then(function () {
    assert.equal(calls, 2, "new: the sync retried after the timeout");
    console.log("ok   hung available() times out after 10 s and the next sync retries");
  });
}).then(function () {
  /* ---- 3) new code: a hung syncPrayerSchedule() times out and recovers ---- */
  var avail = 0, syncs = 0;
  var bg = { available: function () { avail++; return Promise.resolve(true); },
    syncPrayerSchedule: function () { syncs++; return hang(); } };
  var h = load(newSrc, bg);
  h.fire();
  return microtask().then(microtask).then(function () {
    assert.equal(syncs, 1);
    h.flush(10000);
    return microtask().then(microtask).then(microtask);
  }).then(function () {
    h.visible(); h.fire();
    return microtask().then(microtask).then(microtask);
  }).then(function () {
    assert.equal(syncs, 2, "new: syncPrayerSchedule retried after the timeout");
    console.log("ok   hung syncPrayerSchedule() times out after 10 s and retries");
  });
}).then(function () {
  /* ---- 4) the tick always re-checks the schedule, not only while unsynced ---- */
  assert(/if \(!syncedSig\) syncToVetro\(false\);/.test(oldSrc), "old tick must carry the gated call");
  var m = /function tick\(\) \{[\s\S]{0,400}?syncToVetro\(false\);/.exec(newSrc);
  assert(m, "new tick must call syncToVetro(false)");
  assert(!/if \(!syncedSig\)/.test(m[0]), "new tick must call it unconditionally");
  console.log("ok   the tick always re-checks the schedule, not only while unsynced");
  console.log("4 checks, 0 fail");
}).catch(function (e) { console.error("FAIL", e && e.message); process.exit(1); });
