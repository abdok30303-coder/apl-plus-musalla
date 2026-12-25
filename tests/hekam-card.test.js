/* node tests/hekam-card.test.js - the Home-screen wisdom card is the ORIGINAL card the owner approved (8.9.270,
   commit 32b6d51) with two changes and nothing else:
     1. the type is never made smaller to fit - its original size is its floor;
     2. a wisdom too long for the window at that size is swapped for a shorter one (no cut, no ellipsis);
   and the card carries the wisdom only - no source line under it.
   The original numbers, read from that commit: width auto, max 1100px, min 440px, no fixed height;
   type 24px x the owner's own scale, line-height 1.65; the window is the narrow one (60% of the screen) and
   widens to 92% only when the text is too tall for its cap. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
function read(p) { return fs.readFileSync(path.join(__dirname, "..", p), "utf8"); }
var css = read("app/css/custom.css"), js = read("app/js/home-status.js");

/* 1) the box is the original one: no fixed size, no size ladder, no bigger type */
var box = /\.hekam-widget \{([\s\S]*?)\n\}/.exec(css);
assert.ok(box, "the card's rule is there");
assert.ok(/width: auto;/.test(box[1]) && /max-width: 1100px;/.test(box[1]) && /min-width: 440px;/.test(box[1]), "the original box: width auto, max 1100px, min 440px");
assert.ok(!/height:\s*\d+px/.test(box[1]) && !/--hk-w|--hk-h/.test(box[1]), "no fixed height and no size variables - the card is as tall as the wisdom needs");
var txt = /\.hekam-w__text \{([\s\S]*?)\n\}/.exec(css);
assert.ok(txt, "the type rule is there");
assert.ok(/font-size: calc\(24px \* var\(--hekam-scale, 1\)\)/.test(txt[1]), "the original type size: 24px times the owner's own scale");
assert.ok(/--hekam-min: 24px/.test(txt[1]), "and 24px is written down as the floor");
assert.ok(!/--hk-fs/.test(txt[1]), "no size variable - the type is the original size");
assert.ok(!/HK_BUCKETS|hkBucket|hkSizeCard/.test(js), "the size ladder is gone");

/* 2) the type is never shrunk: the fitter's floor IS its starting size */
var fit = /function fitHekam\(hb, scale, pos, ssActive(?:, noWide)?\) \{([\s\S]*?)\n    \}/.exec(js);
assert.ok(fit, "fitHekam is there");
var body = fit[1];
assert.ok(/var fs = mihrab \? 28 : ssActive \? 23 : Math\.round\(24 \* \(scale \/ 100\)\)/.test(body), "the original starting sizes: 24px Home, 23px screen saver, 28px mihrab");
assert.ok(/var min = fs;/.test(body), "the floor is that same size - there is nothing to shrink to");
assert.ok(!/fs -=|while \(fs >/.test(body), "no shrink loop");
assert.ok(/hb\.offsetHeight > maxH/.test(body) && /wide = true/.test(body), "the widen step is still there for the hadith card");
assert.ok(/var wWide = noWide \? wNorm :/.test(body) && /!wide && !noWide/.test(body), "the wisdom card passes noWide, so it never widens; the hadith still does");
assert.ok(/fitHekam\(hb, scale, pos, ssActive, true\)/.test(js), "the wisdom paints through fitHekam with noWide = true");
assert.ok(/fitHekam\(hb, scale, pos, ssActive\);/.test(js), "the hadith card keeps the original call (it still widens)");

/* 3) a wisdom that still does not fit is swapped, not cut and not shrunk */
assert.ok(/data-hk-over/.test(body), "the fitter flags a wisdom that does not fit its window");
assert.ok(/var capLen = Math\.max\(40, Math\.floor\(String\(it\.text \|\| ""\)\.length \* 0\.66\)\)/.test(js), "the caller then asks for a really shorter wisdom (the cap drops by a third each round)");
assert.ok(!/webkitLineClamp = String\(lines\)/.test(body), "the old ellipsis clamp is gone");
assert.ok(/hb\.style\.display = "none"/.test(js), "and a wisdom that still does not fit hides the card instead of showing it over the cap");

/* 4) the card is the wisdom only */
assert.ok(!/hekam-w__ref/.test(css) && !/hekam-w__ref/.test(js), "no source line under the wisdom");
var html = /function hkCardHtml\(it\) \{([\s\S]*?)\n    \}/.exec(js);
assert.ok(html && /hekam-w__inner/.test(html[1]) && /hekam-w__text/.test(html[1]), "the card holds the text and nothing else");
assert.ok(html && !/cite|ref|sec/.test(html[1]), "and no citation is painted in it");
console.log("ok   the wisdom card is the original 8.9.270 card (24px type, auto width 440..1100, no fixed height), the type never shrinks, a long wisdom is swapped, and no source line");
