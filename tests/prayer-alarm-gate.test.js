/* v8.9.122: the alarm path must obey the alerts setting, say what it can do on this TV, prove itself with a real
   alarm, and play a prayer that came in while the launcher was behind another app. */
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");
var a = src.indexOf("/* ============================================================\n       v8.9.121: the prayer alert");
var b = src.indexOf("/* v8.9.121: end of the alarm path */");
assert(a > 0 && b > a, "alarm block found");
var code = src.slice(a, b) +
    "\nthis.alarmSync = alarmSync; this.alarmPlay = alarmPlay; this.alarmState = alarmState;" +
    "\nthis.alarmTest = alarmTest; this.catchUp = catchUp; this.clearAlarms = clearAlarms;";

function store() {
    var m = {};
    return { getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
             setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } };
}
function world(opts) {
    opts = opts || {};
    var added = [], removed = [], played = [];
    var ctx = {
        Promise: Promise, Date: Date, Number: Number, String: String, Array: Array, JSON: JSON,
        setTimeout: function () { return 0; },
        FILES: { fajr: "salah", dhuhr: "dhuhr", asr: "asr", maghrib: "maghrib", isha: "isha" },
        play: function (k) { played.push(k); },
        APL: { prayer: { list: function () { return opts.list || []; } }, bgAudio: { available: function () { return Promise.resolve(false); }, availableProbe: function () { return Promise.resolve({ ok: false, definite: true, why: "no gstreamer" }); } } },
        sys: { pref: function (k) { return k === "prayerAlerts" ? opts.alerts : undefined; } }
    };
    ctx.global = ctx;
    ctx.localStorage = store();
    if (opts.tizen !== false) {
        ctx.tizen = {
            application: { getCurrentApplication: function () { return { appInfo: { id: "APL0001.SalahLauncher" }, getRequestedAppControl: function () { return opts.launch ? { appControl: { data: [{ key: "apl_alert", value: [opts.launch] }] } } : null; } }; } },
            AlarmAbsolute: function (d) { this.date = d; },
            ApplicationControl: function (op, uri, cat, extra, data) { this.data = data || []; },
            ApplicationControlData: function (k, v) { this.key = k; this.value = v; },
            alarm: { add: function (alarm, id, ac) { added.push({ alarm: alarm, ac: ac }); return "alarm-" + added.length; },
                     remove: function (id) { removed.push(id); } },
            power: { request: function () {} },
            tvaudiocontrol: { getMute: function () { return false; }, setMute: function () {} }
        };
    }
    vm.runInNewContext(code, ctx);
    return { ctx: ctx, added: added, removed: removed, played: played };
}
function at(mins) { return new Date(Date.now() + mins * 60000); }

/* 1. alerts switched off: nothing is scheduled, the old alarms are cleared, and nothing plays */
var w = world({ alerts: false, list: [{ key: "isha", at: at(60) }] });
w.ctx.localStorage.setItem("apl.alarmIds", JSON.stringify(["old-1"]));
w.ctx.alarmSync().then(function (n) {
    assert.strictEqual(n, 0, "alerts off: nothing scheduled");
    assert.strictEqual(w.added.length, 0, "alerts off: no alarm added");
    assert.deepStrictEqual(w.removed, ["old-1"], "alerts off: the old alarms are removed");
    assert.strictEqual(w.ctx.alarmPlay(), "", "alerts off: an alarm launch plays nothing");
    assert.deepStrictEqual(w.played, [], "alerts off: silence");

    /* 2. alerts on: it schedules, and the state says what this TV can do */
    w = world({ alerts: undefined, list: [{ key: "isha", at: at(60) }] });
    return w.ctx.alarmSync().then(function (n) {
        assert.strictEqual(n, 1, "alerts on: one alarm");
        var st = w.ctx.alarmState();
        assert.strictEqual(st.api, true, "state: alarm api");
        assert.strictEqual(st.absolute, true, "state: AlarmAbsolute");
        assert.strictEqual(st.control, true, "state: ApplicationControl");
        assert.strictEqual(st.app, "APL0001.SalahLauncher", "state: app id");
        assert.strictEqual(st.scheduled, 1, "state: one scheduled");
        assert.strictEqual(st.off, false, "state: alerts are on");

        /* 3. a real alarm a minute ahead, carrying the prayer name */
        return w.ctx.alarmTest(60);
    }).then(function (r) {
        assert.strictEqual(r.ok, true, "test alarm scheduled");
        var last = w.added[w.added.length - 1];
        assert.strictEqual(last.ac.data[0].key, "apl_alert", "test alarm carries the launch parameter");
        assert.strictEqual(last.ac.data[0].value[0], "fajr", "test alarm plays the fajr file");
        var inAMinute = last.alarm.date.getTime() - Date.now();
        assert.ok(inAMinute > 50000 && inAMinute < 70000, "test alarm is about a minute ahead");

        /* 4. a TV without the alarm API says so instead of pretending */
        var w2 = world({ tizen: false });
        return w2.ctx.alarmTest(60);
    }).then(function (r2) {
        assert.strictEqual(r2.ok, false, "no api: not ok");
        assert.strictEqual(r2.why, "no alarm api", "no api: the reason is named");

        /* 5. a prayer that came in while the launcher was behind another app plays when it comes back, once
              (v8.9.124: catchUp answers with a promise, because it may ask the root daemon what it last played) */
        var w3 = world({ alerts: undefined, list: [{ key: "dhuhr", at: at(-3) }, { key: "asr", at: at(120) }] });
        return w3.ctx.catchUp(8).then(function (k) {
            assert.strictEqual(k, "dhuhr", "catch-up plays the prayer that just passed");
            assert.deepStrictEqual(w3.played, ["dhuhr"], "catch-up plays it once");
            return w3.ctx.catchUp(8);
        }).then(function (k2) {
            assert.strictEqual(k2, "", "catch-up does not repeat the same prayer");

            /* 6. an old prayer is not played late */
            var w4 = world({ alerts: undefined, list: [{ key: "fajr", at: at(-40) }] });
            return w4.ctx.catchUp(8).then(function (k3) {
                assert.strictEqual(k3, "", "a prayer 40 minutes ago is not played");
                assert.deepStrictEqual(w4.played, [], "nothing plays");

                /* 7. catch-up obeys the alerts setting too */
                var w5 = world({ alerts: false, list: [{ key: "dhuhr", at: at(-3) }] });
                return w5.ctx.catchUp(8).then(function (k5) {
                    assert.strictEqual(k5, "", "alerts off: no catch-up");
                    assert.deepStrictEqual(w5.played, [], "alerts off: still silent");

                    console.log("prayer-alarm-gate: 7 groups ok");
                    console.log("prayer-alarm-gate.test.js passed");
                });
            });
        });
    });
}).then(null, function (e) {
    console.error("prayer-alarm-gate.test.js FAILED:", (e && e.stack) || e);
    process.exit(1);
});
