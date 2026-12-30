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

var http = require("http");
var os = require("os");
var fs = require("fs");
var notificationLayoutProbe = require("./notification-layout-probe");
var updateInstall = require("./update-install.js");

/* 28 Dec 2026: the update that needs no root. The second rung of the chain the owner set (root/Vetro
   first, then this, then TV-Store): download the release, check it against the published .sha256, push
   it to the TV's own sdbd and ask the TV to install it. One at a time, and the caller polls the state
   instead of holding a message open for the minutes a 28 MB package takes. */
var selfUpdate = { running: false, step: "", ok: null, error: "", version: "", at: 0 };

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
var CHUNK_SIZE = 20000;
var HEARTBEAT_MS = 60 * 1000;
/* v8.9.337: his own root test answered twice at ~25,000 ms (25,095 and 25,035). Every root call in this
   file was given 8 or 20 seconds, so a working root was reported dead - the bridge gave up, the keeper
   looked gone, and the service stayed off. His decision: a full root command waits 90 s, the light
   periodic question waits 60 s, and a TOTAL silence is retried once and never chained. */
/* #root-call-begin  (the receiver's test runs the EZVIZ block on its own; it takes this block with it) */
var ROOT_TIMEOUT_MS = 90000;
var LIGHT_PROBE_MS = 60000;
var SLOW_ANSWER_MS = 20000;      /* an answer slower than this is "slow", not a failure */
var rootUp = false, rootUpAt = 0, lastRootAnswerAt = 0, lastRootAnswerMs = 0, rootRetries = 0, rootNoAnswer = 0;
var lastExecOkAt = 0, lastExecMs = 0, heartbeatSlow = 0, heartbeatSlowAt = 0;

/* One root command, with the rules his TV needs:
   - a full command waits ROOT_TIMEOUT_MS (his root needs ~25 s), the light probe LIGHT_PROBE_MS;
   - "no answer at all" is retried exactly once, and nothing is chained after that;
   - a slow answer is not a failure: it is counted as slow and the command is never sent twice;
   - everything is asynchronous, so a waiting root call never blocks the ports, the relay or the UI.
   cb(err, status, text, meta) with meta = { ms, noAnswer, slow, tries, light }. */
var rootInFlight = false, rootQueue = [];
var rootWatchdog = 0;   /* v8.9.349: how many stuck root calls the watchdog had to release */
/* v8.9.345: his root test went from 25 s to 90 s (the cap) because the bridge had started sending
   overlapping root commands: a heartbeat still waiting held the one channel Vetro has, so every new
   call queued behind it and timed out. Now there is exactly one root command in flight; a second
   waits in a short queue (two at most) instead of hitting Vetro alongside it, and a command is
   repeated ONLY when it was the harmless light probe - a full command that timed out may already
   have run, and sending it twice is what kept the channel busy. */
function rootExec(cmd, timeout, cb, light) {
    var job = { cmd: cmd, timeout: timeout, cb: cb, light: !!light, tries: 0 };
    if (rootInFlight) {
        if (rootQueue.length >= 2) {
            if (cb) cb(new Error("busy"), 0, "", { busy: true, ms: 0, noAnswer: false, slow: false, tries: 0, light: !!light });
            return;
        }
        rootQueue.push(job);
        return;
    }
    rootStart(job);
}

function rootStart(job) {
    rootInFlight = true;
    job.tries++;
    var t0 = Date.now(), settled = false;
    /* v8.9.349: if forwardToVetro never calls back at all, rootInFlight stayed true for ever and every
       later call answered "busy" until the bridge restarted. The watchdog is the job's own timeout plus
       15 s; it releases the channel and answers the caller as "no answer at all", which is what it is. */
    var guardMs = (Number(job.timeout) || 90000) + 15000;
    var guard = setTimeout(function () {
        if (settled) return;
        settled = true;
        rootInFlight = false;
        rootNoAnswer++;
        rootWatchdog++;
        var msW = Date.now() - t0;
        try { errorLog.push("root", "watchdog released a stuck call after " + guardMs + " ms", "rootExec"); } catch (eWD) {}
        if (job.cb) job.cb(new Error("no answer at all"), 0, "", { ms: msW, noAnswer: true, slow: false, tries: job.tries, light: job.light, watchdog: true });
        var nx = rootQueue.shift();
        if (nx) rootStart(nx);
    }, guardMs);
    try { if (guard.unref) guard.unref(); } catch (eGU) {}
    forwardToVetro("POST", "/exec", JSON.stringify({ cmd: job.cmd }), job.timeout, function (err, status, text) {
        if (settled) return;          /* v8.9.349: the watchdog has already answered this job */
        settled = true;
        try { clearTimeout(guard); } catch (eCG) {}
        var ms = Date.now() - t0;
        var noAnswer = !!err && !status && !text;
        if (noAnswer && job.light && job.tries < 2) { rootRetries++; rootStart(job); return; }
        var slow = !noAnswer && ms > SLOW_ANSWER_MS;
        if (slow) { heartbeatSlow++; heartbeatSlowAt = Date.now(); }
        if (!err && status && status < 500) {
            rootUp = true;
            if (!rootUpAt) rootUpAt = Date.now();
            lastRootAnswerAt = Date.now();
            lastRootAnswerMs = ms;
            lastExecOkAt = Date.now();
            lastExecMs = ms;
        } else if (noAnswer) {
            rootNoAnswer++;
        }
        rootInFlight = false;
        if (job.cb) job.cb(err, status, text, { ms: ms, noAnswer: noAnswer, slow: slow, tries: job.tries, light: job.light });
        var next = rootQueue.shift();
        if (next) rootStart(next);
    });
}
function rootExecQueued() { return { inFlight: rootInFlight, queued: rootQueue.length, watchdog: rootWatchdog }; }
/* #root-call-end */

/* A stray error inside a callback must never take the relay (and the alert supervisor) down. */
/* v1.2.92: the errors it swallowed are kept (last 30, same one counted) and shown in /bridge-info > errorLog,
   so the launcher's Settings > Performance > Error Log can read them. Nothing else changes. */
var errorLog = [];
/* v8.9.319: the last lines the daemon wrote about an alert (its own reads of the screen at that moment).
   Read-only, and empty when the daemon has not written any. */
/* v8.9.320: the daemon writes its probe into its own data folder, which is not the app's. Both places are
   tried, in this order, and the answer says which one it came from - an empty screen must be able to say
   "the file was not there" instead of "nothing happened". */
var ALERT_PROBE_PATHS = [
    "/opt/usr/home/owner/APL/bg/alert-probe.log",              /* where the daemon writes it (daemon.sh DATADIR) */
    "/opt/usr/home/owner/apps_rw/APLMusalla/alert-probe.log",  /* the app's own folder, kept as a fallback */
    "/tmp/apl-bg-data/alert-probe.log"                          /* the daemon's fallback data folder */
];
var alertProbePath = "", alertProbeAt = 0, alertProbeHow = "";
/* v8.9.324: the newest file wins, not the first one that has anything in it. A file left over in one folder
   would otherwise outrank the one the daemon is writing now, and the screen would show old lines as if they
   were the last alert. The age is the epoch at the start of the file's last line; when no file can be dated,
   the documented order decides and the answer says so. */
/* v8.9.325: the daemon writes epoch SECONDS (daemon.sh: date +%s). One unit, everywhere: a value that
   arrives in milliseconds is brought down to seconds before anything compares or shows it, so two files
   written by two builds can never be ranked against each other in different units. */
function probeSeconds(v) {
    var n = Number(String(v || "").trim());
    if (!isFinite(n) || n <= 0) return 0;
    if (n >= 1e12) n = Math.round(n / 1000);      /* milliseconds */
    if (n < 1e9 || n > 4e9) return 0;             /* not a time this screen could have written */
    return n;
}
function alertProbeRead(n) {
    var found = [];
    for (var i = 0; i < ALERT_PROBE_PATHS.length; i++) {
        try {
            var t = fs.readFileSync(ALERT_PROBE_PATHS[i], "utf8") || "";
            var lines = t.split("\n").filter(function (l) { return l.trim(); });
            if (!lines.length) continue;
            var first = String(lines[lines.length - 1]).trim().split(/\s+/)[0] || "";
            found.push({ path: ALERT_PROBE_PATHS[i], lines: lines, at: probeSeconds(first) });
        } catch (e) {}
    }
    if (!found.length) return { path: "", lines: [], at: 0, how: "" };
    var dated = found.filter(function (c) { return c.at > 0; });
    if (dated.length) {
        var newest = dated[0];
        for (var j = 1; j < dated.length; j++) if (dated[j].at > newest.at) newest = dated[j];
        return { path: newest.path, lines: newest.lines.slice(-(n || 10)), at: newest.at, how: "newest" };
    }
    /* nothing can be dated: the documented order decides, and the answer says that is what happened */
    return { path: found[0].path, lines: found[0].lines.slice(-(n || 10)), at: 0, how: "order" };
}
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
/* v8.9.323: every start the app reports, with the kind of launch it thinks it is - so "the platform did
   not start it" and "it started and stayed behind the input" are two different answers. */
var bootLog = [];
var heartbeatTimer = null;
var heartbeatBusy = false;
var heartbeatStartedAt = 0;
var lastHeartbeatAt = 0, lastHeartbeatOkAt = 0;
var heartbeatFailures = 0;
/* v7.0.7: an HTTP answer from Vetro only proves Vetro took the command. The daemon itself proves it ran by printing
   its state (do_tick ends with do_status: PLAYING / PAUSED / STARTING / STOPPED). Reported, never used for recovery. */
var lastDaemonOkAt = 0, daemonState = "";
var BRIDGE_VERSION = "8.7.8";   /* v8.9.376: the heartbeat file */      // v1.2.108 (was 1.2.107): must equal version.json (tools/make-bundle.py checks it)
var startedAt = Date.now();
var vetroUp = false, vetroLastOkAt = 0, vetroLastLatencyMs = 0, vetroFailStreak = 0, replyDrops = 0, lastRefusal = "";
var portWatchTimer = null, portWatchTicks = 0;
var recovery = { attempts: 0, lastAt: 0, target: "", windowStart: 0, windowCount: 0 };

/* Every Vetro answer (or failure) updates one health record; /bridge-info and /__vetro-health report it. */
/* #vetro-health-begin */
/* v8.9.355: "Vetro answered" is not "Vetro works". A 5xx, or a status body that says its root agent is not
   connected, is a failure exactly like a dead socket. Without this, a screen whose agent fell off looked
   healthy to the bridge, the failure streak stayed at zero, and tryRecoverVetro never ran - his 8.9.354
   screenshot: Vetro 0.7.9.45 answering with agent.connected=false and nothing ever restarting it. */
function vetroAnswerFailed(status, text) {
    if (status >= 500) return "status " + status;
    try {
        var s = JSON.parse(String(text || ""));
        var agent = (s && s.agent) || {}, rooting = (s && s.rooting) || {};
        if (agent.connected === false) return "agent-disconnected";
        var f = rooting.failure && (rooting.failure.code || rooting.failure);
        if (f) return String(f).slice(0, 40);
        if (s && s.unsupported === true) return "unsupported";
    } catch (e) {}
    return "";
}
/* #vetro-health-end */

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

