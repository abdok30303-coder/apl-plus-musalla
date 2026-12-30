/* node tests/alarm-add-unnamed.test.js - v8.9.376
   Owner's readiness screen, 30 Dec 2026: "no alarm id" in the errors, and "the alarm count came back after it was zero".
   alarmSyncSystem threw when A.add() accepted an alarm but named none, a throw counts as a failed add, and a failed add
   skips the sweep - so the old alarms stayed and every pass added more. Review (رعد, 30 Dec): an empty id must not be
   read as a success, and the week must not keep a gap. What this test holds:
     1. An add that comes back unnamed and is not on the screen is a gap, not a success: it is not counted, and it is
        not a failure either.
     2. The sweep still runs, so the alarm the record knows about is removed.
     3. An unnamed add the screen does list gives its id back: the prayer is in place and counted.
     4. The gap is retried once, and a third pass does not add it again (no second alarm on one prayer).
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");
var a = src.indexOf("/* ============================================================\n       v8.9.121: the prayer alert");
var b = src.indexOf("/* v8.9.121: end of the alarm path */");
var code = src.slice(a, b) + "\nthis.alarmSync = alarmSync; this.alarmSyncSystem = alarmSyncSystem; this.alarmDiag = diag; this.alarmList = alarmList;";

function world(opts) {
    var added = [], removed = [], live = [];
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
                add: function (alarm, id, ac) {
                    added.push({ alarm: alarm, ac: ac });
                    /* the alarm the platform accepted without naming it is on the screen; whether the list shows it is
                       what these tests vary */
                    live.push({ id: "new-" + added.length, alarm: alarm, ac: ac });
                    return undefined;
                },
                remove: function (id) { removed.push(String(id)); },
                getAll: function () {
                    var base = [{ id: "old-1", getAppControl: function () { return { data: [{ key: "apl_alert", value: ["isha"] }] }; } }]
                        .filter(function (x) { return removed.indexOf(x.id) === -1; });
                    return base.concat((opts.listable ? live : []).filter(function (x) { return removed.indexOf(x.id) === -1; }).map(function (x) {
                        return { id: x.id, date: x.alarm.date, getAppControl: function () { return x.ac; }, getDate: function () { return x.alarm.date; } };
                    }));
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
    return { ctx: ctx, added: added, removed: removed, store: m, opts: opts };
}
var at = function (mins) { return new Date(Date.now() + mins * 60000); };
function seed(w) { w.ctx.localStorage.setItem("apl.alarmIds", JSON.stringify([{ id: "old-1", at: 1, key: "isha" }])); }
function diagOf(w) { return JSON.parse(w.store["apl.alarmDiag"] || "null") || {}; }

/* 1 + 2: the platform names nothing and the screen does not list it - a gap, and the sweep still runs */
var w = world({ list: [{ key: "isha", at: at(60) }] });
seed(w);
w.ctx.alarmSyncSystem().then(function (n) {
    assert.ok(w.added.length >= 1, "the alarm was handed to the platform: " + w.added.length);
    assert.ok(w.removed.indexOf("old-1") !== -1, "and the sweep still ran: the old alarm was removed, not kept by a throw");
    var d = diagOf(w);
    assert.strictEqual(d.unnamed, 1, "the unnamed add is counted: " + JSON.stringify(d));
    assert.strictEqual(d.gap, 1, "and it is a gap, not a success: " + JSON.stringify(d));
    assert.strictEqual(d.recovered, 0, "nothing was read back from the screen");
    assert.strictEqual(d.failed, 0, "and it is not a failure either");
    assert.strictEqual(n, 0, "the sync does not report an unnamed gap as something in place: " + n);
    assert.ok(/unnamed/.test(d.error), "the screen says what happened: " + d.error);

    /* 4: it is retried once, and a third pass does not add it again */
    return w.ctx.alarmSyncSystem();
}).then(function () {
    var adds = w.added.length;
    return w.ctx.alarmSyncSystem().then(function () {
        assert.ok(w.added.length <= 2, "one prayer is not added a third time: " + w.added.length);
        assert.ok(adds >= 1, "the gap was retried: " + adds);
        var d = diagOf(w);
        assert.strictEqual(d.assumed, 0, "with nothing on the screen it is not taken as in place: " + JSON.stringify(d));
        assert.ok(d.gap >= 1, "it is a gap, and the next pass tries again: " + JSON.stringify(d));

        /* 3: the same unnamed add, but this time the screen lists it - the id comes back and it counts */
        var w2 = world({ list: [{ key: "isha", at: at(60) }], listable: true });
        seed(w2);
        return w2.ctx.alarmSyncSystem().then(function (n2) {
            var d2 = diagOf(w2);
            assert.strictEqual(d2.recovered, 1, "the id was read back from the screen: " + JSON.stringify(d2));
            assert.strictEqual(d2.gap, 0, "and there is no gap");
            assert.strictEqual(n2, 1, "the prayer is in place and counted: " + n2);
            var rec = JSON.parse(w2.store["apl.alarmIds"] || "[]");
            assert.ok(rec.some(function (e) { return /^new-/.test(e.id); }), "the record carries the id the screen gave: " + JSON.stringify(rec));
            /* 5. the pass after two unnamed tries is a gap, not a dead end: it is reported and the next pass adds
               again, instead of the prayer waiting half an hour for the counter to clear (review, رعد). */
            var w3 = world({ list: [{ key: "isha", at: at(60) }] });
            seed(w3);
            return w3.ctx.alarmSyncSystem().then(function () {
                return w3.ctx.alarmSyncSystem();
            }).then(function () {
                var afterTwo = w3.added.length;
                return w3.ctx.alarmSyncSystem().then(function () {
                    var d3 = diagOf(w3);
                    assert.strictEqual(w3.added.length, afterTwo, "the third pass does not add a third time: " + w3.added.length);
                    assert.ok(d3.gap >= 1, "it is a gap, reported: " + JSON.stringify(d3));
                    assert.strictEqual(d3.assumed, 0, "and not taken as in place: " + JSON.stringify(d3));
                    return w3.ctx.alarmSyncSystem().then(function () {
                        assert.ok(w3.added.length > afterTwo, "the next pass tries again: " + w3.added.length);
                        console.log("alarm-add-unnamed: ok");
                    });
                });
            });
        });
    });
}).catch(function (e) { console.error(e && e.stack || e); process.exit(1); });
