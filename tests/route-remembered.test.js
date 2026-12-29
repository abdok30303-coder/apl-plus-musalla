/* node tests/route-remembered.test.js - v8.9.187
   The alert route is remembered, not re-discovered at every question.
   What this test holds:
     1. A stored answer younger than six hours is used with NO call to Vetro - the prayer-time path cannot be slow.
     2. The first run (nothing stored) asks once and stores the answer with its time.
     3. A Vetro that does not answer does not turn a known root into "no root": the last good answer stands.
     4. v8.9.374: a bridge object that has not loaded yet is not evidence either - it must not overwrite a good answer
        with "no root". Only an answer that actually came back "no" is stored as no root.
     5. v8.9.374: the quiet refresh probes at every start, not only when the stored answer is a day old; Settings
        measures now.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");

var a = src.indexOf('    var SCHED_KEY = "apl.daemonScheduleAt"');
var b = src.indexOf("    /* \"fajr@2026-12-05_12:46\" is the daemon's last-fired stamp");
assert(a > 0 && b > a, "the route block is where the test expects it");
var code = src.slice(a, b) +
    "\nthis.daemonRoute = daemonRoute; this.storedRoute = storedRoute; this.storeRoute = storeRoute;" +
    "\nthis.refresh = refreshRouteWhenQuiet; this.cache = function () { return routeCache; };";

function world(opts) {
    opts = opts || {};
    var store = opts.store || {};
    var w = {
        Promise: Promise, JSON: JSON, Date: Date, String: String, Number: Number, Error: Error,
        setTimeout: function () { return 0; },
        /* v8.9.375 (review, رعد): a background object without availableProbe cannot call its "false" an answer, so a
           test that wants a measured no-root says so with availableProbe. */
        APL: { bgAudio: opts.available ? (opts.probe ? { available: opts.available, availableProbe: opts.probe }
                                                                 : { available: opts.available }) : null },
        localStorage: {
            getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
            setItem: function (k, v) { store[k] = String(v); },
            removeItem: function (k) { delete store[k]; }
        },
        store: store, calls: 0, diagCalls: []
    };
    w.diag = function (p) { w.diagCalls.push(p || {}); };
    w.global = w; w.window = w;
    vm.runInNewContext(code, w);
    return w;
}

