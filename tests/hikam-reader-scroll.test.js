/* node tests/hikam-reader-scroll.test.js - v8.9.148: the Wisdom reader keeps a big fixed type and scrolls a long passage.

   Owner 19 Dec 2026: «يسطي الخط برضه صغير في الحكمة الكبيره», then «كبيرة وخلي فيه امكانيه ننزل تحت اكننا بنتصفح»
   and «متصغّرش الخط أبدًا عشان النص يدخل».

   So: the size is the larger of the ladder's choice and the floor (66px at 1920x1080, 44px at 1280x720, scaled with
   the window up to 4K), a passage taller than the frame is read by scrolling it, a thin bar on the side says where
   the reader is, and Down/Up move the text before they move to another wisdom.
*/
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "hikam.js"), "utf8");
var sb = { console: console, Math: Math, Date: Date, String: String, JSON: JSON, Array: Array,
    document: { createElement: function () { return {}; } }, localStorage: { getItem: function () { return null; }, setItem: function () {} } };
sb.window = sb; sb.APL = { KEY: {} }; vm.createContext(sb); vm.runInContext(src, sb);
var H = sb.APL.hikam;

/* 1. the type never shrinks to fit: one size, the larger of the ladder and the floor */
assert.ok(/var floor = Math\.max\(24, Math\.round\(floorFor\(st\.skin, pref\) \* sc\)\), fs = Math\.min\(Math\.round\(FS_MAX \* sc\), Math\.max\(want, floor\)\)/.test(src),
    "sizeText() does not set one size from the ladder and the floor");
assert.ok(src.indexOf("fs -= 2") < 0, "the reader still steps the type down to fit the frame");
assert.ok(src.indexOf("fs > 28") < 0 && src.indexOf("fs > floor") < 0, "a shrink loop is still in the reader");
assert.ok(/var FS_MIN = 66, FS_MAX = 96, LONG_AT = 170;/.test(src), "the floor is not 66px at 1920x1080");
assert.ok(/Math\.max\(0\.62, Math\.min\(2, h \/ 1080\)\)/.test(src), "the window scale does not reach 4K");
var sc = H._fit.scale();
assert.ok(Math.round(66 * sc) >= 66 && Math.round(66 * sc) <= 132, "the floor does not scale with the window");

/* 2. a passage longer than the frame is scrolled, in a window of its own */
assert.ok(/\.hk-page\{position:relative;width:100%;overflow:hidden\}/.test(src), "there is no page window to scroll inside");
assert.ok(/function measure\(\)/.test(src) && /st\.scrollMax = Math\.max\(0, need - avail\)/.test(src),
    "measure() does not work out how far the passage can be scrolled");
assert.ok(/function scrollBy\(px\)/.test(src), "scrollBy() is missing");
assert.ok(/st\.text\.style\.transform = y \? "translateY\("/.test(src), "scrollBy() does not move the text");
assert.ok(/function atEnd\(\)/.test(src) && /function atTop\(\)/.test(src), "the ends of the passage are not known");

/* 3. a thin bar on the side, not a page counter */
assert.ok(/\.hk-bar\{position:absolute;left:0;top:0;bottom:0;width:5px/.test(src), "the scroll bar is missing");
assert.ok(/\.hk-bar-thumb\{position:absolute;left:0;width:5px/.test(src), "the scroll bar has no thumb");
assert.ok(/st\.barThumb\.style\.height = thumb \+ "px"/.test(src) && /st\.barThumb\.style\.top = /.test(src),
    "the thumb does not follow the scroll");
assert.ok(src.indexOf('T("صفحة ", "page ")') < 0, "the page counter is still in the head");

/* 4. the keys scroll before they leave the wisdom */
var onKey = /function onKey\([\s\S]*?\n    \}/.exec(src);
assert.ok(onKey, "onKey() was not found");
assert.ok(/c === K\.DOWN && scrollBy\(lineStep\(\)\)/.test(onKey[0]), "Down does not scroll the text");
assert.ok(/c === K\.UP && scrollBy\(-lineStep\(\)\)/.test(onKey[0]), "Up does not scroll the text back");
assert.ok(onKey[0].indexOf("scrollBy(lineStep())") < onKey[0].indexOf("c === K.DOWN) step(1)"),
    "Down moves to the next wisdom before it scrolls");

/* 5. the frame the reader gives the text, and the medallion it takes */
assert.ok(/\.hk-col\{position:relative;z-index:1;width:1640px;width:min\(1640px,86vw\);/.test(src), "the text column is not the frame's inner rectangle (with a plain fallback first)");
assert.ok(/\.hk-body\{flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:18px 26px 0;/.test(src), "the text has no safety margin inside the frame");
assert.ok(/border-bottom-width:1px;border-radius:22px;/.test(src), "the frame still curves into the first line");
assert.ok(/\.hk-niche\{position:absolute;top:2px;bottom:6px;width:1720px;width:min\(1720px,92vw\);/.test(src), "the frame is not 1720px wide (with a plain fallback first)");
assert.ok(/if \(n > LONG_AT\) medal = Math\.round\(medal \* 0\.5\);/.test(src), "the medallion is not halved for a long passage");

/* 6. the text is readable, not faded: ivory on the dark card, and nothing leaves it transparent */
assert.ok(/\.hk-text\{font-family:'HkAmiri',serif;line-height:1\.75;width:100%;color:#f5efe0;text-shadow:0 1px 2px rgba\(0,0,0,\.9\)/.test(src),
    "the wisdom text is not the ivory #f5efe0 with a tight shadow");
assert.ok(src.indexOf('restart(st.bodyEl, "hk-in")') < 0, "the text is faded in again, which leaves it at low opacity");

console.log("PASS: the wisdom reader keeps a 66px floor and scrolls a long passage, with a thin bar and a readable ink");
