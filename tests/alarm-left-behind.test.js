/* node tests/alarm-left-behind.test.js - v8.9.317
   clearAlarms() used to call removeAll() and then declare every alarm gone, without asking the screen
   whether it agreed. A screen whose alert route is the root daemon registers no alarms at all, so an
   alarm still firing there is one that survived a clear - and it pulls the launcher in front at the
   prayer time, which is exactly what must not happen.
   This runs the real clearAlarms out of js/prayer-alert.js against a fake alarm API:
     1. an alarm the screen kept is removed by its own id, and the record ends up empty,
     2. a screen that cannot be asked (no getAll) keeps the old behaviour,
     3. an alarm that is not ours is never touched,
     4. a screen that refuses removal keeps the alarm in the record instead of losing it,
     5. nothing left means no side effect at all. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");
var a = SRC.indexOf("/* ============================================================\n       v8.9.121: the prayer alert");
var b = SRC.indexOf("/* v8.9.121: end of the alarm path */");
assert.ok(a > 0 && b > a, "the alarm block is where the test expects it");
var code = SRC.slice(a, b) + "\n;this.clearAlarms=clearAlarms;this.alarmList=alarmList;this.isAlertAlarm=isAlertAlarm;" +
    "this.alertsState=alertsState;this.alarmSyncSystem=alarmSyncSystem;this.noteAlarmAdd=noteAlarmAdd;";

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail !== undefined ? "  ->  " + detail : "")); }
}

function store(initial) {
    var m = Object.assign({}, initial || {});
    return {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
        setItem: function (k, v) { m[k] = String(v); },
        removeItem: function (k) { delete m[k]; },
        dump: function () { return m; }
    };
}

/* A screen holding `alarms`: each { id, alert: true } - alert marks an alarm that carries apl_alert. */
function world(opts) {
    opts = opts || {};
    var alarms = (opts.alarms || []).map(function (x) { return x; });
    var removed = [], diag = [], removeAllCalls = 0, added = [];
    function fake(id, alert) {
        var o = { id: id, period: opts.period || 0 };
        if (!opts.noAppControl) {
            o.getAppControl = function () {
                return { data: alert ? [{ key: "apl_alert", value: ["dhuhr"] }] : [{ key: "something_else", value: ["x"] }] };
            };
        }
        return o;
    }
    var ctx = {
        Promise: Promise, Date: Date, Number: Number, String: String, Array: Array, JSON: JSON,
        setTimeout: function () { return 0; },
        FILES: { fajr: "f.mp3", dhuhr: "d.mp3", asr: "a.mp3", maghrib: "m.mp3", isha: "i.mp3" },
        play: function () {},
        APL: { prayer: { list: function () { return opts.list || []; } } },
        diag: function (o) { diag.push(o); }   /* the real diag() shadows this: read apl.alarmDiag instead */
    };
    ctx.global = ctx;
    ctx.localStorage = store(opts.stored ? { "apl.alarmIds": opts.stored } : {});
    var alarmApi = {
        add: function (alarm, id, ac) {
            added.push({ id: id, ac: ac });
            return "made-" + added.length;
        },
        remove: function (id) {
            removed.push(id);
            if (opts.refuseRemove) throw new Error("no");
            alarms = alarms.filter(function (x) { return x.id !== id; });
        }
    };
    if (opts.removeAll !== false) {
        alarmApi.removeAll = function () {
            removeAllCalls++;
            if (opts.removeAllWorks) alarms = [];
        };
    }
    var getAllCalls = 0;
    if (opts.getAll !== false) {
        alarmApi.getAll = function () {
            getAllCalls++;
            /* opts.getAllFailsFrom: the call number from which the screen stops answering (1-based) */
            if (opts.getAllThrows || (opts.getAllFailsFrom && getAllCalls >= opts.getAllFailsFrom)) throw new Error("no getAll");
            return alarms.map(function (x) { return fake(x.id, x.alert); });
        };
    }
    /* one tizen object: the application (our own id, and what started us) and the alarm API */
    ctx.tizen = {
        application: {
            getCurrentApplication: function () {
                return {
                    appInfo: { id: opts.appId === undefined ? "APL0001.SalahLauncher" : opts.appId },
                    getRequestedAppControl: function () { return opts.appControl ? { appControl: opts.appControl } : null; }
                };
            }
        },
        alarm: alarmApi,
        AlarmAbsolute: function (d) { this.date = d; },
        ApplicationControl: function (op, uri, cat, extra, data) { this.operation = op; this.data = data || []; },
        ApplicationControlData: function (k, v) { this.key = k; this.value = v; }
    };
    vm.runInNewContext(code, ctx);
    function diagNow() {
        try { return JSON.parse(ctx.localStorage.getItem("apl.alarmDiag") || "{}") || {}; } catch (e) { return {}; }
    }
    return { ctx: ctx, removed: removed, added: added, diag: diag, diagNow: diagNow, alarms: function () { return alarms; }, removeAllCalls: function () { return removeAllCalls; } };
}

