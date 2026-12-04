/* node tests/cache-and-update-stamp.test.js - (1) an empty/refused app list does not blank a Home Screen drawn from the cache;
   (2) the 24 h update-check stamp is written only after a check that reached GitHub; a failure retries in 3 h, never every start. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
var L = fs.readFileSync(path.join(__dirname, "..", "app", "js", "launcher.js"), "utf8");
assert.ok(/if \(!fresh \|\| !fresh\.length\) \{\s*\/\* keep the cached Home Screen \*\/\s*\} else if \(ids\(fresh\) !== ids\(cachedList\)\) \{/.test(L), "empty fresh list keeps the cache");
/* behaviour of the guard, run as written */
function run(fresh, cached) {
    var built = 0, ids = function (l) { return l.map(function (a) { return a.id; }).sort().join("|"); };
    if (!fresh || !fresh.length) { } else if (ids(fresh) !== ids(cached)) built++;
    return built;
}
assert.strictEqual(run([], [{ id: "a" }]), 0, "refused read: no rebuild");
assert.strictEqual(run([{ id: "b" }], [{ id: "a" }]), 1, "a real change still rebuilds");
assert.strictEqual(run([{ id: "a" }], [{ id: "a" }]), 0, "same list: nothing");
/* updater auto() */
var U = fs.readFileSync(path.join(__dirname, "..", "app", "js", "updater.js"), "utf8");
var m = /    function auto\(\) \{[\s\S]*?\n    \}\n/.exec(U); assert.ok(m, "auto found");
function mk(ok, last) {
    var store = {}; if (last !== undefined) store.k = String(last);
    var checks = 0, cb;
    var g = { localStorage: { getItem: function () { return store.k === undefined ? null : store.k; }, setItem: function (k, v) { store.k = v; } } };
    var f = new Function("global", "APL", "CHECK_KEY", "check", "toast", "tr", m[0] + "return auto;")(g, { sys: { pref: function () { return true; } } }, "k",
        function () { checks++; return { then: function (fn) { cb = fn; } }; }, function () {}, function (a) { return a; });
    return { auto: f, store: store, checks: function () { return checks; }, finish: function (r) { cb(r); } };
}
var now = Date.now(), a = mk(); a.auto();
assert.strictEqual(a.checks(), 1, "first run checks");
var prov = +a.store.k; assert.ok(now - prov > 20.9 * 3600000 && now - prov < 21.1 * 3600000, "provisional stamp is now-21h: the 24h wait is not taken yet");
a.finish({ ok: false }); assert.strictEqual(+a.store.k, prov, "a failed check leaves only the 3 h hold");
assert.ok(Date.now() - +a.store.k < 24 * 3600000 && Date.now() - +a.store.k > 20 * 3600000, "retry allowed after about 3 hours");
var a2 = mk(false, Date.now() - 2 * 3600000 - (21 * 3600000)); /* provisional written 2 h ago */
a2.auto(); assert.strictEqual(a2.checks(), 0, "inside the 3 h hold: no retry (no loop on every start)");
var a3 = mk(false, Date.now() - 3.1 * 3600000 - (21 * 3600000)); a3.auto(); assert.strictEqual(a3.checks(), 1, "after 3 h: one retry");
var b = mk(); b.auto(); b.finish({ ok: true, newer: false });
assert.ok(Date.now() - +b.store.k < 5000, "a good check stores the real time (24 h from now)");
console.log("ok   cached Home kept on an empty read; update stamp written after success, retry in 3 h on failure");
