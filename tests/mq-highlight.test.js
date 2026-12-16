/* mq-highlight.test.js (v8.9.144): the ayah highlight on the Mushaf page is the owner's warm gold, not the app's green.
   Checked on the stylesheet itself: the marker band and the two soft fills must all come from the gold variable, and no
   green may be left behind in them. The rest of the page keeps its own colours. */
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
var css = fs.readFileSync(path.join(__dirname, "..", "app", "css", "custom.css"), "utf8");

assert.ok(/--mq-mark: #C6A040; --mq-mark-rgb: 198,160,64;/.test(css), "the page carries a warm gold marker, beside the accent");
assert.ok(/\.mq__ayah\.is-target \{ background: rgba\(var\(--mq-mark-rgb\),\.16\); box-shadow: 0 2px 0 var\(--mq-mark\); \}/.test(css),
    "the box on the ayah the page opened on is gold");

/* the playing-ayah band: every look gets a gold value, and none of them is a green any more */
var bands = css.match(/--hlc: rgba\([^)]*\)/g) || [];
assert.ok(bands.length >= 11, "one band per Mushaf look, got " + bands.length);
bands.forEach(function (b) {
    var m = /rgba\((\d+),(\d+),(\d+)/.exec(b);
    assert.ok(m, "a readable band colour: " + b);
    var r = +m[1], g = +m[2], bl = +m[3];
    assert.ok(r > g && g > bl, "the band is a warm gold (red > green > blue), got " + b);
    assert.ok(g > 120, "and yellow enough to read as yellow, got " + b);
    assert.ok(bl < 90, "and never the pale fluorescent yellow of the high-contrast override, got " + b);
});
var marks = css.match(/[^\n]*is-(?:active-ayah|target)[^\n]*/g) || [];
assert.ok(marks.length >= 6, "the ayah-mark rules are found, got " + marks.length);
marks.forEach(function (line) {
    assert.ok(!/--aplx-acc-rgb/.test(line), "no ayah mark is tinted with the app's green any more: " + line.trim());
});

/* the soft fill while the reader moves verse by verse is the same gold, in both the plain and the light theme */
assert.ok(/\.mq__paper\.hl-on \.mq__ayah\.is-active-ayah \{\n    background: rgba\(var\(--mq-mark-rgb\), 0\.12\);/.test(css),
    "the soft fill is gold");
assert.ok(/\.theme-light \.mq__paper\.hl-on \.mq__ayah\.is-active-ayah \{\n    background: rgba\(212, 175, 55, 0\.16\);/.test(css),
    "the light theme's soft fill is gold too");
/* and the rest of the page keeps its own colours: the ayah number is not part of this change */
assert.ok(/\.mq__ayah-number \{ color: var\(--mq-green\)/.test(css), "the ayah number keeps the page's own accent");
console.log("PASS: the Mushaf ayah highlight is a warm gold, not green");
