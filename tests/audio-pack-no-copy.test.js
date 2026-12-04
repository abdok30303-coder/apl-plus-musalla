/* node tests/audio-pack-no-copy.test.js - the .wgt carries no sound files, so audio-pack.js no longer tries to copy any from the package. */
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
var root = path.join(__dirname, "..", "app", "js"), bad = [];
fs.readdirSync(root).forEach(function (f) {
    if (!/\.js$/.test(f) || f === "app.bundle.js" || f === "bg-daemon.js") return;
    var s = fs.readFileSync(path.join(root, f), "utf8");
    if (/res\/wgt\/audio|wgt-package\/audio|persistAudioFiles|apl\.audio\.persisted/.test(s)) bad.push(f);
});
assert.deepStrictEqual(bad, [], "no reference to a bundled audio folder: " + bad);
var s = fs.readFileSync(path.join(root, "audio-pack.js"), "utf8");
assert.ok(/APL\.audioPack = \{/.test(s) || /audioPack/.test(s), "the pack's public object is still there");
assert.ok(/DIR_NAME/.test(s) && /AVPlay|avplay/i.test(s), "folder lookup and playback code untouched");
var py = fs.readFileSync(path.join(__dirname, "..", "tools", "build-wgt.py"), "utf8");
assert.ok(/"\.mp3"/.test(py), "build still skips .mp3 (that is why the copy could never work)");
console.log("ok   audio-pack: no copy-from-package code; folder lookup and playback remain");
