/* node tests/route-not-stale.test.js - v8.9.374
   The route that decided the TV should open the launcher at every prayer, and the four silent steps that got it there.
   What this test holds:
     1. A missing bridge object at the instant of a start no longer writes "no daemon" over a good remembered answer.
     2. A reachable daemon that holds no fresh times is pushed to again, and the daemon route is kept when the push
        works, instead of flipping to the system alarm.
     3. The remembered answer does not survive a day unexamined: it is re-probed at every start, and it is only used
        without a probe for six hours.
     4. alarmSync, the thing that registers the alarms, asks for a measured route rather than the remembered one.
     5. A failing push is written down with its reason and its time, it keeps retrying every minute, and the readiness
        screen shows it.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var alert = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");
var prayer = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer.js"), "utf8");
var tree = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");

/* 1. the bridge object that has not loaded yet is not evidence of anything */
var s0 = alert.indexOf("function daemonVerdict(probe) {");
assert.ok(s0 > 0, "daemonVerdict is where the test expects it");
var fn = alert.slice(s0, alert.indexOf("\n    }\n", s0));
var missing = fn.slice(fn.indexOf("if (!APL.bgAudio || (!APL.bgAudio.available"), fn.indexOf("if (probe && routeProbeAt"));
assert.ok(!/storeRoute\(false\)/.test(missing), "a bridge object that is not loaded yet must not store 'no daemon'");
assert.ok(/return Promise\.resolve\("unknown"\)/.test(missing), "and v8.9.375: it says so instead of answering 'no'");
assert.ok(/if \(st && st\.root\) \{ routeCache = \{ at: st\.at, root: true, known: true \}; return Promise\.resolve\("daemon"\); \}/.test(missing),
    "a remembered yes stands instead; a remembered no does not");

/* 2. reachable but stale: push again, keep the daemon route when the push works */
assert.ok(/if \(daemonScheduleFresh\(\)\) \{ daemonHolds\(\); return "daemon"; \}/.test(fn), "a fresh schedule keeps the daemon route, and drops the stale alarms");
assert.ok(/APL\.prayer\.pushSchedule\(true\)/.test(fn), "a stale schedule is pushed again before the route is decided");
assert.ok(/var fresh = pushed === true \|\| daemonScheduleFresh\(\);/.test(fn), "the route follows the push's own answer");
assert.ok(/storeRoute\(false, a\.definite\);\n                    return a\.definite \? "alarm" : "unknown";/.test(fn), "and only a failed push falls back to the alarm route - as unknown when the push never got through");

/* 3. the remembered answer is re-examined at every start, and used without a probe for six hours */
assert.ok(/ROUTE_TTL_MS = 6 \* 3600000/.test(alert), "the remembered answer is not trusted for a whole day");
var rq = alert.slice(alert.indexOf("function refreshRouteWhenQuiet() {"), alert.indexOf("function daemonPlayed("));
assert.ok(/daemonRoute\(true\)/.test(rq), "the quiet re-check measures the route");
assert.ok(!/ROUTE_TTL_MS/.test(rq), "it no longer skips the check because the remembered answer is young");
assert.ok(/routeProbeAt/.test(alert), "one probe is shared for 30 s, so five start-time syncs are not five round trips");

