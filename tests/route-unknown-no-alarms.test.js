/* node tests/route-unknown-no-alarms.test.js - v8.9.375
   "بيرجع الانشر مع تنبيه الاذان" - the launcher comes back with the adhan alert, over an HDMI picture.
   The route that decides "no root, register system alarms" had two answers where the TV has three: yes, no, and
   nothing answered. "Nothing answered" was written down as "no", and a week of system alarms went in on it; an alarm
   is a platform launch, so the TV left the HDMI input at every prayer even though the root daemon held the times.
   What this test holds, by running the real functions:
     1. No bridge object at 2.5 s after a start -> unknown -> nothing registered.
     2. A probe that timed out / a bridge that stayed silent -> unknown -> nothing registered.
     3. A real refusal from Vetro -> alarm -> the alarms are registered as before.
     4. The daemon answering yes -> daemon -> the stale alarms are dropped in the same breath (daemonHolds).
     5. A silence is not shared: the 30 s probe reuse applies only to an answer, so the retries really ask again.
     6. After several unanswered tries, registering anyway is the last resort, and the reason is written down.
     7. A remembered "no" is not evidence either: with no bridge object it stays unknown, not "alarm".
     8. A remembered "yes" still stands when the bridge object is not loaded yet.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");

/* --- pull the real code out of the file: the vars by their own declarations, the functions by their bodies --- */
function vars(prefix) {
    var re = new RegExp("^    var " + prefix + "[^\\n]*$", "m");
    var m = re.exec(src);
    assert.ok(m, "the declaration of " + prefix + " is where the test expects it");
    return m[0].replace(/\s*\/\*.*\*\/\s*$/, "");
}
function fn(name) {
    var at = src.indexOf("    function " + name + "(");
    assert.ok(at > 0, "function " + name + " is where the test expects it");
    var open = src.indexOf("{", at), depth = 0, i = open;
    for (; i < src.length; i++) {
        var c = src[i];
        if (c === "{") depth++;
        else if (c === "}") { depth--; if (!depth) break; }
    }
    assert.ok(depth === 0, "function " + name + " closes");
    return src.slice(at, i + 1);
}
var code = [
    vars("SCHED_KEY"), vars("SCHED_MARGIN_MS"), vars("ROUTE_KEY"), vars("routeCache"),
    vars("routeProbeAt"), vars("alarmUnknownCount"),
    fn("daemonScheduleFresh"), fn("storedRoute"), fn("storeRoute"), fn("daemonHolds"),
    fn("nextPrayerAt"), fn("daemonVerdict"), fn("daemonRoute"), fn("alarmSync")
].join("\n");

function harness(opts) {
    opts = opts || {};
    var clock = 1700000000000;
    var store = opts.store || {};
    var log = { diag: [], cleared: 0, registered: 0, probes: 0 };
    function FakeDate() {}
    FakeDate.now = function () { return clock; };
    var ctx = {
        Date: FakeDate, JSON: JSON, Promise: Promise, Number: Number, String: String, Object: Object, Math: Math,
        global: { localStorage: {
            getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
            setItem: function (k, v) { store[k] = String(v); },
            removeItem: function (k) { delete store[k]; }
        }, setTimeout: function () { return 0; }, clearTimeout: function () {} },
        APL: opts.APL || {},
        diag: function (p) { if (p) log.diag.push(p); return log.diag[log.diag.length - 1] || {}; },
        clearAlarms: function () { log.cleared++; return 3; },
        alarmSyncSystem: function () { log.registered++; return Promise.resolve(7); },
        alertsOff: function () { return false; },
        alarmList: function () { return [1, 2, 3]; },
        FILES: { fajr: "salah", dhuhr: "dhuhr", asr: "asr", maghrib: "maghrib", isha: "isha" },
        console: console
    };
    vm.runInNewContext(code + "\nthis.daemonVerdict = daemonVerdict; this.daemonRoute = daemonRoute; this.alarmSync = alarmSync; this.routeCache = routeCache; this.storeRoute = storeRoute; this.storedRoute = storedRoute;", ctx);
    ctx.tick = function (ms) { clock += ms; };
    ctx.store = store;
    ctx.log = log;
    return ctx;
}
function lastDiag(h, key) {
    for (var i = h.log.diag.length - 1; i >= 0; i--) if (key in h.log.diag[i]) return h.log.diag[i][key];
    return undefined;
}

var chain = Promise.resolve();
function step(f) { chain = chain.then(f); }

/* 1. no bridge object at all (2.5 s after a start): unknown, nothing registered */
step(function () {
    var h = harness({ APL: {} });
    return h.alarmSync().then(function (n) {
        assert.strictEqual(n, 0, "nothing to register when the question was never put");
        assert.strictEqual(h.log.registered, 0, "no system alarm is registered on an unknown route");
        assert.strictEqual(lastDiag(h, "route"), "unknown", "and the screen is told it was not measured: " + JSON.stringify(h.log.diag));
    });
});

