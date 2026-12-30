/* node tests/alarm-add-unnamed.test.js - v8.9.376
   Owner's readiness screen, 30 Dec 2026: "no alarm id" in the errors, and "the alarm count came back after it was zero".
   alarmSyncSystem threw when A.add() accepted an alarm but named none, a throw counts as a failed add, and a failed add
   skips the sweep - so the old alarms stayed and every pass added more. What this test holds:
     1. An add that comes back without an id is counted as unnamed, not as a failure.
     2. The sweep still runs, so the alarm the record knows about is removed.
     3. The diagnostic carries the count, and the sync reports it as something in place.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");
var a = src.indexOf("/* ============================================================\n       v8.9.121: the prayer alert");
var b = src.indexOf("/* v8.9.121: end of the alarm path */");
var code = src.slice(a, b) + "\nthis.alarmSync = alarmSync; this.alarmSyncSystem = alarmSyncSystem; this.alarmDiag = diag; this.alarmList = alarmList;";

function world(opts) {
    var added = [], removed = [];
    var ctx = {
        Promise: Promise, Date: Date, Number: Number, String: String, Array: Array, JSON: JSON, Object: Object,
        setTimeout: function () { return 0; }, FILES: { fajr: "salah", dhuhr: "dhuhr", asr: "asr", maghrib: "maghrib", isha: "isha" },
        play: function () {}, APL: { prayer: { list: function () { return opts.list || []; },
                                             upcoming: function () { return opts.list || []; } },
                                     bgAudio: { available: function () { return Promise.resolve(false); },
                                                availableProbe: function () { return Promise.resolve({ ok: false, definite: true, why: "no gstreamer" }); } } },
        sys: { pref: function () { return undefined; } },
        tizen: {
            application: { getCurrentApplication: function () { return { appInfo: { id: "APL0001.SalahLauncher" } }; } },
            AlarmAbsolute: function (d) { this.date = d; },
            ApplicationControl: function (op, uri, cat, extra, data) { this.data = data || []; },
            ApplicationControlData: function (k, v) { this.key = k; this.value = v; },
            alarm: {
                /* the platform accepts the alarm and names none - the owner's "no alarm id" */
                add: function (alarm, id, ac) { added.push({ alarm: alarm, ac: ac }); return undefined; },
                remove: function (id) { removed.push(String(id)); },
                getAll: function () {
                    return [{ id: "old-1", getAppControl: function () { return { data: [{ key: "apl_alert", value: ["isha"] }] }; } }]
                        .filter(function (x) { return removed.indexOf(x.id) === -1; });
                }
            },
            power: { request: function () {} }, tvaudiocontrol: { getMute: function () { return false; }, setMute: function () {} }
        }
    };
    ctx.global = ctx;
    var m = {};
    ctx.localStorage = { getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
                         setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } };
    vm.runInNewContext(code, ctx);
    return { ctx: ctx, added: added, removed: removed, store: m };
}
var at = function (mins) { return new Date(Date.now() + mins * 60000); };

var w = world({ list: [{ key: "isha", at: at(60) }] });
w.ctx.localStorage.setItem("apl.alarmIds", JSON.stringify([{ id: "old-1", at: 1, key: "isha" }]));
w.ctx.alarmSyncSystem().then(function (n) {
    assert.ok(w.added.length >= 1, "the alarm was handed to the platform: " + w.added.length);
    assert.ok(w.removed.indexOf("old-1") !== -1, "and the sweep still ran: the old alarm was removed, not kept by a throw");
    var d = JSON.parse(w.store["apl.alarmDiag"] || "null") || {};
    var al = d.alarms || {};
    assert.strictEqual(d.added, 0, "nothing was named as added");
    assert.strictEqual(d.unnamed, w.added.length, "the unnamed adds are counted: " + JSON.stringify(d));
    assert.strictEqual(d.failed, 0, "and none of them counts as a failure");
    assert.strictEqual(d.error, "", "with no error left on the screen");
    assert.strictEqual(n, w.added.length, "the sync reports them as something in place: " + n);
    console.log("alarm-add-unnamed: ok");
}, function (e) { console.error(e && e.stack || e); process.exit(1); });
