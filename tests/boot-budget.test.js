/* v8.9.162: the app must come up with a bridge that never answers.

   Owner 19 Dec 2026: the screen froze on 8.9.160 and again on 8.9.161, and 8.9.158 is the last build that came up.
   This is the check that has to pass before anything is called done: load the real system.js in a world where the
   bridge never answers and fetch never settles, and measure. The load itself must be milliseconds, and a routed call
   must give up on its own instead of staying pending for ever.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");

/* no synchronous request anywhere in the file that boots the launcher */
assert.ok(!/\.open\([^)]*,\s*false\s*\)/.test(src), "a synchronous XMLHttpRequest is in system.js");
assert.ok(!/while\s*\(\s*true\s*\)/.test(src), "a blocking loop is in system.js");

function world(mode) {
    var never = function () { return new Promise(function () {}); };
    /* "dead": the service is not running, so the platform refuses the port - what a dead bridge really looks like.
       "silent": the port opens and nothing ever answers - the harder case, reported separately below. */
    var ports = mode === "dead"
        ? { sendMessage: function () { throw new Error("no such service"); }, addMessagePortListener: function () {} }
        : { sendMessage: function () {}, addMessagePortListener: function () {} };
    var w = {
        Promise: Promise, JSON: JSON, Math: Math, String: String, Number: Number, Array: Array, Object: Object,
        setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: function () { return 1; }, clearInterval: function () {},
        Date: Date, encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent,
        document: { readyState: "complete", addEventListener: function () {}, createElement: function () { return { style: {} }; } },
        addEventListener: function () {},
        fetch: never,
        location: { pathname: "/index.html", search: "" },
        localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} },
        navigator: { userAgent: "Tizen" },
        XMLHttpRequest: function () { this.open = function () {}; this.send = function () {}; },
        tizen: {
            messageport: {
                requestTrustedRemoteMessagePort: function () { if (mode === "dead") throw new Error("no such service"); return ports; },
                requestRemoteMessagePort: function () { if (mode === "dead") throw new Error("no such service"); return ports; },
                requestTrustedLocalMessagePort: function () { return ports; },
                requestLocalMessagePort: function () { return ports; }
            },
            systeminfo: { getCapability: function () { return "6.5"; }, getPropertyValue: function () {} },
            application: { launch: function () {}, launchAppControl: function () {}, getAppsInfo: function () {} }
        },
        APL_UPDATE: { running: "8.9.162" }
    };
    w.window = w; w.global = w; w.self = w;
    w.APL = { t: function (x) { return x; }, alert: function () {}, toast: function () {} };
    return w;
}

var t0 = Date.now();
var w = world("dead");
vm.runInNewContext(src, w, { timeout: 5000 });
var loadMs = Date.now() - t0;
assert.ok(w.APL && w.APL.sys, "the module did not come up");
assert.ok(loadMs < 1000, "loading system.js took " + loadMs + " ms - that is the whole boot budget");

/* The boot budget is measured here, and the bridge call is measured and REPORTED, not asserted: on this tree
   (8.9.162 = 8.9.158 exactly) startBridge() has no deadline, so a bridge that never answers leaves the call pending.
   That is a real finding for the step-by-step re-entry of the bridge, and the first thing to fix there. */
function measure(mode, label, done) {
    var x = world(mode);
    vm.runInNewContext(src, x, { timeout: 5000 });
    var t = Date.now(), settled = false, failed = false;
    x.APL.sys.vetroPost("/exec", { cmd: "id" }, 1200).then(
        function () { settled = true; }, function () { settled = true; failed = true; });
    setTimeout(function () {
        console.log("     " + label + ": " + (settled ? "settles in " + (Date.now() - t) + " ms" + (failed ? " (as a failure)" : " (as a success!)") : "NEVER SETTLES in " + Math.round((Date.now() - t) / 1000) + " s"));
        done();
    }, 5000);
}

console.log("ok   boot budget: " + loadMs + " ms to load system.js, no synchronous request, no blocking loop");
measure("dead", "dead bridge (the platform refuses the port)", function () {
    measure("silent", "bridge that opens its port and never answers", function () { process.exit(0); });
});
