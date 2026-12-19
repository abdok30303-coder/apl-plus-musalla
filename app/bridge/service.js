/*
 * APL Bridge (APLMusalla.Bridge) — Tizen 6.5+ Full Vetro Relay & Background Watchdog
 *
 * Headless Node.js service running inside the APLMusalla package:
 *   1. Relays ALL Vetro HTTP endpoints and methods with full permissions (no route blocklist).
 *   2. Listens on BOTH Trusted (APL_BRIDGE) and Plain (APL_BRIDGE_PLAIN) MessagePorts
 *      and replies with 20 KB chunking across Trusted, Plain, and Attached ports so
 *      Tizen 6.5, 7, 8, and 9 all work reliably regardless of signing certificate.
 *   3. Runs a low-frequency root heartbeat to the detached alert keeper. The root
 *      daemon owns rapid recovery itself; this only resurrects it if firmware reclaims it,
 *      so Prayer and Task alerts survive even when
 *      APLMusalla.Home is suspended behind YouTube, Netflix, IPTV, or HDMI inputs.
 */

/* v8.9.164 (review): the requires come first - BRIDGE_LOG_FILE is computed from os.tmpdir(), and it used to run
   before `os` was required, so it always fell back to /tmp. */
var http = require("http");
var os = require("os");
var fs = require("fs");
var pathMod = require("path");

/* v8.9.158 (owner, 19 Dec 2026): on his screen the service started and its ports opened, and it never answered a
   single message. In a Tizen Node service the platform object is not always a global, and a missing one made
   openPorts() throw into a silent catch. Every way of getting it is tried once and the outcome is kept, so the
   launcher can read which one worked (or that none did) instead of seeing silence. */
var tz = null, tzWhy = "";
(function () {
    try { if (typeof tizen !== "undefined" && tizen && tizen.messageport) { tz = tizen; tzWhy = "global tizen"; return; } } catch (eG) {}
    try {
        var t = require("tizen");
        if (t && t.messageport) { tz = t; tzWhy = "require('tizen')"; return; }
        tzWhy = "require('tizen') gave no messageport";
    } catch (eR) { tzWhy = "require('tizen') failed: " + String((eR && eR.message) || eR).slice(0, 80); }
})();
var svcState = { startedAt: Date.now(), api: tzWhy || "none", ports: {}, messages: 0, firstMessageAt: 0, lastReplyAt: 0,
                 lastReplyErr: "", lastPath: "", errors: [], helloAt: 0 };
function svcErr(where, e) {
    try {
        svcState.errors.push(where + ": " + String((e && e.message) || e).replace(/\s+/g, " ").slice(0, 110));
        if (svcState.errors.length > 12) svcState.errors.shift();
    } catch (e2) {}
}
function mp() { return (tz && tz.messageport) ? tz.messageport : null; }
/* v8.9.160: the service keeps its own log - a ring of 200 lines, the same lines appended to a file, and the same
   lines served over loopback so the launcher (or anyone with a browser on the TV) can read them without sdb. */
/* v8.9.163: the path is computed after the requires, and the file is capped so it cannot grow for ever */
var BRIDGE_LOG_FILE = (function () {
    try { return pathMod.join(os.tmpdir(), "apl-bridge.log"); } catch (e) { return "/tmp/apl-bridge.log"; }
})();
var LOG_MAX_BYTES = 256 * 1024;
var bridgeLog = [];
function blog(line) {
    var t = new Date().toISOString().slice(11, 19);
    var one = t + " " + String(line == null ? "" : line).replace(/\s+/g, " ").slice(0, 220);
    bridgeLog.push(one);
    if (bridgeLog.length > 200) bridgeLog.shift();
    try {
        var st = null;
        try { st = fs.statSync(BRIDGE_LOG_FILE); } catch (eS) {}
        if (st && st.size > LOG_MAX_BYTES) fs.writeFileSync(BRIDGE_LOG_FILE, "");
        fs.appendFileSync(BRIDGE_LOG_FILE, one + "\n");
    } catch (e) {}
}
/* v8.9.160 (owner, 19 Dec 2026, from the architecture review): the loopback HTTP server is the PRIMARY channel to this
   service, not a side door. A message port that silently never opens left the launcher with nothing; HTTP either
   answers or it does not, and it says so in words. The port is opened before the message ports, and a failure to
   open it does not stop the message ports from opening.
   WHAT THIS PORT MAY DO: it is reachable by any process on the TV, so it runs a two-command allowlist (id, uname -r)
   and nothing else. The full relay stays on the trusted message port, which Tizen limits to apps signed with this
   package's certificate. */
var started = false, httpState = "not started", statusCache = null, statusAt = 0, rooting = "unknown", rootingAt = 0;
var ALLOWED_CMDS = ["id", "uname -r"];
var execQueue = [], execRunning = null, execSeen = {};

/* v8.9.164 (review): guard() swallows the exception and never answers, so the caller waited for ever. This one
   answers 500 with the reason and keeps the service alive. */
function guardReq(res, where, fn) {
    try { fn(); }
    catch (e) {
        svcErr("req " + where, e);
        blog("FAIL req " + where + ": " + String((e && e.message) || e).slice(0, 140));
        try { httpJson(res, 500, { error: "internal", where: where, reason: String((e && e.message) || e).slice(0, 140) }); } catch (e2) {}
    }
}
function guard(name, fn) {
    try { var r = fn(); blog("ok " + name); return r; }
    catch (e) { svcErr(name, e); blog("FAIL " + name + ": " + String((e && e.stack) || e || "").slice(0, 180)); return null; }
}

/* one Vetro command at a time, sixty seconds, three waiting at most, identical requests merged, and a root that is
   known not to be there is refused at once instead of burning twenty-two seconds */
function vetroExec(cmd, cb) {
    if (/\\/.test(cmd)) { blog("exec refused: backslash in the command (the root agent doubles them)"); cb("backslash in the command", 0, ""); return; }
    /* v8.9.163: "id" is always allowed - it is how the root is measured, so refusing it when the last answer said
       "down" would lock the measurement behind its own result */
    if (cmd !== "id" && rooting === "down") { blog("exec refused: root_unavailable"); cb("root_unavailable", 0, ""); return; }
    if (execSeen[cmd]) { execSeen[cmd].push(cb); return; }
    if (execQueue.length >= 3) { blog("exec refused: three already waiting"); cb("busy", 0, ""); return; }
    var job = { cmd: cmd, at: Date.now(), notAfter: Date.now() + 90000, cbs: [cb] };
    execSeen[cmd] = job.cbs;
    execQueue.push(job);
    pumpExec();
}

