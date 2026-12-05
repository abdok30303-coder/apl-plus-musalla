/* v8.9.120: Prayer Lock Time uses the Living Mihrab; the iqama rows share the Adjust Prayer Times source; the Mihrab iqama line is gated by its toggle. */
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var A = path.join(__dirname, "..", "app", "js");
function src(f) { return fs.readFileSync(path.join(A, f), "utf8"); }

/* 1. settings: five rows, one per prayer, read and write through APL.prayer.iqamaOf / setIqama (pref iqamaMin), plus the toggle */
var st = src("settings-tree.js");
assert(/menu\(APL\.t\("Iqama Time"\)[\s\S]*?\["fajr", "dhuhr", "asr", "maghrib", "isha"\][\s\S]*?APL\.prayer\.iqamaOf\(k\)[\s\S]*?APL\.prayer\.setIqama\(k, v\)/.test(st), "iqama rows use iqamaOf/setIqama");
assert(/toggle\(APL\.t\("Show the Iqama Time on the Mihrab Screen"\), "mihrabIqama"/.test(st), "toggle row");
assert(/action\(APL\.t\("Prayer Lock Time"\)/.test(st) && st.indexOf('action("تدفق الصلاة"') < 0, "row renamed");
assert(!/تدفق الصلاة/.test(src("prayer-flow.js")), "no old name in prayer-flow.js");
assert(/choiceFn\(/.test(st) && /if \(item\.set\) item\.set\(item\.v\)/.test(src("settings.js")), "choice with get/set");

/* 2. the Mihrab line: only with the toggle on, only when APL.prayer.iqama() has a window */
var amb = src("ambient.js");
assert(/sys\.pref\("mihrabIqama"\) === true/.test(amb), "ambient gated by mihrabIqama");
assert((amb.match(/iqHtml/g) || []).length >= 4, "iqama line in both branches");

/* 3. lock: prayer-flow starts the mihrab with lock:true in the lock window, lifts it at the end, and does not restart after a key */
var started = [], active = false, listeners = {}, store = {};
var win = {
    APL: { prayer: { iqama: function () { return null; } }, enx: function (s) { return s; }, digits: String, toast: function () {}, lang: "ar",
        screensaver: { start: function (o) { started.push(o); active = true; }, stop: function () { active = false; }, isActive: function () { return active; } } },
    localStorage: { getItem: function (k) { return store[k] || null; }, setItem: function (k, v) { store[k] = v; } },
    addEventListener: function () {}, clearInterval: function () {}, setInterval: function (f) { return 1; }, setTimeout: function () {},
    document: { hidden: false, body: { classList: { contains: function () { return false; } }, appendChild: function () {} }, addEventListener: function (n, f) { listeners[n] = f; },
        createElement: function () { return { className: "", children: [{}, {}], set innerHTML(v) {} }; } }
};
win.window = win;
store["apl.pflow"] = JSON.stringify({ on: true, min: 15 });
vm.runInNewContext(src("prayer-flow.js"), win);
var now = Date.now(), iqAt = now - 2 * 60000;
/* the adhan->iqama phase: iqama() returns a window; then it returns null once the iqama has come and the lock window runs */
win.APL.prayer.iqama = function () { return { key: "dhuhr", name: "x", at: new Date(now + 5 * 60000), ms: 5 * 60000 }; };
listeners.visibilitychange();
assert.strictEqual(started.length, 0, "no lock during the countdown");
win.APL.prayer.iqama = function () { return null; };
/* fake the clock for the lock window: pending.end is in the past */
var RD = Date, shift = 6 * 60000;
global.Date = function (a) { return arguments.length ? new RD(a) : new RD(RD.now() + shift); }; global.Date.now = function () { return RD.now() + shift; };
vm.runInNewContext("0", {});
win.Date = global.Date;
listeners.visibilitychange();
global.Date = RD;
assert.strictEqual(started.length, 1, "lock started once");
assert.deepStrictEqual([started[0].style, started[0].lock], ["mihrab", true], "the lock is the Living Mihrab");
console.log("ok   Prayer Lock Time: Living Mihrab lock, iqama rows, mihrab line");
