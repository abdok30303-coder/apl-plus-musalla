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
/* v8.9.320: the daemon writes into its own data folder; the bridge must look there first, and say where it
   read from, so an empty screen can say "the file was not there". */
var datadir = (/^DATADIR="([^"]+)"/m.exec(daemon) || [])[1] || "";
check("the bridge looks where the daemon writes", new RegExp('"' + datadir + '/alert-probe\\.log"').test(bridge), datadir);
check("and has a fallback after it", (bridge.match(/ALERT_PROBE_PATHS = \[[^\]]*\]/) || [""])[0].split(",").length >= 2, "paths");
check("it reports the path it read from", /alertProbePath:\s*alertProbePath/.test(bridge), "path in bridge-info");
check("and reports it in /bridge-info", /alertProbe:\s*\(function \(\) \{\s*var p = alertProbeRead\(10\);/.test(bridge), "bridge-info");
check("with the path, the time and how it was chosen", /alertProbeHow:\s*alertProbeHow/.test(bridge) && /alertProbeAt:\s*alertProbeAt/.test(bridge), "fields");

/* 4. the app no longer runs the probe */
check("the alert module reads no foreground value itself", alertJs.indexOf("vconftool") < 0, "vconftool in prayer-alert.js");
check("and has no probe of its own", alertJs.indexOf("alertProbe") < 0, "alertProbe in prayer-alert.js");

/* 5. the screen shows what the bridge hands it */
check("the readiness screen asks the bridge", /sys\.bridge\("GET", "\/bridge-info"/.test(tree), "bridge read");
check("and prints the daemon's line with its time", /Last alert probe \(from the daemon\) at \{t\}/.test(tree), "screen line");

/* 6. the bridge's reader, run for real */
var a = bridge.indexOf("var ALERT_PROBE_PATHS = [");
assert.ok(a > 0, "alertProbeRead is where the test expects it");
var b = bridge.indexOf("\n}", bridge.indexOf("function alertProbeRead(", a));
var reader = bridge.slice(a, b + 2);
var dir = fs.mkdtempSync(path.join(os.tmpdir(), "probe-"));
/* the first path is the daemon's; the second is the fallback */
var first = path.join(dir, "daemon", "alert-probe.log");
var second = path.join(dir, "app", "alert-probe.log");
fs.mkdirSync(path.dirname(first), { recursive: true });
fs.mkdirSync(path.dirname(second), { recursive: true });
var src = reader.replace(/var ALERT_PROBE_PATHS = \[[^\]]*\]/, "var ALERT_PROBE_PATHS = [" + JSON.stringify(first) + ", " + JSON.stringify(second) + "]");
var ctx = { fs: fs, JSON: JSON, String: String };
vm.runInNewContext(src + "\n;this.alertProbeRead=alertProbeRead;", ctx);
var empty = ctx.alertProbeRead(10);
check("no file means an empty answer, not an error", empty.lines.length === 0 && empty.path === "", JSON.stringify(empty));
/* the real case: a line written where the daemon writes it, read back by the bridge */
fs.writeFileSync(first, "1700000000 src=daemon stage=before key=fajr fullscreen=org.tizen.tv-viewer current=org.tizen.tv-viewer foreground=org.tizen.tv-viewer keeper=1 launcher=0\n");
var got = ctx.alertProbeRead(10);
check("a line written where the daemon writes is read back", got.lines.length === 1 && /src=daemon/.test(got.lines[0]), JSON.stringify(got));
check("and the path it came from is named", got.path === first, got.path);
/* v8.9.324: the newest file wins. A leftover in one folder must not outrank the one being written now. */
fs.writeFileSync(first, "1700000000 src=daemon stage=after key=fajr fullscreen=old current=old foreground=old keeper=1 launcher=0\n");
fs.writeFileSync(second, "1700000100 src=daemon stage=after key=fajr fullscreen=new current=new foreground=new keeper=1 launcher=0\n");
var newest = ctx.alertProbeRead(10);
check("the newer file wins over an older one in an earlier path", newest.path === second && /fullscreen=new/.test(newest.lines[0]), JSON.stringify(newest));
check("and the answer says it chose by time", newest.how === "newest" && newest.at === 1700000100, JSON.stringify(newest));

/* the reverse: the earlier path really is the newer one */
fs.writeFileSync(first, "1700000200 src=daemon stage=before key=isha fullscreen=x current=x foreground=x keeper=1 launcher=0\n");
var newest2 = ctx.alertProbeRead(10);
check("and the earlier path wins when it is the newer one", newest2.path === first && newest2.at === 1700000200, JSON.stringify(newest2));

/* v8.9.325: one unit. A millisecond stamp in one file must not outrank a seconds stamp in another. */
fs.writeFileSync(first, "1700000100 src=daemon stage=after key=fajr fullscreen=sec current=sec foreground=sec keeper=1 launcher=0\n");
fs.writeFileSync(second, "1700000000000 src=daemon stage=after key=fajr fullscreen=ms current=ms foreground=ms keeper=1 launcher=0\n");
var units = ctx.alertProbeRead(10);
check("a millisecond stamp is read as seconds, not as a later time", units.path === first && units.at === 1700000100, JSON.stringify(units));

/* no dates at all: the documented order decides, and the answer says so */
fs.writeFileSync(first, "a 1\na 2\na 3\n");
fs.writeFileSync(second, "b 1\n");
var undated = ctx.alertProbeRead(2);
check("with nothing datable the documented order decides", undated.path === first && undated.how === "order", JSON.stringify(undated));
check("and only the last N lines come back", undated.lines.length === 2 && /a 3/.test(undated.lines[1]), JSON.stringify(undated));

console.log((fail ? "FAIL " : "") + "alert-probe: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
