/* v8.9.121: a background prayer alert without root: the Tizen alarm wakes the launcher, the launcher plays the azan.
   Everything here is optional: no alarm API, a refused privilege or a missing app id must end in a quiet 0 and leave
   the old in-app timer untouched. */
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");
var a = src.indexOf("/* ============================================================\n       v8.9.121: the prayer alert");
var b = src.indexOf("/* v8.9.121: end of the alarm path */");
assert(a > 0 && b > a, "alarm block found");
var code = src.slice(a, b) +
    "\nthis.alarmSync = alarmSync; this.clearAlarms = clearAlarms; this.alarmPlay = alarmPlay;" +
    "\nthis.alertFromLaunch = alertFromLaunch;";

function store() {
    var m = {};
    return {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
        setItem: function (k, v) { m[k] = String(v); },
        removeItem: function (k) { delete m[k]; }
    };
}
function world(opts) {
    opts = opts || {};
    var added = [], removed = [], played = [], mute = !!opts.mute, power = [];
    var ctx = {
        Promise: Promise, Date: Date, Number: Number, String: String, Array: Array, JSON: JSON,
        setTimeout: function () { return 0; },
        FILES: { fajr: "fajr.mp3", dhuhr: "dhuhr.mp3", asr: "asr.mp3", maghrib: "maghrib.mp3", isha: "isha.mp3" },
        play: function (k) { played.push(k); },
        APL: { prayer: { list: function () { return opts.list || []; } } , bgAudio: { available: function () { return Promise.resolve(false); }, availableProbe: function () { return Promise.resolve({ ok: false, definite: true, why: "no gstreamer" }); } } },
    };
    ctx.global = ctx;
    ctx.localStorage = store();
    if (opts.tizen !== false) {
        ctx.tizen = {
            application: {
                getCurrentApplication: function () {
                    return {
                        appInfo: { id: opts.appId === undefined ? "APL0001.SalahLauncher" : opts.appId },
                        getRequestedAppControl: function () {
                            if (!opts.launch) return null;
                            return { appControl: { data: [{ key: "apl_alert", value: [opts.launch] }] } };
                        }
                    };
                }
            },
            AlarmAbsolute: function (d) { this.date = d; },
            ApplicationControl: function (op, uri, cat, extra, data) { this.operation = op; this.data = data || []; },
            ApplicationControlData: function (k, v) { this.key = k; this.value = v; },
            alarm: {
                add: function (alarm, id, ac) {
                    if (opts.refuse) throw new Error("Permission denied");
                    added.push({ alarm: alarm, app: id, ac: ac });
                    return "alarm-" + added.length;
                },
                remove: function (id) { removed.push(id); if (opts.refuseRemove) throw new Error("no"); }
            },
            power: { request: function (s) { power.push(s); if (opts.powerFails) throw new Error("nope"); } },
            tvaudiocontrol: {
                getMute: function () { return mute; },
                setMute: function (v) { mute = v; }
            }
        };
    }
    vm.runInNewContext(code, ctx);
    return { ctx: ctx, added: added, removed: removed, played: played, power: power, muted: function () { return mute; } };
}
function at(mins) { return new Date(Date.now() + mins * 60000); }

