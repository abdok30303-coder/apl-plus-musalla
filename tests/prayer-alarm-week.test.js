/* v8.9.126: the alarm path registers a whole week of prayer times, offline, instead of only the rest of today. */
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");
var a = src.indexOf("/* ============================================================\n       v8.9.121: the prayer alert");
var b = src.indexOf("/* v8.9.121: end of the alarm path */");
assert(a > 0 && b > a, "alarm block found");
var code = src.slice(a, b) + "\nthis.alarmSync = alarmSync; this.alarmState = alarmState; this.clearAlarms = clearAlarms;";

function store() {
    var m = {};
    return { getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
             setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } };
}
function world(opts) {
    opts = opts || {};
    var added = [], removed = [];
    var ctx = {
        Promise: Promise, Date: Date, Number: Number, String: String, Array: Array, JSON: JSON,
        setTimeout: function () { return 0; },
        FILES: { fajr: "salah", dhuhr: "dhuhr", asr: "asr", maghrib: "maghrib", isha: "isha" },
        play: function () {},
        APL: { prayer: {} },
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
        alarm: { add: function (alarm, id, ac) { added.push({ alarm: alarm, ac: ac }); return "a" + added.length; },
                 remove: function (id) { removed.push(id); } }
    };
    vm.runInNewContext(code, ctx);
    return { ctx: ctx, added: added, removed: removed };
}
function at(mins) { return new Date(Date.now() + mins * 60000); }
/* five prayers a day for seven days, the way APL.prayer.upcoming(7) answers */
var week = [];
for (var d = 0; d < 7; d++) {
    ["fajr", "dhuhr", "asr", "maghrib", "isha"].forEach(function (k, i) {
        week.push({ key: k, at: at(d * 1440 + 60 + i * 120), dayIso: "day" + d });
    });
}

/* 1. a full week is registered, and it asked for seven days */
var w = world({ upcoming: week });
w.ctx.localStorage.setItem("apl.alarmIds", JSON.stringify(["old-1"]));
w.ctx.alarmSync().then(function (n) {
    assert.strictEqual(n, 35, "35 alarms: five prayers over seven days");
    assert.strictEqual(w.added.length, 35, "all of them reached the system");
    assert.strictEqual(w.ctx.askedDays, 7, "it asked for a week");
    assert.deepStrictEqual(w.removed, ["old-1"], "yesterday's list is cleared first, so nothing is doubled");
    var diag = JSON.parse(w.ctx.localStorage.getItem("apl.alarmDiag"));
    assert.strictEqual(diag.days, 7, "the diagnostics record the week");
    assert.strictEqual(diag.count, 35, "the diagnostics record the count");
    assert.strictEqual(w.ctx.alarmState().scheduled, 35, "the state reports the week");

    /* 2. a prayer that already passed is never registered */
    var w2 = world({ upcoming: [{ key: "isha", at: at(-5) }, { key: "fajr", at: at(120) }] });
    return w2.ctx.alarmSync().then(function (n2) {
        assert.strictEqual(n2, 1, "the past prayer is skipped");
        assert.strictEqual(w2.added.length, 1, "only the prayer still ahead is registered");

        /* 3. sunrise is not an alert, and a key with no sound file is not either */
        var w3 = world({ upcoming: [{ key: "sunrise", at: at(60) }, { key: "dhuhr", at: at(90) }] });
        return w3.ctx.alarmSync().then(function (n3) {
            assert.strictEqual(n3, 1, "sunrise is skipped");

            /* 4. an older bundle without upcoming(): the today-only list still works */
            var w4 = world({ list: [{ key: "isha", at: at(60) }] });
            return w4.ctx.alarmSync().then(function (n4) {
                assert.strictEqual(n4, 1, "the today-only fallback still registers");
                assert.strictEqual(w4.ctx.askedDays, undefined, "no upcoming() was called");

                /* 5. alerts switched off: nothing is registered at all, week or not */
                var w5 = world({ alerts: false, upcoming: week });
                w5.ctx.localStorage.setItem("apl.alarmIds", JSON.stringify(["old-2"]));
                return w5.ctx.alarmSync().then(function (n5) {
                    assert.strictEqual(n5, 0, "alerts off: nothing scheduled");
                    assert.strictEqual(w5.added.length, 0, "alerts off: no alarm added");
                    assert.deepStrictEqual(w5.removed, ["old-2"], "alerts off: the old week is removed");

                    console.log("prayer-alarm-week: 5 groups ok");
                    console.log("prayer-alarm-week.test.js passed");
                });
            });
        });
    });
}).then(null, function (e) {
    console.error("prayer-alarm-week.test.js FAILED:", (e && e.stack) || e);
    process.exit(1);
});
