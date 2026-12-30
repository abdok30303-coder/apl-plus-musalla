/* tests/no-internal-ids-lib.js - the shared scanner behind the three no-internal-ids guards.
   Nothing in the repo (app/, tests/, tools/, docs, workflows) may carry chat message numbers or internal
   project names, comments included: the repo is public. Binary files, releases/ and the generated dist/ are skipped.
   The guard is split in three so each part finishes quickly: app, tests, and everything else. */
"use strict";
var fs = require("fs"), path = require("path");
var root = path.join(__dirname, "..");
var SELF = ["tests/no-internal-ids-lib.js", "tests/no-internal-ids-app.test.js",
            "tests/no-internal-ids-tests.test.js", "tests/no-internal-ids-rest.test.js",
            "tests/no-internal-ids-docs.test.js",
            "tests/retire-safe.test.js"];
var SKIP_DIRS = [".git", "node_modules", "releases", "dist", ".testres", ".testres2", "__pycache__"];
var RX = new RegExp("tele" + "gram|financial " + "mentor|pin\\.it|reference " + "video|(?:^|[^0-9.\\-a-z#_])4\\d{7}(?![0-9.a-z])", "i");
module.exports = function scan(roots, label, floor) {
    var bad = [], n = 0;
    function walk(d) {
        fs.readdirSync(d).forEach(function (f) {
            var p = path.join(d, f), rel = path.relative(root, p).split(path.sep).join("/"), st = fs.statSync(p);
            if (st.isDirectory()) { if (SKIP_DIRS.indexOf(f) < 0) walk(p); return; }
            if (SELF.indexOf(rel) >= 0 || st.size > 8e6 || !/\.(js|css|md|sh|html|xml|json|yml|yaml|py|txt)$/i.test(f)) return;
            n++; var text = fs.readFileSync(p, "utf8"), m;
            /* one pass over the whole file instead of splitting it into lines: the preview tree is 47 MB of generated
               JS and splitting it cost more than the scan itself. A hit still reports its line number. */
            var g = new RegExp(RX.source, "gi");
            while ((m = g.exec(text))) {
                bad.push(rel + ":" + (text.slice(0, m.index).split("\n").length));
                if (m.index === g.lastIndex) g.lastIndex++;
            }
        });
    }
    roots.forEach(function (r) { var p = path.join(root, r); if (fs.existsSync(p)) { if (fs.statSync(p).isDirectory()) walk(p); else { n++; } } });
    require("assert").ok(n >= floor, label + ": scanned files " + n + " (expected at least " + floor + ")");
    require("assert").deepStrictEqual(bad.slice(0, 15), [], label + ": internal ids/names found (" + bad.length + ")");
    console.log("ok   " + label + ": no chat ids or internal names in " + n + " files");
};
