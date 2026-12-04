/* node tests/track-corrupt-cap.test.js - track-store keeps at most 3 damaged copies; the one just saved stays. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "track-store.js"), "utf8");
var store = {}, ls = { get length() { return Object.keys(store).length; }, key: function (i) { return Object.keys(store)[i] || null; }, removeItem: function (k) { delete store[k]; }, setItem: function (k, v) { store[k] = String(v); }, getItem: function (k) { return k in store ? store[k] : null; } };
var g = { APL: { trackStore: {}, today: function () { return "2026-12-04"; } }, localStorage: ls }; g.window = g;
vm.runInNewContext(src, { window: g, Date: Date, console: console });
store["apl.track.v2"] = "{broken"; store["apl.other"] = "1";
[100, 300, 200, 500, 400].forEach(function (t) { store["apl.track.corrupt." + t] = "x"; });
g.APL.trackStore.view();
var keys = Object.keys(store).filter(function (k) { return k.indexOf("apl.track.corrupt.") === 0; }).sort();
assert.strictEqual(keys.length, 3, "3 copies: " + keys);
assert.ok(keys.indexOf(g.APL.trackStore.recovered) >= 0, "the copy just saved stays");
assert.ok(!store["apl.track.corrupt.100"] && !store["apl.track.corrupt.200"], "oldest removed");
assert.ok(store["apl.other"] && store["apl.track.v2"], "other keys and the rebuilt record untouched");
console.log("ok   track corrupt copies capped at 3");
