/* v8.9.121: the light/dark fallback in launcher.js uses the user's own city, not a fixed Paris latitude.
   (A TV in Egypt used to come up dark at 09:44 and turn light when the real prayer times arrived.) */
process.env.TZ = "Africa/Cairo";
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var s = fs.readFileSync(path.join(__dirname, "..", "app", "js", "launcher.js"), "utf8");
var i = s.indexOf("/* Appearance: light, dark, or following the sun"), j = s.indexOf("    function applyTheme() {");
assert(i > 0 && j > i, "isNight found before applyTheme");
var code = s.slice(i, j);
assert(code.indexOf("48.85") === -1, "the fixed Paris latitude is gone");

function load(prayer) {
    var ctx = { APL: { prayer: prayer }, Date: Date, Math: Math };
    vm.runInNewContext(code + "; this.isNight = isNight;", ctx);
    return ctx.isNight;
}
function at(h, m) { return new Date(2026, 11, 5, h, m, 0); }        /* 5 December 2026, local */
var CAIRO = { lat: 30.0444, lon: 31.2357 };

/* 1. the real prayer times win when they are loaded */
var withTimes = load({
    list: function () { return [{ key: "sunrise", at: at(6, 35) }, { key: "maghrib", at: at(16, 55) }]; },
    city: function () { return CAIRO; }
});
assert.strictEqual(withTimes(at(9, 0)), false, "09:00 is day");
assert.strictEqual(withTimes(at(5, 0)), true, "05:00 is night");
assert.strictEqual(withTimes(at(17, 30)), true, "17:30 is night");

/* 2. the fallback (prayer times still loading) follows the city: 09:44 is DAY in Cairo in December.
      The old fixed Paris maths said night, which is why the screen came up dark and flipped a moment later. */
var fallback = load({ list: function () { return []; }, city: function () { return CAIRO; } });
assert.strictEqual(fallback(at(9, 44)), false, "09:44 is day in Cairo (the old maths said night)");
assert.strictEqual(fallback(at(9, 0)), false, "09:00 is day");
assert.strictEqual(fallback(at(5, 30)), true, "05:30 is night");
assert.strictEqual(fallback(at(18, 30)), true, "18:30 is night");

/* 3. no prayer module at all: the Cairo default still beats the old Paris one */
var bare = load(undefined);
assert.strictEqual(bare(at(9, 44)), false, "09:44 is day without the prayer module");
assert.strictEqual(bare(at(3, 0)), true, "03:00 is night");

/* 4. a city where the sun does not set in June: never night, and no NaN */
var north = load({ list: function () { return []; }, city: function () { return { lat: 78.13, lon: 15.6 }; } });
var june = new Date(2026, 5, 21, 23, 0, 0);
assert.strictEqual(north(june), false, "midnight sun is not night");

/* 5. a city far west of its time zone: solar noon follows the longitude, not a made-up 2.35 */
var west = load({ list: function () { return []; }, city: function () { return { lat: 30.0444, lon: -100 }; } });
assert.notStrictEqual(west(at(9, 44)), fallback(at(9, 44)), "longitude actually moves the answer");

console.log("ok   isNight: the user's own city, not a fixed Paris latitude");
