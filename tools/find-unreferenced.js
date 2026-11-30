#!/usr/bin/env node
/* tools/find-unreferenced.js
   Report-only scan for files under app/ that no other shipped file seems to reference by name.
   HEURISTIC, NOT PROOF - plain substring search over every text-like file's content:
     - a file reached through a COMPUTED path at runtime, e.g. "images/apps/" + name + "-tile.png",
       will not literally contain the target filename anywhere and WILL be falsely flagged - check
       any such pattern by hand before touching those files;
     - a filename that happens to appear in an unrelated comment or string will be marked
       "referenced" even if nothing actually loads it (a false negative, the safer direction).
   Nothing is ever deleted. Default run only prints a report. --quarantine <dir> MOVES (does not
   delete) the candidates into <dir>, keeping each one's original relative path, so they can be
   reviewed and, only once confirmed safe, removed for good.
   Usage:
     node tools/find-unreferenced.js
     node tools/find-unreferenced.js --quarantine ../orphan-review
*/
"use strict";
var fs = require("fs");
var path = require("path");

var APP_DIR = path.join(__dirname, "..", "app");
var TEXT_EXT = [".js", ".json", ".html", ".xml", ".css", ".md", ".txt"];
var ALWAYS_KEEP = ["index.html", "config.xml", "icon.png", "version.json", "CHANGELOG.md", "app.bundle.js"];

function walk(dir, out) {
    var entries = fs.readdirSync(dir, { withFileTypes: true });
    for (var i = 0; i < entries.length; i++) {
        var e = entries[i], full = path.join(dir, e.name);
        if (e.isDirectory()) walk(full, out); else out.push(full);
    }
    return out;
}
function isTextFile(p) { return TEXT_EXT.indexOf(path.extname(p).toLowerCase()) !== -1; }
function countOccurrences(hay, needle) {
    if (!needle) return 0;
    var n = 0, i = 0;
    while (true) { i = hay.indexOf(needle, i); if (i === -1) break; n++; i += needle.length; }
    return n;
}

var allFiles = walk(APP_DIR, []);
var textFiles = allFiles.filter(isTextFile);
var contents = {};
var corpus = textFiles.map(function (p) { var c = fs.readFileSync(p, "utf8"); contents[p] = c; return c; }).join("\n");

var results = [];
allFiles.forEach(function (p) {
    var rel = path.relative(APP_DIR, p).split(path.sep).join("/");
    var base = path.basename(p);
    if (ALWAYS_KEEP.indexOf(base) !== -1) return;
    var ownContent = contents[p] || "";
    var total = countOccurrences(corpus, rel) + (rel === base ? 0 : countOccurrences(corpus, base));
    var ownCount = countOccurrences(ownContent, rel) + (rel === base ? 0 : countOccurrences(ownContent, base));
    if (total - ownCount <= 0) results.push({ path: rel, size: fs.statSync(p).size });
});
results.sort(function (a, b) { return b.size - a.size; });
var totalBytes = results.reduce(function (s, r) { return s + r.size; }, 0);

console.log("Unreferenced-file candidates under app/ (heuristic, report-only - see header for its limits):");
if (!results.length) { console.log("  none found"); }
else {
    results.forEach(function (r) { console.log("  " + (r.size / 1024).toFixed(1) + " KB  " + r.path); });
    console.log("Total: " + results.length + " files, " + (totalBytes / 1024).toFixed(1) + " KB");
}
var qIdx = process.argv.indexOf("--quarantine");
if (qIdx !== -1 && results.length) {
    var dest = path.resolve(process.argv[qIdx + 1] || "orphan-review");
    results.forEach(function (r) {
        var to = path.join(dest, r.path);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.renameSync(path.join(APP_DIR, r.path), to);
    });
    console.log("Moved " + results.length + " file(s) to " + dest + " - review, then delete by hand.");
}
