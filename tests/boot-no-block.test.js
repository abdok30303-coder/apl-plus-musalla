/* v8.9.161: nothing at load, and nothing that can hang.

   Owner 19 Dec 2026, after 8.9.160: «بعد التحديث اللانشر علق ومعدش بيتحرك». A promise that never settles is as bad as a
   blocking call when the screen waits on it, so: no bridge work at load, every probe behind window.onload plus a timer,
   and every call to the bridge or to Vetro wrapped in a deadline that always answers. This runs the real system.js in a
   world where the bridge never answers and fetch never resolves, and it must still come up and settle.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");

/* 1. source rules */
assert.ok(/function withDeadline\(p, ms, why, onTimeout\)/.test(src), "there is no deadline wrapper");
assert.ok(!/\.open\([^)]*,\s*false\s*\)/.test(src), "a synchronous XMLHttpRequest is still in system.js");
assert.ok(/afterLoad\(function \(\) \{ initBridgeToken\(\)/.test(src), "the token handshake still runs at load");
assert.ok(/\[4000, 12000, 30000\]\.forEach/.test(src), "the startup probes still fire before the page is up, or the first one is not at four seconds");
assert.ok(/withDeadline\(vetroAlive\(\), 6000/.test(src), "a startup probe can hang for ever");
assert.ok(/return withDeadline\(vetroRouteInner\(method, path, body, waitMs\)/.test(src), "a routed call can hang for ever");
assert.ok(/withDeadline\(bridgeHttp\("\/diag", null, 1500\), 2000/.test(src), "the http probe can hang for ever");
var bg = fs.readFileSync(path.join(__dirname, "..", "app", "js", "background-engine.js"), "utf8");
assert.ok(/var PROBE_MS = 12000;/.test(bg), "a boot probe has no cap");
assert.ok(/sys\.exec\(cmd, \{ timeout: PROBE_MS \}\)/.test(bg), "execCheck still waits the full root deadline");

/* 2. run it: a bridge that never answers and a fetch that never settles */
function world() {
    var never = function () { return new Promise(function () {}); };
    var ports = { sendMessage: function () {}, addMessagePortListener: function () {} };
    var w = {
        Promise: Promise, JSON: JSON, Math: Math, String: String, Number: Number, Array: Array, Object: Object,
        setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: function () { return 1; }, clearInterval: function () {},
        Date: Date, encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent,
        document: { readyState: "complete", addEventListener: function () {}, createElement: function () { return { style: {} }; } },
        addEventListener: function () {},
        fetch: never,
        AbortController: function () { this.abort = function () {}; },
        location: { pathname: "/index.html", search: "" },
        localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} },
        navigator: { userAgent: "Tizen" },
        XMLHttpRequest: function () { this.open = function () {}; this.send = function () {}; },
        tizen: {
            messageport: {
                requestTrustedRemoteMessagePort: function () { return ports; },
                requestRemoteMessagePort: function () { return ports; },
                requestTrustedLocalMessagePort: function () { return ports; },
                requestLocalMessagePort: function () { return ports; }
            },
            systeminfo: { getCapability: function () { return "6.5"; }, getPropertyValue: function () {} },
            application: { launch: function () {}, launchAppControl: function () {}, getAppsInfo: function () {} }
        },
        APL_UPDATE: { running: "8.9.161" }
    };
    w.window = w; w.global = w; w.self = w;
    w.APL = { t: function (x) { return x; }, alert: function () {}, toast: function () {} };
    return w;
}

var t0 = Date.now();
var w = world();
vm.runInNewContext(src, w, { timeout: 5000 });
var loadMs = Date.now() - t0;
assert.ok(loadMs < 1500, "loading system.js took " + loadMs + " ms - something runs at load");
assert.ok(w.APL && w.APL.sys, "the module did not come up");

/* the bridge never answers: a routed call must still settle, and quickly */
var settled = false, failed = false, settleMs = 0;
var t1 = Date.now();
w.APL.sys.vetroPost("/exec", { cmd: "id" }, 1200).then(function () { settled = true; settleMs = Date.now() - t1; },
                                                  function () { settled = true; failed = true; settleMs = Date.now() - t1; });
setTimeout(function () {
    assert.ok(settled, "vetroPost never settled with a dead bridge");
    assert.ok(failed, "a dead bridge was reported as a success");
    assert.ok(settleMs < 8000, "vetroPost took " + settleMs + " ms to give up - the UI would be stuck behind it");
    console.log("ok   boot: " + loadMs + " ms to load, a dead bridge settles in " + settleMs + " ms, nothing blocks");
    process.exit(0);   /* the module leaves its own timers behind; the assertions are done */
}, 3000);
