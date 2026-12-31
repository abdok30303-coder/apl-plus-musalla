/* node tests/mushaf-ayah-rosette.test.js - v8.9.379 (main, 31 Dec): the verse number is drawn, on every path.

   What the owner saw on his TV was a pair of reversed parentheses around the number. That was the data's own end
   marker - U+FD3F, the digits, U+FD3E - drawn by AmiriQuran, and no screen-side code was involved at all. The earlier
   attempt at this put a drawn circle behind the number but only on the route where the font was rejected, so on a TV
   whose font worked it changed nothing.

   This test pins the shape that replaced it:
     1. the mark is one element carrying both the old colour class and the new drawing class;
     2. it holds exactly two children: the rosette glyph U+06DD on its own, and the digits on their own - the shaper
        never sees them in one text run, which is what used to push the number out of the ornament;
     3. no U+FD3F / U+FD3E anywhere in the mark: the marker the font draws is gone from this path;
     4. the verse text is still one text node, untouched, so ordinary text is shaped exactly as before. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "quran.js"), "utf8");

/* the builder, taken from the file as it is: no copy of the logic lives in this test */
var a = src.indexOf("    function ayahMark(n) {");
var b = src.indexOf("    function stripAyahMark(t) {");
assert.ok(a > 0 && b > a, "the mark builder is where the test expects it");
var builder = src.slice(a, b);

/* a DOM small enough to hold the answer: tag, class, text and children */
function node(tag, cls, text) {
    var n = { tag: tag, cls: cls || "", text: text === undefined ? "" : String(text), children: [] };
    n.appendChild = function (c) { n.children.push(c); return c; };
    return n;
}
function el(tag, cls, text) { return node(tag, cls, text); }
function dg(n) { return String(n).replace(/[0-9]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".charAt(+d); }); }
var ctx = { el: el, dg: dg, document: { createTextNode: function (t) { return { text: String(t) }; } } };
vm.runInNewContext(builder + "\n; ayahMark;", ctx);

var mark = ctx.ayahMark(3);
assert.ok(mark.cls.indexOf("mq__ayah-number") >= 0, "the colour class the stylesheet targets is kept: " + mark.cls);
assert.ok(mark.cls.indexOf("mq__ayah-mark") >= 0, "and the drawing class is on it: " + mark.cls);
assert.strictEqual(mark.children.length, 2, "two children: the glyph and the digits");
assert.strictEqual(mark.children[0].text, "\u06DD", "the first child is the rosette glyph alone, no digits beside it");
assert.strictEqual(mark.children[0].text.length, 1, "one character: nothing for the shaper to substitute");
assert.strictEqual(mark.children[1].text, "٣", "the second child is the number in Arabic-Indic digits");
assert.ok(mark.children[1].cls.indexOf("mq__ayah-mark-digits") >= 0, "the digits carry their own class for centring");

/* the old marker is gone from the mark, and from the verse path */
var flat = JSON.stringify(mark);
assert.ok(flat.indexOf("\uFD3F") < 0 && flat.indexOf("\uFD3E") < 0, "no reversed-parenthesis marker inside the mark");
assert.ok(!/mq__ayah-number", " ﴿"/.test(src), "the verse number no longer prints the font's end marker");
assert.ok(/verse\.appendChild\(ayahMark\(info\.ayah\)\);/.test(src), "the verse uses the drawn mark");

/* 4. the verse text itself is untouched: one text node, built from the same string, before the mark */
var i = src.indexOf("verse.appendChild(ayahMark(info.ayah));");
var before = src.slice(Math.max(0, i - 400), i);
assert.ok(/verse\.appendChild\(document\.createTextNode\(split\.body\)\);/.test(before),
    "the verse body is still one text node, exactly as before");
assert.ok(before.indexOf("stripAyahMark(split.body)") < 0, "the body is not rewritten on its way to the screen");

/* and the style rules that colour the number still point at the class the mark carries */
var css = fs.readFileSync(path.join(__dirname, "..", "app", "css", "custom.css"), "utf8");
assert.ok(/\.mq__ayah-mark \{ display: inline-block; position: relative; width: 1\.28em; height: 1\.08em;/.test(css),
    "the glyph box is the rosette's own box in the font (1.28em x 1.08em)");
assert.ok(/\.mq__ayah-mark-digits \{ position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;/.test(css),
    "the digits are centred on the box, not on the baseline");

console.log("ok   mushaf ayah mark: drawn on every path, digits inside it, verse text untouched");
