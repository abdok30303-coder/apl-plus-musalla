/* node tests/vetro-direct-status.test.js - v8.9.182
   Reading Vetro's root state without the bridge. Vetro answers /status itself and lets the screen's page read it
   (/status is in SELF_OPAQUE_ROUTES, app/service/auth.js; the CORS answer is set for the page's opaque Origin in
   app/service/main.js). So the launcher asks Vetro directly, bounded at 2.5 s, and keeps the bridge only as the
   fallback. What this test holds:
     1. A direct answer is used as it is, and the bridge is not asked at all.
     2. agent.connected = false is read as "the root is not connected", and root commands are then refused at once.
     3. A direct refusal falls back to the bridge, whose answer is used instead.
     4. Something else on port 8099 that answers without app.version is not taken as Vetro's state.
     5. Both failing says "Vetro is not available" with the reason from each route - not the old line that said only
        that the bridge had given no answer.
     6. Every wait is bounded (AbortController plus a timer), the request carries no header of its own (Vetro's
        preflight allows only Content-Type, so a bearer key would be refused there), and the direct call comes
        before the bridge call in the source. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var sys = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");

var a = sys.indexOf("var rootOk = true, rootChecked = 0, rootProvedAt = 0;");
var b = sys.indexOf("    function vetroAlive() {");
assert(a > 0 && b > a, "the status block is where the test expects it");
var code = sys.slice(a, b) +
    "\nthis.setRoot = function (ok, at) { rootOk = ok; rootChecked = at; };" +
    "\nthis.state = function () { return { rootOk: rootOk, rootChecked: rootChecked }; };";

function t(s, v) { return v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k]; }) : s; }

/* One world per case: a fetch we control, a bridge we count, and the two helpers the block writes through. */
function world(opts) {
    opts = opts || {};
    var w = {
        PREVIEW: false, Promise: Promise, JSON: JSON, Date: Date, Error: Error,
        setTimeout: setTimeout, clearTimeout: clearTimeout,
        APL: { t: t },
        vetroUrl: function (p) { return (opts.base || "http://127.0.0.1:8099") + p; },
        vetroUrlOn: function (h, p) { return (opts.base || ("http://" + h + ":8099")) + p; },
        vetroHosts: function () { return opts.hosts || ["127.0.0.1"]; },
        vetroHost: "",
        notePort: function () { w.ports.push([].slice.call(arguments)); },
        clearNoVetro: function () { w.cleared++; },
        vetroCall: function (method, p) { w.bridgeCalls.push(method + " " + p); return opts.bridge ? opts.bridge(method, p) : Promise.reject(new Error("bridge unavailable")); },
        ports: [], cleared: 0, bridgeCalls: [], fetches: [], aborts: 0
    };
    w.AbortController = opts.realAbort ? global.AbortController : function () {
        var self = this;
        this.signal = { aborted: false };
        this.abort = function () { self.signal.aborted = true; w.aborts++; };
    };
    w.fetch = function (url, init) {
        w.fetches.push({ url: url, init: init });
        if (opts.realFetch) return global.fetch(url, init);
        return opts.fetch ? opts.fetch(url, init, w) : Promise.reject(new Error("connection refused"));
    };
    w.window = w; w.global = w;
    vm.runInNewContext(code, w);
    return w;
}

function answer(body, status) {
    return function () {
        return Promise.resolve({ ok: (status || 200) < 400, status: status || 200, json: function () { return Promise.resolve(body); } });
    };
}
function bridgeAnswer(body) {
    return function () { return Promise.resolve({ status: 200, body: JSON.stringify(body) }); };
}

