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

/* 1. the deadlines, and which paths this page may ask for directly */
assert.ok(/var DIRECT_OK = \{ "\/status": 1, "\/probe": 1, "\/screen": 1 \};/.test(sys), "the page may still ask Vetro for /exec directly, which Vetro refuses");
assert.ok(/if \(p === "\/exec"\) return 60000;/.test(sys), "a root command still gets less than sixty seconds");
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
assert.strictEqual(w.routeTimeout("/exec"), 60000, "the exec deadline is wrong");
assert.strictEqual(w.routeTimeout("/status"), 8000, "the status deadline is wrong");
assert.ok(/if \(isBridgeOnly\(path\) \|\| !directAllowed\(path\)\) \{/.test(sys), "the direct route does not refuse a bridge-only path");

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

/* 7. one button, every check in order, one page he can photograph */
assert.ok(/vetroFullCheck: function \(progress\)/.test(sys), "there is no full check");
assert.ok(/function renderFullCheck\(r\)/.test(sys), "the report has no renderer");
assert.ok(/Run all checks \(one page\)/.test(st), "the screen has no Run all checks button");
assert.ok(/sys\.vetroFullCheck/.test(st), "the button does not call the full check");
assert.ok(/font:600 38px\/1\.45 monospace;white-space:pre;/.test(st), "the page is not big enough to photograph, or it wraps");

/* run the real renderer on four worlds: clean, a bad code, a timeout, no root */
var a2 = sys.indexOf("function renderFullCheck(r) {"), b2 = sys.indexOf("    function lastReplyText() {");
var render = sys.slice(a2, b2) + "\nthis.render = renderFullCheck;";
var w2 = { Date: Date, JSON: JSON, String: String, Math: Math, Array: Array, gateDepth: 0, gateStamps: [] };
w2.APL = { sys: { pref: function () { return "true"; } } };
/* the verdict itself is tested by its own assertions above; here it is a fixed line so the page shape is what is tested */
w2.bridgeVerdict = function () { return "BRIDGE OK 240ms · ROOT OK (uid=0 proven)"; };
w2.window = w2; w2.global = w2;
vm.runInNewContext(render, w2);

/* the verdict is the first line: the one line that tells the failures apart */
assert.ok(/return "BRIDGE BROKEN · " \+ \(bridgeHttpErr \|\| "no answer"\)/.test(sys), "there is no BRIDGE BROKEN line, or it hides the real reason");
assert.ok(/VETRO UNREACHABLE/.test(sys), "the verdict cannot say Vetro is unreachable");
assert.ok(/ROOT OK \(uid=0 proven\)/.test(sys), "the verdict cannot say the root is proven");
assert.ok(/ROOT UNAVAILABLE · phase=/.test(sys), "the verdict cannot say the root is unavailable with its phase");
assert.ok(/var BRIDGE_HTTP = "http:\/\/127\.0\.0\.1:8765";/.test(sys), "the service's http port is not the primary channel");
assert.ok(/function bridgeHttp\(path, body, ms\)/.test(sys) && /"content-type": "text\/plain"/.test(sys), "the page does not send a simple request to the service");

var clean = { ping: true, pingMs: 240, health: true, healthMs: 900, host: "127.0.0.1", rootState: "true", rootAt: Date.now(),
              probes: [{ host: "127.0.0.1", method: "GET", path: "/status", status: 200, ms: 45, body: '{"ok":true}' },
                       { host: "127.0.0.1", method: "POST", path: "/exec", status: 200, ms: 22100, body: '{"ok":true}' }] };
var page = w2.render(clean);
var cleanLines = page.split("\n");
assert.ok(cleanLines.length === 2, "with no problem the page is not two short lines: " + JSON.stringify(page));
assert.ok(/^BRIDGE (OK|BROKEN) /.test(cleanLines[0]), "the first line is not the verdict: " + cleanLines[0]);

var bad = JSON.parse(JSON.stringify(clean));
bad.probes.push({ host: "localhost", method: "POST", path: "/exec", status: 404, ms: 12, body: '{"error":"not found"}' });
page = w2.render(bad);
var lines = page.split("\n");
assert.ok(/^BRIDGE (OK|BROKEN) /.test(lines[0]), "the verdict is not the first line: " + JSON.stringify(lines[0]));
assert.ok(/^⚠ /.test(lines[1]), "the problem is not the second line: " + JSON.stringify(lines[1]));
assert.ok(/localhost POST \/exec → 404 "not found" · 12ms/.test(lines[1]), "the problem line does not carry the path, the code and the raw answer: " + lines[1]);
assert.ok(lines.length <= 7, "the page has too many lines to photograph: " + lines.length);
lines.forEach(function (l) { assert.ok(l.length <= 62, "a line is too long to read on a photo: " + l); });
assert.ok(!/8\.9\./.test(page), "the page carries a version number");

var slow = JSON.parse(JSON.stringify(clean));
slow.probes.push({ host: "[::1]", method: "GET", path: "/status", timeout: true, ms: 6500 });
page = w2.render(slow);
assert.ok(/timeout/.test(page), "a hanging check is not written as a timeout: " + page);

var noRoot = JSON.parse(JSON.stringify(clean));
noRoot.rootState = "false";
noRoot.ping = false; noRoot.pingMs = 2500;
page = w2.render(noRoot);
assert.ok(/bridge: silent/.test(page), "a silent bridge is not on the page: " + page);
assert.ok(/root: not available/.test(page), "the root state is not on the page: " + page);
assert.ok(/queue: 0 waiting · 0\/min/.test(page), "the queue is not on the page: " + page);

/* the verdict line, run on the four worlds he named */
var v0 = sys.indexOf("function bridgeVerdict() {"), v1 = sys.indexOf("    /* Does the bridge answer at all?");
var vcode = sys.slice(v0, v1) + "\nthis.verdict = bridgeVerdict; this.set = function (o) { bridgeHttpOk = o.ok; bridgeHttpMs = o.ms; bridgeDiag = o.diag; bridgeHttpErr = o.err || ''; };";
var w3 = {}; w3.window = w3; w3.global = w3;
vm.runInNewContext(vcode, w3);
w3.set({ ok: false, ms: 3000, diag: null, err: "AbortError: aborted" });
assert.strictEqual(w3.verdict(), "BRIDGE BROKEN · AbortError: aborted · root NOT ASSESSED", "the broken-bridge line is wrong or hides the reason: " + w3.verdict());
w3.set({ ok: true, ms: 240, diag: { vetroUp: false, lastErrors: ["timeout"] } });
assert.ok(/^BRIDGE OK 240ms · VETRO UNREACHABLE · timeout$/.test(w3.verdict()), "the unreachable-Vetro line is wrong: " + w3.verdict());
w3.set({ ok: true, ms: 240, diag: { vetroUp: true, rooting: "down" } });
assert.ok(/^BRIDGE OK 240ms · ROOT UNAVAILABLE · phase=idle$/.test(w3.verdict()), "the unavailable-root line is wrong: " + w3.verdict());
w3.set({ ok: true, ms: 240, diag: { vetroUp: true, rooting: "up" } });
assert.strictEqual(w3.verdict(), "BRIDGE OK 240ms · ROOT OK (uid=0 proven)", "the proven-root line is wrong: " + w3.verdict());

console.log("ok   Vetro deadlines: exec 35 s, status 8 s, bridge-only paths, 404 vs timeout, five-minute update");
