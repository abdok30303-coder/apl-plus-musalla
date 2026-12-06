/* node tests/result-screen-palette.test.js - the 8.9.134 result-screen presentation fixes. Nothing here touches a
   number: the retirement result's shortfall and depletion age show a warning tone instead of alarm red, the
   financial health A band sits in the same palette as its other bands, and the DRIP result writes its dates the
   way the rest of the app does (day, month name, year) instead of MM/DD/YYYY. */
"use strict";
var fs = require("fs"), assert = require("assert");
function src(f) { return fs.readFileSync(__dirname + "/../app/js/" + f, "utf8"); }
function lines(s) { return s.split("\n"); }
function lineWith(s, needle) { var l = lines(s).filter(function (x) { return x.indexOf(needle) >= 0; }); assert.strictEqual(l.length, 1, "one line holds " + needle); return l[0]; }

/* 1. retirement: a shortfall is a warning, not an error. The alarm red stays only where a plan really fails. */
var rt = src("retire.js");
var shortLine = lineWith(rt, '"Shortfall"');
assert.ok(!/#ef4444/.test(shortLine), "the shortfall is no longer alarm red");
assert.ok(/#f59e0b/.test(shortLine), "the shortfall takes the window's amber warning tone");
assert.ok(/#22c55e/.test(shortLine), "the surplus keeps its green");
var depLine = lineWith(rt, '"Savings run out at age"');
assert.ok(!/#ef4444/.test(depLine), "the depletion age is no longer alarm red");
assert.ok(/#f59e0b/.test(depLine), "the depletion age takes the window's amber warning tone");

/* 1b. the rest of the retirement window follows: a plan that fails under volatility and a balance that goes
   negative in the yearly table are warnings too, and no alarm red is left anywhere in the file. */
assert.strictEqual(rt.indexOf("#ef4444"), -1, "no alarm red left in retire.js");
assert.ok(/#f59e0b/.test(lineWith(rt, "Plan success rate under market volatility")), "the monte-carlo failure line takes the amber");
assert.ok(/#f59e0b/.test(lineWith(rt, "r.bal < 0")), "a negative balance in the yearly table takes the amber");

/* 2. financial health: the grade colour and the bar share one colour per band, and the bands step green -> teal ->
   light blue -> amber -> orange -> red. The saturated browser blue that broke the step is gone. */
var fh = src("finhealth.js");
var gradeSrc = /    function gradeOf\(total\) \{[\s\S]*?\n    \}/.exec(fh);
assert.ok(gradeSrc, "gradeOf found");
var gradeOf = new Function("T", gradeSrc[0] + "\nreturn gradeOf;")(function (a) { return a; });
var bands = [95, 85, 75, 65, 55, 45].map(function (n) { return gradeOf(n)[2]; });
assert.strictEqual(bands.length, 6, "six bands");
assert.strictEqual(bands.filter(function (c, i) { return bands.indexOf(c) === i; }).length, 6, "six distinct colours");
assert.strictEqual(bands.indexOf("#3b82f6"), -1, "the saturated browser blue is gone");
assert.strictEqual(bands[0], "#22c55e", "A+ stays green");
assert.strictEqual(bands[1], "#2dd4bf", "A takes the teal step between green and the B band's blue");
assert.strictEqual(bands[2], "#60a5fa", "B keeps its light blue");
assert.strictEqual(bands[5], "#ef4444", "F keeps the alarm red");
var bar = lineWith(fh, 'class="fh-bar"');
assert.ok(/background:" \+ g\[2\]/.test(bar), "the bar still takes the band colour");
var grade = lineWith(fh, 'class="fh-grade"');
assert.ok(/color:' \+ g\[2\]/.test(grade), "the grade line still takes the band colour");

/* 2b. the retirement score bar uses the same palette, so the two bars read the same way. */
var scSrc = /    var SCORES = (\[\[.*?\]\]);/.exec(rt);
assert.ok(scSrc, "SCORES found");
var scores = new Function("return " + scSrc[1] + ";")();
var scCols = scores.map(function (x) { return x[2]; });
scCols.forEach(function (c) { assert.ok(bands.indexOf(c) >= 0, "retirement band " + c + " is one of the financial-health bands"); });
assert.strictEqual(scCols.length, 4, "four retirement bands");
assert.strictEqual(scCols[3], "#22c55e", "On Track is the green");
assert.strictEqual(scCols[2], bands[1], "Really Close is the same teal as the A band");
assert.strictEqual(scCols[1], bands[2], "Getting Warm is the same light blue as the B band");
assert.strictEqual(scCols[0], bands[3], "Nice Start is the same amber as the C band");

/* 3. DRIP: dates read day, month name, year in both languages, never MM/DD/YYYY. */
var dp = src("drip.js");
var monthsLine = /    var MONTHS = (\[\[.*?\]\]);/.exec(dp);
assert.ok(monthsLine, "MONTHS found");
var MONTHS = new Function("return " + monthsLine[1] + ";")();
var dsLine = /    function dateStr\(t\) \{[^\n]*\n/.exec(dp);
assert.ok(dsLine, "dateStr found");
function dateStrFor(arabic) {
    var ar = function () { return arabic; };
    var T = function (a, e) { return arabic ? a : e; };
    var dg = function (x) { return x; };
    return new Function("ar", "T", "dg", "MONTHS", dsLine[0] + "\nreturn dateStr;")(ar, T, dg, MONTHS);
}
var dAr = dateStrFor(true), dEn = dateStrFor(false);
assert.strictEqual(dAr(Date.UTC(2023, 3, 14)), "14 أبريل 2023", "Arabic: day, month name, year");
assert.strictEqual(dEn(Date.UTC(2020, 0, 1)), "1 January 2020", "English: day, month name, year");
assert.ok(!/\d\/\d/.test(dAr(Date.UTC(2023, 3, 14))) && !/\d\/\d/.test(dEn(Date.UTC(2023, 3, 14))), "no MM/DD/YYYY left");
assert.ok(dsLine[0].indexOf("padStart") < 0, "the zero padding is gone");
/* the two date rows no longer force a left-to-right direction on a date that now carries an Arabic month */
["تاريخ البداية", "تاريخ النهاية"].forEach(function (label) {
    var rows = lines(dp).filter(function (x) { return x.indexOf(label) >= 0 && x.indexOf("dateStr") >= 0; });
    assert.strictEqual(rows.length, 1, "one result row holds " + label);
    var row = rows[0];
    assert.ok(row.indexOf("direction:ltr") < 0, label + " does not force a left-to-right direction");
    assert.ok(row.indexOf("unicode-bidi:isolate") >= 0, label + " stays isolated from the row around it");
});
assert.ok(lineWith(dp, ".dr-out b{").indexOf("direction:ltr") >= 0, "the plain numbers keep their left-to-right direction");

console.log("ok   result screens: shortfall and depletion age are amber, the A band is teal, DRIP dates read day month year");
