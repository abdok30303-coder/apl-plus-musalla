/* node tests/retire-safe.test.js - retire.js: no internal chat ids or names in the file that gets published, and nothing typed can
   reach innerHTML as markup (audit). */
"use strict";
var fs = require("fs"), assert = require("assert");
["retire.js", "retire-engine.js"].forEach(function (f) {
    var s = fs.readFileSync(__dirname + "/../app/js/" + f, "utf8");
    assert.ok(!/telegram|financial mentor|\b4\d{7}\b/i.test(s), f + " still has internal chat ids or names");
});
var src = fs.readFileSync(__dirname + "/../app/js/retire.js", "utf8");
var dg = /    function dg\(x\) \{[^\n]*\n/.exec(src); assert.ok(dg, "dg found");
var f = new Function("APL", dg[0] + "return dg;");
var d = f({ digits: function (x) { return x; } }), d2 = f({});
["<img src=x onerror=1>7", "5&amp;", "\"'<>"].forEach(function (x) { assert.ok(!/[&<>"']/.test(d(x)) && !/[&<>"']/.test(d2(x)), "dg strips markup characters: " + x); });
assert.strictEqual(d("1234.5"), "1234.5"); assert.strictEqual(d(42), "42"); assert.strictEqual(d("%"), "%");
/* the only input is the digit pad */
var pad = /var PAD = (\[[^\]]*\]);/.exec(src); var keys = JSON.parse(pad[1]);
keys.forEach(function (k) { assert.ok(/^[0-9.<]$/.test(k), "pad key " + k); });
console.log("ok   retire: no internal ids; dg() drops markup characters; the pad has digits only");
