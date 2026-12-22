/* node tests/lg-radio-engine.test.js - the radio starts on an engine the screen actually has.
   radio.js tries every stream address on AVPlay first and falls back to the page's <audio> element. webOS has no
   webapis.avplay, so on an LG screen the whole first half of the chain was spent on an engine that cannot exist,
   one timeout per address, before the audio element was ever tried. Without AVPlay the HTML5 engine now starts first.
   The decision function is taken out of the real file and run here, so this is the shipped code, not a copy. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "radio.js"), "utf8");

/* ---- the real hasAvPlay(), lifted from radio.js ---- */
var m = /function hasAvPlay\(\) \{[\s\S]*?\n    \}/.exec(SRC);
assert.ok(m, "hasAvPlay() found in radio.js");
function hasAvPlayWith(global) {
    return new Function("global", m[0] + "\nreturn hasAvPlay();")(global);
}

assert.strictEqual(hasAvPlayWith({}), false, "no webapis means no AVPlay (the webOS case)");
assert.strictEqual(hasAvPlayWith({ webapis: {} }), false, "webapis without avplay means no AVPlay");
assert.strictEqual(hasAvPlayWith({ webapis: { avplay: {} } }), true, "a Tizen screen with avplay is detected");
assert.strictEqual(hasAvPlayWith({ get webapis() { throw new Error("boom"); } }), false, "a throwing lookup is not a crash");

/* ---- the chain starts on HTML5 when there is no AVPlay ---- */
assert.ok(/var useH5 = !hasAvPlay\(\) \|\| k >= list\.length;/.test(SRC),
    "the chain picks the HTML5 engine first when the screen has no AVPlay");
assert.ok(/\(useH5 \? openH5\(curUrl, token\) : openOne\(curUrl, token\)\)/.test(SRC),
    "the chosen engine is the one that runs");

/* ---- a Tizen screen keeps its order: AVPlay first, HTML5 after ---- */
assert.ok(/k >= list\.length/.test(SRC), "the AVPlay half still runs first when AVPlay exists");

console.log("lg-radio-engine: ok");
