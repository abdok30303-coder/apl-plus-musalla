#!/usr/bin/env node
/*
 * ez-receiver-node.js — the camera receiver as an ordinary process, for a screen where the
 * Tizen service (bridge/service.js) never starts.
 *
 * The receiver itself is not written twice: this lifts the EZVIZ block out of
 * bridge/service.js and runs it here with the four things it borrows from the bridge (the
 * error log, the package roots, and the call that posts the card). Started by the launcher
 * through its own root exec, so the same code, the same pairing and the same signature check
 * are in force; the only difference is who owns the listening socket.
 *
 * It stops when the feature is switched off (the tick reads the settings file every 15 s),
 * when the process is killed, or when the launcher stops it.
 *
 *   node ez-receiver-node.js --service <pkg>/bridge/service.js --cfg <ezviz.json>
 *        --tokens <tokens.json> --pair-request <file> --roots <root,root> [--port 8931]
 *
 * Prints one EZ_RECV_OK line when it is listening, so the launcher can say what is running.
 */
"use strict";
var fs = require("fs"), vm = require("vm"), crypto = require("crypto"), http = require("http");
var cp = require("child_process");

function arg(name, fallback) {
    var i = process.argv.indexOf("--" + name);
    return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

var SERVICE = arg("service", "");
var CFG = arg("cfg", "/opt/usr/apps/APLMusalla/data/ezviz.json");
var TOKENS = arg("tokens", "/tmp/apl-ez-root/tokens.json");
var PAIR_REQ = arg("pair-request", "/opt/usr/apps/APLMusalla/data/ezviz-pair-request");
var ROOTS = arg("roots", "").split(",").filter(function (r) { return r; });
var PIDFILE = arg("pid", "");

if (!SERVICE || !fs.existsSync(SERVICE)) {
    console.log("EZ_RECV_NO_SERVICE " + SERVICE);
    process.exit(2);
}

var SRC = fs.readFileSync(SERVICE, "utf8");
var start = SRC.indexOf("/* ============================================================================\n   EZVIZ camera alerts");
var end = SRC.indexOf("module.exports.onStart = function () {");
if (start < 0 || end <= start) {
    console.log("EZ_RECV_NO_BLOCK");
    process.exit(3);
}

/* v8.9.337: the EZVIZ block calls rootExec, which lives in the #root-call block above it, so the
   receiver takes that block too (same reason as tests/ezviz-receiver.test.js). */
var rcA = SRC.indexOf("/* #root-call-begin"), rcB = SRC.indexOf("/* #root-call-end */");
var block = (rcA >= 0 && rcB > rcA ? SRC.slice(rcA, rcB) + "\n" : "") + SRC.slice(start, end)
    /* Matched by variable name: these paths move, and a test that silently stops redirecting
       them is a test that reads the real folder. */
    .replace(/var EZ_CFG = "[^"]+";/, 'var EZ_CFG = "' + CFG + '";')
    .replace(/var EZ_CFG_APP = "[^"]+";/, 'var EZ_CFG_APP = "' + CFG + '";')
    .replace(/var EZ_TOKENS = "[^"]+";/, 'var EZ_TOKENS = "' + TOKENS + '";')
    .replace(/var EZ_TOKENS_OLD = "[^"]+";/, 'var EZ_TOKENS_OLD = "' + TOKENS + '";')
    .replace(/var EZ_PAIR_REQ = "[^"]+";/, 'var EZ_PAIR_REQ = "' + PAIR_REQ + '";');

var ctx = {
    require: require, fs: fs, crypto: crypto, http: http, Buffer: Buffer, JSON: JSON, Date: Date,
    notificationLayoutProbe: require("../bridge/notification-layout-probe"),
    setInterval: setInterval, clearInterval: clearInterval, setTimeout: setTimeout, console: console,
    errorLog: [],
    noteBridgeError: function () { },
    packageRoots: function () { return ROOTS; },
    /* The one thing the block asks the bridge for: run this shell command. Here it runs as this
       process, which the launcher started as root, so the D-Bus call carries the right label. */
    forwardToVetro: function (method, p, body, timeout, cb) {
        var cmd = "";
        try { cmd = JSON.parse(body).cmd || ""; } catch (e) { cmd = ""; }
        if (!cmd) { cb(new Error("no command"), 0, ""); return; }
        cp.exec(cmd, { timeout: Math.min(Math.max(Number(timeout) || 20000, 1000), 60000) }, function (err, stdout, stderr) {
            cb(err || null, 200, String(stdout || "") + String(stderr || ""));
        });
    }
};
ctx.global = ctx;
vm.runInNewContext(block + "\n;this.ezTick=ezTick;this.ezStatus=ezStatus;this.ezStop=ezStop;this.ezWriteCfg=ezWriteCfg;this.ezReadCfg=ezReadCfg;", ctx);

/* One receiver, never a pile of them. His TV had dozens of these alive at once (all children of
   the launcher, 20:10 to 20:29): one held port 8931 and the rest sat there half-dead, so the
   phone kept landing on a process that never answered - which it reports as "unexpected end of
   stream". Every start stops the ones already running before it takes the port. */
function killSiblings() {
    var mine = process.pid, ppid = process.ppid, victims = [];
    try {
        fs.readdirSync("/proc").forEach(function (d) {
            if (!/^[0-9]+$/.test(d)) return;
            var pid = parseInt(d, 10);
            if (pid === mine || pid === ppid) return;
            var cmd = "";
            try { cmd = fs.readFileSync("/proc/" + d + "/cmdline", "utf8").replace(/\u0000/g, " "); } catch (e) { return; }
            if (cmd.indexOf("ez-receiver-node.js") < 0) return;
            try { process.kill(pid, "SIGTERM"); victims.push(pid); } catch (e2) {}
        });
    } catch (e3) {}
    if (victims.length) console.log("EZ_RECV_STOPPED_OLD " + victims.join(","));
    return victims;
}

function writePid() {
    if (!PIDFILE) return;
    try {
        fs.mkdirSync(PIDFILE.replace(/\/[^\/]+$/, ""), { recursive: true });
        fs.writeFileSync(PIDFILE, String(process.pid));
    } catch (e) {}
}

/* The settings file is the launcher's; if it is not there yet, wait for it rather than guessing. */
function tick() {
    try { ctx.ezTick(); } catch (e) { }
}

killSiblings();
writePid();

/* One line when the state changes, not a line every two seconds: his log had this same line
   150+ times and a weak TV pays for every write. */
var said = "";
function report(st) {
    var now = "port=" + (st.port || 0) + " listening=" + (st.listening ? 1 : 0) + (st.bindError ? " bind=" + st.bindError : "");
    if (now !== said) { said = now; console.log("EZ_RECV " + now); }
}
function boot() {
    tick();
    var st = ctx.ezStatus();
    report(st);
    return st;
}

boot();
/* A receiver that could not take the port is not a receiver: it must go, not sit there and
   swallow the phone's requests. The bind settles a moment after listen(), so watch it rather
   than reading the status once. The process it replaced may still be closing, so a busy port is
   retried twice before giving up. */
var busyTries = 0, lastBind = "";
(function settle(until) {
    var st = ctx.ezStatus();
    report(st);                                     // the bind settles a moment after listen()
    if (st.listening) return;                       // this one is the receiver
    if (st.bindError) lastBind = String(st.bindError);
    /* A busy port is not the end: the block itself moves to the next free one. Give it time to
       do that, and only give up when nothing has bound after several looks. */
    if (!st.listening && st.bindError && /EADDRINUSE|EACCES/.test(String(st.bindError))) {
        if (busyTries < 3) { busyTries++; setTimeout(function () { boot(); }, 1200); }
    }
    if (Date.now() > until && !st.listening) {
        console.log("EZ_RECV_STOP reason=" + (lastBind || st.why || "not listening"));
        process.exit(0);
    }
    setTimeout(function () { settle(until); }, 300);
})(Date.now() + 12000);

/* Two seconds, not fifteen: this process is ours, and switching the feature off must
   close the socket while the owner is still on that row. */
var timer = setInterval(function () {
    try { boot(); } catch (e) { console.log("EZ_RECV_TICK_ERR " + String(e && e.message || e)); }
}, 2000);

/* His 8.9.296 log: the abort came right after the old receivers were stopped. Calling
   process.exit() while the server and its sockets are still closing is exactly what trips
   libuv's "handle closed twice" assertion, so the stop gives the handles a moment, then exits.
   One signal is honoured; a second one is ignored instead of racing the first. */
var stopping = false;
function bye() {
    if (stopping) return;
    stopping = true;
    try { clearInterval(timer); } catch (e) { }
    try { ctx.ezStop(); } catch (e) { }
    try { if (PIDFILE && fs.readFileSync(PIDFILE, "utf8").trim() === String(process.pid)) fs.unlinkSync(PIDFILE); } catch (e2) { }
    console.log("EZ_RECV_STOP");
    setTimeout(function () { process.exit(0); }, 400);
}
process.on("SIGTERM", bye);
process.on("SIGINT", bye);
/* The tick is the loop: one bad read, one bad request, one rejected promise must be logged and
   survived, never allowed to abort the process mid-request. */
process.on("uncaughtException", function (e) { console.log("EZ_RECV_UNCAUGHT " + String(e && e.stack || e).slice(0, 400)); });
process.on("unhandledRejection", function (e) { console.log("EZ_RECV_UNHANDLED " + String(e && e.stack || e).slice(0, 400)); });
