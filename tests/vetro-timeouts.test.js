/* v8.9.158: Vetro answers a root command in ~22 seconds on his screen, and we were giving up at 3-8.

   Owner 19 Dec 2026: Vetro's own root test said "✓ root works (uid = 0) · kernel 5.4.77 · answer time: 22065 ms".
   Every "last error timeout" and "8006 ms FAILED" was us being in a hurry. So the deadlines follow the path, a late
   answer is a success, a queued request is dropped after forty seconds, and a 404 says "wrong path" instead of
   "not responding".
*/
"use strict";
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
function read(p) { return fs.readFileSync(path.join(__dirname, "..", p), "utf8"); }
var sys = read("app/js/system.js"), up = read("app/js/updater.js"), st = read("app/js/settings-tree.js");

/* 1. the deadlines */
assert.ok(/if \(p === "\/exec"\) return 35000;/.test(sys), "a root command still gets less than thirty-five seconds");
assert.ok(/if \(p === "\/status" \|\| p === "\/probe"\) return 8000;/.test(sys), "/status does not keep its short deadline");
assert.ok(/waitMs = waitMs \|\| routeTimeout\(path\);/.test(sys), "the routed call does not use the per-path deadline");

/* 2. the paths that belong to our own bridge are never sent to Vetro, which answers 404 for them */
assert.ok(/var BRIDGE_ONLY = \{ "\/__ping": 1, "\/__vetro-health": 1, "\/bridge-info": 1 \};/.test(sys), "the bridge-only paths are not listed");
var a = sys.indexOf("var BRIDGE_ONLY = {"), b = sys.indexOf("    /* what was asked last");
var code = sys.slice(a, b) + "\nthis.isBridgeOnly = isBridgeOnly; this.routeTimeout = routeTimeout;";
var w = {}; w.window = w; w.global = w;
vm.runInNewContext(code, w);
["/__ping", "/__vetro-health", "/bridge-info", "/__anything"].forEach(function (p) {
    assert.ok(w.isBridgeOnly(p), p + " would be sent to Vetro and read as 404");
});
["/status", "/exec", "/apps"].forEach(function (p) {
    assert.ok(!w.isBridgeOnly(p), p + " is a Vetro path and must not be treated as bridge-only");
});
assert.strictEqual(w.routeTimeout("/exec"), 35000, "the exec deadline is wrong");
assert.strictEqual(w.routeTimeout("/status"), 8000, "the status deadline is wrong");
assert.ok(/if \(isBridgeOnly\(path\)\) \{/.test(sys), "the direct route does not refuse a bridge-only path");

/* 3. a 404 is a wrong path, a timeout is a slow screen - never one message for both */
assert.ok(/APL\.t\("Vetro does not know this path"\)/.test(sys), "a 404 does not say the path is wrong");
assert.ok(/APL\.t\("Vetro refused this request"\)/.test(sys), "a 401/403 does not say the request was refused");
assert.ok(/noteReply\(path, "direct", r\.status, r\.body/.test(sys) && /noteReply\(path, "bridge"/.test(sys), "the last reply is not kept");
assert.ok(/add\("last reply", lastReplyText\(\)\)/.test(sys), "the diagnostic does not show the last raw reply");

/* 4. the queue drops a request that waited too long instead of running it late */
assert.ok(/if \(now - queuedAt > 40000\) \{/.test(sys), "a queued request is never dropped, so the queue piles up");
assert.ok(/VETRO_MAX_QUEUE = 4;/.test(sys), "the queue depth is not four");

/* 5. which paths does this Vetro know - asked one at a time */
assert.ok(/var paths = \["\/", "\/help", "\/api", "\/routes", "\/docs", "\/status", "\/exec"\];/.test(sys), "the route discovery does not ask the seven paths");
assert.ok(/vetroDiscover: function \(\) \{ return vetroDiscover\(\); \}/.test(sys), "the discovery is not reachable from the screen");
assert.ok(/Discover Vetro's routes/.test(st), "the settings have no route discovery row");

/* 6. the update: a total budget, and progress for every step */
assert.ok(/poll\(v, 75, o\);/.test(up), "the update has no five-minute budget");
assert.ok(/if \(tries % 8 === 0\) \{/.test(up), "the update shows no progress while a step is slow");
assert.ok(/قد يأخذ نصف دقيقة/.test(up), "the first step does not say it can take a while");

/* 7. one button, every check in order, one page */
assert.ok(/vetroFullCheck: function \(progress\)/.test(sys), "there is no full check");
assert.ok(/push\("Vetro full check"/.test(sys), "the report does not start with its own title");
assert.ok(/bridge: " \+ pingTxt \+ " · health /.test(sys), "the bridge line is not one line with ping and health");
assert.ok(/push\(h \+ " " \+ pair\[0\] \+ " " \+ pair\[1\] \+ ": " \+ r\.status/.test(sys), "the per-address lines do not carry the code and the time");
assert.ok(/push\("root state: "/.test(sys) && /push\("queue: "/.test(sys), "the report has no root state or queue line");
assert.ok(/function withTimeout\(p, ms, label\)/.test(sys), "a hanging check would stop the rest");
assert.ok(/resolve\("timeout " \+ ms \+ "ms"\)/.test(sys), "a hanging check is not written as timeout");
assert.ok(/Run all checks \(one page\)/.test(st), "the screen has no Run all checks button");
assert.ok(/sys\.vetroFullCheck/.test(st), "the button does not call the full check");

console.log("ok   Vetro deadlines: exec 35 s, status 8 s, bridge-only paths, 404 vs timeout, five-minute update");