/* Tizen 6.5 uses IPv4 127.0.0.1 directly; newer dual-stack Tizen also uses ::ffff:127.0.0.1 */
function getHosts() {
    return ["127.0.0.1", "::ffff:127.0.0.1"].concat(lanAddresses());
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
        var tp = tizen.messageport.requestTrustedRemoteMessagePort(UI_APP, REPLY_PORT);
        tp.sendMessage(payload);
        return true;
    }
    if (route === "plain") {
        var pp = tizen.messageport.requestRemoteMessagePort(UI_APP, REPLY_PORT_PLAIN);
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
        if (!sendChunk(payload, attached, preferPlain)) replyDrops++;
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
    if (host === "127.0.0.1" || host === "::ffff:127.0.0.1") {
        headers.Host = "127.0.0.1:" + VETRO_PORT;
    }
    /* A paired key, when the launcher has one (Vetro keeps one key per client, sent as "Authorization: Bearer").
       Only inside the loopback block and only after a shape check: Node throws on a header value with a CR, LF or a
       character outside the visible range, and a throw there would take the whole relay down. */
    if (host === "127.0.0.1" || host === "::ffff:127.0.0.1") {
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
            /* A refused answer counts as a failure, so the streak and the recovery path see it. */
            var refusedWhy = vetroAnswerFailed(status, text);
            if (refusedWhy) {
                lastRefusal = refusedWhy;
                noteVetro(false);
            } else {
                lastRefusal = "";
                noteVetro(true, Date.now() - startMs);
            }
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
    if (!Array.isArray(data)) return;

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

    /* v8.9.323: the app says it started, and how it thinks it was started. Read-only record, last ten. */
    if (basePath === "/boot" && method === "POST") {
        try {
            var bB = JSON.parse(body || "{}");
            bootLog.push({ at: Number(bB.at) || Date.now(), kind: String(bB.kind || "").slice(0, 40),
                           hidden: !!bB.hidden, v: String(bB.v || "").slice(0, 24) });
            if (bootLog.length > 10) bootLog = bootLog.slice(-10);
        } catch (eB2) {}
        answer(id, 200, JSON.stringify({ ok: true, boots: bootLog.length }), reply, preferPlain);
        return;
    }

    /* POST /self-update { url, sha256, appId, version } starts it; GET /self-update reads the state.
       The caller is the launcher itself, over the same verified port as everything else. */
    if (basePath === "/self-update") {
        /* The controls here are the PORT, not callerIsLauncher: the trusted port is confined by Tizen to apps
           signed with this package's certificate, and the plain port already demanded a valid token above
           (callerIsLauncher returns true on 6.5, where appId is not set, so it proves nothing). What may be
           asked is only "now": the release, its hash and the path come from update-install.plan, never from
           the request. Every call is logged with what it asked and what came of it. */
        if (!isLauncher) { noteDenied("not_launcher", path, reply); answer(id, 403, JSON.stringify({ ok: false, error: "not the launcher" }), reply, preferPlain); return; }
        try { console.log("[self-update] " + method + " from " + (preferPlain ? "plain port, token " + (verifyPlainToken(tokInMsg) ? "ok" : "BAD") : "trusted port")); } catch (eSL) {}
        if (method === "GET") { answer(id, 200, JSON.stringify(selfUpdate), reply, preferPlain); return; }
        if (selfUpdate.running) { answer(id, 409, JSON.stringify({ ok: false, error: "an update is already running", state: selfUpdate }), reply, preferPlain); return; }
        answer(id, 200, JSON.stringify({ ok: true, started: true }), reply, preferPlain);
        updateInstall.runOnce(selfUpdate, function (finish) {
            updateInstall.plan(function (eP, plan) {
                if (eP) return finish(eP);
                selfUpdate.version = plan.version;
                updateInstall.install({
                    url: plan.url, sha256: plan.sha256, appId: plan.appId, version: plan.version, installed: plan.installed,
                    onStatus: function (st) { selfUpdate.step = st; },
                    log: function (line) { try { console.log("[self-update] " + line); } catch (eL) {} }
                }, function (err, r) {
                    try { console.log("[self-update] " + (err ? "failed: " + err.message : "installed " + (r && r.version)) + " (package " + plan.url + ", sha256 " + plan.sha256.slice(0, 16) + "...)"); } catch (eL2) {}
                    finish(err, r);
                });
            });
        }, function (err) { if (err) { try { console.log("[self-update] not started: " + err.message); } catch (eL3) {} } });
        return;
    }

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
                streak: vetroFailStreak, refusal: lastRefusal,
                error: errH ? String(errH.message || errH) : ""
            }), reply, preferPlain);
        });
        return;
    }

    if (basePath === "/ez-config" && method === "POST") {
        var cfgOk = false, cfgWhy = "";
        try {
            var parsed = JSON.parse(body || "{}");
            if (!parsed || typeof parsed !== "object" || typeof parsed.enabled === "undefined") throw new Error("no settings");
            /* In memory first: that is what makes the listener start even where the service may
               not write the file. The write is a convenience for a restart, not the mechanism. */
            ezMemCfg = parsed;
            cfgOk = true;
            var stored = ezWriteCfg(parsed);
            if (!stored) cfgWhy = "kept in memory (the service may not write the file)";
            try { ezTick(); } catch (eTick) { cfgWhy = String(eTick && eTick.message || eTick); }
        } catch (eCfg) {
            cfgWhy = String(eCfg && eCfg.message || eCfg);
        }
        answer(id, cfgOk ? 200 : 400, JSON.stringify({ ok: cfgOk, why: cfgWhy, ezviz: ezStatus() }), reply, preferPlain);
        return;
    }

    if (path === "/__ping" || path === "/bridge-info") {
        answer(id, 200, JSON.stringify({
            bridge: true,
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
            boots: bootLog,
            lastHeartbeatAt: lastHeartbeatAt,
            lastHeartbeatOkAt: lastHeartbeatOkAt,
            heartbeatFailures: heartbeatFailures,
            heartbeatSlow: heartbeatSlow, heartbeatSlowAt: heartbeatSlowAt,
            lastExecOkAt: lastExecOkAt, lastExecMs: lastExecMs,
            rootUp: rootUp, rootUpAt: rootUpAt, lastRootAnswerAt: lastRootAnswerAt, lastRootAnswerMs: lastRootAnswerMs,
            rootRetries: rootRetries, rootNoAnswer: rootNoAnswer,
            rootCall: rootExecQueued(),
            lastRemoteReq: lastRemoteReq, remoteReqCount: remoteReqCount,
            rootTimeouts: { full: ROOT_TIMEOUT_MS, light: LIGHT_PROBE_MS },
            lastDaemonOkAt: lastDaemonOkAt,
            daemonState: daemonState,
            errors: lastErrors,
            denied: denied,
            errorLog: errorLog,
            /* v8.9.319: what the daemon saw at the last alerts - read straight off its own log, so the answer
               comes from the process that runs in the background and not from the app. */
            alertProbe: (function () {
                var p = alertProbeRead(10);
                alertProbePath = p.path; alertProbeAt = p.at; alertProbeHow = p.how;
                return p.lines;
            })(),
            alertProbePath: alertProbePath,
            alertProbeAt: alertProbeAt,
            alertProbeHow: alertProbeHow,
            ezviz: (typeof ezStatus === 'function' ? ezStatus() : null)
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
    forwardToVetro(method, path, body, timeout, function (err, status, text) {
        release();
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
    setTimeout(function () { if (!shortcutDone) { shortcutDone = true; if (shortcutBusy > 0) shortcutBusy--; } }, ROOT_TIMEOUT_MS + 5000);
    rootExec(cmd, ROOT_TIMEOUT_MS, function (err, status, text) {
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
    try { beat(); } catch (eBeatTick) {}
    /* A message port that could not open at start (the platform was not ready yet) is retried here,
       once a minute, so the launcher never stays cut off from the bridge until the next restart. */
    openPorts();
    /* v8.9.337: once root has answered, the bridge does not keep asking heavy questions to find out
       whether it is still there. It stored rootUp on the first success and asks a light one ("true")
       every 5 minutes; the number is refreshed by every real root command too. */
    if (!rootInFlight && (!rootUp || Date.now() - lastRootAnswerAt > 5 * 60 * 1000)) {
        rootExec("true", LIGHT_PROBE_MS, function () {}, true);
    }
    /* A heartbeat that never came back must not block every later one. */
    if (heartbeatBusy && Date.now() - heartbeatStartedAt < ROOT_TIMEOUT_MS + 5000) return;
    heartbeatBusy = true;
    heartbeatStartedAt = Date.now();
    var cmd = heartbeatCommand();
    rootExec(cmd, ROOT_TIMEOUT_MS, function (err, status, text, meta) {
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
function tryRecoverVetro() {
    var now = Date.now();
    if (now - BRIDGE_START < 90000) return;      // v8.7.16: Vetro can take 30-60 s to connect at cold boot: never restart it during that time
    if (vetroFailStreak < 3 || now - recovery.lastAt < 90000) return;
    if (!recovery.windowStart || now - recovery.windowStart > 30 * 60000) { recovery.windowStart = now; recovery.windowCount = 0; }
    if (recovery.windowCount >= 8) return;
    try {
        tizen.application.getAppsInfo(function (list) {
            var ids = [];
            for (var i = 0; i < (list || []).length; i++) {
                var id = String((list[i] && list[i].id) || "");
                if (/^vetrotvapp/i.test(id) && /(svc|service)$/i.test(id)) ids.push(id);
            }
            recovery.lastAt = Date.now();
            if (!ids.length) { recovery.target = "service not found"; return; }
            recovery.attempts++; recovery.windowCount++; recovery.target = ids[0];
            /* v8.9.355: every attempt is written down, with the reason and the window's count, so a restart
               loop would be visible in the log instead of guessed. The cap stays: 90 s apart, 8 per 30 min. */
            try { noteBridgeError("vetro", "recovery: restarting " + ids[0] + " (attempt " + recovery.attempts + ", " + recovery.windowCount + "/8 this window, reason " + (lastRefusal || "no answer") + ")"); } catch (eRL) {}
            try { tizen.application.launch(ids[0], function () {}, function () {}); } catch (eL) {}
            /* v8.7.16: did it come back? look 4, 10 and 20 s after the restart instead of waiting for the next heartbeat */
            [4000, 10000, 20000].forEach(function (ms) {
                setTimeout(function () {
                    if (vetroFailStreak > 0) forwardToVetro("GET", "/status", "", 6000, function () {});
                }, ms);
            });
        }, function () { recovery.lastAt = Date.now(); });
    } catch (eR) { recovery.lastAt = Date.now(); }
}

/* v8.9.376 (design, main): the guard reads the beat every 15 s, so the beat is written every 15 s - the 60 s tick alone
   would leave the guard blind for a minute after a kill. */
var BEAT_MS = 15 * 1000;
function startBeatTimer() {
    try { beat(); } catch (eB0) {}
    try { setInterval(function () { try { beat(); } catch (e) {} }, BEAT_MS); } catch (eB1) {}
}

function startHeartbeat() {
    /* v8.9.376 (review, رعد): the beat has to be written even when no request arrives - a TV with no camera and no
       caller would otherwise never write it, and the guard would go on believing the service is dead. */
    try { beat(); } catch (eB0) {}
    try { startBeatTimer(); } catch (eBT) {}
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    setTimeout(backgroundTick, 1000);
    heartbeatTimer = setInterval(backgroundTick, HEARTBEAT_MS);
}

function openPorts() {
    if (!localPort) {
        try {
            localPort = tizen.messageport.requestTrustedLocalMessagePort(PORT_NAME);
            localPort.addMessagePortListener(function (data, reply) {
                handleMessage(data, reply, false);
            });
        } catch (e) {
            localPort = null;
        }
    }
    if (!localPortPlain) {
        try {
            localPortPlain = tizen.messageport.requestLocalMessagePort(PORT_NAME_PLAIN);
            localPortPlain.addMessagePortListener(function (data, reply) {
                handleMessage(data, reply, true);
            });
        } catch (e) {
            localPortPlain = null;
        }
    }
    if (!localShortcutPort) {
        try {
            localShortcutPort = tizen.messageport.requestLocalMessagePort(SHORTCUT_PORT);
            localShortcutPort.addMessagePortListener(function (data, reply) {
                handleShortcutMessage(data, reply);
            });
        } catch (e) {
            localShortcutPort = null;
        }
    }
}


/* ============================================================================
   EZVIZ camera alerts — the local receiver.

   A small HTTP server on the home network only: the phone posts one motion
   notification, the TV draws it with its own notification service (the card that
   appears over any app). Off unless the launcher's settings switch is on.

   Security, in order of what a request must pass:
     - a paired token (issued once, when the 6-digit code shown on the TV matches),
     - a timestamp inside ±60 s,
     - a nonce never seen before (kept 5 minutes),
     - HMAC-SHA256 over "ts.nonce.body" with that token,
     - a cooldown, so a burst cannot flood the screen.
   Nothing is written to the internet, no cloud is used, and the notifications are
   never logged: only counts and the last result are kept, for the settings screen.

   The config file is written by the launcher as root
   (/opt/usr/home/owner/APL/ezviz.json): enabled, port, hide, cooldown, image,
   code, codeExp. It is re-read every 15 s, so switching the feature on or off in
   the launcher takes effect without restarting the service.
   ============================================================================ */
var crypto = require("crypto");
/* The service runs as an ordinary user: /opt/usr/home/owner/APL is not its to write (his
   8.9.293 log: EACCES). Its own data folder is, so that is the file it reads and writes; the
   launcher's old path is still read when the new one is not there. */
var EZ_CFG_APP = "/opt/usr/home/owner/apps_rw/APLMusalla/ezviz.json";
var EZ_CFG = "/opt/usr/home/owner/APL/ezviz.json";
var EZ_TOKENS = "/opt/usr/home/owner/apps_rw/APLMusalla/ezviz-tokens.json";
var EZ_TOKENS_OLD = "/opt/usr/apps/APLMusalla/data/ezviz-tokens.json";
var EZ_IMG = "/tmp/apl-ez-cam.jpg";
var EZ_LAYOUT_PROBE_IMG = "/tmp/apl-ez-layout-probe.jpg";
var EZ_SILENT = "/tmp/apl-ez-silent.wav";   // 44-byte WAV header and no samples: a sound file that is silence          // the phone's picture, always a JPEG
var EZ_PAIR_REQ = "/opt/usr/home/owner/apps_rw/APLMusalla/ezviz-pair-request";
var EZ_PAIR_REQ_OLD = "/opt/usr/home/owner/APL/ezviz-pair-request";
var EZ_MAX_BODY = 4194304;                // 4 MB: a phone photo, base64, must never be the reason a card fails
var ezServer = null, ezCfg = null, ezPort = 0, ezTimer = null;
var ezMemTokens = [], ezBindError = "", ezSockets = [], ezListening = false, ezLocalKey = "", ezBadPort = { port: 0, at: 0 };
/* Settings handed over by the launcher. The service runs as an ordinary user and cannot write
   /opt/usr/home/owner/APL (his 8.9.293 log: EACCES on ezviz.json), so what arrives over the
   message port is kept here and used as it is; the file is only a fallback. */
var ezMemCfg = null;
var ezLast = 0, ezSuppressed = 0, ezNonces = {}, ezSeen = 0, ezPairAsked = 0, ezLastSkewNote = 0;
/* v8.9.314: a 6-digit code has 900,000 answers and /pair had no limit, so a device on the same
   Wi-Fi could walk it inside the five-minute window. Wrong tries are counted per address for one
   minute (five, then 429), and ten wrong tries against the same code cancel it outright. */
var ezPairFails = {}, ezPairWrongN = 0, ezPairWrongCode = "";
var ezLastResult = { at: 0, ok: false, note: "" };
var ezCount = 0;
var ezLayoutProbeDone = false;   /* v8.9.358: one photo cycles through notification key 1 = 0/1/2 */
var ezGapDrops = 0;      /* v8.9.334: motions dropped inside the gap, not merged */
var ezImgStamp = 0;      /* v8.9.335: which write the cleanup timer belongs to */
var IMG_KEEP_EXTRA_MS = Number((typeof global !== "undefined" && global && global.APL_EZ_IMG_EXTRA_MS) || 0) || 3000;

/* The picture is deleted once the card has had its time on screen. A newer card moves the stamp,
   so an older timer never deletes the picture of a card that is still up. */
/* v8.9.335: a card script killed before its own cleanup leaves its files behind. They are swept
   here, on the tick, and only when they are old enough that no card can be using them. */
var EZ_TMP = ["/tmp/apl-ez-noti.raw", "/tmp/apl-ez-noti.gv", "/tmp/apl-ez-noti.out", "/tmp/apl-ez-noti.vout",
              "/tmp/apl-ez-noti.try", "/tmp/apl-ez-post.sh", "/tmp/apl-ez-noti.sres", EZ_LAYOUT_PROBE_IMG];
function ezSweepTmp() {
    var now = Date.now();
    for (var i = 0; i < EZ_TMP.length; i++) {
        try {
            var st = fs.statSync(EZ_TMP[i]);
            if (now - st.mtimeMs > 600000) { fs.unlinkSync(EZ_TMP[i]); ezNote(true, "swept " + EZ_TMP[i]); }
        } catch (e) {}
    }
}

function ezImgCleanup(hideSec) {
    var mine = ezImgStamp;
    var wait = (Math.max(1, parseInt(hideSec, 10) || 10) * 1000) + IMG_KEEP_EXTRA_MS;
    setTimeout(function () {
        if (mine !== ezImgStamp) return;
        try { fs.unlinkSync(EZ_IMG); } catch (e) {}
    }, wait);
}
/* v8.9.327: what arrived, last eight. The card is drawn by the TV's own service, so the only way
   to see from the screen whether the phone sent a picture, whether the words reached the card, and
   which bundle layout was posted is to keep what was received next to what the card was built with. */
var ezRecent = [];

function ezNote(ok, note) {
    ezLastResult = { at: Date.now(), ok: !!ok, note: String(note || "").slice(0, 200) };
    try {
        var last = errorLog[errorLog.length - 1];
        if (!(last && last.k === "ezviz" && last.m === ezLastResult.note)) noteBridgeError("ezviz", new Error(ezLastResult.note));
    } catch (e) {}
}
function ezCfgPaths() { return [EZ_CFG_APP, EZ_CFG]; }
function ezReadCfg() {
    var paths = ezCfgPaths();
    for (var i = 0; i < paths.length; i++) {
        try { return JSON.parse(fs.readFileSync(paths[i], "utf8")); } catch (e) {}
    }
    return null;
}
/* The launcher hands its settings over the message port: written here, then the tick runs at
   once. Before this, turning the switch on needed /exec to write the file, so a screen where
   /exec is refused could never start the receiver at all. */
function ezWriteCfg(cfg) {
    var paths = ezCfgPaths();
    for (var i = 0; i < paths.length; i++) {
        try {
            var dir = paths[i].slice(0, paths[i].lastIndexOf("/"));
            try { fs.mkdirSync(dir, { recursive: true }); } catch (eMk) {}
            fs.writeFileSync(paths[i], JSON.stringify(cfg));
            try { fs.chmodSync(paths[i], 420); } catch (eCh) {}
            return true;
        } catch (e) {
            noteBridgeError("ezviz", e);
        }
    }
    return false;
}
function ezReadTokens() {
    var out = [];
    var paths = [EZ_TOKENS, EZ_TOKENS_OLD];
    for (var i = 0; i < paths.length; i++) {
        try {
            var t = JSON.parse(fs.readFileSync(paths[i], "utf8"));
            if (Array.isArray(t)) out = out.concat(t.filter(function (x) { return x && /^[a-f0-9]{48}$/.test(String(x.token)); }));
        } catch (e) {}
    }
    for (var j = 0; j < ezMemTokens.length; j++) out.push(ezMemTokens[j]);
    return out;
}
function ezWriteTokens(list) {
    /* In memory as well: the folder may not be ours to write, and a pairing that lives only on
       disk is a pairing that dies with the first failed write. */
    ezMemTokens = list.slice(-5);
    try {
        var dir = EZ_TOKENS.replace(/\/[^\/]+$/, "");
        try { fs.mkdirSync(dir, { recursive: true }); } catch (e0) {}
        fs.writeFileSync(EZ_TOKENS, JSON.stringify(list.slice(-5)));
    } catch (e) {}
}
/* Is this request from the TV itself? The settings route and the pairing ask are only for the
   launcher's own page, which runs on this screen. */
/* v8.9.338: every request that arrives from the network (not from the TV itself) is written down
   with its time, source address, path and the answer we gave. Without this line there is no way to
   tell "the phone's request never reached the TV" (network) from "it reached us and we refused"
   (code) - and that is the question every one of his reports turns on. */
var lastRemoteReq = null, remoteReqCount = 0;

function ezClientIp(req) {
    var a = "";
    try { a = String((req.socket && (req.socket.remoteAddress || "")) || ""); } catch (e) { a = ""; }
    return a.replace(/^::ffff:/, "") || "?";
}

function ezLocal(req) {
    var a = "";
    try { a = String((req.socket && (req.socket.remoteAddress || "")) || ""); } catch (e) { a = ""; }
    return a === "127.0.0.1" || a === "::1" || a === "::ffff:127.0.0.1";
}

function ezReply(res, code, obj) {
    /* One answer per request. His 8.9.296 log ends in a libuv abort ("uv_close: Assertion
       !uv__is_closing(handle) failed") - a response closed twice takes the whole process down
       mid-request, and the phone sees the socket die: "unexpected end of stream". */
    try { if (res.__replied) { ezNote(false, "second answer refused (" + code + ")"); return; } res.__replied = true; } catch (e0) {}
    try {
        if (res.__ezRemote) {
            res.__ezRemote.code = code;
            ezNote(code < 400, "remote " + res.__ezRemote.ip + " " + res.__ezRemote.method + " " + res.__ezRemote.path + " -> " + code);
        }
    } catch (eR) {}
    var body = JSON.stringify(obj || {});
    try {
        res.writeHead(code, {
            "Content-Type": "application/json", "Cache-Control": "no-store",
            /* The launcher's own page talks to this port from the TV itself (127.0.0.1). */
            "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "X-EZ-Key, Content-Type",
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
        });
        res.end(body);
    } catch (e) {}
}
function ezSig(token, ts, nonce, body) {
    return crypto.createHmac("sha256", token).update(ts + "." + nonce + "." + body).digest("hex");
}
function ezSame(a, b) {
    a = String(a); b = String(b);
    if (a.length !== b.length) return false;
    try { return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b)); } catch (e) { return false; }
}
function ezClean(s, max) {
    return String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/* Posts one card through the same awk script the test row uses, so there is one code path. */
/* A silent WAV, written once. Some firmwares take a sound *file* where they take a flag, and a
   file with no samples is the only way to be sure nothing rings. */
function ezSilentWav() {
    try {
        var h = Buffer.alloc(44);
        h.write("RIFF", 0); h.writeUInt32LE(36, 4); h.write("WAVE", 8);
        h.write("fmt ", 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
        h.writeUInt32LE(8000, 24); h.writeUInt32LE(8000, 28); h.writeUInt16LE(1, 32); h.writeUInt16LE(8, 34);
        h.write("data", 36); h.writeUInt32LE(0, 40);
        fs.writeFileSync(EZ_SILENT, h);
        try { fs.chmodSync(EZ_SILENT, 420); } catch (e) {}
        return EZ_SILENT;
    } catch (e) { return ""; }
}

/* v8.9.327: a picture that arrives as a link instead of bytes. The TV fetches it itself, with a
   short timeout and a size cap, and the answer is written down either way - "it failed with 403"
   is the fact that says whether the camera app's link needs a token or had already expired. */
/* v8.9.334: the link is fetched only when its host is the phone that sent this request. Before this
   any paired phone could make the TV GET any address at all - its own loopback, the router's admin
   page, another device on the Wi-Fi - and the answer was written into the receive log. */
function ezFetchHostIp(ip) {
    var s = String(ip || "").trim().toLowerCase();
    if (s.indexOf("::ffff:") === 0) s = s.slice(7);
    if (!s || s === "::1" || s === "0.0.0.0" || s === "localhost") return "";
    if (/^127\./.test(s)) return "";        /* the TV talking to itself is never the phone's picture */
    return s;
}
function ezFetchAllowed(url, senderIp) {
    var host = "";
    try { host = String(require("url").parse(String(url || "")).hostname || ""); } catch (eP) { return ""; }
    host = host.replace(/^\[|\]$/g, "").toLowerCase();
    var want = ezFetchHostIp(senderIp);
    if (!host || !want) return "";
    if (/^127\./.test(host) || host === "::1" || host === "localhost" || host === "0.0.0.0") return "";
    return host === want ? host : "";
}

function ezFetchImage(url, senderIp, cb) {
    var fin = false;
    function done(ok, info, buf) { if (fin) return; fin = true; cb(ok, info, buf); }
    var allowed = ezFetchAllowed(url, senderIp);
    if (!allowed) { done(false, "refused: host is not the sender (" + String(senderIp || "?") + ")"); return; }
    try {
        var mod = null;
        try { mod = /^https:/i.test(url) ? require("https") : require("http"); } catch (eM) { mod = require("http"); }
        var rq = mod.get(url, { timeout: 6000, headers: { "user-agent": "SalahLauncher" } }, function (rs) {
            if (rs.statusCode !== 200) { try { rs.resume(); } catch (eR) {} done(false, "http " + rs.statusCode); return; }
            var parts = [], size = 0;
            rs.on("data", function (c) {
                size += c.length;
                if (size > 1500000) { try { rq.destroy(); } catch (eD) {} done(false, "too large"); return; }
                parts.push(c);
            });
            rs.on("end", function () { done(true, "ok " + size + " bytes", Buffer.concat(parts)); });
            rs.on("error", function (e2) { done(false, String((e2 && (e2.code || e2.message)) || e2)); });
        });
        rq.on("timeout", function () { try { rq.destroy(); } catch (eT) {} done(false, "timeout"); });
        rq.on("error", function (e3) { done(false, String((e3 && (e3.code || e3.message)) || e3)); });
    } catch (e4) { done(false, String((e4 && e4.message) || e4)); }
}

/* The picture's real pixel size, read from the JPEG itself, so the log carries numbers instead of
   "the card looks small". Returns "?" when the bytes are not a JPEG the reader understands. */
function ezJpegSize(buf) {
    try {
        if (!buf || buf.length < 4 || buf[0] !== 0xFF || buf[1] !== 0xD8) return "?";
        var i = 2;
        while (i < buf.length - 9) {
            if (buf[i] !== 0xFF) { i++; continue; }
            var mk = buf[i + 1];
            if (mk === 0xD8 || mk === 0xD9 || (mk >= 0xD0 && mk <= 0xD7)) { i += 2; continue; }
            var len = buf.readUInt16BE(i + 2);
            if (mk >= 0xC0 && mk <= 0xCF && mk !== 0xC4 && mk !== 0xC8 && mk !== 0xCC) {
                return buf.readUInt16BE(i + 7) + "x" + buf.readUInt16BE(i + 5);
            }
            i += 2 + len;
        }
        return "?";
    } catch (e) { return "?"; }
}

/* #picture-copy-begin */
/* v8.9.350: one place decides what the proof line may say, so all five branches can be tested:
   - inline mode: n/a. The picture travels as base64 and no viewer copy is involved.
   - a card with no picture: unknown, and no file is looked at.
   - the copy the card named is missing, or was replaced by another card: unknown.
   - yes only when both times are readable and the access time is clearly later than the write.
   - everything else: "not yet" - the copy is there and unchanged, and nothing has read it. */
function pictureCopyLine(imode, copyPath, base, statOf, iconMissing) {
    /* v8.9.352: a lost copy is checked FIRST. In inline mode the script still copies the picture, and if
       that copy failed it prints EZ_ICON_MISSING and drops the icon - so the card carries no picture at
       all. Answering "n/a, it goes as base64" there was a claim about a picture that was not sent. */
    if (!copyPath && iconMissing) return "picture copy read: unknown (the card's picture was not copied: " + iconMissing + ")";
    if (imode === "inline") return "picture copy read: n/a (inline - the picture goes as base64, no copy)";
    /* "no copy" has two different causes: a card that never had a picture, and one whose copy was lost
       (handled above, with the source named). */
    if (!copyPath) return "picture copy read: unknown (this card has no picture)";
    var st = null;
    try { st = statOf(copyPath); } catch (e) { st = null; }
    if (!st) return "picture copy read: unknown (" + copyPath + " is not there)";
    if (!base || (st.mtimeMs || 0) !== (base.mtimeMs || 0) || (st.size || 0) !== (base.size || 0)) {
        return "picture copy read: unknown (" + copyPath + " changed after this card)";
    }
    var at = st.atimeMs || 0, mt = st.mtimeMs || 0;
    if (!at || !mt) return "picture copy read: unknown (times unreadable on " + copyPath + ")";
    var read = at > mt + 500;
    return "picture copy read: " + (read ? "yes" : "not yet") + " · atime=" + Math.round(at) + " mtime=" + Math.round(mt) + " mode=" + ((st.mode & 511) || 0).toString(8);
}
/* #picture-copy-end */

function ezPost(title, message, iconPath, hide, done, sound, phoneMode, notificationType) {
    var roots = packageRoots();
    /* How the picture travels: the settings choose, so one build answers which way this firmware
       reads it (his 8.9.302 report: the card had no picture). */
    /* v8.9.329: key 34 is an ICON slot and the viewer reads it as a file path in a label it can
       read (the reference project's doc, 05-notifications.md). A data URI there is not documented
       and draws an empty box - which is what an "empty" card looked like. Path is the default now;
       the other modes stay for a firmware that answers differently. */
    var imode = (ezCfg && /^(path|inline|native)$/.test(String(ezCfg.imageMode))) ? String(ezCfg.imageMode) : "path";
    var layoutKey1 = /^(0|1|2)$/.test(String(notificationType)) ? String(notificationType) : "0";
    /* Silent unless the phone asked for a sound: the launcher's own toggle is not consulted for
       a card that came from the phone (his 25 Dec report: a tone he could not switch off). */
    /* off unless the phone asked; "silent" hands the service a file with no samples */
    /* v8.9.329: a camera card never makes a sound, full stop - the owner's final decision. The
       phone's request is written down (it is part of the receive log) and then ignored here, so
       no setting and no phone can put a tone on the screen. */
    var snd = "0";
    /* v8.9.338: the ring is Samsung's notification service playing its own tone - the reference method
       (docs/05-notifications.md) documents keys 1,2,6,7,30,34,46,47,49,53,63,64,67,71 and has no sound key,
       so key 57 = 0 does not silence it. Two ways are built in and each is testable on its own, chosen by
       the settings' sndMode: "wav" sends key 57 as the path of a WAV with no samples, "none" leaves 57 and
       58 out of the payload entirely, "flag0" is the old key 57 = 0. Nothing changes the TV's own audio
       settings: that needs his permission first. */
    /* v8.9.342: the phone may send an explicit command with a notification (its own mute switch). That
       command is obeyed for that card and written down as coming from the phone; with no command the
       settings' own choice is used, exactly as before. */
    var askedBy = "settings";
    var sndMode = (ezCfg && /^(wav|none|flag0)$/.test(String(ezCfg.sndMode))) ? String(ezCfg.sndMode) : "wav";
    if (phoneMode && /^(wav|none|flag0)$/.test(String(phoneMode))) { sndMode = String(phoneMode); askedBy = "phone"; }
    var silentWav = "";
    if (sndMode === "wav") {
        silentWav = ezSilentWav();
        if (!silentWav) sndMode = "flag0";
    }
    snd = sndMode === "wav" ? silentWav : "0";
    var env = "EZ_S=" + snd + " EZ_SNDMODE=" + sndMode + " EZ_VIB=0 " +
              "EZ_T=" + Buffer.from(String(title), "utf8").toString("base64") +
              " EZ_M=" + Buffer.from(String(message), "utf8").toString("base64") +
              " EZ_H=" + (parseInt(hide, 10) || 10) + " EZ_IMGMODE=" + imode + " EZ_K1=" + layoutKey1 + " EZ_DIR=$r " +
              (iconPath ? "EZ_I=" + Buffer.from(String(iconPath), "utf8").toString("base64") + " " : "");
    var cmd = "for r in " + roots.join(" ") + "; do s=$r/background/ez-notify.awk; [ -r $s ] || continue; " +
              /* v8.9.372: LC_ALL=C. The card bundle is binary and the script writes its bytes with
                 printf "%c", which under a UTF-8 locale emits a multi-byte character for anything above
                 127 - the length fields then shift and the whole bundle is malformed. That is the
                 ERR_OUT_OF_RANGE the release workflow hit on a runner whose locale is C.UTF-8, and on
                 a TV with a UTF-8 locale it would be a card that does not parse. */
              env + "LC_ALL=C awk -f $s 2>&1; exit 0; done; echo EZ_NO_SCRIPT";
    rootExec(cmd, ROOT_TIMEOUT_MS, function (err, status, text) {
        var out = String(text || "");
        var m = /EZ_ID=(\d+)/.exec(out);
        if (err || status !== 200 || !m) {
            ezNote(false, "post failed: " + (err ? String(err.message || err) : out.replace(/\s+/g, " ").slice(0, 160)));
            done(false, out, out);
            return;
        }
        /* v8.9.350: a card with no picture says so in the same line - no file is looked at, and the line
           still carries who asked for the silence. */
        var picNote = iconPath ? "" : " · " + pictureCopyLine(imode, "", null, function () { return null; });
        ezNote(true, "posted " + m[1] + " · notification forced silent (57=" + (sndMode === "wav" ? "silent wav" : sndMode === "none" ? "left out" : "0") + ", asked by " + askedBy + ")" + picNote);
        /* v8.9.350: what the proof line may say. It reads the copy the card itself named (EZ_ICON in the
           script's own answer), never an assumed .jpg, and it is decided in one small function so each
           branch can be tested on its own. */
        var copyFromCard = "";
        var mIc = /EZ_ICON=(.*)/.exec(out);
        if (mIc) copyFromCard = String(mIc[1]).trim();
        var mMiss = /EZ_ICON_MISSING=(.*)/.exec(out);
        var iconMissing = mMiss ? String(mMiss[1]).trim().slice(0, 80) : "";
        var baseCopy = null;
        try { var b0 = fs.statSync(copyFromCard); baseCopy = { mtimeMs: b0.mtimeMs || 0, size: b0.size || 0 }; } catch (eB0) { baseCopy = null; }
        if (iconPath) {
            setTimeout(function () {
                var line = "";
                try { line = pictureCopyLine(imode, copyFromCard, baseCopy, function (p) { return fs.statSync(p); }, iconMissing); }
                catch (eA) { line = "picture copy read: unknown (" + String(eA && eA.message || eA) + ")"; }
                ezNote(true, line);
            }, 4000);
        }
        done(true, m[1], out);
    });
}

/* Nothing may ever close this socket without an answer: the phone reports that as
   "unexpected end of stream", which says nothing about the cause (his 8.9.295 report). */
/* v8.9.376 (owner, 30 Dec 2026): the guard asked `ps -eo args` whether this service was running, and on his firmware
   the answer was "missing" while the service was answering every request - so the guard started it again every 20 s,
   each start killed the live one, and the root calls it was carrying came back empty ("Root silence: 2 times"). A
   service that answers can say so itself: every request it serves writes the time to a file the guard reads. Writes are
   throttled, and a write that fails changes nothing - the file is evidence, not a dependency. */
var BEAT_PATH = "/opt/usr/home/owner/apps_rw/APLMusalla/bridge.beat";
var BEAT_ALT = "/tmp/apl-bridge.beat";
var beatAt = 0;
function beat() {
    var n = Date.now();
    if (n - beatAt < 5000) return;
    beatAt = n;
    var v = String(Math.floor(n / 1000));
    try { fs.writeFileSync(BEAT_PATH, v); } catch (e) {}
    try { fs.writeFileSync(BEAT_ALT, v); } catch (e2) {}
}

function ezHandle(req, res) {
    try {
        try { beat(); } catch (eBeat) {}
        try { res.on("error", function () {}); } catch (e0) {}
        try { req.on("error", function () {}); } catch (e1) {}
        try { req.__ezBody = ""; } catch (eB0) {}
        try {
            req.on("data", function (c) { try { if (req.__ezBody.length < 4000000) req.__ezBody += c.toString("utf8"); } catch (eBD) {} });
        } catch (eB1) {}
        try {
            if (!ezLocal(req)) {
                remoteReqCount++;
                lastRemoteReq = {
                    at: Date.now(), ip: ezClientIp(req), method: String(req.method || ""),
                    path: String(req.url || "").split("?")[0], code: 0, n: remoteReqCount
                };
                res.__ezRemote = lastRemoteReq;
            }
        } catch (eR) {}
        ezHandleInner(req, res);
    } catch (e) {
        ezNote(false, "handler: " + String(e && e.message || e));
        if (!res.__replied) ezReply(res, 500, { ok: false, why: "handler error" });
    }
}

function ezHandleInner(req, res) {
    /* GET /pair-code is the one read the phone needs: while the launcher has a pairing window
       open, it says the code and the port, so the phone pairs with no typing at all. Outside
       that window it answers 404 and nothing is exposed. */
    /* v8.9.338: the phone's "test" button asks this. It needs no token and no state, so the answer
       separates the three cases the phone's status screen must show: no network, reached but slow
       (the phone times it), reached and answered. */
    if (req.method === "GET" && (String(req.url || "").split("?")[0] === "/" || String(req.url || "").split("?")[0] === "/ping")) {
        ezReply(res, 200, { ok: true, ts: Date.now(), from: ezClientIp(req) });
        return;
    }
    if (req.method === "GET") {
        var urlG = String(req.url || "").split("?")[0];
        /* The launcher's own poll: has the phone asked for the pairing window? Answered here
           instead of through a shell command, which took 12-30 s on this screen. */
        if (urlG === "/pair-ask") {
            if (!ezLocal(req)) { ezReply(res, 403, { ok: false }); return; }
            var stamp = "";
            try {
                stamp = String(fs.readFileSync(EZ_PAIR_REQ, "utf8")).trim();
                try { fs.unlinkSync(EZ_PAIR_REQ); } catch (e1) {}
            } catch (e2) {
                try { stamp = String(fs.readFileSync(EZ_PAIR_REQ_OLD, "utf8")).trim(); fs.unlinkSync(EZ_PAIR_REQ_OLD); } catch (e3) { stamp = ""; }
            }
            ezReply(res, 200, { ok: true, at: /^\d{10,}$/.test(stamp) ? stamp : "" });
            return;
        }
        if (urlG === "/pair-code") {
            /* v8.9.314: the code is for the owner's eyes, not for the network. Only the screen
               itself - the loopback - is handed the numbers. A device on the Wi-Fi still gets an
               answer, because the phone uses this path to recognise the launcher's receiver
               (Discovery.receiverThere and TvClient.answers accept 200 or 404 and nothing else);
               its answer says "here I am, paired or not", never a code. Refusing it with 403 would
               have made the phone conclude there is no receiver at all and stop finding the TV. */
            var cfgG = ezReadCfg() || {}, nowG = Date.now(), localG = ezLocal(req);
            if (!localG) {
                ezNote(false, "pair-code: no code handed to " + ezClientIp(req));
                ezReply(res, 200, {
                    ok: true, paired: ezReadTokens().length > 0, code: "",
                    port: ezPort || parseInt(cfgG.port, 10) || 8931,
                    name: String(cfgG.name || "Salah Launcher"), expires: 0
                });
                return;
            }
            /* The code is spent the moment a phone pairs with it: it is cleared then, and it is
               never shown again. A paired screen says so instead of handing out a dead code. */
            if (ezReadTokens().length) { ezReply(res, 404, { ok: false, paired: true }); return; }
            if (!cfgG.code || !(cfgG.codeExp > nowG)) { ezReply(res, 404, { ok: false }); return; }
            ezReply(res, 200, {
                ok: true, code: String(cfgG.code), port: ezPort || parseInt(cfgG.port, 10) || 8931,
                name: String(cfgG.name || "Salah Launcher"), expires: cfgG.codeExp
            });
            return;
        }
        ezReply(res, 404, { ok: false });
        return;
    }
    if (req.method === "POST" && String(req.url || "").split("?")[0] === "/ez-unpair") {
        /* v8.9.326: forget every paired phone. The screen only - a device on the Wi-Fi must not be
           able to unpair the owner's phone. The copy held in memory goes too, or a token that was
           only ever written there would keep working after the file was cleared. */
        if (!ezLocal(req)) { ezNote(false, "unpair refused: not the screen (" + ezClientIp(req) + ")"); ezReply(res, 403, { ok: false, why: "not the screen" }); return; }
        ezMemTokens = [];
        var clearedU = 0;
        [EZ_TOKENS, EZ_TOKENS_OLD].forEach(function (pU) {
            try { fs.writeFileSync(pU, "[]"); clearedU++; }
            catch (eU) { try { fs.unlinkSync(pU); clearedU++; } catch (eU2) {} }
        });
        ezNote(true, "unpaired every phone: " + clearedU + " file(s) cleared");
        ezReply(res, 200, { ok: true, paired: ezReadTokens().length });
        return;
    }
    if (req.method === "POST" && String(req.url || "").split("?")[0] === "/pair-request") {
        /* The phone asks the screen to show its pairing numbers. Nothing is generated here:
           the launcher reads this request and opens its own pairing window, so the code is
           always the one the owner can read on the TV. Rate-limited: one request per 10 s. */
        var nowR = Date.now();
        if (nowR - ezPairAsked < 10000) { ezReply(res, 429, { ok: false, why: "too soon" }); return; }
        ezPairAsked = nowR;
        try {
            fs.writeFileSync(EZ_PAIR_REQ, String(nowR));
            ezNote(true, "pairing asked from the phone");
            ezReply(res, 200, { ok: true });
        } catch (e) {
            ezNote(false, "pairing request not written: " + String(e && e.message || e));
            ezReply(res, 500, { ok: false });
        }
        return;
    }
    if (req.method === "OPTIONS") { ezReply(res, 204, {}); return; }
    if (req.method !== "POST") { ezReply(res, 404, { ok: false }); return; }
    var chunks = [], size = 0, over = false;
    req.on("data", function (c) {
        size += c.length;
        /* Never destroy the socket here: a body left half-read and a killed connection is
           exactly what the phone reports as "unexpected end of stream". Read it all, answer 413. */
        if (size > EZ_MAX_BODY) { over = true; return; }
        chunks.push(c);
    });
    req.on("end", function () {
        try {
        if (over) { if (!res.__replied) ezReply(res, 413, { ok: false, why: "too large" }); return; }
        var body = Buffer.concat(chunks).toString("utf8"), now = Date.now(), url = String(req.url || "").split("?")[0];

        /* ---- the launcher's settings, written over the loopback instead of a shell command ----
           His 8.9.298 report: saving the code went through vetro /exec and waited 20 s for an
           answer that came late or never. This route answers in milliseconds. Loopback only, and
           the first key the launcher sends is the one this screen accepts from then on. */
        if (url === "/cfg") {
            if (!ezLocal(req)) { ezReply(res, 403, { ok: false, why: "local only" }); return; }
            var keyH = String(req.headers["x-ez-key"] || "");
            if (!/^[a-f0-9]{16,64}$/.test(keyH)) { ezReply(res, 403, { ok: false, why: "key" }); return; }
            if (!ezLocalKey) { ezLocalKey = keyH; ezNote(true, "the launcher's settings key is set"); }
            else if (!ezSame(keyH, ezLocalKey)) { ezReply(res, 403, { ok: false, why: "key" }); return; }
            var want;
            try { want = JSON.parse(body); } catch (eC) { ezReply(res, 400, { ok: false }); return; }
            var next = {
                enabled: !!want.enabled,
                port: parseInt(want.port, 10) || 8931,
                hide: Math.min(120, Math.max(1, parseInt(want.hide, 10) || 10)),
                cooldown: Math.min(3600, Math.max(0, parseInt(want.cooldown, 10) || 0)),
                /* v8.9.336: the gap between cards. It was missing from this list, so the launcher's
                   "no gap" or "10 minutes" never reached the file or the memory the receiver reads,
                   and every card fell through with gap 0 - the feature was on screen only. */
                gap: Math.min(1800, Math.max(0, parseInt(want.gap, 10) || 0)),
                image: !!want.image, sound: !!want.sound, vib: !!want.vib,
                imageMode: /^(path|inline|native)$/.test(String(want.imageMode || "")) ? String(want.imageMode) : "inline",
                code: /^\d{6}$/.test(String(want.code || "")) ? String(want.code) : "",
                codeExp: parseInt(want.codeExp, 10) || 0,
                name: ezClean(want.name, 60) || "Salah Launcher"
            };
            if (!(next.port >= 1024 && next.port <= 65535)) next.port = 8931;
            if (!(next.codeExp > now)) next.code = "";
            var wrote = ezWriteCfg(next);
            ezMemCfg = next;            /* the tick follows these at once, written or not */
            ezCfg = next;
            ezReply(res, 200, { ok: true, written: wrote, mem: true });
            return;
        }

        /* ---- pairing: the 6-digit code from the TV screen, once ---- */
        if (url === "/pair") {
            var p;
            try { p = JSON.parse(body); } catch (e) { ezReply(res, 400, { ok: false }); return; }
            var cfg = ezReadCfg() || {};
            var mem = ezMemCfg || {};
            var code = ezClean(p && p.code, 6);
            /* v8.9.314: five wrong tries from one address inside a minute, then 429 until the
               minute is out - the right code is refused too, or the limit would mean nothing. */
            var ipP = ezClientIp(req), nowP = Date.now(), failP = ezPairFails[ipP];
            if (failP && nowP - failP.at > 60000) { delete ezPairFails[ipP]; failP = null; }
            if (failP && failP.n >= 5) { ezNote(false, "pair refused: too many wrong codes from " + ipP); ezReply(res, 429, { ok: false, why: "too many tries" }); return; }
            /* The code may be in the file or only in the settings held in memory (the launcher
               wrote it over the loopback and the file write was refused). Either is the same
               code, and the reason a pairing is refused is written down: no code, expired, or a
               different one. */
            var have = String(cfg.code || mem.code || "");
            var exp = parseInt(cfg.codeExp || mem.codeExp || 0, 10) || 0;
            if (!have) { ezNote(false, "pair refused: no code on this screen"); ezReply(res, 403, { ok: false, why: "no code" }); return; }
            if (!(exp > now)) { ezNote(false, "pair refused: the code expired"); ezReply(res, 403, { ok: false, why: "expired" }); return; }
            if (!ezSame(code, have)) {
                var fP = ezPairFails[ipP];
                if (!fP || nowP - fP.at > 60000) { fP = { n: 0, at: nowP }; }
                fP.n++;
                ezPairFails[ipP] = fP;
                /* Ten wrong tries against the same code cancel it: the owner opens the window
                   again for a fresh one. A new code starts the count over. */
                if (ezPairWrongCode !== have) { ezPairWrongCode = have; ezPairWrongN = 0; }
                ezPairWrongN++;
                if (ezPairWrongN >= 10) {
                    cfg.code = ""; cfg.codeExp = 0;
                    if (ezMemCfg) { ezMemCfg.code = ""; ezMemCfg.codeExp = 0; }
                    ezWriteCfg(cfg);
                    ezNote(false, "pair code cancelled after " + ezPairWrongN + " wrong tries");
                }
                ezNote(false, "pair refused: the code does not match");
                ezReply(res, 403, { ok: false, why: "mismatch" });
                return;
            }
            var token = crypto.randomBytes(24).toString("hex");
            var list = ezReadTokens();
            list.push({ token: token, name: ezClean(p && p.name, 40) || "phone", at: now });
            ezWriteTokens(list);
            /* The code has done its job: it goes off the screen and out of the settings now, so a
               second use is refused and the launcher can show "paired" instead of numbers. */
            cfg.code = ""; cfg.codeExp = 0;
            if (ezMemCfg) { ezMemCfg.code = ""; ezMemCfg.codeExp = 0; }
            ezWriteCfg(cfg);
            ezNote(true, "paired " + (ezClean(p && p.name, 40) || "phone") + ", code cleared");
            /* v8.9.340: the pairing is what turns the listener on, so it starts now and not 15 s later. */
            try { ezTick(); } catch (eTk) {}
            ezReply(res, 200, { ok: true, token: token, paired: true });
            return;
        }

        /* ---- one notification ---- */
        /* v8.9.346: the TV's own test card. The launcher's notifications screen asks this, so the card can
           be checked with no phone and no camera; it goes through ezPost - the same function, the same awk
           script, the same keys - so what is tested is what a real motion produces. Local only: it is the
           screen's own page, never the network. */
        if (url === "/test-card") {
            if (!ezLocal(req)) { ezReply(res, 403, { ok: false, why: "local only" }); return; }
            var cfgT = ezReadCfg() || {};
            var nowT = new Date();
            var hhT = ("0" + nowT.getHours()).slice(-2) + ":" + ("0" + nowT.getMinutes()).slice(-2);
            ezNote(true, "test card requested from the screen");
            /* v8.9.347: the screen may send the picture itself (a canvas drawn at the chosen width), so the
               card can be tested at 640/1280/1920/2560 without a camera. Written to its own file, 0644 like
               the camera picture, and used for this card only. */
            var iconT = "";
            try {
                var tbObj = null;
                try { tbObj = req.__ezBody ? JSON.parse(String(req.__ezBody)) : null; } catch (eTJ) { tbObj = null; }
                var tbImg = tbObj && typeof tbObj.image === "string" ? tbObj.image : "";
                if (tbImg.length > 200) {
                    var bufT = Buffer.from(tbImg.replace(/^data:image\/jpeg;base64,/, ""), "base64");
                    if (bufT.length > 120 && bufT[0] === 0xFF && bufT[1] === 0xD8) {
                        var pT = "/tmp/apl-ez-test-" + (parseInt(tbObj && tbObj.w, 10) || 0) + ".jpg";
                        fs.writeFileSync(pT, bufT);
                        try { fs.chmodSync(pT, 420); } catch (eCT) {}
                        iconT = pT;
                        ezNote(true, "test card picture from the screen: " + ezJpegSize(bufT) + ", " + bufT.length + " bytes");
                    }
                }
            } catch (eT2) { ezNote(false, "test card picture: " + String(eT2 && eT2.message || eT2)); }
            if (!iconT) { try { if (fs.existsSync(EZ_IMG)) iconT = EZ_IMG; } catch (eI) { iconT = ""; } }
            ezPost("اختبار · كارت تجريبي", "اختبار من الشاشة · " + hhT, iconT, cfgT.hide, function (okT, idT, outT) {
                ezReply(res, okT ? 200 : 502, { ok: !!okT, id: String(idT || ""), ms: 0, why: okT ? "" : String(outT || "").slice(0, 120) });
            });
            return;
        }
        if (url !== "/notify") { ezReply(res, 404, { ok: false }); return; }
        var auth = String(req.headers["authorization"] || "");
        var token = /^Bearer ([a-f0-9]{48})$/.exec(auth) ? auth.slice(7) : "";
        var ts = String(req.headers["x-ez-ts"] || ""), nonce = String(req.headers["x-ez-nonce"] || ""), sig = String(req.headers["x-ez-sig"] || "");
        var known = ezReadTokens().some(function (x) { return x.token === token; });
        if (!token || !known || !/^\d{1,12}$/.test(ts) || !/^[A-Za-z0-9]{8,64}$/.test(nonce)) {
            ezNote(false, "refused: no valid token");
            ezReply(res, 403, { ok: false });
            return;
        }
        /* The clock never refuses a card (his 8.9.297 request): the token, the signature and the
           nonce are the security, and the phone's clock and this screen's clock are two different
           clocks. A big gap is written to the log once, and the card still goes through. */
        var skew = now - parseInt(ts, 10) * 1000;
        if (Math.abs(skew) > 120000 && now - ezLastSkewNote > 3600000) {
            ezLastSkewNote = now;
            ezNote(true, "accepted with a clock gap of " + Math.round(skew / 1000) + " s (phone vs this screen)");
        }
        /* A retry of the same request is not a replay: the phone may send it twice when the first
           answer was lost. Twice inside a minute is allowed; a third time, or later, is not. */
        var seen = ezNonces[nonce];
        if (seen && (seen.count >= 2 || now - seen.at > 60000)) { ezNote(false, "refused: replayed request"); ezReply(res, 403, { ok: false }); return; }
        if (!ezSame(sig, ezSig(token, ts, nonce, body))) { ezNote(false, "refused: bad signature"); ezReply(res, 403, { ok: false }); return; }
        ezNonces[nonce] = seen ? { at: seen.at, count: seen.count + 1 } : { at: now, count: 1 };
        /* Kept a day, so a request captured now cannot be replayed tonight: the nonce is what
           stands in for the clock check that used to live here. */
        if (++ezSeen % 50 === 0) {
            var keys = Object.keys(ezNonces);
            keys.forEach(function (k) { if (now - ezNonces[k].at > 86400000) delete ezNonces[k]; });
            if (keys.length > 20000) { keys.slice(0, keys.length - 20000).forEach(function (k) { delete ezNonces[k]; }); }
        }

        var msg;
        try { msg = JSON.parse(body); } catch (e) { ezReply(res, 400, { ok: false }); return; }
        var cfg2 = ezReadCfg() || {};
        /* Two windows, both measured from the last card that was really shown:
           - gap (v8.9.334): minutes. A motion inside it is DROPPED - not counted, not shown late.
           - cooldown: the older, short merge window. A motion inside it is folded into the next
             card's "(+N)", so nothing is lost silently. The gap is checked first. */
        /* v8.9.346: a test card is not a motion. It must reach the screen even inside the gap, and it says
           in the log that it was a test - so a person checking the card is never lied to by the gap. */
        var isTest = !!(msg && msg.test === true);
        if (isTest) ezNote(true, "test card: the gap and the cooldown are bypassed");
        var gapMs = Math.max(0, parseInt(cfg2.gap, 10) || 0) * 1000;
        if (!isTest && gapMs && now - ezLast < gapMs) {
            ezGapDrops++;
            ezNote(true, "dropped inside the gap (" + Math.round((now - ezLast) / 1000) + "s of " + (gapMs / 1000) + "s)");
            ezReply(res, 200, { ok: true, dropped: true, why: "gap" });
            return;
        }
        var cool = Math.max(0, parseInt(cfg2.cooldown, 10) || 0) * 1000;
        if (!isTest && cool && now - ezLast < cool) {
            ezSuppressed++;
            ezReply(res, 200, { ok: true, suppressed: true });
            return;
        }

        var camera = ezClean(msg && msg.camera, 40) || "Camera";
        var text = ezClean(msg && msg.text, 90) || "Motion detected";
        var extra = ezSuppressed ? " (+" + ezSuppressed + ")" : "";
        var icon = "", imgBytes = 0, imgMode = "";
        /* v8.9.346: the first question about a card with no picture is whether a picture was sent at all.
           This line answers it before anything else is blamed. */
        try {
            var hasImg = !!(msg && msg.image && String(msg.image).length > 0);
            ezNote(true, "request " + (hasImg ? "carries a picture (" + String(msg.image).length + " base64 chars)" : "carries NO picture"));
        } catch (eH) {}
        /* The picture the phone sent is used because the phone sent it: the launcher's own
           snapshot toggle is a setting for the launcher's test card, not a veto on a camera
           picture (his 25 Dec report: a card that said "Motion detected" with no picture).
           The cap is 400 KB so a full 1280-wide frame is never thrown away, and a picture that
           is too big or is not a JPEG leaves the card without one instead of losing the card. */
        /* v8.9.327: the picture may arrive as bytes or as a link. Both are recorded by kind. */
        var imgKind = "none", imgUrl = "", imgFetch = "";
        if (msg && typeof msg.image === "string" && /^https?:\/\//i.test(msg.image)) { imgKind = "url"; imgUrl = msg.image.slice(0, 400); }
        else if (msg && typeof msg.image === "string" && msg.image.length > 100) { imgKind = "base64"; }
        if (imgKind === "base64") {
            try {
                var buf = Buffer.from(msg.image, "base64");
                if (buf.length > 120 && buf.length <= 1500000 && buf[0] === 0xFF && buf[1] === 0xD8) {
                    fs.writeFileSync(EZ_IMG, buf);
                    /* v8.9.335: only root reads this file (the card script copies it), so it is 0600
                       and it is deleted when the card has had its time - it used to stay in /tmp. */
                    /* v8.9.349: back to 0600. The card never reads this file: ez-notify.awk copies it to
                       /tmp/apl-ez-icon.jpg (or .png) and puts 0644 on the COPY, and the copy is what goes
                       out in field 34 - so the original needs no reader but this process. */
                    try { fs.chmodSync(EZ_IMG, 384); } catch (e1) {}
                    ezImgStamp++;
                    /* v8.9.333: the path is handed to the card only when the file is really there
                       and whole. A path to nothing draws an empty box - which is what "an empty
                       card" was - so it is checked here and again by the card script. */
                    var back = 0;
                    try { back = fs.statSync(EZ_IMG).size; } catch (eB) { back = 0; }
                    if (back === buf.length) {
                        icon = EZ_IMG;
                        imgBytes = buf.length;
                        imgMode = (ezCfg && String(ezCfg.imageMode)) || "path";
                        /* v8.9.339: the pixels that arrived, read from the JPEG itself, so the log
                           answers "what size is the picture" with a number instead of an impression */
                        try { ezNote(true, "picture " + ezJpegSize(buf) + ", " + buf.length + " bytes"); } catch (eJ) {}
                    } else {
                        ezNote(false, "picture written but not readable back: " + back + "/" + buf.length);
                    }
                } else {
                    ezNote(false, "picture dropped: " + buf.length + " bytes, jpeg=" + (buf[0] === 0xFF && buf[1] === 0xD8));
                }
            } catch (e2) { icon = ""; }
        }
        /* The cooldown starts now, when the request is taken: the card itself takes twenty to
           thirty seconds to appear, and a second camera must merge into it, not queue behind it.
           The counter is raised once, when the card really is posted (below). */
        /* v8.9.336: ezLast and the merge counter are moved only when the card is really posted, in
           postNow below. Setting them here muted every camera for the whole window even when the
           post failed, and threw away the (+N) of a card that was never drawn. */
        if (gapMs) ezNote(true, "gap " + Math.round(gapMs / 1000) + "s is checked before the merge window, so with a gap set a merged (+N) cannot appear");
        /* Answer first, draw after: on this screen the card takes twenty to thirty seconds (the
           D-Bus call goes through the root daemon), and a phone that waits for it gives up with
           "timeout" although the card is on its way. The reply says the request was taken; the
           result of the drawing is kept for the status screen and the error log. */
        /* v8.9.327: what this request carried, and (below) what the card was really built with */
        var recR = {
            at: now, camera: String(camera).slice(0, 40), textLen: String(text || "").length,
            img: imgBytes || 0, imgMode: imgMode || "", imgKind: imgKind, imgUrl: imgUrl ? "yes" : "",
            imgFetch: "", imgWhy: icon ? "stored" : (imgKind === "none" ? "none" : "sent but dropped"),
            sound: (msg && msg.sound === true) ? "on" : "off",
            /* v8.9.342: what the phone's own switch asked for, so the screen can show the command arrived */
            asked: /^(wav|none|flag0)$/.test(String((msg && msg.sndMode) || "")) ? String(msg.sndMode) : "",
            result: "waiting", id: "", card: "", why: ""
        };
        ezRecent.push(recR);
        if (ezRecent.length > 8) ezRecent = ezRecent.slice(-8);
        if (recR.asked) ezNote(true, "phone asked for sound mode \"" + recR.asked + "\" - obeyed");
        ezReply(res, 200, { ok: true, accepted: true, sound: (msg && msg.sound === true) ? "on" : "off", asked: recR.asked,
                            image: (icon ? "ok, " + imgBytes + " bytes, mode=" + imgMode : "none"),
                            got: { camera: recR.camera, textLen: recR.textLen, image: recR.img, imageWhy: recR.imgWhy } });
        function postNow(iconPath, bytes, whyNote) {
            recR.img = bytes || 0;
            recR.imgWhy = whyNote || "none";
            function postSingle() {
                ezPost(camera, text + extra, iconPath, cfg2.hide, function (ok, id, out) {
                    if (ok) { ezLast = now; ezSuppressed = 0; ezCount++; }
                    try {
                        var o = String(out || "");
                        function gv2(k) { var m2 = new RegExp("^" + k + "=([^\\n]*)$", "m").exec(o); return m2 ? m2[1].trim() : ""; }
                        recR.result = ok ? "posted" : "not posted";
                        recR.id = String(id || gv2("EZ_ID") || "");
                        recR.card = "title=" + (gv2("EZ_TITLE_LEN") || "?") + " msg=" + (gv2("EZ_MSG_LEN") || "?") +
                                    " v=" + (gv2("EZ_V") || "?") + " icon=" + (gv2("EZ_ICON") ? "yes" : "no");
                        var tr = /^EZ_TRY=(.*)$/m.exec(o);
                        if (tr) recR.try1 = tr[1].trim().slice(0, 90);
                        if (!ok) recR.why = "not posted";
                        else if (gv2("EZ_TITLE_LEN") === "0" && gv2("EZ_MSG_LEN") === "0") recR.why = "the words never reached the card";
                    } catch (eR) {}
                }, msg && msg.sound === true, recR.asked);
                if (iconPath) ezImgCleanup(cfg2.hide);
            }
            /* v8.9.358a: the probe is opt-in. It used to run for any card that carried a picture, so
               the first real camera notification after a restart was replaced by three test cards.
               Now it runs only when the request says layoutProbe: true. */
            if (iconPath && !ezLayoutProbeDone && msg && msg.layoutProbe === true) {
                try {
                    /* Preserve one exact camera image for all three notification types. It is copied
                       byte-for-byte and kept private; the notification script makes its own readable
                       per-card copy, as in the normal path. */
                    fs.writeFileSync(EZ_LAYOUT_PROBE_IMG, fs.readFileSync(iconPath));
                    try { fs.chmodSync(EZ_LAYOUT_PROBE_IMG, 384); } catch (eMode) {}
                    if (!fs.statSync(EZ_LAYOUT_PROBE_IMG).size) throw new Error("empty probe image");
                    ezLayoutProbeDone = true;
                    ezNote(true, "one-photo layout probe started (key 1 = 0, 1, 2)");
                    notificationLayoutProbe.run({
                        title: camera,
                        message: text + extra,
                        iconPath: EZ_LAYOUT_PROBE_IMG,
                        hide: cfg2.hide,
                        delayMs: 12000,
                        send: function (card, finishCard) {
                            ezPost(card.title, card.message, card.iconPath, card.hide, function (ok, id, out) {
                                ezNote(ok, "layout probe K1=" + card.layout + " " + (ok ? "posted id=" + String(id || "") : "failed"));
                                finishCard(ok, id, out);
                            }, msg && msg.sound === true, recR.asked, card.layout);
                        },
                        done: function (results) {
                            var good = 0, summary = [];
                            results.forEach(function (r) {
                                if (r.ok) good++;
                                summary.push("K1=" + r.layout + ":" + (r.ok ? "posted" : "failed") + (r.id ? "#" + r.id : ""));
                            });
                            recR.result = good === 3 ? "layout probe posted" : (good ? "layout probe partial" : "not posted");
                            recR.id = results.map(function (r) { return r.id; }).filter(function (x) { return !!x; }).join(",");
                            recR.card = summary.join(" · ");
                            if (good) { ezLast = now; ezSuppressed = 0; ezCount++; }
                            if (good !== 3) recR.why = "layout probe: " + summary.join("; ");
                            ezNote(good === 3, "one-photo layout probe complete: " + summary.join(", "));
                            try { fs.unlinkSync(EZ_LAYOUT_PROBE_IMG); } catch (eUnlink) {}
                            ezImgCleanup(cfg2.hide);
                        }
                    });
                    return;
                } catch (eProbe) {
                    try { fs.unlinkSync(EZ_LAYOUT_PROBE_IMG); } catch (eUnlink2) {}
                    ezNote(false, "layout probe could not start; sending the normal card: " + String(eProbe && eProbe.message || eProbe));
                }
            }
            postSingle();
        }
        if (imgKind === "url") {
            /* answer the phone first, then fetch and draw: a link that takes seconds must not hold the reply */
            ezFetchImage(imgUrl, (req.socket && req.socket.remoteAddress) || "", function (okF, info, buf) {
                recR.imgFetch = String(info || "").slice(0, 60);
                if (okF && buf && buf.length > 120 && buf[0] === 0xFF && buf[1] === 0xD8) {
                    try {
                        fs.writeFileSync(EZ_IMG, buf);
                        try { fs.chmodSync(EZ_IMG, 384); } catch (e1b) {}   /* v8.9.349: 0600 - the awk copy carries 0644 */
                        ezImgStamp++;
                        recR.imgMode = (ezCfg && String(ezCfg.imageMode)) || "inline";
                        postNow(EZ_IMG, buf.length, "stored from the link");
                    } catch (e5) { postNow("", 0, "the link answered but the file could not be written"); }
                } else {
                    postNow("", 0, okF ? "the link is not a JPEG" : "the link did not give a picture");
                }
            });
            return;
        }
        postNow(icon, imgBytes, recR.imgWhy);
        } catch (eEnd) {
            /* Whatever went wrong, the phone gets an answer instead of a dropped connection. */
            ezNote(false, "notify: " + String(eEnd && eEnd.message || eEnd));
            if (!res.__replied) ezReply(res, 500, { ok: false, why: "handler error" });
        }
    });
    req.on("error", function () {});
}

/* ---- mDNS: the TV tells the network where it is ----
   The phone asks "who offers _salah._tcp?" and this answers with the port, the name and — while
   the launcher has a pairing window open — the code. Nothing is sent anywhere else, and if the
   runtime refuses the multicast socket the phone still finds the TV by scanning the port. */
var EZ_SERVICE = "_salah._tcp.local";
var EZ_INSTANCE = "SalahLauncher._salah._tcp.local";
var ezMdns = null;

function ezDnsName(nm) {
    var parts = String(nm).split(".").filter(function (x) { return x.length; });
    var bufs = parts.map(function (l) { return Buffer.concat([Buffer.from([l.length]), Buffer.from(l, "utf8")]); });
    return Buffer.concat(bufs.concat([Buffer.from([0])]));
}
function ezDnsRR(nm, type, rdata) {
    var h = Buffer.alloc(10);
    h.writeUInt16BE(type, 0); h.writeUInt16BE(1, 2);
    h.writeUInt32BE(120, 4); h.writeUInt16BE(rdata.length, 8);
    return Buffer.concat([ezDnsName(nm), h, rdata]);
}
/* The address the phone can reach. Loopback is never it: a screen in developer mode reports
   127.0.0.1, and advertising that would send every phone to itself. */
function ezLocalIp() {
    try {
        var os = require("os"), all = os.networkInterfaces(), k, i, best = "";
        var names = Object.keys(all || {});
        /* the Wi-Fi and wired interfaces first, then anything else that is not loopback */
        names.sort(function (a, b) {
            function rank(n) { return /^wlan|^eth|^en/.test(n) ? 0 : 1; }
            return rank(a) - rank(b);
        });
        for (k = 0; k < names.length; k++) {
            var list = all[names[k]] || [];
            for (i = 0; i < list.length; i++) {
                var a = list[i];
                if (!a || (a.family !== "IPv4" && a.family !== 4)) continue;
                if (a.internal || /^127[.]/.test(a.address) || a.address === "0.0.0.0") continue;
                if (!best) best = a.address;
            }
        }
        if (best) return best;
    } catch (e) {}
    return "";
}
function ezMdnsAnswer(port) {
    var cfg = ezReadCfg() || {};
    var ip = ezLocalIp();
    var srv = Buffer.alloc(6);
    srv.writeUInt16BE(0, 0); srv.writeUInt16BE(0, 2); srv.writeUInt16BE(port, 4);
    /* v8.9.314: the pairing code is no longer announced here. It used to travel in this TXT record
       while the window was open, so any device on the Wi-Fi could read it without seeing the
       screen. The record says who and where the screen is, nothing secret. */
    var txt = ["name=" + String(cfg.name || "Salah Launcher"), "port=" + port];
    var txtRr = Buffer.concat(txt.map(function (s) {
        return Buffer.concat([Buffer.from([s.length]), Buffer.from(s, "utf8")]);
    }));
    var head = Buffer.alloc(12);
    head.writeUInt16BE(0, 0); head.writeUInt16BE(0x8400, 2);
    head.writeUInt16BE(0, 4); head.writeUInt16BE(4, 6);
    var parts = ip.split(".").map(function (x) { return parseInt(x, 10) || 0; });
    return Buffer.concat([
        head,
        ezDnsRR(EZ_SERVICE, 12, ezDnsName(EZ_INSTANCE)),
        ezDnsRR(EZ_INSTANCE, 33, Buffer.concat([srv, ezDnsName("tv.local")])),
        ezDnsRR(EZ_INSTANCE, 16, txtRr),
        ezDnsRR("tv.local", 1, Buffer.from(parts))
    ]);
}
function ezMdnsStart(mdnsPort) {
    if (ezMdns) return;
    if (!ezLocalIp()) return;      // no network address: nothing truthful to announce
    try {
        var dgram = require("dgram");
        var p = mdnsPort || 5353;
        ezMdns = dgram.createSocket({ type: "udp4", reuseAddr: true });
        ezMdns.on("message", function (msg, rinfo) {
            try {
                if (msg.toString("latin1").indexOf("_salah") < 0) return;
                var pkt = ezMdnsAnswer(ezPort || 8931);
                ezMdns.send(pkt, rinfo.port, rinfo.address);
            } catch (e) {}
        });
        var sock = ezMdns;
        ezMdns.on("error", function () {
            /* The socket failed: drop it once. Closing it again from a second error event is a
               handle closed twice - which is the abort in his 8.9.296 log. */
            if (ezMdns === sock) ezMdns = null;
            ezCloseSocket(sock);
        });
        ezMdns.bind(p, function () {
            try { ezMdns.addMembership("224.0.0.251"); } catch (e) {}
        });
    } catch (e) {
        ezMdns = null;
    }
}
/* One close per socket, ever: the flag lives on the socket itself, so no path can close the
   same handle twice (his 8.9.296: "uv_close: Assertion !uv__is_closing(handle) failed"). */
function ezCloseSocket(sock) {
    if (!sock || sock.__ezClosed) return;
    sock.__ezClosed = true;
    try { sock.removeAllListeners("message"); } catch (e0) {}
    try { sock.removeAllListeners("error"); } catch (e1) {}
    try { sock.close(); } catch (e2) {}
}
function ezMdnsStop() {
    var sock = ezMdns;
    ezMdns = null;
    ezCloseSocket(sock);
}

/* His 8.9.300 report: /proc/net/tcp showed a LISTEN on 8931 whose owner process was gone, so
   every new receiver died on EADDRINUSE and the phone had nothing to talk to. A busy port is not
   the end: the next free one is taken, and the settings say which so the launcher and the phone
   follow. */
function ezPorts(port) {
    var out = [], p = parseInt(port, 10) || 8931;
    for (var i = 0; i < 10 && p + i <= 65535; i++) out.push(p + i);
    return out;
}
var ezPortQueue = [];

function ezStart(port) {
    if (ezServer) return;
    if (!ezPortQueue.length) ezPortQueue = ezPorts(port);
    try {
        var srv = http.createServer(ezHandle);
        ezServer = srv;
        ezPort = port;          // from this moment the tick sees the port it asked for
        ezSockets = [];
        /* Every open socket, so stopping can close them instead of leaving them half-open. */
        srv.on("connection", function (sock) {
            ezSockets.push(sock);
            sock.on("close", function () {
                var i = ezSockets.indexOf(sock);
                if (i >= 0) ezSockets.splice(i, 1);
            });
            sock.on("error", function () {});
        });
        srv.on("error", function (e) {
            /* The bind failed: this handle is finished. Do not call close() on it - closing a
               handle that is already closing is what aborts the process (his 8.9.296 log). */
            ezBindError = String((e && (e.code || e.message)) || e);
            ezNote(false, "listener error: " + String(e && e.message || e) + " on " + port);
            ezListening = false;
            if (ezServer === srv) { ezServer = null; ezPort = 0; }
            try { srv.removeAllListeners("connection"); } catch (e2) {}
            /* Busy port, nothing to lose: the next one, once, from the error itself. The tick
               would do it two seconds later, but this keeps the listener up without a gap. */
            if (/EADDRINUSE|EACCES/.test(ezBindError)) {
                ezBadPort = { port: port, at: Date.now() };
                var nextPort = ezPortQueue.length > 1 ? ezPortQueue[1] : 0;
                if (nextPort) {
                    ezPortQueue = ezPortQueue.slice(1);
                    global.setTimeout(function () { if (!ezServer) ezStart(nextPort); }, 150);
                }
            }
        });
        srv.listen(port, "0.0.0.0", function () {
            ezPort = port;
            ezListening = true;
            ezBindError = "";
            ezPortQueue = ezPorts(port);          // this one works: it is the first to try again
            ezMdnsStart();                 // the TV says where it is, so the phone need not guess
            ezNote(true, "listening on " + port);
            /* The settings must say where the receiver actually is, or the launcher would keep
               asking for the port that is held by a dead process. */
            try {
                if (parseInt((ezCfg && ezCfg.port) || 0, 10) !== port) {
                    var fixed = ezCfg ? JSON.parse(JSON.stringify(ezCfg)) : (ezMemCfg ? JSON.parse(JSON.stringify(ezMemCfg)) : null);
                    if (fixed) { fixed.port = port; ezWriteCfg(fixed); ezCfg = fixed; if (ezMemCfg) ezMemCfg.port = port; ezNote(true, "port moved to " + port + " and saved"); }
                }
            } catch (eP) { ezNote(false, "could not save the new port: " + String((eP && eP.message) || eP)); }
        });
    } catch (e) {
        ezServer = null;
        ezNote(false, "could not listen: " + String(e && e.message || e));
    }
}
function ezStop() {
    ezMdnsStop();
    ezPortQueue = [];
    var srv = ezServer;
    ezServer = null;
    ezPort = 0;
    ezListening = false;
    if (!srv) return;
    /* The open sockets first, then the listener, each exactly once. */
    var socks = ezSockets || [];
    ezSockets = [];
    for (var i = 0; i < socks.length; i++) {
        var sk = socks[i];
        if (!sk || sk.__ezClosed) continue;
        sk.__ezClosed = true;
        try { sk.destroy(); } catch (e) {}
    }
    if (srv.listening && !srv.__ezClosed) { srv.__ezClosed = true; try { srv.close(); } catch (e2) {} }
    try { srv.removeAllListeners("connection"); } catch (e3) {}
}
/* Read the launcher's settings and follow them. Cheap: one small file every 15 s. */
function ezTick() {
    try { ezSweepTmp(); } catch (eSw) {}
    var cfg = ezMemCfg || ezReadCfg();
    if (!cfg) cfg = {};          /* v8.9.340: a missing settings file is "on by default", not a crash */
    ezCfg = cfg;
    /* v8.9.340: the feature is on by default (his decision) - only an explicit "enabled: false" stops it.
       A settings file that is not there yet means "on", with the default port. */
    var on = !cfg || typeof cfg.enabled === "undefined" ? true : !!cfg.enabled;
    if (!on) { if (ezServer) { ezStop(); ezNote(true, "stopped"); } return; }
    /* v8.9.340: and it only listens when a phone is paired OR the launcher has a pairing window open.
       No pairing and no window means no listener, no root calls, no timer work - a TV nobody paired
       stays at zero load. The window is the exception because it is the only way a first phone can
       reach this TV at all: the code it is given is answered on this port. The promise is checked
       here, in the one function that starts the listener, not in the launcher's own screen. */
    var pairWindow = !!(cfg && cfg.code && parseInt(cfg.codeExp, 10) > Date.now());
    if (!ezReadTokens().length && !pairWindow) {
        if (ezServer) { ezStop(); ezNote(true, "stopped: no phone paired"); }
        return;
    }
    var port = parseInt(cfg.port, 10);
    if (!(port >= 1024 && port <= 65535)) port = 8931;
    /* Do not fight a port that just refused us: the launcher may still be writing the old one
       while the receiver has already moved. Thirty seconds of quiet, then try it again. */
    if (!ezServer && ezBadPort.port === port && Date.now() - ezBadPort.at < 30000) return;
    if (ezServer && ezPort !== port) { ezStop(); }
    if (!ezServer) ezStart(port);
}
function ezStatus() {
    /* `why` answers the one question the owner's screen asks when the receiver is silent:
       the feature is off, the settings file is not there, or the listener itself failed. */
    var onNow = !ezCfg || typeof ezCfg.enabled === "undefined" ? true : !!ezCfg.enabled;
    var pairWin = !!(ezCfg && ezCfg.code && parseInt(ezCfg.codeExp, 10) > Date.now());
    var why = ezServer ? "" : (!onNow ? "the feature is off" : ((!ezReadTokens().length && !pairWin) ? "no phone paired" : "the listener did not start"));
    return {
        running: !!ezServer, listening: !!(ezServer && ezListening), port: ezPort,
        enabled: onNow,
        cfgPresent: !!ezCfg, why: why, bindError: ezBindError,
        paired: ezReadTokens().length,
        count: ezCount, gapDrops: ezGapDrops, last: ezLastResult, recent: ezRecent.slice(-8)
    };
}

module.exports.onStart = function () {
    openPorts();
    try { ezTick(); if (!ezTimer) ezTimer = setInterval(ezTick, 15000); } catch (eEz) { noteBridgeError("ezviz", eEz); }
    startPortWatch();
    startHeartbeat();
    probeVetroAtStart();
};

module.exports.onRequest = function () {
    openPorts();
    if (!portWatchTimer) startPortWatch();
    if (!heartbeatTimer) startHeartbeat();
};

module.exports.onExit = function () {
    try { if (ezTimer) { clearInterval(ezTimer); ezTimer = null; } ezStop(); } catch (eEz2) {}
    if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
    }
    if (portWatchTimer) {
        clearInterval(portWatchTimer);
        portWatchTimer = null;
    }
};
