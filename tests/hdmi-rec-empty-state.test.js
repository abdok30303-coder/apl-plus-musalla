/* v8.9.123: the HDMI recording SHOW screen told the user "Press START first" while the only button was OK, and START is a
   different Settings row. The empty screen must offer the way to start the recording itself, from the one recorder function. */
var assert = require("assert"), fs = require("fs"), path = require("path");
var tree = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");
var ar = fs.readFileSync(path.join(__dirname, "..", "app", "js", "lang-ar.js"), "utf8");

assert(tree.indexOf("function startHdmiRec()") > 0, "one recorder function");
assert(tree.indexOf("function hdmiRecRun()") > 0, "one runner used by both places");
assert(tree.indexOf('vetro(action(APL.t("HDMI Picture Recording: START"), hdmiRecRun,') > 0, "the START row uses it");
assert(tree.indexOf('if (empty) btns.unshift({ label: APL.t("Start the recording now"), run: hdmiRecRun });') > 0,
    "the empty screen offers the button that starts the recording");
assert(tree.indexOf('L.push(APL.t("No picture snapshots. Press START first."))') < 0,
    "the dead end that told the user to press a key that is not on the screen is gone");
assert(tree.indexOf("No snapshots saved: the recording has not run yet") > 0, "the empty screen says what is wrong");
assert(ar.indexOf('"Start the recording now": "ابدأ التسجيل دلوقتي"') > 0, "Arabic copy for the button");
assert(ar.indexOf("مفيش لقطات محفوظة: التسجيل لسه ما اشتغلش") > 0, "Arabic copy for the empty line");
console.log("hdmi-rec-empty-state.test.js passed");
