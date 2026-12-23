/* node tests/task-city-time.test.js - a task time is built in the CITY's zone (APL.prayer.atTime), and a Dhuhr task
   takes the city's Dhuhr (audit item 7). The device date is only the fallback. Summer date on purpose. */
"use strict";
var fs = require("fs"), assert = require("assert");
var src = fs.readFileSync(__dirname + "/../app/js/tasks.js", "utf8");
function grab(re, n) { var m = re.exec(src); assert.ok(m, n + " found"); return m[0]; }
var atSrc = grab(/    function at\(dayIso, hhmm, plain\) \{[\s\S]*?\n    \}\n/, "at");
var ttSrc = grab(/    function taskTime\(t, dayIso\) \{[\s\S]*?\n    \}\n/, "taskTime");
function pad(n) { return (n < 10 ? "0" : "") + n; }
var calls = [];
var APL = { prayer: {
    atTime: function (d, hm) { calls.push([d, hm]); return new Date(Date.UTC(2026, 6, 1, 13, 55)); },   /* a fixed city instant */
    list: function (d) { return [{ key: "fajr", time: "04:00" }, { key: "dhuhr", time: "13:02" }]; } } };
var f = new Function("APL", "pad", atSrc + ttSrc + "\nreturn { at: at, taskTime: taskTime };")(APL, pad);
var w = f.at("2026-07-01", "16:55");
assert.strictEqual(w.toISOString(), "2026-07-01T13:55:00.000Z", "at() returns what the city function gives");
assert.deepStrictEqual(calls[0], ["2026-07-01", "16:55"], "and asked it for the same day and time");
console.log("ok   a task time is built by the city's atTime");
assert.ok(f.at("2026-07-01", "21:00", true).getTime() !== Date.UTC(2026, 6, 1, 13, 55), "a clock time the owner typed is the device's own clock, not the prayer city's");
assert.strictEqual(f.taskTime({ rel: "dhuhr", relMin: 30, time: "12:00" }, "2026-07-01"), "12:32", "Dhuhr task = the city's Dhuhr minus 30");
console.log("ok   a Dhuhr task takes the city's Dhuhr");
/* without prayer times: the device wall time (fallback) */
var f2 = new Function("APL", "pad", atSrc + ttSrc + "\nreturn { at: at, taskTime: taskTime };")({}, pad);
var d = f2.at("2026-07-01", "16:55");
assert.ok(d.getHours() === 16 && d.getMinutes() === 55, "fallback is the device's own 16:55");
assert.strictEqual(f2.taskTime({ rel: "dhuhr", time: "12:00" }, "2026-07-01"), "12:00", "no list: the stored time");
console.log("ok   no prayer times: the stored time and the device clock");
