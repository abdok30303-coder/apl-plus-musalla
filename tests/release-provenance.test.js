/* node tests/release-provenance.test.js - v8.9.374
   A package that does not correspond to the commit being published must not go out silently. The .sha256 beside the
   file only proves the file has not changed since it was hashed; it says nothing about which tree built it.
   What this test holds:
     1. tools/build-wgt.py writes <wgt>.build.json with the version, the commit, the hash, the size and whether the tree
        was dirty.
     2. The release workflow refuses: a missing .build.json, a version that does not match the tag, a package built from
        a dirty tree, a package built from another commit, a hash that does not match, and a version.json inside the
        package that does not match the tag.
     3. The release notes carry the commit and the package hash.
   The workflow's own block is run in a temp tree, so this is behaviour, not a grep.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process"), crypto = require("crypto");
var root = path.join(__dirname, "..");
var yml = fs.readFileSync(path.join(root, ".github", "workflows", "release.yml"), "utf8");
var build = fs.readFileSync(path.join(root, "tools", "build-wgt.py"), "utf8");

/* 1. the builder writes the provenance */
assert.ok(/\.wgt\.build\.json|out \+ "\.build\.json"/.test(build), "build-wgt.py writes the build.json");
assert.ok(/"commit": commit,/.test(build), "with the commit");
assert.ok(/"tree_dirty": bool\(dirty\)/.test(build), "and whether the tree was dirty");

/* 2. run the workflow's provenance block in a temp tree */
var a = yml.indexOf("      - name: Was this package built from the commit being published?");
var b = yml.indexOf("      - name: Is this package signed?");
assert.ok(a > 0 && b > a, "the provenance step is where the test expects it");
var step = yml.slice(a, b);
var runAt = step.indexOf("        run: |\n");
var block = step.slice(runAt + "        run: |\n".length).split("\n").map(function (l) {
    return l.replace(/^          /, "");
}).join("\n");

function makeZip(dir, version) {
    /* a zip of an app/ tree, the way the package is built */
    var work = path.join(dir, "app");
    fs.mkdirSync(work, { recursive: true });
    fs.writeFileSync(path.join(work, "version.json"), JSON.stringify({ version: version }));
    fs.writeFileSync(path.join(work, "main.js"), "console.log('hello');\n");
    var z = path.join(dir, "salah-launcher-v" + version + ".wgt");
    cp.execSync("cd " + work + " && zip -q -X " + z + " version.json main.js");
    return z;
}
function scenario(opts) {
    var dir = fs.mkdtempSync(path.join(os.tmpdir(), "prov-"));
    fs.mkdirSync(path.join(dir, "releases"));
    var ver = opts.version || "9.9.9";
    var file = path.join(dir, "releases", "salah-launcher-v" + ver + ".wgt");
    var inside = opts.insideVersion || ver;
    var built = makeZip(dir, inside);
    fs.renameSync(built, file);
    var hash = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
    if (opts.prov !== null) {
        var prov = Object.assign({
            version: ver, commit: "abc123", tree_dirty: false, sha256: hash,
            size: fs.statSync(file).size, built_at: "2026-12-28T00:00:00Z"
        }, opts.prov || {});
        fs.writeFileSync(file + ".build.json", JSON.stringify(prov));
    }
    fs.writeFileSync(path.join(dir, "step.sh"), "set -e\nTAG=v" + ver + "\n" +
        block.replace("tools/check-package-tree.py", path.join(root, "tools", "check-package-tree.py")) + "\n");
    try {
        var out = cp.execSync("sh step.sh", { cwd: dir, encoding: "utf8", env: Object.assign({}, process.env, { GITHUB_SHA: opts.sha || "abc123" }) });
        return { ok: true, out: out };
    } catch (e) {
        return { ok: false, out: String(e.stdout || "") + String(e.stderr || "") };
    }
}

var missing = scenario({ prov: null });
assert.strictEqual(missing.ok, false, "a package with no build.json must fail the release");
assert.ok(/has no \.build\.json/.test(missing.out), "and say so: " + missing.out.slice(0, 200));

var okCase = scenario({});
assert.strictEqual(okCase.ok, true, "a package built from the published commit passes: " + okCase.out.slice(0, 300));
assert.ok(/Package provenance OK/.test(okCase.out), "and says what it checked");

/* a different commit is not a failure on its own: a merge commit differs from the branch the package was built on, and
   what matters is that the package carries the published tree. It is reported, and the contents decide. */
var otherCommit = scenario({ sha: "deadbeef" });
assert.strictEqual(otherCommit.ok, true, "a package built from another commit passes when it carries the same tree: " + otherCommit.out.slice(0, 200));
assert.ok(/built from abc123; this release publishes deadbeef/.test(otherCommit.out), "and the difference is reported");

