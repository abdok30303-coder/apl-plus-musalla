/* v8.9.108 (review 1): the Ramadan chip counts on the city's day. Counting from the device's date made it a day
   off on a TV set to another zone, at the very boundary the chip exists to announce. */
var fs = require("fs");
var src = fs.readFileSync(__dirname + "/../app/js/ramadan.js", "utf8");
var fn = src.match(/function rwHijriAt\(plus\) \{[\s\S]*?\n    \}/)[0];
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }
function call(plus, cityDay) {
    var got = null;
    var APL = { today: cityDay === undefined ? undefined : function () { return cityDay; },
        islamic: { toHijri: function (y, m, d) { got = y + "-" + m + "-" + d; return { y: 1448, m: 9, d: 1 }; } } };
    var f = new Function("APL", fn + "; return rwHijriAt;")(APL);
    var r = f(plus);
    return { date: got, r: r };
}
var a = call(0, "2026-12-10");
ok(a.date === "2026-12-10", "the chip counts from the city's day (" + a.date + ")");
ok(a.r && a.r.m === 9, "and returns what the calendar says");
ok(call(1, "2026-12-10").date === "2026-12-11", "the night shift moves one day on the city's calendar");
ok(call(0, "2026-12-31").date === "2026-12-31", "a month end stays right");
ok(call(1, "2026-12-31").date === "2027-1-1", "and the day after it crosses the year (" + call(1, "2026-12-31").date + ")");
var dev = new Date(), devIso = dev.getFullYear() + "-" + (dev.getMonth() + 1) + "-" + dev.getDate();
ok(call(0, undefined).date === devIso, "without a city day it falls back to the device's date (" + devIso + ")");
ok(call(0, "not-a-date").date === devIso, "a malformed city day falls back instead of leaking through");
console.log(fails ? ("FAILED " + fails) : "PASS: the Ramadan chip counts on the city's day");
process.exit(fails ? 1 : 0);
