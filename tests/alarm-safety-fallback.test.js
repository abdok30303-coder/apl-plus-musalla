/* node tests/alarm-safety-fallback.test.js - v8.9.376
   Design (main, 30 Dec): the system alarms are a safety net only while the bridge is not proven answering, and they are
   cleared in the same pass the bridge answers - they open the launcher, which is the one thing the owner does not want.
   What this test holds:
     1. A bridge that answers now ("daemon") clears every alarm in that same pass and registers none.
     2. A bridge that says nothing ("unknown") does not clear them: the safety net stays.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");
var a = src.indexOf("/* ============================================================\n       v8.9.121: the prayer alert");
var b = src.indexOf("/* v8.9.121: end of the alarm path */");
var code = src.slice(a, b) + "\nthis.alarmSync = alarmSync; this.alarmDiag = diag; this.alarmList = alarmList;";

function world(opts) {
    var added = [], removed = [], removedAll = 0;
    var ctx = {
        Promise: Promise, Date: Date, Number: Number, String: String, Array: Array, JSON: JSON, Object: Object,
        setTimeout: function () { return 0; }, FILES: { fajr: "salah", dhuhr: "dhuhr", asr: "asr", maghrib: "maghrib", isha: "isha" },
        play: function () {},
        APL: { prayer: { list: function () { return opts.list || []; }, upcoming: function () { return opts.list || []; } },
               bgAudio: { available: function () { return Promise.resolve(opts.up === true); },
                          availableProbe: function () { return Promise.resolve(opts.probe || { ok: false, definite: false }); } } },
        sys: { pref: function () { return undefined; } },
        tizen: {
            application: { getCurrentApplication: function () { return { appInfo: { id: "APL0001.SalahLauncher" } }; } },
            AlarmAbsolute: function (d) { this.date = d; },
            ApplicationControl: function (op, uri, cat, extra, data) { this.data = data || []; },
            ApplicationControlData: function (k, v) { this.key = k; this.value = v; },
            alarm: {
                add: function (alarm, id, ac) { added.push(id || "unnamed"); return "new-" + added.length; },
                remove: function (id) { removed.push(String(id)); },
                removeAll: function () { removedAll++; removed.push("ALL"); },
                getAll: function () { return [{ id: "week-1", getAppControl: function () { return { data: [{ key: "apl_alert", value: ["isha"] }] }; },
                                                date: new Date(Date.now() + 3600000) }]; }
            },
            power: { request: function () {} }, tvaudiocontrol: { getMute: function () { return false; }, setMute: function () {} }
        }
    };
    ctx.global = ctx;
    var m = {};
    ctx.localStorage = { getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
                         setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } };
    vm.runInNewContext(code, ctx);
    return { ctx: ctx, added: added, removed: removed, store: m, allRemoved: function () { return removedAll; } };
}

/* 1. the bridge answers: the safety net goes in the same pass, and nothing is registered */
var w = world({ list: [{ key: "isha", at: new Date(Date.now() + 3600000) }], probe: { ok: true, definite: true } });
w.store["apl.alarmIds"] = JSON.stringify([{ id: "week-1", at: 1, key: "isha" }]);
/* the daemon's own schedule has to reach a day ahead for its route to count: that is what "proven" means */
w.store["apl.daemonScheduleUntil"] = String(Date.now() + 3 * 24 * 3600000);
w.ctx.alarmSync().then(function (n) {
    assert.strictEqual(n, 0, "nothing registered when the bridge answers: " + n);
    assert.ok(w.removed.length > 0 || w.allRemoved() > 0, "the alarms were cleared in that pass: " + JSON.stringify(w.removed));
    assert.strictEqual(w.added.length, 0, "and none was added: " + JSON.stringify(w.added));

    /* 2. the bridge says nothing: the safety net is not taken away */
    var w2 = world({ list: [{ key: "isha", at: new Date(Date.now() + 3600000) }], probe: { ok: false, definite: false } });
    w2.store["apl.alarmIds"] = JSON.stringify([{ id: "week-1", at: 1, key: "isha" }]);
    return w2.ctx.alarmSync().then(function () {
        /* the wait comes first (4 tries or three minutes), and what matters here is that nothing was taken away */
        assert.strictEqual(w2.removed.length, 0, "with no answer nothing is cleared: " + JSON.stringify(w2.removed));
        assert.strictEqual(w2.allRemoved(), 0, "and removeAll is not called either");
        console.log("alarm-safety-fallback: ok");
    });
}).catch(function (e) { console.error(e && e.stack || e); process.exit(1); });
