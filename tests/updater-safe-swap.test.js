/* node tests/updater-safe-swap.test.js - the in-launcher update never copies over the running launcher folder.
   v8.9.192 broke a TV with file:///index.html: the old code ran cp -a over the live folder and the rollback only
   ran when cp returned an error, so an interrupted copy left the folder without index.html.
   v8.9.193 builds the new tree beside the folder, checks it there, swaps it in with renames and keeps the old one
   until the new one is verified in place. These tests run the real generated shell script against throwaway
   folders: the happy path, a package that is not a launcher, and a swap that fails after the old folder moved. */
"use strict";
var fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert"), cp = require("child_process"), crypto = require("crypto");

var U = fs.readFileSync(path.join(__dirname, "..", "app", "js", "updater.js"), "utf8");

/* ---- the generated script, as the TV would receive it ---- */
var m = /    function script\(v, o, hash\) \{[\s\S]*?\n    \}\n/.exec(U);
assert.ok(m, "script() found in updater.js");
function buildScript(v, o, hash) {
    var fn = new Function("wgtUrl", m[0] + "\nreturn script;")(
        function (ver) { return "https://example.invalid/releases/salah-launcher-v" + ver + ".wgt"; });
    return fn(v, o, hash);
}

/* the old, dangerous line must be gone: no file-by-file copy over the live folder, no rollback that depends on cp */
var src = buildScript("9.9.9", { DIR: "/tmp/upd", W: "/tmp/app" }, "-");
assert.ok(!/cp -a \$T\/x\/\. \$W\//.test(src), "no cp over the live launcher folder");
assert.ok(/NW=\$W\.aplnew; OW=\$W\.aplold/.test(src), "staging and old folders are named beside the launcher folder");
assert.ok(/mv \$W \$OW/.test(src) && /mv \$NW \$W/.test(src), "the swap is two renames");
assert.ok(/mv \$OW \$W/.test(src), "the old folder is put back when the swap fails");
assert.ok(/last-good\.wgt/.test(src), "the package that worked is kept on the TV");
assert.ok(/for f in config\.xml author-signature\.xml signature1\.xml/.test(src), "the installed config.xml and signatures are carried into the new tree");
assert.ok(/recover-failed/.test(src), "a rerun repairs an interrupted swap before deleting anything");
assert.ok(/grep -Fqw \$V/.test(src), "the version match is exact, not a pattern");
assert.ok(/function cleanOld\(\)/.test(U) && /setTimeout\(cleanOld/.test(U), "the app drops the kept old tree once it boots");
assert.ok(/f swap cannot-create-staging/.test(src), "a staging failure is reported as a swap failure");
/* Vetro's rules for the command: one line, no backslash, no single quote inside the script */
assert.ok(src.indexOf("\n") < 0, "the script is one line");
assert.ok(src.indexOf("\\") < 0, "the script carries no backslash");
assert.ok(src.indexOf("'") < 0, "the script carries no single quote");

/* ---- throwaway folders ---- */
function mkTree(dir, version, big) {
    fs.mkdirSync(path.join(dir, "js"), { recursive: true });
    fs.writeFileSync(path.join(dir, "config.xml"), "<widget id=\"com.abdok.salahlauncher\" version=\"" + version + "\"/>");
    fs.writeFileSync(path.join(dir, "index.html"), "<html><body>launcher</body></html>");
    fs.writeFileSync(path.join(dir, "js", "boot.js"), "/* boot " + version + " */");
    fs.writeFileSync(path.join(dir, "js", "app.bundle.js"), "/* bundle " + version + " */");
    fs.writeFileSync(path.join(dir, "js", "build.js"), "var BUILD = \"" + version + "\";\n");
    if (big) fs.writeFileSync(path.join(dir, "js", "filler.bin"), crypto.randomBytes(1200000));   /* incompressible: the .wgt must pass the >1 MB check */
}
function pack(srcDir, out) {
    cp.execFileSync("zip", ["-q", "-r", "-X", out, "."], { cwd: srcDir });
}
function run(script, wgtPath) {
    var s = script.replace(/https:\/\/example\.invalid\/releases\/salah-launcher-v[0-9.]*\.wgt/, "file://" + wgtPath);
    var r = cp.spawnSync("sh", ["-c", s], { encoding: "utf8", timeout: 120000 });
    return { status: r.status, out: (r.stdout || "") + (r.stderr || "") };
}
function status(dir) {
    try { return fs.readFileSync(path.join(dir, "status"), "utf8").trim(); } catch (e) { return ""; }
}
function has(file) { return fs.existsSync(file); }
function versionOf(app) {
    try { return /"([0-9.]+)"/.exec(fs.readFileSync(path.join(app, "js", "build.js"), "utf8"))[1]; } catch (e) { return ""; }
}

var root = fs.mkdtempSync(path.join(os.tmpdir(), "apl-swap-"));
var app = path.join(root, "wgt"), upd = path.join(root, "upd"), pkg = path.join(root, "pkg");
mkTree(app, "8.9.192", false);
fs.mkdirSync(upd, { recursive: true });
mkTree(pkg, "8.9.193", true);
var wgt = path.join(root, "salah-launcher-v8.9.193.wgt");
pack(pkg, wgt);

/* 1. the happy path: the new tree lands, the old one is gone, the package is kept, nothing is left behind */
var r1 = run(buildScript("8.9.193", { DIR: upd, W: app }, "-"), wgt);
assert.strictEqual(status(upd), "OK", "happy path reports OK (" + status(upd) + ") " + r1.out.slice(0, 200));
assert.strictEqual(versionOf(app), "8.9.193", "the launcher folder holds the new version");
assert.ok(has(path.join(app, "index.html")) && has(path.join(app, "js", "boot.js")) && has(path.join(app, "js", "app.bundle.js")), "the essential files are there");
assert.ok(has(path.join(upd, "last-good.wgt")), "the package that worked is kept on the TV");
assert.ok(!has(app + ".aplnew"), "the staging folder is gone");
assert.ok(has(app + ".aplold"), "the old tree is kept until the app proves it boots (updater.cleanOld drops it)");
assert.ok(!has(path.join(upd, "u.wgt")), "the download is cleaned up");
assert.ok(has(path.join(app, "config.xml")), "the installed config.xml survives the swap (the package copy is dropped)");
assert.ok(/<widget/.test(fs.readFileSync(path.join(app, "config.xml"), "utf8")), "and it is the real one, not an empty file");

/* 2. a package that is not this launcher: nothing is touched */
mkTree(app, "8.9.192", false);
var bad = path.join(root, "bad"), badWgt = path.join(root, "bad.wgt");
mkTree(bad, "8.9.193", true);
fs.unlinkSync(path.join(bad, "index.html"));
pack(bad, badWgt);
var r2 = run(buildScript("8.9.193", { DIR: upd, W: app }, "-"), badWgt);
assert.ok(/^FAIL:verify/.test(status(upd)), "a package without index.html fails at verify (" + status(upd) + ")");
assert.strictEqual(versionOf(app), "8.9.192", "the launcher folder is untouched");
assert.ok(has(path.join(app, "index.html")), "index.html is still there");

/* 3. a swap that fails after the old folder moved aside: the old folder comes back */
mkTree(app, "8.9.192", false);
var s3 = buildScript("8.9.193", { DIR: upd, W: app }, "-").replace("mv $NW $W >>$L 2>&1", "false");
var r3 = run(s3, wgt);
assert.ok(/^FAIL:swap:swap-failed-old-restored/.test(status(upd)), "the swap failure is reported (" + status(upd) + ")");
assert.strictEqual(versionOf(app), "8.9.192", "the old launcher folder is back");
assert.ok(has(path.join(app, "index.html")), "index.html is back");

/* 4. staging cannot be created (a read-only parent): nothing is touched */
mkTree(app, "8.9.192", false);
var ro = path.join(root, "ro"), roApp = path.join(ro, "wgt");
fs.mkdirSync(ro, { recursive: true });
mkTree(roApp, "8.9.192", false);
fs.chmodSync(ro, 0o555);
var r4 = run(buildScript("8.9.193", { DIR: upd, W: roApp }, "-"), wgt);
fs.chmodSync(ro, 0o755);
assert.ok(/^FAIL:(swap|writable)/.test(status(upd)), "a read-only parent refuses before touching anything (" + status(upd) + ")");
assert.strictEqual(versionOf(roApp), "8.9.192", "the read-only launcher folder is untouched");
assert.ok(has(path.join(roApp, "index.html")), "index.html is still there");

/* 5. the space guard: the install refuses before downloading when the TV is short of room */
assert.ok(/NEED_D_KB = \d+/.test(U) && /NEED_W_KB = \d+/.test(U), "the free-space thresholds exist");
assert.ok(/freeD < NEED_D_KB/.test(U) && /freeW < NEED_W_KB/.test(U), "both partitions are checked before the download");
assert.ok(/echo FREE_W_KB=/.test(U), "the launcher folder's partition is measured in the preflight");
assert.ok(/space: \[4,/.test(U), "the space failure has its own step in the report");

/* 5b. the version match is exact: 8.9.19 must not pass for 8.9.190 */
mkTree(app, "8.9.192", false);
var oldPkg = path.join(root, "old"), oldWgt = path.join(root, "old.wgt");
mkTree(oldPkg, "8.9.19", true);
pack(oldPkg, oldWgt);
var r5 = run(buildScript("8.9.190", { DIR: upd, W: app }, "-"), oldWgt);
assert.ok(/^FAIL:verify/.test(status(upd)), "8.9.19 is not accepted as 8.9.190 (" + status(upd) + ")");
assert.strictEqual(versionOf(app), "8.9.192", "the launcher folder is untouched");

/* 5c. an interrupted swap (folder gone, .aplold beside it) is put back before anything is deleted */
fs.rmSync(app + ".aplold", { recursive: true, force: true });
fs.renameSync(app, app + ".aplold");
var r6 = run(buildScript("8.9.193", { DIR: upd, W: app }, "-"), wgt);
assert.strictEqual(status(upd), "OK", "a rerun recovers the old folder and installs (" + status(upd) + ")");
assert.strictEqual(versionOf(app), "8.9.193", "and ends on the new version");

/* 7. the installed tree has no config.xml at all: the package's own manifest is used, and the app still opens */
mkTree(app, "8.9.192", false);
fs.unlinkSync(path.join(app, "config.xml"));
var r7 = run(buildScript("8.9.193", { DIR: upd, W: app }, "-"), wgt);
assert.strictEqual(status(upd), "OK", "an installed tree without config.xml still updates (" + status(upd) + ") " + r7.out.slice(0, 160));
assert.ok(/<widget/.test(fs.readFileSync(path.join(app, "config.xml"), "utf8")), "the package's own manifest is in place");
assert.ok(has(path.join(app, "index.html")) && has(path.join(app, "js", "boot.js")), "the app still opens");

/* 8. the installed config.xml is there but is not a manifest: same answer, the package's own wins */
mkTree(app, "8.9.192", false);
fs.writeFileSync(path.join(app, "config.xml"), "not a manifest\n");
var r8 = run(buildScript("8.9.193", { DIR: upd, W: app }, "-"), wgt);
assert.strictEqual(status(upd), "OK", "a broken installed config.xml no longer blocks the update (" + status(upd) + ")");
assert.ok(/<widget/.test(fs.readFileSync(path.join(app, "config.xml"), "utf8")), "and the manifest in place is a real one");

/* 9. neither side has a manifest: the update is refused and the working tree is left alone */
mkTree(app, "8.9.192", false);
fs.writeFileSync(path.join(app, "config.xml"), "still not a manifest\n");
var noCfg = path.join(root, "nocfg"), noCfgWgt = path.join(root, "nocfg.wgt");
mkTree(noCfg, "8.9.193", true);
fs.unlinkSync(path.join(noCfg, "config.xml"));
pack(noCfg, noCfgWgt);
var r9 = run(buildScript("8.9.193", { DIR: upd, W: app }, "-"), noCfgWgt);
assert.ok(/^FAIL:swap:staged-incomplete|^FAIL:swap:staged-no-manifest/.test(status(upd)), "no manifest anywhere is refused (" + status(upd) + ")");
assert.strictEqual(versionOf(app), "8.9.192", "the working version is left as it was");
assert.ok(has(path.join(app, "index.html")) && has(path.join(app, "js", "app.bundle.js")), "and it still has everything it needs to open");

/* 6. the report names every step */
["DOWNLOAD", "CHECK", "UNPACK", "VERIFY", "WRITE", "SWAP", "OK"].forEach(function (s) {
    assert.ok(src.indexOf("echo " + s + " > $S") >= 0, "the status reports " + s);
});

console.log("updater-safe-swap: all checks passed");
