/* node tests/bridge-revive.test.js - v8.9.374
   A bridge that stopped answering, and nothing that would ever start it again.
   What this test holds:
     1. bounded() really ends: a promise that never settles is rejected when its timer runs out, so the readiness
        check cannot hang for ever again.
     2. available(force) can be asked for the truth now instead of a five-minute-old yes, and a failed probe throws the
        cached yes away.
     3. revive() asks first, kills and starts the bridge only when the answer does not come, and asks again.
     4. The daemon side has a bridge-restart command that kills before it starts, and the launcher calls it.
     5. The readiness check always ends with a sentence that names the bridge and when it last answered.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm"), sh = require("child_process");
var eng = fs.readFileSync(path.join(__dirname, "..", "app", "js", "background-engine.js"), "utf8");
var daemon = fs.readFileSync(path.join(__dirname, "..", "app", "background", "daemon.sh"), "utf8");

/* 1. bounded(): a promise that never settles still ends, and a fast one keeps its value */
var s0 = eng.indexOf("function bounded(p, ms, label) {");
assert(s0 > 0, "bounded() is where the test expects it");
var src = eng.slice(s0, eng.indexOf("\n    }", s0) + 6);
var w = { Promise: Promise, Error: Error, global: { setTimeout: setTimeout, clearTimeout: clearTimeout } };
vm.runInNewContext(src + "\nthis.bounded = bounded;", w);

function run(label) { return w.bounded(new Promise(function () {}), 30, label); }
run("bridge").then(function () {
    assert.fail("a promise that never settles must not resolve");
}, function (e) {
    assert.ok(/bridge gave no answer in 30 ms/.test(e.message), "the failure names the probe and the time: " + e.message);
    return w.bounded(Promise.resolve("ok"), 5000, "fast");
}).then(function (v) {
    assert.strictEqual(v, "ok", "a probe that answers keeps its value");
    return w.bounded(Promise.reject(new Error("refused")), 5000, "fast");
}).then(function () {
    assert.fail("a refused probe must reject");
}, function (e) {
    assert.strictEqual(e.message, "refused", "the probe's own failure is passed through");

    /* 2. available(force): the cached yes is not the answer when the caller asks now */
    assert.ok(/function available\(force\)/.test(eng), "available() takes the force flag");
    assert.ok(/if \(!force && availOkAt && Date\.now\(\) - availOkAt < 300000\)/.test(eng), "the five-minute cache is skipped on force");
    var av = eng.slice(eng.indexOf("function available(force) {"), eng.indexOf("function daemonReady()"));
    /* v8.9.376: the two shape branches became one verdict (readRootProbe), so there are two failure paths now - the
       probe that did not prove a root, and the probe that never answered - and both still clear the cache. */
    assert.ok((av.match(/availOkAt = 0;/g) || []).length >= 2, "every failed probe throws the cached yes away");
    assert.ok(/bounded\(sys\.exec\(/.test(av), "the Vetro question is bounded, so it cannot hang");

    /* 3. revive(): ask, then kill and start, then ask again */
    var rv = eng.slice(eng.indexOf("function revive() {"), eng.indexOf("APL.bgAudio = {"));
    assert.ok(/bridgeAlive\(4000\)/.test(rv), "the first question is asked before anything is restarted");
    assert.ok(/if \(up\) \{ revivedAt = Date\.now\(\); return \{ ok: true, how: "already answering" \}; \}/.test(rv),
        "a bridge that answers is not restarted");
    assert.ok(/runner\("bridge-restart"\)/.test(rv), "a bridge that does not answer is restarted from the root side");
    assert.ok(/bridgeAlive\(6000\)/.test(rv), "and asked again after the restart");
    assert.ok(/availOkAt = 0;/.test(rv), "a revived bridge clears the cached answer so the next question is real");
    assert.ok(/revive: revive,/.test(eng), "revive() is exported on APL.bgAudio");
    assert.ok(/lastAnswered: lastAnswered,/.test(eng), "the last good answer is exported for the screen");

    /* 4. the daemon side: kill, then start, then say so */
    var i = daemon.indexOf("do_bridge_restart() {");
    assert.ok(i > 0, "daemon.sh has do_bridge_restart");
    var fn = daemon.slice(i, daemon.indexOf("\n}\n", i));
    var kill = fn.indexOf("app_launcher -k APLMusalla.Bridge");
    var start = fn.indexOf("app_launcher -s APLMusalla.Bridge");
    assert.ok(kill > 0 && start > kill, "the hung process is killed before the new one is started: " + [kill, start]);
    assert.ok(/app_proc_alive "APLMusalla\.Bridge"/.test(fn), "the kill only happens when the process is there");
    assert.ok(/BRIDGE_RESTARTED/.test(fn) && /BRIDGE_NOT_STARTED/.test(fn), "it says which of the two happened");
    assert.ok(/bridge-restart\)  do_bridge_restart ;;/.test(daemon), "the command is reachable from the launcher");
    assert.ok(/guard-status\|bridge-restart\|/.test(daemon), "and it is in the usage line");

    /* 5. the readiness check ends with a sentence, whichever way it goes */
    var rd = eng.slice(eng.indexOf("function readiness(onLine) {"), eng.indexOf("// Read-only decoder availability snapshot"));
    assert.ok(/function sentence\(\)/.test(rd), "the check builds the sentence once");
    assert.ok(/The bridge is not answering\. It last answered at \{t\}\./.test(rd), "the sentence names the bridge and the time");
    assert.ok(/if \(out\["Bridge answers"\] !== true\) \{ markReadinessFail\([^)]*\); return sentence\(\); \}/.test(rd), "a silent bridge ends the check with it, and the failure is kept");
    assert.ok(/\}, function \(\) \{\n            \/\* even a failure before the first row ends with the same sentence/.test(rd),
        "a failure before the first row ends with it too");
    assert.ok(/return bounded\(revive\(\), 40000, "revive"\)/.test(rd), "the check repairs the bridge before it reports");
    assert.ok(/return bounded\(chain, READINESS_TOTAL_MS, "the whole check"\)/.test(rd), "and the whole check has one total cap");
    assert.ok(/if \(typeof onLine !== "function"\) return;/.test(rd), "lines are handed over as each probe returns");
    assert.ok(/markReadinessFail\(/.test(rd), "the failure is remembered, not only the success");
    var timeouts = (rd.match(/bounded\(/g) || []).length;
    assert.ok(timeouts >= 5, "every probe in the check is bounded: " + timeouts);

    /* the Arabic of the new lines exists, so an Arabic screen does not show English */
    var ar = fs.readFileSync(path.join(__dirname, "..", "app", "js", "lang-ar.js"), "utf8");
    ["The bridge is not answering. It last answered at {t}.",
     "no answer recorded yet",
     "Until it answers, the prayer alert opens the launcher to play the adhan."].forEach(function (k) {
        var re = new RegExp('"' + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + '": "');
        assert.ok(re.test(ar), "Arabic is there for: " + k);
    });
    console.log("bridge-revive: ok");
}).catch(function (e) {
    console.error(e && e.stack || e);
    process.exit(1);
});
