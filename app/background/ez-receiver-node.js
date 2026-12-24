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
var CFG = arg("cfg", "/opt/usr/home/owner/apps_rw/APLMusalla/ezviz.json");
var TOKENS = arg("tokens", "/tmp/apl-ez-root/tokens.json");
var PAIR_REQ = arg("pair-request", "/opt/usr/home/owner/apps_rw/APLMusalla/ezviz-pair-request.json");
var ROOTS = arg("roots", "").split(",").filter(function (r) { return r; });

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

var block = SRC.slice(start, end)
    .replace('var EZ_CFG = "/opt/usr/home/owner/apps_rw/APLMusalla/ezviz.json";', 'var EZ_CFG = "' + CFG + '";')
    .replace('var EZ_TOKENS = "/opt/usr/home/owner/apps_rw/APLMusalla/ezviz-tokens.json";', 'var EZ_TOKENS = "' + TOKENS + '";')
    .replace('var EZ_PAIR_REQ = "/opt/usr/home/owner/apps_rw/APLMusalla/ezviz-pair-request.json";', 'var EZ_PAIR_REQ = "' + PAIR_REQ + '";');

var ctx = {
    require: require, fs: fs, crypto: crypto, http: http, Buffer: Buffer, JSON: JSON, Date: Date,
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

/* The settings file is the launcher's; if it is not there yet, wait for it rather than guessing. */
function tick() {
    try { ctx.ezTick(); } catch (e) { }
}

/* One receiver only: the launcher kills the previous one before it starts this, and the pid
   file is the second half of that contract - written here, read there, removed on the way out. */
var PIDF = "/tmp/apl-ez-root/ez-receiver.pid";
try { fs.mkdirSync("/tmp/apl-ez-root", { recursive: true }); } catch (eP) {}
try { fs.writeFileSync(PIDF, String(process.pid)); } catch (eP2) {}

tick();
/* Two seconds, not fifteen: this process is ours, and switching the feature off must
   close the socket while the owner is still on that row. */
var timer = setInterval(tick, 2000);
var st = ctx.ezStatus();
console.log("EZ_RECV_OK port=" + (st.port || 0) + " running=" + (st.running ? 1 : 0));

/* The port is already held: another receiver is alive (or the old one has not let go yet).
   This process has nothing to do - it exits instead of sitting there for hours. */
setTimeout(function () {
    var s2 = ctx.ezStatus();
    var note = String((s2.last && s2.last.note) || "");
    if (!s2.running && /EADDRINUSE|already in use|could not listen|listener error/i.test(note)) {
        console.log("EZ_RECV_GONE " + (s2.why || "") + " " + note);
        bye();
    }
}, 3000);

function bye() {
    try { clearInterval(timer); } catch (e) { }
    try { if (String(fs.readFileSync(PIDF, "utf8")).trim() === String(process.pid)) fs.unlinkSync(PIDF); } catch (eP3) { }
    try { ctx.ezStop(); } catch (e) { }
    process.exit(0);
}
process.on("SIGTERM", bye);
process.on("SIGINT", bye);
process.on("uncaughtException", function () { /* the tick is the loop; one bad read must not kill it */ });
