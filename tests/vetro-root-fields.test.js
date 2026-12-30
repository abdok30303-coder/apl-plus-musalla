/* node tests/vetro-root-fields.test.js - v8.9.185
   Which field of Vetro's /status says the root is there, and what the launcher says when it is not.
   Read from Vetro's own code (andrearicci93/vetro, 0.7.6):
     rooting/service/platform.js  `agent` is the root helper (it connects back and runs every command as uid 0);
                                  `rooting` is the phase of the last attempt with its failure; `self` is Vetro's own
                                  service process; `mode` is 'tv-integration' or 'app-only'.
     app/service/screen-status.js  root.connected = agent.connected === true, and rootReason() turns the rest into a
                                  reason; app/service/dashboard.js says "Root not connected" or "Root not supported on
                                  this firmware" (vddebugTaskRefused).
   What this test holds:
     1. Every field Vetro writes about the root is read and printed in its own key names, for one screenshot.
     2. Root counts as up on positive evidence: the helper connected, or its uid is 0.
     3. rooting.phase alone is not evidence: it stays 'connected' after the helper is lost.
     4. self.uid is printed but does not count: Vetro refuses commands when its agent is down.
     5. The reason is Vetro's own: app-only, a firmware that refuses root, the last failure code, else "not connected".
     6. The row has three answers (ready / root-down / down), not one false for two different things.
     7. The link row names the reason instead of one sentence, and the health screen prints the raw keys.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var sys = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");
var tree = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");

var a = sys.indexOf("var rootOk = true, rootChecked = 0, rootProvedAt = 0;");
var b = sys.indexOf("    function vetroAlive() {");
assert(a > 0 && b > a, "the status block is where the test expects it");
var code = sys.slice(a, b) +
    "\nthis.state = function () { return { rootOk: rootOk, rootChecked: rootChecked }; };" +
    "\nthis.signals = function (s) { return vetroRootSignals(s); };";

function t(s, v) { return v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k]; }) : s; }

function world(opts) {
    opts = opts || {};
    var w = {
        PREVIEW: false, Promise: Promise, JSON: JSON, Date: Date, Error: Error, String: String, Object: Object,
        setTimeout: setTimeout, clearTimeout: clearTimeout,
        APL: { t: t },
        vetroUrl: function (p) { return (opts.base || "http://127.0.0.1:8099") + p; },
        vetroUrlOn: function (h, p) { return (opts.base || ("http://" + h + ":8099")) + p; },
        vetroHosts: function () { return ["127.0.0.1"]; },
        vetroHost: "",
        notePort: function () {},
        clearNoVetro: function () {},
        vetroCall: function (method, p) { w.bridgeCalls.push(method + " " + p); return opts.bridge ? opts.bridge(method, p) : Promise.reject(new Error("bridge unavailable")); },
        bridgeCalls: []
    };
    w.AbortController = function () {
        var self = this;
        this.signal = { aborted: false };
        this.abort = function () { self.signal.aborted = true; };
    };
    w.fetch = function (url, init) {
        return opts.fetch ? opts.fetch(url, init, w) : Promise.reject(new Error("connection refused"));
    };
    w.window = w; w.global = w;
    vm.runInNewContext(code, w);
    return w;
}
function answer(body) {
    return function () {
        return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(body); } });
    };
}
/* A /status answer in Vetro's own shape: app + mode + agent + rooting + self. */
function status(over) {
    var s = { app: { version: "0.7.6" }, mode: "tv-integration", agent: { connected: false },
              rooting: { backend: "sdb-archive", phase: "retrying", failure: null },
              self: { pid: 1234, uid: 5001, node: "v4.4.3" }, prepared: true, running: true, unsupported: false };
    Object.keys(over || {}).forEach(function (k) {
        if (over[k] && typeof over[k] === "object" && !Array.isArray(over[k])) s[k] = Object.assign({}, s[k], over[k]);
        else s[k] = over[k];
    });
    return s;
}

