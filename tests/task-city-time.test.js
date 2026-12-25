/* node tests/task-city-time.test.js - a Dhuhr task's time is built in the CITY's zone (APL.prayer.atTime), and a
   time the owner typed is the device's own clock (v8.9.284: the clock the Home screen shows him). Summer date on
   purpose. */
"use strict";
var fs = require("fs"), assert = require("assert");
var src = fs.readFileSync(__dirname + "/../app/js/tasks.js", "utf8");
function grab(re, n) { var m = re.exec(src); assert.ok(m, n + " found"); return m[0]; }
var atSrc = grab(/    function at\(dayIso, hhmm, city\) \{[\s\S]*?\n    \}\n/, "at");
var ttSrc = grab(/    function taskTime\(t, dayIso\) \{[\s\S]*?\n    \}\n/, "taskTime");
function pad(n) { return (n < 10 ? "0" : "") + n; }
var calls = [];
var APL = { prayer: {
    atTime: function (d, hm) { calls.push([d, hm]); return new Date(Date.UTC(2026, 6, 1, 13, 55)); },   /* a fixed city instant */
    list: function (d) { return [{ key: "fajr", time: "04:00" }, { key: "dhuhr", time: "13:02" }]; } } };
var f = new Function("APL", "pad", atSrc + ttSrc + "\nreturn { at: at, taskTime: taskTime };")(APL, pad);
var w = f.at("2026-07-01", "16:55", true);
assert.strictEqual(w.toISOString(), "2026-07-01T13:55:00.000Z", "at(..., city) returns what the city function gives");
assert.deepStrictEqual(calls[0], ["2026-07-01", "16:55"], "and asked it for the same day and time");
console.log("ok   a Dhuhr task's time is built by the city's atTime");
/* v8.9.284: a time the owner typed is the device's own clock - the one the Home screen shows him - so at() leaves
   the city function alone for it */
var typed = f.at("2026-07-01", "21:00");
assert.strictEqual(calls.length, 1, "a typed time never asks the city");
assert.ok(typed.getHours() === 21 && typed.getMinutes() === 0, "a typed 21:00 is 21:00 on the device's clock");
console.log("ok   a time the owner typed is the device's own clock");
assert.strictEqual(f.taskTime({ rel: "dhuhr", relMin: 30, time: "12:00" }, "2026-07-01"), "12:32", "Dhuhr task = the city's Dhuhr minus 30");
console.log("ok   a Dhuhr task takes the city's Dhuhr");
/* without prayer times: the device wall time (fallback) */
var f2 = new Function("APL", "pad", atSrc + ttSrc + "\nreturn { at: at, taskTime: taskTime };")({}, pad);
var d = f2.at("2026-07-01", "16:55");
assert.ok(d.getHours() === 16 && d.getMinutes() === 55, "fallback is the device's own 16:55");
assert.strictEqual(f2.taskTime({ rel: "dhuhr", time: "12:00" }, "2026-07-01"), "12:00", "no list: the stored time");
console.log("ok   no prayer times: the stored time and the device clock");
