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
/* the ayah number is printed once: text taken from the page already ends with its marker */
var stripAyahMark = new Function(/function stripAyahMark[^\n]*/.exec(s)[0] + "; return stripAyahMark;")();
var AY = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";
[["١", 1], ["٢٥٥", 255], ["1", 1]].forEach(function (c) {
    assert.strictEqual(stripAyahMark(AY + " \ufd3f" + c[0] + "\ufd3e "), AY, "marker " + c[0] + " removed");
});
assert.strictEqual(stripAyahMark(AY), AY, "text without a marker is left alone");
assert.strictEqual(stripAyahMark("قُلْ \ufd3f٣\ufd3e هُوَ"), "قُلْ \ufd3f٣\ufd3e هُوَ", "a marker in the middle stays");
assert.ok(/stripAyahMark\(ayahText\)/.test(o), "the window uses it");
console.log("PASS: ayah number printed once");
