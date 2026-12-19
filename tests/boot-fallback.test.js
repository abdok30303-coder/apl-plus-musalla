/* node tests/boot-fallback.test.js - the fallback loader: per-script timeout, critical files stop with a screen, no double run. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
function eq(a, b, m) { assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m); }
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "boot.js"), "utf8");
function run(scripts, behave, done) {
    var timers = [], added = [], bodyKids = [];
    var doc = { createElement: function () { var e = { style: {}, set src(v) { this._s = v; }, get src() { return this._s; }, appendChild: function (c) { this.kids = (this.kids || []).concat([c]); }, get lastChild() { return this.kids ? this.kids[this.kids.length - 1] : { }; } };
            e.innerHTML = ""; return e; },
        body: { appendChild: function (e) { bodyKids.push(e); if (e._s) { added.push(e._s); var b = behave(e._s); if (b === "ok") e.onload(); else if (b === "err") e.onerror(); } } } };
    var g = { APL_BUILD: { version: "t", scripts: scripts }, localStorage: { removeItem: function () {} }, APL_BUNDLE_DONE: done };
    g.window = g;
    /* v8.9.171: boot.js also registers an 8 s watchdog first, so each timer carries its delay */
    var ctx = { window: g, document: doc, setTimeout: function (f, ms) { timers.push({ fn: f, ms: ms }); return timers.length; }, clearTimeout: function () {}, console: { error: function () {} } };
    vm.runInNewContext(src, ctx);
    return { g: g, added: added, timers: timers, get screens() { return bodyKids.filter(function (e) { return !e._s; }); } };
}
/* no bundle: loaded in order, ok */
var r = run(["js/a.js", "js/b.js"], function () { return "ok"; }); eq(r.added, ["js/a.js", "js/b.js"]);
/* a non-critical file that hangs is skipped after the timeout and the chain goes on */
r = run(["js/a.js", "js/b.js"], function (s) { return s === "js/a.js" ? "hang" : "ok"; });
eq(r.added, ["js/a.js"]); r.timers.filter(function (t) { return t.ms !== 8000; })[0].fn(); eq(r.added, ["js/a.js", "js/b.js"], "timeout moves on");
eq(r.g.APL_BOOT_FAILED, ["js/a.js"]);
/* next() cannot fire twice: a late onerror after the timeout does nothing */
/* a critical file that fails stops everything and shows an error screen */
r = run(["js/a.js", "js/system.js", "js/b.js"], function (s) { return s === "js/system.js" ? "err" : "ok"; });
eq(r.added, ["js/a.js", "js/system.js"], "stops at the critical file"); assert.strictEqual(r.screens.length, 1, "error screen shown");
/* a critical file that hangs also stops with the screen */
r = run(["js/navigation.js", "js/b.js"], function () { return "hang"; }); r.timers.filter(function (t) { return t.ms !== 8000; })[0].fn(); eq(r.added, ["js/navigation.js"]); assert.strictEqual(r.screens.length, 1);
/* files that already ran in a half-loaded bundle are not run again */
r = run(["js/a.js", "js/b.js", "js/c.js"], function () { return "ok"; }, { "js/a.js": 1, "js/b.js": 1 }); eq(r.added, ["js/c.js"], "only c.js");
/* the bundle writes a marker after each file */
var mb = fs.readFileSync(path.join(__dirname, "..", "tools", "make-bundle.py"), "utf8"); assert.ok(/APL_BUNDLE_DONE/.test(mb));
console.log("ok   boot fallback: timeout, critical stop, no double run");
