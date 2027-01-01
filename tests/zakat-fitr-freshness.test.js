/* node tests/zakat-fitr-freshness.test.js - v8.9.379 (main, 1 Jan): the stale zakat al-fitr warning must follow the
   value, not the file.

   Before this, the warning was tied to fitr-values.json being missing: `if (!typed && !(px && px.fitr)) note(...)`. A
   file that arrived and still carried last year's figure therefore said nothing, and the calculator used an old number
   in silence - the one case the warning exists for.

   The source now reports three states and the two places that show the warning ask it. This test runs the real function
   out of app/js/zakat.js against the three states, plus the case where the Hijri date cannot be read at all: that one
   keeps the old behaviour instead of throwing. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "zakat.js"), "utf8");

/* the code as the file has it: fitrSrc() through the two helpers that use it */
var a = src.indexOf("    function fitrSrc() {");
var b = src.indexOf("    function autoPrice(id) {");
assert.ok(a > 0 && b > a, "the fitr source block is where the test expects it");
var block = src.slice(a, b);
assert.ok(/function fitrFreshness\(\)/.test(block), "the freshness test lives with the source it describes");
assert.ok(/function fitrStaleWarning\(\)/.test(block), "and the warning follows it");

function run(state) {
    var ctx = {
        px: state.px === undefined ? null : state.px,
        FITR: { year: "1447 / 2026", egp: 35, kg: 2.04 },
        APL: state.islamic === undefined ? { islamic: { hijriToday: function () { return { y: 1447, m: 1, d: 1 }; } } } : state.islamic,
        String: String
    };
    return vm.runInNewContext(block + "\n; ({fresh: fitrFreshness, warn: fitrStaleWarning});", ctx);
}

/* 1. a file for this Hijri year: nothing to warn about */
var same = run({ px: { fitr: { year: "1447 / 2026", egp: 40, kg: 2.04 } } });
assert.strictEqual(same.fresh(), "current", "a file for this year is current");
assert.strictEqual(same.warn(), false, "and it raises no warning");

/* 2. a file that is here but from another year: this is the case that used to pass in silence */
var old = run({ px: { fitr: { year: "1446 / 2025", egp: 30, kg: 2.04 } } });
assert.strictEqual(old.fresh(), "old", "a file from last year is old");
assert.strictEqual(old.warn(), true, "and it raises the warning");

/* 3. no file at all: the built-in figure, and the warning, exactly as before */
var none = run({ px: null });
assert.strictEqual(none.fresh(), "absent", "no file is absent");
assert.strictEqual(none.warn(), true, "and it raises the warning");

/* 3b. the fetch failed (px is false, as the price code leaves it): the same as no file */
var failed = run({ px: false });
assert.strictEqual(failed.fresh(), "absent", "a failed fetch is not a file");
assert.strictEqual(failed.warn(), true, "and it still warns");

/* 4. no Hijri date available: keep the old behaviour, and never throw */
var blind = run({ px: { fitr: { year: "1446 / 2025", egp: 30, kg: 2.04 } }, islamic: {} });
assert.strictEqual(blind.fresh(), "unknown", "without a Hijri date the answer is unknown");
assert.strictEqual(blind.warn(), false, "and the old behaviour is kept: a file is here, so no warning");
var broken = run({ px: { fitr: { year: "1447 / 2026", egp: 40, kg: 2.04 } }, islamic: { hijriToday: function () { throw new Error("no date"); } } });
assert.strictEqual(broken.fresh(), "unknown", "a throwing date source is unknown, not a crash");
assert.strictEqual(broken.warn(), false, "and still no warning");

/* 5. the year in the sentence is the year of the value being used, not a figure typed into the text */
assert.ok(/fitrStaleText\(\)/.test(src), "the warning text is filled from the source");
var msgAr = /fitrStale: \["([^"]*)"،?\s*"([^"]*)"\]/.exec(src) || /fitrStale: \["([^"]*)", "([^"]*)"\]/.exec(src);
assert.ok(msgAr, "the warning string is in the table");
assert.ok(msgAr[1].indexOf("{y}") >= 0 && msgAr[2].indexOf("{y}") >= 0, "Arabic and English both carry the year placeholder");
assert.ok(msgAr[1].indexOf("١٤٤٧") < 0 && msgAr[2].indexOf("1447") < 0, "and neither hard-codes a year any more");
assert.ok(/function fitrStaleText\(\) \{ return T\("fitrStale"\)\.replace\("\{y\}", String\(fitrSrc\(\)\.year \|\| ""\)\); \}/.test(src),
    "the placeholder is filled from fitrSrc().year");

/* 6. both places that show it ask the new function, not the old missing-file test */
assert.ok(!/!\(px && px\.fitr\)/.test(src.replace(/function fitrFreshness[\s\S]*?\n    \}/, "")),
    "no call site still tests for the file directly");
assert.strictEqual((src.match(/fitrStaleWarning\(\)/g) || []).length, 3, "two call sites and the one definition");

console.log("ok   fitr freshness: current / old / absent / unknown, and the warning follows the value");
