/* node tests/adhan-back-log.test.js - the adhan card's way back leaves a PASS or a FAIL on the TV for every kind of
   source, the twenty-second guard is the one that marks a timeout, and the log keeps only the last five. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");
var adhan = fs.readFileSync(path.join(__dirname, "..", "app", "js", "adhan-screen.js"), "utf8");
var settings = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");

assert.ok(/function backLog\(\)/.test(src) && /function backLogAdd\(/.test(src), "the way back keeps a log");
assert.ok(/apl\.adhanBack\.log/.test(src), "it is kept on the TV, not in memory only");
assert.ok(/l\.slice\(0, 5\)/.test(src), "five entries, the newest first");
assert.ok(/function backKind\(rec\)/.test(src) && /t === "HDMI"\) return "hdmi"/.test(src) && /t === "TV"\) return "antenna"/.test(src), "each attempt is named by the kind of source: an HDMI input, the tuner, or nothing");
assert.ok(/ok: true, route: "app-control"/.test(src), "a switch the screen took is a PASS");
assert.ok(/ok: false, why: "switch-refused"/.test(src), "a refused switch is a FAIL");
assert.ok(/ok: false, why: "no-target"/.test(src), "so is having nothing to go back to");
assert.ok(/function backMarkFail\(why\)/.test(src) && /backMarkFail: backMarkFail/.test(src), "the card's guard can mark the timeout itself");
assert.ok(/S\.backMarkFail\("timeout-20s"\)/.test(adhan) && /guard = setTimeout\(function \(\) \{ guard = 0; try \{ if \(S\.backMarkFail\)/.test(adhan), "the twenty-second guard marks it, before it leaves");
assert.ok(/\}, 20000\);/.test(adhan), "the guard is still twenty seconds");
assert.ok(/Adhan Return Log/.test(settings) && /sys\.backLog/.test(settings), "Settings shows the log, read-only");
console.log("ok   the adhan's way back leaves a PASS or FAIL per source kind");
