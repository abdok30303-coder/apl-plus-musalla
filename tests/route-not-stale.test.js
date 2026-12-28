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
var s0 = alert.indexOf("function daemonRoute(probe) {");
assert.ok(s0 > 0, "daemonRoute is where the test expects it");
var fn = alert.slice(s0, alert.indexOf("\n    }\n", s0));
var missing = fn.slice(fn.indexOf("if (!APL.bgAudio || !APL.bgAudio.available) {"), fn.indexOf("if (probe && routeProbeAt"));
assert.ok(!/storeRoute\(false\)/.test(missing), "a bridge object that is not loaded yet must not store 'no daemon'");
assert.ok(/if \(st\) \{ routeCache = \{ at: st\.at, root: st\.root \}; return Promise\.resolve\(st\.root\); \}/.test(missing),
    "the remembered answer stands instead");

/* 2. reachable but stale: push again, keep the daemon route when the push works */
assert.ok(/if \(daemonScheduleFresh\(\)\) \{ storeRoute\(true\); return true; \}/.test(fn), "a fresh schedule keeps the daemon route");
assert.ok(/APL\.prayer\.pushSchedule\(true\)/.test(fn), "a stale schedule is pushed again before the route is decided");
assert.ok(/var fresh = pushed === true \|\| daemonScheduleFresh\(\);/.test(fn), "the route follows the push's own answer");
assert.ok(/storeRoute\(false\); return false; \}\);\n        \}, function \(\) \{/.test(fn), "and only a failed push falls back to the alarm route");

/* 3. the remembered answer is re-examined at every start, and used without a probe for six hours */
assert.ok(/ROUTE_TTL_MS = 6 \* 3600000/.test(alert), "the remembered answer is not trusted for a whole day");
var rq = alert.slice(alert.indexOf("function refreshRouteWhenQuiet() {"), alert.indexOf("function daemonPlayed("));
assert.ok(/daemonRoute\(true\)/.test(rq), "the quiet re-check measures the route");
assert.ok(!/ROUTE_TTL_MS/.test(rq), "it no longer skips the check because the remembered answer is young");
assert.ok(/routeProbeAt/.test(alert), "one probe is shared for 30 s, so five start-time syncs are not five round trips");

/* 4. the alarm sync asks for the measured route */
var as = alert.slice(alert.indexOf("function alarmSync() {"), alert.indexOf("var ALARM_DAYS = 7;"));
assert.ok(/return daemonRoute\(true\)\.then\(function \(rooted\) \{/.test(as),
    "alarmSync measures the route instead of trusting the remembered one");

/* 5. the push: visible, and it keeps trying */
var sv = prayer.slice(prayer.indexOf("function syncToVetro(force) {"), prayer.indexOf("/* v1.2.117: local calculation"));
assert.ok(/return APL\.bgAudio\.available\(true\)\.then/.test(sv), "the push asks for the truth, not a cached yes");
assert.ok(/pushFail\("the background player is not answering"\)/.test(sv), "an unreachable player is recorded, not swallowed");
assert.ok(/pushFail\("the push was refused: "/.test(sv), "a refused push is recorded with its reason");
assert.ok(/pushOk\(\);/.test(sv), "a successful push records the time and clears the error");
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
assert.ok(Number(store["apl.daemonScheduleAt"]) > 0, "and stamps the schedule the daemon holds");
console.log("route-not-stale: ok");
