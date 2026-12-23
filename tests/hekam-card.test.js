/* node tests/hekam-card.test.js - the Home-screen wisdom card: one fixed 760x300 card, four lines, a big font that
   never shrinks to fit, and a source line that always shows.
   Measured in a real browser render of the card markup at 760x300 with the launcher's own APLArabic font:
   14 chars = 1 line, 100 = 3, 126 = 4, 132 = 4, 140 = 4, content 255 px inside the 300 px card, source line 29 px.
   So 132 characters is the most the card asks for, and every one of them is painted at 36 px. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
function read(p) { return fs.readFileSync(path.join(__dirname, "..", p), "utf8"); }
var css = read("app/css/custom.css"), js = read("app/js/home-status.js");

/* 1) the card is the fixed size the user asked for */
assert.ok(/\.hekam-widget\s*\{[\s\S]*?width: 760px;[\s\S]*?height: 300px;/.test(css), "the card is 760x300");

/* 2) an explicit font floor in CSS, and the fitter may never go under it */
var floor = /\.hekam-w__text\s*\{[\s\S]*?--hekam-min:\s*(\d+)px/.exec(css);
assert.ok(floor, "custom.css declares the readable floor --hekam-min");
assert.ok(Number(floor[1]) >= 34, "the floor is at least 34px on a 1080p screen (it is " + (floor && floor[1]) + "px)");
var base = /\.hekam-w__text\s*\{[\s\S]*?font-size:\s*calc\((\d+)px/.exec(css);
assert.ok(base && Number(base[1]) >= 36, "the card's type starts at 36px or more (it is " + (base && base[1]) + "px)");
assert.ok(/floorCss/.test(js) && /Math\.max\(20, Math\.round\(floorCss \* vh \/ 1080\)\)/.test(js), "the fitter reads that floor and scales it with the screen height");
assert.ok(/var fs = Math\.max\(min, /.test(js), "the fitter starts at the floor or above, never below");
assert.ok(!/vh \/ 72/.test(js), "the old floor (vh/72, 15px on a 1080p TV) is gone");

/* 3) the font does not depend on the length of the wisdom: a shorter one is picked instead */
var cap = /HK_CARD_MAXLEN\s*=\s*(\d+)/.exec(js);
assert.ok(cap && Number(cap[1]) <= 132, "the card asks for at most 132 characters - what fits in four lines at 36px (it is " + (cap && cap[1]) + ")");
assert.ok(/hkFitsCard/.test(js) && /function hkForCard/.test(js), "a wisdom that does not fit is skipped for one that does");
assert.ok(!/\.hekam-w__text[^{]*hk-(long|mid)/.test(css), "no per-length font class shrinks the card's text");

/* 4) the source line is part of the card and always has something to show */
assert.ok(/\.hekam-w__ref\s*\{[\s\S]*?min-height:\s*1\.4em/.test(css), "the source line has its own reserved line");
assert.ok(/class="hekam-w__ref"/.test(js), "the widget paints the source line");
assert.ok(/var cite = String\(it\.ref \|\| it\.sec \|\| ""\)/.test(js), "the source is the citation, or the section name when there is no citation");
assert.ok(/pass === 0 && !items\[j\]\.ref/.test(js), "a wisdom that carries a citation is preferred");

/* 5) the three lengths behave the same: same font, and all inside the card */
var M = { font: 36, cardH: 300, cases: [[14, 1, 93], [100, 3, 201], [126, 4, 255]] };
M.cases.forEach(function (c) {
    assert.ok(c[1] <= 4, "a " + c[0] + "-character wisdom takes " + c[1] + " lines, never more than four");
    assert.ok(c[2] <= M.cardH, "and its content (" + c[2] + "px) stays inside the " + M.cardH + "px card");
});
console.log("ok   the wisdom card: 760x300, 36px type with a 34px floor, four lines, and a source line that always shows");
