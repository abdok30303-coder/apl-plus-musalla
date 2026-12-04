/* node tests/zakat-netbusy.test.js - if the price request throws on send(), the loading line must come
   down (review 5/27). zakat.js raised netBusy(true) before send() and only onload/onerror lowered it,
   so a throw in send() left the line up until the 20-second netBusy watchdog. */
"use strict";
var fs = require("fs"), assert = require("assert"), src = fs.readFileSync(__dirname + "/../app/js/zakat.js", "utf8");
var m = /\n    function getJson\(url, cb\) \{[\s\S]*?\n    \}\n/.exec(src);
assert.ok(m, "getJson not found in zakat.js");
var calls = [];
function make(throwOnSend) {
    var g = { XMLHttpRequest: function () { this.open = function () {}; this.send = function () { if (throwOnSend) throw new Error("boom"); }; } };
    var APL = { netBusy: function (on, label) { calls.push([!!on, label || ""]); } };
    var fn = new Function("global", "APL", "ar", m[0].replace("function getJson", "var getJson = function") + "\nreturn getJson;");
    return fn(g, APL, function () { return true; });
}
make(true)("https://example.invalid/x", function () {});
assert.deepStrictEqual(calls.map(function (c) { return c[0]; }), [true, false],
    "raised then lowered, got " + JSON.stringify(calls));
assert.ok(/أسعار الذهب/.test(calls[0][1]), "the line carries its label");
console.log("ok   a send() that throws still lowers the loading line");

/* and the normal failure path is unchanged: onerror lowers it once */
calls.length = 0;
var getJson = make(false);
var xhrRef = null;
var fn2 = new Function("global", "APL", "ar", m[0].replace("function getJson", "var getJson = function") + "\nreturn getJson;");
var g2 = { XMLHttpRequest: function () { var self = this; xhrRef = self; this.open = function () {}; this.send = function () {}; } };
fn2(g2, { netBusy: function (on, l) { calls.push([!!on, l || ""]); } }, function () { return true; })("u", function () {});
xhrRef.onerror();
assert.deepStrictEqual(calls.map(function (c) { return c[0]; }), [true, false], "onerror lowers it once");
console.log("ok   onerror still lowers it once");
