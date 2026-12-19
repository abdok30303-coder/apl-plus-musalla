/* v8.9.124: which route carries the prayer alert. Root daemon with a fresh schedule = the daemon plays it in the
   background and no system alarm is registered (the launcher never opens on the TV). No root = the alarm path. */
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");
var a = src.indexOf("/* ============================================================\n       v8.9.121: the prayer alert");
var b = src.indexOf("/* v8.9.121: end of the alarm path */");
assert(a > 0 && b > a, "alarm block found");
var code = src.slice(a, b) +
    "\nthis.alarmSync = alarmSync; this.alarmState = alarmState; this.catchUp = catchUp; this.clearAlarms = clearAlarms;" +
    "\nthis.routeCheck = routeCheck; this.daemonPlayed = daemonPlayed; this.daemonRoute = daemonRoute;" +
    "\nthis.daemonScheduleFresh = daemonScheduleFresh;";

function store() {
    var m = {};
    return { getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
             setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } };
}
function world(opts) {
    opts = opts || {};
    var added = [], removed = [], played = [], availCalls = 0, firedCalls = 0;
    var ctx = {
        Promise: Promise, Date: Date, Number: Number, String: String, Array: Array, JSON: JSON,
        setTimeout: function () { return 0; },
        FILES: { fajr: "salah", dhuhr: "dhuhr", asr: "asr", maghrib: "maghrib", isha: "isha" },
        play: function (k) { played.push(k); },
        APL: { prayer: { list: function () { return opts.list || []; } } },
        sys: { pref: function (k) { return k === "prayerAlerts" ? opts.alerts : undefined; },
               bridgeOn: function () { return opts.bridgeOn !== false; } }
    };
    ctx.global = ctx;
    ctx.localStorage = store();
    if (opts.scheduleAt) ctx.localStorage.setItem("apl.daemonScheduleAt", String(opts.scheduleAt));
    /* opts.root === undefined means this build has no background engine at all (the owner's TV today) */
    if (opts.root !== undefined) {
        ctx.APL.bgAudio = {
            /* v8.9.171: the real engine answers "no" at once while the launcher's bridge is off, whatever Vetro can do */
            available: function () { availCalls++; return Promise.resolve(opts.bridgeOn === false ? false : !!opts.root); },
            lastFired: function () { firedCalls++; return Promise.resolve({ prayer: opts.lastFired || "", task: "" }); }
        };
    }
    ctx.tizen = {
        application: { getCurrentApplication: function () { return { appInfo: { id: "APL0001.SalahLauncher" } }; } },
        AlarmAbsolute: function (d) { this.date = d; },
        ApplicationControl: function (op, uri, cat, extra, data) { this.data = data || []; },
        ApplicationControlData: function (k, v) { this.key = k; this.value = v; },
        alarm: { add: function (alarm, id, ac) { added.push({ alarm: alarm, ac: ac }); return "alarm-" + added.length; },
                 remove: function (id) { removed.push(id); } }
    };
    vm.runInNewContext(code, ctx);
    return { ctx: ctx, added: added, removed: removed, played: played,
             availCalls: function () { return availCalls; }, firedCalls: function () { return firedCalls; } };
}
function at(mins) { return new Date(Date.now() + mins * 60000); }
function pad(n) { return (n < 10 ? "0" : "") + n; }
/* the daemon's last-fired stamp: key@YYYY-MM-DD_HH:MM in local time */
function stamp(key, d) {
    return key + "@" + d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
           "_" + pad(d.getHours()) + ":" + pad(d.getMinutes());
}

var NOW = Date.now();
var w = world({ alerts: undefined, list: [{ key: "isha", at: at(60) }], root: true, scheduleAt: NOW - 60000 });
w.ctx.localStorage.setItem("apl.alarmIds", JSON.stringify(["old-1"]));

