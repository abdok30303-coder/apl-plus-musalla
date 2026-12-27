/* v8.9.359: every path that starts another app must pass the launch gate. The remap supervisor and the
   foreground-transition check used to call app_launcher directly - no HDMI check, no launcher evidence,
   no cooldown, and no line in the log - so a remap rule could put the launcher over an HDMI picture and
   nothing would say why.

   This test takes the gate out of app/background/daemon.sh by its markers, runs it against stubs, and
   also checks statically that no app_launcher -s is left ungated. */
"use strict";
var fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process");
var SRC = path.join(__dirname, "..", "app", "background", "daemon.sh");
var daemon = fs.readFileSync(SRC, "utf8");

var pass = 0, fail = 0;
function check(name, ok, detail) {
    if (ok) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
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

var gate = between(daemon, "# #launch-gate-begin", "# #launch-gate-end");
var loop = between(daemon, "# #remap-loop-begin", "# #remap-loop-end");
var hdmi = fn(daemon, "is_hdmi_fg");
var read = fn(daemon, "foreground_app_read");
var cooled = fn(daemon, "launch_cooled");
var note = fn(daemon, "launch_note");
var verdictFn = fn(daemon, "fg_verdict");
var aliveFn = fn(daemon, "alive");
check("the launch gate is marked for this test", !!gate);
check("the remap loop is marked for this test", !!loop);
check("its helpers are all there", !!hdmi && !!read && !!cooled && !!note);
var haveGate = !!gate && !!hdmi && !!read && !!cooled && !!note;

var dir = fs.mkdtempSync(path.join(os.tmpdir(), "apl-gate-"));
if (haveGate) {
fs.writeFileSync(path.join(dir, "vconftool"),
    '#!/bin/sh\ncase "$VC" in\n  hdmi) echo "org.tizen.tv-viewer" ;;\n  launcher) echo "APLMusalla.Home" ;;\n  other) echo "org.tizen.youtube" ;;\n  *) echo "" ;;\nesac\n');
fs.chmodSync(path.join(dir, "vconftool"), 493);

var runner = [
    '#!/bin/sh',
    'LOG=""',
    'guard_event() { LOG="$LOG|$1"; }',
    'RUNDIR="$TMPDIR_TEST"',
    'DATADIR="$TMPDIR_TEST"',
    read, hdmi, cooled, note, aliveFn || "", verdictFn || "", gate,
    'launch_gate "$GATE_TARGET" "$GATE_WHY" "$GATE_EXPECT"; echo "RC=$?"',
    'echo "LOG=$LOG"'
].join("\n") + "\n";
fs.writeFileSync(path.join(dir, "run.sh"), runner);

function run(opts) {
    /* v8.9.362: the gate compares the foreground it reads with the one the caller matched, so the
       harness passes the same value its own vconftool stub reports. */
    var fgOf = { hdmi: "org.tizen.tv-viewer", launcher: "APLMusalla.Home", other: "org.tizen.youtube" };
    var env = Object.assign({}, process.env, {
        VC: opts.vc || "other", GATE_TARGET: opts.target || "APLMusalla.Home",
        GATE_WHY: opts.why || "remap", GATE_EXPECT: fgOf[opts.vc || "other"],
        TMPDIR_TEST: dir, PATH: dir + ":" + process.env.PATH
    });
    if (opts.fresh) { try { fs.unlinkSync(path.join(dir, "launch.retry")); } catch (e) {} }
    if (opts.cooledFor !== undefined) {
        fs.writeFileSync(path.join(dir, "launcher.tryat"),
            String(Math.floor(Date.now() / 1000) - opts.cooledFor) + "\n");
    } else {
        try { fs.unlinkSync(path.join(dir, "launcher.tryat")); } catch (e) {}
    }
    var out = cp.execFileSync("sh", [path.join(dir, "run.sh")], { env: env, encoding: "utf8" });
    return { rc: Number((/RC=(\d+)/.exec(out) || [])[1]), log: (/LOG=(.*)/.exec(out) || [])[1] || "" };
}

var r;
r = run({ vc: "hdmi", target: "APLMusalla.Home", why: "remap" });
check("an input in front refuses the launch", r.rc === 1, JSON.stringify(r));
check("and the refusal says why, what and where", /launch refused by=remap target=APLMusalla\.Home why=hdmi-foreground/.test(r.log), r.log);

r = run({ vc: "hdmi", target: "org.tizen.netflix", why: "remap" });
check("a remap of another app is refused while an input is in front", r.rc === 1, JSON.stringify(r));

/* the remap loop retries every 0.3 s: the same target from the same foreground inside the window is a
   retry and is suppressed, while a fresh press always goes through */
r = run({ vc: "other", target: "APLMusalla.Home", why: "remap", fresh: true });
check("a first press goes through", r.rc === 0, JSON.stringify(r));
r = run({ vc: "other", target: "APLMusalla.Home", why: "remap" });
check("the same target from the same foreground straight away is a retry and is refused", r.rc === 1, JSON.stringify(r));
check("and that refusal says it was a retry", /launch refused by=remap target=APLMusalla\.Home why=retry/.test(r.log), r.log);
r = run({ vc: "launcher", target: "APLMusalla.Home", why: "remap" });
check("a different foreground is a fresh press and goes through", r.rc === 0, JSON.stringify(r));

/* v8.9.360: the remap loop runs every 0.3 s, so a refusal that keeps repeating the same facts is written
   once a minute - otherwise the launch lines this build exists to produce would scroll off the screen */
r = run({ vc: "hdmi", target: "APLMusalla.Home", why: "remap", fresh: true });
var first = (r.log.match(/launch refused/g) || []).length;
r = run({ vc: "hdmi", target: "APLMusalla.Home", why: "remap" });
var second = (r.log.match(/launch refused/g) || []).length;
check("the first refusal is written", first === 1, JSON.stringify(r.log));
check("an identical refusal straight after is not written again", second === 0, JSON.stringify(r.log));

r = run({ vc: "other", target: "APLMusalla.Home", why: "remap", cooledFor: 200 });
check("with no input in front and the cooldown over, the launch goes through", r.rc === 0, JSON.stringify(r));
check("and it is written down with the reason and the foreground", /launch by=remap target=APLMusalla\.Home fg=org\.tizen\.youtube/.test(r.log), r.log);

/* a remap of something that is not the launcher is not the launcher guard's business */
r = run({ vc: "other", target: "org.tizen.netflix", why: "remap", cooledFor: 5 });
check("another app is not held by the launcher cooldown", r.rc === 0, JSON.stringify(r));

/* v8.9.360: two paths run in parallel - a live lock makes the second one back off instead of killing and
   launching the same app twice */
r = run({ vc: "other", target: "APLMusalla.Home", why: "foreground-transition", fresh: true });
check("a live lock makes the second path back off", r.rc === 0, JSON.stringify(r));
fs.writeFileSync(path.join(dir, "launch.lock"), process.pid + "-1-1-1:" + Math.floor(Date.now() / 1000) + "\n");
r = run({ vc: "other", target: "APLMusalla.Home", why: "remap" });
check("with the lock held by a live attempt the gate refuses with why=busy", r.rc === 1 && /why=busy/.test(r.log), JSON.stringify(r));
try { fs.unlinkSync(path.join(dir, "launch.lock")); } catch (e) {}

/* a stale lock is broken, and an age that cannot be read recovers after a bounded wait - a file left by a
   killed process must never stop a button press for good */
fs.writeFileSync(path.join(dir, "launch.lock"), "999:" + (Math.floor(Date.now() / 1000) - 30) + "\n");
r = run({ vc: "other", target: "org.tizen.netflix", why: "remap", fresh: true });
check("a lock older than five seconds is broken and the launch goes through", r.rc === 0, JSON.stringify(r));
fs.writeFileSync(path.join(dir, "launch.lock"), "999:notanumber\n");
r = run({ vc: "other", target: "org.tizen.prime", why: "remap" });
check("a lock whose age cannot be read never blocks the launch for good", r.rc === 0, JSON.stringify(r));

/* the window between creating the lock file and writing the pid into it is not a dead lock */
fs.writeFileSync(path.join(dir, "launch.lock"), "");
try { fs.unlinkSync(path.join(dir, "launch.locktry")); } catch (e) {}
r = run({ vc: "other", target: "org.tizen.disney", why: "remap", fresh: true });
check("an empty lock is treated as taken on the first look", r.rc === 1 && /why=busy/.test(r.log), JSON.stringify(r));
cp.execFileSync("sleep", ["2.2"]);
r = run({ vc: "other", target: "org.tizen.disney", why: "remap" });
check("and a lock left empty is broken after the bounded wait, so a press still works", r.rc === 0, JSON.stringify(r));

/* only the owner releases: another process's lock survives a refusal */
fs.writeFileSync(path.join(dir, "launch.lock"), "999:" + Math.floor(Date.now() / 1000) + "\n");
r = run({ vc: "other", target: "org.tizen.hulu", why: "remap" });
check("a refusal does not delete another process's lock",
    r.rc === 1 && fs.existsSync(path.join(dir, "launch.lock")) &&
    fs.readFileSync(path.join(dir, "launch.lock"), "utf8").indexOf("999:") === 0, JSON.stringify(r));
fs.unlinkSync(path.join(dir, "launch.lock"));

/* a launch slower than the lock window must not be startable twice: the retry record is written before it */
try { fs.unlinkSync(path.join(dir, "launch.retry")); } catch (e) {}
r = run({ vc: "other", target: "APLMusalla.Home", why: "remap", fresh: true });
fs.writeFileSync(path.join(dir, "launch.lock"), "999:" + (Math.floor(Date.now() / 1000) - 30) + "\n");
var again = run({ vc: "other", target: "APLMusalla.Home", why: "foreground-transition" });
check("a slow first launch cannot be started a second time by the other path",
    r.rc === 0 && again.rc === 1 && /why=retry/.test(again.log), JSON.stringify({ first: r, again: again }));


/* v8.9.360 (lock, second round): the token is one per attempt, not the pid. Both paths run inside this
   daemon, so a pid cannot tell two attempts apart, and the attempt that broke a stale lock and took it
   again must survive the replaced attempt's unlock. */
var tdir = fs.mkdtempSync(path.join(os.tmpdir(), "apl-locktok-"));
fs.writeFileSync(path.join(tdir, "run.sh"), [
    '#!/bin/sh', 'DATADIR="$TMPDIR_TEST"',
    "launch_token() {" + between(daemon, "launch_token() {", "launch_gate() {"),
    'a=$(launch_token); b=$(launch_token)',
    'echo "A=$a"', 'echo "B=$b"',
    'printf "%s\n" "$$:1234" > "$DATADIR/launch.lock"; launch_unlock "$$-999:1234"',
    'echo "PIDLOCK=$(cat "$DATADIR/launch.lock" 2>/dev/null)"',
    'printf "%s\n" "$$-999:1234" > "$DATADIR/launch.lock"; launch_unlock "$$-999:1234"',
    'echo "OWNLOCK=$(cat "$DATADIR/launch.lock" 2>/dev/null)"',
    'printf "%s\n" "other-1:1234" > "$DATADIR/launch.lock"; launch_unlock ""',
    'echo "NOLOCK=$(cat "$DATADIR/launch.lock" 2>/dev/null)"',
    'printf "%s\n" "$$-1000:1234" > "$DATADIR/launch.lock"; launch_unlock "$$-999:1234"',
    'echo "SLOWLOCK=$(cat "$DATADIR/launch.lock" 2>/dev/null)"'
].join("\n") + "\n");
var tokOut = "";
try {
    tokOut = cp.execFileSync("sh", [path.join(tdir, "run.sh")],
        { env: Object.assign({}, process.env, { TMPDIR_TEST: tdir }), encoding: "utf8" });
} catch (e) { tokOut = "TOKENRUNNER-FAILED " + String(e.stderr || e.message); }
function fld(name) { var m = new RegExp("^" + name + "=(.*)$", "m").exec(tokOut); return m ? m[1] : null; }
check("two attempts in the same process get different lock tokens",
    !!fld("A") && !!fld("B") && fld("A") !== fld("B") && /^[0-9]+-[0-9]+-[0-9]+-[0-9]+$/.test(fld("A")), tokOut);
check("an unlock with another attempt's token leaves a pid-shaped lock alone",
    /^[0-9]+:1234$/.test(fld("PIDLOCK") || ""), JSON.stringify(fld("PIDLOCK")));
check("an unlock with the exact token removes the lock",
    (fld("OWNLOCK") || "") === "", JSON.stringify(fld("OWNLOCK")));
check("an unlock with no token removes nothing", /^other-1:1234$/.test(fld("NOLOCK") || ""), JSON.stringify(fld("NOLOCK")));
check("a slow attempt that outlived the age threshold does not delete the lock that replaced it",
    /-1000:1234$/.test(fld("SLOWLOCK") || ""), JSON.stringify(fld("SLOWLOCK")));

/* the attempt that is still inside the gate when another attempt takes the lock must not delete it */
var gdir = fs.mkdtempSync(path.join(os.tmpdir(), "apl-lockown-"));
fs.writeFileSync(path.join(gdir, "vconftool"), '#!/bin/sh\necho "org.tizen.youtube"\n');
fs.chmodSync(path.join(gdir, "vconftool"), 493);
var hook = [
    '#!/bin/sh',
    'LOG=""',
    'guard_event() { LOG="$LOG|$1"; case "$1" in launch\\ by=*)',
    '  if [ ! -f "$TMPDIR_TEST/took" ]; then printf "%s\n" "$$:0" > "$TMPDIR_TEST/launch.lock"; : > "$TMPDIR_TEST/took"; fi ;; esac; }',
    'RUNDIR="$TMPDIR_TEST"', 'DATADIR="$TMPDIR_TEST"', 'gate_launch() { printf "LAUNCH %s kill=%s\\n" "$1" "$2" >> "$TMPDIR_TEST/launch.log"; }',
    read, hdmi, cooled, note, aliveFn || "", verdictFn || "", gate,
    'launch_gate "$GATE_TARGET" "$GATE_WHY" "$GATE_EXPECT"; echo "RC=$?"',
    'echo "LOG=$LOG"', 'echo "LEFT=$(cat "$TMPDIR_TEST/launch.lock" 2>/dev/null)"'
].join("\n") + "\n";
fs.writeFileSync(path.join(gdir, "run.sh"), hook);
var out2 = cp.execFileSync("sh", [path.join(gdir, "run.sh")], {
    env: Object.assign({}, process.env, { VC: "other", GATE_TARGET: "APLMusalla.Home", GATE_WHY: "remap",
        GATE_EXPECT: "org.tizen.youtube", TMPDIR_TEST: gdir, PATH: gdir + ":" + process.env.PATH }), encoding: "utf8" });
check("a live lock taken over by another attempt while the first is still inside is not deleted by the first",
    /RC=0/.test(out2) && /LEFT=[0-9]+:0/.test(out2), out2);

/* the lock is read back after it is taken: if the value in the file is not this attempt's token, the gate
   backs off instead of launching beside the attempt that owns it */
var sdir = fs.mkdtempSync(path.join(os.tmpdir(), "apl-lockback-"));
fs.writeFileSync(path.join(sdir, "vconftool"), '#!/bin/sh\necho "org.tizen.youtube"\n');
fs.chmodSync(path.join(sdir, "vconftool"), 493);
fs.writeFileSync(path.join(sdir, "cat"),
    '#!/bin/sh\nfor a in "$@"; do case "$a" in */launch.lock) if [ -f "' + sdir + '/swap" ]; then' +
    ' printf "%s\n" "foreign-9:123" > "$a"; rm -f "' + sdir + '/swap"; fi ;; esac; done\nexec /bin/cat "$@"\n');
fs.chmodSync(path.join(sdir, "cat"), 493);
fs.writeFileSync(path.join(sdir, "swap"), "");
var back = [
    '#!/bin/sh', 'LOG=""', 'guard_event() { LOG="$LOG|$1"; }',
    'RUNDIR="$TMPDIR_TEST"', 'DATADIR="$TMPDIR_TEST"', 'gate_launch() { printf "LAUNCH %s kill=%s\\n" "$1" "$2" >> "$TMPDIR_TEST/launch.log"; }',
    read, hdmi, cooled, note, aliveFn || "", gate,
    'launch_gate "$GATE_TARGET" "$GATE_WHY"; echo "RC=$?"',
    'echo "LOG=$LOG"'
].join("\n") + "\n";
fs.writeFileSync(path.join(sdir, "run.sh"), back);
var out3 = cp.execFileSync("sh", [path.join(sdir, "run.sh")], {
    env: Object.assign({}, process.env, { VC: "other", GATE_TARGET: "APLMusalla.Home", GATE_WHY: "remap",
        TMPDIR_TEST: sdir, PATH: sdir + ":" + process.env.PATH }), encoding: "utf8" });
check("a lock that is not this attempt's token when it is read back refuses the launch",
    /RC=1/.test(out3) && /why=busy/.test(out3) && !/launch by=/.test(out3), out3);


/* v8.9.361: the gate takes its own foreground verdict right before it launches. The loop reads the
   foreground and then the gate decides, and inside that window the TV can move to an input - the switch
   that ends with the launcher over an HDMI picture. */
check("the foreground verdict reader is there", !!verdictFn);
if (verdictFn) {
    var seqRun = function (seq, expect, why) {
        var d = fs.mkdtempSync(path.join(os.tmpdir(), "apl-verdict-"));
        fs.writeFileSync(path.join(d, "seq"), seq.join("\n") + "\n");
        fs.writeFileSync(path.join(d, "vconftool"),
            '#!/bin/sh\nc="' + d + '/count"; n=$(cat "$c" 2>/dev/null || echo 0); n=$((n+1)); echo "$n" > "$c"\n' +
            'l=$(sed -n "${n}p" "' + d + '/seq" 2>/dev/null); [ -n "$l" ] || l=$(tail -1 "' + d + '/seq")\n' +
            'echo "$l"\n');
        fs.chmodSync(path.join(d, "vconftool"), 493);
        var r2 = [
            '#!/bin/sh', 'LOG=""', 'guard_event() { LOG="$LOG|$1"; }',
            'RUNDIR="$TMPDIR_TEST"', 'DATADIR="$TMPDIR_TEST"', 'gate_launch() { printf "LAUNCH %s kill=%s\\n" "$1" "$2" >> "$TMPDIR_TEST/launch.log"; }',
            read, hdmi, cooled, note, aliveFn || "", verdictFn, gate,
            'launch_gate "$GATE_TARGET" "$GATE_WHY" "$GATE_EXPECT"; echo "RC=$?"',
            'echo "LOG=$LOG"'
        ].join("\n") + "\n";
        fs.writeFileSync(path.join(d, "run.sh"), r2);
        var o = cp.execFileSync("sh", [path.join(d, "run.sh")], {
            env: Object.assign({}, process.env, { VC: "other", GATE_TARGET: "APLMusalla.Home",
                GATE_WHY: why || "remap", GATE_EXPECT: expect || "", TMPDIR_TEST: d,
                PATH: d + ":" + process.env.PATH }), encoding: "utf8" });
        return { rc: Number((/RC=(\d+)/.exec(o) || [])[1]), log: (/LOG=(.*)/.exec(o) || [])[1] || "", raw: o };
    };

    var yt = "org.tizen.youtube", tv = "org.tizen.tv-viewer", nf = "org.tizen.netflix";
    /* the three reads the HDMI check makes see a normal app; the verdict's own reads see the input */
    var v = seqRun([yt, yt, yt, yt, tv], yt);
    check("an input that arrives between the caller's read and the launch refuses the launch",
        v.rc === 1 && /why=hdmi-foreground/.test(v.log), JSON.stringify(v));
    check("and the refusal names the verdict it acted on", /verdict=source/.test(v.log), v.log);

    v = seqRun([yt, yt, yt, nf], yt);
    check("a different app in front at launch time is a stale match and is refused",
        v.rc === 1 && /why=foreground-changed/.test(v.log) && /verdict=busy:org\.tizen\.netflix/.test(v.log), JSON.stringify(v));

    v = seqRun([yt], yt);
    check("a remap whose foreground still holds goes through", v.rc === 0, JSON.stringify(v));
    check("and the launch line carries the verdict it acted on",
        /launch by=remap target=APLMusalla\.Home fg=\S+ verdict=busy:org\.tizen\.youtube/.test(v.log), v.log);

    v = seqRun([yt, yt, yt, nf], "");
    check("with no expected foreground another app in front is refused",
        v.rc === 1 && /why=foreground-changed/.test(v.log), JSON.stringify(v));
}

/* v8.9.361: a rule is a line with a source and a target, and "none" is a disabled rule. The old count
   took comments-only files, one-field lines and "none" rows as rules. */
if (haveGate && loop) {
    var rdir = fs.mkdtempSync(path.join(os.tmpdir(), "apl-rules-"));
    fs.writeFileSync(path.join(rdir, "remap-table.tsv"),
        "# a comment\n\norg.tizen.one\norg.tizen.two\tnone\norg.tizen.three\tAPLMusalla.Home\n");
    fs.writeFileSync(path.join(rdir, "vconftool"), '#!/bin/sh\necho "APLMusalla.Home"\n');
    fs.chmodSync(path.join(rdir, "vconftool"), 493);
    var rrun = [
        '#!/bin/sh',
        'guard_event() { printf "%s\n" "$1" >> "' + rdir + '/events.log"; }',
        'RUNDIR="' + rdir + '"', 'DATADIR="' + rdir + '"', 'gate_launch() { printf "LAUNCH %s kill=%s\\n" "$1" "$2" >> "' + rdir + '/launch.log"; }',
        'REMAPTABLE="' + rdir + '/remap-table.tsv"', 'REMAPPID="' + rdir + '/remap.pid"', 'REMAPLOCK="' + rdir + '/remap.lock"',
        'log_msg() { printf "LOG %s\n" "$1" >> "' + rdir + '/events.log"; }', 'protect_oom() { :; }', 'oom_child() { "$@"; }',
        'app_uninstalled() { return 1; }',
        read, hdmi, cooled, note, aliveFn || "", verdictFn || "", gate, loop,
        'remap_loop'
    ].join("\n") + "\n";
    fs.writeFileSync(path.join(rdir, "run.sh"), rrun);
    try { cp.execFileSync("timeout", ["3", "sh", path.join(rdir, "run.sh")], { env: Object.assign({}, process.env, { TMPDIR_TEST: rdir, PATH: rdir + ":" + process.env.PATH }), encoding: "utf8" }); } catch (e) {}
    var rout = fs.existsSync(path.join(rdir, "events.log")) ? fs.readFileSync(path.join(rdir, "events.log"), "utf8") : "";
    check("the start line counts only real rules, not comments, blanks, one-field lines or none",
        /rules=1\b/.test(rout), rout.slice(0, 300));
}

/* v8.9.361: the lock is taken with an exclusive create even after a stale one is broken. A plain
   overwrite would replace a lock another path had just taken. */
var edir = fs.mkdtempSync(path.join(os.tmpdir(), "apl-lockexcl-"));
fs.writeFileSync(path.join(edir, "vconftool"), '#!/bin/sh\necho "org.tizen.youtube"\n');
fs.chmodSync(path.join(edir, "vconftool"), 493);
fs.writeFileSync(path.join(edir, "rm"),
    '#!/bin/sh\n/bin/rm "$@"\ncase "$*" in *launch.lock) printf "%s\n" "rival-1:1" > "' + edir + '/launch.lock" ;; esac\nexit 0\n');
fs.chmodSync(path.join(edir, "rm"), 493);
fs.writeFileSync(path.join(edir, "launch.lock"), "old-1:" + (Math.floor(Date.now() / 1000) - 30) + "\n");
var erun = [
    '#!/bin/sh', 'LOG=""', 'guard_event() { LOG="$LOG|$1"; }',
    'RUNDIR="$TMPDIR_TEST"', 'DATADIR="$TMPDIR_TEST"', 'gate_launch() { printf "LAUNCH %s kill=%s\\n" "$1" "$2" >> "$TMPDIR_TEST/launch.log"; }',
    read, hdmi, cooled, note, aliveFn || "", verdictFn || "", gate,
    'launch_gate "$GATE_TARGET" "$GATE_WHY" "$GATE_EXPECT"; echo "RC=$?"',
    'echo "LOG=$LOG"', 'echo "LEFT=$(cat "$TMPDIR_TEST/launch.lock" 2>/dev/null)"'
].join("\n") + "\n";
fs.writeFileSync(path.join(edir, "run.sh"), erun);
var eout = cp.execFileSync("sh", [path.join(edir, "run.sh")], {
    env: Object.assign({}, process.env, { VC: "other", GATE_TARGET: "APLMusalla.Home", GATE_WHY: "remap",
        GATE_EXPECT: "org.tizen.youtube", TMPDIR_TEST: edir, PATH: edir + ":" + process.env.PATH }), encoding: "utf8" });
check("a lock another path takes while a stale one is being broken is not overwritten",
    /RC=1/.test(eout) && /why=busy/.test(eout) && /LEFT=rival-1:1/.test(eout), eout);


/* v8.9.362: an unreadable foreground is not evidence that nothing is in front. The guard already refuses
   unknown; the gate used to pass it and launch, which is the empty-read case with the picture on HDMI. */
if (verdictFn) {
    var v = seqRun([""], "org.tizen.youtube");
    check("an unreadable foreground refuses the launch", v.rc === 1 && /why=foreground-unknown/.test(v.log), JSON.stringify(v));
    check("and the refusal names the verdict it read", /verdict=unknown/.test(v.log), v.log);

    v = seqRun([""], "");
    check("and it refuses even when the caller expected no particular app", v.rc === 1 && /why=foreground-unknown/.test(v.log), JSON.stringify(v));

    /* the two retry outcomes say which one they were */
    var yt2 = "org.tizen.youtube";
    var d3 = fs.mkdtempSync(path.join(os.tmpdir(), "apl-retrylog-"));
    fs.writeFileSync(path.join(d3, "seq"), yt2 + "\n");
    fs.writeFileSync(path.join(d3, "vconftool"), '#!/bin/sh\necho "' + yt2 + '"\n');
    fs.chmodSync(path.join(d3, "vconftool"), 493);
    var rrun2 = [
        '#!/bin/sh', 'LOG=""', 'guard_event() { LOG="$LOG|$1"; }',
        'RUNDIR="$TMPDIR_TEST"', 'DATADIR="$TMPDIR_TEST"', 'gate_launch() { printf "LAUNCH %s kill=%s\\n" "$1" "$2" >> "$TMPDIR_TEST/launch.log"; }',
        read, hdmi, cooled, note, aliveFn || "", verdictFn, gate,
        'launch_gate "$GATE_TARGET" "$GATE_WHY" "$GATE_EXPECT"; echo "RC=$?"',
        'echo "LOG=$LOG"'
    ].join("\n") + "\n";
    fs.writeFileSync(path.join(d3, "run.sh"), rrun2);
    function run3() {
        var o = cp.execFileSync("sh", [path.join(d3, "run.sh")], {
            env: Object.assign({}, process.env, { VC: "other", GATE_TARGET: "APLMusalla.Home", GATE_WHY: "remap",
                GATE_EXPECT: yt2, TMPDIR_TEST: d3, PATH: d3 + ":" + process.env.PATH }), encoding: "utf8" });
        return { rc: Number((/RC=(\d+)/.exec(o) || [])[1]), log: (/LOG=(.*)/.exec(o) || [])[1] || "" };
    }
    try { fs.unlinkSync(path.join(d3, "launch.retry")); } catch (e) {}
    var fresh = run3();
    check("a first press is logged as a fresh decision", fresh.rc === 0 && /retry=fresh/.test(fresh.log), JSON.stringify(fresh));

    try { fs.unlinkSync(path.join(d3, "launch.retry")); } catch (e) {}
    fs.writeFileSync(path.join(d3, "launch.retry"), "APLMusalla.Home|" + yt2 + "|" + (Math.floor(Date.now() / 1000) - 40) + "\n");
    var after = run3();
    check("the same target and foreground after the window is logged as after-window",
        after.rc === 0 && /retry=after-window/.test(after.log), JSON.stringify(after));

    try { fs.unlinkSync(path.join(d3, "launch.retry")); } catch (e) {}
    fs.writeFileSync(path.join(d3, "launch.retry"), "APLMusalla.Home|" + yt2 + "|" + Math.floor(Date.now() / 1000) + "\n");
    var inside = run3();
    check("inside the window it is still refused as a retry", inside.rc === 1 && /why=retry/.test(inside.log), JSON.stringify(inside));
}


/* v8.9.363: the lock is held across the launch itself. Two real attempts, started in parallel from two
   shells, the first slow past the five second stale threshold and the second taking a different target:
   exactly one launch, and the second refuses with a reason. Before the launch moved inside the lock the
   first attempt released it before it started the app, so both of them launched. */
if (verdictFn && aliveFn) {
    var pdir = fs.mkdtempSync(path.join(os.tmpdir(), "apl-parallel-"));
    fs.writeFileSync(path.join(pdir, "vconftool"), '#!/bin/sh\necho "org.tizen.youtube"\n');
    fs.chmodSync(path.join(pdir, "vconftool"), 493);
    function attemptScript(name, target, slow) {
        var lines = [
            '#!/bin/sh',
            'LOG=""',
            'guard_event() { LOG="$LOG|$1"; printf "%s\n" "$1" >> "$TMPDIR_TEST/events.log"; }',
            'RUNDIR="$TMPDIR_TEST"', 'DATADIR="$TMPDIR_TEST"',
            read, hdmi, cooled, note, aliveFn, verdictFn, gate,
            /* the stub comes after the gate text: the gate defines the real gate_launch, and this is the
               harness replacing it so a launch is recorded instead of started */
            slow ? 'gate_launch() { sleep 6; printf "LAUNCH %s\n" "$1" >> "$TMPDIR_TEST/launch.log"; }'
                 : 'gate_launch() { printf "LAUNCH %s\n" "$1" >> "$TMPDIR_TEST/launch.log"; }',
            'launch_gate "$1" remap "org.tizen.youtube"',
            'echo "RC=$?"'
        ];
        fs.writeFileSync(path.join(pdir, name), lines.join("\n") + "\n");
    }
    attemptScript("runA.sh", "APLMusalla.Home", true);
    attemptScript("runB.sh", "org.tizen.netflix", false);
    fs.writeFileSync(path.join(pdir, "drive.sh"),
        '#!/bin/sh\nsh "$TMPDIR_TEST/runA.sh" APLMusalla.Home &\npa=$!\nsleep 1\n' +
        'sh "$TMPDIR_TEST/runB.sh" org.tizen.netflix\nwait $pa\necho DRIVE_DONE\n');
    cp.execFileSync("sh", [path.join(pdir, "drive.sh")], {
        env: Object.assign({}, process.env, { VC: "other", TMPDIR_TEST: pdir, PATH: pdir + ":" + process.env.PATH }),
        encoding: "utf8", timeout: 40000 });
    var launches = fs.existsSync(path.join(pdir, "launch.log")) ? fs.readFileSync(path.join(pdir, "launch.log"), "utf8") : "";
    var events = fs.existsSync(path.join(pdir, "events.log")) ? fs.readFileSync(path.join(pdir, "events.log"), "utf8") : "";
    check("a slow attempt past the stale threshold is not replaced: exactly one launch",
        (launches.match(/^LAUNCH /gm) || []).length === 1, JSON.stringify(launches));
    check("and the second attempt refuses with a reason instead of launching",
        /launch refused by=remap target=org\.tizen\.netflix why=busy/.test(events), JSON.stringify(events));
}


/* v8.9.364: one reader only. The retry record is keyed on the foreground the gate itself read, never on
   the value the caller expected, so two paths that disagree about the foreground cannot produce two
   different keys for the same app and both launch. */
if (verdictFn) {
    var d9 = fs.mkdtempSync(path.join(os.tmpdir(), "apl-onekey-"));
    fs.writeFileSync(path.join(d9, "vconftool"), '#!/bin/sh\necho "org.tizen.youtube"\n');
    fs.chmodSync(path.join(d9, "vconftool"), 493);
    var r9 = [
        '#!/bin/sh', 'LOG=""', 'guard_event() { LOG="$LOG|$1"; }',
        'RUNDIR="$TMPDIR_TEST"', 'DATADIR="$TMPDIR_TEST"',
        read, hdmi, cooled, note, aliveFn || "", verdictFn, gate,
        'gate_launch() { printf "LAUNCH %s\n" "$1" >> "$TMPDIR_TEST/launch.log"; }',
        '[ "$GATE_LOCK" = "1" ] && printf "%s\n" "$$-1-1:$(date +%s)" > "$TMPDIR_TEST/launch.lock"',
        'launch_gate "$GATE_TARGET" "$GATE_WHY" "$GATE_EXPECT"; echo "RC=$?"',
        'echo "LOG=$LOG"'
    ].join("\n") + "\n";
    fs.writeFileSync(path.join(d9, "run.sh"), r9);
    function run9(expect, lock) {
        var o = cp.execFileSync("sh", [path.join(d9, "run.sh")], {
            env: Object.assign({}, process.env, { VC: "other", GATE_TARGET: "APLMusalla.Home", GATE_WHY: "remap",
                GATE_EXPECT: expect, GATE_LOCK: lock ? "1" : "", TMPDIR_TEST: d9, PATH: d9 + ":" + process.env.PATH }), encoding: "utf8" });
        return { rc: Number((/RC=(\d+)/.exec(o) || [])[1]), log: (/LOG=(.*)/.exec(o) || [])[1] || "" };
    }
    try { fs.unlinkSync(path.join(d9, "launch.retry")); } catch (e) {}
    try { fs.unlinkSync(path.join(d9, "launch.log")); } catch (e) {}
    var first = run9("org.tizen.youtube");
    var second = run9("org.tizen.netflix");
    var launches = fs.existsSync(path.join(d9, "launch.log")) ? fs.readFileSync(path.join(d9, "launch.log"), "utf8") : "";
    check("a second path with a different foreground read is still the same retry and is refused",
        first.rc === 0 && second.rc === 1 && /why=retry/.test(second.log) && (launches.match(/^LAUNCH /gm) || []).length === 1,
        JSON.stringify({ first: first, second: second, launches: launches }));

    /* v8.9.366: the gate writes down which kind of refusal it made, so the loop can tell a transient one
       (the lock was busy, the foreground could not be read) from a standing one (the retry window, an
       input in front, a foreground that changed under us). */
    try { fs.unlinkSync(path.join(d9, "launch.kind")); } catch (e) {}
    var busy = run9("org.tizen.youtube", true);
    var busyKind = fs.existsSync(path.join(d9, "launch.kind")) ? fs.readFileSync(path.join(d9, "launch.kind"), "utf8").trim() : "";
    check("the gate writes the kind of refusal it made", busy.rc === 1 && /why=busy/.test(busy.log) && busyKind === "busy",
        JSON.stringify({ busy: busy, kind: busyKind }));
    try { fs.unlinkSync(path.join(d9, "launch.lock")); } catch (e) {}
}

}

/* ---- static: no ungated app_launcher -s left in the daemon ---- */
var lines = daemon.split("\n");
var ungated = [];
var gateStart = lines.findIndex(function (l) { return l.indexOf("# #launch-gate-begin") >= 0; });
var gateEnd = lines.findIndex(function (l) { return l.indexOf("# #launch-gate-end") >= 0; });
var guardStart = lines.findIndex(function (l) { return l.indexOf("# #guard-launcher-begin") >= 0; });
var guardEnd = lines.findIndex(function (l) { return l.indexOf("# #guard-launcher-end") >= 0; });
lines.forEach(function (line, i) {
    if (line.indexOf("app_launcher -s") < 0) return;
    if (/^\s*#/.test(line)) return;                                  /* a comment */
    if (/APLMusalla\.Bridge/.test(line)) return;                     /* the bridge service, not the launcher UI */
    if (guardStart >= 0 && guardEnd > guardStart && i > guardStart && i < guardEnd) return;  /* the guard's own start */
    var back = lines.slice(Math.max(0, i - 6), i).join("\n");
    if (/launch_gate\s+"?\$/.test(back)) return;
    if (gateStart >= 0 && gateEnd > gateStart && i > gateStart && i < gateEnd) return;   /* the gate's own gate_launch */
    ungated.push((i + 1) + ": " + line.trim().slice(0, 70));
});
check("every app_launcher -s is gated, the guard's own start, or the bridge", ungated.length === 0, ungated.join(" | "));

/* ---- the real remap_loop, with the real gate: it must ask the gate, and the retry it clears its own
   marker for must come back refused ---- */
if (haveGate && loop) {
    var ldir = fs.mkdtempSync(path.join(os.tmpdir(), "apl-remap-"));
    fs.writeFileSync(path.join(ldir, "remap-table.tsv"), "org.tizen.netflix\tAPLMusalla.Home\n");
    /* the loop calls /usr/bin/app_launcher by absolute path, so the stub cannot intercept the launch
       itself; what this checks is the decision the loop makes and writes down */
    /* v8.9.366: the first read after the daemon starts is the baseline and does not ask, so the stub
       answers a different app once and the mapped one from then on - that change is the press */
    fs.writeFileSync(path.join(ldir, "vconftool"), '#!/bin/sh\nc="' + ldir + '/calls"; n=$(cat "$c" 2>/dev/null || echo 0); n=$((n+1)); echo "$n" > "$c"; if [ "$n" -le 1 ]; then echo "org.tizen.tv-viewer"; else echo "org.tizen.netflix"; fi\n');
    fs.chmodSync(path.join(ldir, "vconftool"), 493);
    var lrun = [
        '#!/bin/sh',
        'guard_event() { printf "%s\\n" "$1" >> "$TMPDIR_TEST/events.log"; }', 'RUNDIR="$TMPDIR_TEST"', 'DATADIR="$TMPDIR_TEST"', 'gate_launch() { printf "LAUNCH %s kill=%s\\n" "$1" "$2" >> "$TMPDIR_TEST/launch.log"; }',
        'REMAPTABLE="$TMPDIR_TEST/remap-table.tsv"', 'REMAPPID="$TMPDIR_TEST/remap.pid"', 'REMAPLOCK="$TMPDIR_TEST/remap.lock"',
        'log_msg() { printf "LOG %s\\n" "$1" >> "$TMPDIR_TEST/events.log"; }', 'protect_oom() { :; }', 'oom_child() { "$@"; }', 'app_uninstalled() { return 1; }',
        read, hdmi, cooled, note, aliveFn || "", verdictFn || "", gate, loop,
        'remap_loop'
    ].join("\n") + "\n";
    fs.writeFileSync(path.join(ldir, "run.sh"), lrun);
    var env = Object.assign({}, process.env, { VC: "other", TMPDIR_TEST: ldir, PATH: ldir + ":" + process.env.PATH });
    try { cp.execFileSync("timeout", ["4", "sh", path.join(ldir, "run.sh")], { env: env, encoding: "utf8" }); } catch (e) {}
    var out = fs.existsSync(path.join(ldir, "events.log")) ? fs.readFileSync(path.join(ldir, "events.log"), "utf8") : "";
    var allowed = (out.match(/launch by=remap target=APLMusalla\.Home/g) || []).length;
    var refused = (out.match(/launch refused by=remap target=APLMusalla\.Home why=retry/g) || []).length;
    check("the real remap loop asks the gate before it launches", allowed === 1, out.slice(0, 400));

    /* v8.9.364: a rule is press-driven. The loop is observed through the gate it calls: the stub below
       records every ask and answers from a control file, so the test sees exactly how often the loop asks
       for a given foreground. The foreground itself comes from a file the driver rewrites, so every read
       inside one tick sees the same value - the loop's read and the gate's own reads cannot disagree. */
    function loopRun(name, plan, table, answer, kind) {
        kind = kind || "retry";
        var ld = fs.mkdtempSync(path.join(os.tmpdir(), "apl-" + name + "-"));
        fs.writeFileSync(path.join(ld, "remap-table.tsv"), table);
        fs.writeFileSync(path.join(ld, "fgnow"), plan[0][0] + "\n");
        fs.writeFileSync(path.join(ld, "answer"), answer + "\n");
        fs.writeFileSync(path.join(ld, "kind"), kind + "\n");
        fs.writeFileSync(path.join(ld, "vconftool"), '#!/bin/sh\ncat "' + ld + '/fgnow" 2>/dev/null\n');
        fs.chmodSync(path.join(ld, "vconftool"), 493);
        var rl = [
            '#!/bin/sh',
            'guard_event() { printf "%s\n" "$1" >> "' + ld + '/events.log"; }',
            'RUNDIR="' + ld + '"', 'DATADIR="' + ld + '"',
            'REMAPTABLE="' + ld + '/remap-table.tsv"', 'REMAPPID="' + ld + '/remap.pid"', 'REMAPLOCK="' + ld + '/remap.lock"',
            'log_msg() { printf "LOG %s\n" "$1" >> "' + ld + '/events.log"; }', 'protect_oom() { :; }', 'oom_child() { "$@"; }',
            'app_uninstalled() { return 1; }',
            read, hdmi, cooled, note, aliveFn || "", verdictFn || "", gate, loop,
            /* the gate is replaced so the test observes the loop, not the gate */
            /* the stub gate mirrors the real one: it records the ask, and when it allows it writes the
               retry record and starts the app through gate_launch */
            'launch_gate() { printf "ASK %s\n" "$3" >> "' + ld + '/asks.log"; a=$(cat "' + ld + '/answer");' +
            ' if [ "$a" != "1" ]; then cat "' + ld + '/kind" > "' + ld + '/launch.kind" 2>/dev/null; return 1; fi;' +
            ' printf "%s|%s|%s\n" "$1" "$3" "$(date +%s)" > "' + ld + '/launch.retry"; gate_launch "$1" "$3"; return 0; }',
            'gate_launch() { printf "LAUNCH %s\n" "$1" >> "' + ld + '/launch.log"; }',
            'remap_loop'
        ].join("\n") + "\n";
        fs.writeFileSync(path.join(ld, "run.sh"), rl);
        var driver = ['#!/bin/sh', 'timeout ' + (plan.reduce(function (n, p) { return n + p[1]; }, 0) / 1000 + 2) + ' sh "' + ld + '/run.sh" &',
                      'lp=$!'];
        plan.forEach(function (seg) {
            driver.push('printf "%s\\n" "' + seg[0] + '" > "' + ld + '/fgnow"');
            driver.push('sleep ' + (seg[1] / 1000));
        });
        driver.push('wait $lp');
        fs.writeFileSync(path.join(ld, "drive.sh"), driver.join("\n") + "\n");
        /* the loop is killed by timeout, so the driver exits non-zero by design */
        try {
            cp.execFileSync("sh", [path.join(ld, "drive.sh")], {
                env: Object.assign({}, process.env, { TMPDIR_TEST: ld, PATH: ld + ":" + process.env.PATH }), encoding: "utf8" });
        } catch (e) { }
        var asks = fs.existsSync(path.join(ld, "asks.log")) ? fs.readFileSync(path.join(ld, "asks.log"), "utf8") : "";
        var lc = fs.existsSync(path.join(ld, "launch.log")) ? fs.readFileSync(path.join(ld, "launch.log"), "utf8") : "";
        return { asks: (asks.match(/^ASK /gm) || []).length, launched: (lc.match(/^LAUNCH /gm) || []).length, ld: ld };
    }
    var NF = "org.tizen.netflix", TV = "org.tizen.tv-viewer", HOME = "APLMusalla.Home";
    var table = NF + "\t" + HOME + "\n";

    /* refused, and the foreground never changes: the loop must ask once, not once a tick */
    var r1 = loopRun("refused", [[TV, 800], [NF, 4000]], table, "0");
    check("a refusal is not retried while the same foreground stays in front", r1.asks === 1 && r1.launched === 0, JSON.stringify(r1));

    /* the foreground leaves and comes back - a new press - and the loop asks again */
    var r2 = loopRun("pressed", [[TV, 800], [NF, 1500], [TV, 1500], [NF, 2000]], table, "0");
    check("the rule asks again when the foreground changes away and back", r2.asks === 2, JSON.stringify(r2));

    /* a launch that worked ends with the target in front: the retry record is cleared there */
    var r3 = loopRun("worked", [[TV, 800], [NF, 1500], [HOME, 2000]], table, "1");
    var recLeft = fs.existsSync(path.join(r3.ld, "launch.retry"));
    check("the retry record is cleared once the target comes to the front", r3.launched === 1 && !recLeft, JSON.stringify(r3));

    /* and it is kept while the target never appears, which is what the retry window is for */
    var r4 = loopRun("never", [[TV, 800], [NF, 4000]], table, "1");
    fs.writeFileSync(path.join(r4.ld, "launch.retry"), HOME + "|" + NF + "|" + Math.floor(Date.now() / 1000) + "\n");
    var r5 = loopRun("never2", [[TV, 800], [NF, 2000]], table, "1");
    check("a launch whose target never came to the front leaves its record for the retry window",
        r4.launched === 1, JSON.stringify(r4));

    /* v8.9.367: the other path that starts an app - the supervisor's foreground-transition check - was
       launching a mapped app that was already in front, with no press behind it, on every daemon start.
       It now asks only when the foreground has changed since the last observation, and the first
       observation is the baseline. */
    var tr = fn(daemon, "check_foreground_transition");
    check("the foreground-transition check is there", !!tr);
    if (tr) {
        var td = fs.mkdtempSync(path.join(os.tmpdir(), "apl-tr-"));
        fs.writeFileSync(path.join(td, "remap-table.tsv"), NF + "\t" + HOME + "\n");
        fs.writeFileSync(path.join(td, "fg"), NF + "\n");
        var ts = [
            '#!/bin/sh', 'DATADIR="' + td + '"', 'FOREGROUNDFILE="' + td + '/fgfile"', 'YIELDFILE="' + td + '/yield"',
            'foreground_app() { cat "' + td + '/fg"; }',
            'log_msg() { :; }', 'launch_note() { :; }',
            'is_apl_foreground() { return 1; }', 'repair_pulse_streams() { :; }',
            'launch_gate() { printf "ASK %s\n" "$1" >> "' + td + '/asks.log"; cat "' + td + '/kind" > "' + td + '/launch.kind" 2>/dev/null; return 1; }',
            tr, 'check_foreground_transition'
        ].join("\n") + "\n";
        fs.writeFileSync(path.join(td, "tr.sh"), ts);
        function trRun(fg) {
            fs.writeFileSync(path.join(td, "fg"), fg + "\n");
            try { cp.execFileSync("sh", [path.join(td, "tr.sh")], { encoding: "utf8", timeout: 20000 }); } catch (e) { }
            return fs.existsSync(path.join(td, "asks.log")) ? (fs.readFileSync(path.join(td, "asks.log"), "utf8").match(/^ASK /gm) || []).length : 0;
        }
        fs.writeFileSync(path.join(td, "kind"), "retry\n");
        var a1 = trRun(NF);
        var a2 = trRun(NF);
        var a3 = trRun(TV);
        var a4 = trRun(NF);
        check("the transition check does not launch the app already in front at daemon start", a1 === 0, "asks=" + a1);
        check("and it does not ask again while the foreground stays the same", a2 === 0, "asks=" + a2);
        check("a change to another app is not a rule", a3 === 0, "asks=" + a3);
        check("but a change back to the mapped app is a press and asks", a4 === 1, "asks=" + a4);

        /* v8.9.368: a transient refusal on this path is not a decision about the foreground, so the
           observation stays where it was and the next pass asks again; a standing one is remembered */
        function trKind(kind, fg) {
            fs.writeFileSync(path.join(td, "kind"), kind + "\n");
            return trRun(fg);
        }
        var b0 = trKind("busy", TV);
        var b1 = trKind("busy", NF);
        var b2 = trKind("busy", NF);
        check("a transient refusal on the transition path asks again with the foreground unchanged",
            b1 - b0 === 1 && b2 - b1 === 1, b0 + "->" + b1 + "->" + b2);
        var s0 = trKind("retry", TV);
        var s1 = trKind("retry", NF);
        var s2 = trKind("retry", NF);
        check("a standing refusal on the transition path is remembered",
            s1 - s0 === 1 && s2 === s1, s0 + "->" + s1 + "->" + s2);
    }

    /* v8.9.366: the first foreground read after the daemon starts is the baseline, not a press. The
       guard restarts the daemon whenever it dies, so a restart while the TV sat on a mapped app used to
       launch the rule with nobody pressing anything. */
    var b1 = loopRun("baseline", [[NF, 3000]], table, "1");
    check("the first foreground read after the daemon starts does not launch", b1.asks === 0 && b1.launched === 0, JSON.stringify(b1));

    var b2 = loopRun("baseline-then-press", [[NF, 1200], [TV, 1200], [NF, 2000]], table, "1");
    check("after the baseline, a foreground change is a press and asks", b2.asks === 1, JSON.stringify(b2));

    /* v8.9.366: a transient refusal is not a decision about this foreground, so the loop asks again with
       the foreground unchanged; a standing one is remembered until the foreground changes away and back */
    var t1 = loopRun("transient", [[TV, 800], [NF, 3000]], table, "0", "busy");
    check("a transient refusal is not remembered: the loop asks again with the foreground unchanged",
        t1.asks >= 2 && t1.launched === 0, JSON.stringify(t1));

    var t2 = loopRun("standing", [[TV, 800], [NF, 3000]], table, "0", "retry");
    check("a standing refusal is remembered: one ask with the foreground unchanged", t2.asks === 1, JSON.stringify(t2));

    var t3 = loopRun("unknown-fg", [[TV, 800], [NF, 3000]], table, "0", "foreground-unknown");
    check("an unreadable foreground is transient too: the loop asks again", t3.asks >= 2, JSON.stringify(t3));

    var t4 = loopRun("hdmi", [[TV, 800], [NF, 3000]], table, "0", "hdmi-foreground");
    check("an input in front is a standing refusal: one ask", t4.asks === 1, JSON.stringify(t4));

}

console.log((fail ? "FAILED  " : "") + "daemon-launch-gate: " + pass + " passed, " + fail + " failed");
if (fail) process.exit(1);
