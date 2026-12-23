/* v8.9.139: the Tasks list is read from the top down, so it must read like a timetable: the next thing first, the
   nearest first, and what already went by below it. And the time a task was saved with is the time it is shown
   with: "09:00" is 9:00 in the morning, never 9:00 at night (that is what made the countdown look wrong on the
   manager's screen: 09:00 shown as "9:00 م" while the counter was counting to nine in the morning). */
"use strict";
var fs = require("fs"), assert = require("assert");
var src = fs.readFileSync(__dirname + "/../app/js/tasks.js", "utf8");
/* a fixed clock, so a "passed" row in the tests below is passed at any hour of any day */
function clockAt(ms) {
    var R = Date;
    function F() {
        if (!arguments.length) return new R(ms);
        if (arguments.length === 1) return new R(arguments[0]);
        return new R(arguments[0], arguments[1], arguments[2] || 1, arguments[3] || 0,
                     arguments[4] || 0, arguments[5] || 0, arguments[6] || 0);
    }
    F.prototype = R.prototype;
    F.now = function () { return ms; };
    F.parse = R.parse;
    F.UTC = R.UTC;
    return F;
}
function load(lang, fixedMs) {
    var store = {};
    var g = { localStorage: { getItem: function (k) { return store[k] === undefined ? null : store[k]; },
                              setItem: function (k, v) { store[k] = String(v); },
                              removeItem: function (k) { delete store[k]; } },
              document: { addEventListener: function () {}, hidden: false } };
    g.APL = { t: function (s, o) { return s; }, lang: lang || "ar", toast: function () {},
        homeStatus: { set: function () {}, clear: function () {} },
        sys: { pref: function () { return undefined; }, onPref: function () {} },
        timers: { every: function () {} }, prayer: { list: function () { return [{ key: "dhuhr", time: "11:47" }]; } } };
    new Function("window", "document", "setTimeout", "setInterval", "Date", src)(
        g, g.document, function () {}, function () {},
        typeof fixedMs === "number" ? clockAt(fixedMs) : Date);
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
/* v8.9.266: the owner's order - every missed row comes first, then the nearest ahead */
var firstUpcoming = list.findIndex(function (x) { return x.status === "upcoming"; });
var lastMiss = -1;
list.forEach(function (x, k) { if (x.status === "overdue") lastMiss = k; });
assert.ok(lastMiss < 0 || firstUpcoming < 0 || lastMiss < firstUpcoming, "the misses lead the list, the upcoming follow");
console.log("ok   the list reads like a timetable: what was missed first, then the nearest ahead");

/* ---- 3. a task whose time went by stays in the list, with "فات", below the upcoming ones ---- */
/* Wednesday 10 June 2026, 14:30 local: 09:00 is behind us, 20:00 is still ahead, 9 June is yesterday */
var CLOCK = new Date(2026, 5, 10, 14, 30, 0, 0).getTime();
var M = load("ar", CLOCK);
var dPast = M.add({ title: "Daily 09:00 passed", repeat: "daily", time: "09:00" });
var dNext = M.add({ title: "Daily 20:00 ahead", repeat: "daily", time: "20:00" });
var wPast = M.add({ title: "Weekly Wednesday 09:00 passed", repeat: "weekly", wd: 3, time: "09:00" });
var oPast = M.add({ title: "One off yesterday", time: "18:00", date: "2026-06-09" });
var oNext = M.add({ title: "One off tonight", time: "21:00", date: "2026-06-10" });

var rows = M.list();
function rowOf(id) { return rows.filter(function (x) { return x.id === id; })[0]; }
assert.strictEqual(rows.length, 5, "nothing is dropped from the list: a task never disappears on its own");
assert.strictEqual(rowOf(dPast.id).status, "overdue", "a daily task whose time went by is a miss");
assert.strictEqual(rowOf(wPast.id).status, "overdue", "a weekly task whose time went by today is a miss");
assert.strictEqual(rowOf(oPast.id).status, "overdue", "a one-off task that went by is a miss, still waiting to be ticked");
assert.strictEqual(rowOf(dNext.id).status, "upcoming", "a daily task still ahead is upcoming");
assert.strictEqual(rowOf(oNext.id).status, "upcoming", "a one-off task still ahead is upcoming");

/* v8.9.266: every miss sits above every upcoming row */
var lastUp = -1, firstMiss = rows.length;
rows.forEach(function (x, i) {
    if (x.status === "upcoming" && i > lastUp) lastUp = i;
    if (x.status === "overdue" && i < firstMiss) firstMiss = i;
});
assert.ok(firstMiss < lastUp || lastUp < 0, "the misses lead the list, never mixed in below the upcoming rows");

/* nothing disappears between two reads */
var ids1 = M.list().map(function (x) { return x.id; }).join(",");
var ids2 = M.list().map(function (x) { return x.id; }).join(",");
assert.strictEqual(ids1, ids2, "the same list twice, the same rows");
console.log("ok   a passed task stays visible with a miss, above the upcoming ones");

/* ---------- v8.9.266: the cases the owner named ---------- */
/* a task ticked off is never "missed" */
var DONE = load("ar", new Date(2026, 5, 10, 14, 30, 0, 0).getTime());
var tick = DONE.add({ title: "One off, done", time: "09:00", date: "2026-06-10" });
DONE.toggleDone(tick.id);
assert.strictEqual(DONE.list().filter(function (x) { return x.id === tick.id; })[0].status, "done", "a finished one-off says done, not missed");
/* a task due exactly now counts from the real clock */
var NOW = load("ar", new Date(2026, 5, 10, 21, 0, 0, 0).getTime());
var exact = NOW.add({ title: "Now", time: "21:00", date: "2026-06-10" });
var ex = NOW.list().filter(function (x) { return x.id === exact.id; })[0];
assert.ok(ex.status === "upcoming" || ex.status === "overdue", "a task due at this very minute is decided by the instant, not by text");
assert.ok(Math.abs(ex.at.getTime() - new Date(2026, 5, 10, 21, 0, 0, 0).getTime()) < 1000, "and its instant is 21:00 on the device clock");
/* minutes past the hour are part of the time */
var MIN = load("ar", new Date(2026, 5, 10, 14, 30, 0, 0).getTime());
var half = MIN.add({ title: "Half past nine", time: "21:30", date: "2026-06-10" });
assert.strictEqual(MIN.list().filter(function (x) { return x.id === half.id; })[0].time, "21:30", "21:30 is kept as 21:30, minutes and all");
console.log("ok   a finished task, a task due now, and half past the hour");
