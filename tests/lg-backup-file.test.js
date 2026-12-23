/* node tests/lg-backup-file.test.js - the backup file cards on an LG screen.
   backup.js keeps snapshots on the screen itself and, on Samsung, also writes a .json file into
   /opt/usr/home/owner/APL/backups through Vetro's root. webOS has no root, so on LG that file route cannot work: the
   two cards must say so and must not call the Vetro bridge at all, while the snapshots on the screen keep working.
   This runs the real backup.js with a fake storage and a fake bridge on both platforms. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "backup.js"), "utf8");

function run(opts) {
    var store = {}, execs = [], toasts = [], timers = [];
    var g = {
        IS_WEBOS: !!opts.webos,
        setTimeout: function (fn, ms) { timers.push({ fn: fn, ms: ms }); return timers.length; },
        clearTimeout: function () {},
        console: console,
        document: { createElement: function () { return { click: function () {} }; }, body: { appendChild: function () {}, removeChild: function () {} }, addEventListener: function () {} },
        localStorage: {
            get length() { return Object.keys(store).length; },
            key: function (i) { return Object.keys(store)[i]; },
            getItem: function (k) { return k in store ? store[k] : null; },
            setItem: function (k, v) { store[k] = String(v); },
            removeItem: function (k) { delete store[k]; }
        },
        URL: { createObjectURL: function () { return "blob:x"; }, revokeObjectURL: function () {} },
        Blob: function () {}
    };
    g.APL = {
        t: function (s) { return s; },
        tx: function (s) { return s; },
        toast: function (m) { toasts.push(m); },
        digits: function (n) { return String(n); },
        sys: {
            PREVIEW: !!opts.preview,
            exec: function (cmd) { execs.push(cmd); return Promise.resolve({ output: "apl-backup-1.json" }); },
            pref: function () { return undefined; },
            product: function () { return { model: "x" }; },
            version: function () { return "8.9.206"; },
            profiles: { current: function () { return "main"; }, list: function () { return []; } }
        }
    };
    g.window = g;
    vm.createContext(g);
    vm.runInContext(SRC, g);
    return { g: g, api: g.APL.backup, execs: execs, toasts: toasts, store: store };
}

/* ---- 1. an LG screen: the file export refuses with an LG message and never touches the bridge ---- */
var lg = run({ webos: true });
assert.ok(lg.api, "backup.js loaded");
lg.api.exportToFile().then(function () {
    assert.fail("the file export must not report success on LG");
}, function (e) {
    assert.ok(/LG|Vetro/.test(e.message), "the message names the platform limit: " + e.message);
    assert.ok(/saved on this screen/i.test(e.message), "and says the backup was still saved: " + e.message);
    assert.strictEqual(lg.execs.length, 0, "the Vetro bridge is never called on LG");
    /* the snapshot really is on the screen */
    var list = lg.api.list();
    assert.ok(list.length >= 1, "a snapshot was kept on the screen");

    /* the import side answers empty / refuses without a bridge call */
    return lg.api.filesOnScreen().then(function (files) {
        assert.strictEqual(files.length, 0, "no files are listed on LG");
        return lg.api.importLatest().then(function () {
            assert.fail("importLatest must not succeed on LG");
        }, function (e2) {
            assert.ok(/LG|Vetro/.test(e2.message), "the import message names the limit: " + e2.message);
            assert.strictEqual(lg.execs.length, 0, "still no bridge call on LG");
            console.log("lg-backup-file: ok");
        });
    });
}).catch(function (e) { console.error(e); process.exit(1); });

/* ---- 2. a Samsung screen: the file route is untouched ---- */
var sam = run({ webos: false });
sam.api.exportToFile().then(function (r) {
    assert.ok(sam.execs.length >= 1, "Samsung still writes the file through the bridge");
    assert.ok(/base64 -d/.test(sam.execs[0]), "through the same shell route");
    assert.ok(r && r.path && /\.json$/.test(r.path), "and reports the file path");
}, function (e) {
    console.error("Samsung export failed:", e.message); process.exit(1);
});
