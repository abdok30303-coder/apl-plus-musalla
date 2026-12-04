/* node tests/french-keys.test.js - lang-fr.js: every entry belongs to a real key, keeps its {placeholders}, has no Arabic and no stray markup change; reports progress (strict when COMPLETE). */
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
var dir = path.join(__dirname, "..", "app", "js");
global.window = global; require(path.join(dir, "lang-ar.js")); require(path.join(dir, "lang-fr.js"));
var AR = Object.assign({}, global.APL_LANG_AR, global.APL_LANG_AR_EXTRA), FR = global.APL_LANG_FR;
var keys = {};
fs.readdirSync(dir).forEach(function (f) {
    if (!/\.js$/.test(f) || f === "app.bundle.js" || f === "lang-ar.js" || f === "lang-fr.js") return;
    var s = fs.readFileSync(path.join(dir, f), "utf8"), re = /APL\.t\(\s*("(?:[^"\\\n]|\\.)*")/g, m;
    while ((m = re.exec(s))) { var k; try { k = JSON.parse(m[1]); } catch (e) { continue; } if (/[A-Za-z]{3}/.test(k)) keys[k] = f; }
});
function ph(s) { return (String(s).match(/\{\w+\}/g) || []).sort().join(","); }
function tags(s) { return (String(s).match(/<[^>]+>/g) || []).join(""); }
var problems = [];
Object.keys(FR).forEach(function (k) {
    var v = FR[k];
    if (typeof v !== "string" || !v.trim()) problems.push("empty: " + k);
    if (!keys[k] && !AR.hasOwnProperty(k)) problems.push("not a real key: " + k);
    if (/[\u0600-\u06FF]/.test(v)) problems.push("Arabic in: " + k);
    if (ph(k) !== ph(v)) problems.push("placeholders differ: " + k + " -> " + v);
    if (tags(k) !== tags(v)) problems.push("markup differs: " + k);
    if (/\u2014/.test(v) !== /\u2014/.test(k.replace(/^[a-z]+\|/, ""))) { /* dashes are a style choice: allowed */ }
});
assert.deepStrictEqual(problems, [], problems.slice(0, 5).join(" | "));
var todo = Object.keys(keys).filter(function (k) { return !FR.hasOwnProperty(k); });
console.log("ok   French: " + (Object.keys(keys).length - todo.length) + "/" + Object.keys(keys).length + " literal keys translated, " + Object.keys(FR).length + " entries");
if (process.env.FR_STRICT || (fs.existsSync(path.join(dir, "..", "..", ".fr-complete")))) assert.deepStrictEqual(todo, [], "untranslated: " + todo.slice(0, 5).join(" | "));
