/* node tests/alarm-remove-untrusted.test.js - v8.9.374
   An alarm the TV refused to remove, and the record that forgot it.
   What this test holds:
     1. When A.remove throws, the id stays in the record, marked failed, and is counted in the diagnostic - so a later
        sync and clearAlarms can still find it.
     2. When A.remove succeeds silently but the alarm is still listed, it is kept too: a silent refusal is measured,
        not assumed.
     3. When the removal really works, the id leaves the record as before.
     4. The count is visible: removeFailed is in apl.alarmDiag.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");
var a = src.indexOf("/* ============================================================\n       v8.9.121: the prayer alert");
var b = src.indexOf("/* v8.9.121: end of the alarm path */");
assert.ok(a > 0 && b > a, "alarm block found");
var code = src.slice(a, b) + "\nthis.alarmSync = alarmSync; this.alarmState = alarmState; this.clearAlarms = clearAlarms;";

function store() {
    var m = {};
    return { getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
             setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } };
}
/* removeMode: "ok" | "throw" | "silent" (no throw, but the alarm stays listed) */
function world(opts) {
    opts = opts || {};
    var added = [], removed = [];
    var ctx = {
        Promise: Promise, Date: Date, Number: Number, String: String, Array: Array, JSON: JSON,
        setTimeout: function () { return 0; },
        FILES: { fajr: "salah", dhuhr: "dhuhr", asr: "asr", maghrib: "maghrib", isha: "isha" },
        play: function () {},
        APL: { prayer: { list: function () { return opts.list || []; } } },
        sys: { pref: function () { return undefined; } }
    };
    ctx.global = ctx;
    ctx.localStorage = store();
    ctx.tizen = {
        application: { getCurrentApplication: function () { return { appInfo: { id: "APL0001.SalahLauncher" } }; } },
        AlarmAbsolute: function (d) { this.date = d; },
        ApplicationControl: function (op, uri, cat, extra, data) { this.data = data || []; },
        ApplicationControlData: function (k, v) { this.key = k; this.value = v; },
        alarm: {
            add: function (alarm, id, ac) { added.push({ alarm: alarm, ac: ac }); return "new-" + added.length; },
            remove: function (id) {
                if (opts.removeMode === "throw") throw new Error("Operation not permitted");
                if (opts.removeMode === "silent") return;
                removed.push(id);
            },
            /* the seeded alarm is on the screen until a removal actually takes it off */
            getAll: function () {
                return (ctx.__seeded || []).filter(function (id) { return removed.indexOf(id) === -1; })
                    .map(function (id) { return { id: id, getAppControl: function () { return { data: [{ key: "apl_alert", value: ["isha"] }] }; } }; });
            }
        }
    };
    vm.runInNewContext(code, ctx);
    return { ctx: ctx, added: added, removed: removed };
}
function at(mins) { return new Date(Date.now() + mins * 60000); }
function record(w) {
    var raw = w.ctx.localStorage.getItem("apl.alarmIds");
    return raw ? JSON.parse(raw) : [];
}
function diag(w) {
    var raw = w.ctx.localStorage.getItem("apl.alarmDiag");
    return raw ? JSON.parse(raw) : {};
}

var NOW = Date.now();
function seeded(mode) {
    var w = world({ list: [{ key: "dhuhr", at: at(60) }], removeMode: mode });
    /* a leftover alarm from an older build, on the screen and in the record, for a prayer that is not in the plan */
    w.ctx.localStorage.setItem("apl.alarmIds", JSON.stringify([{ id: "old-1", at: NOW - 3600000, key: "fajr" }]));
    w.ctx.__seeded = ["old-1"];
    return w;
}

var wThrow = seeded("throw");
wThrow.ctx.alarmSync().then(function (n) {
    var rec = record(wThrow);
    var ids = rec.map(function (e) { return e.id; });
    assert.ok(n >= 1, "the week's alarms are still registered: " + n);
    assert.ok(ids.indexOf("old-1") !== -1, "an alarm the TV refused to remove stays in the record: " + JSON.stringify(rec));
    var kept = rec.filter(function (e) { return e.id === "old-1"; })[0];
    assert.strictEqual(kept.failed, true, "and it is marked as a failed removal, so the next pass knows");
    assert.strictEqual(diag(wThrow).removeFailed, 1, "and the diagnostic counts it: " + JSON.stringify(diag(wThrow)));

    /* 2. a silent refusal: remove() returns without complaint and the alarm is still listed */
    var wSilent = seeded("silent");
    return wSilent.ctx.alarmSync().then(function () {
        var ids2 = record(wSilent).map(function (e) { return e.id; });
        assert.ok(ids2.indexOf("old-1") !== -1, "an alarm still listed after remove() is kept too: " + JSON.stringify(ids2));
        assert.strictEqual(diag(wSilent).removeFailed, 1, "and counted");
    });
}).then(function () {
    /* 3. a real removal still clears it */
    var wOk = seeded("ok");
    return wOk.ctx.alarmSync().then(function () {
        var ids3 = record(wOk).map(function (e) { return e.id; });
        assert.strictEqual(ids3.indexOf("old-1"), -1, "a removal that worked takes the id out of the record: " + JSON.stringify(ids3));
        assert.deepStrictEqual(wOk.removed, ["old-1"], "and the removal was asked for");
        assert.strictEqual(diag(wOk).removeFailed || 0, 0, "nothing counted as failed");
        assert.strictEqual(diag(wOk).removedStale, 1, "one stale alarm removed");
    });
}).then(function () {
    /* 4. the source keeps the empty catch out of this path */
    assert.ok(!/if \(!used\[e\.id\]\) \{ try \{ A\.remove\(e\.id\); \} catch \(e3\) \{\} \}/.test(src),
        "the empty catch that lost the id is gone");
    assert.ok(/next\.push\(\{ id: e\.id, at: e\.at, key: e\.key, failed: true \}\)/.test(src),
        "a refused removal puts the id back in the record");
    console.log("alarm-remove-untrusted: ok");
}).catch(function (e) {
    console.error(e && e.stack || e);
    process.exit(1);
});