/* 1. root daemon with a fresh schedule: no system alarm at all, the leftover one is dropped, and the state says so */
w.ctx.alarmSync().then(function (n) {
    assert.strictEqual(n, 0, "root: nothing scheduled");
    assert.strictEqual(w.added.length, 0, "root: no alarm added, so the launcher is never opened");
    assert.deepStrictEqual(w.removed, ["old-1"], "root: the alarm left from a root-less period is removed");
    var st = w.ctx.alarmState();
    assert.strictEqual(st.route, "daemon", "state: the daemon route is named");
    assert.strictEqual(st.scheduled, 0, "state: nothing scheduled");
    assert.ok(st.scheduleAt > 0, "state: the daemon schedule time is reported");
    var d = JSON.parse(w.ctx.localStorage.getItem("apl.alarmDiag"));
    assert.strictEqual(d.route, "daemon", "diag: the route is recorded for the readiness check");

    /* 2. v8.9.150 (owner): the daemon is there, so the alarm path is NOT taken even before the times are written -
          the times are asked for again, and no alarm is left to open the launcher on screen */
    var w2 = world({ alerts: undefined, list: [{ key: "isha", at: at(60) }], root: true });
    return w2.ctx.alarmSync().then(function (n2) {
        assert.strictEqual(n2, 1, "root without a schedule: one backup alarm, so the prayer is never lost");
        assert.strictEqual(w2.added.length, 1, "root without a schedule: exactly one backup, not a week");
        assert.strictEqual(w2.ctx.alarmState().route, "alarm", "state: the alarm route is named");

        /* 3. a schedule the daemon got more than a day and a half ago: the same - the route is the daemon, and the
              times are written again */
        var w3 = world({ alerts: undefined, list: [{ key: "isha", at: at(60) }], root: true, scheduleAt: NOW - 40 * 3600000 });
        return w3.ctx.alarmSync().then(function (n3) {
            assert.strictEqual(n3, 1, "stale schedule: one backup alarm");

            /* 4. no root at all (the owner's TV): exactly the v8.9.121 behaviour */
            var w4 = world({ alerts: undefined, list: [{ key: "isha", at: at(60) }] });
            return w4.ctx.alarmSync().then(function (n4) {
                assert.strictEqual(n4, 1, "no root: one alarm");
                assert.strictEqual(w4.ctx.alarmState().route, "alarm", "no root: the alarm route is named");

                /* 5. one Vetro round trip a minute, not one per retry-ladder step */
                var w5 = world({ alerts: undefined, list: [{ key: "isha", at: at(60) }], root: true, scheduleAt: NOW - 60000 });
                return w5.ctx.alarmSync().then(function () { return w5.ctx.alarmSync(); }).then(function () {
                    return w5.ctx.alarmSync();
                }).then(function () {
                    assert.strictEqual(w5.availCalls(), 1, "the route answer is cached for a minute");

                    /* 6. the daemon already played this prayer: catch-up must not play it a second time */
                    var just = at(-3);
                    var w6 = world({ alerts: undefined, root: true, scheduleAt: NOW - 60000,
                                     list: [{ key: "dhuhr", at: just }], lastFired: stamp("dhuhr", just) });
                    return w6.ctx.catchUp(8).then(function (k) {
                        assert.strictEqual(k, "", "the daemon played it: nothing plays in the app");
                        assert.deepStrictEqual(w6.played, [], "the daemon played it: no second adhan");
                        var d6 = JSON.parse(w6.ctx.localStorage.getItem("apl.alarmDiag"));
                        assert.strictEqual(d6.catchUpSkipped, "dhuhr", "diag: the skip is recorded");

                        /* 7. the daemon played an earlier prayer: this one still plays */
                        var w7 = world({ alerts: undefined, root: true, scheduleAt: NOW - 60000,
                                         list: [{ key: "dhuhr", at: just }], lastFired: stamp("fajr", at(-300)) });
                        return w7.ctx.catchUp(8).then(function (k7) {
                            assert.strictEqual(k7, "dhuhr", "the daemon did not play it: catch-up plays it");
                            assert.deepStrictEqual(w7.played, ["dhuhr"], "exactly one adhan");

                            /* 8. the stamp parser itself */
                            assert.strictEqual(w.ctx.daemonPlayed(stamp("dhuhr", just), "dhuhr", just.getTime()), true, "same prayer, same time");
                            assert.strictEqual(w.ctx.daemonPlayed(stamp("fajr", just), "dhuhr", just.getTime()), false, "another prayer");
                            assert.strictEqual(w.ctx.daemonPlayed(stamp("dhuhr", at(-90)), "dhuhr", just.getTime()), false, "an hour and a half away");
                            assert.strictEqual(w.ctx.daemonPlayed(stamp("maghrib_ramadan", just), "maghrib", just.getTime()), true, "the Ramadan maghrib key counts");
                            assert.strictEqual(w.ctx.daemonPlayed("", "dhuhr", just.getTime()), false, "no stamp at all");

                            /* 9. v8.9.171 (owner): with the launcher's bridge off, the prayer must never lose its
                                  sound - the system alarm is registered, whatever Vetro could have done */
                            var w9 = world({ alerts: undefined, list: [{ key: "isha", at: at(60) }], root: true, bridgeOn: false });
                            return w9.ctx.alarmSync().then(function (n9) {
                                assert.strictEqual(n9, 1, "bridge off: one system alarm is registered");
                                assert.strictEqual(w9.added.length, 1, "bridge off: the alarm really went to the system");
                                assert.strictEqual(w9.ctx.alarmState().route, "alarm", "bridge off: the route is the alarm");
                                console.log("prayer-alert-route: 9 groups ok");
                                console.log("prayer-alert-route.test.js passed");
                            });

                            console.log("prayer-alert-route: 8 groups ok");
                            console.log("prayer-alert-route.test.js passed");
                        });
                    });
                });
            });
        });
    });
}).then(null, function (e) {
    console.error("prayer-alert-route.test.js FAILED:", (e && e.stack) || e);
    process.exit(1);
});
