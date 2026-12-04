/* node tests/offline-times.test.js - the times the launcher works out itself when the network is down (calcDay).
   Nothing covered this path before: every prayer-time test used a hand-written list. The reference numbers are
   AlAdhan's own answers for the same city, method and date (api.aladhan.com/v1/timings, school=0), so an offline
   day must land within a minute of the online day it replaces.
   Checked 2026-12-04: Cairo 05:04 06:36 11:45 14:36 16:55 18:17 (method 5)
                       Makkah 05:23 06:44 12:11 15:17 17:38 19:08 (method 4)
                       London 05:45 07:48 11:51 13:37 15:53 17:49 (method 3)
                       London 02:31 04:43 13:02 17:25 21:22 23:27 on 21 June (method 3, no 18-degree night) */
"use strict";
var fs = require("fs"), assert = require("assert");
var src = fs.readFileSync(__dirname + "/../app/js/prayer.js", "utf8");
var body = /\n    function calcDay\(isoDay, lat, lon\) \{[\s\S]*?\n    \}\n/.exec(src);
assert.ok(body, "calcDay() found in prayer.js");

function pad2(n) { return (n < 10 ? "0" : "") + n; }
/* the body asks for methodInfo()/schoolId()/tzHours()/pad2/APL: each test supplies its own */
function calc(opts) {
    var f = new Function("global", "pad2", "tzHours", "methodInfo", "schoolId", "hlNum", "APL",
        body[0].replace("function calcDay", "var calcDay = function") + "\nreturn calcDay;");
    return f({ Date: Date }, pad2, function () { return opts.tz; }, function () { return opts.method; },
        function () { return opts.school || 0; }, function () { return opts.hl || 0; }, opts.apl || { islamic: null });
}
function mins(hhmm) { var p = String(hhmm).split(":"); return (+p[0]) * 60 + (+p[1]); }
function near(day, want, what) {
    var keys = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];
    keys.forEach(function (k) {
        assert.ok(/^\d\d:\d\d$/.test(String(day[k])), what + " " + k + " is a time, got " + day[k]);
        var gap = Math.abs(mins(day[k]) - mins(want[k]));
        assert.ok(gap <= 1, what + " " + k + ": offline " + day[k] + " vs AlAdhan " + want[k]);
    });
}
var EGYPT = { id: 5, fajr: 19.5, isha: 17.5, ishaMin: 0, mag: 0 };
var UAQ = { id: 4, fajr: 18.5, isha: 0, ishaMin: 90, mag: 0 };
var MWL = { id: 3, fajr: 18, isha: 17, ishaMin: 0, mag: 0 };

/* 1. the user's own country: Cairo, Egyptian method, winter */
near(calc({ method: EGYPT, tz: 2 })("2026-12-04", 30.0444, 31.2357),
    { fajr: "05:04", sunrise: "06:36", dhuhr: "11:45", asr: "14:36", maghrib: "16:55", isha: "18:17" }, "Cairo");
console.log("ok   Cairo offline matches AlAdhan within a minute");

/* 2. Makkah: Umm Al-Qura is Isha by minutes (90 after Maghrib), not by angle */
var mk = calc({ method: UAQ, tz: 3 })("2026-12-04", 21.3891, 39.8579);
near(mk, { fajr: "05:23", sunrise: "06:44", dhuhr: "12:11", asr: "15:17", maghrib: "17:38", isha: "19:08" }, "Makkah");
assert.strictEqual(mins(mk.isha) - mins(mk.maghrib), 90, "Makkah Isha is 90 minutes after Maghrib");
console.log("ok   Makkah offline matches AlAdhan, Isha by 90 minutes");

/* 3. Umm Al-Qura in Ramadan: 120 minutes after Maghrib, like AlAdhan (v8.7.26) */
var ram = calc({ method: UAQ, tz: 3, apl: { islamic: { toHijri: function () { return { y: 1448, m: 9, d: 5 }; } } } })("2026-02-20", 21.3891, 39.8579);
assert.strictEqual(mins(ram.isha) - mins(ram.maghrib), 120, "Ramadan: Isha is 120 minutes after Maghrib");
var shab = calc({ method: UAQ, tz: 3, apl: { islamic: { toHijri: function () { return { y: 1448, m: 8, d: 5 }; } } } })("2026-02-20", 21.3891, 39.8579);
assert.strictEqual(mins(shab.isha) - mins(shab.maghrib), 90, "Sha'ban: back to 90 minutes");
console.log("ok   Umm Al-Qura: 120 minutes in Ramadan, 90 outside it");

/* 4. London in June: the sun never reaches 18 degrees, so Fajr and Isha follow the high-latitude rule.
   AlAdhan is asked for angle-based online (its default), so the offline day must use the same portion and not a
   fixed seventh (that gave 03:40 against the real 02:31 - v8.9.108). */
var lj = calc({ method: MWL, tz: 1 })("2026-06-21", 51.5074, -0.1278);
near(lj, { fajr: "02:31", sunrise: "04:43", dhuhr: "13:02", asr: "17:25", maghrib: "21:22", isha: "23:27" }, "London June");
console.log("ok   London in June: the offline day matches AlAdhan (angle-based portion of the night)");
/* the saved high-latitude setting is followed: 2 = a seventh of the night, 1 = half of it */
var sev = calc({ method: MWL, tz: 1, hl: 2 })("2026-06-21", 51.5074, -0.1278);
var half = calc({ method: MWL, tz: 1, hl: 1 })("2026-06-21", 51.5074, -0.1278);
assert.ok(mins(sev.fajr) > mins(lj.fajr), "a seventh of the night gives a later Fajr than the angle portion");
assert.ok(mins(half.fajr) < mins(sev.fajr), "half the night puts Fajr earlier still (further before sunrise)");
assert.strictEqual(half.dhuhr, lj.dhuhr, "the rule moves only Fajr and Isha");
console.log("ok   the high-latitude setting (half, a seventh, angle) is followed offline too");

/* 5. a far-north city in December: no crash, no NaN, and the times stay in order */
var tromso = calc({ method: MWL, tz: 1 })("2026-12-04", 69.6492, 18.9553);
var order = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];
order.forEach(function (k) { assert.ok(/^\d\d:\d\d$/.test(String(tromso[k])), "Tromso " + k + " is a time, got " + tromso[k]); });
/* AlAdhan collapses sunrise, Dhuhr and Maghrib at noon in the polar night (11:34); Asr falls after them */
assert.ok(mins(tromso.fajr) <= mins(tromso.sunrise) && mins(tromso.sunrise) <= mins(tromso.dhuhr), "Fajr, sunrise, Dhuhr in order");
assert.strictEqual(tromso.sunrise, tromso.dhuhr, "polar night: sunrise sits at solar noon");
console.log("ok   Tromso (the sun never reaches 18 degrees): finite times, still in order");

/* 6. the Asr rule: Hanafi (school 1) is later than the standard rule */
var std = calc({ method: EGYPT, tz: 2, school: 0 })("2026-12-04", 30.0444, 31.2357);
var han = calc({ method: EGYPT, tz: 2, school: 1 })("2026-12-04", 30.0444, 31.2357);
assert.ok(mins(han.asr) > mins(std.asr), "Hanafi Asr after the standard Asr");
assert.strictEqual(han.fajr, std.fajr, "the Asr rule does not move Fajr");
console.log("ok   Hanafi Asr is later, and only Asr moves");

/* 7. a bad day string is refused, not guessed */
assert.strictEqual(calc({ method: EGYPT, tz: 2 })("not-a-date", 30.0444, 31.2357), null, "a broken date gives null");
console.log("ok   a broken date returns null");
