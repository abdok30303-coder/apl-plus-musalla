/* hikam-font.test.js (v8.9.144): the Wisdom reader is read from three metres away on a television.
   The owner photographed a wisdom that came out at phone size, so the reading size is checked here for what it is:
   a ladder with a television floor, capped by the room the look really leaves, and measured again once the font has
   loaded. The numbers are run for real against the module's own helpers (APL.hikam._fit). */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "hikam.js"), "utf8");
var sb = { console: console, Math: Math, Date: Date, String: String, JSON: JSON, Array: Array,
    document: { createElement: function () { return {}; } }, localStorage: { getItem: function () { return null; }, setItem: function () {} } };
sb.window = sb; sb.APL = { KEY: {} }; vm.createContext(sb); vm.runInContext(src, sb);
var F = sb.APL.hikam._fit;
assert.ok(F && F.fontFor && F.roomSize && F.floorFor, "the sizing helpers are exported for the tests");

/* 1. the ladder: no step is smaller than a television needs (the old one fell to 36px and its loop to 26px) */
[20, 60, 90, 106, 170, 200, 260, 300, 350, 450].forEach(function (n) {
    var s = F.fontFor(n);
    assert.ok(s >= 44, n + " letters must not be set below 44px, got " + s);
    assert.ok(s <= F.max, n + " letters must stay inside the ceiling, got " + s);
});
assert.ok(F.fontFor(106) > F.fontFor(300), "a short wisdom is set larger than a long one");
assert.ok(F.min >= 40, "the television floor is 40px or more, got " + F.min);

/* 2. the room: the sizes the two looks really hold, measured in a 1920x1080 shot of the window
      (the calm card leaves 1000x353 under the medallion, 1000x535 without it; the arch leaves 1000x392) */
assert.ok(F.roomSize(1000, 353, 106) >= 64, "a 106-letter wisdom gets at least 64px in the calm card");
assert.ok(F.roomSize(1000, 535, 106) >= 80, "without the medallion the same wisdom reaches 80px");
assert.ok(F.roomSize(1000, 535, 450) >= 40, "even the longest wisdom in the library clears 40px without the medallion");
assert.ok(F.roomSize(1000, 392, 450) >= 34, "the arch still holds the longest wisdom at 34px or more");
assert.ok(F.roomSize(0, 0, 100) === 0, "no measurement yet answers 0, never a guessed size");

/* 3. the floor follows the saved reader size but never drops to phone text */
assert.ok(F.floorFor("majlis", 1) >= 40, "the default setting keeps the 40px floor");
assert.ok(F.floorFor("majlis", 32 / 56) >= 34, "the smallest saved setting still keeps 34px, got " + F.floorFor("majlis", 32 / 56));
assert.ok(F.floorFor("majlis", 32 / 56) < F.floorFor("majlis", 1), "the saved setting still changes the size");

/* 4. the reader really uses them: one sizing path, a re-measure once the font is ready, no 26px floor left */
assert.ok(/function sizeText\(\)/.test(src) && /sizeText\(\);/.test(src), "paint sizes the text through sizeText");
assert.ok(/document\.fonts\.ready/.test(src) && /function refit\(\)/.test(src), "the size is measured again once Amiri has loaded");
assert.ok(src.indexOf(".hk-box.hk-long .hk-medal{display:none}") > 0, "a long wisdom gives up the medallion for its height");
assert.ok(/canDropMedallion\(\)/.test(src), "only a look with straight sides may give the medallion up");
assert.ok(src.indexOf("? 24 : 26") < 0 && src.indexOf("st.skin === \"mushaf\" ? 24") < 0, "the old 24/26px floor is gone");
assert.ok(/Math\.max\(themeBase\(\), fontFor\(n\)/.test(src), "the two approved designs are a floor now, not a flat size");
/* 19 Dec 2026 (owner): «متصغّرش النص عشان تدخّل النص كله» - the size steps down to the floor and no further; what
   the frame cannot hold at the floor becomes another page */
assert.ok(/Math\.max\(want, floor\)/.test(src), "the size is not the larger of the ladder and the floor");
assert.ok(src.indexOf("fs -= 2") < 0, "the reader still steps the type down to fit the frame");
assert.ok(/function measure\(\)/.test(src) && /function scrollBy\(px\)/.test(src),
    "a passage the frame cannot hold is not scrolled");
console.log("PASS: the Wisdom reader is set for a television, and nothing is cut");
