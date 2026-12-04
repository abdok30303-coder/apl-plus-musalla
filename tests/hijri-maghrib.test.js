/* v8.9.108 (audit A14): the Hijri-at-Maghrib switch, extracted from islamic.js and run with a fixed clock.
   The first cut of this test stubbed prayer.list() as {maghrib:"18:30"}, but the real list() returns an ARRAY
   of {key,name,time,at,past} (prayer.js:451-459, exposed at :853). The switch therefore never worked; the stub
   hid it. The stubs below now use the real shape. */
var fs = require("fs");
var src = fs.readFileSync(__dirname + "/../app/js/islamic.js", "utf8");
var prayerSrc = fs.readFileSync(__dirname + "/../app/js/prayer.js", "utf8");
var body = src.match(/function atMaghribPassed\(\)[\s\S]*?\n    \}/)[0];
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }

/* a fixed clock: FakeDate returns the ms handed to it, and the maghrib row carries its own Date */
function build(prefOn, list, nowMs) {
    var APL = { sys: { pref: function () { return prefOn; } }, prayer: { list: function () { return list; } } };
    function FakeDate() { this.getTime = function () { return nowMs; }; this.getHours = function () { return 0; }; this.getMinutes = function () { return 0; }; }
    return new Function("APL", "Date", body + "; return atMaghribPassed;")(APL, FakeDate);
}
function row(key, time, atMs) {
    return { key: key, name: key, time: time, at: atMs === null ? null : { getTime: function () { return atMs; } }, past: false };
}
var T = function (h, m) { return new Date(2026, 11, 4, h, m, 0).getTime(); };
function today(h, m) {
    return [row("fajr", "05:12", T(5, 12)), row("sunrise", "06:31", T(6, 31)), row("dhuhr", "11:56", T(11, 56)),
            row("asr", "15:02", T(15, 2)), row("maghrib", "18:30", T(18, 30)), row("isha", "19:52", T(19, 52))];
}

ok(build(false, today(19, 0), T(19, 0))() === false, "off by default");
ok(build(true, today(18, 29), T(18, 29))() === false, "before maghrib");
ok(build(true, today(18, 30), T(18, 30))() === true, "exactly at maghrib");
ok(build(true, today(20, 15), T(20, 15))() === true, "after maghrib");
ok(build(true, today(11, 0), T(11, 0))() === false, "midday, with dhuhr passed, is not after maghrib");
ok(build(true, [], T(20, 0))() === false, "an empty list is no shift");
ok(build(true, null, T(20, 0))() === false, "no list at all is no shift");
ok(build(true, [row("fajr", "05:12", T(5, 12)), row("isha", "19:52", T(19, 52))], T(20, 0))() === false, "a list with no maghrib row is no shift");
/* v8.9.108 (review 1): a row with no Date is not trusted. The old text path compared the device clock with a
   city wall-clock string, which is wrong by the time-zone difference; no Date now means no early rollover. */
ok(build(true, [row("maghrib", "18:30", null)], T(23, 59))() === false, "a row with no Date never shifts the day");
/* the shape the code now reads is the shape prayer.js really returns */
ok(/listFor\(dayIso\)[\s\S]{0,200}NAMES\.map/.test(prayerSrc), "prayer.list() is an array built from NAMES.map (the real shape)");
ok(/key === "maghrib"/.test(src), "the switch finds maghrib by key in that array");
ok(/hijriOnDay\(todayJdn\(\) \+ offset\(\) \+ \(atMaghribPassed\(\) \? 1 : 0\)\)/.test(src), "hijriToday must add the shift");
/* v8.9.108 (review 9/34): the calendar and the occasions screen must read the same day as the clock */
var shiftBody = (src.match(/function todayAfterMaghrib\(\) \{[^\n]*\}/) || [])[0];
ok(!!shiftBody, "todayAfterMaghrib exists");
if (shiftBody) {
    var mk = function (pass) {
        return new Function("todayJdn", "atMaghribPassed", "var f = " + shiftBody.replace("function todayAfterMaghrib()", "function()") + "; return f;")
            (function () { return 2461000; }, function () { return pass; });
    };
    ok(mk(false)() === 2461000, "no shift before maghrib");
    ok(mk(true)() === 2461001, "one day on after maghrib");
}
ok(/todayAfterMaghrib: todayAfterMaghrib/.test(src), "exported as APL.islamic.todayAfterMaghrib");
ok(/var off = offset\(\), today = todayAfterMaghrib\(\) \+ off/.test(src), "occasions() measures from the shifted day");
var cal = fs.readFileSync(__dirname + "/../app/js/hijrical.js", "utf8");
var calBody = cal.replace(/function TJ\(\) \{[^\n]*\}/, "");
ok(!/I\(\)\.today\(\)/.test(calBody), "the calendar no longer calls I().today() outside its fallback");
ok(/todayAfterMaghrib \? I\(\)\.todayAfterMaghrib\(\) : I\(\)\.today\(\)/.test(cal), "the calendar takes the shifted day when it is there");
var qs = fs.readFileSync(__dirname + "/../app/js/quran.js", "utf8");
ok(/addEventListener\("visibilitychange", function \(\) \{ if \(document\.hidden\) rememberScroll\(\); \}\)/.test(qs), "the Mushaf saves its place when the screen goes away (review 9/39)");
ok(/addEventListener\("pagehide", rememberScroll\)/.test(qs), "and when the launcher is closed");
console.log(fails ? ("FAILED " + fails) : "PASS: Hijri-at-Maghrib switch: off by default, flips only after today's maghrib, safe with missing times");
process.exit(fails ? 1 : 0);
