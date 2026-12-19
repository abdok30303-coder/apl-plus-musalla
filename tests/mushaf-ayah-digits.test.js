/* node tests/mushaf-ayah-digits.test.js - v8.9.148 (user, 19 Dec 2026): the verse number in the mushaf printed as
   123 instead of ١٢٣. Every number in the mushaf goes through one helper (quran.js dg()), and that helper followed
   the screen's digit setting, whose default is "1 2 3". In Arabic it now always writes Arabic-Indic digits; English
   and French keep the old behaviour. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "quran.js"), "utf8");

/* the helper, as the file has it (from "var AR_DIGITS" to the closing brace of dg) */
var a = src.indexOf("    var AR_DIGITS");
var b = src.indexOf("    function el(tag, cls, text) {");
assert.ok(a > 0 && b > a, "the digit helper is where the test expects it");
var code = src.slice(a, b);

/* the app's own converter, stubbed exactly as i18n.js does it: Arabic-Indic only when the setting says "arabic" */
function digitsStub(lang, style) {
    return function (s) {
        s = String(s);
        if (lang === "ar" && style === "arabic") return s.replace(/\d/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".charAt(+d); });
        if (lang === "ar") return s.replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 1632); });
        return s;
    };
}
function run(lang, style) {
    var ctx = { APL: { lang: lang, digits: digitsStub(lang, style) }, String: String, Math: Math };
    vm.runInNewContext(code + "\n; dg;", ctx);
    return ctx.dg;
}

/* the screen's default setting is "1 2 3": the mushaf must print Arabic-Indic anyway */
var arWest = run("ar", "west");
[[1, "١"], [9, "٩"], [10, "١٠"], [123, "١٢٣"], [286, "٢٨٦"], [604, "٦٠٤"], [6236, "٦٢٣٦"]].forEach(function (p) {
    assert.strictEqual(arWest(p[0]), p[1], "Arabic, setting on 1 2 3: " + p[0] + " -> " + arWest(p[0]));
});
/* and with the setting on Arabic-Indic it is the same, not doubled */
assert.strictEqual(arWest(123), "١٢٣", "already-Arabic digits are left alone");
assert.strictEqual(run("ar", "arabic")(123), "١٢٣", "the setting on ١ ٢ ٣ gives the same answer");
/* English and French keep Latin digits, whatever the setting */
assert.strictEqual(run("en", "arabic")(123), "123", "English stays 123");
assert.strictEqual(run("fr", "west")(123), "123", "French stays 123");

/* every place that prints a number in the mushaf goes through it: nothing prints a raw number */
var uses = src.match(/dg\(/g) || [];
assert.ok(uses.length >= 30, "the helper is used throughout the mushaf (" + uses.length + " calls)");
assert.ok(/el\("span", "mq__ayah-number", " ﴿" \+ dg\(info\.ayah\) \+ "﴾ "\)/.test(src), "the verse number inside its marker uses it");
assert.ok(!/mq__ayah-number", " ﴿" \+ info\.ayah/.test(src), "no raw verse number is printed");
console.log("ok   mushaf digits: ١ ٩ ١٠ ١٢٣ ٢٨٦ ٦٠٤ ٦٢٣٦ in Arabic, 123 in English/French");
