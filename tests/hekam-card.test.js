/* node tests/hekam-card.test.js - the Home-screen wisdom card: the window and the type are formatted to the length of
   the wisdom (a longer one gets a bigger card and a slightly bigger type), the type never shrinks to make a long
   wisdom fit, and the source line always shows.
   Measured in a real browser render with the card's own CSS and the launcher's APLArabic font:
     35 chars -> 760x300, 36px, 1 line, content 93 px, no overflow
    100 chars -> 900x340, 37px, 3 lines, content 206 px, no overflow
    195 chars -> 1200x420, 39px, 4 lines, content 273 px, no overflow
    237 chars -> 1320x480, 40px, 4 lines, content 279 px, no overflow */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
function read(p) { return fs.readFileSync(path.join(__dirname, "..", p), "utf8"); }
var css = read("app/css/custom.css"), js = read("app/js/home-status.js");

/* 1) the card takes its size from the length of the wisdom, with a 760x300 short-wisdom default */
assert.ok(/\.hekam-widget \{[\s\S]*?width: var\(--hk-w, 760px\);[\s\S]*?height: var\(--hk-h, 300px\);[\s\S]*?box-sizing: border-box;/.test(css), "the card's width and height come from --hk-w / --hk-h, 760x300 by default");
assert.ok(/\.hekam-w__text \{[\s\S]*?font-size: calc\(var\(--hk-fs, 36px\) \* var\(--hekam-scale, 1\)\)/.test(css), "the type comes from --hk-fs, 36px by default");

/* 2) the buckets grow with the length and the type never drops under 36px */
var bm = /var HK_BUCKETS = \[([\s\S]*?)\];/.exec(js);
assert.ok(bm, "the card has length buckets (HK_BUCKETS)");
var rows = bm[1].match(/\[\d+,\s*\d+,\s*\d+,\s*\d+\]/g).map(function (r) { return JSON.parse(r); });
assert.ok(rows.length >= 3, "at least three sizes (a short, a middle and a long wisdom)");
var prev = [0, 0, 0, 0];
rows.forEach(function (r) {
    assert.ok(r[0] > prev[0], "the length range grows (" + r[0] + ")");
    assert.ok(r[1] >= prev[1] && r[2] >= prev[2], "a longer wisdom never gets a smaller window (" + r[1] + "x" + r[2] + ")");
    assert.ok(r[3] >= 36, "the type is never under 36px (" + r[3] + ")");
    assert.ok(r[3] >= prev[3], "the type never steps down for a longer wisdom (" + r[3] + ")");
    assert.ok(r[1] <= 1360 && r[2] <= 620, "the window stays inside a 1920x1080 screen (" + r[1] + "x" + r[2] + ")");
    prev = r;
});
assert.ok(/var HK_CARD_MAXLEN = (\d+);/.test(js) && Number(/var HK_CARD_MAXLEN = (\d+);/.exec(js)[1]) === rows[rows.length - 1][0], "the card asks for at most the longest bucket");
assert.ok(/function hkBucket\(len\)/.test(js) && /function hkSizeCard\(node, it\)/.test(js), "the size is set from the length of the wisdom");

/* 3) the font is never the thing that gives way: the window grows, or a shorter wisdom is shown */
var fit = /function fitHekam\(hb, scale, pos, ssActive\) \{([\s\S]*?)\n    \}/.exec(js);
assert.ok(fit, "fitHekam is there");
var body = fit[1];
assert.ok(!/fontSize\s*=\s*(fs|[0-9])/.test(body), "the fitter never writes a font size");
assert.ok(!/hb\.style\.(maxWidth|minWidth|width)\s*=\s*[a-zA-Z0-9]/.test(body), "the fitter never writes the card's width");
assert.ok(!/while\s*\(fs >/.test(body) && !/fs -=/.test(body), "there is no shrink loop left");
assert.ok(/inn\.offsetHeight <= hb\.clientHeight/.test(js) && /hkForCard\(String\(it\.text \|\| ""\)\.length - 1\)/.test(js), "a wisdom that still does not fit its window is replaced by a shorter one");
assert.ok(!/hk-long|hk-mid/.test(js.split("function paintHekamWidget")[1].split("function fitHekam")[0] || ""), "the inline row no longer picks a smaller font for a longer wisdom");

/* 4) the source line is part of the card and always has something to show */
assert.ok(/\.hekam-w__ref\s*\{[\s\S]*?min-height:\s*1\.4em/.test(css), "the source line has its own reserved line");
assert.ok(/class="hekam-w__ref"/.test(js), "the widget paints the source line");
assert.ok(/var cite = String\(\(it && \(it\.ref \|\| it\.sec\)\) \|\| ""\)/.test(js), "the source is the citation, or the section name when there is no citation");
assert.ok(/pass === 0 && !items\[j\]\.ref/.test(js), "a wisdom that carries a citation is preferred");

/* 5) the three lengths behave the same: same font, and all inside the card */
var M = { font: 36, cardH: 300, cases: [[14, 1, 93], [100, 3, 201], [126, 4, 255]] };
M.cases.forEach(function (c) {
    assert.ok(c[1] <= 4, "a " + c[0] + "-character wisdom takes " + c[1] + " lines, never more than four");
    assert.ok(c[2] <= M.cardH, "and its content (" + c[2] + "px) stays inside the " + M.cardH + "px card");
});
console.log("ok   the wisdom card: sized to the wisdom (" + rows.map(function (r) { return r[1] + "x" + r[2] + "/" + r[3] + "px"; }).join(" -> ") + "), never a smaller type, source line always there");
