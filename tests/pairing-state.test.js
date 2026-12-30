/* node tests/pairing-state.test.js - v8.9.378
   Main, 30 Dec: show the pairing state inside the launcher, read from Vetro's own answer - never guessed, never written.
   With pairing off, any device on the same network has root on this TV, and the owner should see that without running
   anything. What this test holds:
     1. The state comes from a read-only call; nothing is written.
     2. On / off is read from the field Vetro actually carries, and the paired count when it is there.
     3. An answer without the field is "could not read", never a guess.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var sys = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");
var tree = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");

var a = sys.indexOf("    function vetroPairingState() {");
assert.ok(a > 0, "vetroPairingState is there");
var depth = 0, i = sys.indexOf("{", a);
for (; i < sys.length; i++) { if (sys[i] === "{") depth++; else if (sys[i] === "}") { depth--; if (!depth) break; } }
var fn = sys.slice(a, i + 1);
assert.ok(!/vetroPost|setPref/.test(fn), "read only");
/* v8.9.378 (security, main): a token value is never read - not even to decide the state */
assert.ok(!/pick\("token"\)/.test(fn) && !/\.token\b/.test(fn), "no token value is read anywhere in it");
assert.ok(/vetroGet\("\/status"\)/.test(fn), "it asks Vetro's status");

function run(answer) {
    var ctx = { Promise: Promise, String: String, Number: Number, Object: Object,
                vetroGet: function () { return answer(); } };
    vm.runInNewContext(fn + "\nthis.p = vetroPairingState;", ctx);
    return ctx.p();
}
run(function () { return Promise.resolve({ pairing: false, devices: 0 }); }).then(function (p) {
    assert.strictEqual(p.known, true, "pairing off is a known state");
    assert.strictEqual(p.on, false, "and it is off");
    assert.strictEqual(p.devices, 0, "with no paired devices");
    return run(function () { return Promise.resolve({ pairing: true, devices: [{ id: "a" }, { id: "b" }] }); });
}).then(function (p2) {
    assert.strictEqual(p2.on, true, "pairing on");
    assert.strictEqual(p2.devices, 2, "and the paired list counted");
    return run(function () { return Promise.resolve({ token: "SECRET-VALUE", devices: 3 }); });
}).then(function (pT) {
    assert.strictEqual(pT.known, false, "a token with no pairing flag is not read to decide the state");
    assert.strictEqual(pT.on, null, "and no state is invented from it");
    assert.strictEqual(pT.devices, 3, "the count is still just a count");
    return run(function () { return Promise.resolve({ app: { version: "0.7.9" } }); });
}).then(function (p3) {
    assert.strictEqual(p3.known, false, "an answer without the field is not known");
    assert.ok(/Pairing: could not read the state from Vetro/.test(tree), "and the screen says so");
    console.log("pairing-state: ok");
}).catch(function (e) { console.error(e && e.stack || e); process.exit(1); });
