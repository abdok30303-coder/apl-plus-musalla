/* node tests/bridge-heartbeat.test.js - v8.9.376
   The guard called the bridge dead on the owner's 1722 while the bridge was answering every request: `ps -eo args` did
   not name it, so every 20 s the guard started it again, and each start killed the live service and the root call it was
   carrying. That loop is what made the route read "no root" at the prayer time. What this test holds:
     1. The bridge writes the time it last answered, throttled, to a file the guard reads.
     2. The guard treats a beat younger than 90 s as alive, whatever ps says, and does not restart while a start is
        younger than the cooldown.
     3. `ps -eo args` is no longer the only way to find the process: two plain forms are tried first.
     4. The launcher's own restart does not kill a bridge that has been answering.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), child_process = require("child_process");
var daemon = fs.readFileSync(path.join(__dirname, "..", "app", "background", "daemon.sh"), "utf8");
var svc = fs.readFileSync(path.join(__dirname, "..", "app", "bridge", "service.js"), "utf8");
var eng = fs.readFileSync(path.join(__dirname, "..", "app", "js", "background-engine.js"), "utf8");

/* 1. the bridge writes its own beat */
assert.ok(/var BEAT_PATH = "\/opt\/usr\/home\/owner\/apps_rw\/APLMusalla\/bridge\.beat"/.test(svc), "the beat file is where the guard looks");
assert.ok(/function beat\(\)/.test(svc), "the service has a beat()");
assert.ok(/if \(n - beatAt < 5000\) return;/.test(svc), "and it is throttled, not a write per request");
assert.ok(/try \{ beat\(\); \} catch \(eBeat\) \{\}/.test(svc), "every request the service answers writes it");
assert.ok(/var BRIDGE_VERSION = "8\.7\.8"/.test(svc), "the bridge version moves with the change");

/* 2 and 3. the guard's own functions, run for real in sh with a fake data folder */
var tmp = fs.mkdtempSync("/tmp/beat-");
function grab(name) {
    var at = daemon.indexOf(name + "() {");
    assert.ok(at > 0, name + " is where the test expects it");
    var depth = 0, i = daemon.indexOf("{", at);
    for (; i < daemon.length; i++) {
        if (daemon[i] === "{") depth++;
        else if (daemon[i] === "}") { depth--; if (!depth) break; }
    }
    return daemon.slice(at, i + 1);
}
/* v8.9.376 (review, رعد): this test used to write the beat to a path of its own making, so it passed while the guard
   read a path the bridge never writes. The guard's paths are read from the file and compared with the bridge's own. */
