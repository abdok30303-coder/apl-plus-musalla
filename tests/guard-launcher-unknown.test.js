/* node tests/guard-launcher-unknown.test.js - v8.9.353: an unreadable foreground read is "unknown", not
   "nothing is in front". The guard used to relaunch the launcher on an empty read, which put the launcher
   over an HDMI picture (his 26 Dec report: the launcher flickers over HDMI).

   The test does not read the source for patterns: it takes the guard's own decision block out of
   app/background/daemon.sh (between the #guard-launcher markers), puts it in a small shell script with
   stubs for vconftool, app_launcher and guard_mark_bad, and runs it four times. It fails on the previous
   daemon.sh (no markers, and the old block launches on an empty read) and passes on this one. */
"use strict";
var fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process");
var SRC = path.join(__dirname, "..", "app", "background", "daemon.sh");
var daemon = fs.readFileSync(SRC, "utf8");

var pass = 0, fail = 0;
function check(name, ok, detail) {
    if (ok) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  " + detail : "")); }
}
function between(text, a, b) {
    var i = text.indexOf(a);
    if (i < 0) return null;
    var j = text.indexOf(b, i + a.length);
    if (j < 0) return null;
    return text.slice(i + a.length, j);
}
function fn(text, name) {
    var i = text.indexOf(name + "() {");
    if (i < 0) return null;
    var j = text.indexOf("\n}\n", i);
    if (j < 0) return null;
    return text.slice(i, j + 3);
}

var block = between(daemon, "# #guard-launcher-begin", "# #guard-launcher-end");
var hdmi = fn(daemon, "is_hdmi_fg");
var read = fn(daemon, "foreground_app_read");
check("the guard's launcher decision is marked for this test", !!block);
check("is_hdmi_fg and foreground_app_read are both there", !!hdmi && !!read);
if (!block || !hdmi || !read) { console.log("\n" + pass + " pass, " + fail + " fail"); process.exit(1); }

var runner = [
    '#!/bin/sh',
    'LOG=""; CNT="$TMPDIR_TEST/launches"; : > "$CNT"',
    'oom_child() { "$@"; }',
    'guard_mark_bad() { LOG="$LOG|$2"; }',
    'app_launcher() { echo x >> "$CNT"; }',
    'app_ui_alive() { return 1; }',
    read,
    hdmi,
    'guard_launcher_check() {',
    block,
    '}',
    'guard_launcher_check',
    'n=$(wc -l < "$CNT" 2>/dev/null || echo 0)',
    'echo "LAUNCHES=$n"',
    'echo "LOG=$LOG"'
].join("\n") + "\n";

var dir = fs.mkdtempSync(path.join(os.tmpdir(), "apl-guard-"));
fs.writeFileSync(path.join(dir, "run.sh"), runner);
fs.writeFileSync(path.join(dir, "vconftool"),
    '#!/bin/sh\ncase "$VC_MODE" in\n  empty) echo "" ;;\n  hdmi) echo "org.tizen.tv-viewer" ;;\n' +
    '  apl) echo "APLMusalla.Home" ;;\n  err) echo "Error: no value" ;;\n' +
    /* v8.9.355: the keys are answered one by one, because a stale first key must not hide a source named
       by another one. vconftool is called as `vconftool get <key>`, so $2 is the key. */
    '  mixed) case "$2" in *current_fullscreen_appid) echo "APLMusalla.Home" ;;\n' +
    '           *current_appid) echo "org.tizen.tv-viewer" ;; *) echo "" ;; esac ;;\n' +
    '  third) case "$2" in *foreground_appid) echo "org.tizen.tv-viewer" ;; *) echo "APLMusalla.Home" ;; esac ;;\n' +
    'esac\n');
fs.chmodSync(path.join(dir, "vconftool"), 493);
fs.writeFileSync(path.join(dir, "ps"),
    '#!/bin/sh\necho " 4328 /usr/bin/wrt-service --app=APLMusalla.Home --start"\n');
fs.chmodSync(path.join(dir, "ps"), 493);

function run(mode) {
    var out = cp.execFileSync("sh", [path.join(dir, "run.sh")], {
        env: Object.assign({}, process.env, { VC_MODE: mode, TMPDIR_TEST: dir, PATH: dir + ":" + process.env.PATH }),
        encoding: "utf8"
    });
    var launches = Number((/LAUNCHES=(\d+)/.exec(out) || [])[1] || -1);
    var log = (/LOG=(.*)/.exec(out) || [])[1] || "";
    return { launches: launches, log: log };
}

var r;
r = run("empty");
check("an unreadable foreground starts nothing and says why",
    r.launches === 0 && /why=fg-unknown/.test(r.log), JSON.stringify(r));
r = run("err");
check("an Error read is the same: nothing starts",
    r.launches === 0 && /why=fg-unknown/.test(r.log), JSON.stringify(r));
r = run("hdmi");
check("an input in front starts nothing",
    r.launches === 0 && /org\.tizen\.tv-viewer/.test(r.log), JSON.stringify(r));
r = run("apl");
check("the launcher's own id in front starts it exactly once",
    r.launches === 1 && /launcher-relaunched/.test(r.log), JSON.stringify(r));
check("and the args shape is written down before that start",
    /launcher-args-before-start\s+\d+\s+\S/.test(r.log) && /APLMusalla/.test(r.log), r.log);

/* v8.9.355: the read is fresh and covers all three keys - a launcher id on the first key with an input on
   the second is an input in front, and the guard must not start anything over it. */
r = run("mixed");
check("a launcher id on the first key and an input on the second is HDMI: nothing starts",
    r.launches === 0 && /why=hdmi-foreground/.test(r.log), JSON.stringify(r));
r = run("third");
check("an input named only on the third key is HDMI too: nothing starts",
    r.launches === 0 && /why=hdmi-foreground/.test(r.log), JSON.stringify(r));


console.log("\n" + pass + " pass, " + fail + " fail");
process.exit(fail ? 1 : 0);
