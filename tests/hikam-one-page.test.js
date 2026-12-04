/* hikam-one-page.test.js (v8.9.110): every library section on the Wisdom page itself, plus the random-wisdom button in the middle that holds the focus on open. */
"use strict";
var fs = require("fs"), assert = require("assert");
var pp = fs.readFileSync(__dirname + "/../app/js/prayer-page.js", "utf8"), hk = fs.readFileSync(__dirname + "/../app/js/hikam.js", "utf8");
var b = pp.slice(pp.indexOf("function buildHikamHome()"), pp.indexOf("function buildHekamSections()"));
assert.ok(b.indexOf("كل أقسام المكتبة") < 0 && b.indexOf("All library sections") < 0, "no hidden 'all sections' door on the page");
assert.ok(/adhh-tile--rnd/.test(b) && /openHikamFor\(-1\)/.test(b), "a random-wisdom button that opens the reader in random mode");
assert.ok(/HK_BAR_AT = 8/.test(pp) && /focusIndex = HK_BAR_AT;/.test(pp), "the page opens with the focus on the random button (focus only)");
assert.ok(b.indexOf("gi === HK_BAR_AT") > 0, "the button sits between the section rows, not at an edge");
assert.ok(/function openRandom/.test(hk) && /start === -1\) openRandom/.test(hk), "reader has a random mode");
assert.ok(/st\.rand && \(c === K\.ENTER/.test(hk), "OK in random mode gives another random wisdom");
var cp = fs.readFileSync(__dirname + "/../app/js/icons.js", "utf8");
assert.ok(/\n\s+bookStar:/.test(cp), "bookStar icon exists");
console.log("PASS: hikam one page + random button");
