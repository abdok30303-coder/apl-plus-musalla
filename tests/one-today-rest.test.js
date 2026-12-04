/* node tests/one-today-rest.test.js - the rest of audit item 2: listen-time, zakat, ramadan, home-status and the task snooze day
   take "today" from APL.today (the city's day) and fall back to the device date. */
"use strict";
var fs = require("fs"), assert = require("assert");
function src(f) { return fs.readFileSync(__dirname + "/../app/js/" + f, "utf8"); }
function grab(f, re, n) { var m = re.exec(src(f)); assert.ok(m, n + " in " + f); return m[0]; }
function pad(n) { return (n < 10 ? "0" : "") + n; }
function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
var device = iso(new Date()), city = "2031-07-09";
assert.notStrictEqual(device, city);
var good = { today: function () { return city; } };
var cases = [
    ["listen-time.js", /    function dayKey\(d\) \{[\s\S]*?\n    \}\n/, "dayKey", "dayKey", "APL,pad", function (f, A) { return f(A, pad)(); }, device],
    ["zakat.js", /    function todayIso\(\) \{[\s\S]*?\n        var d = new Date\(\); return[^\n]*\n/, "todayIso", "todayIso", "APL", function (f, A) { return f(A)(); }, device],
    ["ramadan.js", /    function dayKey\(\) \{[\s\S]*?\n        var d = new Date\(\); return[^\n]*\n/, "dayKey", "dayKey", "APL,p2", function (f, A) { return f(A, pad)(); }, device],
    ["home-status.js", /    function dayKey\(\) \{[\s\S]*?\n        var d = new Date\(\); return[^\n]*\n    \}\n/, "dayKey", "dayKey", "APL", function (f, A) { return f(A)(); }, null]
];
cases.forEach(function (c) {
    var code = grab(c[0], c[1], c[2]);
    if (c[0] === "zakat.js" || c[0] === "ramadan.js") { /* the extract stops at the return line: close the function */ code += c[0] === "zakat.js" ? "\n" : "\n"; }
    var tail = /\}\s*$/.test(code) ? "" : "\n    }";
    var f = new Function(c[4], code + tail + "\nreturn " + c[3] + ";");
    var args = c[4].split(",");
    function run(A) { return args.length === 2 ? f(A, pad) : f(A); }
    function call(A) { return run(A)(); }
    assert.strictEqual(call(good), city, c[0] + " follows APL.today");
    var fb = call({}), dev = new Date();
    var want = c[0] === "home-status.js" ? dev.getFullYear() + "-" + (dev.getMonth() + 1) + "-" + dev.getDate() : device;
    assert.strictEqual(fb, want, c[0] + " falls back to the device date");
    assert.strictEqual(call({ today: function () { throw new Error("x"); } }), want, c[0] + " survives a throwing APL.today");
    assert.strictEqual(call({ today: function () { return "garbage"; } }), want, c[0] + " ignores a malformed day");
    console.log("ok   " + c[0] + " uses the city's day, device date as the fallback");
});

/* the snooze day: the city's day of an instant, not the device's */
var tasksSrc = src("tasks.js");
function ex(re, n) { var m = re.exec(tasksSrc); assert.ok(m, n); return m[0]; }
var code = ex(/    function dateToIso\(d\) \{[\s\S]*?\n    \}\n/, "dateToIso") + ex(/    function todayKey\(\) \{[\s\S]*?\n    \}\n/, "todayKey") +
    ex(/    function cityDayOf\(date\) \{[\s\S]*?\n    \}\n/, "cityDayOf") + ex(/    function dayPlus\(offsetDays, baseIso\) \{[\s\S]*?\n    \}\n/, "dayPlus");
/* a city 14 hours ahead of UTC (Kiritimati-like): its midnight is 10:00Z the day before */
var OFF = 14 * 3600000;
var A = { today: function () { return "2031-07-09"; }, prayer: { atTime: function (day, hm) {
    var p = day.split("-"), q = hm.split(":");
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], +q[0], +q[1], 0) - OFF);
} } };
var cdo = new Function("APL", "pad", "at", code + ";return cityDayOf;")(A, pad, A.prayer.atTime);
/* 2031-07-09 23:30 in the city = 2031-07-09 09:30Z; the device (UTC here or anything else) may call it another day */
assert.strictEqual(cdo(new Date(Date.UTC(2031, 6, 9, 9, 30))), "2031-07-09", "an instant late in the city's day stays that day");
assert.strictEqual(cdo(new Date(Date.UTC(2031, 6, 9, 10, 30))), "2031-07-10", "10:30Z is already the next day in the city");
assert.strictEqual(cdo(new Date(Date.UTC(2031, 6, 8, 10, 0))), "2031-07-09", "the city's midnight starts the day");
console.log("ok   a snooze instant is placed on the city's day");
