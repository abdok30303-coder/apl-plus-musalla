/* node tests/js-syntax.test.js - every script in app/js must parse.
   A single unescaped quote inside a NEWS line (a build note that says "9:00 pm" inside a double-quoted string) broke
   safe-mode.js on the TV: the whole module stopped loading and the launcher logged "Uncaught SyntaxError". This runs
   node's own parser over every file, so a broken build never leaves the machine. */
"use strict";
var fs = require("fs"), path = require("path"), cp = require("child_process"), assert = require("assert");
var dir = path.join(__dirname, "..", "app", "js");
var files = fs.readdirSync(dir).filter(function (f) { return /\.js$/.test(f); });
var bad = [];
files.forEach(function (f) {
    var r = cp.spawnSync(process.execPath, ["--check", path.join(dir, f)], { encoding: "utf8" });
    if (r.status !== 0) bad.push(f + ": " + String(r.stderr || "").split("\n").filter(function (l) { return /Error/.test(l); })[0]);
});
assert.deepStrictEqual(bad, [], "these files do not parse:\n  " + bad.join("\n  "));
console.log("ok   every script in app/js parses (" + files.length + " files)");
