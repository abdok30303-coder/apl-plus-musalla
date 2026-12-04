/* tasbih-section-only.test.js (v8.9.110): a section picked on the Du'as & Adhkar page shows only that section's items.
   The general short dhikr (la ilaha illa Allah ...) must not follow them. Run: node tests/tasbih-section-only.test.js */
"use strict";
var fs = require("fs");
var src = fs.readFileSync(__dirname + "/../app/js/tasbih.js", "utf8");
var n = 0, fails = 0;
function ok(c, m) { n++; if (c) console.log("ok   " + m); else { console.log("FAIL " + m); fails++; } }
var m = /function buildList\(\) \{[\s\S]*?\n    \}\n/.exec(src);
ok(!!m, "buildList found");
var GEN = [{ id: "tahlil", ar: "لا إله إلا الله" }, { id: "subhan", ar: "سبحان الله" }];
function run(forceTab, adhkar, tab) {
    var f = new Function("forceTab", "tab0", "APL", "E", "stripRef", "adhkarEn", "adhkarTab",
        m[0] + "; return buildList();");
    return f(forceTab, tab, { adhkar: adhkar }, function () { return { DHIKRS: GEN }; }, function (t) { return t; }, function () { return ""; }, function () { return tab; });
}
var dua = { dua: [{ text: "دعاء ١", count: 1 }, { text: "دعاء ٢", count: 1 }] };
var r = run("dua", dua, "dua");
ok(r.items.length === 2 && r.adhkarN === 2, "chosen section: only its 2 items, no general dhikr");
ok(r.items.every(function (x) { return x.long; }), "every item belongs to the section");
r = run("", dua, "dua");
ok(r.items.length === 4, "plain tasbih (no section) keeps the general dhikr");
r = run("dua", { dua: [] }, "dua");
ok(r.items.length === 2, "empty section falls back to the general list instead of an empty screen");
ok(/forceTab && bl\.adhkarN && ix >= bl\.adhkarN/.test(src), "resume rule never lands past the section's items");
console.log(n + " checks, " + fails + " failed"); process.exit(fails ? 1 : 0);
