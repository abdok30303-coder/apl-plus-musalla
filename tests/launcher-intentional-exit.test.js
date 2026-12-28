/* node tests/launcher-intentional-exit.test.js - v8.9.374
   One adhan, three startup sounds. The alarm started the launcher, the adhan ended, the launcher exited because this
   firmware has no hide(), and the persistence guard - which restarts a launcher it finds dead - started it again.
   What this test holds:
     1. The adhan screen marks the exit before it exits, and never on the hide() path.
     2. The guard reads that mark and holds, and the mark expires after five minutes so a real death is still repaired.
     3. A fresh launcher start clears the mark.
     4. The guard's hold is checked before the cooldown, so it cannot be overridden by a later pass.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), sh = require("child_process"), os = require("os");
var screen = fs.readFileSync(path.join(__dirname, "..", "app", "js", "adhan-screen.js"), "utf8");
var daemon = fs.readFileSync(path.join(__dirname, "..", "app", "background", "daemon.sh"), "utf8");
var system = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");

/* 1. the mark, and only where it belongs */
assert.ok(/function markIntentionalExit\(\)/.test(screen), "the screen has the marker");
var i = screen.indexOf("function hideOrExit() {");
var fn = screen.slice(i, screen.indexOf("\n    }\n", i));
var hideAt = fn.indexOf('how = "hide"');
var markAt = fn.indexOf("markIntentionalExit();");
var exitAt = fn.indexOf(".exit()");
assert.ok(hideAt > 0 && markAt > hideAt, "the mark is written only after hide() was not available");
assert.ok(markAt < exitAt, "and before the app exits");
assert.ok(/\/tmp\/apl-launcher-exit/.test(screen), "the mark is the file the guard reads");

/* 2. the guard holds on it, and it expires */
assert.ok(/EXITMARK="\/tmp\/apl-launcher-exit"/.test(daemon), "daemon.sh knows the same path");
var f0 = daemon.indexOf("launcher_exit_intended() {");
assert.ok(f0 > 0, "the guard has the check");
var fnSrc = daemon.slice(f0, daemon.indexOf("\n}\n", f0) + 3);
var tmp = path.join(os.tmpdir(), "apl-exit-test-" + process.pid);
function run(content) {
    if (content === null) { try { fs.unlinkSync(tmp); } catch (e) {} } else fs.writeFileSync(tmp, content);
    var script = "EXITMARK=" + tmp + "\n" + fnSrc + "\nlauncher_exit_intended && echo HOLD || echo LAUNCH\n";
    var scriptFile = tmp + ".sh";
    fs.writeFileSync(scriptFile, script);
    return sh.execSync("sh " + scriptFile, { encoding: "utf8" }).trim();
}
assert.strictEqual(run(String(Math.floor(Date.now() / 1000))), "HOLD", "a fresh mark holds the relaunch");
assert.strictEqual(run(String(Math.floor(Date.now() / 1000) - 400)), "LAUNCH", "an old mark lets the guard repair a real death");
assert.strictEqual(run("not-a-time"), "LAUNCH", "a damaged mark never blocks a repair");
assert.strictEqual(run(null), "LAUNCH", "no mark: the guard does what it always did");
try { fs.unlinkSync(tmp); } catch (e) {}

/* 3. the guard consults it before anything else decides */
var g = daemon.indexOf("guard_launcher_check() {");
var gs = daemon.slice(g, daemon.indexOf("\n}\n", g));
var holdAt = gs.indexOf("if launcher_exit_intended; then");
var coolAt = gs.indexOf("elif launch_cooled;");
assert.ok(holdAt > 0, "the guard checks the mark");
assert.ok(coolAt > holdAt, "and does it before the cooldown, so the hold is not reached through another branch");
assert.ok(/launcher-held why=intentional-exit/.test(gs), "the hold is written to the guard's own event list");

/* 4. a running launcher is not an exit the guard has to respect */
assert.ok(/rm -f \/tmp\/apl-launcher-exit/.test(system), "a fresh start clears the mark");
var s0 = system.indexOf("// Start Bridge & probe Vetro across startup window");
var sb = system.slice(s0, system.indexOf("function vetroLink()"));
assert.ok(/rm -f \/tmp\/apl-launcher-exit/.test(sb), "and it is cleared at startup, before the guard's next pass");
console.log("launcher-intentional-exit: ok");
