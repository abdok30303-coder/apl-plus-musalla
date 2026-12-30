/* node tests/guard-screen-states.test.js - v8.9.376
   Review (رعد, 30 Dec), the screen defects: the guard screen said "Bridge service: Stopped" for a bridge that was
   answering, "System alarms: not needed" hid how many were registered, and the new counts (unnamed, read back, gaps,
   in place after two tries) were never shown. What this test holds:
     1. The bridge line has three states, not two: running, answering but unnamed in the process table, stopped.
     2. A stopped bridge carries how long ago it last answered.
     3. The daemon-route alarm line keeps the registered count.
     4. The alarm counts are printed when there are any.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");

var a = src.indexOf("    function bridgeState(kv) {");
assert.ok(a > 0, "bridgeState is there");
var depth = 0, i = src.indexOf("{", a);
for (; i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}") { depth--; if (!depth) break; } }
var fn = src.slice(a, i + 1);
var ctx = { APL: { t: function (s, v) { return v ? s.replace(/\{(\w+)\}/g, function (m, k) { return v[k]; }) : s; } },
            arN: function (n) { return String(n); }, Number: Number, isNaN: isNaN };
vm.runInNewContext(fn + "\nthis.bridgeState = bridgeState;", ctx);
function state(kv) { return ctx.bridgeState(kv); }
assert.strictEqual(state({ bridge: "1", beat_age: "3" }), "Running", "a process the table names is running");
assert.strictEqual(state({ bridge: "0", beat_age: "4" }), "Answering, but the process table does not name it",
    "a bridge that answered four seconds ago is not called stopped");
assert.strictEqual(state({ bridge: "0", beat_age: "400" }), "Stopped — last answer 400 s ago",
    "a stopped bridge says how long ago it last answered");
assert.strictEqual(state({ bridge: "0" }), "Stopped", "and with no beat at all it is stopped");

assert.ok(/System alarms: not needed — the root service plays the alert \(\{n\} registered\)/.test(src),
    "the daemon-route line keeps the registered count");
assert.ok(/alarm adds: unnamed \{u\} · read back \{r\} · gaps \{g\} · in place after two tries \{a\}/.test(src),
    "the unnamed/read-back/gap/in-place counts are on the screen");

console.log("guard-screen-states: ok");
