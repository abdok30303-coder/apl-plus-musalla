/* node tests/french-infra.test.js - French as a third language: no code path may treat "not English" as Arabic, and i18n.js wires fr (LTR, fr-FR, English fallback). */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path"), vm = require("vm");
var dir = path.join(__dirname, "..", "app", "js");
/* 1. guard: nobody compares the language to "en" (that sends French into the Arabic branch). Use === "ar" instead. */
var bad = [];
fs.readdirSync(dir).forEach(function (f) {
    if (!/\.js$/.test(f) || f === "app.bundle.js" || f === "lang-ar.js") return;
    fs.readFileSync(path.join(dir, f), "utf8").split("\n").forEach(function (l, i) { if (/\b(?:APL|A)\.lang\s*[!=]==?\s*["']en["']/.test(l)) bad.push(f + ":" + (i + 1)); });
});
assert.deepStrictEqual(bad, [], "language compared to \"en\": " + bad.join(", "));
/* 2. i18n.js with a French choice / French screen */
function boot(prefs, navLang, fr) {
    var store = { "apl.prefs": prefs ? JSON.stringify({ language: prefs }) : null };
    var el = { lang: "", className: "", setAttribute: function (k, v) { this[k] = v; } };
    var g = { APL: {}, APL_LANG_AR: { "Settings": "الإعدادات" }, APL_LANG_AR_EXTRA: {}, APL_LANG_FR: fr, navigator: { language: navLang }, localStorage: { getItem: function (k) { return store[k] === undefined ? null : store[k]; } }, document: { documentElement: el } };
    g.window = g; g.global = g;
    vm.runInNewContext(fs.readFileSync(path.join(dir, "i18n.js"), "utf8"), g);
    return { APL: g.APL, el: el };
}
var FR = { "Settings": "Réglages", "Version {v} available": "Version {v} disponible" };
var f = boot("fr", "ar-EG", FR);
assert.strictEqual(f.APL.lang, "fr"); assert.strictEqual(f.APL.rtl, false, "French is left to right"); assert.strictEqual(f.el.dir, "ltr"); assert.strictEqual(f.APL.locale, "fr-FR");
assert.strictEqual(f.APL.t("Settings"), "Réglages"); assert.strictEqual(f.APL.t("Version {v} available", { v: "2" }), "Version 2 disponible");
assert.strictEqual(f.APL.t("Not translated yet"), "Not translated yet", "a missing French string shows in English");
assert.ok(!/lang-ar/.test(f.el.className) && /lang-fr/.test(f.el.className), "no Arabic class for French");
var a = boot("ar", "fr-FR", FR); assert.strictEqual(a.APL.lang, "ar"); assert.strictEqual(a.APL.rtl, true); assert.strictEqual(a.el.dir, "rtl"); assert.strictEqual(a.APL.t("Settings"), "الإعدادات", "Arabic unchanged");
var e = boot("en", "fr-FR", FR); assert.strictEqual(e.APL.lang, "en"); assert.strictEqual(e.el.dir, "ltr");
assert.strictEqual(boot("auto", "fr-FR", FR).APL.lang, "fr", "a French screen picks French when the table has strings");
assert.strictEqual(boot("auto", "fr-FR", {}).APL.lang, "en", "an empty French table never auto-selects");
assert.strictEqual(boot("auto", "ar-EG", FR).APL.lang, "ar");
/* 3. the picker and the build list */
var st = fs.readFileSync(path.join(dir, "settings-tree.js"), "utf8"); assert.ok(/\["fr", "Français"\]/.test(st), "picker offers Français");
var bj = fs.readFileSync(path.join(dir, "build.js"), "utf8"); assert.ok(bj.indexOf("js/lang-fr.js") > bj.indexOf("js/lang-ar.js") && bj.indexOf("js/lang-fr.js") < bj.indexOf("js/i18n.js"), "lang-fr.js loads before i18n.js");
console.log("ok   french infra: no \"en\" comparisons, fr is LTR with English fallback, Arabic unchanged");