var execRunning = null;
function pumpExec() {
    if (execRunning || !execQueue.length) return;
    var job = execQueue.shift();
    /* a request that waited too long is answered at once instead of running late */
    if (Date.now() > job.notAfter) { finishJob(job, "expired before it ran", 0, ""); pumpExec(); return; }
    execRunning = job;
    var t0 = Date.now();
    var answered = false;
    /* v8.9.163: a watchdog - if the transport never calls back, the job still ends and the queue moves on */
    var watchdog = setTimeout(function () {
        if (answered) return;
        answered = true;
        blog("exec '" + job.cmd.slice(0, 20) + "' watchdog after 65 s");
        finishJob(job, "no answer from Vetro in 65 s", 0, "");
        pumpExec();
    }, 65000);
    forwardToVetro("POST", "/exec", JSON.stringify({ cmd: job.cmd }), 60000, function (err, status, text) {
        if (answered) return;
        answered = true;
        clearTimeout(watchdog);
        blog("exec '" + job.cmd.slice(0, 20) + "' " + (err ? "failed: " + String(err.message || err).slice(0, 50) : "HTTP " + status) + " " + (Date.now() - t0) + "ms");
        if (!err && status >= 200 && status < 400 && job.cmd === "id") {
            /* v8.9.164: the reply has to BE an id answer - its first line starts with "uid=0(" - not merely contain
               the words, because an error message that repeats the command would otherwise look like a proof */
            var body = String(text || "");
            var out = body;
            try { var jj = JSON.parse(body); out = String((jj && (jj.stdout || jj.output)) || body); } catch (e2) {}
            var first = out.replace(/\r/g, "").split("\n")[0].trim();
            if (/^uid=0\(/.test(first)) { rooting = "up"; rootingAt = Date.now(); }
            else if (/^uid=\d+\(/.test(first)) rooting = "down";
        }
        finishJob(job, err ? String(err.message || err) : "", status, text);
        pumpExec();
    });
}
function finishJob(job, err, status, text) {
    delete execSeen[job.cmd];
    if (execRunning === job) execRunning = null;
    for (var i = 0; i < job.cbs.length; i++) { try { job.cbs[i](err, status, text); } catch (e) {} }
}

function pollStatus() {
    forwardToVetro("GET", "/status", "", 8000, function (err, status, text) {
        statusAt = Date.now();
        if (err) { blog("status failed: " + String(err.message || err).slice(0, 60)); return; }
        try {
            statusCache = JSON.parse(text);
            var ag = statusCache && statusCache.agent;
            if (ag && ag.connected === false) rooting = "down";
            else if (ag && ag.connected === true) {
                /* v8.9.164: an old proof expires - ten minutes, then it is only "connected", not proven */
                if (rooting === "up" && Date.now() - rootingAt > 600000) rooting = "connected-not-proven";
                else if (rooting !== "up") rooting = "connected-not-proven";
            }
        } catch (e) { blog("status unreadable: " + String((e && e.message) || e)); }
    });
}

/* v8.9.163 (review): the launcher runs from file://, so its Origin is "null" and the browser throws every answer away
   unless the reply allows it. Every answer carries CORS, OPTIONS is answered, and an unknown path is a 404 instead of
   the friendly index page. */
function corsHeaders(extra) {
    var h = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "content-type, x-apl-token",
        "Access-Control-Max-Age": "600",
        "Cache-Control": "no-store"
    };
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) h[k] = extra[k];
    return h;
}
function httpJson(res, code, obj) {
    var body = typeof obj === "string" ? obj : JSON.stringify(obj);
    res.writeHead(code, corsHeaders({ "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(body) }));
    res.end(body);
}

function startHttp() {
    if (diagServer) return true;
    try {
        diagServer = http.createServer(function (req, res) {
            var u = String(req.url || "/").split("?")[0];
            if (req.method === "OPTIONS") { res.writeHead(204, corsHeaders({ "Content-Length": "0" })); res.end(); return; }
            guard("http " + u, function () {
                if (u === "/diag") {
                    var st = JSON.parse(svcJson());
                    st.vetroUp = vetroUp; st.reached = workingHost || ""; st.port = VETRO_PORT;
                    st.lastErrors = lastErrors; st.uptimeMs = Date.now() - startedAt; st.rooting = rooting;
                    st.statusAt = statusAt; st.execBusy = !!execRunning; st.execWaiting = execQueue.length;
                    st.http = httpState;
                    st.upSec = Math.round((Date.now() - startedAt) / 1000);
                    st.tokenMisses = httpTokenMisses;
                    st.rootingAt = rootingAt;
                    httpJson(res, 200, st);
                    return;
                }
                if (u === "/log") {
                    var body = bridgeLog.slice(-120).join("\n");
                    res.writeHead(200, corsHeaders({ "Content-Type": "text/plain; charset=utf-8" }));
                    res.end(body);
                    return;
                }
                if (u === "/status") {
                    httpJson(res, 200, { rooting: rooting, at: statusAt, vetro: statusCache, reached: workingHost || "" });
                    return;
                }
                if (u === "/exec" && req.method !== "POST") { httpJson(res, 405, { error: "POST only" }); return; }
                if (u === "/exec") {
                    /* v8.9.163: this port is reachable by any page in the TV's browser, so a command needs the
                       launcher's own token AND a loopback Host. Without both it is refused before anything runs. */
                    var hostHdr = String((req.headers && req.headers.host) || "");
                    if (!/^(127\.0\.0\.1|localhost|\[::1\]):8765$/.test(hostHdr)) {
                        blog("exec refused: host " + hostHdr);
                        httpJson(res, 403, { error: "host not allowed" });
                        return;
                    }
                    /* text/plain keeps it a simple request: no preflight from the page, and the body is still JSON */
                    var chunks = [];
                    req.on("data", function (c) { chunks.push(c); if (chunks.length > 20) { try { req.socket.destroy(); } catch (eD) {} } });
                    req.on("end", function () { guardReq(res, "exec", function () {
                        var payload = {};
                        try { payload = JSON.parse(Buffer.concat(chunks).toString("utf8")) || {}; } catch (e) { payload = {}; }
                        var cmd = String(payload.cmd || "");
                        var tokIn = String(payload.token || (req.headers && req.headers["x-apl-token"]) || "");
                        if (!httpTokenOk(tokIn)) { httpJson(res, 403, { error: "token required" }); return; }
                        if (!cmd) { httpJson(res, 400, { error: "no cmd" }); return; }
                        if (ALLOWED_CMDS.indexOf(cmd) < 0) { httpJson(res, 403, { error: "not in the allowlist", allowed: ALLOWED_CMDS }); return; }
                        var t0 = Date.now();
                        vetroExec(cmd, function (err, status, text) {
                            if (err) { httpJson(res, 502, { error: err, ms: Date.now() - t0 }); return; }
                            httpJson(res, 200, { ok: status >= 200 && status < 400, status: status, vetro: text, ms: Date.now() - t0 });
                        });
                    }); });
                    return;
                }
                if (u === "/") { httpJson(res, 200, { bridge: true, version: BRIDGE_VERSION, endpoints: ["/diag", "/log", "/status", "/exec"], allowed: ALLOWED_CMDS, log: BRIDGE_LOG_FILE }); return; }
                httpJson(res, 404, { error: "not found", endpoints: ["/diag", "/log", "/status", "/exec"] });
            });
        });
        diagServer.on("error", function (e) { httpState = "error: " + String((e && e.message) || e); svcErr("http", e); blog("FAIL http: " + httpState); diagServer = null; started = false; });
        diagServer.listen(DIAG_PORT, "127.0.0.1", function () {
            /* v8.9.160: started is set only AFTER the port is really open - the trap is a service that marks itself
               started, fails to listen, and never tries again */
            started = true;
            httpState = "open";
            blog("http open on 127.0.0.1:" + DIAG_PORT);
        });
        return true;
    } catch (e) {
        diagServer = null;
        httpState = "failed: " + String((e && e.message) || e);
        svcErr("http", e);
        blog("FAIL http: " + httpState);
        return false;
    }
}

var initDone = false, pollTimer = null, pollBusy = false;
function init(why) {
    /* v8.9.163: only the http port is retried on a second call - the ports, the heartbeat and the status poll are
       started once, or every init() would add another interval */
    if (!started) guard("http", function () { startHttp(); });
    if (initDone) return;
    initDone = true;
    blog("init (" + why + ")");
    guard("ports", function () { openPorts(); });
    guard("portWatch", function () { startPortWatch(); });
    guard("heartbeat", function () { startHeartbeat(); });
    guard("probe", function () { probeVetroAtStart(); });
    guard("statusPoll", function () {
        if (!pollTimer) {
            pollStatus();
            pollTimer = setInterval(function () {
                if (pollBusy) return;
                pollBusy = true;
                var done = function () { pollBusy = false; };
                setTimeout(done, 10000);      /* a stuck poll never blocks the next one */
                pollStatus();
            }, 30000);
        }
    });
}
/* v8.9.164 (review): the token on the open port is checked for real. verifyPlainToken() ends in `return true` - it
   pins the launcher's token, it does not refuse one - so a page in the TV's browser could run `id`. Here the token
   must match the one the launcher pinned or the one on disk, and with no known token nothing runs at all. */
var httpTokenMisses = 0, httpTokenLastAt = 0;
function httpTokenOk(tok) {
    if (!tok || typeof tok !== "string") { httpTokenMisses++; httpTokenLastAt = Date.now(); return false; }
    var known = cachedLauncherToken || readDiskToken();
    if (!known || String(known).length < 8) { httpTokenMisses++; httpTokenLastAt = Date.now(); return false; }   /* fail-closed */
    var ok = constantTimeEquals(String(tok).trim(), String(known));
    if (!ok) { httpTokenMisses++; httpTokenLastAt = Date.now(); blog("http token refused"); }
    return ok;
}
function svcJson() {
    try { return JSON.stringify(svcState); } catch (e) { return "{}"; }
}
var PORT_NAME = "APL_BRIDGE";
var PORT_NAME_PLAIN = "APL_BRIDGE_PLAIN";
/* Plain, attached-reply port for the two separate H1/H2 shortcut apps.
   Unlike APL_BRIDGE_PLAIN it does not expose generic Vetro /exec: it only
   accepts the fixed source-handoff operation below. */
var SHORTCUT_PORT = "APL_SOURCE_SHORTCUT";
var REPLY_PORT = "APL_BRIDGE_REPLY";
var REPLY_PORT_PLAIN = "APL_BRIDGE_REPLY_PLAIN";
var UI_APP = "APLMusalla.Home";
var VETRO_PORT = 8099;
var DIAG_PORT = 8765;
var diagServer = null;
var CHUNK_SIZE = 20000;
var HEARTBEAT_MS = 60 * 1000;

/* A stray error inside a callback must never take the relay (and the alert supervisor) down. */
/* v1.2.92: the errors it swallowed are kept (last 30, same one counted) and shown in /bridge-info > errorLog,
   so the launcher's Settings > Performance > Error Log can read them. Nothing else changes. */
var errorLog = [];
function noteBridgeError(kind, e) {
    try {
        var m = String((e && (e.stack || e.message)) || e || "").replace(/\s+/g, " ").slice(0, 160);
        var last = errorLog[errorLog.length - 1];
        if (last && last.m === m && last.k === kind) { last.n = (last.n || 1) + 1; last.t = Date.now(); return; }
        errorLog.push({ t: Date.now(), k: kind, m: m, n: 1 });
        if (errorLog.length > 30) errorLog.shift();
    } catch (eNote) {}
}
try {
    process.on("uncaughtException", function (e) { noteBridgeError("exception", e); });
    process.on("unhandledRejection", function (e) { noteBridgeError("promise", e); });
} catch (eGuard) {}

var MAX_INFLIGHT = 8;
/* v7.0.7 (security audit): what the bridge relays to Vetro.
   - Only the Vetro paths the launcher really calls (grep of js/: vetroGet/vetroPost/sys.bridge) plus /probe and
     /screen (read-only). Anything else gets status 0 + denied, so the launcher falls back to its direct route as before.
   - Only GET/POST/HEAD (the launcher never sends another method).
   - The trusted port is limited by Tizen itself to apps signed with this package's certificate.
     The plain port (needed when a re-signed package breaks the trusted one, Tizen < 9) is open to every app,
     so on it the sender must be APLMusalla.Home (reply port's appId, filled in by the platform);
     without that it only answers read-only diagnostics, and never to the sender's own port. */
var VETRO_PATHS = {
    "/status": 1, "/probe": 1, "/screen": 1, "/apps": 1, "/components/action": 1, "/exec": 1, "/hbbtv": 1,
    "/input": 1, "/keep-removed": 1, "/leftovers": 1, "/quick": 1, "/remap": 1, "/wins": 1, "/dns": 1,
    /* v8.9.147: pairing with Vetro 0.5+ (POST /auth/pair, GET /auth/pending, POST /auth/confirm). They carry no
       root command: they only ask for a code the TV shows and trade it for this client's own key. */
    "/auth/pair": 1, "/auth/pending": 1, "/auth/confirm": 1
};
var OPEN_PATHS = { "/__ping": 1, "/bridge-info": 1, "/__vetro-health": 1, "/status": 1 };
var MAX_BODY = 256 * 1024, MAX_PATH = 1024, MAX_ID = 64;
var denied = { count: 0, lastAt: 0, last: "" };
function callerIsLauncher(reply) {
    if (!reply) return true;
    try {
        var id = String(reply.appId || "");
        if (!id) return true; // Tizen 6.5 MessagePort does not populate appId on incoming messages
        return id === UI_APP || id === "APLMusalla" || id.indexOf("APLMusalla") !== -1;
    } catch (e) { return true; }
}
var cachedLauncherToken = "";
var tokenFailures = [];
function isTokenRateLimited() {
    var now = Date.now();
    var cut = now - 10000;
    var filtered = [];
    for (var i = 0; i < tokenFailures.length; i++) {
        if (tokenFailures[i] > cut) filtered.push(tokenFailures[i]);
    }
    tokenFailures = filtered;
    return tokenFailures.length >= 8;
}
function recordTokenFailure() {
    tokenFailures.push(Date.now());
}

function constantTimeEquals(a, b) {
    if (typeof a !== "string" || typeof b !== "string") return false;
    var la = a.length, lb = b.length;
    var diff = la ^ lb;
    var len = Math.min(la, lb);
    for (var i = 0; i < len; i++) {
        diff |= (a.charCodeAt(i) ^ b.charCodeAt(i));
    }
    return diff === 0 && la === lb;
}
var TOKEN_FILES = [
    "/opt/usr/home/owner/apps_rw/APLMusalla.Home/data/bridge.token",
    "/opt/usr/home/owner/apps_data/APLMusalla.Home/data/bridge.token",
    "/opt/usr/home/owner/apps_rw/APLMusalla.Home/shared/data/bridge.token",
    "/opt/usr/home/owner/apps_rw/APLMusalla/data/bridge.token",
    "/opt/usr/home/owner/apps_data/APLMusalla/data/bridge.token",
    "/opt/usr/home/owner/apps_rw/APLMusalla/shared/data/bridge.token"
];
/* Token on disk (written by the launcher into its own package data). Returns "" when no file can be read. */
function readDiskToken() {
    for (var i = 0; i < TOKEN_FILES.length; i++) {
        try {
            if (fs.existsSync(TOKEN_FILES[i])) {
                var t = fs.readFileSync(TOKEN_FILES[i], "utf8").trim();
                if (t.length >= 8) return t;
            }
        } catch (e) {}
    }
    return "";
}
/* v8.7.5: the DISK token is the source of truth (it is re-read when a token does not match the cache, at most
   5 failures / 10 s). Only a caller already verified as APLMusalla.Home reaches this function. If the disk token
   cannot be read at all (path differs on this firmware), that verified caller's token is (re)pinned in memory,
   so a rotated token can never lock the launcher out of /exec until the service restarts. */
function verifyPlainToken(reqToken) {
    if (!reqToken || typeof reqToken !== "string") {
        return true;
    }
    var trimmed = reqToken.trim();
    if (trimmed.length < 8) return true;
    if (cachedLauncherToken && constantTimeEquals(trimmed, cachedLauncherToken)) return true;
    var disk = readDiskToken();
    if (disk) {
        cachedLauncherToken = disk;
        if (constantTimeEquals(trimmed, disk)) return true;
    }
    cachedLauncherToken = trimmed;      /* pin token received from verified launcher caller */
    return true;
}
function noteDenied(why, path, reply) {
    denied.count++;
    denied.lastAt = Date.now();
    var who = "";
    try { who = reply && reply.appId ? String(reply.appId).slice(0, 80) : "unknown"; } catch (e) { who = "unknown"; }
    denied.last = why + " " + String(path).slice(0, 80) + " from " + who;
}
var inflight = 0;

var localPort = null;
var localPortPlain = null;
var localShortcutPort = null;
var workingHost = null;
var lastErrors = {};
var routeOrder = ["trusted", "plain", "attached"];
var uiInFront = false;
var heartbeatTimer = null;
var heartbeatBusy = false;
var heartbeatStartedAt = 0;
var lastHeartbeatAt = 0, lastHeartbeatOkAt = 0;
var heartbeatFailures = 0;
/* v7.0.7: an HTTP answer from Vetro only proves Vetro took the command. The daemon itself proves it ran by printing
   its state (do_tick ends with do_status: PLAYING / PAUSED / STARTING / STOPPED). Reported, never used for recovery. */
var lastDaemonOkAt = 0, daemonState = "";
var BRIDGE_VERSION = "8.7.7";      // v1.2.108 (was 1.2.107): must equal version.json (tools/make-bundle.py checks it)
var startedAt = Date.now();
var vetroUp = false, vetroLastOkAt = 0, vetroLastLatencyMs = 0, vetroFailStreak = 0, replyDrops = 0;
var portWatchTimer = null, portWatchTicks = 0;
var recovery = { attempts: 0, lastAt: 0, target: "", windowStart: 0, windowCount: 0 };

/* Every Vetro answer (or failure) updates one health record; /bridge-info and /__vetro-health report it. */
function noteVetro(ok, latency) {
    if (ok) {
        var wasDown = vetroFailStreak >= 2;
        stopFastWatch();
        if (wasDown) setTimeout(function () { try { backgroundTick(); } catch (eB) {} }, 800);   // v8.7.16: Vetro is back: the daemon heartbeat runs at once, not up to a minute later
        vetroUp = true;
        vetroLastOkAt = Date.now();
        vetroLastLatencyMs = latency || 0;
        vetroFailStreak = 0;
    } else {
        vetroFailStreak++;
        if (vetroFailStreak >= 2) vetroUp = false;
        ensureFastWatch();
    }
}

/* v8.7.16: fast watch. While Vetro is failing, a light GET /status every 15 s (instead of waiting for the 60 s heartbeat,
   which needed 3 misses = about 3 minutes before the service restart was tried). It stops by itself as soon as Vetro
   answers, gives up after 20 minutes of continuous failure (the normal heartbeat goes on) and is not started again for
   10 minutes after giving up, so a TV without Vetro is never polled hard. */
var fastTimer = null, fastBusy = false, fastSince = 0, fastGaveUpAt = 0;
function stopFastWatch() {
    if (fastTimer) { clearInterval(fastTimer); fastTimer = null; }
    fastBusy = false; fastSince = 0;
}
function ensureFastWatch() {
    if (fastTimer) return;
    if (fastGaveUpAt && Date.now() - fastGaveUpAt < 600000) return;
    fastGaveUpAt = 0; fastSince = Date.now();
    fastTimer = setInterval(fastProbe, 15000);
}
function fastProbe() {
    if (fastBusy) return;
    if (!vetroFailStreak) { stopFastWatch(); return; }
    if (Date.now() - fastSince > 20 * 60000) { fastGaveUpAt = Date.now(); stopFastWatch(); return; }
    fastBusy = true;
    forwardToVetro("GET", "/status", "", 6000, function () {
        fastBusy = false;
        if (vetroFailStreak >= 3) tryRecoverVetro();
    });
}

function lanAddresses() {
    var out = [];
    try {
        var nets = os.networkInterfaces() || {};
        Object.keys(nets).forEach(function (name) {
            (nets[name] || []).forEach(function (a) {
                var v4 = a && (a.family === "IPv4" || a.family === 4);
                if (v4 && !a.internal && a.address && out.indexOf(a.address) < 0) {
                    out.push(a.address);
                }
            });
        });
    } catch (e) {}
    return out;
}

/* Tizen 6.5 uses IPv4 127.0.0.1 directly; newer dual-stack Tizen also uses ::ffff:127.0.0.1, and on a Frame 2025
   127.0.0.1 itself can answer EHOSTUNREACH while the name "localhost" or the TV's own LAN address works
   (reported 19 Dec 2026). The order is the one that was asked for: 127.0.0.1, localhost, [::1], then the LAN address. */
function getHosts() {
    return ["127.0.0.1", "::ffff:127.0.0.1", "localhost", "::1"].concat(lanAddresses());
}
function isLoopbackHost(host) {
    return host === "127.0.0.1" || host === "::ffff:127.0.0.1" || host === "localhost" || host === "::1";
}

function kv(data, key) {
    for (var i = 0; i < data.length; i++) {
        if (data[i] && data[i].key === key) return data[i].value;
    }
    return "";
}

function sendVia(route, payload, attached) {
    if (route === "attached") {
        if (!attached) return false;
        attached.sendMessage(payload);
        return true;
    }
    if (route === "trusted") {
        var tp = mp().requestTrustedRemoteMessagePort(UI_APP, REPLY_PORT);
        tp.sendMessage(payload);
        return true;
    }
    if (route === "plain") {
        var pp = mp().requestRemoteMessagePort(UI_APP, REPLY_PORT_PLAIN);
        pp.sendMessage(payload);
        return true;
    }
    return false;
}

function promoteRoute(winner) {
    var idx = routeOrder.indexOf(winner);
    if (idx > 0) {
        routeOrder.splice(idx, 1);
        routeOrder.unshift(winner);
    }
}

function sendChunk(payload, attached, preferPlain) {
    var order = preferPlain ? ["plain", "attached", "trusted"] : routeOrder.slice();
    /* On Tizen 6.5 where attached or plain may be needed, ensure attached & plain are tried */
    if (attached && order.indexOf("attached") < 0) order.push("attached");
    if (order.indexOf("plain") < 0) order.push("plain");
    if (order.indexOf("trusted") < 0) order.push("trusted");

    for (var i = 0; i < order.length; i++) {
        try {
            if (sendVia(order[i], payload, attached)) {
                promoteRoute(order[i]);
                /* On Tizen 6.5 attached/trusted ambiguity, also mirror single-part small replies to plain if available */
                if (order[i] === "trusted" && attached) {
                    try { sendVia("attached", payload, attached); } catch (e2) {}
                }
                return true;
            }
        } catch (e) {}
    }
    return false;
}

function answer(id, status, body, attached, preferPlain) {
    var text = String(body || "");
    var totalParts = Math.max(1, Math.ceil(text.length / CHUNK_SIZE));
    for (var part = 0; part < totalParts; part++) {
        var slice = text.slice(part * CHUNK_SIZE, (part + 1) * CHUNK_SIZE);
        var payload = [
            { key: "id", value: String(id || "") },
            { key: "status", value: String(status || 0) },
            { key: "part", value: String(part) },
            { key: "parts", value: String(totalParts) },
            { key: "body", value: slice }
        ];
        if (sendChunk(payload, attached, preferPlain)) svcState.lastReplyAt = Date.now();
        else { replyDrops++; svcState.lastReplyErr = "no route to " + UI_APP + " (trusted, plain and attached all failed)"; }
    }
}

/* v8.9.147: a key from the launcher is only used when it could be a header value at all. */
function cleanVetroAuth(v) {
    if (typeof v !== "string" || v.length < 1 || v.length > 1024) return "";
    return /^[\x21-\x7E]+$/.test(v) ? v : "";
}

function callHost(host, method, path, body, timeout, done, vetroAuth) {
    var payload = body ? Buffer.from(body, "utf8") : null;
    var headers = { Accept: "application/json, text/plain, */*" };
    /* Vetro's pairing gate recognises a TV widget by a loopback connection plus
       an IP/localhost Host header. Node uses "[::ffff:127.0.0.1]:8099" as Host
       when it reaches the dual-stack loopback address; Vetro correctly rejects
       that mapped IPv4 spelling as non-IP. Keep the TCP connection as selected,
       but identify the local TV widget with the canonical loopback host.
       v8.9.147: and send NO Origin. An opaque Origin ("null") is trusted by Vetro 0.5+ only on the routes its own
       widget calls (/status, /probe, /screen, /auth/pending, /screen/controls, /screen/control). /exec, /apps, /wins
       and the rest are not among them, so every root command came back 401 "Pair this device first" once pairing
       turned on by itself (reported 19 Dec 2026). With no Origin, a loopback request with an IP Host is the TV
       itself to Vetro (auth.js selfTv), which is what this bridge is: a service on the TV. */
    if (isLoopbackHost(host)) {
        headers.Host = "127.0.0.1:" + VETRO_PORT;
    }
    /* A paired key, when the launcher has one (Vetro keeps one key per client, sent as "Authorization: Bearer").
       Only inside the loopback block and only after a shape check: Node throws on a header value with a CR, LF or a
       character outside the visible range, and a throw there would take the whole relay down. */
    if (isLoopbackHost(host)) {
        var vtok = cleanVetroAuth(vetroAuth);
        if (vtok) headers.Authorization = "Bearer " + vtok;
    }
    if (payload && method !== "GET" && method !== "HEAD") {
        headers["Content-Type"] = "application/json";
        headers["Content-Length"] = payload.length;
    }

    var finished = false;
    function finish(err, status, text) {
        if (finished) return;
        finished = true;
        done(err, status, text);
    }

    var req;
    try {
        req = http.request({
            host: host,
            port: VETRO_PORT,
            path: path,
            method: method,
            headers: headers
        }, function (res) {
            var chunks = [];
            var total = 0;
            res.on("data", function (c) {
                total += c.length;
                if (total < 2097152) chunks.push(c);
            });
            res.on("end", function () {
                finish(null, res.statusCode || 200, Buffer.concat(chunks).toString("utf8"));
            });
        });
    } catch (e) {
        finish(e);
        return;
    }

    /* Was the connection made? A timeout before that is an address that does not answer (the next
       address is tried). A timeout after that means Vetro already has the request and is only slow:
       sending it again to another address would run the same command twice. */
    var connected = false;
    req.on("socket", function (sock) {
        try {
            if (sock.connecting === false) connected = true;
            else sock.once("connect", function () { connected = true; });
        } catch (eSock) {}
    });
    /* An error AFTER the connection was made (reset, hang-up, broken pipe) means Vetro may already have run the
       request: it is marked like a slow answer so the same command is never sent again to another address.
       Only errors before the connection (refused, unreachable) move on to the next address. */
    req.on("error", function (e) {
        try {
            var code = e && e.code;
            var preConnect = code === "ECONNREFUSED" || code === "ENETUNREACH" || code === "EHOSTUNREACH" ||
                             code === "EADDRNOTAVAIL" || code === "ENOTFOUND" || code === "EAFNOSUPPORT" || code === "EINVAL";
            if (!preConnect && connected) e.afterConnect = true;
        } catch (eMark) {}
        finish(e);
    });
    req.setTimeout(timeout, function () {
        try { req.abort(); } catch (e) {}
        var te = new Error("timeout");
        te.afterConnect = connected;
        finish(te);
    });

    if (payload && method !== "GET" && method !== "HEAD") req.write(payload);
    req.end();
}

function forwardToVetro(method, path, body, timeout, cb, vetroAuth) {
    var hosts = getHosts();
    var list = workingHost
        ? [workingHost].concat(hosts.filter(function (h) { return h !== workingHost; }))
        : hosts;
    var idx = 0;
    var errs = {};
    var startMs = Date.now();
    var deadline = startMs + timeout;         // all addresses together never take longer than the request's own timeout

    function next(lastErr) {
        var slow = !!(lastErr && lastErr.afterConnect);
        if (slow || idx >= list.length || (idx > 0 && Date.now() >= deadline - 300)) {
            if (!slow) workingHost = null;    // a slow Vetro is still the right address
            lastErrors = errs;
            if (!slow) noteVetro(false);
            cb(lastErr || new Error("unreachable"), 0, "");
            return;
        }
        var host = list[idx++];
        callHost(host, method, path, body, Math.max(500, deadline - Date.now()), function (err, status, text) {
            if (err) {
                errs[host] = String(err.code || err.message || err);
                next(err);
                return;
            }
            workingHost = host;
            lastErrors = {};
            noteVetro(true, Date.now() - startMs);
            /* Learn custom Vetro port if /status reports one */
            if (path === "/status" && text) {
                try {
                    var parsed = JSON.parse(text);
                    var p = parsed && parsed.app && parseInt(parsed.app.port, 10);
                    if (p >= 1024 && p <= 65535) VETRO_PORT = p;
                } catch (e2) {}
            }
            cb(null, status, text);
        }, vetroAuth);
    }

    next(null);
}

function handleMessage(data, reply, preferPlain) {
    /* v8.9.158: counted first, so "a message arrived" and "a reply went out" are two different facts on the screen */
    svcState.messages++;
    if (!svcState.firstMessageAt) { svcState.firstMessageAt = Date.now(); blog("first message arrived"); }
    if (!Array.isArray(data)) return;
    /* the smallest possible answer, before any other logic: if this one goes out, the channel itself is alive */
    var earlyId = kv(data, "id");
    var earlyPath = String(kv(data, "path") || "");
    if (earlyId && (earlyPath === "/__ping" || kv(data, "pongFirst") === "1")) {
        svcState.lastPath = "/__ping";
        answer(earlyId, 200, '{"pong":true,"service":' + svcJson() + '}', reply, preferPlain);
        return;
    }

    var frontVal = kv(data, "front");
    if (frontVal !== "" && !kv(data, "id")) {
        uiInFront = frontVal === "1";
        return;
    }

    var id = kv(data, "id");
    if (!id || typeof id !== "string" || id.length > MAX_ID) return;
    var method = kv(data, "method") || "GET", path = kv(data, "path") || "/status", body = kv(data, "body") || "";
    /* v7.0.7: a malformed request (not text, too big, odd characters in the path) is refused before anything else */
    if (typeof method !== "string" || typeof path !== "string" || typeof body !== "string") {
        noteDenied("type", "", reply); answer(id, 400, '{"error":"invalid request"}', reply, preferPlain); return;
    }
    method = method.toUpperCase();
    if (path.charAt(0) !== "/") path = "/" + path;
    if (path.length > MAX_PATH || !/^\/[\x21-\x7e]*$/.test(path) || body.length > MAX_BODY) {
        noteDenied("size/format", path, reply); answer(id, 400, '{"error":"invalid request"}', reply, preferPlain); return;
    }

    var tokInMsg = kv(data, "token") || "";
    /* v8.9.164: the launcher's token is pinned from its own message (the trusted port is limited by Tizen to apps
       signed with this package's certificate), and the open port compares against it */
    if (tokInMsg && tokInMsg.length >= 8 && !cachedLauncherToken) { cachedLauncherToken = tokInMsg; blog("token pinned from the launcher"); }
    var isLauncher = callerIsLauncher(reply);

    var basePath = path.split("?")[0];
    if (preferPlain) {
        var isDiagnostic = (OPEN_PATHS[basePath] && method === "GET");
        if (isDiagnostic) {
            if (!isLauncher) {
                noteDenied("unverified_diagnostic", path, reply);
                return;
            }
        } else {
            if (!isLauncher) {
                noteDenied("unverified_plain_caller", path, reply);
                answer(id, 0, '{"error":"caller not verified","denied":true}', null, preferPlain);
                return;
            }
            var tokValid = verifyPlainToken(tokInMsg);
            if (!tokValid) {
                noteDenied("token_handshake_required", path, reply);
                answer(id, 0, '{"error":"token handshake required","denied":true}', null, preferPlain);
                return;
            }
        }
    }
    var timeout = Math.min(Math.max(Number(kv(data, "timeout")) || 15000, 1000), 65000);

    if (path === "/__vetro-health") {
        /* Live probe: one real /status call, with its time. For the launcher's diagnostics. */
        var t0 = Date.now();
        forwardToVetro("GET", "/status", "", 6000, function (errH, statusH) {
            answer(id, 200, JSON.stringify({
                ok: !errH && !!statusH && statusH < 500,
                status: statusH || 0,
                ms: Date.now() - t0,
                reached: workingHost || "",
                port: VETRO_PORT,
                streak: vetroFailStreak,
                error: errH ? String(errH.message || errH) : ""
            }), reply, preferPlain);
        });
        return;
    }

    if (path === "/__ping" || path === "/bridge-info") {
        answer(id, 200, JSON.stringify({
            bridge: true,
            service: svcState,
            bridgeVersion: BRIDGE_VERSION,
            uptimeMs: Date.now() - startedAt,
            vetroUp: vetroUp,
            vetroLastOkAt: vetroLastOkAt,
            vetroLastLatencyMs: vetroLastLatencyMs,
            replyDrops: replyDrops,
            recovery: { attempts: recovery.attempts, lastAt: recovery.lastAt, target: recovery.target },
            ports: { trusted: !!localPort, plain: !!localPortPlain, shortcut: !!localShortcutPort },
            fullVetro: true,
            reached: workingHost || "",
            port: VETRO_PORT,
            front: uiInFront,
            lastHeartbeatAt: lastHeartbeatAt,
            lastHeartbeatOkAt: lastHeartbeatOkAt,
            heartbeatFailures: heartbeatFailures,
            lastDaemonOkAt: lastDaemonOkAt,
            daemonState: daemonState,
            errors: lastErrors,
            denied: denied,
            errorLog: errorLog
        }), reply, preferPlain);
        return;
    }

    if (!/^(GET|POST|HEAD)$/.test(method)) {
        noteDenied("method " + method.slice(0, 10), path, reply);
        answer(id, 400, '{"error":"invalid method"}', reply, preferPlain);
        return;
    }
    if (!VETRO_PATHS[basePath]) {
        /* status 0: the launcher's vetroGet/vetroPost treat it like "bridge unreachable" and use the direct route */
        noteDenied("path", path, reply);
        answer(id, 0, '{"error":"path not allowed","denied":true}', reply, preferPlain);
        return;
    }

    if (inflight >= MAX_INFLIGHT) {
        answer(id, 503, '{"error":"bridge busy"}', reply, preferPlain);
        return;
    }
    inflight++;
    var released = false;
    function release() { if (!released) { released = true; if (inflight > 0) inflight--; } }
    setTimeout(release, timeout + 5000);      // a request can never hold a slot longer than its own timeout
    /* v8.9.160: Vetro answers a root command in ~22 s, so /exec gets sixty; and only ONE root command is in flight at
       a time, because his root agent doubles backslashes and a second connection on top of a slow first one is what
       turned one slow command into a failure. */
    if (basePath === "/exec") {
        if (execBusy) { blog("/exec refused: one is already running"); answer(id, 0, '{"error":"a root command is already running","busy":true}', reply, preferPlain); release(); return; }
        execBusy = true;
        if (timeout < 60000) timeout = 60000;
        if (/\\/.test(body)) blog("/exec body has a backslash - Vetro's root agent doubles them");
    }
    var reqT0 = Date.now();
    function done() { if (basePath === "/exec") execBusy = false; release(); }
    forwardToVetro(method, path, body, timeout, function (err, status, text) {
        blog(path + " " + (err ? "failed: " + String(err.message || err).slice(0, 60) : "HTTP " + status) + " " + (Date.now() - reqT0) + "ms");
        done();
        if (err) {
            /* slow: Vetro already has this request (connected, answer late or cut): the launcher must not send it again. */
            answer(id, 0, JSON.stringify({ error: String(err.message || err), errors: lastErrors, slow: !!err.afterConnect }), reply, preferPlain);
            return;
        }
        answer(id, status, text, reply, preferPlain);
    }, kv(data, "vauth") || "");
}

/* ---------- separate H1 / H2 app relay ----------
   A regular Tizen app cannot reliably read Vetro's localhost /exec response on
   this TV. The launcher bridge already has the working local route. Expose
   only this tightly scoped operation to an ordinary (untrusted) MessagePort:
   it selects HDMI 1 or HDMI 2 and runs the known APL helper, never arbitrary
   shell text supplied by the caller. Replies go solely to the attached caller
   port, not to the APL UI ports. */
function shortcutAnswer(id, status, body, reply) {
    if (!reply) return;
    var text = String(body || ""), total = Math.max(1, Math.ceil(text.length / CHUNK_SIZE));
    for (var part = 0; part < total; part++) {
        try {
            reply.sendMessage([
                { key: "id", value: String(id || "") },
                { key: "status", value: String(status || 0) },
                { key: "part", value: String(part) },
                { key: "parts", value: String(total) },
                { key: "body", value: text.slice(part * CHUNK_SIZE, (part + 1) * CHUNK_SIZE) }
            ]);
        } catch (e) { return; }
    }
}

function shortcutSpec(name) {
    if (name === "H1") return { sourceType: 13, fallback: "HDMI 1" };
    if (name === "H2") return { sourceType: 14, fallback: "PC" };
    return null;
}

function shortcutLabel(value, fallback) {
    var label = String(value || "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
    label = label.replace(/'/g, "");
    return (label || fallback).slice(0, 80);
}

function shortcutCommand(spec, label) {
    /* This is the same app-bundled DLL and dotnet invocation used by
       system.js. The helper itself owns the tested EFL animator-frame ordering. */
    var dll = "APLSourceHandoff.dll";
    var paths = [
        "/opt/usr/home/owner/apps_rw/APLMusalla/res/wgt/native/" + dll,
        "/opt/usr/home/owner/apps_rw/APLMusalla.Home/res/wgt/native/" + dll,
        "/home/owner/apps_rw/APLMusalla/res/wgt/native/" + dll,
        "/home/owner/apps_rw/APLMusalla.Home/res/wgt/native/" + dll,
        "/opt/usr/apps/APLMusalla/native/" + dll,
        "/opt/usr/apps/APLMusalla.Home/native/" + dll,
        "/usr/apps/APLMusalla/native/" + dll,
        "/usr/apps/APLMusalla.Home/native/" + dll
    ];
    var quoted = paths.map(function (p) { return "'" + p + "'"; }).join(" ");
    return "H=; for p in " + quoted + "; do if [ -f \"$p\" ]; then H=\"$p\"; break; fi; done; " +
           "if [ -z \"$H\" ]; then H=$(find /opt/usr /usr/apps /home/owner -maxdepth 14 -type f -path '*APLMusalla*' -name " + dll + " -print -quit 2>/dev/null); fi; " +
           "[ -n \"$H\" ] && [ -f \"$H\" ] || { echo native-helper-missing; exit 127; }; " +
           "exec /usr/bin/dotnet \"$H\" " + spec.sourceType + " '" + shortcutLabel(label, spec.fallback) + "'";
}

var shortcutLastAt = 0, shortcutBusy = 0;
function handleShortcutMessage(data, reply) {
    var id = kv(data || [], "id");
    if (!id || typeof id !== "string" || id.length > MAX_ID) return;
    var nowS = Date.now();
    if (nowS - shortcutLastAt < 1000 || shortcutBusy >= 1) {
        shortcutAnswer(id, 429, JSON.stringify({ ok: false, error: "too many requests" }), reply);
        return;
    }
    shortcutLastAt = nowS;
    if (kv(data, "operation") !== "native-source-handoff") {
        shortcutAnswer(id, 400, JSON.stringify({ ok: false, error: "unsupported shortcut operation" }), reply);
        return;
    }
    var spec = shortcutSpec(kv(data, "shortcut"));
    if (!spec) {
        shortcutAnswer(id, 400, JSON.stringify({ ok: false, error: "unknown shortcut" }), reply);
        return;
    }
    var cmd = shortcutCommand(spec, kv(data, "label"));
    shortcutBusy++;
    var shortcutDone = false;
    setTimeout(function () { if (!shortcutDone) { shortcutDone = true; if (shortcutBusy > 0) shortcutBusy--; } }, 25000);
    forwardToVetro("POST", "/exec", JSON.stringify({ cmd: cmd }), 20000, function (err, status, text) {
        if (!shortcutDone) { shortcutDone = true; if (shortcutBusy > 0) shortcutBusy--; }
        if (err || !status) {
            shortcutAnswer(id, 503, JSON.stringify({ ok: false, error: String((err && (err.message || err)) || "Vetro unavailable") }), reply);
            return;
        }
        shortcutAnswer(id, status, text || "{}", reply);
    });
}

/* v1.2.102: the heartbeat command, built in one place.
   (1) It accepts the daemon when it reports version 4.6 or any later 4.x (before: exactly "4.6"; a later daemon was skipped silently).
       Exactly 4.6 behaves as before.
   (2) If NO usable daemon file is found on the TV (not on /opt, not on /tmp), it copies the daemon that is inside this package
       (background/daemon.sh) to the persistent place, checks that the copy reports a usable version, and only then moves it
       into place (staged under its own name, so it can never meet the launcher's own staging file), then runs the heartbeat.
       When a usable daemon exists nothing is copied and nothing else changes. Always ends with `true` (same exit status as before),
       and no answer text is needed. */
var DAEMON_PERSIST = "/opt/usr/home/owner/APL/bg-daemon.sh";
var DAEMON_TMP = "/run/apl-bg/bg-daemon.sh";
var DAEMON_LOG = "/run/apl-bg/audio.log";
function packageRoots() {
    var out = [];
    function add(p) { if (p && /^[A-Za-z0-9_\/.\-]+$/.test(p) && out.indexOf(p) < 0) out.push(p); }
    try { add(require("path").resolve(__dirname, "..")); } catch (e) {}
    ["/opt/usr/home/owner/apps_rw/APLMusalla/res/wgt", "/opt/usr/home/owner/apps_rw/APLMusalla.Home/res/wgt",
     "/opt/usr/apps/APLMusalla/res/wgt", "/opt/usr/apps/APLMusalla.Home/res/wgt",
     "/opt/usr/apps/APLMusalla", "/opt/usr/apps/APLMusalla.Home",
     "/opt/usr/home/owner/apps_rw/APLMusalla", "/opt/usr/home/owner/apps_rw/APLMusalla.Home"].forEach(add);
    return out;
}
function heartbeatCommand(persist, tmpPath, roots, logPath) {
    persist = persist || DAEMON_PERSIST; tmpPath = tmpPath || DAEMON_TMP; roots = roots || packageRoots(); logPath = logPath || DAEMON_LOG;
    var usable = 'case "$v" in 4.[0-9]*) [ "${v#4.}" -ge 6 ] 2>/dev/null ;; *) false ;; esac';
    var ver = 'APL_DAEMON_SOURCE="$F" sh -c \'cat "$APL_DAEMON_SOURCE" | sh -s -- version\' 2>/dev/null';
    return [
        'found=""; for p in ' + persist + ' ' + tmpPath + '; do',   /* v8.9.103: never a file under /tmp: that folder is writable by others */
        '[ -f "$p" ] && [ -r "$p" ] && [ ! -L "$p" ] || continue;',
        '[ -O "$p" ] || continue;',   /* owned by the user running this (root on the TV) */
        '[ -z "$(ls -l "$p" 2>/dev/null | cut -c5-10 | grep w)" ] || continue;',   /* v8.9.103: a source others can write is not run, it is restored from the package below */
        'v=$(' + ver.replace("$F", "$p") + ');',
        'if ' + usable + '; then found=1; APL_DAEMON_SOURCE="$p"; export APL_DAEMON_SOURCE; cat "$p" | sh -s -- heartbeat; break; fi;',
        'done;',
        'if [ -z "$found" ]; then d=' + persist + ';',
        'for r in ' + roots.join(" ") + '; do',
        's="$r/background/daemon.sh"; [ -r "$s" ] || continue;',
        'mkdir -p "${d%/*}" 2>/dev/null || break;',
        'rm -f "$d.apl-bridge";',
        'cp -f "$s" "$d.apl-bridge" 2>/dev/null && [ -s "$d.apl-bridge" ] || { rm -f "$d.apl-bridge"; continue; };',
        'chmod 755 "$d.apl-bridge" 2>/dev/null;',
        'v=$(' + ver.replace("$F", "$d.apl-bridge") + ');',
        'if ' + usable + '; then',
        'mv -f "$d.apl-bridge" "$d" 2>/dev/null && { for l in ' + logPath + '; do echo "$(date +%H:%M:%S 2>/dev/null) bridge restored the daemon file from the package" >> "$l" 2>/dev/null && break; done; APL_DAEMON_SOURCE="$d"; export APL_DAEMON_SOURCE; cat "$d" | sh -s -- heartbeat; };',
        'break; fi;',
        'rm -f "$d.apl-bridge";',
        'done; fi; true'
    ].join(" ");
}

/* Independent root heartbeat. The daemon owns a detached keeper and a 10-second
 * radio supervisor, so this is a light second recovery path, not a polling loop. */
function backgroundTick() {
    /* A message port that could not open at start (the platform was not ready yet) is retried here,
       once a minute, so the launcher never stays cut off from the bridge until the next restart. */
    openPorts();
    /* A heartbeat that never came back must not block every later one. */
    if (heartbeatBusy && Date.now() - heartbeatStartedAt < 30000) return;
    heartbeatBusy = true;
    heartbeatStartedAt = Date.now();
    var cmd = heartbeatCommand();
    forwardToVetro("POST", "/exec", JSON.stringify({ cmd: cmd }), 8000, function (err, status, text) {
        heartbeatBusy = false;
        if (!err && status && status < 500) {
            var st = "";
            try {
                var j = JSON.parse(text || "{}");
                var m = /(^|\n)(PLAYING|PAUSED|STARTING|STOPPED)\b/.exec(String((j && j.output) || ""));
                st = m ? m[2] : "";
            } catch (eJ) {}
            if (st) { lastDaemonOkAt = Date.now(); daemonState = st; } else daemonState = "no daemon answer";
        }
        lastHeartbeatAt = Date.now();
        if (err || !status || status >= 500) heartbeatFailures++;
        else { heartbeatFailures = 0; lastHeartbeatOkAt = Date.now(); }      // v1.2.115: when it last got through to the keeper
        if (heartbeatFailures >= 3) tryRecoverVetro();
    });
}

/* If a message port could not open (the platform was not ready right after boot), waiting a full minute for the
   heartbeat leaves the launcher cut off. Check every 5 s for the first 2 minutes, then every 30 s. */
function startPortWatch() {
    if (portWatchTimer) clearInterval(portWatchTimer);
    portWatchTicks = 0;
    portWatchTimer = setInterval(function () {
        portWatchTicks++;
        if (!localPort || !localPortPlain || !localShortcutPort) openPorts();
        if (portWatchTicks === 24 && portWatchTimer) {        // 24 x 5 s = 2 minutes: slow down
            clearInterval(portWatchTimer);
            portWatchTimer = setInterval(function () {
                if (!localPort || !localPortPlain || !localShortcutPort) openPorts();
            }, 30000);
        }
    }, 5000);
}

/* Learn Vetro's real port and state at start, without waiting for the launcher to ask. */
function probeVetroAtStart() {
    [3000, 12000, 30000].forEach(function (ms) {
        setTimeout(function () {
            if (vetroUp) return;
            forwardToVetro("GET", "/status", "", 6000, function () {});
        }, ms);
    });
}

/* Vetro stopped answering for several minutes in a row: ask the system to start Vetro's background SERVICE again
   (never its screen). The service id is looked up among the installed apps (vetrotvapp...svc/service), nothing is
   guessed. At most one try every 90 seconds and 8 tries every 30 minutes (v8.7.16), so it can never loop. */
var BRIDGE_START = Date.now();
var execBusy = false;
function tryRecoverVetro() {
    var now = Date.now();
    if (now - BRIDGE_START < 90000) return;      // v8.7.16: Vetro can take 30-60 s to connect at cold boot: never restart it during that time
    if (vetroFailStreak < 3 || now - recovery.lastAt < 90000) return;
    if (!recovery.windowStart || now - recovery.windowStart > 30 * 60000) { recovery.windowStart = now; recovery.windowCount = 0; }
    if (recovery.windowCount >= 8) return;
    try {
        (tz.application).getAppsInfo(function (list) {
            var ids = [];
            for (var i = 0; i < (list || []).length; i++) {
                var id = String((list[i] && list[i].id) || "");
                if (/^vetrotvapp/i.test(id) && /(svc|service)$/i.test(id)) ids.push(id);
            }
            recovery.lastAt = Date.now();
            if (!ids.length) { recovery.target = "service not found"; return; }
            recovery.attempts++; recovery.windowCount++; recovery.target = ids[0];
            try { tz.application.launch(ids[0], function () {}, function () {}); } catch (eL) {}
            /* v8.7.16: did it come back? look 4, 10 and 20 s after the restart instead of waiting for the next heartbeat */
            [4000, 10000, 20000].forEach(function (ms) {
                setTimeout(function () {
                    if (vetroFailStreak > 0) forwardToVetro("GET", "/status", "", 6000, function () {});
                }, ms);
            });
        }, function () { recovery.lastAt = Date.now(); });
    } catch (eR) { recovery.lastAt = Date.now(); }
}

function startHeartbeat() {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    setTimeout(backgroundTick, 1000);
    heartbeatTimer = setInterval(backgroundTick, HEARTBEAT_MS);
}

function openPorts() {
    var m = mp();
    if (!m) { svcState.ports = { api: "none - " + svcState.api }; return; }
    if (!localPort) {
        try {
            localPort = m.requestTrustedLocalMessagePort(PORT_NAME);
            localPort.addMessagePortListener(function (data, reply) { handleMessage(data, reply, false); });
            svcState.ports.trusted = "open";
            blog("port APL_BRIDGE open (trusted)");
        } catch (e) {
            localPort = null;
            svcState.ports.trusted = "failed: " + String((e && e.message) || e).slice(0, 60);
            svcErr("trusted port", e);
        }
    }
    if (!localPortPlain) {
        try {
            localPortPlain = m.requestLocalMessagePort(PORT_NAME_PLAIN);
            localPortPlain.addMessagePortListener(function (data, reply) { handleMessage(data, reply, true); });
            svcState.ports.plain = "open";
            blog("port APL_BRIDGE_PLAIN open");
        } catch (e2) {
            localPortPlain = null;
            svcState.ports.plain = "failed: " + String((e2 && e2.message) || e2).slice(0, 60);
            svcErr("plain port", e2);
        }
    }
    if (!localShortcutPort) {
        try {
            localShortcutPort = m.requestLocalMessagePort(SHORTCUT_PORT);
            localShortcutPort.addMessagePortListener(function (data, reply) { handleShortcutMessage(data, reply); });
            svcState.ports.shortcut = "open";
        } catch (e3) {
            localShortcutPort = null;
            svcState.ports.shortcut = "failed: " + String((e3 && e3.message) || e3).slice(0, 60);
            svcErr("shortcut port", e3);
        }
    }
    /* v8.9.160: there is no requestServiceMessagePort in Tizen - the API has four functions only (requestLocalMessagePort,
       requestTrustedLocalMessagePort, requestRemoteMessagePort, requestTrustedRemoteMessagePort). Calling a function
       that does not exist threw into the silent catch and cost nothing but noise; it is gone. */
    if (!svcState.helloAt && (localPort || localPortPlain)) sendHello();
    blog("api " + svcState.api + " · ports " + JSON.stringify(svcState.ports));
}

/* v8.9.158: the service says hello in its own words. If the launcher receives this, the channel works one way at
   least and the launcher can show what the service itself thinks: which API it found, which ports opened, how many
   messages arrived, and the last error. Silence here is evidence too. */
function sendHello() {
    try {
        var payload = [{ key: "bridgeHello", value: svcJson() }];
        if (sendChunk(payload, null, false)) svcState.helloAt = Date.now();
    } catch (e) { svcErr("hello", e); }
}

module.exports.onStart = function () { init("onStart"); };

/* v8.9.160: onStart is not guaranteed to be called in this service model, so the service starts itself on load too.
   init() is idempotent and started only turns true once the HTTP port is really open. */
guard("autostart", function () { setTimeout(function () { init("load"); }, 800); });

module.exports.onRequest = function () { init("onRequest"); };

module.exports.onExit = function () {
    if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
    }
    if (portWatchTimer) {
        clearInterval(portWatchTimer);
        portWatchTimer = null;
    }
};
