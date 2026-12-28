/* node tests/release-hash-required.test.js - v8.9.374
   A release published without its .sha256 is an artifact no TV can self-update from: the updater refuses a package it
   cannot verify. release.yml used to check the hash only when both files happened to be there, and uploaded the .wgt
   alone when the hash was missing, so the failure happened on the TV instead of in the workflow.
   What this test holds:
     1. The pre-publish check fails when the .sha256 is missing, empty, or does not match the package.
     2. It passes when both are there and match.
     3. The upload always carries both files.
     4. The unsigned warning is still a warning, not a failure.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process");
var yml = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "release.yml"), "utf8");

/* 1 + 2. run the real loop from the workflow, in a temp tree */
var a = yml.indexOf('          ver="${TAG#v}"');
var b = yml.indexOf("      - name: Was this package built from the commit being published?");
assert.ok(a > 0 && b > a, "the pre-publish block is where the test expects it");
var block = yml.slice(a, b);
assert.ok(/\[ -f "\$f\.sha256" \] \|\| \{ echo "::error::\$f has no \.sha256 beside it/.test(block),
    "a missing .sha256 is a hard failure with a sentence naming the file");
assert.ok(/\[ -n "\$want" \] \|\| \{ echo "::error::\$f\.sha256 is empty/.test(block), "an empty hash fails too");
assert.ok(!/if \[ -f "\$f" \] && \[ -f "\$f\.sha256" \]; then/.test(yml), "the old 'only check when both exist' is gone");

var dir = fs.mkdtempSync(path.join(os.tmpdir(), "aplrel-"));
fs.mkdirSync(path.join(dir, "releases"));
function run(tag) {
    var f = path.join(dir, "check.sh");
    fs.writeFileSync(f, "set -e\nTAG=" + tag + "\n" + block + "\necho CHECK_OK\n");
    try { return { ok: true, out: cp.execSync("sh " + f, { encoding: "utf8", cwd: dir, stdio: "pipe" }) }; }
    catch (e) { return { ok: false, out: String(e.stdout || "") + String(e.stderr || "") }; }
}
var wgt = path.join(dir, "releases", "salah-launcher-v9.9.9.wgt");
fs.writeFileSync(wgt, "package bytes");
var good = cp.execSync("sha256sum " + wgt, { encoding: "utf8" }).trim();

var missing = run("v9.9.9");
assert.strictEqual(missing.ok, false, "no .sha256: the release must fail");
assert.ok(/has no \.sha256 beside it/.test(missing.out), "and say which file: " + missing.out);

fs.writeFileSync(wgt + ".sha256", "");
var empty = run("v9.9.9");
assert.strictEqual(empty.ok, false, "an empty .sha256 fails too");

fs.writeFileSync(wgt + ".sha256", "0000000000000000000000000000000000000000000000000000000000000000  salah-launcher-v9.9.9.wgt\n");
var wrong = run("v9.9.9");
assert.strictEqual(wrong.ok, false, "a wrong hash fails");
assert.ok(/does not match its \.sha256/.test(wrong.out), "and names both values: " + wrong.out);

fs.writeFileSync(wgt + ".sha256", good + "\n");
var ok = run("v9.9.9");
assert.strictEqual(ok.ok, true, "both present and matching passes: " + ok.out);
assert.ok(/CHECK_OK/.test(ok.out), "the check ran to the end");

/* 3. the upload carries both, always */
assert.ok(/assets="\$file \$file\.sha256 \$file\.build\.json"/.test(yml), "the release always uploads the package, its hash and its build.json");
assert.ok(!/if \[ -f "\$file\.sha256" \]; then assets=/.test(yml), "the conditional upload is gone");

/* 4. an unsigned package is still a warning, not a failure */
var sig = yml.slice(yml.indexOf("Is this package signed?"), yml.indexOf("      - name:", yml.indexOf("Is this package signed?") + 10));
assert.ok(/WARNING on purpose/.test(sig), "the unsigned case keeps its comment");
assert.ok(!/exit 1/.test(sig), "and never fails the run");
console.log("release-hash-required: ok");
