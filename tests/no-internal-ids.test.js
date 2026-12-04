/* node tests/no-internal-ids.test.js - guard: nothing in the repo (app/, tests/, tools/, docs, workflows) may carry chat message
   numbers or internal project names, comments included: the repo is public. Binary files and releases/ are skipped. */
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
var root = path.join(__dirname, ".."), bad = [], n = 0;
var SELF = ["tests/no-internal-ids.test.js", "tests/retire-safe.test.js"];
var RX = new RegExp("tele" + "gram|financial " + "mentor|pin\\.it|reference " + "video|(?:^|[^0-9.\\-a-z#_])4\\d{7}(?![0-9.a-z])", "i");
(function walk(d) {
    fs.readdirSync(d).forEach(function (f) {
        var p = path.join(d, f), rel = path.relative(root, p).split(path.sep).join("/"), st = fs.statSync(p);
        if (st.isDirectory()) { if ([".git", "node_modules", "releases"].indexOf(f) < 0) walk(p); return; }
        if (SELF.indexOf(rel) >= 0 || st.size > 8e6 || !/\.(js|css|md|sh|html|xml|json|yml|yaml|py|txt)$/i.test(f)) return;
        n++; var lines = fs.readFileSync(p, "utf8").split("\n");
        for (var i = 0; i < lines.length; i++) { var m = lines[i].match(RX); if (m) bad.push(rel + ":" + (i + 1)); }
    });
})(root);
assert.ok(n > 100, "scanned files: " + n);
assert.deepStrictEqual(bad.slice(0, 15), [], "internal ids/names found (" + bad.length + ")");
console.log("ok   no chat ids or internal names in " + n + " repo files");
