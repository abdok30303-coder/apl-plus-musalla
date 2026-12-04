/* v8.9.108 (review 2): above about 66 degrees a winter day has no real sunrise, and the prayer API answers
   with the same fallback time for more than one prayer (Tromso 04-12-2026: Fajr 06:07, Sunrise 11:34,
   Dhuhr 11:34, Asr 12:11, Maghrib 11:34, Isha 16:49). The old tick fired every prayer whose time had just
   passed, so Dhuhr and Maghrib started two adhans in the same minute. dueKeys() keeps one per minute. */
var fs = require("fs"), vm = require("vm");
var src = fs.readFileSync(__dirname + "/../app/js/prayer.js", "utf8");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }

var store = {};
var APL = {
    lang: "ar", t: function (x, o) { var s = x; if (o) Object.keys(o).forEach(function (k) { s = s.split("{" + k + "}").join(String(o[k])); }); return s; },
    digits: function (x) { return String(x); }, enx: function (x) { return x; }, toast: function () {},
    timers: { every: function () {}, clear: function () {} }, homeStatus: { set: function () {} },
    sys: { pref: function () { return null; }, onPref: function () {}, setPref: function () {} },
    prayerAlert: { play: function () {} }, bgAudio: null, islamic: null, ramadan: null, pushNav: function () {}, popNav: function () {}
};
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
var P = APL.prayer, due = P._dueKeys;
ok(typeof due === "function", "the one-adhan-per-minute rule is exposed for testing");

var day = "2026-12-04";
/* the city zone is the app's own: use its at() so the test does not re-invent the offset */
function at(dayIso, hhmm) { return P._at(dayIso, hhmm); }
/* Tromso: Dhuhr and Maghrib share 11:34 */
var tromso = { fajr: "06:07", sunrise: "11:34", dhuhr: "11:34", asr: "12:11", maghrib: "11:34", isha: "16:49" };
var t0 = new Date(at(day, "11:34").getTime() + 30000);
var k = due(tromso, t0, day);
ok(k.length === 1, "two prayers in one minute fire once (got " + JSON.stringify(k) + ")");
ok(k[0] === "dhuhr", "the first of the shared minute is the one that fires (got " + k[0] + ")");

/* a normal day: only the prayer inside the two-minute window fires */
var cairo = { fajr: "05:12", sunrise: "06:31", dhuhr: "11:56", asr: "15:02", maghrib: "17:55", isha: "19:20" };
ok(due(cairo, new Date(at(day, "11:56").getTime() + 40000), day).join(",") === "dhuhr", "on a normal day Dhuhr alone is due");
ok(due(cairo, new Date(at(day, "11:56").getTime() + 160000), day).length === 0, "three minutes later nothing is due");
ok(due(cairo, new Date(at(day, "06:31").getTime() + 10000), day).length === 0, "sunrise never fires an adhan");
/* a time that is not there at all is skipped, not crashed */
ok(due({ fajr: "", dhuhr: "11:56" }, new Date(at(day, "11:56").getTime() + 30000), day).join(",") === "dhuhr", "an empty time is skipped");
ok(due({}, new Date(), day).length === 0, "a day with no times fires nothing");
console.log(fails ? ("FAILED " + fails) : "PASS: one adhan per minute, even when the API gives two prayers one time");
process.exit(fails ? 1 : 0);