async function main() {
    /* 1. a stored answer younger than a day: no probe at all */
    /* v8.9.374: the remembered answer carries a reason - a fresh schedule stamp - and it is judged at the read */
    var w1 = world({ store: { "apl.daemonRoute": JSON.stringify({ root: true, at: Date.now() - 3600000 }),
                              "apl.daemonScheduleUntil": String(Date.now() + 30 * 24 * 3600000) },
                     available: function () { w1.calls++; return Promise.resolve(true); } });
    var r1 = await w1.daemonRoute();
    assert.strictEqual(r1, true, "the remembered answer is used");
    assert.strictEqual(w1.calls, 0, "with no call to Vetro at all: " + w1.calls);

    var w1b = world({ store: { "apl.daemonRoute": JSON.stringify({ root: false, at: Date.now() - 3600000 }),
                               "apl.daemonScheduleUntil": String(Date.now() + 30 * 24 * 3600000) },
                      available: function () { w1b.calls++; return Promise.resolve(true); } });
    var r1b = await w1b.daemonRoute();
    assert.strictEqual(r1b, false, "a remembered 'no root' is used too");
    assert.strictEqual(w1b.calls, 0, "and it is not re-asked either");

    /* 2. nothing stored: one question, and the answer is kept with its time */
    var w2 = world({ available: function () { w2.calls++; return Promise.resolve(true); },
                     store: { "apl.daemonScheduleUntil": String(Date.now() + 30 * 24 * 3600000) } });
    var r2 = await w2.daemonRoute();
    assert.strictEqual(w2.calls, 1, "the first run asks once");
    assert.strictEqual(r2, true, "a daemon with a fresh schedule is the root route");
    var kept = JSON.parse(w2.store["apl.daemonRoute"]);
    assert.strictEqual(kept.root, true, "and the answer is stored");
    assert.ok(Date.now() - kept.at < 5000, "with the time it was checked");
    assert.ok(w2.diagCalls.some(function (d) { return d.routeStoredAt; }), "the check time also reaches the diagnostics");

    /* 3. Vetro does not answer: the known root stands (this is what opened the launcher at a prayer time) */
    var w3 = world({ store: { "apl.daemonRoute": JSON.stringify({ root: true, at: Date.now() - 90000000 }) },
                     available: function () { w3.calls++; return Promise.reject(new Error("timeout")); } });
    var r3 = await w3.daemonRoute();
    assert.strictEqual(r3, true, "a refused answer is not 'no root': " + r3);
    assert.strictEqual(JSON.parse(w3.store["apl.daemonRoute"]).root, true, "and the stored answer is not overwritten");

    /* 4. v8.9.374: a bridge object that is not there yet says nothing about the daemon, so the remembered answer stands.
       The old code wrote "no root" here, which is how one start before the bridge loaded could keep the TV on the
       system alarm for a day. */
    var w4 = world({ store: { "apl.daemonRoute": JSON.stringify({ root: true, at: Date.now() - 90000000 }) }, available: null });
    var r4 = await w4.daemonRoute();
    assert.strictEqual(r4, true, "a missing bridge object is not a no-root answer: " + r4);
    assert.strictEqual(JSON.parse(w4.store["apl.daemonRoute"]).root, true, "and the remembered answer is not overwritten");

    /* 4b. an answer that really came back "no" IS remembered as no root, so the no-root path still works */
    var w4b = world({ store: { "apl.daemonRoute": JSON.stringify({ root: true, at: Date.now() - 90000000 }) },
                      available: function () { return Promise.resolve(false); },
                      probe: function () { return Promise.resolve({ ok: false, definite: true, why: "no gstreamer" }); } });
    var r4b = await w4b.daemonRoute(true);
    assert.strictEqual(r4b, false, "a measured no-daemon answer is the no-root route");
    assert.strictEqual(JSON.parse(w4b.store["apl.daemonRoute"]).root, false, "and that is what is remembered");

    /* 5. v8.9.374: the quiet refresh measures at every start - a remembered answer that is wrong opens the launcher
       at every prayer, so being young is no reason to leave it unexamined */
    var fresh = world({ store: { "apl.daemonRoute": JSON.stringify({ root: true, at: Date.now() - 60000 }) },
                        available: function () { fresh.calls++; return Promise.resolve(false); } });
    fresh.refresh();
    assert.strictEqual(fresh.calls, 1, "the route is measured at every start: " + fresh.calls);
    var stale = world({ store: { "apl.daemonRoute": JSON.stringify({ root: true, at: Date.now() - 25 * 3600000 }),
                              "apl.daemonScheduleUntil": String(Date.now() - 3600000) },
                        available: function () { stale.calls++; return Promise.resolve(false); } });
    stale.refresh();
    await new Promise(function (r) { setTimeout(r, 20); });
    assert.strictEqual(stale.calls, 1, "a schedule past its window is measured again");

    /* 6. the source: v8.9.374 - the alarm sync measures the route too. Trusting the remembered answer here is what
       registered system alarms for a day and a half on a TV whose bridge had died. */
    assert.ok(/function daemonVerdict\(probe\)/.test(src), "the probe is opt-in");
    assert.ok(/return daemonVerdict\(true\)\.then/.test(src), "Settings measures the route now");
    var alarmSync = src.slice(src.indexOf("function alarmSync()"), src.indexOf("function alarmSyncSystem()"));
    assert.ok(/daemonVerdict\(true\)/.test(alarmSync), "the alert path measures the route at every start");
    assert.ok(/stored: storedRoute\(\)/.test(src), "the remembered answer reaches the diagnostics");
    console.log("ok   route: remembered for the moment, measured at every start, a refusal is not 'no root'");
}

main().catch(function (e) { console.error("FAIL " + (e && e.stack || e)); process.exit(1); });
