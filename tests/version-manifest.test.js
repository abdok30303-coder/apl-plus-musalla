/* v8.9.108: app/version.json carries a copy of the script list for anyone reading the repo.
   It had drifted (73 of 82 entries, different order). js/build.js is the one manifest;
   tools/make-bundle.py syncs the copy on every build, and this test fails if it slips again. */
var fs = require("fs"), path = require("path"), assert = require("assert");
var app = path.join(__dirname, "..", "app");
var build = fs.readFileSync(path.join(app, "js", "build.js"), "utf8");
var m = /"scripts"\s*:\s*\[(.*?)\]/s.exec(build);
assert.ok(m, "no scripts array in js/build.js");
var want = (m[1].match(/"[^"]+"/g) || []).map(function (s) { return s.slice(1, -1); });
assert.ok(want.length > 50, "build.js lists " + want.length + " scripts");
var vj = JSON.parse(fs.readFileSync(path.join(app, "version.json"), "utf8"));
var cx = fs.readFileSync(path.join(app, "config.xml"), "utf8");
var cv = (cx.match(/version="(\d+\.\d+\.\d+)"/g) || []).map(function (m) { return m.slice(9, -1); })[0];
assert.ok(cv, "no x.y.z version in config.xml");
assert.strictEqual(vj.version, cv, "version.json version must equal config.xml (" + cv + ")");
assert.deepStrictEqual(vj.scripts, want, "version.json scripts must equal js/build.js");
/* every listed script must exist, and the bundle must hold it */
var bundle = fs.readFileSync(path.join(app, "js", "app.bundle.js"), "utf8");
want.forEach(function (rel) {
    assert.ok(fs.existsSync(path.join(app, rel)), "missing script " + rel);
    assert.ok(bundle.indexOf("/* === " + rel + " === */") >= 0, "not in the bundle: " + rel);
});
console.log("version-manifest: ok (" + want.length + " scripts)");
