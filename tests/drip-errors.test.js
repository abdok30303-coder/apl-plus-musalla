/* node tests/drip-errors.test.js - DRIP: a failed or changed market-data service ends on the error screen (never an empty screen or zero figures), a typed QQQQ is not converted, About names QQQ vs QQQQ. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
var s = fs.readFileSync(path.join(__dirname, "..", "app", "js", "drip.js"), "utf8");
assert.ok(/if \(err\) \{ st\.err = errText\(err, sym\); show\("error"\); return; \}/.test(s), "a fetch error shows the error screen");
assert.ok(/if \(x\.status !== 200 \|\| !x\.responseText\) return once\("http"\);[\s\S]{0,200}if \(!j\) return once\("http"\);/.test(s), "a blocked or unreadable answer is an error, not data");
assert.ok(/once\(h \? null : "nodata", h\)/.test(s), "an answer with no usable prices is 'no data'");
assert.ok(/may also be down or changed/.test(s) && /خدمة البيانات متوقفة/.test(s), "the message names the service being down or changed, in both languages");
assert.ok(!/replace\(\/QQQQ|"QQQQ" *:|=== *"QQQQ"/i.test(s), "QQQQ is not converted in code");
assert.ok(/QQQ instead of the retired QQQQ/.test(s) && /QQQ بدل QQQQ/.test(s), "About names the QQQ / QQQQ difference");
console.log("ok   drip: errors end on the error screen; QQQQ not converted; About names it");