var beatPath = (/^BRIDGEBEAT="([^"]+)"/m.exec(daemon) || [])[1] || "";
var beatAlt = (/^BRIDGEBEAT_ALT="([^"]+)"/m.exec(daemon) || [])[1] || "";
var svcBeat = (/var BEAT_PATH = "([^"]+)"/.exec(svc) || [])[1] || "";
var svcAlt = (/var BEAT_ALT = "([^"]+)"/.exec(svc) || [])[1] || "";
assert.strictEqual(beatPath, svcBeat, "the guard reads the file the bridge writes: " + beatPath + " vs " + svcBeat);
assert.strictEqual(beatAlt, svcAlt, "and the fallback is the same file too: " + beatAlt + " vs " + svcAlt);
/* the beat must exist on a TV that never calls the bridge: the tick writes it, not only a request */
assert.ok(/function backgroundTick\(\) \{\n    try \{ beat\(\); \}/.test(svc), "the 60 s tick writes the beat with no request");
assert.ok(/function startHeartbeat\(\) \{[\s\S]{0,500}?try \{ beat\(\); \}/.test(svc), "and the service writes it when it starts");

var lib = [
    "DATADIR='" + tmp + "'",
    "BRIDGEBEAT='" + tmp + "/bridge.beat'",
    "BRIDGEBEAT_ALT='" + tmp + "/alt.beat'",
    grab("app_proc_alive"), grab("bridge_beat_alive"), grab("bridge_alive"), grab("bridge_cooled")
].join("\n");
function sh(script) {
    return child_process.execFileSync("sh", ["-c", lib + "\n" + script], { encoding: "utf8" }).trim();
}
var now = Math.floor(Date.now() / 1000);

assert.strictEqual(sh('rm -f "$BRIDGEBEAT" "$BRIDGEBEAT_ALT"; echo $(( $(date +%s) - 5 )) > "$BRIDGEBEAT"; bridge_beat_alive && echo yes || echo no'), "yes",
    "a beat five seconds old is alive");
assert.strictEqual(sh('rm -f "$BRIDGEBEAT" "$BRIDGEBEAT_ALT"; echo $(( $(date +%s) - 150 )) > "$BRIDGEBEAT"; bridge_beat_alive && echo yes || echo no'), "yes",
    "two and a half minutes is still alive: three beats of slack on a loaded box");
assert.strictEqual(sh('rm -f "$BRIDGEBEAT" "$BRIDGEBEAT_ALT"; echo $(( $(date +%s) - 200 )) > "$BRIDGEBEAT"; bridge_beat_alive && echo yes || echo no'), "no",
    "past three beats it is not");
assert.strictEqual(sh('rm -f "$BRIDGEBEAT" "$BRIDGEBEAT_ALT"; bridge_beat_alive && echo yes || echo no'), "no", "no file is not alive");
assert.strictEqual(sh('rm -f "$BRIDGEBEAT" "$BRIDGEBEAT_ALT"; echo $(( $(date +%s) - 400 )) > "$BRIDGEBEAT"; echo $(date +%s) > "$BRIDGEBEAT_ALT"; bridge_beat_alive && echo yes || echo no'), "yes",
    "the newest of the two beats is the one that counts");
assert.strictEqual(sh('rm -f "$BRIDGEBEAT" "$BRIDGEBEAT_ALT"; echo "junk" > "$BRIDGEBEAT"; bridge_beat_alive && echo yes || echo no'), "no", "an unreadable beat is not alive");

/* the process table cannot name the service on his firmware: the beat alone still says alive.
   app_proc_alive is overridden here because this harness's own sh command line carries the string the matcher looks
   for, so the real one would always "find" the service - the override is the firmware that cannot. */
assert.strictEqual(sh('rm -f "$BRIDGEBEAT_ALT"; echo $(date +%s) > "$BRIDGEBEAT"; app_proc_alive() { return 1; }; bridge_alive && echo yes || echo no'), "yes",
    "a bridge that answered is alive even when ps cannot find it");
assert.strictEqual(sh('rm -f "$BRIDGEBEAT" "$BRIDGEBEAT_ALT"; app_proc_alive() { return 1; }; bridge_alive && echo yes || echo no'), "no",
    "and with no beat it is still called missing, so a real outage is still repaired");

assert.strictEqual(sh('echo $(( $(date +%s) - 5 )) > "$DATADIR/bridge.tryat"; bridge_cooled && echo yes || echo no'), "yes",
    "a start five seconds ago is still cooling");
assert.strictEqual(sh('echo $(( $(date +%s) - 60 )) > "$DATADIR/bridge.tryat"; bridge_cooled && echo yes || echo no'), "no",
    "a start a minute ago may be retried");

/* the guard uses both, in that order, and records why it held */
assert.ok(/if bridge_alive; then/.test(daemon), "guard_check asks the beat-aware question");
assert.ok(/elif bridge_cooled; then/.test(daemon), "and then the cooldown");
assert.ok(/guard_mark_bad bridge "bridge-held why=cooldown"/.test(daemon), "a held restart says so in the log");
assert.ok(/date \+%s > "\$DATADIR\/bridge\.tryat"/.test(daemon), "and a start is recorded when it happens");
assert.ok(/if app_proc_alive "APLMusalla\.Bridge" \|\| bridge_beat_alive; then/.test(daemon),
    "a restart the launcher asked for counts the beat as success too");
assert.ok(/ps -ef 2>\/dev\/null \| grep -v grep \| grep -q "\$1" && return 0/.test(daemon), "ps -ef is tried before 'no'");
assert.ok(/ps 2>\/dev\/null \| grep -v grep \| grep -q "\$1" && return 0/.test(daemon), "and so is plain ps");

/* 4. the launcher's restart does not kill a bridge that is answering */
assert.ok(/if app_proc_alive "APLMusalla\.Bridge" && ! bridge_beat_alive; then/.test(daemon),
    "do_bridge_restart only replaces a bridge that is silent");
assert.ok(/DAEMON_VER="4\.35"/.test(daemon), "the daemon version moves with it");
assert.ok(/var DAEMON_VERSION = "4\.35"/.test(eng), "and the app expects that version");


console.log("bridge-heartbeat: ok");
