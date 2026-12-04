/* v8.9.108 (review 1 + 2): one definition of "today". The prayer day is the chosen city's day; the qada log,
   the prayer tracker, the adhkar store and the task reminders used the device's date, so a TV set to another
   time zone could show two different days at once. This pins APL.today(), the qada counter and the task
   reminder instant to the city's day/time. */
var fs = require("fs"), vm = require("vm");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }

/* 1. APL.today() takes the city's day when prayer times know it */
function bootTimers(todayKey) {
    var APL = { prayer: todayKey ? { todayKey: function () { return todayKey; } } : null };
    var g = { APL: APL, document: { createElement: function () { return {}; } }, localStorage: { getItem: function () { return null; }, setItem: function () {} }, setTimeout: function () {}, setInterval: function () {}, clearTimeout: function () {}, clearInterval: function () {} };
    var src = fs.readFileSync(__dirname + "/../app/js/timers.js", "utf8");
    vm.runInNewContext(src, { window: g, APL: APL, document: g.document, localStorage: g.localStorage, setTimeout: g.setTimeout, setInterval: g.setInterval, clearTimeout: g.clearTimeout, clearInterval: g.clearInterval, Date: Date, Math: Math, JSON: JSON, Object: Object, Array: Array, String: String, Number: Number, parseInt: parseInt, isNaN: isNaN, console: console });
    return APL;
}
var city = "2026-12-05", dev = new Date();
var devIso = dev.getFullYear() + "-" + (dev.getMonth() + 1 < 10 ? "0" : "") + (dev.getMonth() + 1) + "-" + (dev.getDate() < 10 ? "0" : "") + dev.getDate();
ok(bootTimers(city).today() === city, "APL.today() is the city's day when the prayer times know it");
ok(bootTimers("").today() === devIso, "and the device's day when they do not");
ok(bootTimers("not-a-date").today() === devIso, "a malformed city day falls back instead of leaking through");

/* 2. the qada counter's "today" is that same day */
var qsrc = fs.readFileSync(__dirname + "/../app/js/qada.js", "utf8");
var body = qsrc.match(/function qGoal[\s\S]*?function bumpToday\(q, n\) \{[^}]*\}/)[0];
/* v8.9.108 (review 1): qToday now asks todayIso(), so the real helper comes along with the slice */
var dayHelper = qsrc.match(/function todayIso\(\) \{[\s\S]*?\n    \}/)[0];
function qada(todayFn) {
    var f = new Function("APL", "ymd", "Date", dayHelper + body + "; return {qToday:qToday, bumpToday:bumpToday};");
    return f({ today: todayFn }, function () { return "2000-01-01"; }, Date);
}
var Q = qada(function () { return city; });
var q = {};
Q.bumpToday(q, 2);
ok(q.today.d === city, "the qada counter files today's count under the city's day (got " + q.today.d + ")");
var Q2 = qada(null);
var q2 = {};
Q2.bumpToday(q2, 1);
ok(q2.today.d === "2000-01-01", "without APL.today it falls back to the app's own date helper");

/* 3. a Dhuhr-linked task reminder is built in the city's zone */
var tsrc = fs.readFileSync(__dirname + "/../app/js/tasks.js", "utf8");
var atBody = tsrc.match(/function at\(dayIso, hhmm\) \{[\s\S]*?\n    \}/)[0];
var cityInstant = new Date(Date.UTC(2026, 11, 4, 9, 26, 0));       /* 11:26 in a +02:00 city */
var mkAt = new Function("APL", atBody + "; return at;");
var atCity = mkAt({ prayer: { atTime: function (d, h) { return cityInstant; } } });
var got = atCity("2026-12-04", "11:26");
ok(got && got.getTime() === cityInstant.getTime(), "a task time is built by the prayer module's city clock");
var atLocal = mkAt({});
var local = atLocal("2026-12-04", "11:26");
ok(local && local.getHours() === 11 && local.getMinutes() === 26, "and by the device clock only when the city clock is missing");

/* 4. the adhkar day is the city's day too (source check: the reader has no other way in) */
var psrc = fs.readFileSync(__dirname + "/../app/js/prayer-page.js", "utf8");
ok(/function adhkarKey\(\) \{[\s\S]{0,220}APL\.today/.test(psrc), "the adhkar day asks APL.today first");
var trackSrc = fs.readFileSync(__dirname + "/../app/js/track-store.js", "utf8");
ok(/function todayIso\(\)\{return[^}]*APL\.today/.test(trackSrc), "the prayer tracker asks APL.today first");
console.log(fails ? ("FAILED " + fails) : "PASS: one day for the whole app (city day, device only as a fallback)");
process.exit(fails ? 1 : 0);
