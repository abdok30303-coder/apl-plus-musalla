/* node tests/release-notes-on-rerun.test.js - v8.9.374
   A re-run against an existing release used to upload the package, set it as latest, and never touch the notes - so the
   unsigned warning and the one-reinstall line were missing from the published page, which is the one place they have to
   be. The notes are now written once, before either path, and both paths use the same file.
   What this test holds:
     1. Both paths write the notes file and pass it to gh.
     2. The existing-release path edits the notes as well as uploading.
     3. The unsigned paragraph and the provenance line are in the file whichever path ran.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process");
var yml = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "release.yml"), "utf8");

/* the publish step: from its name to the next step */
var a = yml.indexOf("      - name: Create or update the release");
assert.ok(a > 0, "the publish step is where the test expects it");
var b = yml.indexOf("      - name: Retire superseded files", a);
assert.ok(b > a, "and it ends where the next step begins");
var step = yml.slice(a, b);
var runAt = step.indexOf("        run: |\n");
var block = step.slice(runAt + "        run: |\n".length).split("\n").map(function (l) {
    return l.replace(/^          /, "");
}).join("\n").replace(/\$\{\{ steps\.signed\.outputs\.signed \}\}/g, "no");

function scenario(exists) {
    var dir = fs.mkdtempSync(path.join(os.tmpdir(), "notes-"));
    fs.mkdirSync(path.join(dir, "releases"));
    var ver = "9.9.9", file = "releases/salah-launcher-v" + ver + ".wgt";
    fs.writeFileSync(path.join(dir, file), "package bytes");
    var hash = cp.execSync("sha256sum " + file, { cwd: dir, encoding: "utf8" }).trim();
    fs.writeFileSync(path.join(dir, file + ".sha256"), hash + "\n");
    fs.writeFileSync(path.join(dir, file + ".build.json"), JSON.stringify({ version: ver, commit: "built456", tree_dirty: false, sha256: hash.split(" ")[0] }) + "\n");
    var bin = path.join(dir, "bin");
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, "gh"), "#!/bin/sh\n" +
        "case \"$1 $2\" in\n" +
        "  'release view') [ \"" + (exists ? "1" : "0") + "\" = 1 ] && exit 0 || exit 1 ;;\n" +
        "esac\n" +
        "echo \"$@\" >> \"" + path.join(dir, "gh.log") + "\"\n", { mode: 0o755 });
    fs.writeFileSync(path.join(dir, "step.sh"), "set -e\nTAG=v" + ver + "\n" + block + "\n");
    var out;
    try {
        out = cp.execSync("sh step.sh", { cwd: dir, encoding: "utf8", env: Object.assign({}, process.env,
            { PATH: bin + ":" + process.env.PATH, GITHUB_SHA: "abc123", RUNNER_TEMP: dir }) });
    } catch (e) {
        return { ok: false, out: String(e.stdout || "") + String(e.stderr || ""), dir: dir };
    }
    return { ok: true, out: out, dir: dir };
}

function notesOf(r) {
    var f = path.join(r.dir, "notes.md");
    return fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "";
}
function ghLog(r) {
    var f = path.join(r.dir, "gh.log");
    return fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "";
}

/* 1. a first publish: notes written, create carries them */
var first = scenario(false);
assert.strictEqual(first.ok, true, "the first publish runs: " + first.out.slice(0, 300));
var n1 = notesOf(first);
assert.ok(/unsigned/.test(n1), "the unsigned warning is in the notes file");
assert.ok(/Published from abc123\. Package built from built456\. Package sha256: /.test(n1), "and the line naming both commits: " + n1.slice(-200));
assert.ok(/--notes-file/.test(ghLog(first)), "create is given the notes file");

/* 2. a re-run against an existing release: the notes are written and the edit carries them */
var rerun = scenario(true);
assert.strictEqual(rerun.ok, true, "the re-run path runs: " + rerun.out.slice(0, 300));
var n2 = notesOf(rerun);
assert.ok(/unsigned/.test(n2), "the re-run writes the unsigned warning too: " + n2.slice(0, 200));
assert.ok(/If you are on an older version/.test(n2), "and the reinstall line");
assert.ok(/Published from abc123\. Package built from built456\./.test(n2), "and the same line on a re-run");
var log2 = ghLog(rerun);
assert.ok(/release upload/.test(log2), "the package is uploaded");
assert.ok(/release edit v9\.9\.9 --latest --notes-file/.test(log2), "and the notes are edited onto the existing release: " + log2);
assert.ok(!/release create/.test(log2), "no second release is created");
console.log("release-notes-on-rerun: ok");
