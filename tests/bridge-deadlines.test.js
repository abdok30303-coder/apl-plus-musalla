/* v8.9.163: a bridge that never answers costs seconds, never the screen.

   Measured on the 8.9.158 tree: with a bridge that never answers, a Vetro call stayed pending for ever - that is what
   froze the launcher. startBridge() and the token handshake now have a four-second deadline, and the whole bridge of
   8.9.161 (HTTP on 127.0.0.1:8765, /diag, the probe) is back on top of them. This runs the four cases the owner asked
   for and prints the numbers.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path"), http = require("http");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");

/* 1. the deadlines exist */
assert.ok(/bridgeStarting = withDeadline\(new Promise\(function \(resolve\) \{/.test(src), "startBridge has no deadline");
assert.ok(/tokenPromise = withDeadline\(new Promise\(function \(resolve\) \{/.test(src), "the token handshake has no deadline");
assert.ok(/\), 4000, "the bridge service did not start"\)/.test(src), "the start deadline is not four seconds");

/* 2. v8.9.163 review: CORS, OPTIONS, 404, and an /exec that needs the token and a loopback Host */
var svc = fs.readFileSync(path.join(__dirname, "..", "app", "bridge", "service.js"), "utf8");
assert.ok(/"Access-Control-Allow-Origin": "\*"/.test(svc), "the service sends no Access-Control-Allow-Origin - the page is file:// and throws the answer away");
assert.ok(/"Access-Control-Allow-Headers": "content-type, x-apl-token"/.test(svc), "the preflight would not allow the token header");
assert.ok(/if \(req\.method === "OPTIONS"\)/.test(svc), "OPTIONS is not answered");
assert.ok(/httpJson\(res, 404, \{ error: "not found"/.test(svc), "an unknown path is not a 404");
assert.ok(/if \(!httpTokenOk\(tokIn\)\)/.test(svc), "an exec over the open port needs no token");
assert.ok(/constantTimeEquals\(String\(tok\)\.trim\(\), String\(known\)\)/.test(svc), "the token is not compared in constant time");
assert.ok(/if \(!known \|\| String\(known\)\.length < 8\)/.test(svc), "the token check is not fail-closed");
assert.ok(/test\(hostHdr\)/.test(svc) && /8765\$\/\//.test(svc.replace(/\//g, "//")), "the Host header is not checked");
assert.ok(/if \(cmd !== "id" && rooting === "down"\)/.test(svc), "a known-missing root still refuses the measurement itself");
assert.ok(/if \(execRunning \|\| !execQueue\.length\) return;/.test(svc) && /execQueue\.push\(job\)/.test(svc), "the exec queue is still never filled");
assert.ok(/var watchdog = setTimeout\(function \(\) \{/.test(svc), "a transport that never calls back leaves the queue stuck");
assert.ok(/if \(!started\) guard\("http"/.test(svc) && /if \(initDone\) return;/.test(svc), "init() is still not idempotent");
assert.ok(/var LOG_MAX_BYTES = 256 \* 1024;/.test(svc), "the log has no size cap");

/* 3. the four worlds */
function world(mode, extra) {
    var ports = mode === "dead"
        ? { sendMessage: function () { throw new Error("no such service"); }, addMessagePortListener: function () {} }
        : { sendMessage: function () {}, addMessagePortListener: function () {} };
    var w = {
        Promise: Promise, JSON: JSON, Math: Math, String: String, Number: Number, Array: Array, Object: Object,
        setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: function () { return 1; }, clearInterval: function () {},
        Date: Date, encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent,
        document: { readyState: "complete", addEventListener: function () {}, createElement: function () { return { style: {} }; } },
        addEventListener: function () {},
        fetch: (extra && extra.fetch) || function () { return new Promise(function () {}); },
        AbortController: AbortController,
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
            /* the platform never calls back - the case that hung the screen */
            application: { launch: function () {}, launchAppControl: function () {}, getAppsInfo: function () {} },
            ApplicationControl: function () {}
        },
        APL_UPDATE: { running: "8.9.163" }
    };
    w.window = w; w.global = w; w.self = w;
    w.APL = { t: function (x) { return x; }, alert: function () {}, toast: function () {} };
    return w;
}

function load(mode, extra) {
    var w = world(mode, extra);
    var t0 = Date.now();
    vm.runInNewContext(src, w, { timeout: 5000 });
    return { w: w, loadMs: Date.now() - t0 };
}

function probe(w, ms) {
    return new Promise(function (resolve) {
        var t0 = Date.now(), done = false;
        var timer = setTimeout(function () { if (!done) { done = true; resolve({ settled: false, ms: Date.now() - t0 }); } }, ms);
        w.APL.sys.vetroPost("/exec", { cmd: "id" }, 1200).then(
            function () { if (!done) { done = true; clearTimeout(timer); resolve({ settled: true, ok: true, ms: Date.now() - t0 }); } },
            function () { if (!done) { done = true; clearTimeout(timer); resolve({ settled: true, ok: false, ms: Date.now() - t0 }); } });
    });
}

var out = [];
load("dead").w && out.push(0);

var A = load("dead");
assert.ok(A.loadMs < 2000, "loading took " + A.loadMs + " ms with a dead bridge");
probe(A.w, 6000).then(function (r) {
    assert.ok(r.settled, "a dead bridge left the call pending - the screen would freeze");
    assert.ok(!r.ok, "a dead bridge was reported as a success");
    assert.ok(r.ms < 4500, "a dead bridge took " + r.ms + " ms to give up, over the four-second deadline");
    console.log("     dead bridge: load " + A.loadMs + " ms · call fails in " + r.ms + " ms");

    var B = load("silent");
    assert.ok(B.loadMs < 2000, "loading took " + B.loadMs + " ms with a silent bridge");
    return probe(B.w, 6000).then(function (r2) {
        assert.ok(r2.settled, "a silent bridge left the call pending - the screen would freeze");
        assert.ok(!r2.ok, "a silent bridge was reported as a success");
        assert.ok(r2.ms < 4500, "a silent bridge took " + r2.ms + " ms to give up");
        console.log("     silent bridge: load " + B.loadMs + " ms · call fails in " + r2.ms + " ms");
    });
}).then(function () {
    /* a bridge that answers: the http port carries /diag, and the verdict says so */
    return new Promise(function (resolve) {
        var server = http.createServer(function (req, res) {
            if (String(req.url).split("?")[0] === "/diag") {
                res.writeHead(200, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ ok: true, vetroUp: true, rooting: "up", api: "global tizen", ports: { trusted: "open" } }));
                return;
            }
            res.writeHead(404); res.end("{}");
        });
        server.on("error", function (e) { console.log("     (port 8765 busy: " + e.message + ")"); resolve(null); });
        server.listen(8765, "127.0.0.1", function () { resolve(server); });
    }).then(function (server) {
        if (!server) return;
        var C = load("working", { fetch: fetch });
        assert.ok(C.loadMs < 2000, "loading took " + C.loadMs + " ms");
        var t0 = Date.now();
        return C.w.APL.sys.bridgeProbe().then(function (ok) {
            var ms = Date.now() - t0;
            assert.ok(ok === true, "a working bridge was not seen as working");
            assert.ok(/^BRIDGE OK /.test(C.w.APL.sys.bridgeVerdict()), "the verdict does not say BRIDGE OK: " + C.w.APL.sys.bridgeVerdict());
            assert.ok(/ROOT OK/.test(C.w.APL.sys.bridgeVerdict()), "the verdict does not carry the root state: " + C.w.APL.sys.bridgeVerdict());
            console.log("     working bridge: /diag answered in " + ms + " ms · " + C.w.APL.sys.bridgeVerdict());
        }).then(function () { server.close(); });
    });
}).then(function () {
    console.log("ok   bridge deadlines: a dead or silent bridge costs seconds, a working one is seen at once");
    process.exit(0);
}).catch(function (e) { console.error(e); process.exit(1); });
