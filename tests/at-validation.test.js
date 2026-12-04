/* node tests/at-validation.test.js - prayer.js at(day, "HH:MM") refuses what is not a real time (audit item 3).
   "25:99", "24:00" and "2026-02-30" used to roll into another day silently. Summer dates are used on purpose:
   Egypt is +2 in December, so a wrong offset only shows in July. */
"use strict";
var fs = require("fs"), assert = require("assert");
var src = fs.readFileSync(__dirname + "/../app/js/prayer.js", "utf8");
var body = /\n    function at\(dayIso, hhmm\) \{[\s\S]*?\n    \}\n/.exec(src);
assert.ok(body, "at() found");
/* Cairo offset, DST from the last Friday of April to the last Thursday of October: a fixed July/December stand-in */
function cairoOffset(d) { var m = d.getUTCMonth(); return (m >= 4 && m <= 8 ? 3 : 2) * 3600000; }
var at = new Function("global", "cairoOffset", body[0].replace("function at", "var at = function") + "\nreturn at;")({ Date: Date }, cairoOffset);
var d = at("2026-07-01", "16:55");
assert.ok(d && d.toISOString() === "2026-07-01T13:55:00.000Z", "July 16:55 Cairo = 13:55Z, got " + (d && d.toISOString()));
console.log("ok   a summer time keeps the +3 offset");
assert.strictEqual(at("2026-12-04", "05:04").toISOString(), "2026-12-04T03:04:00.000Z");
console.log("ok   a winter time keeps +2");
assert.ok(at("2026-07-01", "00:05") && at("2026-07-01", "23:59"), "the day's edges are valid");
console.log("ok   00:05 and 23:59 are accepted");
["25:99", "24:00", "12:60", "99:00"].forEach(function (t) { assert.strictEqual(at("2026-07-01", t), null, t + " refused"); });
console.log("ok   out of range hours and minutes give null");
["2026-02-30", "2026-13-01", "2026-00-10", "2026-04-31", "26-07-01", "", null, "2026/07/01"].forEach(function (x) { assert.strictEqual(at(x, "12:00"), null, String(x) + " refused"); });
console.log("ok   impossible or malformed days give null");
assert.ok(at("2028-02-29", "12:00"), "29 Feb of a leap year is real");
assert.strictEqual(at("2027-02-29", "12:00"), null, "29 Feb of a non leap year is not");
console.log("ok   leap day handled");
assert.strictEqual(at("2026-07-01", ""), null); assert.strictEqual(at("2026-07-01", null), null);
console.log("ok   an empty time is still null");
