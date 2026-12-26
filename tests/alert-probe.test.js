/* node tests/alert-probe.test.js - v8.9.319
   The alert probe belongs to the process that is still running when the app is not: the root daemon writes
   one line per alert (before and eight seconds in), and the bridge hands those lines to the screen. The
   screen itself reads nothing.
   What this test holds:
     1. the daemon writes the line, with a timestamp and src=daemon, at the alert's own moments,
     2. everything it does there is a read: three vconftool gets and two looks at the process table,
     3. the bridge reads that file and reports it in /bridge-info,
     4. the app no longer runs the probe (no vconftool anywhere in the alert module),
     5. the readiness screen takes the line from the bridge and shows it,
     6. the bridge's reader returns the last lines, and an empty answer when there is no file. */
"use strict";
var assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm");

var root = path.join(__dirname, "..");
var daemon = fs.readFileSync(path.join(root, "app", "background", "daemon.sh"), "utf8");
var bridge = fs.readFileSync(path.join(root, "app", "bridge", "service.js"), "utf8");
var alertJs = fs.readFileSync(path.join(root, "app", "js", "prayer-alert.js"), "utf8");
var tree = fs.readFileSync(path.join(root, "app", "js", "settings-tree.js"), "utf8");

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail !== undefined ? "  ->  " + detail : "")); }
}

/* 1. the daemon writes it */
var fnAt = daemon.indexOf("alert_probe() {");
check("the daemon defines the probe", fnAt > 0, fnAt);
var fnEnd = daemon.indexOf("\n}\n", fnAt);
var fn = daemon.slice(fnAt, fnEnd + 3);
check("it writes a timestamp and names its source", /date \+%s/.test(fn) && /src=daemon/.test(fn), fn.slice(0, 200));
check("it records the stage and the prayer", /stage=%s/.test(fn) && /key=%s/.test(fn), fn.slice(0, 300));
check("and the three raw foreground values", /current_fullscreen_appid/.test(fn) && /current_appid/.test(fn) && /foreground_appid/.test(fn), fn.slice(0, 400));
check("with the keeper and the launcher state", /keeper=%s/.test(fn) && /launcher=%s/.test(fn), fn.slice(0, 500));
check("it keeps the file short", /tail -n 40/.test(fn), fn.slice(-200));
check("the alert worker calls it before playing, and again eight seconds in", /alert_probe before "\$key"/.test(daemon) && /sleep 8; alert_probe after "\$key"/.test(daemon), "calls");

/* 2. read-only: nothing in it changes the screen */
var writes = (fn.match(/\b(pkgcmd|app_launcher|busctl|vconftool set|kill|rm )/g) || []);
check("nothing in the probe changes anything", writes.length === 0, JSON.stringify(writes));

/* 3. the bridge reads the file */
check("the bridge knows the probe file", /ALERT_PROBE_LOG\s*=\s*"\/opt\/usr\/home\/owner\/apps_rw\/APLMusalla\/alert-probe\.log"/.test(bridge), "path");
check("and reports it in /bridge-info", /alertProbe:\s*alertProbeTail\(10\)/.test(bridge), "bridge-info");

/* 4. the app no longer runs the probe */
check("the alert module reads no foreground value itself", alertJs.indexOf("vconftool") < 0, "vconftool in prayer-alert.js");
check("and has no probe of its own", alertJs.indexOf("alertProbe") < 0, "alertProbe in prayer-alert.js");

/* 5. the screen shows what the bridge hands it */
check("the readiness screen asks the bridge", /sys\.bridge\("GET", "\/bridge-info"/.test(tree), "bridge read");
check("and prints the daemon's line with its time", /Last alert probe \(from the daemon\) at \{t\}/.test(tree), "screen line");

/* 6. the bridge's reader, run for real */
var a = bridge.indexOf("function alertProbeTail(");
assert.ok(a > 0, "alertProbeTail is where the test expects it");
var b = bridge.indexOf("\n}", a);
var reader = bridge.slice(a, b + 2);
var dir = fs.mkdtempSync(path.join(os.tmpdir(), "probe-"));
var file = path.join(dir, "alert-probe.log");
var src = reader.replace(/ALERT_PROBE_LOG/g, JSON.stringify(file));
var ctx = { fs: fs, JSON: JSON, String: String };
vm.runInNewContext(src + "\n;this.alertProbeTail=alertProbeTail;", ctx);
check("no file means an empty answer, not an error", JSON.stringify(ctx.alertProbeTail(10)) === "[]", JSON.stringify(ctx.alertProbeTail(10)));
fs.writeFileSync(file, ["1 src=daemon stage=before key=fajr fullscreen=a current=a foreground=a keeper=1 launcher=0",
                        "2 src=daemon stage=after key=fajr fullscreen=b current=b foreground=b keeper=1 launcher=0"].join("\n") + "\n");
var tail = ctx.alertProbeTail(10);
check("the lines come back", tail.length === 2 && /stage=before/.test(tail[0]), JSON.stringify(tail));
check("and only the last N when asked", ctx.alertProbeTail(1).length === 1 && /stage=after/.test(ctx.alertProbeTail(1)[0]), JSON.stringify(ctx.alertProbeTail(1)));

console.log((fail ? "FAIL " : "") + "alert-probe: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