/* 1. removeAll exists but the screen kept the alarm: it is removed by its own id, and the record is emptied. */
var w = world({
    stored: JSON.stringify([]),
    alarms: [{ id: "old-1", alert: true }]
});
var n = w.ctx.clearAlarms();
check("an alarm the screen kept is removed by its id", w.alarms().length === 0, JSON.stringify(w.alarms()));
check("and it is counted in what was cleared", n >= 1, n);
check("the record no longer holds it", w.ctx.alarmList().length === 0, JSON.stringify(w.ctx.alarmList()));
check("the diagnosis says the screen was asked and agreed", (w.diagNow().alarms || {}).still === 0, JSON.stringify(w.diagNow()));

/* 2. no getAll at all: the old rule stands, and nothing throws. */
var w2 = world({
    stored: JSON.stringify([{ id: "old-2", at: 1, key: "asr" }]),
    alarms: [{ id: "old-2", alert: true }],
    getAll: false
});
w2.ctx.clearAlarms();
/* v8.9.321: with no list to read, removeAll() returning is not proof. The id stays, marked unverified, and
   the next pass tries it again instead of losing track of it. */
check("a screen that cannot be asked keeps the id, marked unverified", w2.ctx.alarmList().length === 1 && w2.ctx.alarmList()[0].id === "old-2" && w2.ctx.alarmList()[0].unverified === true, JSON.stringify(w2.ctx.alarmList()));

/* 3. an alarm that is not ours is never touched. */
var w3 = world({
    stored: JSON.stringify([{ id: "mine", at: 1, key: "isha" }]),
    alarms: [{ id: "mine", alert: true }, { id: "someone-else", alert: false }]
});
w3.ctx.clearAlarms();
/* v8.9.319: getAll() reads this app's own alarm store, so everything in it is ours to remove - including an
   alarm an older build registered with no id of ours and no app-control mark. That one is exactly what pulls
   the launcher in front. */
check("an alarm with no id of ours and no mark is removed too", w3.alarms().length === 0, JSON.stringify(w3.alarms()));

/* 4. the screen refuses removal: the alarm stays in the record, so a later pass still knows about it. */
var w4 = world({
    stored: JSON.stringify([{ id: "stuck", at: 1, key: "maghrib" }]),
    alarms: [{ id: "stuck", alert: true }],
    refuseRemove: true,
    removeAllWorks: false
});
w4.ctx.clearAlarms();
var kept = w4.ctx.alarmList();
check("an alarm that could not be removed is kept in the record", kept.length === 1 && kept[0].id === "stuck", JSON.stringify(kept));
check("and marked as a failed removal, with its prayer still known", kept[0].failed === true && kept[0].key === "maghrib", JSON.stringify(kept[0]));
check("and the diagnosis says one is still there", (w4.diagNow().alarms || {}).still > 0, JSON.stringify(w4.diagNow()));

/* 5. nothing left: no removal, no diagnosis, nothing written. */
var w5 = world({ stored: JSON.stringify([]), alarms: [] });
w5.ctx.clearAlarms();
check("nothing to clear means no removal at all", w5.removed.length === 0, JSON.stringify(w5.removed));
check("and no diagnosis line", !w5.diagNow().alarms, JSON.stringify(w5.diagNow()));

/* 6. removeAll that really works: still verified, and the answer is empty. */
var w6 = world({
    stored: JSON.stringify([{ id: "gone", at: 1, key: "fajr" }]),
    alarms: [{ id: "gone", alert: true }],
    removeAllWorks: true
});
w6.ctx.clearAlarms();
check("removeAll that works is verified, not assumed", w6.removeAllCalls() === 1 && w6.alarms().length === 0 && w6.ctx.alarmList().length === 0, JSON.stringify(w6.alarms()) + " " + JSON.stringify(w6.ctx.alarmList()));

/* 7. v8.9.318: a screen whose list carries no app control at all cannot be asked about our alarms.
   "unknown" must be recorded, never a silent zero. */
var w7 = world({
    stored: JSON.stringify([]),
    alarms: [{ id: "shapeless", alert: false }],
    noAppControl: true
});
w7.ctx.clearAlarms();
var d7 = w7.diagNow().alarms || {};
check("a list with no app control is still cleaned, and the shape is reported as unknown", w7.alarms().length === 0 && d7.appControl === "unknown" && d7.still === 0, JSON.stringify(d7));
check("and the ids before and after are both written down", d7.idsBefore === 1 && d7.idsAfter === 0 && d7.survived === 0, JSON.stringify(d7));
var st7 = w7.ctx.alertsState(w7.ctx.tizen.alarm);
check("the state itself says the list carries no app control", st7.known === true && st7.shape === false && st7.ours === 0, JSON.stringify(st7));

