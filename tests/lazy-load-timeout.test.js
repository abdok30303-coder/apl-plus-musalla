/* node tests/lazy-load-timeout.test.js - a script that fires neither onload nor onerror counts as failed after the timeout (audit). */
"use strict";
var fs = require("fs"), vm = require("vm"), assert = require("assert");
var src = fs.readFileSync(__dirname + "/../app/js/lazy-load.js", "utf8");
var made = [];
var doc = { body: { appendChild: function (s) { s.parentNode = doc.body; made.push(s); }, removeChild: function (s) { s.parentNode = null; } },
    createElement: function () { return {}; } };
var win = { APL: { lazyLoadTimeoutMs: 60 } }; win.window = win;
vm.runInNewContext(src, { window: win, document: doc, setTimeout: setTimeout, clearTimeout: clearTimeout });
var APL = win.APL;
var res = [];
APL.lazyLoad("js/stuck.js", function (ok) { res.push(["a", ok]); });
APL.lazyLoad("js/stuck.js", function (ok) { res.push(["b", ok]); });   /* a second waiter on the same load */
setTimeout(function () {
    assert.deepStrictEqual(res, [["a", false], ["b", false]], "both waiters hear the failure: " + JSON.stringify(res));
    assert.strictEqual(made[0].parentNode, null, "the stuck <script> is removed");
    /* a late onload after the timeout does nothing (no second callback, not marked done) */
    made[0].onload();
    assert.strictEqual(res.length, 2, "a late onload is ignored");
    /* a retry starts a fresh load and a normal onload still works */
    var ok2 = null;
    APL.lazyLoad("js/stuck.js", function (ok) { ok2 = ok; });
    assert.strictEqual(made.length, 2, "a retry creates a new script");
    made[1].onload();
    assert.strictEqual(ok2, true, "a normal load still succeeds");
    var again = null; APL.lazyLoad("js/stuck.js", function (ok) { again = ok; });
    assert.strictEqual(again, true, "and it is remembered as loaded");
    /* onerror stays immediate */
    var err = null; APL.lazyLoad("js/bad.js", function (ok) { err = ok; });
    made[2].onerror();
    assert.strictEqual(err, false, "onerror fails at once");
    console.log("ok   lazy-load: timeout = failure for every waiter, late onload ignored, retry and normal load unchanged");
    process.exit(0);
}, 200);
