/* v8.9.157: one request at a time, and the direct call is back as the second route.

   Owner 19 Dec 2026: his Vetro fell over three times in one day, right after 8.9.155/8.9.156 added a retry ladder and
   a screen that fired dozens of probes at once. He asked for: single-flight for the whole app, at least five seconds
   between two starts, at most twelve starts a minute, no parallel retries; and the direct fetch back as a fallback so
   the app is never left with one route. This runs the real queue and the real routed call with the bridge stubbed.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var sys = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");

/* the numbers he asked for are the numbers in the code */
assert.ok(/var VETRO_MIN_GAP = 5000, VETRO_PER_MIN = 12, VETRO_MAX_QUEUE = 4;/.test(sys), "the floor under the pressure is not five seconds, twelve a minute and a depth of four");
assert.ok(/if \(routeFails >= 3 && Date\.now\(\) - routeFailAt < 20000\)/.test(sys), "three failures in a row do not stop the queue taking work");
assert.ok(/vetroLog\.length > 50/.test(sys), "the request log does not keep fifty");

/* the queue and the routed call, with the timings shrunk so the test runs in a moment */
var a = sys.indexOf("var VETRO_MIN_GAP = 5000");
var b = sys.indexOf("    /* the TV's own answer on which address works");
var c = sys.indexOf("/* Does the bridge answer at all?");
var d = sys.indexOf("    function notePort(s) {");
assert.ok(a > 0 && b > a && c > b && d > c, "the queue and the route are found");
var code = sys.slice(a, b) + "\n" + sys.slice(c, d) +
    "\nthis.__route = vetroRoute; this.__gate = vetroGate; this.__log = function () { return vetroLog; };"
        .replace("this.", "this.");
code = code.replace("var VETRO_MIN_GAP = 5000, VETRO_PER_MIN = 12, VETRO_MAX_QUEUE = 4;",
                    "var VETRO_MIN_GAP = 40, VETRO_PER_MIN = 3, VETRO_MAX_QUEUE = 3;")
           .replace(/60000/g, "150");

function world(bridge, direct) {
    var w = {
        APL: { t: function (x) { return x; } },
        /* v8.9.160: the routed call asks these two before it decides */
        isBridgeOnly: function (p) { return /^\/__/.test(p) || p === "/bridge-info"; },
        /* v8.9.160: the ping asks the service's own HTTP port now, not the message port */
        bridgeProbe: function () { return Promise.resolve({ vetroUp: true, rooting: "unknown" }); },
        /* v8.9.161: the route is raced against a deadline now; here it is a pass-through */
        withDeadline: function (p) { return Promise.resolve(p); },
        directAllowed: function (p) { return p === "/status" || p === "/probe" || p === "/screen"; },
        Promise: Promise, Date: Date, JSON: JSON,
        setTimeout: setTimeout, clearTimeout: clearTimeout,
        bridgeRequest: bridge, directCall: direct
    };
    w.window = w; w.global = w;
    vm.runInNewContext(code, w);
    return w;
}
function tick(ms) { return new Promise(function (go) { setTimeout(go, ms); }); }

var seen = [];
function starts() { return seen.filter(function (r) { return r.path !== "/__ping"; }).map(function (r) { return r.at; }); }
var inFlight = 0, maxInFlight = 0;
function bridgeThatWorks(delay) {
    return function (method, p) {
        seen.push({ path: p, at: Date.now() });
        inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
        return tick(delay || 5).then(function () { inFlight--; return { status: 200, body: '{"ok":true}' }; });
    };
}

var w = world(bridgeThatWorks(5), function () { throw new Error("the direct call must not be used when the bridge answers"); });