async function main() {
    /* 1. the keys line carries every field Vetro writes, in Vetro's own names */
    var w1 = world({ fetch: answer(status({ agent: { connected: false, uid: null }, rooting: { phase: "retrying", failure: { stage: "sdb-handshake", code: "sdbClosed" } } })) });
    var r1 = await w1.vetroStatusOnce(6000);
    assert.strictEqual(r1.ok, false, "a helper that is not connected is not a yes");
    assert.ok(r1.root && r1.root.keys, "the raw keys are kept with the answer");
    assert.ok(/agent\.connected=false/.test(r1.root.keys), "agent.connected is printed: " + r1.root.keys);
    assert.ok(/agent\.uid=\?/.test(r1.root.keys), "a missing uid is '?', not a guess");
    assert.ok(/rooting\.phase=retrying/.test(r1.root.keys), "the phase is printed");
    assert.ok(/self\.uid=5001/.test(r1.root.keys), "Vetro's own uid is printed");
    assert.ok(/mode=tv-integration/.test(r1.root.keys), "the mode is printed");
    assert.ok(/unsupported=false/.test(r1.root.keys), "and whether the firmware can be rooted");
    assert.ok(/failure=sdbClosed/.test(r1.root.keys), "with the last failure code");
    assert.strictEqual(r1.root.phase, "retrying", "the phase is kept as a field too");
    assert.strictEqual(r1.root.failure, "sdbClosed", "so is the failure");

    /* 2. positive evidence: the helper's uid is 0 */
    var w2 = world({ fetch: answer(status({ agent: { connected: false, uid: 0 } })) });
    var r2 = await w2.vetroStatusOnce(6000);
    assert.strictEqual(r2.ok, true, "a helper whose uid is 0 is root, whatever the connected flag says");
    assert.strictEqual(w2.state().rootOk, true, "and root commands are allowed");

    var w2b = world({ fetch: answer(status({ agent: { connected: true, uid: 0, pid: 77 } })) });
    var r2b = await w2b.vetroStatusOnce(6000);
    assert.strictEqual(r2b.ok, true, "the ordinary connected case is unchanged");
    assert.strictEqual(r2b.why, "", "and says nothing when the root is there");
    assert.ok(/agent\.uid=0/.test(r2b.root.keys), "uid 0 is shown as 0");

    /* 3. a phase that still says 'connected' is a loss, not a yes (rooting/service/platform.js keeps it until the
          next attempt moves it) */
    var w3 = world({ fetch: answer(status({ agent: { connected: false }, rooting: { phase: "connected" } })) });
    var r3 = await w3.vetroStatusOnce(6000);
    assert.strictEqual(r3.ok, false, "rooting.phase=connected with the helper gone is not root: " + r3.why);
    assert.strictEqual(r3.root.phase, "connected", "the phase is still reported");
    assert.strictEqual(r3.root.connected, false, "with the flag that decides it");

    /* 4. Vetro's own uid 0 is printed but does not count: every launcher command goes through the agent, and Vetro
          refuses them when it is not connected (agentExecute) */
    var w4 = world({ fetch: answer(status({ agent: { connected: false }, self: { uid: 0 } })) });
    var r4 = await w4.vetroStatusOnce(6000);
    assert.strictEqual(r4.ok, false, "self.uid=0 alone is not root for the launcher's commands");
    assert.ok(/self\.uid=0/.test(r4.root.keys), "but it is shown, so the screenshot names it");

    /* 5. the reason is Vetro's own, in the same terms its dashboard and screen use */
    var w5 = world({ fetch: answer(status({ mode: "app-only" })) });
    var r5 = await w5.vetroStatusOnce(6000);
    assert.strictEqual(r5.why, "app-only", "an app-only build says so: " + r5.why);

    var w5b = world({ fetch: answer(status({ unsupported: true, rooting: { phase: "unsupported", failure: { stage: "launch-command", code: "vddebugTaskRefused" } } })) });
    var r5b = await w5b.vetroStatusOnce(6000);
    assert.strictEqual(r5b.why, "this firmware refuses root", "a firmware that refuses root says so: " + r5b.why);

    var w5c = world({ fetch: answer(status({ unsupported: true, rooting: { phase: "unsupported", failure: { stage: "preparation", code: "platformUnsupported" } } })) });
    var r5c = await w5c.vetroStatusOnce(6000);
    assert.strictEqual(r5c.why, "this screen cannot run the root agent", "a runtime that cannot run the helper says so: " + r5c.why);

    var w5d = world({ fetch: answer(status({ rooting: { phase: "retrying", failure: { stage: "sdb-handshake", code: "sdbClosed" } } })) });
    var r5d = await w5d.vetroStatusOnce(6000);
    assert.strictEqual(r5d.why, "last failure: sdbClosed", "any other failure names its code: " + r5d.why);

    var w5e = world({ fetch: answer(status({ rooting: { phase: "preparing", failure: null } })) });
    var r5e = await w5e.vetroStatusOnce(6000);
    assert.strictEqual(r5e.why, "Vetro's root is not connected", "and with nothing to name it says the plain thing: " + r5e.why);

    /* 6. three answers, not two */
    var w6 = world({ fetch: answer(status({ agent: { connected: true, uid: 0 } })) });
    var s6 = await w6.vetroRootState(4000);
    assert.strictEqual(s6.state, "ready", "root there: " + s6.state);
    assert.ok(/agent\.connected=true/.test(s6.keys), "with its keys for the screenshot");

    var w6b = world({ fetch: answer(status({ rooting: { phase: "retrying", failure: { code: "sdbClosed" } } })) });
    var s6b = await w6b.vetroRootState(4000);
    assert.strictEqual(s6b.state, "root-down", "Vetro answered, root not there: " + s6b.state);
    assert.strictEqual(s6b.via, "direct", "and it was Vetro that answered");
    assert.strictEqual(s6b.why, "last failure: sdbClosed", "with the reason: " + s6b.why);

    var w6c = world({ fetch: function () { return Promise.reject(new TypeError("Failed to fetch")); } });
    var s6c = await w6c.vetroRootState(4000);
    assert.strictEqual(s6c.state, "down", "Vetro did not answer: " + s6c.state);
    assert.ok(/Vetro is not available/.test(s6c.why), "and the reason says so: " + s6c.why);

    /* 6b. a bridge answer that is not JSON is "down", not "root-down" */
    var w6d = world({ fetch: function () { return Promise.reject(new Error("no")); }, bridge: function () { return Promise.resolve({ status: 200, body: "not json" }); } });
    var s6d = await w6d.vetroRootState(4000);
    assert.strictEqual(s6d.state, "down", "an unreadable answer is not a root verdict: " + s6d.state);

    /* 7. the row and the health screen read what this produces */
    /* v8.9.189: the diagnostics row passes true, which lets the read try port 8000 - the alert path never asks for it */
    assert.ok(/sys\.vetroRootState\(4000(, true)?\)/.test(tree), "the row asks the three-state read");
    assert.ok(/r\.state === "root-down"/.test(tree), "and has its own line for Vetro answering with the root down");
    assert.ok(/Vetro answers · root not connected/.test(tree), "with Vetro's own wording");
    assert.ok(/Vetro answers · the firmware refuses root/.test(tree), "and the firmware case named");
    assert.ok(/Vetro answers · app-only, no root/.test(tree), "and the app-only case");
    assert.ok(/Root keys: /.test(tree), "the health screen prints the raw keys");
    assert.ok(/sys\.vetroRootSignals\(st\)/.test(tree), "for the bridge answer too");
    assert.ok(/vetroRootState: vetroRootState/.test(sys), "and the read is exported to the settings tree");
    assert.ok(!/agent\.connected === false \? APL\.t\("root NOT connected"\) : APL\.t\("root connected"\)\)\);\n                        \} else \{/.test(tree),
        "the old one-field line on the health screen is gone");
    console.log("ok   root fields: every field read and printed, positive evidence only, three answers, Vetro's own reasons");
}

main().catch(function (e) { console.error("FAIL " + (e && e.stack || e)); process.exit(1); });
