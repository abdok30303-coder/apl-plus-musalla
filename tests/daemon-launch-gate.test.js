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
    fs.writeFileSync(path.join(ldir, "vconftool"), '#!/bin/sh\necho "org.tizen.netflix"\n');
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
    /* the input leaves while the same app stays in front: the refusal must not become permanent */
    var ldir2 = fs.mkdtempSync(path.join(os.tmpdir(), "apl-remap2-"));
    fs.writeFileSync(path.join(ldir2, "remap-table.tsv"), "org.tizen.netflix\tAPLMusalla.Home\n");
    fs.writeFileSync(path.join(ldir2, "vconftool"),
        '#!/bin/sh\nc="$CNTDIR/count"; n=$(cat "$c" 2>/dev/null || echo 0); n=$((n+1)); echo "$n" > "$c";\n' +
        'case "$2" in *current_fullscreen_appid) echo "org.tizen.netflix" ;; *) if [ "$n" -le 4 ]; then echo "org.tizen.tv-viewer"; else echo "org.tizen.netflix"; fi ;; esac\n');
    fs.chmodSync(path.join(ldir2, "vconftool"), 493);
    var lrun2 = lrun.replace(/"\$TMPDIR_TEST/g, '"' + ldir2 + '/');
    lrun2 = lrun2.replace("RUNDIR=\"" + ldir2 + "\"", "RUNDIR=\"" + ldir2 + "\"");
    var run2 = [
        '#!/bin/sh',
        'guard_event() { printf "%s\\n" "$1" >> "' + ldir2 + '/events.log"; }',
        'RUNDIR="' + ldir2 + '"', 'DATADIR="' + ldir2 + '"', 'gate_launch() { printf "LAUNCH %s kill=%s\\n" "$1" "$2" >> "' + ldir2 + '/launch.log"; }',
        'REMAPTABLE="' + ldir2 + '/remap-table.tsv"', 'REMAPPID="' + ldir2 + '/remap.pid"', 'REMAPLOCK="' + ldir2 + '/remap.lock"',
        'log_msg() { printf "LOG %s\\n" "$1" >> "' + ldir2 + '/events.log"; }', 'protect_oom() { :; }', 'oom_child() { "$@"; }',
        'app_uninstalled() { return 1; }',
        read, hdmi, cooled, note, aliveFn || "", verdictFn || "", gate, loop,
        'remap_loop'
    ].join("\n") + "\n";
    fs.writeFileSync(path.join(ldir2, "run.sh"), run2);
    var env2 = Object.assign({}, process.env, { TMPDIR_TEST: ldir2, CNTDIR: ldir2, PATH: ldir2 + ":" + process.env.PATH });
    try { cp.execFileSync("timeout", ["6", "sh", path.join(ldir2, "run.sh")], { env: env2, encoding: "utf8" }); } catch (e) {}
    var out2 = fs.existsSync(path.join(ldir2, "events.log")) ? fs.readFileSync(path.join(ldir2, "events.log"), "utf8") : "";
    var refused2 = (out2.match(/launch refused by=remap target=APLMusalla\.Home why=hdmi-foreground/g) || []).length;
    var allowed2 = (out2.match(/launch by=remap target=APLMusalla\.Home/g) || []).length;
    check("with an input in front the loop refuses, and launches once after it leaves",
        refused2 >= 1 && allowed2 === 1, JSON.stringify({ refused: refused2, allowed: allowed2 }));

    check("and its start line counts the real rules", /rules=1/.test(out), out.slice(0, 200));
    check("and the retry it clears its own marker for comes back refused", refused >= 1, out.slice(0, 400));
}

console.log((fail ? "FAILED  " : "") + "daemon-launch-gate: " + pass + " passed, " + fail + " failed");
if (fail) process.exit(1);
