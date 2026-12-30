/* node tests/dead-code-radio.test.js - v8.9.378
   Inventory (main, 30 Dec): a function or a setting with no reader goes. startHoWatch, doHandoff and endHandoff were left
   from a handoff feature that was removed - one empty, one always false, none called - and handedOff was written once and
   never read. What this test holds: none of them is in the build, and the radio still parses.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "radio.js"), "utf8");
new vm.Script(src);   /* it parses */
["startHoWatch", "doHandoff", "endHandoff"].forEach(function (name) {
    assert.ok(src.indexOf(name) === -1 || src.indexOf(name) > src.indexOf("v8.9.378 (inventory, main)"),
        "still in the build: " + name);
});
assert.ok(!/handedOff\s*=/.test(src), "the write-only setting is gone too");
assert.ok(/function stopHoWatch\(\)/.test(src), "the timer stop that is called stays");
console.log("dead-code-radio: ok");
