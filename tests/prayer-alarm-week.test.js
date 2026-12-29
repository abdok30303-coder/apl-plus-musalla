/* v8.9.126/127: the alarm path registers a whole week of prayer times, offline, and never loses the alarms that are
   already registered when something on the TV is missing or a step fails. */
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");
var a = src.indexOf("/* ============================================================\n       v8.9.121: the prayer alert");
var b = src.indexOf("/* v8.9.121: end of the alarm path */");
assert(a > 0 && b > a, "alarm block found");
var code = src.slice(a, b) +
    "\nthis.alarmSync = alarmSync; this.alarmState = alarmState; this.clearAlarms = clearAlarms; this.alarmCheck = alarmCheck;";

function store() {
    var m = {};
    return { getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
             setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } };
}
function world(opts) {
    opts = opts || {};
    var added = [], removed = [], addCalls = 0;
    var ctx = {
        Promise: Promise, Date: Date, Number: Number, String: String, Array: Array, JSON: JSON,
        setTimeout: function () { return 0; },
        FILES: { fajr: "salah", dhuhr: "dhuhr", asr: "asr", maghrib: "maghrib", isha: "isha" },
        play: function () {},
        APL: { prayer: {}, bgAudio: { available: function () { return Promise.resolve(false); }, availableProbe: function () { return Promise.resolve({ ok: false, definite: true, why: "no gstreamer" }); } } },
        sys: { pref: function (k) { return k === "prayerAlerts" ? opts.alerts : undefined; } }
    };
    if (opts.upcoming) ctx.APL.prayer.upcoming = function (d) { ctx.askedDays = d; return opts.upcoming; };
    if (opts.list) ctx.APL.prayer.list = function () { return opts.list; };
    ctx.global = ctx;
    ctx.window = ctx;
    ctx.localStorage = store();
    ctx.tizen = {
        application: { getCurrentApplication: function () { return { appInfo: { id: "APL0001.SalahLauncher" } }; } },
        AlarmAbsolute: function (d) { this.date = d; },
        ApplicationControl: function (op, uri, cat, extra, data) { this.data = data || []; },
        ApplicationControlData: function (k, v) { this.key = k; this.value = v; },
        alarm: {
            add: function (alarm, id, ac) {
                addCalls++;
                if (opts.addThrows === "all") throw new Error("add refused");
                if (opts.addThrows === "second" && addCalls === 2) throw new Error("add refused");
                added.push({ alarm: alarm, ac: ac });
                return "a" + added.length;
            },
            remove: function (id) { removed.push(id); }
        }
    };
    if (opts.noAlarmApi) delete ctx.tizen.alarm;
    if (opts.noControlData) delete ctx.tizen.ApplicationControlData;
    vm.runInNewContext(code, ctx);
    return { ctx: ctx, added: added, removed: removed };
}
function at(mins) { return new Date(Date.now() + mins * 60000); }
var week = [];
for (var d = 0; d < 7; d++) {
    ["fajr", "dhuhr", "asr", "maghrib", "isha"].forEach(function (k, i) {
        week.push({ key: k, at: at(d * 1440 + 60 + i * 120), dayIso: "day" + d });
    });
}
function diagOf(w) { return JSON.parse(w.ctx.localStorage.getItem("apl.alarmDiag")); }

