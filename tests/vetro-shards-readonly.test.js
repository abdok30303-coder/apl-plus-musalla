/* node tests/vetro-shards-readonly.test.js - v8.9.378
   Main, 30 Dec: the five Vetro shards running on the owner's TV are shown, and turned off from Vetro's panel - never from
   the launcher. What this test holds:
     1. The line is read-only: vetroShards only ever GETs, and never posts or writes a setting.
     2. A list that answers is shown with its names; a list that does not answer says "not read from here".
     3. The screen says where they are turned off.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var sys = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");
var tree = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");

var a = sys.indexOf("    function vetroShards() {");
assert.ok(a > 0, "vetroShards is there");
var depth = 0, i = sys.indexOf("{", a);
for (; i < sys.length; i++) { if (sys[i] === "{") depth++; else if (sys[i] === "}") { depth--; if (!depth) break; } }
var fn = sys.slice(a, i + 1);
assert.ok(!/vetroPost/.test(fn) && !/setPref/.test(fn), "the shard read never writes anything");
assert.ok(/vetroGet\("\/shards"\)/.test(fn), "it asks Vetro for the list");
assert.ok(/vetroGet\("\/status"\)/.test(fn), "and falls back to the status answer");

/* the function itself, against three answers */
function run(get) {
    var ctx = { Promise: Promise, String: String, Object: Object, vetroGet: get };
    vm.runInNewContext(fn + "\nthis.v = vetroShards;", ctx);
    return ctx.v();
}
run(function () { return Promise.resolve({ shards: [
    { id: "shell", enabled: true }, { id: "ssh-server", enabled: true }, { id: "prometheus", enabled: true },
    { id: "tv-uptime", enabled: true }, { id: "youtube", enabled: true }, { id: "art-sql", enabled: false }] }); })
.then(function (r) {
    assert.strictEqual(r.known, true, "a list that answers is known");
    assert.strictEqual(JSON.stringify(r.on), JSON.stringify(["shell", "ssh-server", "prometheus", "tv-uptime", "youtube"]),
        "the running ones, by name: " + JSON.stringify(r.on));
    return run(function () { return Promise.reject(new Error("no answer")); });
}).then(function (r2) {
    assert.strictEqual(r2.known, false, "no answer is not known - never an empty list pretending to be none");
    assert.ok(/not read from here/.test(tree), "and the screen says so");
    assert.ok(/turned off from Vetro's panel/.test(tree), "with where they are turned off");
    console.log("vetro-shards-readonly: ok");
}).catch(function (e) { console.error(e && e.stack || e); process.exit(1); });
