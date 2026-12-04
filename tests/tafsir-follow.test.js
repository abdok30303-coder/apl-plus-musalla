/* The al-Saadi window follows the recitation: when the recited ayah changes and the window is open it moves to that ayah; its text still comes from the
   verified tafsir files (nothing is rewritten) and only the tafsir card scrolls. */
"use strict";
var fs = require("fs"), assert = require("assert"), s = fs.readFileSync(__dirname + "/../app/js/quran.js", "utf8");
var f = s.slice(s.indexOf("function followRecitation"), s.indexOf("function showHighlight"));
assert.ok(/tafModal && \(tfModalSurah !== sNum \|\| tfModalAyah !== aNum\)/.test(f) && /openAyahTafsir\(sNum, aNum\)/.test(f), "window follows the recited ayah");
var o = s.slice(s.indexOf("function openAyahTafsir"), s.indexOf("function closeAyahTafsir"));
assert.ok(/contentBox\.scrollTop \+= /.test(o) && !/body\.scrollTop/.test(o), "only the tafsir card scrolls");
assert.ok(/d\.ayahs\[String\(tfModalAyah\)\]/.test(o), "text read from the tafsir data");
console.log("PASS: tafsir window follows recitation");
