/* node tests/arabic-keys.test.js - every literal APL.t("English") key used in the app has an Arabic translation
   (APL_LANG_AR + APL_LANG_AR_EXTRA), and no translation is left as English. Brand names are allowed to stay Latin. */
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
var dir = path.join(__dirname, "..", "app", "js");
global.window = global; require(path.join(dir, "lang-ar.js"));
var table = Object.assign({}, global.APL_LANG_AR, global.APL_LANG_AR_EXTRA);
var keys = {};
fs.readdirSync(dir).forEach(function (f) {
    if (!/\.js$/.test(f) || f === "app.bundle.js" || f === "lang-ar.js") return;
    var s = fs.readFileSync(path.join(dir, f), "utf8"), re = /APL\.t\(\s*("(?:[^"\\\n]|\\.)*")/g, m;
    while ((m = re.exec(s))) { var k; try { k = JSON.parse(m[1]); } catch (e) { continue; } if (/[A-Za-z]{3}/.test(k)) keys[k] = f; }
});
var missing = Object.keys(keys).filter(function (k) { return !Object.prototype.hasOwnProperty.call(table, k); });
assert.deepStrictEqual(missing, [], "APL.t keys without an Arabic entry: " + missing.slice(0, 5).join(" | "));
var BRAND = { "Salah Launcher": 1, "SCART": 1 };
var latin = Object.keys(table).filter(function (k) { return !/[\u0600-\u06FF]/.test(String(table[k])) && !BRAND[k]; });
assert.deepStrictEqual(latin, [], "Arabic entries still in English: " + latin.slice(0, 5).join(" | "));
console.log("ok   " + Object.keys(keys).length + " APL.t keys, all translated; no Arabic entry left in English");
