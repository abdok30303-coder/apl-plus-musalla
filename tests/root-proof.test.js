/* node tests/root-proof.test.js - v8.9.376
   Owner's report, 30 Dec 2026: «فيترو بيرد مفيش روت دا رد الانشر فى روت فيترو» - the launcher asks Vetro and reads back
   "no root" while the root commands it sends really run (Game Mode is a busctl call through the same relay and it works).
   Two gates could say "no root" over a working root, and both are fixed here:
     1. The route probe demanded ok:true and an exit_code in the reply. A reply that ran the command but carries the
        result in another shape read as "no root". The command's own output is the proof now.
     2. /status saying "root not connected" vetoed every command for a minute, even after a command had just run.
        A command that came back is proof and outranks that status for two minutes.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var be = fs.readFileSync(path.join(__dirname, "..", "app", "js", "background-engine.js"), "utf8");
var sysjs = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");

function grab(src, name) {
    var at = src.indexOf("    function " + name + "(");
    assert.ok(at > 0, "function " + name + " is where the test expects it");
    var open = src.indexOf("{", at), depth = 0, i = open;
    for (; i < src.length; i++) {
        var c = src[i];
        if (c === "{") depth++;
        else if (c === "}") { depth--; if (!depth) break; }
    }
    return src.slice(at, i + 1);
}
function decl(src, prefix) {
    var m = new RegExp("^    var " + prefix + "[^\\n]*$", "m").exec(src);
    assert.ok(m, "the declaration of " + prefix + " is where the test expects it");
    return m[0];
}

/* ---- 1. what one answer proves ---- */
var probeCode = [decl(be, "PROBE_TOKEN"), decl(be, "PROBE_CMD"), grab(be, "probeText"), grab(be, "readRootProbe")].join("\n");
var pctx = { String: String, Number: Number, Object: Object };
vm.runInNewContext(probeCode + "\nthis.readRootProbe = readRootProbe; this.PROBE_CMD = PROBE_CMD;", pctx);
var read = pctx.readRootProbe;

var owner = read({ ok: true, output: "APLROOTPROOF\n/usr/bin/gst-launch-1.0" });
assert.strictEqual(owner.answer, true, "a reply with the token in it is an answer");
assert.strictEqual(owner.ran, true, "the command ran, with no exit_code in the reply: the owner's case");
assert.strictEqual(owner.player, true, "and the player is there");

assert.strictEqual(read({ output: "APLROOTPROOF" }).ran, true, "the token alone is proof, with no ok field at all");
assert.strictEqual(read({ stdout: "APLROOTPROOF\n/usr/bin/gst-launch" }).ran, true, "and the token is found in stdout too");
assert.strictEqual(read({ ok: true, output: "APLROOTPROOF\nNOGST" }).player, false, "no player is named as such");
assert.strictEqual(read({ ok: true, output: "APLROOTPROOF\nNOGST" }).why, "no gstreamer", "with its reason");
assert.strictEqual(read({ ok: true, exit_code: 0 }).ran, true, "a zero exit code still counts");
assert.strictEqual(read({ ok: false, error: "denied" }).answer, true, "an explicit refusal is an answer");
assert.strictEqual(read({ ok: false, error: "denied" }).ran, false, "and it says the command did not run");
assert.strictEqual(read({ ok: false, error: "denied" }).why, "denied", "with Vetro's own words");
assert.strictEqual(read({ sent: true }).answer, false, "an unreadable send is not an answer");
assert.strictEqual(read({}).answer, false, "and neither is an empty reply");
assert.strictEqual(read(null).answer, false, "nor nothing at all");

/* the route probe uses it, and no longer demands a shape */
var avail = grab(be, "available");
assert.ok(/readRootProbe\(r\)/.test(avail), "available() reads the probe's verdict");
assert.ok(/sys\.exec\(PROBE_CMD\)/.test(avail), "and runs the token probe");
assert.ok(!/r\.exit_code === undefined/.test(avail), "the old shape demand is gone from available()");
assert.ok(/availDefinite = !!proof\.answer/.test(avail), "and the evidence flag follows the probe's own answer");
assert.ok(/PROBE_TOKEN/.test(be) && /APLROOTPROOF/.test(be), "the token is in the probe command");

/* ---- 2. a command that ran outranks /status ---- */
var rootCode = [
    decl(sysjs, "rootOk"),
    grab(sysjs, "rootDown")
].join("\n");
function clocked(now) {
    function FakeDate() {}
    FakeDate.now = function () { return now.value; };
    var ctx = { Date: FakeDate, Number: Number };
    vm.runInNewContext(rootCode + "\nthis.rootDown = rootDown;", ctx);
    return ctx;
}
var now = { value: 1000000 };
var c1 = clocked(now);
c1.rootOk = false; c1.rootChecked = now.value - 1000; c1.rootProvedAt = 0;
assert.strictEqual(c1.rootDown(), true, "a fresh 'not connected' status with no proof blocks, as before");

var c2 = clocked(now);
c2.rootOk = false; c2.rootChecked = now.value - 1000; c2.rootProvedAt = now.value - 5000;
assert.strictEqual(c2.rootDown(), false, "but not after a command came back five seconds ago: the owner's case");

var c3 = clocked(now);
c3.rootOk = false; c3.rootChecked = now.value - 1000; c3.rootProvedAt = now.value - 121000;
assert.strictEqual(c3.rootDown(), true, "and the proof ages out after two minutes, so a root that is really gone fails fast");

var c4 = clocked(now);
c4.rootOk = true; c4.rootChecked = now.value - 1000; c4.rootProvedAt = 0;
assert.strictEqual(c4.rootDown(), false, "a status that says the root is there still allows commands");

var exec = grab(sysjs, "tvExec");
assert.ok(/rootProvedAt = Date\.now\(\)/.test(exec), "a command that came back records the proof");
assert.ok(/rootOk = true/.test(exec), "and says the root is there");

console.log("root-proof: ok");
