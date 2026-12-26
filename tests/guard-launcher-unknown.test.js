/* node tests/guard-launcher-unknown.test.js - the launcher start gate.

   v8.9.353: an unreadable foreground read is "unknown", not "nothing is in front" - the guard used to
   relaunch the launcher on an empty read, which put the launcher over an HDMI picture.
   v8.9.355: the read is fresh and covers all three keys.
   v8.9.356: the gate is the state written BEFORE the death ("the last foreground read was our launcher
   and the process was alive"), a missing state file means no start at all, a start costs a 120 s cooldown,
   and the second read is a stop condition only.

   The test does not read the source for patterns: it takes the guard's own decision block out of
   app/background/daemon.sh (between the #guard-launcher markers), puts it in a small shell script with
   stubs for vconftool, app_launcher and guard_mark_bad, and runs it. The runner calls the decision twice,
   the way two guard passes do, so "one death, one start" is checked by the launch counter itself. */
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
var verdict = fn(daemon, "fg_verdict");
var cooled = fn(daemon, "launch_cooled");
var note = fn(daemon, "launch_note");
check("the guard's launcher decision is marked for this test", !!block);
check("is_hdmi_fg and foreground_app_read are both there", !!hdmi && !!read);
check("the second read, the cooldown and the cooldown stamp are all there", !!verdict && !!cooled && !!note);
if (!block || !hdmi || !read || !verdict || !cooled || !note) {
    console.log("\n" + pass + " pass, " + fail + " fail"); process.exit(1);
}

var runner = [
    '#!/bin/sh',
    'LOG=""; CNT="$TMPDIR_TEST/launches"; : > "$CNT"',
    'DATADIR="$TMPDIR_TEST"',
    'rm -f "$DATADIR/launcher.front" "$DATADIR/launcher.tryat"',
    '[ -n "$FRONT" ] && printf "%s" "$FRONT" > "$DATADIR/launcher.front"',
    '[ -n "$TRYAT" ] && printf "%s" "$TRYAT" > "$DATADIR/launcher.tryat"',
    'oom_child() { "$@"; }',
    'guard_mark_bad() { LOG="$LOG|$2"; }',
    'app_launcher() { echo x >> "$CNT"; }',
    'app_ui_alive() { return 1; }',
    read,
    hdmi,
    verdict,
    cooled,
    note,
    'guard_launcher_check() {',
    block,
    '}',
    'guard_launcher_check',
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
    '  csfs) echo "com.samsung.tv.csfs" ;;\n  other) echo "com.samsung.tv.youtube" ;;\n' +
    /* the keys are answered one by one, because a stale first key must not hide a source named by
       another one. vconftool is called as `vconftool get <key>`, so $2 is the key. */
    '  mixed) case "$2" in *current_fullscreen_appid) echo "APLMusalla.Home" ;;\n' +
    '           *current_appid) echo "org.tizen.tv-viewer" ;; *) echo "" ;; esac ;;\n' +
    '  third) case "$2" in *foreground_appid) echo "org.tizen.tv-viewer" ;; *) echo "APLMusalla.Home" ;; esac ;;\n' +
    'esac\n');
fs.chmodSync(path.join(dir, "vconftool"), 493);
fs.writeFileSync(path.join(dir, "ps"),
    '#!/bin/sh\necho " 4328 /usr/bin/wrt-service --app=APLMusalla.Home --start"\n');
fs.chmodSync(path.join(dir, "ps"), 493);

/* FRONT is "the launcher was in front when it died", and the default here is 1 so each case says what it
   is about; a case that means "no state file at all" passes FRONT: "". */
function run(mode, extra) {
    var env = Object.assign({}, process.env, { VC_MODE: mode, TMPDIR_TEST: dir, FRONT: "1", PATH: dir + ":" + process.env.PATH }, extra || {});
    var out = cp.execFileSync("sh", [path.join(dir, "run.sh")], { env: env, encoding: "utf8" });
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

/* the read is fresh and covers all three keys - a launcher id on the first key with an input on the
   second is an input in front, and the guard must not start anything over it. */
r = run("mixed");
check("a launcher id on the first key and an input on the second is HDMI: nothing starts",
    r.launches === 0 && /why=hdmi-foreground/.test(r.log), JSON.stringify(r));
r = run("third");
check("an input named only on the third key is HDMI too: nothing starts",
    r.launches === 0 && /why=hdmi-foreground/.test(r.log), JSON.stringify(r));

/* v8.9.356 (a): the state is "the last foreground read was our launcher and the process was alive", and
   it is the first gate. A launcher that was alive BEHIND an HDMI picture and then died starts nothing. */
r = run("apl", { FRONT: "0" });
check("a launcher that died in the background starts nothing, even with its own id in front",
    r.launches === 0 && /why=not-front-before-death/.test(r.log), JSON.stringify(r));
r = run("csfs", { FRONT: "" });
check("a missing state file is not evidence: nothing starts, even with the home screen in front",
    r.launches === 0 && /why=front-unknown/.test(r.log), JSON.stringify(r));
r = run("csfs", { FRONT: "1" });
check("the home screen's own id in front still starts it once, with the state in front",
    r.launches === 1 && /launcher-relaunched/.test(r.log), JSON.stringify(r));

/* v8.9.356 (j): one start per two minutes, counted from the attempt itself. */
r = run("apl", { FRONT: "1", TRYAT: String(Math.floor(Date.now() / 1000) - 5) });
check("an attempt five seconds ago blocks the next one",
    r.launches === 0 && /why=cooldown/.test(r.log), JSON.stringify(r));
r = run("apl", { FRONT: "1", TRYAT: String(Math.floor(Date.now() / 1000) - 300) });
check("an attempt five minutes ago does not",
    r.launches === 1 && /launcher-relaunched/.test(r.log), JSON.stringify(r));
r = run("apl", { FRONT: "1", TRYAT: String(Math.floor(Date.now() / 1000) - 120) });
check("exactly 120 s later the attempt is allowed again",
    r.launches === 1 && /launcher-relaunched/.test(r.log), JSON.stringify(r));
r = run("apl", { FRONT: "0", TRYAT: String(Math.floor(Date.now() / 1000) - 600) });
check("an expired cooldown does not open the gate while the state is 0",
    r.launches === 0 && /why=not-front-before-death/.test(r.log), JSON.stringify(r));
r = run("hdmi", { FRONT: "1", TRYAT: String(Math.floor(Date.now() / 1000) - 600) });
check("and it does not open it over an input either",
    r.launches === 0 && /why=hdmi-foreground/.test(r.log), JSON.stringify(r));

/* v8.9.356 (d): the second read is a stop condition only. An app that is neither ours nor a source
   stops the start, and its name is written down. */
r = run("other", { FRONT: "1" });
check("an app that is not ours and not a source stops the start",
    r.launches === 0 && /why=foreground-busy fg=com\.samsung\.tv\.youtube/.test(r.log), JSON.stringify(r));

console.log("\n" + pass + " pass, " + fail + " fail");
process.exit(fail ? 1 : 0);
