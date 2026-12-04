/* node tests/switcher-refused.test.js - the open-apps button says so when Tizen refuses the list, and changes nothing else. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "switcher.js"), "utf8");
function mk(rejects, list) {
    var toasts = [], pushed = 0, doc = { createElement: function () { var e = { className: "", children: [], classList: { add: function () {}, remove: function () {} }, appendChild: function (c) { e.children.push(c); return c; }, addEventListener: function () {}, set innerHTML(v) {}, style: {} }; return e; }, body: { appendChild: function () {} } };
    var APL = { t: function (s) { return s; }, toast: function (m, ok) { toasts.push([m, ok]); }, allApps: function () { return list || []; }, pushNav: function () { pushed++; }, popNav: function () {}, Nav: function () { this.setTiles = function () {}; this.focus = function () {}; this.tiles = []; },
        sys: { pref: function () { return []; }, runningApps: function () { return rejects ? Promise.reject(new Error("unavailable")) : Promise.resolve([]); } } };
    var g = { APL: APL, document: doc }; g.window = g;
    new Function("window", "document", src)(g, doc);
    return { sw: APL.switcher, toasts: toasts, pushed: function () { return pushed; } };
}
var a = mk(true);
a.sw.open().then(function () {
    assert.strictEqual(a.toasts.length, 1, "one message when the list is refused");
    assert.ok(/Can't read the open apps/.test(a.toasts[0][0]) && a.toasts[0][1] === false, "short and says to try again");
    assert.strictEqual(a.pushed(), 0, "nothing opened or pushed: focus stays where it was");
    var b = mk(false); return b.sw.open().then(function () { assert.deepStrictEqual(b.toasts, [["No open apps", true]], "the normal empty case is unchanged"); });
}).then(function () { console.log("ok   open apps: a refused list shows a message; the normal behaviour is unchanged"); }, function (e) { console.error(e); process.exit(1); });
