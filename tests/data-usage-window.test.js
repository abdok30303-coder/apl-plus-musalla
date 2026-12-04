/* node tests/data-usage-window.test.js - the 7/30-day windows are calendar days (review, same class as the
   zakat hawl): subtracting 6*24h of milliseconds across a clock change lands on the wrong day. */
"use strict";
var fs = require("fs"), assert = require("assert");
var src = fs.readFileSync(__dirname + "/../app/js/data-usage.js", "utf8");
var body = /\n    function back\(now, days\) \{[^\n]*\n/.exec(src);
assert.ok(body, "back() found");
var back = new Function("dayKey", body[0].replace("function back", "var back = function") + "\nreturn back;")
    (function (d) { var p = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); });
assert.strictEqual(back(new Date(2026, 11, 4, 0, 30), 6), "2026-11-28", "6 days back from 4 Dec, even just after midnight");
assert.strictEqual(back(new Date(2026, 11, 4, 23, 50), 6), "2026-11-28", "and late at night");
assert.strictEqual(back(new Date(2026, 11, 1, 1, 0), 29), "2026-11-02", "29 days back from 1 Dec");
assert.strictEqual(back(new Date(2026, 0, 1, 0, 10), 6), "2025-12-26", "across the new year");
assert.ok(/ago = back\(now, 6\)/.test(src) && /ago30 = back\(now, 29\)/.test(src), "range() uses it for both windows");
console.log("ok   the data-usage windows are calendar days");
