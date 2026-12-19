/* node tests/pickers-and-wisdom-size.test.js - the surah picker is the reciter picker's size, no name shrinks on
   focus, and no wisdom is set below the television floor.

   Owner 17 Dec 2026: «الحكم ... بتبقي خطها صغير» · «صفحة اختيار السور ... لسه الصفحة صغيره لازم تكبر زي صفحة
   اختيار القاري» · «لما بقف علي اسم سورة او اسم قارئ الاسم بيصغر».

   Measured on 8.9.144 at 1920x1080: the surah page drew four columns (item 189x34, name 15px) beside the reciter
   page's two (451x62, 26px); the focused reciter name dropped from 26px to 15px; and a 440-letter wisdom was set
   at 39px. This test holds the three answers: the two pages share their metrics, focus never changes a name's
   size, and the reader's floor is a floor.
*/
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
var ROOT = path.join(__dirname, "..");
function read(p) { return fs.readFileSync(path.join(ROOT, p), "utf8"); }

var css = read("app/css/custom.css");
var hk = read("app/js/hikam.js");

/* 1. the two pickers carry the same metrics: two columns each, and one name size for both */
assert.ok(/\.qa-modal-inner--surah \.qa-surah-grid \{[\s\S]*?grid-template-columns: repeat\(2, 1fr\)/.test(css),
    "the surah grid is not two columns like the reciter grid");
assert.ok(/\.qa-modal-inner--surah \.qa-surah-item \{ padding: 9px 16px; border-radius: 10px; min-height: 62px; \}/.test(css),
    "the surah rows do not take the reciter rows' padding and height");
var shared = /\.qa-modal-inner--surah \.qa-surah-item \.qa-item-name,[\s\S]*?\.qa-modal-inner--reciter \.qa-reciter-item\.is-focused \.qa-rec-name \{\s*font-size: 26px !important;/.exec(css);
assert.ok(shared, "the two pickers do not share one name size (26px) for the plain and the focused row");

/* 2. no focus rule may change a name's size - the last word on it is the shared 26px above */
var focusRules = css.match(/[^}]*is-focused[^{]*\{[^}]*font-size[^}]*\}/g) || [];
var offenders = focusRules.filter(function (r) {
    if (/qa-item-name|qa-rec-name/.test(r)) {
        /* the shared rule sets 26px for the focused row too; anything else is a shrink or a jump */
        return !/font-size: 26px !important/.test(r);
    }
    return false;
});
assert.deepEqual(offenders.map(function (r) { return r.replace(/\s+/g, " ").trim().slice(0, 90); }), [],
    "a focus rule still changes the size of a surah or reciter name");

/* 3. the reader's floor, tiers and last-resort shrink */
var floor = /var FS_MIN = (\d+), FS_MAX = (\d+), LONG_AT = (\d+);/.exec(hk);
assert.ok(floor, "FS_MIN/FS_MAX/LONG_AT were not found");
assert.ok(parseInt(floor[1], 10) >= 48, "the reader floor is below 48px (a television three metres away)");
assert.ok(/n <= 350 \? 60 : 52/.test(hk), "the long-text tiers are not 60/52");
/* 19 Dec 2026 (owner): «متصغّرش النص عشان تدخّل النص كله - كبّر الخط وسيب النص يكمل سطور/يتنقل» - the shrink
   under the floor is gone; a passage the frame cannot hold at the floor turns pages instead */
assert.ok(hk.indexOf("fs > 28") < 0, "the reader still shrinks a passage under the television floor");
assert.ok(/Math\.max\(want, floor\)/.test(hk), "the size is not the larger of the ladder and the floor");
assert.ok(/function scrollBy\(px\)/.test(hk), "the reader cannot scroll a long passage");
assert.ok(/tr\.bottom > br\.bottom \+ 1 \|\| tr\.top < br\.top - 1/.test(hk),
    "overflows() does not measure the text against the body it sits in");
assert.ok(/function canDropMedallion\(\) \{\s*var t = readerTheme\(\);/.test(hk),
    "the medallion is given up on every look, which pushed the text past the frame's inner edge");
/* the surah page takes the reciter page's own numbers */
assert.ok(/\.qa-modal-inner--rec\.qa-modal-inner--surah \{\s*width: 78% !important;\s*max-width: 1240px !important;/.test(css),
    "the surah panel is not the reciter panel's size");
assert.ok(/\.qa-modal-inner--surah \.qa-surah-item \{ padding: 9px 16px; border-radius: 10px; min-height: 62px; \}/.test(css),
    "a surah row is not a reciter row");

console.log("ok   pickers share their metrics, focus changes no name size, and the wisdom floor is 48px");