/* 4. the alarm sync asks for the measured route */
var as = alert.slice(alert.indexOf("function alarmSync() {"), alert.indexOf("function alarmSyncSystem() {"));
assert.ok(/return daemonVerdict\(true\)\.then\(function \(verdict\) \{/.test(as),
    "alarmSync measures the route instead of trusting the remembered one");
assert.ok(/if \(verdict === "unknown"\) \{/.test(as), "and v8.9.375: an unanswered measurement registers nothing");

/* 5. the push: visible, and it keeps trying */
var sv = prayer.slice(prayer.indexOf("function syncToVetro(force) {"), prayer.indexOf("/* v1.2.117: local calculation"));
assert.ok(/return APL\.bgAudio\.available\(true\)\.then/.test(sv), "the push asks for the truth, not a cached yes");
assert.ok(/pushFail\("the background player is not answering"\)/.test(sv), "an unreachable player is recorded, not swallowed");
assert.ok(/pushFail\("the push was refused: "/.test(sv), "a refused push is recorded with its reason");
assert.ok(/pushOk\(untilMs\);/.test(sv), "a successful push records the window it covers and clears the error");
assert.ok(/APL\.bgAudio\.revive/.test(sv), "a dead bridge is revived before the push gives up");
assert.ok(/pushSchedule: syncToVetro/.test(prayer), "the route decision can call the push");
assert.ok(/pushState: function \(\)/.test(prayer), "and the screen can read what happened to it");

/* the wait between tries is a minute, not five: a launcher left open keeps trying */
var bo = prayer.slice(prayer.indexOf("function backOff() {"), prayer.indexOf("document.addEventListener(\"visibilitychange\""));
assert.ok(/60000/.test(bo), "the backoff is capped at a minute: " + bo);

/* the readiness screen prints it */
assert.ok(/function pushLines\(\)/.test(tree), "the readiness screen has the push lines");
assert.ok(/⚠ The prayer times could not be handed to the background player: \{w\}/.test(tree), "a failure is a warning line");
assert.ok(/pushLines\(\) \+/.test(tree), "and it is in the message");

/* pushOk / pushFail behave: a fake storage proves the two directions */
var s1 = prayer.indexOf("var PUSH_ERR_KEY = \"apl.schedPushErr\"");
var block = prayer.slice(s1, prayer.indexOf("function backOff()", s1));
var store = {};
var w = { global: { localStorage: {
    setItem: function (k, v) { store[k] = String(v); },
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    removeItem: function (k) { delete store[k]; }
} }, Date: Date, String: String, JSON: JSON };
vm.runInNewContext(block + "\nthis.pushFail = pushFail; this.pushOk = pushOk;", w);
w.pushFail("no answer");
var err = JSON.parse(store.apl_schedPushErr || store["apl.schedPushErr"]);
assert.ok(err && err.why === "no answer" && err.at > 0, "a failure is stored with its reason and time: " + JSON.stringify(store));
w.pushOk();
assert.ok(!store["apl.schedPushErr"], "a success clears the failure");
assert.ok(Number(store["apl.daemonScheduleAt"]) > 0, "and stamps when the push happened");

/* 6. v8.9.374 (review round): the remembered answer is judged at the READ, not only when it was written. One boolean
   held two facts, and the second - is the schedule still fresh - can die while the first is still true. */
assert.ok(/if \(st\.known && \(!st\.root \|\| daemonScheduleFresh\(\)\)\) \{/.test(fn), "a remembered 'daemon' is re-judged on freshness when it is read");
assert.ok(/it said daemon, and the schedule it stood on is no longer fresh/.test(fn), "and falls through to a real measurement when it is not");

/* 7. a future stamp is a broken clock, not freshness */
assert.ok(!/var age = Date\.now\(\) - t;/.test(alert), "the age of the push is no longer what is judged");
assert.ok(/var until = 0;/.test(alert), "the window the data covers is what is judged");

/* 8. a good push writes the route and drops the alarms it invalidates */
assert.ok(/function daemonHolds\(\) \{/.test(alert), "daemonHolds exists");
assert.ok(/daemonHolds: daemonHolds,/.test(alert), "and is exported for the push");
var dh0 = alert.indexOf("function daemonHolds() {");
var dh = alert.slice(dh0, alert.indexOf("\n    }\n", dh0));
assert.ok(/storeRoute\(true\)/.test(dh) && /clearAlarms\(\)/.test(dh), "it writes the route and clears the alarms: " + dh.length);
assert.ok(/APL\.prayerAlert\.daemonHolds\) APL\.prayerAlert\.daemonHolds\(\)/.test(prayer), "the push calls it on success");

/* 9. a setItem that throws is not a stored answer, and the diagnostic says so */
assert.ok(/routeStoredOk: wrote/.test(alert), "the diagnostic carries whether the write really happened");
assert.ok(/routeStoredOk === false/.test(tree), "and the readiness screen says so when it did not");
(function () {
    var a = alert.indexOf('    var SCHED_KEY = "apl.daemonScheduleAt"');
    var b = alert.indexOf('    /* "fajr@2026-12-05_12:46" is the daemon');
    var code = alert.slice(a, b) + "\nthis.daemonScheduleFresh = daemonScheduleFresh; this.storeRoute = storeRoute; this.routeCache = function () { return routeCache; };";
    var diags = [];
    var store = {};
    var w = {
        Promise: Promise, JSON: JSON, Date: Date, String: String, Number: Number, Error: Error,
        APL: { bgAudio: null },
        localStorage: {
            getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
            setItem: function (k, v) { store[k] = String(v); },
            removeItem: function (k) { delete store[k]; }
        },
        diag: function (d) { diags.push(d || {}); }
    };
    w.global = w; w.window = w;
    vm.runInNewContext(code, w);
    assert.strictEqual(w.daemonScheduleFresh(), false, "no window recorded: not fresh, so it is pushed again");
    store["apl.daemonScheduleUntil"] = String(Date.now() + 30 * 24 * 3600000);
    assert.strictEqual(w.daemonScheduleFresh(), true, "a window reaching thirty days ahead is fresh");
    store["apl.daemonScheduleAt"] = String(Date.now() - 60000);
    assert.strictEqual(w.daemonScheduleFresh(), true, "a minute-old stamp is fresh");
    /* v8.9.374 (section D, precise form): the question is how far the data reaches, never how long ago the push was */
    store["apl.daemonScheduleUntil"] = String(Date.now() + 40 * 3600000);
    assert.strictEqual(w.daemonScheduleFresh(), true, "a window reaching forty hours ahead is fresh, however long ago it was pushed");
    store["apl.daemonScheduleUntil"] = String(Date.now() + 3600000);
    assert.strictEqual(w.daemonScheduleFresh(), false, "a window that no longer reaches a day ahead is not fresh");
    w.localStorage.setItem = function () { throw new Error("QuotaExceededError"); };
    w.storeRoute(true);
    var last = diags[diags.length - 1];
    assert.strictEqual(last.routeStoredOk, false, "a refused write is reported as not stored: " + JSON.stringify(last));
    assert.strictEqual(last.routeStored, true, "the intent is still recorded separately");
})();


/* 10. v8.9.374 (section D): a failed route check is "unknown", never "alarm". The old catch returned "alarm", which
   recorded a failure to find out as a definite answer - the same mistake as the bridge overwrite. */
assert.ok(/routeError: "the check did not finish"/.test(alert), "routeCheck records a failed check as unknown");
assert.ok(!/\}, function \(\) \{ return "alarm"; \}\);/.test(alert), "the fallback that called a failure the alarm route is gone");

/* 11. v8.9.374 (section D): the freshness window matches the data the push hands over (thirty days), not how often the
   launcher is opened. A day and a half is not stale. */
assert.ok(/SCHED_UNTIL_KEY = "apl\.daemonScheduleUntil"/.test(alert), "the window the push covers is what is stored");
assert.ok(/return until > Date\.now\(\) \+ SCHED_MARGIN_MS;/.test(alert), "fresh means it still reaches a day ahead");
assert.ok(!/SCHED_FRESH_MS/.test(alert), "the 36-hour constant is deleted, not replaced with another number");
assert.ok(/if \(!\(until > 0\)\) return false;/.test(alert), "a storage without the window is not fresh, never a guess");

console.log("route-not-stale: ok");