/* a package that does not carry the published tree fails, and says which file */
var dir2 = fs.mkdtempSync(path.join(os.tmpdir(), "prov-tree-"));
fs.mkdirSync(path.join(dir2, "releases"));
var file2 = path.join(dir2, "releases", "salah-launcher-v9.9.9.wgt");
fs.mkdirSync(path.join(dir2, "app"));
fs.writeFileSync(path.join(dir2, "app", "version.json"), JSON.stringify({ version: "9.9.9" }));
fs.writeFileSync(path.join(dir2, "app", "main.js"), "console.log('the tree');\n");
cp.execSync("cd " + path.join(dir2, "app") + " && zip -q -X " + file2 + " version.json main.js");
var h2 = crypto.createHash("sha256").update(fs.readFileSync(file2)).digest("hex");
fs.writeFileSync(file2 + ".build.json", JSON.stringify({ version: "9.9.9", commit: "abc123", tree_dirty: false, sha256: h2 }));
fs.writeFileSync(path.join(dir2, "app", "main.js"), "console.log('changed after the build');\n");
fs.writeFileSync(path.join(dir2, "step.sh"), "set -e\nTAG=v9.9.9\n" + block.replace('tools/check-package-tree.py', path.join(root, "tools", "check-package-tree.py")) + "\n");
var treeCase;
try { treeCase = { ok: true, out: cp.execSync("sh step.sh", { cwd: dir2, encoding: "utf8", env: Object.assign({}, process.env, { GITHUB_SHA: "abc123" }) }) }; }
catch (e) { treeCase = { ok: false, out: String(e.stdout || "") + String(e.stderr || "") }; }
assert.strictEqual(treeCase.ok, false, "a package that does not carry the published tree must fail: " + treeCase.out.slice(0, 300));
assert.ok(/does not carry the app\/ tree|differs from the tree/.test(treeCase.out), "and say which file: " + treeCase.out.slice(0, 300));

var dirty = scenario({ prov: { tree_dirty: true } });
assert.strictEqual(dirty.ok, false, "a package built from a dirty tree must fail");
assert.ok(/uncommitted changes/.test(dirty.out), "and say why");

var wrongVersion = scenario({ prov: { version: "9.9.8" } });
assert.strictEqual(wrongVersion.ok, false, "a package whose build.json version differs from the tag must fail");

var wrongHash = scenario({ prov: { sha256: "0".repeat(64) } });
assert.strictEqual(wrongHash.ok, false, "a package that does not match its build.json hash must fail");

var insideWrong = scenario({ insideVersion: "9.9.8" });
assert.strictEqual(insideWrong.ok, false, "a version.json inside the package that differs from the tag must fail");
assert.ok(/version\.json inside the package says 9\.9\.8/.test(insideWrong.out), "and say which file: " + insideWrong.out.slice(0, 200));

/* 3. the notes carry the provenance */
assert.ok(/Published from %s\. Package built from %s\. Package sha256: %s\./.test(yml), "the release notes carry the publishing commit, the build commit and the package hash");

/* 4. v8.9.374: a stray compiled Python file must never reach the package again. 8.9.372 carries
      background/__pycache__/ez-page-receiver.cpython-310.pyc because a build ran while that folder was in the tree. */
assert.ok(/EXCLUDE_DIRS = \{"__pycache__"\}/.test(build), "build-wgt.py excludes __pycache__");
assert.ok(/"\.pyc"/.test(build), "and .pyc");
var tool = fs.readFileSync(path.join(root, "tools", "check-package-tree.py"), "utf8");
assert.ok(/EXCLUDE_DIRS = \{"__pycache__"\}/.test(tool), "the tree check ignores it on the tree side");
(function () {
    var dir = fs.mkdtempSync(path.join(os.tmpdir(), "prov-pyc-"));
    var app = path.join(dir, "app");
    fs.mkdirSync(path.join(app, "background", "__pycache__"), { recursive: true });
    fs.writeFileSync(path.join(app, "version.json"), JSON.stringify({ version: "9.9.9" }));
    fs.writeFileSync(path.join(app, "background", "__pycache__", "x.cpython-310.pyc"), "compiled");
    var clean = path.join(dir, "clean.wgt"), dirty = path.join(dir, "dirty.wgt");
    cp.execSync("cd " + app + " && zip -q -X " + clean + " version.json");
    cp.execSync("cd " + app + " && zip -q -X " + dirty + " version.json background/__pycache__/x.cpython-310.pyc");
    var cmd = "python3 " + path.join(root, "tools", "check-package-tree.py") + " ";
    var okClean = true, okDirty = true;
    try { cp.execSync(cmd + clean + " " + app, { stdio: "pipe" }); } catch (e) { okClean = false; }
    try { cp.execSync(cmd + dirty + " " + app, { stdio: "pipe" }); } catch (e) { okDirty = false; }
    assert.strictEqual(okClean, true, "a package without the stray file passes");
    assert.strictEqual(okDirty, false, "a package carrying a .pyc the tree does not ship fails the gate");
})();

console.log("release-provenance: ok");
