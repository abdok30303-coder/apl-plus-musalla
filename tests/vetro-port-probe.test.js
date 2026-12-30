/* node tests/vetro-port-probe.test.js - v8.9.190
   The Vetro port ladder. What this test holds:
     1. With no probe there is exactly one attempt, on the port in use - so the alert path and the quiet refresh behave
        as in 8.9.187: no extra call, ever.
     2. With probe (the manual Link to Vetro and the diagnostics screen) 8000 is tried when the port in use is 8099,
        and 8099 is tried when the port in use is 8000 - the ladder goes both ways, not one.
     3. A port is kept only when what answered there really is Vetro: another app on 8000 that returns any JSON must
        not become the launcher's Vetro.
     4. The port that answered is stored, and 8099 is stored as "no key". */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var sys = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");

var a = sys.indexOf("var rootOk = true, rootChecked = 0, rootProvedAt = 0;");
var b = sys.indexOf("    function vetroAlive() {");
assert(a > 0 && b > a, "the status block is where the test expects it");
var code = sys.slice(a, b);

function world(opts) {
    opts = opts || {};
    var w = {
        PREVIEW: false, Promise: Promise, JSON: JSON, Date: Date, Error: Error, String: String,
        setTimeout: setTimeout, clearTimeout: clearTimeout,
        APL: { t: function (s) { return s; } },
        vetroPortNum: opts.port || 8099,
        saved: [], fetches: [],
        vetroUrl: function (p) { return "http://127.0.0.1:" + w.vetroPortNum + p; },
        vetroUrlOn: function (h, p) { return "http://" + h + ":" + w.vetroPortNum + p; },
        vetroUrlOnPort: function (h, port, p) { return "http://" + h + ":" + port + p; },
        vetroHosts: function () { return ["127.0.0.1"]; },
        vetroHost: "",
        notePort: function () {},
        setVetroPort: function (p) { w.saved.push(p); w.vetroPortNum = p; },
        clearNoVetro: function () {},
        vetroCall: function () { return Promise.reject(new Error("bridge unavailable")); }
    };
    w.AbortController = function () { var s = this; this.signal = { aborted: false }; this.abort = function () { s.signal.aborted = true; }; };
    w.fetch = function (url) {
        w.fetches.push(url);
        var answer = opts.fetch ? opts.fetch(url) : null;
        if (!answer) return Promise.reject(new Error("connection refused"));
        return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(answer); } });
    };
    w.window = w; w.global = w;
    vm.runInNewContext(code, w);
    return w;
}
var VETRO = { app: { version: "0.7.7", port: 8099 }, agent: { connected: true } };
var JUNK = { hello: "not vetro", ok: true };
var NOT_VETRO_EITHER = { agent: { connected: true }, root: { up: true } };   /* 8.9.190 accepted this - too wide */

async function main() {
    /* 1. no probe: one attempt, on the port in use */
    var w1 = world({ fetch: function () { return VETRO; } });
    await w1.vetroDirect("/status", 2000);
    assert.strictEqual(w1.fetches.length, 1, "no probe means exactly one request: " + JSON.stringify(w1.fetches));
    assert.strictEqual(w1.fetches[0], "http://127.0.0.1:8099/status", "on the port in use");
    assert.strictEqual(w1.saved.length, 0, "and nothing is saved");

    /* 2. probe, 8099 dead, 8000 is Vetro */
    var w2 = world({ fetch: function (url) { return url.indexOf(":8000/") > 0 ? VETRO : null; } });
    var d2 = await w2.vetroDirect("/status", 2000, true);
    assert.strictEqual(d2.app.version, "0.7.7", "the answer from 8000 is used");
    assert.strictEqual(JSON.stringify(w2.saved), "[8000]", "8000 is kept: " + JSON.stringify(w2.saved));
    assert.strictEqual(w2.fetches.length, 2, "8099 first, then 8000");

    /* 3. probe, 8000 is not Vetro: it is never kept, and the ladder carries on to 8099 */
    var w3 = world({ fetch: function (url) { return url.indexOf(":8000/") > 0 ? JUNK : null; } });
    var failed = false;
    try { await w3.vetroDirect("/status", 2000, true); } catch (e) { failed = true; }
    assert.strictEqual(failed, true, "junk on 8000 is not an answer");
    assert.strictEqual(JSON.stringify(w3.saved), "[]", "and 8000 is not kept: " + JSON.stringify(w3.saved));
    assert.ok(w3.fetches.some(function (u) { return u.indexOf(":8099/") > 0; }), "8099 was still tried");

    /* 3b. v8.9.191: an object with agent/root but no app.version is not Vetro either */
    var w3b = world({ fetch: function (url) { return url.indexOf(":8000/") > 0 ? NOT_VETRO_EITHER : null; } });
    var failedB = false;
    try { await w3b.vetroDirect("/status", 2000, true); } catch (e) { failedB = true; }
    assert.strictEqual(failedB, true, "agent/root alone is not Vetro");
    assert.strictEqual(JSON.stringify(w3b.saved), "[]", "and it is not kept");

    /* 4. the port in use is 8000 (kept from an earlier run): the ladder goes back to 8099 */
    var w4 = world({ port: 8000, fetch: function (url) { return url.indexOf(":8099/") > 0 ? VETRO : null; } });
    var d4 = await w4.vetroDirect("/status", 2000, true);
    assert.strictEqual(d4.app.version, "0.7.7", "the answer from 8099 is used");
    assert.strictEqual(JSON.stringify(w4.saved), "[8099]", "8099 is kept, 8000 is not left stuck: " + JSON.stringify(w4.saved));
    assert.strictEqual(w4.fetches[0], "http://127.0.0.1:8000/status", "the port in use is still tried first");

    /* 5. no probe, the port in use is 8000: one attempt only, no ladder */
    var w5 = world({ port: 8000, fetch: function () { return VETRO; } });
    await w5.vetroDirect("/status", 2000);
    assert.strictEqual(w5.fetches.length, 1, "the alert path never walks the ladder");
    assert.strictEqual(w5.fetches[0], "http://127.0.0.1:8000/status", "on the stored port");

    /* 6. the callers: only the manual row and the diagnostics pass true */
    assert.ok(/return vetroDirect\("\/status", VETRO_DIRECT_MS, true\)/.test(sys), "Link to Vetro may probe");
    assert.ok(/return vetroDirect\("\/status", Math\.min\(waitMs \|\| VETRO_DIRECT_MS, VETRO_DIRECT_MS\), probe\)/.test(sys),
        "the status read passes the flag through");
    var tree = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");
    assert.ok(/sys\.vetroRootState\(4000, true\)/.test(tree), "the diagnostics row asks for the probe");
    assert.ok(/sys\.vetroStatus\(4000, true\)/.test(tree), "the health screen asks for the probe");

    console.log("PASS: Vetro port ladder - one attempt without probe, both ways with it, only a real Vetro is kept");
    process.exit(0);
}
main().catch(function (e) { console.error("FAIL", e && e.message); process.exit(1); });
