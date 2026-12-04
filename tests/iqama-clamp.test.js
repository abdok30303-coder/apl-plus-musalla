/* node tests/iqama-clamp.test.js - the iqama countdown must stop at the next prayer (review 10/38).
   iqamaMin takes up to 60 minutes, so Asr 15:30 with a 60-minute iqama was still counting down at 16:20
   when Maghrib had already come. */
"use strict";
var fs = require("fs"), assert = require("assert");
var src = fs.readFileSync(__dirname + "/../app/js/prayer.js", "utf8");
var body = /\n    function iqama\(\) \{[\s\S]*?\n    \}\n/.exec(src);
assert.ok(body, "iqama() found in prayer.js");
function at(h, m) { return new Date(2026, 11, 4, h, m, 0); }
function build(list, now, iqamaMap) {
    /* the body asks for `new global.Date()` for "now": the fake returns the fixed clock for no argument */
    function FakeDate(x) { return x === undefined ? new Date(now) : new Date(x); }
    var f = new Function("global", "listFor", "todayKey", "iqamaOf",
        body[0].replace("function iqama", "var iqama = function") + "\nreturn iqama;");
    return f({ Date: FakeDate }, function () { return list; }, function () { return "2026-12-04"; },
        function (k) { return (iqamaMap || {})[k] || 0; })();
}
function row(key, h, m) { return { key: key, name: key, time: ("0" + h).slice(-2) + ":" + ("0" + m).slice(-2), at: at(h, m) }; }
var list = [row("fajr", 5, 12), row("sunrise", 6, 31), row("dhuhr", 11, 56), row("asr", 15, 30), row("maghrib", 16, 20), row("isha", 17, 50)];
/* inside the window it still counts, and it ends at the next prayer, not at +60 */
var r = build(list, at(15, 45), { asr: 60 });
assert.ok(r && r.key === "asr", "the Asr iqama is counting at 15:45");
assert.strictEqual(r.at.getHours(), 16, "it ends at 16:xx");
assert.strictEqual(r.at.getMinutes(), 20, "at Maghrib's adhan (16:20), not at 16:30");
console.log("ok   a long iqama stops at the next prayer's adhan");
/* after the next prayer it is gone even though +60 has not passed */
assert.strictEqual(build(list, at(16, 25), { asr: 60 }), null, "nothing is counting at 16:25");
console.log("ok   after Maghrib the Asr iqama is over");
/* a short iqama is untouched */
var s2 = build(list, at(15, 32), { asr: 5 });
assert.ok(s2 && s2.at.getMinutes() === 35 && s2.at.getHours() === 15, "a 5-minute iqama still ends at 15:35");
console.log("ok   a short iqama keeps its own end");
/* fajr's window stops at sunrise */
var f = build(list, at(5, 20), { fajr: 60 });
assert.ok(f && f.key === "fajr", "fajr counting at 05:20");
assert.strictEqual(f.at.getHours(), 6, "it ends at sunrise, 06:31");
console.log("ok   fajr stops at sunrise");
