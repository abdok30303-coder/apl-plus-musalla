/* node tests/hekam-card.test.js - the Home-screen wisdom card is one fixed shape: 760x300 on a 1080p screen, four
   lines and a reserved source line. A wisdom that does not fit is not shown, and it is never cut with "...". */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
var css = fs.readFileSync(path.join(__dirname, "..", "app", "css", "custom.css"), "utf8");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "home-status.js"), "utf8");
var card = css.slice(css.indexOf(".hekam-widget {"), css.indexOf(".hekam-widget {") + 1400);
assert.ok(/width: 760px/.test(card) && /height: 300px/.test(card), "the card is 760 x 300");
assert.ok(/display: flex/.test(card) && /justify-content: center/.test(card), "its content is centred, so a shorter wisdom does not move the frame");
assert.ok(/-webkit-line-clamp: 4/.test(card), "four lines at most");
assert.ok(/\.hekam-widget \.sx-ayah__s \{ min-height: 1\.5em; \}/.test(card), "the source line keeps its room even when there is no citation");
assert.ok(/HK_CARD_MAXLEN = 140/.test(src), "the card asks for a wisdom short enough to fit");
assert.ok(/function hkFitsCard\(t\)/.test(src) && /function hkForCard\(\)/.test(src), "and picks one that fits instead of cutting one that does not");
assert.ok(/hkForCard\(\)/.test(src.slice(src.indexOf("function paintHekamWidget"))), "the card paints that one");
var body = src.slice(src.indexOf("function paintHekamWidget"), src.indexOf("function paintHekamWidget") + 6000).replace(/\/\*[\s\S]*?\*\//g, "");
assert.ok(body.indexOf("…") < 0 && body.indexOf("...") < 0, "no ellipsis cut anywhere in the card painter");
console.log("ok   the wisdom card is a fixed 760x300 with four lines and a reserved source line");
