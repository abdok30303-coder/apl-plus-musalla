/* node tests/weather-qada-caps.test.js - weather sends 2-decimal coordinates; qada keeps at most 3 damaged-state copies (newest kept). */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
var w = fs.readFileSync(path.join(__dirname, "..", "app", "js", "weather.js"), "utf8");
assert.ok(/latitude=" \+ p\.lat\.toFixed\(2\)/.test(w) && /longitude=" \+ p\.lon\.toFixed\(2\)/.test(w) && !/toFixed\(4\)/.test(w), "weather uses 2 decimals");
var q = fs.readFileSync(path.join(__dirname, "..", "app", "js", "qada.js"), "utf8");
var m = /    var BAD_KEEP = 3;\n    function pruneBad\(\) \{[\s\S]*?\n    \}\n/.exec(q); assert.ok(m, "pruneBad found");
var store = {}, ls = { get length() { return Object.keys(store).length; }, key: function (i) { return Object.keys(store)[i] || null; }, removeItem: function (k) { delete store[k]; }, setItem: function (k, v) { store[k] = v; } };
var prune = new Function("global", "QKEY", m[0] + "return pruneBad;")({ localStorage: ls }, "apl.qada.state");
store["apl.qada.state"] = "{}"; store["apl.other"] = "1";
[100, 300, 200, 500, 400, 600].forEach(function (t) { store["apl.qada.state.bad." + t] = "x"; });
prune();
var bad = Object.keys(store).filter(function (k) { return k.indexOf(".bad.") > 0; }).sort();
assert.deepStrictEqual(bad, ["apl.qada.state.bad.400", "apl.qada.state.bad.500", "apl.qada.state.bad.600"], "the newest 3 stay: " + bad);
assert.ok(store["apl.qada.state"] && store["apl.other"], "the live state and other keys are untouched");
assert.ok(/pruneBad\(\);/.test(q) && /setItem\(QKEY \+ "\.bad\." \+ Date\.now\(\), raw\);\s*pruneBad\(\)/.test(q), "pruned right after the copy is saved");
console.log("ok   weather 2 decimals; qada keeps the newest 3 .bad copies");
