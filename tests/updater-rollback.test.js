/* node tests/updater-rollback.test.js - the updater's rollback can never leave the launcher folder missing.
   The real shell lines are taken out of app/js/updater.js and run here against throw-away folders:
     - the stale "I booted" flag is cleared before a swap;
     - the watchdog only swaps back when a COMPLETE old tree is in hand, and moves the new tree aside only if that
       move worked. Before this it moved the live folder away first and then looked for the old copy: when that copy
       was already gone the widget folder vanished and the TV opened file:///index.html (ERR_FILE_NOT_FOUND). */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path"), os = require("os"), cp = require("child_process");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "updater.js"), "utf8");

/* 1) the source carries the fix */
var clear = /"rm -f \$W\.apl-boot-ok \$W\.aplold\.apl-boot-ok 2>\/dev\/null",/.exec(src);
assert.ok(clear, "the stale boot flag is cleared before the swap");
var wd = /nohup sh -c \\"(sleep 25;[\s\S]*?)\\" >\/dev\/null 2>&1 &/.exec(src);
assert.ok(wd, "the watchdog line is there");
var body = wd[1];
assert.ok(/\[ -s \$W\.aplold\/index\.html \]/.test(body) && /\[ -s \$W\.aplold\/js\/boot\.js \]/.test(body), "the watchdog needs a complete old tree before it does anything");
assert.ok(/if mv \$W \$W\.aplbad2 2>\/dev\/null; then/.test(body), "the new tree is moved aside only when that move worked");
assert.ok(/\[ ! -f \$W\.apl-boot-ok \]/.test(body) && /\[ ! -f \$W\/\.apl-boot-ok \]/.test(body), "either boot flag stops the rollback");
assert.ok(!/if \[ -f \$W\.apl-boot-ok \]; then rm -rf \$W\.aplold/.test(src) || !/cleanOld[\s\S]{0,400}rm -rf " \+ p \+ "\.aplold/.test(src), "cleanOld no longer deletes the safety copy");

/* 2) run the shipped lines */
function tree(dir, tag) {
    fs.mkdirSync(path.join(dir, "js"), { recursive: true });
    fs.writeFileSync(path.join(dir, "index.html"), tag);
    fs.writeFileSync(path.join(dir, "js", "boot.js"), tag);
}
function run(name, opts) {
    var root = fs.mkdtempSync(path.join(os.tmpdir(), "aplupd-"));
    var W = path.join(root, "wgt"), OW = W + ".aplold";
    tree(W, "new");
    if (opts.oldTree) tree(OW, "old");
    if (opts.staleFlag) fs.writeFileSync(W + ".apl-boot-ok", "1");
    if (opts.freshFlag) fs.writeFileSync(W + ".apl-boot-ok", "1");
    var sh = "set -e\nW=" + W + "\nOW=" + OW + "\n" +
             "rm -f $W.apl-boot-ok $W.aplold.apl-boot-ok 2>/dev/null\n" +
             (opts.afterClear ? "touch $W.apl-boot-ok\n" : "") +
             body.replace("sleep 25;", "").replace(/\\"/g, '"') + "\n" +
             "[ -f $W/index.html ] && echo PRESENT:$(cat $W/index.html) || echo MISSING\n";
    var script = path.join(root, "run.sh");
    fs.writeFileSync(script, sh);
    var out = cp.execSync("sh " + script, { encoding: "utf8" }).trim();
    fs.rmSync(root, { recursive: true, force: true });
    return out;
}
assert.strictEqual(run("stale flag, no old tree", { oldTree: false, staleFlag: true }), "PRESENT:new",
    "no old tree in hand: the live folder stays exactly where it is (this is the case that broke the TV)");
assert.strictEqual(run("complete old tree", { oldTree: true }), "PRESENT:old",
    "a complete old tree and no boot flag: the rollback works as intended");
assert.strictEqual(run("boot flag written", { oldTree: true, afterClear: true }), "PRESENT:new",
    "the new build said it booted: nothing is rolled back");
assert.strictEqual(run("no old tree at all", { oldTree: false }), "PRESENT:new",
    "nothing to roll back to: the folder is never removed");
console.log("ok   updater rollback: the stale flag is cleared, and the launcher folder can never be left missing");
