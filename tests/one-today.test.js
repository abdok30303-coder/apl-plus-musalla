/* node tests/one-today.test.js - tasks.js and kid-limits.js take their "today" from APL.today (the city's day),
   like qada, khatma and the tracker (audit item 2). A TV set to another zone used to show two different days. */
"use strict";
var fs = require("fs"), assert = require("assert");
function grab(file, re, name) {
    var src = fs.readFileSync(__dirname + "/../app/js/" + file, "utf8"), m = re.exec(src);
    assert.ok(m, name + " found in " + file);
    return m[0];
}
function p2(n) { return (n < 10 ? "0" : "") + n; }
function pad(n) { return (n < 10 ? "0" : "") + n; }
function dateToIso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }

var tasksFn = grab("tasks.js", /    function todayKey\(\) \{[\s\S]*?\n    \}\n/, "todayKey");
var todayKey = new Function("APL", "dateToIso", tasksFn + "\nreturn todayKey;");
var kidFn = grab("kid-limits.js", /    function dayKey\(\) \{[\s\S]*?\n        var d = new Date\(\); return [^\n]*\}\n/, "dayKey");
var dayKey = new Function("APL", "p2", kidFn + "\nreturn dayKey;");

var device = dateToIso(new Date());
var city = "2031-07-09";   /* a day that is certainly not the device's */
assert.notStrictEqual(device, city);
assert.strictEqual(todayKey({ today: function () { return city; } }, dateToIso)(), city, "tasks follow APL.today");
assert.strictEqual(dayKey({ today: function () { return city; } }, p2)(), city, "the kid limit follows APL.today");
console.log("ok   tasks and the kid limit use the city's day");
assert.strictEqual(todayKey({}, dateToIso)(), device, "no APL.today: the device date");
assert.strictEqual(dayKey({}, p2)(), device, "no APL.today: the device date (kid)");
assert.strictEqual(todayKey({ today: function () { return "garbage"; } }, dateToIso)(), device, "a malformed answer falls back");
assert.strictEqual(dayKey({ today: function () { throw new Error("x"); } }, p2)(), device, "a throwing APL.today falls back");
console.log("ok   without a usable APL.today both fall back to the device date");
