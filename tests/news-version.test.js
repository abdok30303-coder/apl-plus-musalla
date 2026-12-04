/* v8.9.108 (review 4/22): the "what's new" screen is a hand-written list. Its first entry must be the
   version being shipped, and version.json's notes must carry the same number, or the screen tells the
   user about an older release than the one they just got. */
var fs = require("fs"), path = require("path"), assert = require("assert");
var app = path.join(__dirname, "..", "app");
var build = fs.readFileSync(path.join(app, "js", "build.js"), "utf8");
var version = /"version"\s*:\s*"([^"]+)"/.exec(build)[1];
var sm = fs.readFileSync(path.join(app, "js", "safe-mode.js"), "utf8");

function firstEntry(name) {
    var m = new RegExp(name + '\\s*=\\s*\\[\\s*"([^"]*)"').exec(sm);
    assert.ok(m, name + " not found in safe-mode.js");
    return m[1];
}
["NEWS_AR", "NEWS_EN"].forEach(function (name) {
    var first = firstEntry(name);
    assert.ok(first.indexOf("\u2714 " + version + ":") === 0,
        name + " starts with " + JSON.stringify(first.slice(0, 24)) + ", expected the shipped version " + version);
});
var vj = JSON.parse(fs.readFileSync(path.join(app, "version.json"), "utf8"));
assert.strictEqual(vj.version, version, "version.json version vs build.js");
assert.ok(String(vj.notes).indexOf("v" + version) === 0, "version.json notes start with v" + version);
console.log("news-version: ok (" + version + ")");
