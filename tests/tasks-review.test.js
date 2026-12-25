/* node tests/tasks-review.test.js - the three faults the owner named on the Tasks page (24 Dec 2026):
     1. "the 9:00 PM time shows wrong on the page"
     2. "the task order is not right"
     3. "the 'Missed' badge does not show right on tasks that have gone by"
   Each one is pinned to the rule that now holds: a row shows the time of its OWN instant, the badge follows that
   same instant, and a row with no instant sorts last instead of first. */
"use strict";
var fs = require("fs"), assert = require("assert");
var src = fs.readFileSync(__dirname + "/../app/js/tasks.js", "utf8");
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
    F.parse = R.parse; F.UTC = R.UTC;
    return F;
}
function load(fixedMs, seed) {
    var store = {};
    if (seed) store["apl.tasks.list"] = JSON.stringify(seed);
    var g = { localStorage: { getItem: function (k) { return store[k] === undefined ? null : store[k]; },
                              setItem: function (k, v) { store[k] = String(v); },
                              removeItem: function (k) { delete store[k]; } },
              document: { addEventListener: function () {}, hidden: false } };
    g.APL = { t: function (s, o) { return s; }, lang: "ar", toast: function () {},
        homeStatus: { set: function () {}, clear: function () {} },
        sys: { pref: function () { return undefined; }, onPref: function () {} },
        timers: { every: function () {} }, prayer: { list: function () { return [{ key: "dhuhr", time: "11:47" }]; } } };
    new Function("window", "document", "setTimeout", "setInterval", "Date", src)(
        g, g.document, function () {}, function () {}, clockAt(fixedMs));
    return g.APL.tasks;
}
function row(tasks, id) {
    var all = tasks.list(), i;
    for (i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
}
var NINE = new Date(2026, 11, 24, 22, 0, 0, 0).getTime();   /* Thu 24 Dec 2026, 22:00 local */

/* ---- 1. the time on the row is the time of the row's own instant ---- */
var T = load(NINE);
var daily = T.add({ title: "Daily 21", repeat: "daily", time: "21:00" });
T.snooze(daily.id, 15);
var r = row(T, daily.id);
assert.strictEqual(r.status, "upcoming", "a snoozed task is still ahead");
assert.strictEqual(r.time, "22:15", "the row shows the time it will ring (22:15), not the task's own 21:00");
assert.strictEqual(T.hhmm(r.time), "10:15 م", "and reads as a quarter past ten at night");
var nx = T.next();
assert.strictEqual(nx.time, r.time, "the Home card and the row name the same minute");
console.log("ok   a snoozed task shows the time it will actually ring, on the row and on the Home card");

/* ---- 2. a stored time is read as the half of the day it was saved in ---- */
var legacy = load(NINE, [
    { id: "L1", title: "Legacy evening", date: "2026-12-24", time: "9:00 م", repeat: "once", done: false },
    { id: "L2", title: "Legacy am", date: "2026-12-24", time: "9:00 AM", repeat: "once", done: false },
    { id: "L3", title: "Arabic digits", date: "2026-12-24", time: "٩:٠٠ م", repeat: "once", done: false }
]);
assert.strictEqual(row(legacy, "L1").time, "21:00", "9:00 م is nine at night, not nine in the morning");
assert.strictEqual(legacy.hhmm(row(legacy, "L1").time), "9:00 م", "and it reads that way");
assert.strictEqual(row(legacy, "L2").time, "09:00", "9:00 AM stays nine in the morning");
assert.strictEqual(row(legacy, "L3").time, "21:00", "Arabic-Indic digits are read too");
assert.strictEqual(row(legacy, "L1").status, "overdue", "nine at night on the 24th has gone by at 22:00");
assert.ok(row(legacy, "L2").at && row(legacy, "L2").at.getTime() < NINE, "and its instant is real, not null");
console.log("ok   a time saved as '9:00 م' reads as 9:00 at night, with a real instant");

/* ---- 3. the badge follows the instant ---- */
var B = load(new Date(2026, 11, 24, 20, 0, 0, 0).getTime());
var ahead = B.add({ title: "Tonight", date: "2026-12-24", time: "21:00" });
var past = B.add({ title: "This morning", date: "2026-12-24", time: "09:00" });
assert.strictEqual(row(B, ahead.id).status, "upcoming", "21:00 at 20:00 is still ahead: no 'Missed'");
assert.strictEqual(row(B, past.id).status, "overdue", "09:00 at 20:00 has gone by: 'Missed'");
/* the same two an hour later */
var B2 = load(new Date(2026, 11, 24, 22, 0, 0, 0).getTime());
B2.add({ title: "Tonight", date: "2026-12-24", time: "21:00" });
assert.strictEqual(B2.list()[0].status, "overdue", "and at 22:00 the 21:00 task wears 'Missed'");
console.log("ok   'Missed' sits on a row whose time really went by, and on no other");

/* ---- 4. a row with no instant sorts last, never first ---- */
var S = load(NINE, [
    { id: "bad", title: "Broken", date: "24/12/2026", time: "21:00", repeat: "once", done: false },
    { id: "ok1", title: "Ahead", date: "2026-12-24", time: "23:30", repeat: "once", done: false }
]);
var order = S.list().map(function (x) { return x.id; });
assert.strictEqual(order[order.length - 1], "bad", "the row with no instant is last, not above a real row: " + order.join(","));
console.log("ok   a row whose instant cannot be built goes last, not to the top");

/* ---- 5. two rows at the same minute keep the order they were saved in ---- */
var Q = load(new Date(2026, 11, 24, 20, 0, 0, 0).getTime());
var q1 = Q.add({ title: "First", date: "2026-12-24", time: "21:00" });
var q2 = Q.add({ title: "Second", date: "2026-12-24", time: "21:00" });
var q3 = Q.add({ title: "Third", date: "2026-12-24", time: "21:00" });
var ids = Q.list().map(function (x) { return x.id; }).join(",");
assert.strictEqual(ids, [q1.id, q2.id, q3.id].join(","), "the same minute keeps the saved order");
assert.strictEqual(Q.list().map(function (x) { return x.id; }).join(","), ids, "and the same order on the next read");
console.log("ok   tasks at the same minute keep the order they were saved in, every time");
