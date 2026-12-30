/* node tests/guard-heartbeat-source.test.js - v8.9.378
   Review (رعد, on 8.9.377): the guard screen's "Bridge heartbeat" line took its number from the guard's own beat, so it
   showed a small number even with the bridge dead for an hour - a screen built to judge the probe, showing a number that
   could not judge it. What this test holds:
     1. The guard reports the bridge's own age in its own field.
     2. The screen reads that field, and says "none" when there is no beat at all.
     3. The alarm attempt counter is per prayer AND per day, not shared across the week.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), sh = require("child_process");
var daemon = fs.readFileSync(path.join(__dirname, "..", "app", "background", "daemon.sh"), "utf8");
var tree = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");
var alert = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");

assert.ok(/bbn=\$\(bridge_beat_newest\); bage=-1/.test(daemon), "the guard computes the bridge's own age");
assert.ok(/bridge_beat_age=\$bage/.test(daemon), "and reports it in its own field");
assert.ok(/kv\.bridge_beat_age/.test(tree), "the screen reads the bridge's field");
assert.ok(!/Bridge heartbeat: \{a\} s ago", \{ a: String\(kv\.beat_age/.test(tree), "not the guard's own beat");
assert.ok(/APL\.t\("Bridge heartbeat: none"\)/.test(tree), "and it says none when there is none");
assert.ok(/var dayKey = p\.key \+ "#" \+ \(new Date\(p\.at\)\.toISOString\(\)\.slice\(0, 10\)\)/.test(alert),
    "the attempt counter is keyed by prayer and day");
assert.ok(!/unnamedTries\[p\.key\]/.test(alert), "and no longer by the prayer alone");

/* the daemon's field, run for real: a beat two hours old must come back as ~7200, not as the guard's own age */
var tmp = fs.mkdtempSync("/tmp/gbh-");
var script = "DATADIR='" + tmp + "'\nBRIDGEBEAT='" + tmp + "/b.beat'\nBRIDGEBEAT_ALT='" + tmp + "/alt.beat'\n" +
    "stat() { echo 5001; }\n" +
    daemon.slice(daemon.indexOf("beat_owned() {"), daemon.indexOf("bridge_beat_alive() {")) +
    "echo $(( $(date +%s) - 7200 )) > \"$BRIDGEBEAT\"\n" +
    "bn=$(date +%s); bb=$(bridge_beat_newest); echo $((bn - bb))";
var out = sh.execFileSync("sh", ["-c", script], { encoding: "utf8" }).trim();
assert.ok(Number(out) >= 7195 && Number(out) <= 7210, "the bridge's own age comes back: " + out);

console.log("guard-heartbeat-source: ok");
