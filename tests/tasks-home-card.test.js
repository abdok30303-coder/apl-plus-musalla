/* v8.9.140: the Home Screen "next task" card is read at a glance, so it must name the task that really comes next,
   and its countdown must follow the clock. The manager's screenshot (10 Dec 2026, 11:40 PM) showed the card on the
   Friday Al-Kahf reminder at 9:00 with "10 h 21 min left" while a daily task at 00:50 was only two hours away.
   Both the card and the Tasks list read the same next(), so the order is fixed in one place - this test pins it. */
"use strict";
var fs = require("fs"), assert = require("assert");
var src = fs.readFileSync(__dirname + "/../app/js/tasks.js", "utf8");

function clockAt(clock) {
    var R = Date, get = (typeof clock === "number") ? function () { return clock; } : function () { return clock.ms; };
    function F() {
        if (!arguments.length) return new R(get());
        if (arguments.length === 1) return new R(arguments[0]);
        return new R(arguments[0], arguments[1], arguments[2] || 1, arguments[3] || 0,
                     arguments[4] || 0, arguments[5] || 0, arguments[6] || 0);
    }
    F.prototype = R.prototype;
    F.now = function () { return get(); };
    F.parse = R.parse;
    F.UTC = R.UTC;
    return F;
}
function load(clock) {
    var store = {}, shown = {}, timers = [];
    var g = {
        localStorage: { getItem: function (k) { return store[k] === undefined ? null : store[k]; },
                        setItem: function (k, v) { store[k] = String(v); },
                        removeItem: function (k) { delete store[k]; } },
        document: { addEventListener: function () {}, hidden: false }
    };
    g.APL = {
        lang: "ar",
        t: function (s, o) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return o && o[k] !== undefined ? o[k] : m; }); },
        toast: function () {},
        homeStatus: {
            set: function (id, html, order) { shown[id] = { html: html, order: order }; },
            clear: function (id) { delete shown[id]; }
        },
        sys: { pref: function () { return undefined; }, onPref: function () {} },
        timers: { every: function (name, ms, fn) { timers.push({ name: name, ms: ms, fn: fn }); }, cancel: function () {} },
        prayer: { list: function () { return [{ key: "dhuhr", time: "11:47" }]; } }
    };
    new Function("window", "document", "setTimeout", "setInterval", "Date", src)(
        g, g.document, function () {}, function () {}, clockAt(clock));
    return { api: g.APL.tasks, shown: shown, timers: timers };
}

/* Thursday 11 June 2026, 22:39 - the moment in the manager's screenshot */
var clock = { ms: new Date(2026, 5, 11, 22, 39, 0, 0).getTime() };
var M = load(clock);
M.api.add({ title: "Friday: read Surat Al-Kahf", repeat: "weekly", wd: 5, time: "09:00" });
M.api.add({ title: "Friday: send blessings", repeat: "weekly", wd: 5, time: "10:00" });
M.api.add({ title: "Friday: Dhuhr is near", repeat: "weekly", wd: 5, time: "11:15" });
M.api.add({ title: "Work / Meeting", repeat: "daily", time: "00:50" });
M.api.add({ title: "Work / Meeting", repeat: "daily", time: "18:00" });
M.api.add({ title: "Work / Meeting", repeat: "daily", time: "21:00" });

var nx = M.api.next();
assert(nx, "there is a next task");
assert.strictEqual(nx.time, "00:50", "the next task is the one at 00:50, not the Friday reminder at 09:00");
assert.strictEqual(nx.targetDay, "2026-06-12", "and it is tomorrow's occurrence, right after midnight");
assert.strictEqual(nx.status, "upcoming", "it is upcoming, so the card counts down to it");

/* the card itself: the same task, the same time, a countdown that matches */
M.api.render();
var card = M.shown.tasks && M.shown.tasks.html;
assert(card, "the Home card was drawn");
assert(card.indexOf("12:50") >= 0, "the card shows 12:50 in the morning: " + card);
assert(card.indexOf("Work / Meeting") >= 0, "and the task it belongs to");
assert(card.indexOf("2 h 11 min left") >= 0, "with the countdown to it (2 h 11 min from 22:39)");
assert(card.indexOf("Al-Kahf") < 0, "the Friday reminder is not on the card: something is closer");

/* the countdown follows the clock, it is not frozen at the first paint */
clock.ms += 40 * 60000;
M.api.render();
var later = M.shown.tasks && M.shown.tasks.html;
assert(later && later !== card, "the card is redrawn when time moves");
assert(later.indexOf("1 h 31 min left") >= 0, "40 minutes later the countdown says 1 h 31 min: " + later);

/* and it redraws by itself: the tasks tick is on the shared 15 s timer */
var tick = M.timers.filter(function (t) { return t.name === "tasks-tick"; })[0];
assert(tick, "the tasks tick is registered on the shared timer");
assert.strictEqual(tick.ms, 15000, "every 15 s, so the countdown is never more than a minute behind");
clock.ms += 60000;
tick.fn();
assert(M.shown.tasks.html.indexOf("1 h 30 min left") >= 0, "and the tick redraws the card with the new countdown");
/* the card writes the time with the same rule as the list: the half of the day comes from the hour, never from the
   digits. 00:50 is half past midnight (12:50 ص), and noon is 12:00 م - the manager read the harness as "12:50 م"
   (11:44 PM), so this is pinned for both halves. */
[["00:50", "12:50", "ص"], ["09:00", "9:00", "ص"], ["12:00", "12:00", "م"], ["21:00", "9:00", "م"]].forEach(function (c) {
    var p = M.api.clockParts(c[0]);
    assert.strictEqual(p.t + " " + p.s, c[1] + " " + c[2], c[0] + " reads as " + c[1] + " " + c[2] + ", got " + p.t + " " + p.s);
    assert.strictEqual(M.api.hhmm(c[0]), c[1] + " " + c[2], "and the list's own formatter agrees for " + c[0]);
});

/* and the card for a task right after midnight says ص, not م */
clock.ms = new Date(2026, 5, 11, 22, 39, 0, 0).getTime();
M.api.render();
var midnightCard = M.shown.tasks.html;
assert(midnightCard.indexOf("12:50") >= 0, "the card shows 12:50");
assert(/<span class="hc__s">\s*ص\s*<\/span>/.test(midnightCard), "with the morning half: " + midnightCard);

console.log("ok   the Home card names the nearest task and its countdown keeps up with the clock");