/* 2. a probe that could not answer: still unknown, nothing registered */
step(function () {
    var probes = 0;
    var APL = { bgAudio: {
        available: function () { probes++; return Promise.resolve(false); },
        availableProbe: function () { probes++; return Promise.resolve({ ok: false, definite: false, why: "Vetro gave no answer in 12000 ms" }); },
        revive: function () { return Promise.resolve({ ok: false, why: "the restart command failed" }); }
    } };
    var h = harness({ APL: APL });
    return h.alarmSync().then(function () {
        assert.strictEqual(h.log.registered, 0, "a timeout is not a no-root: no alarm is registered");
        assert.strictEqual(probes, 1, "the question was asked once");
        assert.strictEqual(lastDiag(h, "route"), "unknown");
        return h.alarmSync();
    }).then(function () {
        assert.strictEqual(h.log.registered, 0, "and again on the next retry");
        assert.strictEqual(probes, 2, "the second retry really asked again instead of reusing the silence");
    });
});

/* 3. a real refusal: the alarms go in exactly as before */
step(function () {
    var APL = { bgAudio: {
        available: function () { return Promise.resolve(false); },
        availableProbe: function () { return Promise.resolve({ ok: false, definite: true, why: "no gstreamer" }); },
        revive: function () { return Promise.resolve({ ok: true, how: "restarted" }); }
    } };
    var h = harness({ APL: APL });
    return h.alarmSync().then(function (n) {
        assert.strictEqual(h.log.registered, 1, "a measured no-root registers the week of alarms");
        assert.strictEqual(n, 7);
        assert.strictEqual(JSON.parse(h.store.apl_daemonRoute || h.store["apl.daemonRoute"]).root, false, "and the route is written down");
    });
});

/* 4. the daemon answers yes: the stale alarms are dropped in the same breath */
step(function () {
    var APL = { bgAudio: {
        available: function () { return Promise.resolve(true); },
        availableProbe: function () { return Promise.resolve({ ok: true, definite: true, why: "" }); },
        revive: function () { return Promise.resolve({ ok: true }); }
    } };
    var h = harness({ APL: APL, store: { "apl.daemonScheduleUntil": String(1700000000000 + 48 * 3600000) } });
    return h.daemonVerdict(true).then(function (v) {
        assert.strictEqual(v, "daemon");
        assert.ok(h.log.cleared >= 1, "the measurement itself drops the alarms an earlier answer registered (got " + h.log.cleared + ")");
        assert.strictEqual(h.log.registered, 0, "and it registers none");
        return h.alarmSync();
    }).then(function () {
        assert.strictEqual(h.log.registered, 0, "no alarm on the daemon route");
        assert.strictEqual(lastDiag(h, "route"), "daemon");
    });
});

/* 5. the 30 s probe reuse applies to an answer, never to a silence */
step(function () {
    var probes = 0;
    var APL = { bgAudio: {
        available: function () { probes++; return Promise.resolve(false); },
        availableProbe: function () { probes++; return Promise.resolve({ ok: false, definite: false }); },
        revive: function () { return Promise.resolve({ ok: false }); }
    } };
    var h = harness({ APL: APL });
    return h.daemonVerdict(true).then(function (v) {
        assert.strictEqual(v, "unknown");
        h.tick(5000);                                  /* five seconds later: inside the 30 s window */
        return h.daemonVerdict(true);
    }).then(function (v) {
        assert.strictEqual(v, "unknown");
        assert.strictEqual(probes, 2, "a second probe inside the window asks again, because the first one answered nothing");
    });
});

/* 6. several unanswered tries: register anyway, and say why */
step(function () {
    var APL = { bgAudio: {
        available: function () { return Promise.resolve(false); },
        availableProbe: function () { return Promise.resolve({ ok: false, definite: false }); },
        revive: function () { return Promise.resolve({ ok: false }); }
    } };
    var h = harness({ APL: APL });
    var chain = Promise.resolve();
    for (var i = 0; i < 4; i++) chain = chain.then(function () { h.tick(20000); return h.alarmSync(); });
    return chain.then(function () {
        assert.strictEqual(h.log.registered, 1, "the alert itself is not lost: after four unanswered tries the alarms go in");
        assert.strictEqual(lastDiag(h, "routeWhy"), "registered without a measured route", "with the reason written down");
    });
});

/* 7. a remembered "no" is not evidence: with no bridge object the answer stays unknown */
step(function () {
    var h = harness({ APL: {}, store: { "apl.daemonRoute": JSON.stringify({ root: false, at: 1700000000000 }) } });
    return h.daemonVerdict(true).then(function (v) {
        assert.strictEqual(v, "unknown", "a stored no does not become an alarm route when nothing can be asked");
    });
});

