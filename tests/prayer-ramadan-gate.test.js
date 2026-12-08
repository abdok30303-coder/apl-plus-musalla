/* v8.9.135: the iftar cannon is a Ramadan sound, so only the Hijri month may pick it for the Maghrib alert.
   The Ramadan mode switch's "Always on" is a preview outside Ramadan (ramadan.js:170 keeps its reminders off then),
   but the alert key used to accept it: one tap in the Ramadan panel and every Maghrib for the rest of the year
   played cannon + adhan. Reported 2026-12-08: the cannon was heard at Maghrib on 28 Jumada II 1448 (not Ramadan). */
var fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer.js"), "utf8");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("ok   " + m); }

/* load prayer.js once per scenario: the Hijri month and the Ramadan module are what the rule reads */
function load(opts) {
    opts = opts || {};
    var store = {};
    var APL = {
        lang: "ar", t: function (x, o) { var s = x; if (o) Object.keys(o).forEach(function (k) { s = s.split("{" + k + "}").join(String(o[k])); }); return s; },
        digits: function (x) { return String(x); }, enx: function (x) { return x; }, toast: function () {},
        timers: { every: function () {}, clear: function () {} }, homeStatus: { set: function () {} },
        sys: { pref: function () { return null; }, onPref: function () {}, setPref: function () {} },
        prayerAlert: { play: function () {} }, bgAudio: null, pushNav: function () {}, popNav: function () {},
        ramadan: opts.ramadan === undefined ? null : opts.ramadan
    };
    if (opts.islamic === undefined) APL.islamic = null;
    else APL.islamic = opts.islamic;
    var doc = { createElement: function () { return { style: {}, setAttribute: function () {}, appendChild: function () {}, classList: { contains: function () { return false; }, add: function () {}, remove: function () {} } }; },
        body: { appendChild: function () {}, classList: { add: function () {}, remove: function () {} } },
        addEventListener: function () {}, removeEventListener: function () {}, querySelector: function () { return null; },
        querySelectorAll: function () { return []; }, documentElement: { classList: { contains: function () { return false; } } } };
    var win = { APL: APL, localStorage: { getItem: function (k) { return k in store ? store[k] : null; }, setItem: function (k, v) { store[k] = String(v); },
            removeItem: function (k) { delete store[k]; }, key: function () { return null; }, get length() { return 0; } },
        setTimeout: function () {}, setInterval: function () {}, clearTimeout: function () {}, clearInterval: function () {},
        document: doc, Date: Date, console: console, Intl: Intl, addEventListener: function () {}, removeEventListener: function () {} };
    win.window = win;
    vm.runInNewContext(src, { window: win, document: doc, setTimeout: win.setTimeout, setInterval: win.setInterval,
        clearTimeout: win.clearTimeout, clearInterval: win.clearInterval, Date: Date, Math: Math, JSON: JSON, String: String,
        Number: Number, Object: Object, Array: Array, parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN, console: console,
        RegExp: RegExp, Error: Error, Intl: Intl });
    return APL.prayer;
}

var month6 = { hijriToday: function () { return { y: 1448, m: 6, d: 28, exact: true }; } };   /* 2026-12-08 */
var month9 = { hijriToday: function () { return { y: 1448, m: 9, d: 3, exact: true }; } };
var throwsH = { hijriToday: function () { throw new Error("no calendar yet"); } };

/* the bug: mode "Always on" outside Ramadan must not touch the Maghrib alert */
var forced = { active: function () { return true; }, cannonOn: function () { return true; } };
var P = load({ islamic: month6, ramadan: forced });
ok(typeof P._alertKeyFor === "function", "the alert-key rule is exposed for testing");
ok(P._alertKeyFor("maghrib") === "maghrib", "Ramadan mode forced on in Jumada: Maghrib stays the plain adhan (got " + P._alertKeyFor("maghrib") + ")");

/* in Ramadan the cannon still leads the Maghrib adhan, as before */
P = load({ islamic: month9, ramadan: { active: function () { return true; }, cannonOn: function () { return true; } } });
ok(P._alertKeyFor("maghrib") === "maghrib_ramadan", "in Ramadan Maghrib is cannon + adhan (got " + P._alertKeyFor("maghrib") + ")");

/* the cannon's own switch still wins inside Ramadan */
P = load({ islamic: month9, ramadan: { active: function () { return true; }, cannonOn: function () { return false; } } });
ok(P._alertKeyFor("maghrib") === "maghrib", "cannon switch off in Ramadan: plain adhan (got " + P._alertKeyFor("maghrib") + ")");

/* Ramadan mode "off" does not remove the cannon: its own switch is the control (unchanged behaviour) */
P = load({ islamic: month9, ramadan: { active: function () { return false; }, cannonOn: function () { return true; } } });
ok(P._alertKeyFor("maghrib") === "maghrib_ramadan", "Ramadan mode off, cannon switch on: cannon still plays (got " + P._alertKeyFor("maghrib") + ")");

/* every other prayer keeps its own sound, in Ramadan and out */
P = load({ islamic: month9, ramadan: forced });
["fajr", "dhuhr", "asr", "isha"].forEach(function (k) {
    ok(P._alertKeyFor(k) === k, k + " keeps its own alert key in Ramadan (got " + P._alertKeyFor(k) + ")");
});
P = load({ islamic: month6, ramadan: forced });
["fajr", "dhuhr", "asr", "isha"].forEach(function (k) {
    ok(P._alertKeyFor(k) === k, k + " keeps its own alert key outside Ramadan (got " + P._alertKeyFor(k) + ")");
});

/* no calendar, or a calendar that throws: never the cannon */
P = load({ islamic: null, ramadan: forced });
ok(P._alertKeyFor("maghrib") === "maghrib", "no Hijri calendar loaded: plain adhan (got " + P._alertKeyFor("maghrib") + ")");
P = load({ islamic: throwsH, ramadan: forced });
ok(P._alertKeyFor("maghrib") === "maghrib", "a throwing calendar: plain adhan (got " + P._alertKeyFor("maghrib") + ")");

/* the old branch must not come back through fire(): the alert key is the rule, not an inline copy */
var fireBody = src.slice(src.indexOf("function fire(key)"), src.indexOf("function fire(key)") + 1600);
ok(/alertKeyFor\(key\)/.test(fireBody), "fire() asks the rule for the alert key");
ok(!/APL\.ramadan\.active/.test(fireBody), "fire() no longer reads the Ramadan mode switch for the sound");

console.log(fails ? ("FAILED " + fails) : "PASS: the cannon plays in Ramadan only, whatever the mode switch says");
process.exit(fails ? 1 : 0);
