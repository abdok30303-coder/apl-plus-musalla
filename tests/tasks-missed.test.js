/* node tests/tasks-missed.test.js - a repeating task whose time passed today and was not ticked
   is a miss, not "upcoming tomorrow" (review 5/25). A one-time task whose time passed is overdue
   already, and this test pins that too (review 4/18 claimed it vanished). */
"use strict";
var fs = require("fs"), assert = require("assert"), src = fs.readFileSync(__dirname + "/../app/js/tasks.js", "utf8");
function load() {
    var store = {};
    var g = { localStorage: { getItem: function (k) { return store[k] === undefined ? null : store[k]; }, setItem: function (k, v) { store[k] = String(v); } },
        document: { addEventListener: function () {}, hidden: false } };
    g.APL = { t: function (s) { return s; }, lang: "en", toast: function () {}, homeStatus: { set: function () {}, clear: function () {} },
        sys: { pref: function () { return undefined; }, onPref: function () {} },
        timers: { every: function () {} }, prayer: { list: function () { return []; } } };
    new Function("window", "document", "setTimeout", "setInterval", src)(g, g.document, function () {}, function () {});
    g.APL.tasks._store = store; return g.APL.tasks;
}
function hhmm(d) { return (d.getHours() < 10 ? "0" : "") + d.getHours() + ":" + (d.getMinutes() < 10 ? "0" : "") + d.getMinutes(); }
var T = load();
/* a time that is certainly behind the clock today (and not midnight-crossing) */
var past = new Date(Date.now() - 2 * 3600000);
if (past.getDate() !== new Date().getDate()) { console.log("ok   skipped: less than 2h into the day"); process.exit(0); }
var daily = T.add({ title: "Daily duha", repeat: "daily", time: hhmm(past) });
var item = T.list().filter(function (x) { return x.id === daily.id; })[0];
assert.ok(item, "the daily task is in the list");
assert.strictEqual(item.status, "overdue", "a daily task missed today shows as missed, not upcoming");
assert.strictEqual(item.today, true, "and it is still today's");
assert.ok(item.at && item.at.getTime() <= Date.now(), "its time is in the past");
console.log("ok   a daily task whose time passed is missed (overdue), not moved to tomorrow");

/* the widget's "next" line answers "what comes next": it takes the next occurrence that is still ahead, even when
   the row for today's occurrence is a miss. The miss itself is not lost - missed() names it, and the list shows it
   with the "Missed" badge (v8.9.140: the card used to name a task hours away while a nearer one was already missed). */
var nxt = T.next();
assert.ok(nxt && nxt.id === daily.id, "next() names the task's next occurrence, not a task further away");
assert.strictEqual(nxt.time, hhmm(past), "at its own time");
assert.ok(nxt.ms > 0 && nxt.ms <= 24 * 3600 * 1000, "and it is the next one, less than a day ahead");
assert.strictEqual(nxt.today, false, "tomorrow's, because today's went by");
var m = T.missed();
assert.ok(m && m.id === daily.id, "missed() names the task whose time passed");
assert.strictEqual(m.status, "overdue", "and it is the overdue one");
console.log("ok   next() points at the next occurrence ahead, missed() names the miss");

/* ticking it clears the miss: the task goes back to tomorrow */
T.toggleDone(daily.id);
var after = T.list().filter(function (x) { return x.id === daily.id; })[0];
assert.strictEqual(after.done, true, "ticked for today");
assert.strictEqual(after.status, "upcoming", "after ticking, the next occurrence is tomorrow's");
assert.strictEqual(after.tomorrow, true, "tomorrow");
console.log("ok   ticking it clears the miss and shows tomorrow");

/* one-time task in the past: overdue, never null (review 4/18) */
var T2 = load();
var once = T2.add({ title: "Once", date: T2.todayKey(), time: hhmm(past) });
var o = T2.list().filter(function (x) { return x.id === once.id; })[0];
assert.ok(o, "the one-time task is in the list");
assert.strictEqual(o.status, "overdue", "a one-time task past its time is overdue");
console.log("ok   a one-time task past its time is overdue (not hidden)");