/* 8. a remembered "yes" still stands when the bridge object is not loaded yet */
step(function () {
    var h = harness({ APL: {}, store: { "apl.daemonRoute": JSON.stringify({ root: true, at: 1700000000000 }) } });
    return h.daemonVerdict(true).then(function (v) {
        assert.strictEqual(v, "daemon", "the good remembered answer is not thrown away by a bridge that has not loaded yet");
    });
});

/* 9. v8.9.375 (review, رعد): a "not measured" written to storage must not come back as a definite "no root" after a
   restart. The record carries its own evidence, and a record without it is asked again instead of being believed. */
step(function () {
    var probes = 0;
    var APL = { bgAudio: {
        available: function () { probes++; return Promise.resolve(true); },
        availableProbe: function () { probes++; return Promise.resolve({ ok: true, definite: true }); }
    } };
    var h = harness({ APL: APL, store: {
        "apl.daemonRoute": JSON.stringify({ root: false, at: 1700000000000, known: false }),
        "apl.daemonScheduleUntil": String(1700000000000 + 48 * 3600000)
    } });
    return h.daemonVerdict(false).then(function (v) {
        assert.strictEqual(v, "daemon", "a stored not-measured record is measured again, not believed: " + v);
        assert.ok(probes >= 1, "and the question was really asked");
    });
});

/* 10. the round trip keeps the evidence: what was stored as not-measured is read back as not-measured */
step(function () {
    var h = harness({ APL: {} });
    h.storeRoute(false, false);
    var kept = JSON.parse(h.store["apl.daemonRoute"]);
    assert.strictEqual(kept.root, false, "the route is stored");
    assert.strictEqual(kept.known, false, "with the fact that it was never measured: " + JSON.stringify(kept));
    assert.strictEqual(h.storedRoute().known, false, "and it reads back the same way");
    h.storeRoute(false, true);
    assert.strictEqual(h.storedRoute().known, true, "a measured no reads back as measured");
});

/* 11. a measured "no root" is still used without asking, exactly as before */
step(function () {
    var probes = 0;
    var APL = { bgAudio: {
        available: function () { probes++; return Promise.resolve(false); },
        availableProbe: function () { probes++; return Promise.resolve({ ok: false, definite: true }); }
    } };
    var h = harness({ APL: APL, store: { "apl.daemonRoute": JSON.stringify({ root: false, at: 1700000000000, known: true }) } });
    return h.daemonVerdict(false).then(function (v) {
        assert.strictEqual(v, "alarm", "a remembered measured no is the alarm route");
        assert.strictEqual(probes, 0, "and it is not re-asked: " + probes);
    });
});

/* 12. v8.9.375 (review, رعد): the minute-long in-memory cache must not turn an unknown into "alarm" either */
step(function () {
    var APL = { bgAudio: {
        available: function () { return Promise.resolve(false); },
        availableProbe: function () { return Promise.resolve({ ok: false, definite: false }); },
        revive: function () { return Promise.resolve({ ok: false }); }
    } };
    var h = harness({ APL: APL });
    return h.daemonVerdict(true).then(function (v) {
        assert.strictEqual(v, "unknown");
        h.tick(5000);
        return h.daemonVerdict(false);
    }).then(function (v) {
        assert.strictEqual(v, "unknown", "a read without a probe inside the minute does not answer 'alarm' from the cache: " + v);
    });
});

/* 13. v8.9.375 (review, رعد): the fallback for a background object without availableProbe cannot call a "false" an answer */
step(function () {
    var APL = { bgAudio: { available: function () { return Promise.resolve(false); } } };
    var h = harness({ APL: APL });
    return h.daemonVerdict(true).then(function (v) {
        assert.strictEqual(v, "unknown", "a false from the old shape of the question is not evidence: " + v);
    });
});

/* 14. v8.9.375 (review, رعد): a boot with less than the wait left before a prayer registers at once */
step(function () {
    var APL = {
        bgAudio: {
            available: function () { return Promise.resolve(false); },
            availableProbe: function () { return Promise.resolve({ ok: false, definite: false }); },
            revive: function () { return Promise.resolve({ ok: false }); }
        },
        prayer: { upcoming: function () { return [{ key: "isha", at: new Date(1700000000000 + 40000) }]; } }
    };
    var h = harness({ APL: APL });
    return h.alarmSync().then(function () {
        assert.strictEqual(h.log.registered, 1, "the alert is not lost to a boot that had no time to wait");
        assert.strictEqual(lastDiag(h, "routeWhy"), "registered early: the next prayer is inside the wait");
    });
});

chain.then(function () {
    console.log("route-unknown-no-alarms: ok");
}, function (e) {
    console.error(e && e.stack || e);
    process.exit(1);
});