/* 8. the count was zero last time and there is one now: it was added again, not left behind. */
var w8 = world({
    stored: JSON.stringify([]),
    alarms: [{ id: "again", alert: true }]
});
w8.ctx.localStorage.setItem("apl.alarmDiag", JSON.stringify({ alarms: { still: 0 } }));
w8.ctx.clearAlarms();
check("an alarm that came back after a zero is marked as come back", (w8.diagNow().alarms || {}).cameBack === true, JSON.stringify(w8.diagNow().alarms));

/* 9. every add is written down with its time and its caller. */
var w9 = world({ stored: JSON.stringify([]), alarms: [] });
w9.ctx.noteAlarmAdd("dhuhr", "alarm-9", "alarmSyncSystem");
w9.ctx.noteAlarmAdd("isha", "alarm-10", "alarmAdd");
var adds = w9.diagNow().alarmAdds || [];
check("two adds are recorded", adds.length === 2, JSON.stringify(adds));
check("with their prayer, id, caller and time", adds[0].key === "dhuhr" && adds[0].id === "alarm-9" && adds[0].src === "alarmSyncSystem" && adds[0].at > 0, JSON.stringify(adds[0]));
check("and the list stays short", (function () { for (var i = 0; i < 30; i++) w9.ctx.noteAlarmAdd("x", "y" + i, "t"); return (w9.diagNow().alarmAdds || []).length <= 12; })(), JSON.stringify((w9.diagNow().alarmAdds || []).length));

/* 10. the periods the screen reports travel into the diagnosis. */
var w10 = world({ stored: JSON.stringify([]), alarms: [{ id: "p1", alert: true }], period: 86400000 });
w10.ctx.clearAlarms();
check("the period of an alarm is recorded", JSON.stringify((w10.diagNow().alarms || {}).periods) === "[86400000]", JSON.stringify(w10.diagNow().alarms));

/* 10b. v8.9.319: an alarm that survives the sweep is counted with the ids, and one that appears meanwhile is
   told apart from one that survived. */
var w10b = world({
    stored: JSON.stringify([{ id: "stay", at: 1, key: "fajr" }]),
    alarms: [{ id: "stay", alert: true }],
    refuseRemove: true,
    removeAllWorks: false
});
w10b.ctx.clearAlarms();
var d10b = w10b.diagNow().alarms || {};
check("a survivor is counted as the same id before and after", d10b.survived === 1 && d10b.addedMeanwhile === 0, JSON.stringify(d10b));
check("and it is kept in the record", w10b.ctx.alarmList().length === 1, JSON.stringify(w10b.ctx.alarmList()));

/* 10c. v8.9.320: the "before" picture is taken before anything is removed. Here removeAll really works, so a
   snapshot taken after it would show nothing and the comparison would be meaningless. */
var w10c = world({
    stored: JSON.stringify([{ id: "b1", at: 1, key: "dhuhr" }]),
    alarms: [{ id: "b1", alert: true }, { id: "b2", alert: true }],
    removeAllWorks: true
});
w10c.ctx.clearAlarms();
var d10c = w10c.diagNow().alarms || {};
check("the before count is the real one, taken before the clear", d10c.idsBefore === 2, JSON.stringify(d10c));
check("and after it there is nothing left", d10c.idsAfter === 0 && d10c.still === 0, JSON.stringify(d10c));

/* 10d. an id whose removal was refused stays in the record; the record is not emptied by the attempt. */
var w10d = world({
    stored: JSON.stringify([{ id: "keep1", at: 5, key: "asr" }, { id: "keep2", at: 6, key: "isha" }]),
    alarms: [{ id: "keep1", alert: true }, { id: "keep2", alert: true }],
    refuseRemove: true,
    removeAllWorks: false
});
w10d.ctx.clearAlarms();
var keptD = w10d.ctx.alarmList();
check("two refused removals leave two ids in the record", keptD.length === 2, JSON.stringify(keptD));
check("each still knows its prayer and is marked failed", keptD.every(function (e) { return e.failed === true && e.key; }), JSON.stringify(keptD));

/* 10e. v8.9.321: the whole point of this patch. getAll throws, removeAll says it is done: the record must
   not be emptied, because nothing confirmed the alarms are gone. */
