/* luxe-theme.test.js (v8.9.110): the luxury theme is one shared CSS file linked after custom.css,
   covers every calculator window prefix, keeps the body.perf flat fallback, and no window pad
   still shows the old delete glyph. */
"use strict";
var fs = require("fs"), assert = require("assert");
var html = fs.readFileSync(__dirname + "/../app/index.html", "utf8");
assert.ok(html.indexOf('<link id="apl-luxe-css" rel="stylesheet" href="css/luxe.css">') > html.indexOf('href="css/custom.css"'), "luxe.css linked after custom.css");
var css = fs.readFileSync(__dirname + "/../app/css/luxe.css", "utf8");
["mw", "zk", "qd", "rt", "dr", "fh", "kd"].forEach(function (p) {
    assert.ok(css.indexOf("body ." + p + "-box") > 0, p + " frame override");
    assert.ok(css.indexOf("body ." + p + "-box .is-focused") > 0, p + " focus override");
    assert.ok(css.indexOf("body.perf ." + p + "-box") > 0, p + " perf fallback");
});
assert.ok(css.indexOf("#0A1512") > 0 && css.indexOf("#D4AF6A") > 0 && css.indexOf("#F2D492") > 0, "emerald/gold palette present");
assert.ok(/#101A16/.test(css), "perf flat colour present");
var depth = 0, ok = true;
for (var i = 0; i < css.length; i++) { if (css[i] === "{") depth++; else if (css[i] === "}") depth--; if (depth < 0) ok = false; }
assert.ok(ok && depth === 0, "luxe.css braces balanced");
["mawareeth", "zakat", "qada", "retire"].forEach(function (m) {
    var js = fs.readFileSync(__dirname + "/../app/js/" + m + ".js", "utf8");
    assert.ok(js.indexOf("&#9003;") < 0, m + ": no old delete glyph in the pad");
});
var tv = fs.readFileSync(__dirname + "/../app/js/track-viewer.js", "utf8");
assert.ok(tv.indexOf("#412d2e") < 0 && tv.indexOf("#b17c6a") < 0, "image viewer left the brown palette");
var ic = fs.readFileSync(__dirname + "/../app/js/icons.js", "utf8");
assert.ok(/\n\s+dice:/.test(ic) === false, "no dice icon left");
console.log("PASS: luxe theme linked, covers all 7 windows, perf fallback kept");
