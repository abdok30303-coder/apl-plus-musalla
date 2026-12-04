/* node tests/backup-restore-verify.test.js - a restore is "done" only when it reads back (audit item 4).
   Boots the real backup.js on a fake localStorage that can fail a write, or accept it and keep the old value. */
"use strict";
var fs = require("fs"), vm = require("vm"), assert = require("assert");
var src = fs.readFileSync(__dirname + "/../app/js/backup.js", "utf8");
function boot(initial, hooks) {
    var store = {}, n = 0;
    Object.keys(initial || {}).forEach(function (k) { store[k] = initial[k]; });
    var APL = { lang: "ar", t: function (x) { return x; }, digits: String, toast: function () {}, alert: function () {},
        sys: { version: "8.9.108", pref: function () { return null; }, onPref: function () {}, setPref: function () {},
            profiles: { list: function () { return []; } }, product: function () { return { model: "TV" }; } } };
    var ls = {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
        setItem: function (k, v) { n++; if (hooks && hooks.set) { var r = hooks.set(k, v, n, store); if (r === "skip") return; } store[k] = String(v); },
        removeItem: function (k) { delete store[k]; },
        key: function (i) { return Object.keys(store)[i] || null; },
        get length() { return Object.keys(store).length; }
    };
    var g = { APL: APL, localStorage: ls, setTimeout: function () {}, location: { reload: function () {} } };
    g.window = g;
    vm.runInNewContext(src, { window: g, localStorage: ls, setTimeout: function () {}, JSON: JSON, Object: Object, Array: Array, String: String, Number: Number,
        Date: Date, Math: Math, RegExp: RegExp, Error: Error, console: console, encodeURIComponent: encodeURIComponent, unescape: unescape, btoa: function (s) { return s; } });
    return { B: APL.backup, store: store };
}
var today = { "apl.a": "old-a", "apl.b": "old-b", "apl.tasks.list": "[1]" };
var pack = { data: { "apl.a": "new-a", "apl.b": "new-b", "apl.c": "new-c" } };

/* 1. a write the TV accepts but does not keep: the read-back catches it, everything is put back */
var t1 = boot(today, { set: function (k, v) { if (k === "apl.b") return "skip"; } });
var r1 = t1.B._apply(pack);
assert.strictEqual(r1.ok, false, "a silently dropped write is a failure");
assert.strictEqual(r1.reason, "storage");
assert.strictEqual(t1.store["apl.a"], "old-a", "the key written before the failure is put back");
assert.ok(!("apl.c" in t1.store), "a key that did not exist before is removed again");
assert.strictEqual(t1.store["apl.tasks.list"], "[1]", "untouched data stays");
console.log("ok   a write that does not read back fails and the earlier writes are rolled back");

/* 2. the safety copy cannot be saved: nothing is touched */
var t2 = boot(today, { set: function (k) { if (k.indexOf("apl.backups") === 0 || k.indexOf("apl.backup") === 0) throw new Error("QuotaExceededError"); } });
var r2 = t2.B._apply(pack);
assert.strictEqual(r2.ok, false); assert.strictEqual(r2.reason, "nosafety", "no safety copy, no restore (got " + JSON.stringify(r2) + ")");
assert.strictEqual(t2.store["apl.a"], "old-a"); assert.ok(!("apl.c" in t2.store), "nothing was written");
console.log("ok   no safety copy: the restore refuses and writes nothing");

/* 3. the normal case still reports success and counts what it wrote */
var t3 = boot(today);
var r3 = t3.B._apply(pack);
assert.strictEqual(r3.ok, true); assert.strictEqual(r3.wrote, 3); assert.strictEqual(r3.failed, 0);
assert.strictEqual(t3.store["apl.a"], "new-a"); assert.strictEqual(t3.store["apl.c"], "new-c");
console.log("ok   a clean restore writes, verifies and reports 3 keys");