var w10e = world({
    stored: JSON.stringify([{ id: "u1", at: 1, key: "fajr" }, { id: "u2", at: 2, key: "asr" }]),
    alarms: [{ id: "u1", alert: true }, { id: "u2", alert: true }],
    getAllThrows: true
});
w10e.ctx.clearAlarms();
var keptE = w10e.ctx.alarmList();
check("a screen whose list throws does not lose the record", keptE.length === 2, JSON.stringify(keptE));
check("the ids stay with their prayers, marked unverified", keptE.every(function (e) { return e.unverified === true && e.key; }), JSON.stringify(keptE));
check("and the diagnosis says the count is unknown", (w10e.diagNow().alarms || {}).still === "unknown", JSON.stringify(w10e.diagNow().alarms));

/* 10f. v8.9.322: a read that works and then fails must not leave the earlier answer standing as the last
   word. The first getAll answers with a list, the second one throws: the result is unknown, not zero. */
var w10f = world({
    stored: JSON.stringify([{ id: "f1", at: 1, key: "fajr" }]),
    alarms: [{ id: "f1", alert: true }],
    getAllFailsFrom: 2
});
w10f.ctx.clearAlarms();
var d10f = w10f.diagNow().alarms || {};
check("a read that succeeds and then throws gives unknown, not zero", d10f.still === "unknown", JSON.stringify(d10f));
check("and the diagnosis is written at all", Object.keys(d10f).length > 0, JSON.stringify(d10f));
check("and the record keeps the id, unverified", w10f.ctx.alarmList().length === 1 && w10f.ctx.alarmList()[0].unverified === true, JSON.stringify(w10f.ctx.alarmList()));

/* 10g. the same with an empty first answer: "none" once is not "none" for ever. */
var w10g = world({
    stored: JSON.stringify([{ id: "g1", at: 1, key: "asr" }]),
    alarms: [],
    getAllFailsFrom: 2
});
w10g.ctx.clearAlarms();
var d10g = w10g.diagNow().alarms || {};
check("an empty answer followed by a throw is still unknown", d10g.still === "unknown", JSON.stringify(d10g));
check("and the id is kept rather than declared gone", w10g.ctx.alarmList().length === 1 && w10g.ctx.alarmList()[0].unverified === true, JSON.stringify(w10g.ctx.alarmList()));

/* 10h. v8.9.324: zero last time and unknown now is not "it came back". The claim needs a count. */
var w10h = world({
    stored: JSON.stringify([{ id: "h1", at: 1, key: "isha" }]),
    alarms: [{ id: "h1", alert: true }],
    getAllThrows: true
});
w10h.ctx.localStorage.setItem("apl.alarmDiag", JSON.stringify({ alarms: { still: 0 } }));
w10h.ctx.clearAlarms();
var d10h = w10h.diagNow().alarms || {};
check("zero last time and unknown now is recorded as unknown, not as a new alarm", d10h.cameBack === "unknown", JSON.stringify(d10h));

/* and a real count still says it came back */
var w10i = world({ stored: JSON.stringify([]), alarms: [{ id: "i1", alert: true }] });
w10i.ctx.localStorage.setItem("apl.alarmDiag", JSON.stringify({ alarms: { still: 0 } }));
w10i.ctx.clearAlarms();
check("a real count after a zero still says it came back", (w10i.diagNow().alarms || {}).cameBack === true, JSON.stringify(w10i.diagNow().alarms));

/* 11. v8.9.318: the id is written down when the alarm is added, so the sweep never has to guess what an
   alarm object looks like. */
var w11 = world({
    stored: JSON.stringify([]),
    alarms: [],
    list: [{ key: "dhuhr", at: Date.now() + 3600000 }, { key: "asr", at: Date.now() + 7200000 }]
});
w11.ctx.alarmSyncSystem().then(function (made) {
    var kept = w11.ctx.alarmList();
    check("every alarm added leaves its id in the record", made === 2 && kept.length === 2, made + " " + JSON.stringify(kept));
    check("with the prayer it belongs to and its time", kept[0].key === "dhuhr" && kept[0].at > Date.now(), JSON.stringify(kept[0]));
    check("and the add is written down with its caller", (w11.diagNow().alarmAdds || []).length === 2 && (w11.diagNow().alarmAdds || [])[0].src === "alarmSyncSystem", JSON.stringify(w11.diagNow().alarmAdds));
    var id = kept[0].id;
    /* the screen's list now carries no app control at all: only the id written down at add time can find it */
    var screen = [{ id: id, period: 0 }];
    w11.ctx.tizen.alarm.getAll = function () { return screen; };
    w11.ctx.tizen.alarm.remove = function (rid) { screen = screen.filter(function (x) { return x.id !== rid; }); };
    w11.ctx.clearAlarms();
    check("and the sweep removes it by that id, on a list that carries no app control", screen.length === 0, JSON.stringify(screen));

    console.log((fail ? "FAIL " : "") + "alarm-left-behind: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
});
