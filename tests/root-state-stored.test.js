/* v8.9.153: the alert's route is remembered on the TV, measured once per run.

   Owner 19 Dec 2026: «لازم دا يتم بذاكرة صلاة لانشر ... عند عدم تفعيل الروت يتحفظ الاعداد انه يشغل اللانشر علشان صوت
   التنبيه ميضعش وقت الصلاة، وبرضه يتحفظ بالاعدادات ان فيه روت وبالتالي وقت الصلاة صوت التنبيه يشتغل بالخلفية وقت
   الروت يكون مفعل»، و«لا كل مره الشاشة تفتح فيها بعد رستارت بس».

   rootState: "true" = the daemon plays the adhan in the background and no alarm opens the launcher; "false" = a system
   alarm opens the launcher so the sound is never lost; "unknown" = a system alarm until it is measured. It is measured
   once in a run, written into the settings (lastRootCheck), and every later decision reads it.
*/
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");
var sys = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");

/* 1. the setting exists, with its stamp, and survives a restart */
assert.ok(/rootState: "unknown",/.test(sys), "rootState is not a saved setting");
assert.ok(/lastRootCheck: 0,/.test(sys), "lastRootCheck is not a saved setting");

/* 2. one probe per run, then the stored answer */
assert.ok(/if \(!probedThisRun\) \{ probedThisRun = true; return probeRootOnce\(\); \}/.test(src), "the run does not probe once");
assert.ok(/var routeCache = \{ at: 0, root: false \}, probedThisRun = false;/.test(src), "there is no per-run flag");
assert.ok(!/quietRootCheck/.test(src) && !/quietAt/.test(src), "a periodic check is still running inside the same run");

/* 3. the three states decide the route */
assert.ok(/var st = storedRoot\(\),\s*$|var st = storedRoot\(\);/.test(src), "the route is not read from the stored state");
assert.ok(/return Promise\.resolve\(st === "true"\);/.test(src), "the stored state does not decide the route");

/* 4. the measured answer is written down, and the state is readable from Settings */
assert.ok(/setStoredRoot\(!!ok\);/.test(src), "the measured answer is not written into the settings");
assert.ok(/rootState: storedRoot,/.test(src), "the stored state is not readable");
assert.ok(/rootCheck: function \(\) \{ routeCache = \{ at: 0, root: false \}; probedThisRun = false;/.test(src),
    "the manual check does not start a fresh probe");

/* 5. run it: three worlds, one probe each, and the route each state takes */
var a = src.indexOf("var SCHED_KEY"), b = src.indexOf("/* \"fajr@");
assert(a > 0 && b > a, "route block found");
var code = src.slice(a, b) + "\nthis.daemonRoute = daemonRoute; this.storedRoot = storedRoot; this.probeRootOnce = probeRootOnce;";
function world(root, stored) {
    var prefs = {}, calls = 0;
    var ctx = {
        Promise: Promise, Date: Date, Number: Number, String: String, JSON: JSON, Array: Array,
        setTimeout: function (f) { return 0; },
        APL: { sys: { pref: function (k) { return prefs[k]; }, setPref: function (k, v) { prefs[k] = v; } },
               bgAudio: { available: function () { calls++; return Promise.resolve(root); }, syncPrayerSchedule: function () { return Promise.resolve(true); } } }
    };
    ctx.global = ctx;
    ctx.localStorage = { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} };
    if (stored) prefs.rootState = stored;
    vm.runInNewContext(code, ctx);
    return { ctx: ctx, prefs: prefs, calls: function () { return calls; } };
}

var w1 = world(true, undefined);
w1.ctx.daemonRoute().then(function (r1) {
    assert.strictEqual(r1, true, "measured root: the daemon route");
    assert.strictEqual(w1.prefs.rootState, "true", "measured root is written down");
    assert.strictEqual(w1.calls(), 1, "asked once");
    return w1.ctx.daemonRoute();
}).then(function (r2) {
    assert.strictEqual(r2, true, "second decision in the same run: still the daemon");
    assert.strictEqual(w1.calls(), 1, "and it did not ask Vetro again in the same run");

    var w2 = world(false, undefined);
    return w2.ctx.daemonRoute().then(function (r3) {
        assert.strictEqual(r3, false, "no root: the alarm route");
        assert.strictEqual(w2.prefs.rootState, "false", "no root is written down");

        var w3 = world(true, "false");
        return w3.ctx.daemonRoute().then(function (r4) {
            assert.strictEqual(r4, false, "a stored false is read before anything is asked");
            assert.strictEqual(w3.calls(), 0, "and nothing is asked");
            console.log("ok   root state: stored on the TV, measured once per run, and the three states pick the route");
        });
    });
}).catch(function (e) { console.error(e); process.exit(1); });
