/* node tests/timers-shared.test.js - ramadan.js and listen-time.js run on APL.timers (fallback: setInterval), and the listening count / saving still work. */
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
function read(f) { return fs.readFileSync(path.join(__dirname, "..", "app", "js", f), "utf8"); }
var R = read("ramadan.js");
assert.ok(!/global\.setInterval\(rwLive/.test(R) && /rwEvery\("ramadanLive", 1500, rwLive\)/.test(R) && /rwEvery\("ramadanCount", 30000/.test(R), "ramadan timers moved to APL.timers");
assert.ok(/else global\.setInterval\(fn, ms\)/.test(R), "fallback kept");
/* listen-time: load with stubs */
var reg = {}, store = {}, playing = true, now = 1000000;
var APL = { timers: { every: function (n, ms, fn, o) { reg[n] = { ms: ms, fn: fn, o: o }; } }, today: function () { return "2026-12-04"; }, radio: { state: function () { return { playing: playing }; } } };
var win = { APL: APL, localStorage: { getItem: function (k) { return k in store ? store[k] : null; }, setItem: function (k, v) { store[k] = v; } }, addEventListener: function () {}, setInterval: function () { throw new Error("raw setInterval used"); } };
var doc = { querySelectorAll: function () { return []; }, addEventListener: function () {}, hidden: true };
var RealDate = Date; var clock = { t: now };
function FakeDate() { return new RealDate(clock.t); } FakeDate.now = function () { return clock.t; };
new Function("window", "document", "Date", read("listen-time.js"))(win, doc, FakeDate);
assert.ok(reg.listenTime && reg.listenTime.ms === 2000 && reg.listenTime.o && reg.listenTime.o.hidden === true, "listen tick registered, runs while hidden (radio keeps playing)");
reg.listenTime.fn(); clock.t += 2000; reg.listenTime.fn(); clock.t += 2000; reg.listenTime.fn();
var tot = APL.listenTime.totals(); assert.strictEqual(tot.day, 4000, "two 2 s steps counted: " + tot.day);
playing = false; clock.t += 2000; reg.listenTime.fn(); assert.strictEqual(APL.listenTime.totals().day, 4000, "not counted when nothing plays");
clock.t += 11000; playing = true; reg.listenTime.fn(); playing = false; clock.t += 2000; reg.listenTime.fn();
assert.ok(store["apl.listen.v1"] && /"2026-12-04":/.test(store["apl.listen.v1"]), "saved when playing stops / after 10 s");
console.log("ok   ramadan + listen-time on APL.timers; count and save unchanged");
