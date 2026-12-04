/* node tests/errlog-screen.test.js - errlog.js keeps the last 50 errors and its header points at an
   "Error Log" screen that was never built (review 8/31). TV Check now lists the last ten. */
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "tv-check.js"), "utf8");
var body = /\n    function errorLines\(list, max\) \{[\s\S]*?\n    \}\n/.exec(src);
assert.ok(body, "errorLines found");
var errorLines = new Function("global", body[0].replace("function errorLines", "var errorLines = function") + "\nreturn errorLines;")({ Date: Date });
var list = [];
for (var i = 1; i <= 12; i++) list.push({ t: new Date(2026, 11, 4, 8, i).getTime(), k: "err", m: "boom " + i, w: "js/x.js:1", n: 1 });
list[11].n = 3;
var out = errorLines(list);
assert.strictEqual(out.length, 10, "ten lines, got " + out.length);
assert.ok(/^12\/04 08:12 · boom 12 · js\/x\.js:1 ×3$/.test(out[0]), "newest first, with the count: " + out[0]);
assert.ok(/boom 3 ·/.test(out[9]), "the tenth line is the tenth newest: " + out[9]);
assert.strictEqual(errorLines(list, 50).length, 12, "the USB copy carries all of them");
console.log("ok   the error lines: newest first, time, file, repeat count");
assert.ok(/showErrors/.test(src) && /APL_ERRLOG/.test(src), "TV Check reads APL_ERRLOG");
assert.ok(/\{ label: "USB", run: function \(\) \{ exportUsb\(errorLines\(list, 50\)\); \} \}/.test(src), "the full log goes to the USB stick");
assert.ok(/مفيش أخطاء مسجلة/.test(src), "an empty log says so");
console.log("ok   TV Check has the Error Log screen and the USB copy");
