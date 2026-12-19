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
assert.ok(/var PROBE_GAPS = \[0, 5000, 20000, 45000, 90000, 120000\], probeTries = 0, lastProbeAt = 0;/.test(src), "there is no retry ladder");
assert.ok(/if \(!probeDue\(\)\) \{ routeCache = \{ at: Date\.now\(\), root: false \}; return Promise\.resolve\(false\); \}/.test(src),
    "an undecided state does not stay on the safe route between attempts");
assert.ok(/if \(down\) \{ setStoredRoot\(false\); probeTries = PROBE_GAPS\.length; \}/.test(src),
    "a state is written without a verdict from Vetro");

/* 3. the three states decide the route */
assert.ok(/var st = storedRoot\(\);/.test(src), "the route is not read from the stored state");
assert.ok(/if \(st === "true"\) \{ routeCache = \{ at: Date\.now\(\), root: true \}; return Promise\.resolve\(true\); \}/.test(src),
    "a stored true does not take the daemon route");
assert.ok(/if \(st === "false"\) \{ routeCache = \{ at: Date\.now\(\), root: false \}; return Promise\.resolve\(false\); \}/.test(src),
    "a stored false does not take the alarm route");

/* 4. the measured answer is written down, and the state is readable from Settings */
assert.ok(/if \(ok\) \{\s*routeCache = \{ at: Date\.now\(\), root: true \};\s*setStoredRoot\(true\);/.test(src), "the measured answer is not written into the settings");
assert.ok(/rootState: storedRoot,/.test(src), "the stored state is not readable");
assert.ok(/rootCheck: function \(\) \{ routeCache = \{ at: 0, root: false \}; probeTries = 0; lastProbeAt = 0;/.test(src),
    "the manual check does not start a fresh probe");

/* 5. run it: three worlds, one probe each, and the route each state takes */
var a = src.indexOf("var SCHED_KEY"), b = src.indexOf("/* \"fajr@");
assert(a > 0 && b > a, "route block found");
var code = src.slice(a, b) + "\nthis.daemonRoute = daemonRoute; this.storedRoot = storedRoot; this.probeRootOnce = probeRootOnce;";
function world(root, stored, down) {
    var prefs = {}, calls = 0;
    var ctx = {
        Promise: Promise, Date: Date, Number: Number, String: String, JSON: JSON, Array: Array,
        setTimeout: function (f) { try { f(); } catch (e) {} return 0; },
        APL: { sys: { pref: function (k) { return prefs[k]; }, setPref: function (k, v) { prefs[k] = v; },
                       rootDown: function () { return !!down; } },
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
        assert.strictEqual(r3, false, "no answer from Vetro: the safe alarm route");
        assert.strictEqual(w2.prefs.rootState, undefined, "no answer is NOT written down as no root");

        /* Vetro itself says the root agent is not connected: that is a verdict, and it is written down */
        var w5 = world(false, undefined, true);
        return w5.ctx.daemonRoute().then(function (r5) {
            assert.strictEqual(r5, false, "Vetro's verdict: the alarm route");
            assert.strictEqual(w5.prefs.rootState, "false", "Vetro's own verdict is written down");
        });
    }).then(function () {

        var w3 = world(true, "false");
        return w3.ctx.daemonRoute().then(function (r4) {
            assert.strictEqual(r4, false, "a stored false is read before anything is asked");
            assert.strictEqual(w3.calls(), 0, "and nothing is asked");
            console.log("ok   root state: stored on the TV, measured once per run, and the three states pick the route");
        });
    });
}).catch(function (e) { console.error(e); process.exit(1); });