/* 1. a full week is registered, and it asked for seven days */
var w = world({ upcoming: week });
w.ctx.localStorage.setItem("apl.alarmIds", JSON.stringify([{ id: "old-1", at: at(-300).getTime(), key: "isha" }]));
w.ctx.alarmSync().then(function (n) {
    assert.strictEqual(n, 35, "35 alarms: five prayers over seven days");
    assert.strictEqual(w.added.length, 35, "all of them reached the system");
    assert.strictEqual(w.ctx.askedDays, 7, "it asked for a week");
    assert.deepStrictEqual(w.removed, ["old-1"], "the expired alarm is removed once the new week is in place");
    assert.strictEqual(diagOf(w).days, 7, "the diagnostics record the week");
    assert.strictEqual(diagOf(w).count, 35, "the diagnostics record the count");
    assert.strictEqual(w.ctx.alarmState().scheduled, 35, "the state reports the week");

    /* 2. running it again does not duplicate anything: the week that is already right is kept as it is */
    return w.ctx.alarmSync();
}).then(function (n2) {
    assert.strictEqual(n2, 35, "the second run still reports the week");
    assert.strictEqual(w.added.length, 35, "nothing was added twice");
    assert.deepStrictEqual(w.removed, ["old-1"], "nothing was removed twice");
    assert.strictEqual(diagOf(w).kept, 35, "the second run kept all 35");

    /* 3. a prayer that already passed is never registered, and sunrise is not an alert */
    var w2 = world({ upcoming: [{ key: "isha", at: at(-5) }, { key: "sunrise", at: at(60) }, { key: "fajr", at: at(120) }] });
    return w2.ctx.alarmSync().then(function (n3) {
        assert.strictEqual(n3, 1, "only the prayer still ahead is registered");
        assert.strictEqual(w2.added.length, 1, "one alarm reached the system");

        /* 4. the times are not ready yet: the alarms that are already there stay exactly as they are */
        var w3 = world({ upcoming: [] });
        w3.ctx.localStorage.setItem("apl.alarmIds", JSON.stringify([{ id: "keep-1", at: at(120).getTime(), key: "asr" }]));
        return w3.ctx.alarmSync().then(function (n4) {
            assert.strictEqual(n4, 0, "no times: nothing registered");
            assert.deepStrictEqual(w3.removed, [], "no times: nothing removed");
            assert.strictEqual(diagOf(w3).skipped, "no times", "no times: the reason is recorded");
            assert.strictEqual(w3.ctx.alarmState().scheduled, 1, "no times: the old alarm is still listed");

            /* 5. every add fails: the old alarms are left alone */
            var w4 = world({ upcoming: week, addThrows: "all" });
            w4.ctx.localStorage.setItem("apl.alarmIds", JSON.stringify([{ id: "keep-2", at: at(90).getTime(), key: "isha" }]));
            return w4.ctx.alarmSync().then(function (n5) {
                assert.strictEqual(n5, 0, "all adds failed: nothing new");
                assert.deepStrictEqual(w4.removed, [], "all adds failed: nothing removed");
                assert.ok(diagOf(w4).failed >= 35, "all adds failed: every failure is counted");
                assert.strictEqual(w4.ctx.alarmState().scheduled, 1, "all adds failed: the old alarm survives");

                /* 6. a partial failure keeps the old ones too */
                var w5 = world({ upcoming: [{ key: "fajr", at: at(120) }, { key: "dhuhr", at: at(300) }], addThrows: "second" });
                w5.ctx.localStorage.setItem("apl.alarmIds", JSON.stringify([{ id: "keep-3", at: at(600).getTime(), key: "isha" }]));
                return w5.ctx.alarmSync().then(function (n6) {
                    assert.strictEqual(n6, 2, "one added, one kept from before");
                    assert.deepStrictEqual(w5.removed, [], "a partial failure removes nothing");

                    /* 7. a TV without the alarm API, or without ApplicationControlData: nothing throws, nothing is lost */
                    var w6 = world({ upcoming: week, noAlarmApi: true });
                    w6.ctx.localStorage.setItem("apl.alarmIds", JSON.stringify([{ id: "keep-4", at: at(120).getTime(), key: "asr" }]));
                    return w6.ctx.alarmSync().then(function (n7) {
                        assert.strictEqual(n7, 0, "no alarm api: nothing registered");
                        assert.deepStrictEqual(w6.removed, [], "no alarm api: nothing removed");
                        var w7 = world({ upcoming: week, noControlData: true });
                        return w7.ctx.alarmSync().then(function (n8) {
                            assert.strictEqual(n8, 0, "no ApplicationControlData: nothing registered");
                            assert.strictEqual(diagOf(w7).skipped, "no alarm api", "the missing API is named");

                            /* 8. an older bundle without upcoming(): the today-only list still registers */
                            var w8 = world({ list: [{ key: "isha", at: at(60) }] });
                            return w8.ctx.alarmSync().then(function (n9) {
                                assert.strictEqual(n9, 1, "the today-only fallback still registers");

                                /* 9. alerts switched off: everything is removed, week or not */
                                var w9 = world({ alerts: false, upcoming: week });
                                w9.ctx.localStorage.setItem("apl.alarmIds", JSON.stringify([{ id: "old-2", at: at(120).getTime(), key: "isha" }]));
                                return w9.ctx.alarmSync().then(function (n10) {
                                    assert.strictEqual(n10, 0, "alerts off: nothing scheduled");
                                    assert.strictEqual(w9.added.length, 0, "alerts off: no alarm added");
                                    assert.deepStrictEqual(w9.removed, ["old-2"], "alerts off: the old week is removed");

                                    console.log("prayer-alarm-week: 9 groups ok");
                                    console.log("prayer-alarm-week.test.js passed");
                                });
                            });
                        });
                    });
                });
            });
        });
    });
}).then(null, function (e) {
    console.error("prayer-alarm-week.test.js FAILED:", (e && e.stack) || e);
    process.exit(1);
});