/* 1. single-flight: the second request does not start while the first is running, and the gap holds */
var t0 = Date.now();
var p1 = w.__route("GET", "/status", "", 5000);
var p2 = w.__route("GET", "/status", "", 5000);
var p3 = w.__route("GET", "/status", "", 5000);
Promise.all([p1, p2, p3]).then(function () { return tick(20); }).then(function () {
    var st = starts();
    assert.strictEqual(st.length, 3, "three requests did not go out");
    var gaps = [st[1] - st[0], st[2] - st[1]];
    /* the gate's own clock starts a moment before the request leaves (the ping hop), so 30 of the 40 is the floor */
    gaps.forEach(function (g, i) { assert.ok(g >= 30, "request " + (i + 2) + " started after only " + g + " ms"); });
    assert.strictEqual(maxInFlight, 1, "two requests were in flight at once");
    /* 2. the log keeps what was asked, and through which route */
    var log = w.__log();
    assert.ok(log.length >= 3, "the requests are not logged at all: " + JSON.stringify(log));
    assert.ok(log.some(function (l) { return l.via === "bridge"; }), "the requests are not logged with their route: " + JSON.stringify(log.slice(0, 4)));

    /* 3. the queue has a depth: beyond it a request is refused instead of waiting minutes */
    seen = [];
    var many = [];
    for (var i = 0; i < 6; i++) many.push(w.__route("GET", "/status", "", 5000).catch(function (e) { return e.message; }));
    return Promise.all(many);
}).then(function (res) {
    var busy = res.filter(function (x) { return typeof x === "string" && /Busy/.test(x); });
    assert.ok(busy.length >= 2, "the queue has no depth: " + JSON.stringify(res.map(function (x) { return typeof x === "string" ? x : "ok"; })));

    /* 4. the bridge is silent: the direct call takes over and the answer comes back */
    var directUsed = 0;
    var w2 = world(function () { return Promise.reject(new Error("no listener")); }, function () {
        directUsed++;
        return Promise.resolve({ status: 200, body: '{"ok":true}' });
    });
    return w2.__route("GET", "/status", "", 5000).then(function (r) {
        assert.strictEqual(r.status, 200, "the direct answer did not come back");
        assert.ok(directUsed >= 1, "the bridge was silent and the direct call was never tried");
        return tick(20).then(function () {
            var log2 = w2.__log();
            assert.ok(log2.some(function (l) { return l.via === "direct"; }), "the direct request is not in the log");
        });
    });
}).then(function () {
    /* 4b. v8.9.160: /exec is never sent direct - Vetro refuses this page on that path, so the bridge is the only way in */
    var directForExec = 0;
    var w4 = world(function () { return Promise.reject(new Error("no listener")); }, function () { directForExec++; return Promise.resolve({ status: 200, body: "{}" }); });
    return w4.__route("POST", "/exec", "{}", 5000).then(function () {
        assert.fail("a root command was reported as a success with no bridge");
    }, function (e) {
        assert.strictEqual(directForExec, 0, "/exec was sent straight to Vetro, which refuses this page");
        assert.ok(String(e && e.message).length > 0, "the failure lost its reason");
    });
}).then(function () {
    /* 4c. v8.9.163 (review): the guard is default-deny, not a search for the word "timeout". withDeadline writes
   "no answer in Ns", which the old test never matched - so a command could be sent a second way and run twice. */
var directAfterDeadline = 0;
var w5 = world(function () { return Promise.reject(new Error("no answer in 6s")); }, function () { directAfterDeadline++; return Promise.resolve({ status: 200, body: "{}" }); });
return w5.__route("POST", "/exec", "{}", 5000).then(function () {
    assert.fail("a command with no answer was reported as a success");
}, function () {
    assert.strictEqual(directAfterDeadline, 0, "a command was sent a second way after a deadline - it would run twice");
});
}).then(function () {
    /* 5. a timeout is NOT sent again directly: the bridge may have relayed it, and the same root command would run twice */
    var directUsed = 0;
    /* the bridge answers its own ping, so it is alive - and then the real command times out */
    var w3 = world(function (m, p) {
        if (p === "/__ping") return Promise.resolve({ status: 200, body: "{}" });
        return Promise.reject(new Error("timeout"));
    }, function () { directUsed++; return Promise.resolve({ status: 200, body: "{}" }); });
    return w3.__route("POST", "/exec", "{}", 5000).then(function () {
        assert.fail("a timeout was reported as a success");
    }, function (e) {
        assert.ok(/timeout/.test(String(e && e.message)), "the timeout lost its reason: " + (e && e.message));
        assert.strictEqual(directUsed, 0, "a timed-out command was sent again by the direct route - it would run twice");
        console.log("ok   Vetro queue: single-flight, five-second floor, depth, direct fallback, and no double send");
    });
}).catch(function (e) { console.error(e); process.exit(1); });
