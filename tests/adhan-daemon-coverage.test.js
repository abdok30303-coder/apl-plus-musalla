/* v8.9.361: the adhan must not depend on the launcher being in front, or even alive. The owner asked for
   proof of both cases, not for a promise. The alert path in the daemon reads the schedule file it was
   given and starts a detached worker; nothing in it asks the app anything. This test runs the real
   functions from app/background/daemon.sh with no app in sight, and fails statically if the alert path
   ever grows a dependency on the foreground, on the app being alive, or on a shell that dies with the app.
*/
"use strict";
var fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process");
var SRC = path.join(__dirname, "..", "app", "background", "daemon.sh");
var daemon = fs.readFileSync(SRC, "utf8");

var pass = 0, fail = 0;
function check(name, ok, detail) {
    if (ok) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}
function fn(text, name) {
    var i = text.indexOf(name + "() {");
    if (i < 0) return null;
    var j = text.indexOf("\n}\n", i);
    if (j < 0) return null;
    return text.slice(i, j + 3);
}

var parts = ["load_alert_cfg", "already_fired", "mark_fired", "check_schedule_file", "check_all_schedules",
             "trigger_alert_bg", "alive", "cleanup_alert_worker", "daemon_spawn"].map(function (n) {
    return { name: n, text: fn(daemon, n) };
});
var missing = parts.filter(function (p) { return !p.text; }).map(function (p) { return p.name; });
check("every function the alert path needs is in the daemon", missing.length === 0, missing.join(", "));

/* the alert path itself must not consult the foreground or the app's life */
var alertOnly = ["check_schedule_file", "check_all_schedules", "trigger_alert_bg"].map(function (n) { return fn(daemon, n) || ""; }).join("\n");
var appRefs = ["app_ui_alive", "foreground_app_read", "foreground_app(", "is_hdmi_fg", "vconftool", "APLMusalla.Home"].filter(function (w) {
    return alertOnly.indexOf(w) >= 0;
});
check("nothing in the alert path asks the app or the foreground anything", appRefs.length === 0, appRefs.join(", "));

/* the daemon has to outlive the app: a worker started in the app's own session dies with it */
var spawn = fn(daemon, "daemon_spawn") || "";
check("the daemon is started detached from the app (setsid or nohup)", /setsid sh -c/.test(spawn) || /nohup sh -c/.test(spawn), spawn.slice(0, 200));
check("and its worker is started through the same detached path", /daemon_spawn _alert_worker/.test(daemon), "trigger_alert_bg does not spawn detached");

if (missing.length === 0) {
    var dir = fs.mkdtempSync(path.join(os.tmpdir(), "apl-adhan-"));
    var now = Math.floor(Date.now() / 1000);
    fs.writeFileSync(path.join(dir, "alert-config.env"), "PRAYER_ALERTS=1\nTASK_ALERTS=1\nPAUSE_RADIO=1\nALERT_VOL=0.92\n");
    /* one prayer due now, one task due now, one in the future, one long past */
    fs.writeFileSync(path.join(dir, "prayer-schedule.tsv"),
        now + "\t" + now + "-fajr\tprayer\tfajr\n" + (now + 600) + "\t" + (now + 600) + "-dhuhr\tprayer\tdhuhr\n");
    fs.writeFileSync(path.join(dir, "tasks-schedule.tsv"),
        (now - 30) + "\t" + (now - 30) + "-task\ttask\ttask\n");
    var runner = [
        "#!/bin/sh",
        'DATADIR="$TMPDIR_TEST"',
        'ALERTCFG="$DATADIR/alert-config.env"',
        'PRAYERSCHED="$DATADIR/prayer-schedule.tsv"',
        'TASKSCHED="$DATADIR/tasks-schedule.tsv"',
        'FIREDFILE="$DATADIR/fired"',
        'LASTPRAYER="$DATADIR/last-prayer"',
        'LASTTASK="$DATADIR/last-task"',
        'ALERTLOCK="$DATADIR/alert.lock"',
        'ALERTPID="$DATADIR/alert.pid"',
        "ALERT_GRACE=120",
        'daemon_spawn() { printf "%s\\n" "$*" >> "$TMPDIR_TEST/spawn.log"; }',
        'log_msg() { printf "LOG %s\\n" "$1" >> "$TMPDIR_TEST/log.txt"; }',
        parts.filter(function (p) { return p.name !== "daemon_spawn"; }).map(function (p) { return p.text; }).join("\n"),
        "check_all_schedules",
        "echo FIRST_DONE",
        "check_all_schedules",
        "echo SECOND_DONE"
    ].join("\n") + "\n";
    fs.writeFileSync(path.join(dir, "run.sh"), runner);
    var out = cp.execFileSync("sh", [path.join(dir, "run.sh")], {
        env: Object.assign({}, process.env, { TMPDIR_TEST: dir, PATH: process.env.PATH }), encoding: "utf8" });
    var spawned = fs.existsSync(path.join(dir, "spawn.log")) ? fs.readFileSync(path.join(dir, "spawn.log"), "utf8") : "";
    var fired = fs.existsSync(path.join(dir, "fired")) ? fs.readFileSync(path.join(dir, "fired"), "utf8") : "";
    var lastp = fs.existsSync(path.join(dir, "last-prayer")) ? fs.readFileSync(path.join(dir, "last-prayer"), "utf8") : "";

    check("with no app running at all, a prayer due now starts its alert worker", /_alert_worker fajr/.test(spawned), JSON.stringify(spawned));
    check("and a task due now starts its own", /_alert_worker task/.test(spawned), JSON.stringify(spawned));
    check("the prayer is marked fired so it cannot play twice", fired.indexOf(now + "-fajr") >= 0, JSON.stringify(fired));
    check("and the last prayer stamp is written for the launcher to read", lastp.trim() === now + "-fajr", JSON.stringify(lastp));
    check("the second tick fires nothing again", (spawned.match(/_alert_worker/g) || []).length === 2, JSON.stringify(spawned));
    check("an entry ten minutes away is not fired early", spawned.indexOf("dhuhr") < 0, JSON.stringify(spawned));

    /* the app being killed is the same case as no app at all: the daemon reads the file, not the app */
    fs.writeFileSync(path.join(dir, "spawn.log"), "");
    fs.writeFileSync(path.join(dir, "fired"), "");
    var now2 = Math.floor(Date.now() / 1000);
    fs.writeFileSync(path.join(dir, "prayer-schedule.tsv"), now2 + "\t" + now2 + "-maghrib\tprayer\tmaghrib\n");
    var out2 = cp.execFileSync("sh", [path.join(dir, "run.sh")], {
        env: Object.assign({}, process.env, { TMPDIR_TEST: dir, PATH: process.env.PATH }), encoding: "utf8" });
    var spawned2 = fs.readFileSync(path.join(dir, "spawn.log"), "utf8");
    check("a schedule written before the app died still fires after it is gone", /_alert_worker maghrib/.test(spawned2), JSON.stringify(spawned2));
}

console.log((fail ? "FAILED  " : "") + "adhan-daemon-coverage: " + pass + " passed, " + fail + " failed");
if (fail) process.exit(1);
