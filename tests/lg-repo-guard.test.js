/* v8.9.379: tools/make-lg-repo.py updates docs/lg-repo in place and never replaces it. apps.json points
   fullDescriptionUrl at description.html, so a run that drops description.html or README.md publishes a
   live 404 (that happened once with 8.9.379). Two checks: with the files present they survive byte for
   byte, and with either missing the script refuses instead of writing anything. */
"use strict";
var fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process"), assert = require("assert");
var root = path.join(__dirname, ".."), script = path.join(root, "tools", "make-lg-repo.py");

function run(dir) {
    return cp.spawnSync("python3", [script, "--out", dir], { cwd: root, encoding: "utf8" });
}
function fresh(withFiles) {
    var d = fs.mkdtempSync(path.join(os.tmpdir(), "lg-repo-"));
    if (withFiles) {
        fs.writeFileSync(path.join(d, "description.html"), "<html>hand written description</html>\n");
        fs.writeFileSync(path.join(d, "README.md"), "# how these files are generated\n");
    }
    return d;
}

/* 1. the two hand-written files survive, and the script does its own work next to them */
var ok = fresh(true);
var before = {
    html: fs.readFileSync(path.join(ok, "description.html"), "utf8"),
    readme: fs.readFileSync(path.join(ok, "README.md"), "utf8")
};
var r = run(ok);
assert.strictEqual(r.status, 0, "the script must run when both files are there: " + (r.stderr || ""));
assert.ok(fs.existsSync(path.join(ok, "apps.json")), "apps.json written");
assert.strictEqual(fs.readFileSync(path.join(ok, "description.html"), "utf8"), before.html,
    "description.html must be byte for byte the same after a run");
assert.strictEqual(fs.readFileSync(path.join(ok, "README.md"), "utf8"), before.readme,
    "README.md must be byte for byte the same after a run");
console.log("PASS  description.html and README.md survive a run untouched");

/* 2. no description.html: refuse, write nothing */
var noHtml = fresh(true);
fs.unlinkSync(path.join(noHtml, "description.html"));
var r2 = run(noHtml);
assert.notStrictEqual(r2.status, 0, "the script must refuse when description.html is missing");
assert.ok(/refusing to run/.test(r2.stderr) && /description\.html/.test(r2.stderr),
    "the refusal names the missing file: " + r2.stderr);
assert.ok(!fs.existsSync(path.join(noHtml, "apps.json")), "nothing is written when it refuses");
console.log("PASS  a missing description.html stops it before anything is written");

/* 3. no README.md: same */
var noReadme = fresh(true);
fs.unlinkSync(path.join(noReadme, "README.md"));
var r3 = run(noReadme);
assert.notStrictEqual(r3.status, 0, "the script must refuse when README.md is missing");
assert.ok(/refusing to run/.test(r3.stderr) && /README\.md/.test(r3.stderr), "the refusal names README.md");
console.log("PASS  a missing README.md stops it too");

/* 4. an empty directory (the whole-directory-replace mistake) is refused, not created into */
var empty = fs.mkdtempSync(path.join(os.tmpdir(), "lg-repo-empty-"));
var r4 = run(empty);
assert.notStrictEqual(r4.status, 0, "the script must refuse on a directory without the two files");
assert.ok(!fs.existsSync(path.join(empty, "apps.json")), "an empty directory is left empty");
console.log("PASS  an empty directory is refused instead of filled");

console.log("lg-repo-guard: 4 checks passed");
