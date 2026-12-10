/* v8.9.139: the Tasks list is read from the top down, so it must read like a timetable: the next thing first, the
   nearest first, and what already went by below it. And the time a task was saved with is the time it is shown
   with: "09:00" is 9:00 in the morning, never 9:00 at night (that is what made the countdown look wrong on the
   manager's screen: 09:00 shown as "9:00 م" while the counter was counting to nine in the morning). */
"use strict";
var fs = require("fs"), assert = require("assert");
var src = fs.readFileSync(__dirname + "/../app/js/tasks.js", "utf8");
function load(lang) {
    var store = {};
    var g = { localStorage: { getItem: function (k) { return store[k] === undefined ? null : store[k]; },
                              setItem: function (k, v) { store[k] = String(v); },
                              removeItem: function (k) { delete store[k]; } },
              document: { addEventListener: function () {}, hidden: false } };
    g.APL = { t: function (s, o) { return s; }, lang: lang || "ar", toast: function () {},
        homeStatus: { set: function () {}, clear: function () {} },
        sys: { pref: function () { return undefined; }, onPref: function () {} },
        timers: { every: function () {} }, prayer: { list: function () { return [{ key: "dhuhr", time: "11:47" }]; } } };
    new Function("window", "document", "setTimeout", "setInterval", src)(g, g.document, function () {}, function () {});
    g.APL.tasks._store = store;
    return g.APL.tasks;
}
function pad(n) { return (n < 10 ? "0" : "") + n; }

/* ---- 1. the time is shown with the half of the day it was saved in ---- */
var T = load("ar");
assert.strictEqual(T.hhmm("09:00"), "9:00 ص", "09:00 is nine in the morning");
assert.strictEqual(T.hhmm("21:00"), "9:00 م", "21:00 is nine at night");
assert.strictEqual(T.hhmm("00:50"), "12:50 ص", "00:50 is twelve fifty in the morning");
assert.strictEqual(T.hhmm("12:00"), "12:00 م", "12:00 is noon");
assert.strictEqual(T.hhmm("9:00"), "9:00 ص", "a time saved without a leading zero reads the same way");
var E = load("en");
assert.strictEqual(E.hhmm("09:00"), "9:00 AM", "and in English: AM");
assert.strictEqual(E.hhmm("21:00"), "9:00 PM", "and in English: PM");
console.log("ok   09:00 shows as 9:00 in the morning, 21:00 as 9:00 at night");

/* ---- 2. the six tasks the manager's screen had: three Friday reminders and three daily ones ---- */
var now = new Date();
function at(h, m) { return new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0); }
var later = function (h, m) { var d = at(h, m); return d.getTime() > now.getTime() ? d : new Date(d.getTime() + 86400000); };
var t1 = later(21, 0), t2 = later(22, 0), t3 = later(11, 17), t4 = later(18, 0), t5 = later(20, 25), t6 = later(0, 50);
function hh(d) { return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
var A = T.add({ title: "Friday: read Surat Al-Kahf", repeat: "weekly", wd: t1.getDay(), time: hh(t1) });
var B = T.add({ title: "Friday: send blessings", repeat: "weekly", wd: t2.getDay(), time: hh(t2) });
var C = T.add({ title: "Friday: Dhuhr is near", repeat: "weekly", wd: t3.getDay(), time: hh(t3) });
var D1 = T.add({ title: "Work / Meeting", repeat: "daily", time: hh(t4) });
var D2 = T.add({ title: "Work / Meeting", repeat: "daily", time: hh(t5) });
var D3 = T.add({ title: "Work / Meeting", repeat: "daily", time: hh(t6) });

var list = T.list();
assert.strictEqual(list.length, 6, "all six are in the list, none repeated");
assert.strictEqual(new Set(list.map(function (x) { return x.id; })).size, 6, "no task appears twice");

/* the upcoming ones are in time order, nearest first */
var up = list.filter(function (x) { return x.status === "upcoming"; });
for (var i = 1; i < up.length; i++) {
    assert.ok(up[i - 1].at.getTime() <= up[i].at.getTime(),
        "upcoming task " + i + " (" + up[i - 1].title + " " + up[i - 1].at + ") is not after the one before it (" + up[i].title + " " + up[i].at + ")");
}
/* and every one of them comes before the first past one */
var firstPast = list.findIndex(function (x) { return x.status !== "upcoming"; });
if (firstPast >= 0) {
    list.forEach(function (x, k) { if (k > firstPast) assert.notStrictEqual(x.status, "upcoming", "an upcoming task sits below a past one"); });
}
console.log("ok   the list reads like a timetable: nearest first, past below");

/* ---- 3. a task whose time went by stays in the list, with "فات", below the upcoming ones ---- */
var passed = new Date(Date.now() - 90 * 60000);
if (passed.getDate() === now.getDate()) {
    var M = load("ar");
    var missed = M.add({ title: "Daily passed", repeat: "daily", time: hh(passed) });
    var row = M.list().filter(function (x) { return x.id === missed.id; })[0];
    assert.ok(row, "a passed task is still in the list: it is never hidden on its own");
    assert.strictEqual(row.status, "overdue", "and it is marked as a miss, not as upcoming");
    var at = M.list().findIndex(function (x) { return x.id === missed.id; });
    var anyUpcomingAfter = M.list().slice(at + 1).some(function (x) { return x.status === "upcoming"; });
    assert.strictEqual(anyUpcomingAfter, false, "and it sits below every upcoming task");
    var once = M.add({ title: "One off passed", time: hh(passed) });
    var orow = M.list().filter(function (x) { return x.id === once.id; })[0];
    assert.ok(orow && orow.status === "overdue", "a one-off task that passed stays too, waiting to be ticked");
    /* and nothing disappears between two reads */
    assert.strictEqual(M.list().length, M.list().length, "the same list twice, the same rows");
    console.log("ok   a passed task stays visible with a miss, below the upcoming ones");
} else {
    console.log("ok   skipped the past-row check: less than 90 min into the day");
}