async function main() {
    /* 1. the direct answer is the one used, and the bridge is never asked */
    var w1 = world({ fetch: answer({ app: { version: "0.7.4", port: 8099 }, agent: { connected: true } }) });
    var r1 = await w1.vetroStatusOnce(6000);
    assert.strictEqual(r1.ok, true, "a connected root is a yes");
    assert.strictEqual(r1.via, "direct", "read straight from Vetro: " + r1.via);
    assert.strictEqual(w1.bridgeCalls.length, 0, "the bridge is not asked when Vetro answers");
    assert.strictEqual(w1.fetches.length, 1, "one request, not a ladder of them");
    assert.strictEqual(w1.fetches[0].url, "http://127.0.0.1:8099/status", "the route Vetro lets the page read");
    assert.strictEqual(w1.fetches[0].init.method, "GET");
    assert.ok(w1.fetches[0].init.signal, "with a signal, so the wait can be cut");
    assert.ok(!w1.fetches[0].init.headers, "no header of its own: a bearer key would fail Vetro's preflight");
    assert.strictEqual(w1.cleared, 1, "an answer with a version also clears the 'no Vetro' mark");
    assert.strictEqual(w1.state().rootOk, true);
    assert.strictEqual(w1.ports.length, 1, "and the port it reports is noted");

    /* 2. Vetro up, root not connected: a clear no, and root commands are refused at once */
    var w2 = world({ fetch: answer({ app: { version: "0.7.4" }, agent: { connected: false } }) });
    var r2 = await w2.vetroStatusOnce(6000);
    assert.strictEqual(r2.ok, false, "no root is not a yes");
    assert.strictEqual(r2.via, "direct", "still read from Vetro itself");
    assert.ok(/root is not connected/.test(r2.why), "the reason is the root, not the transport: " + r2.why);
    assert.strictEqual(w2.state().rootOk, false);
    assert.strictEqual(w2.rootDown(), true, "root commands are then refused at once");
    assert.strictEqual(w2.bridgeCalls.length, 0, "and Vetro answered, so the bridge was not needed");

    /* 2b. the firmware refuses loopback, the screen's own address answers */
    var w2b = world({
        hosts: ["127.0.0.1", "192.168.1.7"],
        fetch: function (url) {
            if (url.indexOf("192.168.1.7") >= 0) return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve({ app: { version: "0.7.4" }, agent: { connected: true } }); } });
            return Promise.reject(new TypeError("Failed to fetch"));
        }
    });
    var r2b = await w2b.vetroStatusOnce(6000);
    assert.strictEqual(r2b.ok, true, "the second address is used when the first refuses: " + r2b.why);
    assert.strictEqual(r2b.host, "192.168.1.7", "and the address that answered is kept: " + r2b.host);
    assert.strictEqual(w2b.fetches.length, 2, "both addresses were tried, once each");
    assert.ok(/127\.0\.0\.1/.test(w2b.fetches[0].url) && /192\.168\.1\.7/.test(w2b.fetches[1].url), "loopback first, then the screen's own address");

    /* 3. a direct refusal falls back to the bridge, whose answer is used */
    var w3 = world({
        fetch: answer({ error: "Cross-site request refused" }, 403),
        bridge: bridgeAnswer({ app: { version: "0.7.4" }, agent: { connected: true } })
    });
    var r3 = await w3.vetroStatusOnce(6000);
    assert.strictEqual(r3.ok, true, "the bridge answer is used when Vetro refuses the page");
    assert.strictEqual(r3.via, "bridge", "and the route is named: " + r3.via);
    assert.deepStrictEqual(w3.bridgeCalls, ["GET /status"], "the fallback asks for the same question");

    /* 4. something else on port 8099, with no app.version, is not taken for Vetro's state */
    var w3b = world({
        fetch: answer({ name: "another app", ok: true }),
        bridge: bridgeAnswer({ app: { version: "0.7.4" }, agent: { connected: false } })
    });
    var r3b = await w3b.vetroStatusOnce(6000);
    assert.strictEqual(r3b.via, "bridge", "an answer without app.version is not Vetro's: " + r3b.via);
    assert.strictEqual(r3b.ok, false, "and the bridge answer is the one believed");
    assert.ok(/root is not connected/.test(r3b.why), "with its own reason: " + r3b.why);
    assert.deepStrictEqual(w3b.bridgeCalls, ["GET /status"], "so the bridge was asked");

    /* 5. both failing: one line that names both reasons */
    var w4 = world({ hosts: ["127.0.0.1", "192.168.1.7"], fetch: answer({ error: "nope" }, 500), bridge: function () { return Promise.reject(new Error("bridge unavailable")); } });
    var r4 = await w4.vetroStatusOnce(6000);
    assert.strictEqual(r4.ok, false);
    assert.strictEqual(r4.via, "none");
    assert.strictEqual((r4.attempts || []).length, 2, "both addresses are named in the report");
    assert.strictEqual(r4.attempts[0].host, "127.0.0.1");
    assert.strictEqual(r4.attempts[1].host, "192.168.1.7");
    assert.strictEqual(r4.attempts[0].code, 500, "with the HTTP code that came back");
    assert.ok(r4.attempts[0].ms >= 0, "and the time it took");
    assert.ok(/Vetro is not available/.test(r4.why), "it says Vetro is not available: " + r4.why);
    assert.ok(/direct:/.test(r4.why) && /bridge:/.test(r4.why), "with the reason from each route: " + r4.why);
    assert.ok(/HTTP 500/.test(r4.why), "the direct code is kept");
    assert.ok(/bridge unavailable/.test(r4.why), "and the bridge's own words");
    assert.ok(!/no answer at all/.test(r4.why), "not the old line that named one route only");

    /* 6. a fetch that never settles is cut at the bound, by the abort */
    var hung = world({ fetch: function () { return new Promise(function () {}); }, bridge: function () { return Promise.reject(new Error("bridge unavailable")); } });
    var t0 = Date.now();
    var r5 = await hung.vetroStatusOnce(800);
    var ms = Date.now() - t0;
    assert.strictEqual(r5.ok, false, "no answer is a no");
    assert.ok(ms < 1500, "cut at the 800 ms bound, not left hanging: " + ms + " ms");
    assert.ok(hung.aborts >= 1, "the signal is aborted");
    assert.ok(/no answer in 800 ms/.test(r5.why), "and the reason says how long it waited: " + r5.why);

    /* 6b. the same code over a real socket: a real fetch, a real JSON body, a real abort */
    var http = require("http");
    var server = http.createServer(function (req, res) {
        if (req.url === "/status") {
            res.writeHead(200, { "content-type": "application/json" });
            res.end(JSON.stringify({ app: { version: "0.7.4", port: 8099 }, agent: { connected: true } }));
            return;
        }
        res.writeHead(404, { "content-type": "application/json" }); res.end("{}");
    });
    await new Promise(function (r) { server.listen(0, "127.0.0.1", r); });
    var w6 = world({ base: "http://127.0.0.1:" + server.address().port, realFetch: true, realAbort: true });
    var r6 = await w6.vetroStatusOnce(2000);
    assert.strictEqual(r6.ok, true, "a real socket answers the real fetch: " + r6.why);
    assert.strictEqual(r6.via, "direct", "and no bridge was needed for it");
    assert.strictEqual(w6.bridgeCalls.length, 0);

    /* a socket that accepts and never answers: cut at the bound */
    var hang = http.createServer(function () { /* never answers */ });
    await new Promise(function (r) { hang.listen(0, "127.0.0.1", r); });
    var w7 = world({ base: "http://127.0.0.1:" + hang.address().port, realFetch: true, realAbort: true, bridge: function () { return Promise.reject(new Error("bridge unavailable")); } });
    var t7 = Date.now();
    var r7 = await w7.vetroStatusOnce(800);
    var ms7 = Date.now() - t7;
    assert.strictEqual(r7.ok, false);
    assert.ok(ms7 < 1600, "cut at the bound on a real socket too: " + ms7 + " ms");
    assert.ok(/no answer in 800 ms/.test(r7.why), "and the reason says how long it waited: " + r7.why);
    hang.close(); server.close();

    /* 7. the source itself: bounded, header-free, direct before bridge */
    assert.ok(/var VETRO_DIRECT_MS = 2500;/.test(sys), "the direct wait is 2.5 s");
    assert.ok(/typeof global\.AbortController === "function"/.test(sys), "AbortController where the engine has it");
    assert.ok(/cache: "no-store"/.test(sys), "no cached answer is taken for the screen's state");
    assert.ok(!/headers:\s*\{[^}]*Authorization/.test(sys.slice(sys.indexOf("function vetroDirect"), sys.indexOf("function vetroStatusRead"))),
        "the direct read sends no bearer key");
    var once = sys.slice(sys.indexOf("function vetroStatusOnce"), sys.indexOf("var VETRO_FIRST_MS"));
    assert.ok(once.indexOf("vetroDirect(") > 0 && once.indexOf("vetroDirect(") < once.indexOf("vetroCall("),
        "Vetro itself is asked first, the bridge only after it");
    assert.ok(/Math\.min\(waitMs \|\| VETRO_DIRECT_MS, VETRO_DIRECT_MS\)/.test(once), "and never longer than the bound");
    console.log("ok   direct status: Vetro first, bridge only as fallback, every wait bounded, both reasons on failure");
}

main().catch(function (e) { console.error("FAIL " + (e && e.stack || e)); process.exit(1); });
