/* node tests/night-dim.test.js - night dimming: one implementation, and it obeys the nightDim pref.
   off = no shade at all, "sun" = Maghrib to Fajr, "21" = 21:00 to Fajr (not a hard-coded 6 AM). */
"use strict";
var fs = require("fs"), assert = require("assert");
var dir = __dirname + "/../app/";
var ux = fs.readFileSync(dir + "js/ux-extras.js", "utf8");
var css = fs.readFileSync(dir + "css/custom.css", "utf8");
var prayer = fs.readFileSync(dir + "js/prayer.js", "utf8");

/* ---- the source of truth: the real nightOn() out of ux-extras.js, run against a fake clock ---- */
var m = ux.match(/function nightOn\(\) \{[\s\S]*?\n    \}/);
assert.ok(m, "nightOn() found in js/ux-extras.js");
var src = m[0];

var FAJR_H = 5, FAJR_M = 8;                    // the saved Fajr
var MAGH_H = 16, MAGH_M = 56;                  // the saved Maghrib
function at(h, mi) { return new Date(2026, 11, 11, h, mi || 0, 0); }
/* the window that contains `now`, the way APL.prayer.night() reports it: after midnight the night began yesterday */
function nightFor(now) {
  var base = new Date(now.getTime());
  if (now.getHours() < 12) base.setDate(base.getDate() - 1);
  return {
    start: new Date(base.getFullYear(), base.getMonth(), base.getDate(), MAGH_H, MAGH_M, 0),
    end: new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1, FAJR_H, FAJR_M, 0)
  };
}
function nightOn(pref, when) {
  var now = when;
  var FakeDate = function () { return now; };
  FakeDate.now = function () { return now.getTime(); };
  var sys = { pref: function () { return pref; } };
  var APL = { prayer: { night: function () { return nightFor(now); } } };
  var fn = new Function("sys", "APL", "Date", src + "\n return nightOn();")(sys, APL, FakeDate);
  return fn;
}

assert.equal(nightOn("off", at(2, 0)), false, "off at 02:00: no shade");
assert.equal(nightOn("off", at(22, 0)), false, "off at 22:00: no shade");
assert.equal(nightOn(false, at(22, 0)), false, "false at 22:00: no shade (old boolean pref)");
assert.equal(nightOn(undefined, at(22, 0)), false, "unset at 22:00: no shade");
console.log("ok   off / false / unset paint nothing, day or night");

assert.equal(nightOn("21", at(22, 0)), true, "21 at 22:00: shade on");
assert.equal(nightOn("21", at(2, 0)), true, "21 at 02:00: shade on (still before Fajr)");
assert.equal(nightOn("21", at(12, 0)), false, "21 at 12:00: no shade");
assert.equal(nightOn("21", at(5, 30)), false, "21 at 05:30: lifted at Fajr 05:08, not at a hard-coded 6 AM");
assert.equal(nightOn("22", at(21, 0)), false, "22 at 21:00: the chosen hour has not come yet");
console.log("ok   21 runs 21:00 to Fajr and lifts at Fajr");

assert.equal(nightOn("sun", at(22, 0)), true, "sun at 22:00: shade on");
assert.equal(nightOn("sun", at(2, 0)), true, "sun at 02:00: shade on");
assert.equal(nightOn("sun", at(12, 0)), false, "sun at 12:00: no shade");
console.log("ok   sun runs Maghrib to Fajr");

assert.equal(nightOn("banana", at(22, 0)), false, "an unusable value paints nothing");
console.log("ok   an unusable pref value paints nothing");

/* ---- one implementation only: the second shade must not come back ---- */
assert.ok(!/body\.night-dim::after/.test(css), "css: the night-dim::after layer is gone");
assert.ok(!/classList\.toggle\("night-dim"/.test(prayer), "js: nothing toggles the night-dim class any more");
assert.ok(/body\.night::before/.test(css), "css: the one remaining shade (body.night::before) is still there");
console.log("ok   one shade in the code: body.night::before, driven by nightOn()");
