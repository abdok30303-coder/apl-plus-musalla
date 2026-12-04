/* node tests/tasks-snooze.test.js - snoozing a repeating task is a one-off; editing a prayer-linked task keeps its rule */
"use strict";
var fs = require("fs"), assert = require("assert"), src = fs.readFileSync(__dirname + "/../app/js/tasks.js", "utf8");
function load() {
  var store = {}, now = new Date();
  var g = { localStorage: { getItem: function (k) { return store[k] === undefined ? null : store[k]; }, setItem: function (k, v) { store[k] = String(v); } },
    document: { addEventListener: function () {}, hidden: false } };
  g.APL = { t: function (s) { return s; }, lang: "en", toast: function () {}, homeStatus: { set: function () {}, clear: function () {} },
    sys: { pref: function () { return undefined; }, onPref: function () {} },
    timers: { every: function () {} }, prayer: { list: function () { return [{ key: "dhuhr", time: "12:00" }]; } } };
  new Function("window", "document", "setTimeout", "setInterval", src)(g, g.document, function () {}, function () {});
  g.APL.tasks._store = store; return g.APL.tasks;
}
function raw(T) { return JSON.parse(T._store["apl.tasks.list"]); }
var T = load(), wdToday = new Date().getDay();
var rel = T.add({ title: "Friday prep", repeat: "weekly", wd: wdToday, time: "11:15", rel: "dhuhr", relMin: 30 });
/* the daily time must sit far enough ahead of the clock that a 60-minute snooze still lands before it;
   a hard-coded 08:00 made this test fail whenever it ran after 07:00 local time. */
function hhmmOf(d) { return (d.getHours() < 10 ? "0" : "") + d.getHours() + ":" + (d.getMinutes() < 10 ? "0" : "") + d.getMinutes(); }
var dailyTime = hhmmOf(new Date(Date.now() + 3 * 3600000));
var daily = T.add({ title: "Daily", repeat: "daily", time: dailyTime });
var once = T.add({ title: "Once", date: T.todayKey(), time: "23:50" });
var t0 = Date.now();
T.snooze(rel.id, 15); T.snooze(daily.id, 60); T.snooze(once.id, 15);
var r = raw(T), byId = {}; r.forEach(function (x) { byId[x.id] = x; });
assert.equal(byId[rel.id].rel, "dhuhr"); assert.equal(byId[rel.id].relMin, 30); assert.equal(byId[rel.id].time, "11:15");
assert.equal(byId[daily.id].time, dailyTime); assert.equal(byId[daily.id].repeat, "daily");
assert.ok(byId[rel.id].snoozeUntil >= t0 + 15 * 60000 - 1000 && byId[rel.id].snoozeUntil <= Date.now() + 15 * 60000 + 1000);
console.log("ok   snoozing a repeating task keeps its time and its before-Dhuhr rule");
assert.notEqual(byId[once.id].time, "23:50"); assert.equal(byId[once.id].snoozeUntil, undefined);
console.log("ok   a one-time task is still moved by the snooze");
var item = T.list().filter(function (x) { return x.id === daily.id; })[0];
assert.ok(item.at && Math.abs(item.at.getTime() - byId[daily.id].snoozeUntil) < 61000, "next occurrence is the snoozed alert");
console.log("ok   next occurrence of a snoozed repeating task is the snoozed time");
T.update(rel.id, { title: "Friday prep 2", date: byId[rel.id].date, repeat: "weekly", wd: wdToday, time: undefined, done: false, doneDate: "" });
var r2 = raw(T).filter(function (x) { return x.id === rel.id; })[0];
assert.equal(r2.rel, "dhuhr"); assert.equal(r2.relMin, 30); assert.equal(r2.title, "Friday prep 2");
console.log("ok   editing a prayer-linked task without touching the time keeps rel");
T.update(rel.id, { time: "09:00" });
r2 = raw(T).filter(function (x) { return x.id === rel.id; })[0];
assert.equal(r2.rel, undefined); assert.equal(r2.time, "09:00"); assert.equal(r2.snoozeUntil, undefined);
console.log("ok   a time typed by hand replaces the rule (and clears a pending snooze)");
var page = fs.readFileSync(__dirname + "/../app/js/tasks-page.js", "utf8");
assert.ok(page.indexOf("var keepRel = !!draft.rel && draft.hour === draft.hour0 && draft.minute === draft.minute0;") > 0 && page.indexOf("time: keepRel ? undefined : hhmm") > 0 && page.indexOf('rel: existing.rel || ""') > 0);
console.log("ok   edit form passes no time when a linked task's time is unchanged");
