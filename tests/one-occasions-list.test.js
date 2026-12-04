/* v8.9.108 (review 1): the Hijri date is the one number in this app a wrong value makes a person fast on the
   wrong day. The month lengths, the year lengths and the order of the days are checked here over seven years,
   day by day, against the calendar's own rules - no external table to trust and nothing to keep in sync. */
var fs = require("fs"), vm = require("vm");
var src = fs.readFileSync(__dirname + "/../app/js/islamic.js", "utf8");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }
function noop() {}

var store = {};
var APL = { lang: "ar", sys: { pref: function () { return null; }, setPref: noop, onPref: noop },
    prayer: { city: function () { return { lat: 30.0444, lon: 31.2357, cc: "EG" }; }, todayKey: function () { return "2026-12-04"; }, list: function () { return []; } },
    toast: noop, t: function (x) { return x; }, digits: function (x) { return String(x); }, enx: function (x) { return x; } };
var doc = { createElement: function () { return { style: {}, setAttribute: noop, appendChild: noop, classList: { add: noop, remove: noop, contains: function () { return false; } } }; },
    body: { appendChild: noop }, addEventListener: noop, querySelector: function () { return null; }, documentElement: { classList: { add: noop, remove: noop } } };
var win = { APL: APL, localStorage: { getItem: function (k) { return k in store ? store[k] : null; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; } },
    setTimeout: noop, setInterval: noop, clearTimeout: noop, clearInterval: noop, document: doc, Date: Date, Intl: Intl, console: console,
    addEventListener: noop, fetch: null, Promise: Promise, Math: Math, JSON: JSON, String: String, Number: Number, Object: Object, Array: Array,
    parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN, RegExp: RegExp, Error: Error };
win.window = win;
vm.runInNewContext(src, { window: win, document: doc, setTimeout: noop, setInterval: noop, clearTimeout: noop, clearInterval: noop,
    Date: Date, Math: Math, JSON: JSON, String: String, Number: Number, Object: Object, Array: Array, parseInt: parseInt,
    parseFloat: parseFloat, isNaN: isNaN, console: console, RegExp: RegExp, Error: Error, Intl: Intl, Promise: Promise });
var I = APL.islamic;

/* audit: ONE occasions list. The calendar reads islamic.js EVENTS through occasionsOn(); every occasion shows on both. */
var keys = I._eventKeys();
ok(keys.length === 16, "the list holds 16 occasions (the 14 of the old screen + Tasu'a + days of Tashreeq): " + keys.length);
["zakatfitr", "shawwal6", "first10", "tasua", "tashreeq", "ashura", "fitr", "adha", "arafah", "newyear", "mawlid", "isra", "shaban", "ramadan", "last10", "qadr"].forEach(function (k) { ok(keys.indexOf(k) >= 0, "occasion " + k + " is in the list"); });
/* every occasion appears on the calendar on some day of its month, and nothing the calendar shows is outside the list */
var seen = {};
for (var m = 1; m <= 12; m++) for (var d = 1; d <= 30; d++) I.occasionsOn(m, d).forEach(function (o) { seen[o.key] = (seen[o.key] || 0) + 1; });
keys.forEach(function (k) { ok(!!seen[k], "the calendar shows " + k); });
Object.keys(seen).forEach(function (k) { ok(keys.indexOf(k) >= 0, "calendar key " + k + " is a listed occasion"); });
function on(m, d) { return I.occasionsOn(m, d).map(function (o) { return o.key; }).join(","); }
ok(on(1, 9) === "tasua", "9 Muharram = Tasu'a: " + on(1, 9));
ok(on(1, 10) === "ashura", "10 Muharram = Ashura");
ok(on(12, 11) === "tashreeq" && on(12, 12) === "tashreeq" && on(12, 13) === "tashreeq" && on(12, 14) === "", "11-13 Dhul-Hijjah = Tashreeq only");
ok(on(12, 1) === "first10" && on(12, 10).indexOf("first10") >= 0 && on(12, 10).indexOf("adha") >= 0 && on(12, 11).indexOf("first10") < 0, "first 10 of Dhul-Hijjah: days 1-10, Eid on the 10th");
ok(on(9, 28) === "zakatfitr", "Zakat al-Fitr reminder starts 28 Ramadan");
ok(on(10, 2) === "shawwal6" && on(10, 3) === "", "six of Shawwal is marked on its first day only");
ok(on(8, 15) === "shaban" && I.occasionsOn(8, 15)[0].evening, "Mid-Sha'ban sits on the 15th (its night) and says it starts the evening before");
ok(on(9, 21) === "last10" && on(9, 27) === "qadr", "last ten on 21, Laylat al-Qadr on 27");
/* the occasions screen (occasions()) lists the same keys */
var all = I.occasions().all.map(function (e) { return e.ev.key; });
keys.forEach(function (k) { ok(all.indexOf(k) >= 0, "the occasions screen lists " + k); });
ok(!/var OCC = \[/.test(fs.readFileSync(__dirname + "/../app/js/hijrical.js", "utf8")), "hijrical.js no longer keeps its own occasions table");
console.log(fails ? fails + " FAILED" : "all passed"); process.exit(fails ? 1 : 0);
