/* node tests/alarm-list-unnamed.test.js - v8.9.375 (review round 2, رعد)
   A list this app cannot name is not an empty list. Tizen's getAll() is read by id everywhere here - the record, the
   removal, the retry - so a non-empty list whose entries carry no id at all used to read as "nothing there": the record
   was deleted, the app forgot what to remove, and an alarm left on the screen kept opening the launcher at its prayer
   time. That is the owner's symptom, so this is fixed rather than deferred.
   What this test holds, running the real alarm block:
     1. A non-empty list with no ids is unknown, and it says how many entries it could not name.
     2. clearAlarms keeps the record, marked unverified, instead of deleting it.
     3. The next pass, on a list that does name the id, removes it and clears the record - the retry works.
     4. An empty list is still a definite answer, and the record is cleared.
     5. An entry that HAS a system id but is not one of ours is still not "unnamed": the older test's case is untouched.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");
var a = src.indexOf("/* ============================================================\n       v8.9.121: the prayer alert");
var b = src.indexOf("/* v8.9.121: end of the alarm path */");
assert.ok(a > 0 && b > a, "the alarm block is where the test expects it");
var code = src.slice(a, b) +
    "\nthis.clearAlarms = clearAlarms; this.alertsState = alertsState; this.alarmList = alarmList;";

function store() {
    var m = {};
    return { getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
             setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; }, all: m };
}
function world(opts) {
    opts = opts || {};
    var removed = [], diags = [];
    var ac = { data: [{ key: "apl_alert", value: ["isha"] }] };
    var ctx = {
        Promise: Promise, Date: Date, Number: Number, String: String, Array: Array, JSON: JSON, Object: Object,
        setTimeout: function () { return 0; }, FILES: { fajr: "salah", isha: "isha" },
        play: function () {}, APL: { prayer: {} }, sys: { pref: function () { return undefined; } },
        diag: function (p) { if (p) diags.push(p); return diags[diags.length - 1] || {}; },
        tizen: {
            application: { getCurrentApplication: function () { return { appInfo: { id: "APL0001.SalahLauncher" } }; } },
            AlarmAbsolute: function () {}, ApplicationControl: function () {}, ApplicationControlData: function () {},
            alarm: {
                add: function () { return "new"; },
                remove: function (id) { if (opts.refuse) throw new Error("refused"); removed.push(id); },
                removeAll: function () {},
                /* the real store drops an alarm when remove() succeeds, which is what lets a pass confirm a removal */
                getAll: function () {
                    return (opts.list ? opts.list() : []).filter(function (a) {
                        return !(a && a.id !== undefined && a.id !== null && removed.indexOf(String(a.id)) !== -1);
                    });
                }
            },
            power: { request: function () {} }, tvaudiocontrol: { getMute: function () { return false; }, setMute: function () {} }
        }
    };
    ctx.global = ctx; ctx.localStorage = store();
    vm.runInNewContext(code, ctx);
    return { ctx: ctx, removed: removed, diags: diags };
}
var marked = function () { return { getAppControl: function () { return { data: [{ key: "apl_alert", value: ["isha"] }] }; } }; };

/* 1. a non-empty list with no ids is unknown, and it counts what it could not name */
(function () {
    var w = world({ list: function () { return [{}, marked()]; } });
    var st = w.ctx.alertsState(w.ctx.tizen.alarm, []);
    assert.strictEqual(st.known, false, "a list with no ids is not an answer: " + JSON.stringify(st));
    assert.strictEqual(st.unnamed, 2, "both entries are counted as unnamed: " + st.unnamed);
    assert.strictEqual(st.empty, false, "and the list is not called empty");
    assert.strictEqual(st.why, "the list has no ids", "and it says why");
})();

/* 2. the record survives, marked unverified */
(function () {
    var w = world({ list: function () { return [{}, marked()]; } });
    w.ctx.localStorage.setItem("apl.alarmIds", JSON.stringify([{ id: "old-1", at: 1, key: "isha" }]));
    w.ctx.clearAlarms();
    var rec = JSON.parse(w.ctx.localStorage.getItem("apl.alarmIds") || "null");
    assert.ok(rec && rec.length === 1, "the record is kept, not deleted: " + JSON.stringify(rec));
    assert.strictEqual(rec[0].id, "old-1", "with the id it can try again");
    assert.strictEqual(rec[0].unverified, true, "marked unverified, the same as a screen with no getAll()");
    /* the block carries its own diag(), which writes to the app's storage */
    var d = JSON.parse(w.ctx.localStorage.getItem("apl.alarmDiag") || "null") || {};
    assert.ok(d.alarms && d.alarms.still === "unknown", "and the diagnostic says the state is unknown: " + JSON.stringify(d.alarms));
    assert.strictEqual(d.alarms.unnamed, 2, "with the number it could not name");
})();

/* 3. the next pass, on a list that names the id, removes it and clears the record */
(function () {
    var named = [{ id: "old-1", getAppControl: function () { return { data: [{ key: "apl_alert", value: ["isha"] }] }; } }];
    var w = world({ list: function () { return named; } });
    w.ctx.localStorage.setItem("apl.alarmIds", JSON.stringify([{ id: "old-1", at: 1, key: "isha" }]));
    w.ctx.clearAlarms();
    assert.ok(w.removed.indexOf("old-1") !== -1, "the id kept from the unnamed pass is removed: " + JSON.stringify(w.removed));
    assert.strictEqual(w.ctx.localStorage.getItem("apl.alarmIds"), null, "and only then is the record cleared");
})();

/* 4. an empty list is still a definite answer */
(function () {
    var w = world({ list: function () { return []; } });
    var st = w.ctx.alertsState(w.ctx.tizen.alarm, []);
    assert.strictEqual(st.known, true, "an empty list is an answer");
    assert.strictEqual(st.empty, true, "and it is empty");
    assert.strictEqual(st.unnamed, 0, "with nothing unnamed");
    w.ctx.localStorage.setItem("apl.alarmIds", JSON.stringify([{ id: "old-1", at: 1, key: "isha" }]));
    w.ctx.clearAlarms();
    assert.strictEqual(w.ctx.localStorage.getItem("apl.alarmIds"), null, "the record is cleared on a real empty list");
})();

/* 5. an entry with a system id that is not ours is not "unnamed" */
(function () {
    var w = world({ list: function () { return [{ id: "system-9" }]; } });
    var st = w.ctx.alertsState(w.ctx.tizen.alarm, []);
    assert.strictEqual(st.known, true, "an id we do not recognise is still a name: " + JSON.stringify(st));
    assert.strictEqual(st.unnamed, 0, "so nothing is unnamed");
    assert.deepStrictEqual(Object.keys(st.ids), ["system-9"], "and the id is in the list");
})();

console.log("alarm-list-unnamed: ok");
