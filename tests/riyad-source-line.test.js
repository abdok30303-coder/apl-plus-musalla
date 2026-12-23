/* node tests/riyad-source-line.test.js - Riyad al-Salihin names its source on the page itself, in both languages,
   and the content is not touched. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "riyad.js"), "utf8");
assert.ok(/rd-srcline/.test(src), "the page has a source line of its own, under its own class");
assert.ok(/sunnah\.com/.test(src) && /المصدر: sunnah\.com/.test(src) && /Source: sunnah\.com/.test(src), "it names sunnah.com in Arabic and in English");
var iSrc = src.indexOf('el("div", "rd-srcline"');
assert.ok(iSrc > 0 && src.indexOf("box.appendChild(srcLine)") > iSrc, "the line is built and put under the title, above the hadith stage");
console.log("ok   Riyad al-Salihin names its source on the page");
