/* node tests/pairing-state.test.js - v8.9.378
   Main, 30 Dec, from Vetro's own app/service/auth.js: the pairing state is read from Vetro's two files, with Vetro's own
   rule - pairingOn = (mode === "on") || (mode === "auto" && tvSeen) - and a missing mode counts as "auto". Read only, and
   only the state and the count: no hash and no name is read, printed or sent. What this test holds:
     1. The five states: on, off, auto+seen, auto+no .tv, and no mode at all.
     2. The command prints mode, count and seen - it never prints a hash or a name.
     3. The screen shows the mode, and says plainly when auto is open.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var sys = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");
var tree = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");

var a = sys.indexOf("    function vetroPairingState() {");
assert.ok(a > 0, "vetroPairingState is there");
/* the function contains regex literals with braces, so the end is the next top-level function, not a brace count */
var nextFn = sys.indexOf("\n    function ", a + 10);
var fn = sys.slice(a, nextFn > 0 ? nextFn : a + 4000);

/* 2. the command only ever prints the mode, the count and the seen flag */
assert.ok(/grep -o/.test(fn) && /wc -l/.test(fn), "the count comes from a count of the key, not from parsing the file here");
assert.ok(!/cat [^;]*vetro-auth\.json['"]?\s*2>/.test(fn), "the sessions file itself is never printed");
assert.ok(!/\.hash\b/.test(fn) && !/\.name\b/.test(fn), "no hash and no name is read as a value");
assert.ok(!/JSON\.parse\([^)]*auth/.test(fn), "the sessions file is never parsed here");

function run(out) {
    var ctx = { String: String, Number: Number, parseInt: parseInt, isNaN: isNaN, RegExp: RegExp,
                tvExec: function () { return Promise.resolve({ output: out }); } };
    vm.runInNewContext(fn + "\nthis.p = vetroPairingState;", ctx);
    return ctx.p();
}
var cases = [
    ["on||seen", true, "on", "mode on is protected"],
    ["off|2|seen", false, "off", "mode off is open"],
    ["auto|1|seen", true, "auto", "auto with the TV app seen is protected"],
    ["auto|1|", false, "auto", "auto with no .tv is open"],
    ["|1|seen", true, "auto", "a missing mode counts as auto, as Vetro does"],
    ["|1|", false, "auto", "and an unseen TV with no mode is open"]
];
cases.reduce(function (p, c) {
    return p.then(function () {
        return run(c[0]).then(function (r) {
            assert.strictEqual(r.known, true, "known: " + c[0]);
            assert.strictEqual(r.on, c[1], c[3] + ": " + JSON.stringify(r));
            assert.strictEqual(r.mode, c[2], "mode reported: " + JSON.stringify(r));
        });
    });
}, Promise.resolve()).then(function () {
    return run("").then(function (r) {
        assert.strictEqual(r.known, false, "an unreadable answer is not a state");
    });
}).then(function () {
    assert.ok(/mode=\{m\}/.test(tree), "the screen shows the mode");
    assert.ok(/auto, and the TV app has not been seen yet/.test(tree), "and says when auto is open");
    console.log("pairing-state: ok");
}).catch(function (e) { console.error(e && e.stack || e); process.exit(1); });
