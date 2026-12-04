/* node tests/calendar-clamp.test.js - two small guards from the review batch:
   8/37: a Hijri month in the calendar grid is 29 or 30 days, even when two fixed months disagree.
   4/19: the qada pad takes 8 digits, so an absurd period says so on the result screen. */
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
var cal = fs.readFileSync(path.join(__dirname, "..", "app", "js", "hijrical.js"), "utf8");
var qada = fs.readFileSync(path.join(__dirname, "..", "app", "js", "qada.js"), "utf8");

var ml = /function monthLen\(first\) \{[\s\S]*?\n/.exec(cal);
assert.ok(ml, "monthLen found");
assert.ok(/return n < 29 \? 29 : \(n > 30 \? 30 : n\)/.test(ml[0]), "monthLen clamps to 29..30, got: " + ml[0].trim());
var f = new Function("toH", "var monthLen = " + ml[0].replace("function monthLen", "function") + "; return monthLen;");
[[28, 29], [29, 29], [30, 30], [31, 30]].forEach(function (c) {
    var got = f(function (j) { return { m: j < c[0] ? 1 : 2 }; })(0);
    assert.strictEqual(got, c[1], "a walk that counts " + c[0] + " days must give " + c[1] + ", got " + got);
});
console.log("ok   a Hijri month in the grid stays 29 or 30 days");

assert.ok(/days > 14610/.test(qada), "the result screen checks for an absurd period");
assert.ok(/الرقم كبير جدًا/.test(qada), "and says so in Arabic");
assert.ok(/very large period/.test(qada), "and in English");
console.log("ok   an absurd qada period is called out on the result screen");
