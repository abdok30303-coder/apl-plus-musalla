/* node tests/no-internal-ids.test.js - guard: nothing that ships (app/ or the built bundle) may carry chat message numbers or
   internal project names. Comments included: the source is published. */
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
var root = path.join(__dirname, "..", "app"), bad = [], n = 0;
var RX = /telegram|financial mentor|\bhis (?:request|report)\b[^\n]{0,20}\b\d{8}\b|\b4\d{7}\b/i;
(function walk(d) {
    fs.readdirSync(d).forEach(function (f) {
        var p = path.join(d, f), st = fs.statSync(p);
        if (st.isDirectory()) { if (f !== "node_modules" && f !== ".git") walk(p); return; }
        if (!/\.(js|css|md|sh|html|xml|json)$/i.test(f) || st.size > 8e6) return;
        n++; var s = fs.readFileSync(p, "utf8"), lines = s.split("\n");
        for (var i = 0; i < lines.length; i++) {
            var m = lines[i].match(/telegram|financial mentor|(?:^|[^0-9.\-a-z#_])4\d{7}(?![0-9.a-z])/i);
            if (m && !/^\s*"?[A-Za-z]*(sha|hash|id)/i.test(lines[i])) bad.push(path.relative(root, p) + ":" + (i + 1) + " " + m[0]);
        }
    });
})(root);
assert.ok(n > 50, "scanned files: " + n);
assert.deepStrictEqual(bad.slice(0, 15), [], "internal ids/names found (" + bad.length + ")");
console.log("ok   no chat ids or internal names in " + n + " shipped files");
