/* node tests/vetro-keepopen.test.js - v8.9.376
   Review (رعد, 30 Dec): vetro_guard matched the two ids with a grep over Vetro's whole file, so an id that Vetro writes
   somewhere else counted as already on the keep-open list and the insert was skipped - the fix would have looked done.
   What this test holds, running the real function in sh:
     1. The list is read from the keepOpen array, not the file.
     2. A launcher-only list, written with a space after the colon, comes out carrying both ids.
     3. An id that appears elsewhere in the file does not stop the bridge from being added.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), child_process = require("child_process");
var daemon = fs.readFileSync(path.join(__dirname, "..", "app", "background", "daemon.sh"), "utf8");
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
var tmp = fs.mkdtempSync("/tmp/keepopen-");
var lib = ["RUNDIR='" + tmp + "'", "log_msg() { :; }", grab("keepopen_list"), grab("vetro_guard")].join("\n");
function run(file, body) {
    fs.writeFileSync(file, body);
    child_process.execFileSync("sh", ["-c", lib + "\nVETRO_PERF_FILE='" + file + "'; vetro_guard"], { encoding: "utf8" });
    return fs.readFileSync(file, "utf8");
}
function listOf(text) {
    var m = /"keepOpen"\s*:\s*\[([^\]]*)\]/.exec(text);
    return m ? m[1] : "";
}

/* 2. launcher only, with a space after the colon */
var f1 = path.join(tmp, "p1.json");
var out1 = run(f1, '{"performance": {"on": true, "keepOpen": ["APLMusalla.Home"]}}');
assert.ok(/"APLMusalla\.Home"/.test(listOf(out1)), "the launcher stays: " + out1);
assert.ok(/"APLMusalla\.Bridge"/.test(listOf(out1)), "and the bridge is added to the array: " + out1);

/* 3. the bridge named elsewhere in the file, but not on the list */
var f2 = path.join(tmp, "p2.json");
var out2 = run(f2, '{"performance": {"on": true, "keepOpen": ["APLMusalla.Home"]}, "launcher": {"customApp": "APLMusalla.Bridge"}}');
assert.ok(/"APLMusalla\.Bridge"/.test(listOf(out2)), "the bridge goes on the list even when the file names it elsewhere: " + out2);
var m2 = /"customApp": "APLMusalla\.Bridge"/.test(out2);
assert.ok(m2, "and the rest of Vetro's file is kept: " + out2);

/* 1. an empty list is filled with both */
var f3 = path.join(tmp, "p3.json");
var out3 = run(f3, '{"performance": {"on": true, "keepOpen": []}}');
assert.ok(/"APLMusalla\.Home"/.test(listOf(out3)) && /"APLMusalla\.Bridge"/.test(listOf(out3)), "an empty list gets both: " + out3);

console.log("vetro-keepopen: ok");