/* 1. no alarm API at all (a TV without it, or the PC preview): a quiet 0, nothing thrown */
var w = world({ tizen: false });
w.ctx.alarmSync().then(function (n) {
    assert.strictEqual(n, 0, "no tizen: nothing scheduled");
    assert.deepStrictEqual(w.played, [], "no tizen: nothing played");

    /* 2. one alarm per prayer still ahead; sunrise and past prayers are skipped */
    var list = [
        { key: "fajr", at: at(-120) }, { key: "sunrise", at: at(60) }, { key: "dhuhr", at: at(30) },
        { key: "asr", at: at(150) }, { key: "maghrib", at: at(300) }, { key: "isha", at: at(360) }
    ];
    w = world({ list: list });
    return w.ctx.alarmSync();
}).then(function (n) {
    assert.strictEqual(n, 4, "four prayers still ahead");
    assert.strictEqual(w.added.length, 4, "four alarms added");
    assert.deepStrictEqual(w.added.map(function (x) { return x.ac.data[0].value[0]; }),
        ["dhuhr", "asr", "maghrib", "isha"], "each alarm carries its prayer name into the launch");
    assert.strictEqual(w.added[0].app, "APL0001.SalahLauncher", "the launcher is the app that is started");
    assert.strictEqual(w.added[0].ac.data[0].key, "apl_alert", "the launch parameter");
    assert.ok(w.added[0].alarm.date instanceof Date, "an absolute alarm at the prayer time");
    /* v8.9.127: each entry keeps its id, its time and its prayer, so a later pass can tell what is already right */
    var stored = JSON.parse(w.ctx.localStorage.getItem("apl.alarmIds"));
    assert.deepStrictEqual(stored.map(function (e) { return e.id; }), ["alarm-1", "alarm-2", "alarm-3", "alarm-4"],
        "the ids are kept so they can be cleared next time");
    assert.deepStrictEqual(stored.map(function (e) { return e.key; }), ["dhuhr", "asr", "maghrib", "isha"],
        "each stored entry remembers its prayer");
    assert.ok(stored[0].at > Date.now(), "each stored entry remembers its time");

    /* 3. a second pass over the same times keeps them as they are, so nothing is ever duplicated and nothing is lost */
    w.added.length = 0;
    return w.ctx.alarmSync();
}).then(function (n) {
    assert.strictEqual(n, 4, "re-armed");
    assert.strictEqual(w.added.length, 0, "the same week is not added twice");
    assert.deepStrictEqual(w.removed, [], "nothing is removed when the week is already right");

    /* 4. the privilege refused: nothing scheduled, nothing thrown */
    var w2 = world({ list: [{ key: "isha", at: at(60) }], refuse: true });
    return w2.ctx.alarmSync().then(function (m) {
        assert.strictEqual(m, 0, "refused: nothing scheduled");
        /* v8.9.127: a refused add leaves the stored list exactly as it was, instead of wiping it */
        assert.strictEqual(w2.ctx.localStorage.getItem("apl.alarmIds"), null, "refused: the stored list is left untouched");

        /* 5. started by the alarm: the azan plays at once, the screen is woken, a muted TV is unmuted */
        var w3 = world({ launch: "fajr", mute: true });
        var key = w3.ctx.alarmPlay();
        assert.strictEqual(key, "fajr", "the launch names the prayer");
        assert.deepStrictEqual(w3.played, ["fajr"], "the azan plays on the way in");
        assert.deepStrictEqual(w3.power, ["SCREEN_NORMAL"], "the screen is woken");
        assert.strictEqual(w3.muted(), false, "a muted TV is unmuted for the alert");

        /* 6. an unknown prayer falls back to a real file instead of silence */
        var w4 = world({ launch: "tahajjud" });
        assert.strictEqual(w4.ctx.alarmPlay(), "tahajjud", "the name is reported");
        assert.deepStrictEqual(w4.played, ["isha"], "unknown name: a real azan file plays, never silence");

        /* 7. a normal start (no alarm): nothing plays, the TV's mute is left alone */
        var w5 = world({ mute: true });
        assert.strictEqual(w5.ctx.alarmPlay(), "", "normal start: no alert");
        assert.deepStrictEqual(w5.played, [], "normal start: nothing plays");
        assert.strictEqual(w5.muted(), true, "normal start: the user's mute is untouched");

        /* 8. the power API failing must not stop the azan */
        var w6 = world({ launch: "isha", powerFails: true });
        assert.strictEqual(w6.ctx.alarmPlay(), "isha", "power failing: the alert still runs");
        assert.deepStrictEqual(w6.played, ["isha"], "power failing: the azan still plays");

        /* 9. the alarm API missing but tizen present (older firmware): quiet */
        var w7 = world({ list: [{ key: "isha", at: at(60) }] });
        delete w7.ctx.tizen.alarm;
        delete w7.ctx.tizen.AlarmAbsolute;
        return w7.ctx.alarmSync().then(function (k) {
            assert.strictEqual(k, 0, "no alarm API on this TV: quiet 0");
            console.log("prayer-alarm: 9 groups ok");
        });
    });
}).then(function () {
    console.log("prayer-alarm.test.js passed");
}, function (e) {
    console.error("prayer-alarm.test.js FAILED:", e && e.stack || e);
    process.exit(1);
});
