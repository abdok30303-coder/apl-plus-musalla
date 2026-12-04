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
ok(typeof I.toHijri === "function", "the calendar is loadable on its own");

/* walk every day of seven years and check the calendar against its own rules */
var badStep = 0, badMonthLen = {}, badOrder = 0, badYear = 0, badMonth = 0, badYearLen = 0;
var monthLen = {}, prev = null, prevJdn = null, monthsSeen = 0, yearDays = 0, prevYear = null;
var RAMADAN = 9, ramadanLengths = {};
var startJdn = I.jdn(2024, 1, 1), endJdn = I.jdn(2030, 12, 31);
var firstYear = I.toHijri(2024, 1, 1).y;
for (var j = startJdn; j <= endJdn; j++) {
    var g = I.ymd(j), h = I.toHijri(g.y, g.m, g.d);
    if (h.m < 1 || h.m > 12 || h.d < 1 || h.d > 30) badMonth++;
    if (prev) {
        /* the next day is either the next number in the same month, or the first of the next month (or of the
           next year, from month twelve). Anything else is a broken calendar. */
        var sameMonth = (h.y === prev.y && h.m === prev.m);
        var nextMonth = (h.d === 1) && ((h.y === prev.y && h.m === prev.m + 1) || (h.y === prev.y + 1 && prev.m === 12 && h.m === 1));
        if (sameMonth ? (h.d - prev.d !== 1) : !nextMonth) badStep++;
        if (h.d === 1) {
            monthLen[prev.y + "-" + prev.m] = prev.d;
            monthsSeen++;
            if (prev.d !== 29 && prev.d !== 30) badMonthLen[prev.d] = (badMonthLen[prev.d] || 0) + 1;
            if (prev.m === RAMADAN) ramadanLengths[prev.y] = prev.d;
        }
        if (h.y < prev.y || (h.y === prev.y && h.m < prev.m) || (h.y === prev.y && h.m === prev.m && h.d <= prev.d)) badOrder++;
    }
    if (prevYear !== null && h.y !== prevYear) {
        if (h.y !== prevYear + 1) badYear++;
        /* the first year of the walk starts cut (2024-01-01 is mid-1445), so its length means nothing here */
        if (prevYear !== firstYear && (yearDays < 353 || yearDays > 356)) badYearLen++;
        yearDays = 0;
    }
    if (prev && prev.y === h.y) yearDays++;
    prevYear = h.y; prev = h;
}
ok(badStep === 0, "every Gregorian day moves the Hijri date by exactly one day (bad steps: " + badStep + ")");
ok(badMonth === 0, "no day outside 1..30 and no month outside 1..12 (bad: " + badMonth + ")");
ok(Object.keys(badMonthLen).length === 0, "every month is 29 or 30 days (odd lengths: " + JSON.stringify(badMonthLen) + ")");
ok(badOrder === 0, "the calendar never goes backwards or repeats a day (bad: " + badOrder + ")");
ok(badYear === 0, "a year always advances by exactly one (bad: " + badYear + ")");
ok(badYearLen === 0, "a lunar year is 353 to 356 days (bad: " + badYearLen + ")");

/* the shape of the calendar over those years */
var keys = Object.keys(monthLen), years = {}, counts = {};
keys.forEach(function (k) { var p = k.split("-"); counts[p[0]] = (counts[p[0]] || 0) + 1; });
/* the first and the last year of the walk are cut by the range itself, so only the years in between must be whole */
var allYears = Object.keys(counts).sort(), partial = {}; partial[allYears[0]] = 1; partial[allYears[allYears.length - 1]] = 1;
allYears.forEach(function (y) { if (!partial[y] && counts[y] !== 12) years[y] = counts[y]; });
ok(Object.keys(years).length === 0, "every whole Hijri year in the range has twelve months (off: " + JSON.stringify(years) + ")");
ok(Object.keys(ramadanLengths).length >= 7, "Ramadan appears in every year of the range (" + Object.keys(ramadanLengths).length + ")");
ok(Object.keys(ramadanLengths).every(function (y) { return ramadanLengths[y] === 29 || ramadanLengths[y] === 30; }), "and it is 29 or 30 days, never anything else");
ok(monthsSeen > 80, "the walk covered the whole range (" + monthsSeen + " months)");

/* the new moon the calendar is built on: about 29.53 days apart, never wild */
var gaps = [], k, a, b;
for (k = 300; k < 320; k++) { a = I._newMoon(k); b = I._newMoon(k + 1); gaps.push(+(b - a).toFixed(3)); }
ok(gaps.every(function (g) { return g > 29.2 && g < 29.9; }), "successive new moons are 29.2 to 29.9 days apart (" + gaps.slice(0, 4).join(", ") + " ...)");
var t = I._newMoon(300);
ok(t > 2450000 && t < 2500000, "the new moon number lands on a real Julian Date (" + t.toFixed(1) + ")");

console.log(fails ? ("FAILED " + fails) : "PASS: Hijri calendar - one day per day, 29/30-day months, twelve months a year, sane lunar years");
process.exit(fails ? 1 : 0);
