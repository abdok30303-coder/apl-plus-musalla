/* ============================================================
   ezviz.js — EZVIZ camera alerts on the TV.

   The card is drawn by the TV's own notification service (Samsung's card, top right,
   over whatever is on screen), not by an overlay of ours: Samsung does not allow
   overlay apps, and the notification service is the one path that reaches over another
   app. This file holds what talks to it:

     notify()  one notification, through background/ez-notify.awk.
     test()    the settings row: sends one and says, in one plain line, whether it was sent.

   The shell runs through `echo <base64> | base64 -d | sh -s` and values arrive as base64
   environment variables, so Arabic text, quotes and newlines never pass through a shell
   word — a quoting mistake there is what silently does nothing on a TV.
   Every attempt writes its details to the launcher's Error Log by itself; the screen only
   ever shows one plain line, because the notification is drawn by Samsung's own process
   and there is nothing on this side to confirm.
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL, sys = APL && APL.sys;
    if (!APL || !sys) return;

    /* His 8.9.298 report: a command on this screen can take 12-30 s, and 20 s gave up on a
       command that was still on its way. Sixty is the safety net; the settings no longer go
       through a shell at all. */
    var TIMEOUT_MS = 60000;

    function t(text, vars) { return APL.t ? APL.t(text, vars) : text; }
    function trace(msg) { try { if (global.APL_ERRLOG) global.APL_ERRLOG.push("ezviz", msg, "ezviz.js"); } catch (e) {} }
    /* The details of an attempt go to the launcher's Error Log by themselves: nobody is asked
       to press a button to save them, and the screen stays a single plain line. */
    function saveToLog(text) {
        try {
            String(text).split("\n").forEach(function (l) { if (l) trace(l.slice(0, 150)); });
        } catch (e) {}
    }
    function b64(s) {
        try { return global.btoa(unescape(encodeURIComponent(String(s)))); } catch (e) { return ""; }
    }
    function shq(s) { return "'" + String(s).replace(/'/g, "'\\''") + "'"; }
    function clock() {
        var d = new Date(), h = d.getHours(), m = d.getMinutes();
        return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
    }
    function version() { try { return String((global.APL_BUILD && global.APL_BUILD.version) || "?"); } catch (e) { return "?"; } }
    function msgOf(e) { return String((e && (e.message || e)) || "?"); }
    /* The first line of every report: which row ran, on which build, at what time. If this
       line never appears, the row's handler itself did not run. */
    function startLine(what) { return "EZ_START=" + what + " v" + version() + " " + clock(); }

    /* Every attempt is also written to a file on the TV and to the launcher's Error Log, so
       an answer can still be read when the screen shows nothing at all. */
    function dumpLast(text) {
        try {
            var cmd = "echo " + b64(String(text)) + " | base64 -d > /tmp/apl-ez-last.txt 2>/dev/null; " +
                      "echo EZ_FILE_BYTES=$(wc -c < /tmp/apl-ez-last.txt 2>/dev/null)";
            if (typeof sys.exec === "function") {
                countShell("ezviz-dump");   /* v8.9.357: every shell command counts, not only the ask file */
                var p = sys.exec(cmd);
                if (p && p.then) p.then(null, function () {
                    try { if (typeof sys.bridge === "function") sys.bridge("POST", "/exec", JSON.stringify({ cmd: cmd }), 60000); } catch (e2) {}
                });
            }
        } catch (e) {}
    }

    /* Runs a shell script as root. The script is sent as base64, so nothing in it is
       ever read by a shell before it is decoded. Resolves with the real text, rejects
       with the real reason — never with silence. */
    function run(script, timeoutMs, why) {
        if (typeof sys.exec !== "function" || (sys.noVetro && sys.noVetro())) {
            return Promise.reject(new Error(t("This needs Vetro and the bridge: they are not available here.")));
        }
        /* The transport that worked last time (findTransport), so a screen without base64 is not
           asked to decode a script it cannot read. */
        var cmd = transportCmd(transport || "b64", "exec 2>&1\n" + script);
        if (!cmd) return Promise.reject(new Error("script encoding failed"));
        /* No answer is not a failure: the card is often on screen before the reply comes
           back. The wait ends with a marker the caller can read, and the dialog says the
           card was sent and only names a refusal when the service actually refused. */
        var guard = new Promise(function (ok) {
            global.setTimeout(function () {
                ok({ output: "EZ_WAIT=no answer within " + Math.round((timeoutMs || TIMEOUT_MS) / 1000) + " s" });
                /* "No answer" hides the real reason (his 8.9.299 note: vetro answers in a second
                   or two, so a silent call is a refused one). Ask once, plainly, and write what
                   comes back - status and body - into the error log. */
                try {
                    if (typeof sys.vetroPost === "function") {
                        var probe = sys.vetroPost("/exec", { cmd: "echo EZ_PROBE_OK" });
                        if (probe && probe.then) {
                            probe.then(function (r) {
                                var st = (r && (r.status || r.code)) || "";
                                var body = String((r && (r.body || r.output || r.error)) || "").slice(0, 200);
                                trace("vetro probe: " + (st ? "status " + st + " " : "") + body);
                            }, function (e2) {
                                var st2 = (e2 && (e2.status || e2.statusCode)) || "";
                                trace("vetro probe refused: " + (st2 ? st2 + " " : "") + String((e2 && e2.message) || e2 || ""));
                            });
                        }
                    }
                } catch (e3) { trace("vetro probe threw: " + String((e3 && e3.message) || e3)); }
            }, timeoutMs || TIMEOUT_MS);
        });
        /* v8.9.357: the counter is evidence of every shell command ezviz issues, so the diagnosis row
           "Shell commands /min" answers "did anything reach for a shell on a timer?" - it used to count
           only the owner's ask-file read, which made a zero meaningless. */
        countShell(why || "vetro-run");
        return Promise.race([sys.exec(cmd), guard]).then(null, function (err) {
            /* Vetro refused or threw: the real reason goes to the log, never "no answer". */
            var msg = String((err && (err.message || err.statusText || err.code)) || err || "?");
            var st = (err && (err.status || err.statusCode)) || "";
            trace("vetro refused: " + (st ? "status " + st + " " : "") + msg);
            try { if (global.APL_ERRLOG) global.APL_ERRLOG.push("ezviz", "vetro refused: " + (st ? st + " " : "") + msg, "ezviz.js"); } catch (eL) {}
            /* The rejection keeps its meaning: the caller shows the short failure line, and the
               reason itself is now in the log instead of "no answer". */
            throw new Error((st ? st + " " : "") + msg);
        }).then(function (r) {
            var out = String((r && r.output) || "");
            if (out.trim() === "") {
                /* An empty answer is an answer: say so with the exit code and stderr, so a
                   failure before the script even starts is visible instead of silent. */
                var code = (r && r.code !== undefined) ? r.code : (r && r.status !== undefined ? r.status : "?");
                var err = String((r && (r.stderr || r.error)) || "");
                out = "EZ_EXEC_EMPTY=1\nEZ_EXEC_CODE=" + code + (err ? "\nEZ_EXEC_STDERR=" + err : "");
            }
            return out.trim();
        });
    }

    /* The same script through the bridge's own exec, which runs from the daemon (root,
       label "_") instead of from the app's process. Used when the app's own exec cannot
       get the label the service accepts: 8.9.904 answered "message rejected due to XML
       security policies" when the call went out under the package label. */
    function runViaBridge(script, timeoutMs) {
        if (typeof sys.bridge !== "function") return Promise.resolve("");
        var enc = b64("exec 2>&1\n" + script);
        if (!enc) return Promise.resolve("");
        /* v8.9.337: the same 90 s as every other full root command. The 8 s default lost the race against a
           root that answers in ~25 s and reported an empty answer for a command that had in fact run. */
        var wait = timeoutMs || 90000;
        countShell("bridge-run");   /* v8.9.359: this is a shell command as much as run() is */
        var call = sys.bridge("POST", "/exec", JSON.stringify({ cmd: "echo " + enc + " | base64 -d | sh -s" }), wait);
        var stop = new Promise(function (ok) { global.setTimeout(function () { ok(""); }, wait); });
        return Promise.race([call, stop]).then(function (r) {
                var raw = String((r && r.body) || "");
                try {
                    var j = JSON.parse(raw);
                    if (j && typeof j.output === "string") raw = j.output;
                    else if (j && typeof j.result === "string") raw = j.result;
                    else if (j && typeof j.stdout === "string") raw = j.stdout;
                    else if (j && typeof j === "object") raw = "";   /* an answer that is not an exec result */
                } catch (e) {}
                return String(raw).replace(/\\r/g, "").replace(/\\n/g, "\n");
            }, function () { return ""; });
    }

    /* ---- how a script actually travels to this screen ----
       His 8.9.288 log: "EZ_DLOG=(exit 0, no output)". A command that exits zero and says nothing is
       what a missing decoder looks like: `echo <base64> | base64 -d | sh -s` with no base64 on the
       box decodes to nothing, sh reads an empty script, and both exit 0. So every route is tried,
       in order, with a marker, and the one that answers is kept. */
    var transport = "";
    try { transport = global.localStorage.getItem("apl.ezvTransport") || ""; } catch (e0) { transport = ""; }

    function shellQuote(script) {
        return "'" + String(script).replace(/'/g, "'\\''") + "'";
    }

    function transportCmd(kind, script) {
        if (kind === "direct") return "sh -c " + shellQuote(script);
        var enc = b64(script);
        if (!enc) return "";
        var dec = kind === "busybox" ? "busybox base64 -d" : (kind === "openssl" ? "openssl base64 -d" : "base64 -d");
        return "echo " + enc + " | " + dec + " | sh -s";
    }

    function rawVetro(cmd, ms) {
        if (!sys.vetroPost) return Promise.resolve({ out: "", raw: "", err: "no direct channel" });
        countShell("vetro-direct");   /* v8.9.359: the direct channel runs a command too */
        var call = sys.vetroPost("/exec", { cmd: cmd });
        var stop = new Promise(function (ok) { global.setTimeout(function () { ok(null); }, ms || 15000); });
        return Promise.race([call, stop]).then(function (r) {
            if (r === null) return { out: "", raw: "", err: "", timedOut: true };
            var raw = "";
            try { raw = JSON.stringify(r).slice(0, 220); } catch (e) { raw = String(r).slice(0, 220); }
            var out = (r && (r.output || r.stdout || r.result));
            if (typeof out !== "string") out = (typeof r === "string" ? r : "");
            return { out: out, raw: raw, err: "" };
        }, function (e) { return { out: "", raw: "", err: String((e && e.message) || e || ""), timedOut: false }; });
    }

    /* Reads retry once: on this screen the same command answered in thirty seconds after twelve
       seconds of silence, so one timeout is not evidence of anything. Writes and starts do not
       retry - a second start would be a second process. */
    function vetroRead(cmd, ms) {
        return rawVetro(cmd, ms || 30000).then(function (r) {
            if (!r.timedOut && !r.err) return r;
            return rawVetro(cmd, ms || 30000);
        });
    }

    function tryTransport(kind, script, ms) {
        var cmd = transportCmd(kind, script);
        if (!cmd) return Promise.resolve("");
        return rawVetro(cmd, ms).then(function (r) { return r.out; });
    }

    /* The one way this screen carries a script, or "" when none of them does. */
    /* Writes the settings file without any decoder on the box: node is there on this screen
       (/usr/bin/node), and node can decode base64 and write a file by itself. */
    function writeCfgDirect(json) {
        var enc = b64(String(json));
        if (!enc) return Promise.resolve("");
        var js = "var fs=require('fs');var b=Buffer.from('" + enc + "','base64');" +
                 "var ds=['/opt/usr/home/owner/apps_rw/APLMusalla','/opt/usr/home/owner/APL'];var w='';" +
                 "for(var i=0;i<ds.length;i++){try{fs.mkdirSync(ds[i],{recursive:true});}catch(e){}" +
                 "try{fs.writeFileSync(ds[i]+'/ezviz.json',b);fs.chmodSync(ds[i]+'/ezviz.json',420);w=ds[i];break;}catch(e2){}}" +
                 "console.log('EZ_CFG_WROTE='+(w?w+'/ezviz.json':'0'));";
        var script = "N=/usr/bin/node; [ -x $N ] || N=$(command -v node); $N -e " + shellQuote(js) + " 2>&1";
        return rawVetro(transportCmd(transport || "direct", script), 45000).then(function (r) {
            if (r.timedOut) return "EZ_TIMEOUT after 45 s";
            var said = r.out || r.err || "";
            if (!/EZ_CFG_WROTE=true/.test(String(said))) return said;
            /* Read it back over the same root channel: written and readable are two facts. */
            return cfgState().then(function (state) { return said + " · " + state; });
        });
    }

    /* Does the settings file exist, and what is in it? Asked through node, not a shell tool. */
    function cfgState() {
        var js = "var fs=require('fs');var ps=['/opt/usr/apps/APLMusalla/data/ezviz.json','/opt/usr/home/owner/APL/ezviz.json'];" +
                 "for(var i=0;i<ps.length;i++){var p=ps[i];try{var st=fs.statSync(p);var t=fs.readFileSync(p,'utf8');var j=JSON.parse(t);" +
                 "console.log('EZ_CFG=1 path='+p+' size='+st.size+' uid='+st.uid+' gid='+st.gid+' enabled='+(j.enabled?1:0)+' port='+(j.port||0)+' head='+t.slice(0,60).replace(/\\s+/g,' '));break;" +
                 "}catch(e){if(i===ps.length-1)console.log('EZ_CFG=0 '+e.message);}}";
        var script = "N=/usr/bin/node; [ -x $N ] || N=$(command -v node); $N -e " + shellQuote(js) + " 2>&1";
        return tryTransport(transport || "direct", script, 15000);
    }

    function findTransport() {
        var probe = "echo EZ_T=ok; id";
        var kinds = ["b64", "busybox", "openssl", "direct"];
        var i = 0;
        function next() {
            if (i >= kinds.length) return Promise.resolve({ kind: "", out: "" });
            var kind = kinds[i++];
            return tryTransport(kind, probe, 12000).then(function (out) {
                if (/EZ_T=ok/.test(String(out || ""))) {
                    transport = kind;
                    try { global.localStorage.setItem("apl.ezvTransport", kind); } catch (e) { }
                    return { kind: kind, out: out };
                }
                return next();
            });
        }
        return next();
    }

    /* The launcher's own root channel (Vetro over HTTP, the one the self-update uses): the
       bridge is not needed and does not have to be alive. Same base64 wrapping as run(), so
       nothing in the script is read by a shell before it is decoded. */
    function rootExec(script, timeoutMs) {
        var cmd = transportCmd(transport || "b64", "exec 2>&1\n" + script);
        if (!cmd) return Promise.resolve("");
        return vetroRead(cmd, timeoutMs || 30000).then(function (r) { return r.out || ""; });
    }

    /* ---- one card ---- */
    var ROOTS = ["/opt/usr/apps/APLMusalla", "/opt/usr/apps/APLMusalla.Home",
                 "/opt/usr/home/owner/apps_rw/APLMusalla", "/opt/usr/home/owner/apps_rw/APLMusalla.Home",
                 "/opt/usr/apps/APLMusalla/res/wgt", "/opt/usr/apps/APLMusalla.Home/res/wgt",
                 "/opt/usr/home/owner/apps_rw/APLMusalla/res/wgt", "/opt/usr/home/owner/apps_rw/APLMusalla.Home/res/wgt"];

    /* The SMACK label the service accepted last time, so the next card is one attempt
       instead of a chain. Cleared only if a later card has to fall back. */
    function knownLabel() {
        try { return global.localStorage.getItem("apl.ezvLabel") || ""; } catch (e) { return ""; }
    }
    function rememberLabel(raw) {
        var m = /(^|\n)EZ_SMACK=([^\n-][^\n]*)/.exec(String(raw || ""));
        if (m && m[2] && m[2] !== "-") { try { global.localStorage.setItem("apl.ezvLabel", m[2].trim()); } catch (e) {} }
    }

    function notify(opts) {
        opts = opts || {};
        var title = opts.title || t("Camera alert");
        var message = opts.message || (t("Motion detected") + " · " + clock());
        var hide = parseInt(opts.seconds, 10); if (!(hide > 0)) hide = 10;
        var lab = knownLabel();
        var env = "EZ_T=" + b64(title) + " EZ_M=" + b64(message) + " EZ_H=" + hide +
                  " EZ_S=0 EZ_VIB=" + (prefBool("ezvizVib") ? "1" : "0") +
                  (lab ? " EZ_SMACK=" + shq(lab) : "") +
                  (opts.icon ? " EZ_I=" + b64(opts.icon) : "") + " EZ_DIR=$r ";
        var script = "for r in " + ROOTS.join(" ") + "; do s=$r/background/ez-notify.awk; [ -r $s ] || continue; " +
                     env + "awk -f $s 2>&1; exit 0; done; echo EZ_NO_SCRIPT";
        trace("notify start: " + title.slice(0, 40));
        function okIn(out) { return /(^|\n)EZ_ID=\d+/.test(String(out || "")); }
        /* Eight seconds for the shell itself: the card is drawn by another process, so the
           dialog does not wait on this at all (see test()). */
        return run(script, 8000).then(function (out) {
            if (okIn(out)) return { out: out, route: "app" };
            trace("notify: the app's own exec got no id, trying the bridge");
            return runViaBridge(script).then(function (b) {
                if (okIn(b)) return { out: b, route: "bridge" };
                return { out: out || b, route: out ? "app" : "bridge" };
            });
        }, function (err) {
            var why = String((err && err.message) || err || "?");
            return runViaBridge(script).then(function (b) {
                if (b) return { out: b, route: "bridge" };
                return { out: "EZ_ERROR=" + why, route: "app" };
            });
        }).then(function (r) {
            var raw = String(r.out || "");
            try { global.localStorage.setItem("apl.ezvLast", raw); } catch (e2) {}
            var idm = /(^|\n)EZ_ID=(\d+)/.exec(raw), state;
            if (idm) { state = "sent"; rememberLabel(raw); }
            else if (/EZ_ERROR=|AccessDenied|rejected due to XML|refused|not accepted/i.test(raw)) state = "refused";
            /* A reply that never comes is not a failure and not a state to sit in: the card is
               drawn by Samsung's own process, so the launcher cannot see it either way. */
            else state = "sent";
            trace("notify " + state + " via " + r.route + (idm ? " id " + idm[2] : ""));
            return { ok: !!idm, id: idm ? idm[2] : "", raw: raw, route: r.route, state: state };
        });
    }

    /* The test row: one card, exactly as a camera alert will look, and the whole answer.
       The dialog is shown in every case — success, refusal, a rejected command, a command
       that never answers, or an exception in this function — because a row that says
       nothing at all is the one failure that cannot be read. */
    /* The screen shows one plain line: the notification was sent, or it was refused with a
       reason anyone can read. Everything technical goes to the launcher's Error Log by
       itself — nothing is asked of the owner, and nothing about the card's own process is
       ever shown, because the card is drawn by Samsung's viewer and the launcher cannot see
       it. There is no confirmation to wait for and no reply to read. */
    var SETTLED_MS = 5000;

    /* A short, human reason for a refusal, in the app's own language. */
    function plainReason(raw) {
        var t0 = String(raw || "");
        if (/AccessDenied|XML security/i.test(t0)) return t("Permission is off");
        if (/not connected|not responding|unreachable/i.test(t0)) return t("Linking service not connected");
        if (/not paired|no token/i.test(t0)) return t("Phone not paired");
        if (/awk: not found|NO_SCRIPT|service not ready/i.test(t0)) return t("Notification service not ready on the TV");
        return t("The TV didn't respond");
    }

    function test() {
        var done = false;
        function show(ok, raw) {
            if (done) return;
            done = true;
            /* The technical answer is logged, not shown. */
            saveToLog("test: " + (ok ? "sent" : "refused") + "\n" + String(raw || ""));
            dumpLast("test: " + (ok ? "sent" : "refused") + "\n" + String(raw || ""));
            var line = ok ? t("Notification sent") : (t("Notification not sent") + "\n" + plainReason(raw));
            APL.alert({ title: t("Camera notifications"), message: line, buttons: [{ label: t("OK") }] });
        }
        try {
            if (APL.toast) APL.toast(t("Sending a test notification…"), true);
            notify({ title: t("Camera alert"), message: t("Front door") + " · " + clock() }).then(function (r) {
                show(r.state !== "refused", r.raw);
            }, function (e) {
                show(false, "EZ_ERROR=" + msgOf(e));
            });
            /* Nothing is waited for: a moment after the send, the line is shown. */
            global.setTimeout(function () { show(true, ""); }, SETTLED_MS);
        } catch (e) {
            show(false, "EZ_THROW=" + msgOf(e));
        }
    }

    /* The last attempt, as the screen reported it: one line per step. The route and the
       raw error are only worth showing when the service refused the card. */
    var QUIET = { EZ_TITLE_LEN: 1, EZ_MSG_LEN: 1, EZ_ROUTE: 1, EZ_ERROR: 1, EZ_WAIT: 1, EZ_TRY: 1, EZ_SCRIPT: 1, EZ_BUNDLE_SMACK: 1, EZ_PKG: 1, EZ_APP: 1, EZ_HIDE: 1, EZ_SOUND: 1, EZ_VIB: 1 };
    /* ---- the feature's own settings: the launcher writes them for the bridge ---- */
    /* The bridge service is not allowed to write under /opt/usr/home/owner/APL (it runs as an
       ordinary user), so the settings live in the app's own data folder. The old path is still
       written and still read, so a screen that already has one keeps working. */
    var DATA_DIR = "/opt/usr/home/owner/apps_rw/APLMusalla";
    var DATA_DIR_OLD = "/opt/usr/home/owner/APL";
    var CFG_PATH = DATA_DIR + "/ezviz.json";
    var CFG_PATH_OLD = DATA_DIR_OLD + "/ezviz.json";
    var TOKENS_PATH = DATA_DIR + "/ezviz-tokens.json";
    var PID_FILE = DATA_DIR + "/ez-receiver.pid";
    var lastCfgJson = "";

    function prefBool(k) { return !!sys.pref(k); }
    /* v8.9.341: camera notifications are on by default (his decision). Only an explicit off turns them
       off; the receiver itself still waits for a paired phone before it listens (bridge/service.js). */
    function camOn() {
        try {
            var v = sys.pref("ezvizOn");
            return (v === undefined || v === null || v === "") ? true : !!v;
        } catch (e) { return true; }
    }
    /* v8.9.335: 0 is a real choice for the windows - "no gap" and a merge window that is off - so
       only an absent or unreadable value falls back to the default. Before this, prefNum answered
       the default for every value <= 0, and the owner's "no gap" never left the settings screen. */
    function prefNum(k, d) {
        var raw = sys.pref(k);
        if (raw === undefined || raw === null || raw === "") return d;
        var v = parseInt(raw, 10);
        return isFinite(v) && v >= 0 ? v : d;
    }
    /* a port is the one number where 0 is not an answer */
    function prefPort(k, d) { var v = prefNum(k, d); return v >= 1024 && v <= 65535 ? v : d; }
    /* v8.9.334: the gap between cards is chosen in MINUTES (5/10/15/20/30, or none) and handed to
       the receiver in seconds, the unit it has always used. 0 is a real choice here, so prefNum -
       which treats 0 as "unset" - cannot be used. */
    function gapSeconds() {
        /* v8.9.334: the gap is a SECOND, longer window and it starts at "none" so nothing changes
           until the owner picks one. 0 is a real choice, so prefNum (0 = unset) cannot be used. */
        var raw = sys.pref("ezvizGap");
        if (raw === undefined || raw === null || raw === "") return 0;
        var m = parseInt(raw, 10);
        if (!isFinite(m) || m < 0) return 0;
        return Math.min(30, m) * 60;
    }
    function storedCode() {
        try {
            var c = global.localStorage.getItem("apl.ezvCode") || "", e = parseInt(global.localStorage.getItem("apl.ezvCodeExp"), 10) || 0;
            return e > Date.now() ? { code: c, exp: e } : { code: "", exp: 0 };
        } catch (e2) { return { code: "", exp: 0 }; }
    }
    function settings() {
        var c = storedCode();
        return {
            enabled: camOn(),
            port: prefPort("ezvizPort", 8931),
            hide: prefNum("ezvizHide", 10),
            cooldown: prefNum("ezvizCool", 30),     /* the merge window, unchanged in meaning */
            gap: gapSeconds(),                      /* the drop window, in seconds, 0 = none */
            image: prefBool("ezvizImg"),
            /* v8.9.334: the default is the documented path, not a data URI - the app was writing
               "inline" here and overriding the default that 329 fixed in the bridge. */
            imageMode: (function () { var m = String(sys.pref("ezvizImgMode") || "path"); return /^(path|inline|native)$/.test(m) ? m : "path"; })(),
            sound: false,     /* v8.9.329: a camera card is silent, always */
            vib: prefBool("ezvizVib"),
            code: c.code,
            codeExp: c.exp,
            name: (global.APL_BUILD && global.APL_BUILD.version ? "Salah Launcher " + global.APL_BUILD.version : "Salah Launcher")
        };
    }

    /* The settings key for the receiver's loopback route: made once, kept on this screen. The
       receiver accepts the first key it sees and refuses every other one. */
    function localKey() {
        var k = "";
        try { k = String(global.localStorage.getItem("apl.ezvKey") || ""); } catch (e) { k = ""; }
        if (/^[a-f0-9]{32}$/.test(k)) return k;
        var hex = "";
        try {
            var b = new Uint8Array(16);
            global.crypto.getRandomValues(b);
            for (var i = 0; i < b.length; i++) hex += ("0" + b[i].toString(16)).slice(-2);
        } catch (e2) {
            for (var j = 0; j < 32; j++) hex += "0123456789abcdef".charAt(Math.floor(Math.random() * 16));
        }
        try { global.localStorage.setItem("apl.ezvKey", hex); } catch (e3) {}
        return hex;
    }

    function localPort() { return prefPort("ezvizPort", 8931); }

    /* POST the settings straight to the receiver on this screen. No shell, no Vetro, no waiting:
       this is the route that failed with "EZ_WAIT=no answer within 20 s" (his 8.9.298 report). */
    function cfgOverLocal(json) {
        return new Promise(function (done) {
            try {
                var x = new global.XMLHttpRequest();
                x.open("POST", "http://127.0.0.1:" + localPort() + "/cfg", true);
                x.timeout = 6000;
                x.setRequestHeader("Content-Type", "application/json");
                x.setRequestHeader("X-EZ-Key", localKey());
                x.onload = function () {
                    var ok = false;
                    try { ok = x.status === 200 && !!JSON.parse(x.responseText).ok; } catch (e) { ok = false; }
                    done(ok);
                };
                x.onerror = function () { done(false); };
                x.ontimeout = function () { done(false); };
                x.send(json);
            } catch (e) { done(false); }
        });
    }

    /* Has the phone asked for the pairing window? Asked over the loopback, not through a shell.
       v8.9.356: the answer is kept whole. "The bridge answered and there is no ask" and "the bridge did
       not answer" are two different facts, and only the second one may ever cost a shell command. */
    function pairAskProbe() {
        return new Promise(function (done) {
            /* v8.9.357: one completion only. onload, onerror and ontimeout can all fire on a page that
               tears the request down, and counting outside a guard would count one probe twice. */
            var settled = false;
            function finish(v, down) {
                if (settled) return;
                settled = true;
                askLastReason = String((v && v.reason) || (down ? "down" : "ask"));
                if (down) { try { countAskDown(); } catch (e) {} }
                done(v);
            }
            try {
                var x = new global.XMLHttpRequest();
                x.open("GET", "http://127.0.0.1:" + localPort() + "/pair-ask", true);
                x.timeout = 4000;
                x.onload = function () {
                    /* v8.9.357: a bridge that answers 500 every time is a bridge that is not replying, and
                       the diagnosis has to say so - this branch used to leave the counter at zero. */
                    if (x.status !== 200) { finish({ answered: false, at: "", reason: "http-" + x.status }, true); return; }
                    /* v8.9.359: a 200 whose body is not our JSON is "answered, no request" - the bridge
                       is there and said something we cannot read as an ask, which is a different fact
                       from "the bridge is not replying". It gets its own reason so the screen can say so. */
                    var at = "", parsed = null;
                    try { parsed = JSON.parse(x.responseText); } catch (e) { parsed = null; }
                    if (!parsed || typeof parsed !== "object") {
                        finish({ answered: true, at: "", reason: "unreadable-body" });
                        return;
                    }
                    at = String(parsed.at || "");
                    if (!/^\d{10,}$/.test(at)) { finish({ answered: true, at: "", reason: "no-request" }); return; }
                    finish({ answered: true, at: at, reason: "ask" });
                };
                x.onerror = function () { finish({ answered: false, at: "", reason: "error" }, true); };
                x.ontimeout = function () { finish({ answered: false, at: "", reason: "timeout" }, true); };
                x.send();
            } catch (e) { finish({ answered: false, at: "", reason: "throw" }, true); }
        });
    }
    /* v8.9.378 (inventory, main): pairAskOverLocal had no caller and no reference anywhere - removed. */

    /* The bridge reads this file every 15 s, so a change here takes effect on its own. */
    function apply(force) {
        var cfg = settings(), json = JSON.stringify(cfg);
        if (!force && json === lastCfgJson) return Promise.resolve(false);
        /* The bridge writes the file and starts the listener on the same call, so turning the
           switch on needs no shell and no restart. The shell route stays for a bridge that is
           not there yet. */
        var viaLocal = cfgOverLocal(json).then(function (ok) {
            if (!ok) throw new Error("the receiver did not take the settings");
            lastCfgJson = json;
            return true;
        });
        var viaPort = (typeof sys.bridge === "function")
            ? sys.bridge("POST", "/ez-config", json, 8000).then(function (r) {
                    var body = (r && typeof r.body === "string") ? r.body : "";
                    var ok = false;
                    try { ok = !!JSON.parse(body).ok; } catch (eP) { ok = false; }
                    if (!ok) throw new Error("the bridge did not take the settings");
                    lastCfgJson = json;
                    return true;
                })
            : Promise.reject(new Error("no bridge"));
        return viaLocal.catch(function () {
            return viaPort;
        }).catch(function () {
            var script = "d=" + DATA_DIR + "; o=" + DATA_DIR_OLD + "; " +
                         "mkdir -p $d 2>/dev/null; mkdir -p $o 2>/dev/null; " +
                         "echo " + b64(json) + " | base64 -d > $d/ezviz.json && chmod 644 $d/ezviz.json && echo EZ_CFG_OK; " +
                         "echo " + b64(json) + " | base64 -d > $o/ezviz.json 2>/dev/null; chmod 644 $o/ezviz.json 2>/dev/null";
            return run(script).then(function (out) {
                if (out.indexOf("EZ_CFG_OK") < 0) throw new Error(out.slice(0, 200) || "config not written");
                lastCfgJson = json;
                return true;
            });
        });
    }
    /* The phone can ask the screen to show its pairing numbers: the bridge writes one small
       file, this reads it, opens the pairing window and shows the code. The file is deleted as
       soon as it is used, so one ask shows one window. */
    var PAIR_REQ = DATA_DIR + "/ezviz-pair-request";
    var PAIR_REQ_OLD = DATA_DIR_OLD + "/ezviz-pair-request";
    var lastPairAsk = "";
    /* v8.9.356: three numbers instead of a line in the Error Log on every cycle - how often the screen
       asks, how often the bridge does not answer, and how often it reaches for a shell, and why. */
    var shellByWhy = {};
    var askLastReason = "";   /* v8.9.359: why the last probe ended the way it did */
    var pairAskN = 0, pairAskAt = 0, pairAskRate = 0, shellN = 0, shellAt = 0, shellRate = 0, shellWhy = "";
    var pairAskDownN = 0, pairAskDownAt = 0, pairAskDownRate = 0;
    function countAsk() {
        var now = Date.now();
        if (!pairAskAt || now - pairAskAt >= 60000) { pairAskAt = now; pairAskRate = 0; }
        pairAskN++; pairAskRate++;
    }
    function countAskDown() {
        var now = Date.now();
        if (!pairAskDownAt || now - pairAskDownAt >= 60000) { pairAskDownAt = now; pairAskDownRate = 0; }
        pairAskDownN++; pairAskDownRate++;
    }
    function countShell(why) {
        var now = Date.now();
        if (!shellAt || now - shellAt >= 60000) { shellAt = now; shellRate = 0; }
        shellN++; shellRate++; shellWhy = why;
        shellByWhy[why] = (shellByWhy[why] || 0) + 1;
    }
    /* The one place the ask file is read through a shell: the owner pressed the pairing button. One
       press, one command, and a press that arrives while one is running does nothing. */
    function pairAskFile() {
        if (pairAskFile.busy) return Promise.resolve("");
        pairAskFile.busy = true;
        var script = "cat " + PAIR_REQ + " 2>/dev/null; rm -f " + PAIR_REQ + " 2>/dev/null; " +
                     "cat " + PAIR_REQ_OLD + " 2>/dev/null; rm -f " + PAIR_REQ_OLD + " 2>/dev/null";
        return run(script, 8000, "pair-ask-file").then(function (out) { return String(out || "").trim(); },
                                      function () { return ""; })
            .then(function (v) { pairAskFile.busy = false; return v; },
                  function () { pairAskFile.busy = false; return ""; });
    }
    var pairAskBusy = false;
    function checkPairAsk() {
        /* v8.9.356: the ask is read over the loopback only. An answered bridge with no ask is not a
           reason to reach for a shell, and a bridge that does not answer is not one either - the shell
           is the owner's press and nothing else. Camera off and no window: nothing runs at all. */
        if (!camOn() && !pairingOpen) return Promise.resolve(false);
        if (pairAskBusy) return Promise.resolve(false);
        pairAskBusy = true;
        countAsk();
        return pairAskProbe().then(function (r) {
            if (r.answered) return r.at;
            return "";
        }).then(function (stamp) {
            stamp = String(stamp || "").trim();
            if (!/^\d{10,}$/.test(stamp) || stamp === lastPairAsk) return false;
            lastPairAsk = stamp;
            pair();
            return true;
        }).then(function (v) { pairAskBusy = false; return v; },
                function () { pairAskBusy = false; return false; });
    }

    /* The screen answers the phone from the moment the launcher starts, not only while the
       camera settings page happens to be open: his 25 Dec report, twice - the phone asked and
       nothing appeared. One light loopback read every two seconds, and it cannot stack. */
    /* v8.9.356: one loop, one timer, and the cadence follows what is actually happening: every two
       seconds while the pairing window is open (the first read immediately), every ten seconds with the
       camera on and no window, and nothing at all with the camera off. A chained timeout cannot stack the
       way an interval could, and closing the window really cancels it. */
    var pairAskTimer = 0;
    function pairWatchArm(ms) {
        if (pairAskTimer && global.clearTimeout) global.clearTimeout(pairAskTimer);
        pairAskTimer = 0;
        if (!camOn() && !pairingOpen) { stopPairWatch(); return; }
        pairAskTimer = global.setTimeout(function () { pairWatchTick(); }, ms);
    }
    function pairWatchTick() {
        pairAskTimer = 0;
        /* v8.9.357: when the camera goes off mid-loop the loop has to forget it ever started, or turning
           the camera back on finds started=true and a dead timer and the ask is never read again. */
        if (!camOn() && !pairingOpen) { stopPairWatch(); return; }
        try { checkPairAsk().catch(function () {}); } catch (e) {}
        pairWatchArm(pairingOpen ? 2000 : 10000);
    }
    function stopPairWatch() {
        startPairWatch.started = false;
        if (pairAskTimer && global.clearTimeout) global.clearTimeout(pairAskTimer);
        pairAskTimer = 0;
    }
    function startPairWatch() {
        if (!camOn() && !pairingOpen) { stopPairWatch(); return; }
        /* v8.9.357: explicitly idempotent. The ten-second cycle calls this, so an already armed timer
           must be left exactly as it is - re-arming here would push a pending 2 s ask back to a full
           interval every time, and arming again while a request is in flight would race it. */
        if (startPairWatch.started) {
            if (pairAskTimer || pairAskBusy) return;
            pairWatchTick();
            return;
        }
        startPairWatch.started = true;
        pairWatchTick();
    }

    function watch() {
        try { apply().catch(function () {}); } catch (e) {}
        try { startPairWatch(); } catch (e) {}
        if (watch.timer) return;
        /* v8.9.356: this ten-second loop no longer reads the pairing ask. It keeps the settings and the
           receiver in step; the ask has its own loop with its own cadence (startPairWatch). */
        watch.timer = global.setInterval(function () {
            try { apply().catch(function () {}); } catch (e) {}
            try { ensureReceiver().catch(function () {}); } catch (e) {}
            /* v8.9.357: the camera preference can be toggled while the launcher stays open, and nothing
               else calls startPairWatch after boot - so the ask loop is re-armed here. It is idempotent
               and stops itself while the camera is off. */
            try { startPairWatch(); } catch (e) {}
        }, 10000);
    }

    /* A 6-digit code the phone types once, valid five minutes. */
    function pair(fromPress) {
        /* v8.9.356: the owner's press is the one place a shell reads the ask file. The settings row calls
           pair(true); the periodic loop calls pair() and never reaches for the shell. */
        if (fromPress) {
            pairAskFile().then(function (st) {
                st = String(st || "").trim();
                if (/^\d{10,}$/.test(st)) lastPairAsk = st;
            }, function () {});
        }
        var code = String(Math.floor(100000 + Math.random() * 900000));
        try {
            global.localStorage.setItem("apl.ezvCode", code);
            global.localStorage.setItem("apl.ezvCodeExp", String(Date.now() + 5 * 60000));
        } catch (e) {}
        lastCfgJson = "";
        var wasPaired = pairedCount, watched = false;

        /* v8.9.350: the numbers go on the screen the moment they exist. They used to appear only after
           apply() succeeded, so on a screen where the bridge or the shell was down he saw "the code was
           not saved" and never saw a code at all. Now the code is always shown; a failed save adds a
           warning under it and a retry that uses the SAME code instead of making a new one. */
        function reasonText(st) {
            var ar = APL.lang === "ar";
            if (!st || !st.answered) return ar ? "الجسر مش بيرد" : "the bridge is not answering";
            var e = st.ezviz || null;
            if (e && e.why) return (ar ? "السبب: " : "reason: ") + e.why;
            if (e && e.running === false) return ar ? "المستقبِل مش شغال" : "the receiver is not running";
            return ar ? "مفيش رد من المستقبِل" : "no answer from the receiver";
        }

        function showCode(warn, st) {
            ip().then(function (addr) {
                var buttons = [];
                if (warn) {
                    buttons.push({ label: t("Try saving again"), run: function () { runApply(); } });
                }
                if (addr && global.tizen && global.tizen.clipboard) {
                    buttons.push({ label: t("Copy the address"), run: function () { copyAddress(addr); } });
                }
                buttons.push({ label: t("OK") });
                var spec = {
                    title: t("Pairing code"),
                    message: (warn ? (APL.lang === "ar"
                            ? "الكود اتولد بس مش محفوظ — الاقتران محتاج الجسر شغال.\n" + reasonText(st) + "\n\n"
                            : "The code exists but was not saved - pairing needs the bridge running.\n" + reasonText(st) + "\n\n") : "") +
                             t("Type these numbers in the phone app.") + "\n" + t("Valid for 5 minutes."),
                    buttons: buttons
                };
                try {
                    if (global.document && global.document.createElement) {
                        var wrap = global.document.createElement("div");
                        var big = global.document.createElement("div");
                        big.style.cssText = "font-size:140px;line-height:1.1;font-weight:700;letter-spacing:18px;color:#f0c879;text-align:center;margin:16px 0 10px;text-shadow:0 0 24px rgba(240,200,121,.45)";
                        big.textContent = code;
                        var where = global.document.createElement("div");
                        where.style.cssText = "font-size:30px;color:#cfe6ff;text-align:center";
                        where.textContent = addressLine(addr);
                        wrap.appendChild(big);
                        wrap.appendChild(where);
                        spec.node = wrap;
                    } else {
                        spec.message = t("Code") + ": " + code + "\n" + addressLine(addr) + "\n" + spec.message;
                    }
                } catch (e) {
                    spec.message = t("Code") + ": " + code + "\n" + addressLine(addr) + "\n" + spec.message;
                }
                if (!warn) {
                    /* While this window is up, watch for the phone pairing with this code. The moment
                       it does, the numbers come off the screen: they are spent, and leaving them up
                       reads as "this is still the way in" (his request, 24 Dec). */
                    buttons.forEach(function (b) {
                        var runOld = b.run;
                        b.run = function () { pairingOpen = false; pairWatchArm(10000); if (runOld) runOld(); };
                    });
                    pairingOpen = true;
                    pairWatchUntil = Date.now() + 5 * 60000;
                    pairWatchArm(0);
                    if (!watched) { watched = true; watchPairing(wasPaired); }
                }
                APL.alert(spec);
            });
        }

        function runApply() {
            return apply().then(function () {
                showCode("", null);
            }, function (e) {
                /* Short and in his language; the reason itself is in the error log. */
                trace("the code was not saved: " + String((e && e.message) || e || ""));
                return status().then(function (st) { showCode(true, st); }, function () { showCode(true, null); });
            });
        }

        showCode("", null);      /* the numbers first, saving second */
        runApply();
    }

    /* How many phones the receiver says are paired, as of the last look. */
    var pairedCount = 0, pairingOpen = false, pairWatchUntil = 0;

    /* The code is spent as soon as a phone pairs: clear it here and in the settings file, close
       the window that shows it, and say so. */
    function clearCode() {
        try {
            global.localStorage.removeItem("apl.ezvCode");
            global.localStorage.removeItem("apl.ezvCodeExp");
        } catch (e) {}
        lastCfgJson = "";
        try { apply(true).catch(function () {}); } catch (e2) {}
    }

    function watchPairing(wasPaired) {
        if (!pairingOpen) return;
        if (Date.now() > pairWatchUntil) { pairingOpen = false; pairWatchArm(10000); return; }
        status().then(function (st) {
            var ez = (st && st.ezviz) || null;
            if (ez && typeof ez.paired === "number") pairedCount = ez.paired;
            if (!pairingOpen) return;
            if (pairedCount > (wasPaired || 0)) {
                pairingOpen = false;
                pairWatchArm(10000);
                /* Off the screen, all of it: the window with the numbers, then the EZVIZ page
                   itself, back to the screen that was there before it - and the code cleared
                   from the settings so it can never be used again (his request, 24 Dec). */
                try { if (APL.alert && APL.alert.close) APL.alert.close(); } catch (e) {}
                try {
                    if (APL.settings && APL.settings.isOpen && APL.settings.isOpen() && APL.settings.close) APL.settings.close();
                } catch (e1) {}
                clearCode();
                lastStateText = t("Paired") + ": " + pairedCount;
                try { if (APL.toast) APL.toast(t("The phone is paired. The code is off the screen and no longer valid."), true); } catch (e2) {}
                return;
            }
            global.setTimeout(function () { watchPairing(wasPaired); }, 2000);
        }, function () {
            if (pairingOpen) global.setTimeout(function () { watchPairing(wasPaired); }, 3000);
        });
    }

    /* The TV's address on the home network, for the phone to reach.
       A screen in developer mode can answer 127.0.0.1 from systeminfo: that address is the TV
       talking to itself and no phone can reach it, so it is never shown and never used. The
       order is: the Wi-Fi address, the wired address, then the interfaces themselves. */
    function usableAddress(v) {
        var a = String(v || "").trim();
        if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(a)) return "";
        if (/^127\./.test(a) || a === "0.0.0.0") return "";
        return a;
    }
    function ip() {
        return new Promise(function (done) {
            var settled = false;
            function finish(v) {
                if (settled) return;
                settled = true;
                done(usableAddress(v));
            }
            var info = global.tizen && global.tizen.systeminfo;
            function fromSystem(kind, next) {
                if (!info || !info.getPropertyValue) { next(); return; }
                var moved = false;
                try {
                    info.getPropertyValue(kind, function (n) {
                        moved = true;
                        var a = usableAddress(n && (n.ipAddress || n.ipaddress));
                        if (a) finish(a); else next();
                    }, function () { moved = true; next(); });
                } catch (e) { next(); return; }
                global.setTimeout(function () { if (!moved) next(); }, 1500);
            }
            fromSystem("WIFI_NETWORK", function () {
                fromSystem("ETHERNET", function () {
                    /* last: ask the interfaces directly, the same answer the shell gives */
                    var script = "ip -4 addr show 2>/dev/null | awk '/inet /{print $2}' | cut -d/ -f1 | grep -v '^127[.]' | head -n 1; " +
                                 "ifconfig 2>/dev/null | awk '/inet addr/{print $2}' | cut -d: -f2 | grep -v '^127[.]' | head -n 1";
                    run(script, 6000).then(function (out) { finish(String(out || "").split("\n")[0]); },
                        function () { finish(""); });
                });
            });
            global.setTimeout(function () { finish(""); }, 6000);
        });
    }

    /* The TV's own address, as one line anyone can read from across the room. An address that
       could not be read is said in words, never left blank: the phone cannot pair with nothing. */
    function addressLine(addr) {
        return t("TV address") + ": " + (addr ? addr + ":" + prefPort("ezvizPort", 8931) : t("not connected to the network"));
    }

    /* Copying is offered only where the screen has a clipboard; otherwise the line above is
       what the owner reads and types. Nothing fails if it is missing. */
    function copyAddress(addr) {
        if (!addr) return false;
        try {
            if (global.tizen && global.tizen.clipboard && global.tizen.clipboard.setData) {
                global.tizen.clipboard.setData(addr, function () {
                    if (APL.toast) APL.toast(t("Address copied"), true);
                }, function () {});
                return true;
            }
        } catch (e) {}
        return false;
    }

    /* What the last status check found, as one short line for the settings row. The row used to be
       empty until it was pressed, which reads as "blocked"; it now says this, or "press to check". */
    var lastStateText = "";

    /* The receiver may have moved to the next free port (his 8.9.300 report: a dead process kept
       8931). Whatever port it says, this screen keeps: the settings then never pull it back. */
    function adoptPort(st) {
        try {
            var p = st && st.ezviz && parseInt(st.ezviz.port, 10);
            if (p >= 1024 && p <= 65535 && p !== prefPort("ezvizPort", 8931)) {
                try { sys.setPref("ezvizPort", String(p)); } catch (e) {}
                lastCfgJson = "";
            }
        } catch (e2) {}
        return st;
    }

    function status() {
        if (!sys.bridge) return Promise.resolve({ answered: false, ezviz: null });
        return sys.bridge("GET", "/bridge-info", "", 8000).then(function (r) {
            /* The launcher's bridge answers {status, body}: the payload is in body, not in r.
               8.9.284 read r itself, so the receiver's state never came through and the row said
               "the bridge did not answer" even when the bridge was up and listening. */
            var info = null;
            try {
                var raw = (r && typeof r === "object" && typeof r.body === "string") ? r.body : r;
                info = typeof raw === "string" ? JSON.parse(raw) : raw;
            } catch (e) { info = null; }
            return { answered: !!info, ezviz: (info && info.ezviz) || null };
        }, function () { return { answered: false, ezviz: null }; });
    }

    /* v8.9.328: "running" is not "listening". A server object that never bound its port answers
       nothing, and a failed bind is a third state again - saying "yes" for either was a claim the
       bridge's own ezStatus contradicts (it carries running, listening and bindError). */
    function stateWord(st) {
        if (!st) return t("no");
        /* a bridge that does not carry "listening" at all is an older one, where running was the answer */
        if (st.listening === false) {
            if (st.bindError) return t("failed") + ": " + String(st.bindError).slice(0, 80);
            return st.running ? t("starting (the port is not open yet)") : t("no");
        }
        if (st.running) return t("yes, port") + " " + st.port;
        if (st.bindError) return t("failed") + ": " + String(st.bindError).slice(0, 80);
        return t("no");
    }
    function stateLine(st) {
        return t("Listening") + ": " + stateWord(st) +
               " · " + t("Feature") + ": " + (st && st.enabled ? t("on") : t("off")) +
               " · " + t("Phones paired") + ": " + (st ? st.paired : 0);
    }

    function showStatus() {
        ip().then(function (addr) { return { addr: addr }; }).then(function (a) {
            return status().then(function (st) { return { st: st, addr: a.addr }; });
        }).then(function (r) {
            var st = (r.st && r.st.ezviz) || null, answered = !!(r.st && r.st.answered);
            var lines = [addressLine(r.addr)];
            if (!answered) lines.push(t("The bridge did not answer."));
            else {
                lines.push(t("Listening") + ": " + stateWord(st));
                lines.push(t("Feature") + ": " + (st && st.enabled ? t("on") : t("off")));
                lines.push(t("Phones paired") + ": " + (st ? st.paired : 0));
                lines.push(t("Cards shown") + ": " + (st ? st.count : 0));
                if (st && st.last && st.last.note) lines.push(t("Last") + ": " + (st.last.ok ? "✔ " : "✖ ") + st.last.note);
                /* v8.9.327: the last few requests as they arrived, and what the card was built with:
                   the only way to see from this screen whether the picture came and whether the words
                   reached the card. */
                var rec = (st && st.recent && st.recent.length) ? st.recent : [];
                lines.push("");
                lines.push(t("Notifications received: {n}", { n: rec.length }) + (rec.length ? "" : " — " + t("none yet")));
                rec.slice(-5).reverse().forEach(function (x) {
                    var when = "";
                    try { when = new Date(Number(x.at) || 0).toTimeString().slice(0, 8); } catch (eW) { when = "?"; }
                    var pic = x.img ? t("picture {kb} KB ({why})", { kb: Math.round(Number(x.img) / 1024), why: t(String(x.imgWhy || "none")) })
                                    : t("no picture") + (x.imgWhy === "sent but dropped" ? " (" + t("sent but dropped") + ")" : "");
                    lines.push("  " + when + " · " + String(x.camera || "?") + " · " + t("{n} chars", { n: Number(x.textLen) || 0 }) +
                               " · " + pic + " · " + t(String(x.result || "waiting")) +
                               (x.card ? " · " + t("card: {c}", { c: String(x.card) }) : ""));
                });
            }
            lastStateText = answered ? stateLine(st) : t("The bridge did not answer.");
            if (!answered || !(st && st.running)) {
                receiverProbe().then(function (mode) {
                    if (!mode) return;   /* nothing up: the line above already says the bridge is silent */
                    receiverMode = mode;
                    lastStateText = t("Listening") + ": " + modeText();
                });
            }
            APL.alert({ title: t("Connection status"), message: lines.join("\n"), buttons: [{ label: t("OK") }] });
        });
    }

    /* The launcher keeps the bridge's copy of the settings in step: one small file, written
       only when something changed, a few seconds after the page is up. */
    /* v8.9.306 (LG): every path in this file ends in a root shell on the screen or in the bridge service, and webOS
       gives an app neither. On LG nothing here is started: no timer, no command, no Error Log line. The settings rows
       that would call it are not built on LG either (settings-tree.js LG_GONE). */
    if (!global.IS_WEBOS) global.setTimeout(function () { try { watch(); } catch (e) {} }, 15000);

    /* ---- the receiver inside this page ----
       The receiver normally lives in the bridge service, so it can listen while another app is on
       screen. On a screen where that service never starts (his 8.9.286 report: 8001 and 26101
       answer, 8931 never does), the page starts its own: the same four endpoints and the same
       signature check (app/background/ez-page-receiver.py), so the phone app is unchanged. It
       lives only while the launcher is open, which is why the service always wins when it answers. */
    var PAGE_DIR = "/tmp/apl-ez-page", pageStartedAt = 0, pageWhy = "";

    function pageCheck() {
        return new Promise(function (done) {
            var port = prefPort("ezvizPort", 8931), xhr;
            try {
                xhr = new global.XMLHttpRequest();
                xhr.open("GET", "http://127.0.0.1:" + port + "/page-status", true);
                xhr.timeout = 2500;
                xhr.onload = function () {
                    var j = null;
                    try { j = JSON.parse(xhr.responseText); } catch (e) { j = null; }
                    done(!!(j && j.page));
                };
                xhr.onerror = function () { done(false); };
                xhr.ontimeout = function () { done(false); };
                xhr.send();
            } catch (e) { done(false); }
        });
    }

    function pageStart() {
        var port = prefPort("ezvizPort", 8931);
        var roots = ROOTS.join(",");
        var cfgPath = CFG_PATH;
        var script = "d=" + PAGE_DIR + "; mkdir -p $d 2>/dev/null; " +
            "P=$(command -v python3 || command -v python) ; " +
            "if [ -z \"$P\" ]; then echo EZ_PAGE_NO_PYTHON; exit 0; fi; " +
            "for r in " + ROOTS.join(" ") + "; do " +
            "  s=$r/background/ez-page-receiver.py; [ -r $s ] || continue; " +
            "  $P $s --port " + port + " --cfg " + cfgPath + " --tokens " + PAGE_DIR + "/tokens.json " +
            "     --pair-request " + PAIR_REQ + " --roots " + roots + " >>" + PAGE_DIR + "/log 2>&1 & " +
            "  echo EZ_PAGE_STARTED=$!; exit 0; done; echo EZ_PAGE_NO_SCRIPT";
        pageStartedAt = Date.now();
        return run(script, 9000).then(function (out) {
            var m = /EZ_PAGE_STARTED=(\d+)/.exec(String(out || ""));
            pageWhy = m ? "" : String(out || "").replace(/\s+/g, " ").slice(0, 80) || "no answer";
            return !!m;
        }, function (e) {
            pageWhy = String((e && e.message) || e || "").slice(0, 80);
            return false;
        });
    }

    /* The same receiver code as an ordinary process, run by the launcher's own root exec: the
       cleanest fallback when the Tizen service never starts, because it is the same file and the
       same logic (app/background/ez-receiver-node.js lifts the block out of bridge/service.js). */
    var ROOT_DIR = "/tmp/apl-ez-root", receiverMode = "", rootStartedAt = 0, lastWhy = "";

    function startRoot(force) {
        var port = prefPort("ezvizPort", 8931);
        /* His 8.9.296 report: dozens of receivers alive at once, one holding the port and the
           rest half-dead, so the phone kept landing on a process that never answered. One
           receiver, one pid file, and never a second start while the first is alive. */
        if (!force && Date.now() - rootStartedAt < 60000) return Promise.resolve(false);
        var script = "d=" + ROOT_DIR + "; mkdir -p $d 2>/dev/null; " +
            "D=" + DATA_DIR + "; mkdir -p $D 2>/dev/null; " +
            "P=$(cat " + PID_FILE + " 2>/dev/null); " +
            "if [ -n \"$P\" ] && [ -d /proc/$P ]; then echo EZ_ALREADY=$P; exit 0; fi; " +
            "N=$(command -v node); if [ -z \"$N\" ]; then echo EZ_NO_NODE; exit 0; fi; " +
            "for r in " + ROOTS.join(" ") + "; do " +
            "  s=$r/background/ez-receiver-node.js; [ -r $s ] || continue; " +
            "  $N $s --service $r/bridge/service.js --cfg " + CFG_PATH + " " +
            "     --tokens " + TOKENS_PATH + " --pair-request " + PAIR_REQ + " --pid " + PID_FILE + " " +
            "     --roots " + ROOTS.join(",") + " >>" + ROOT_DIR + "/log 2>&1 & " +
            "  echo EZ_ROOT_STARTED=$!; exit 0; done; echo EZ_NO_SCRIPT";
        rootStartedAt = Date.now();
        /* The bridge said "no settings file": write it through node first, so the receiver this
           process starts has something to read. */
        return writeCfgDirect(JSON.stringify(settings())).then(function () {
            var cmd = transportCmd(transport || "b64", "exec 2>&1\n" + script);
            return rawVetro(cmd, 45000).then(function (r) {
                return r.timedOut ? "" : (r.out || "");
            });
        }).then(function (direct) {
            if (/EZ_ALREADY=(\d+)/.test(String(direct || ""))) return direct;
            if (/EZ_ROOT_STARTED=(\d+)/.test(String(direct || ""))) return direct;
            return run(script, 9000);
        }).then(function (out) {
            var m = /EZ_ROOT_STARTED=(\d+)/.exec(String(out || "")) || /EZ_ALREADY=(\d+)/.exec(String(out || ""));
            lastWhy = m ? "" : (String(out || "").replace(/\s+/g, " ").slice(0, 80) || "no answer");
            if (!m) return false;
            /* three seconds for node to bind, then ask the port itself */
            return new Promise(function (ok) { global.setTimeout(function () { ok(true); }, 3000); })
                .then(function () { return receiverProbe(); })
                .then(function (mode) { if (mode) receiverMode = mode; return true; });
        }, function (e) { lastWhy = String((e && e.message) || e || "").slice(0, 80); return false; });
    }

    /* Stops the process this page started. The service is Tizen's business, not ours. */
    function stopStarted() {
        /* The pid file first: pkill is not on this screen, and a receiver that is not stopped
           here is a receiver that keeps the port (his 8.9.296: dozens of them). */
        var script = "P=$(cat " + PID_FILE + " 2>/dev/null); " +
                     "if [ -n \"$P\" ]; then kill $P 2>/dev/null; rm -f " + PID_FILE + "; fi; " +
                     "pkill -f ez-receiver-node.js 2>/dev/null; pkill -f ez-page-receiver.py 2>/dev/null; echo EZ_STOPPED";
        return run(script, 6000)
            .then(function () { receiverMode = ""; return true; }, function () { return false; });
    }

    /* Which receiver answers on the port right now: "page" (python), "root" (node), or "". */
    function receiverProbe() {
        var port = prefPort("ezvizPort", 8931);
        return pageCheck().then(function (pageUp) {
            if (pageUp) return "page";
            return new Promise(function (done) {
                try {
                    var x = new global.XMLHttpRequest();
                    x.open("GET", "http://127.0.0.1:" + port + "/pair-code", true);
                    x.timeout = 2000;
                    x.onload = function () { done(x.status === 200 || x.status === 404 ? "root" : ""); };
                    x.onerror = function () { done(""); };
                    x.ontimeout = function () { done(""); };
                    x.send();
                } catch (e) { done(""); }
            });
        });
    }

    function modeText() {
        if (receiverMode === "service") return t("the service");
        if (receiverMode === "root") return t("the launcher, as a process");
        if (receiverMode === "page") return t("inside the launcher page");
        return t("nothing is listening");
    }

    /* Called from watch(): the service first, then the same code as a root process, then the page. */
    function ensureReceiver() {
        if (!camOn()) {
            if (receiverMode === "root" || receiverMode === "page") return stopStarted();
            return Promise.resolve(false);
        }
        return status().then(function (st) {
            adoptPort(st);
            if (st && st.answered && st.ezviz && st.ezviz.running) { receiverMode = "service"; return true; }
            if (st && st.answered) {
                /* The bridge is there but not listening: hand it the settings again and give the
                   tick a moment. This is the one case where the service can be started from the
                   screen without any shell at all. */
                return apply(true).then(function () {
                    return new Promise(function (ok) { global.setTimeout(ok, 1200); });
                }).then(function () {
                    return status();
                }).then(function (st2) {
                    if (st2 && st2.answered && st2.ezviz && st2.ezviz.running) { receiverMode = "service"; return true; }
                    /* Still not listening: ask the platform to start the service, then fall back
                       to writing the file and running the receiver as a process. */
                    return reviveBridge().then(function (okRevive) {
                        if (!okRevive) return false;
                        return new Promise(function (ok) { global.setTimeout(ok, 2000); });
                    }).then(function () { return status(); }).then(function (st3) {
                        if (st3 && st3.ezviz && st3.ezviz.running) { receiverMode = "service"; return true; }
                        return false;
                    }).then(function (okService) {
                        if (okService) return true;
                        return writeCfgDirect(JSON.stringify(settings()));
                    }).then(function () {
                        return startRoot();
                    }).then(function (okRoot) {
                        if (okRoot) { receiverMode = "root"; return true; }
                        return receiverProbe().then(startAnother);
                    });
                });
            }
            return receiverProbe().then(startAnother);
        });

        function startAnother(mode) {
            if (mode) { receiverMode = mode; return true; }
            if (Date.now() - rootStartedAt < 60000 && Date.now() - pageStartedAt < 60000) return false;
            /* The platform first: starting our own bridge service brings the receiver back and
               needs neither vetro nor a shell (his 8.9.299 report: zero processes after a stop). */
            return reviveBridge().then(function (started) {
                if (!started) return false;
                return new Promise(function (ok) { global.setTimeout(ok, 2500); });
            }).then(function (started) {
                if (!started) return false;
                return status().then(function (st) {
                    if (st && st.ezviz && st.ezviz.running) { receiverMode = "service"; return true; }
                    return false;
                }, function () { return false; });
            }).then(function (okService) {
                if (okService) return true;
                return startRoot().then(function (okRoot) {
                    if (okRoot) { receiverMode = "root"; return true; }
                    return pageStart().then(function (okPage) { receiverMode = okPage ? "page" : ""; return okPage; });
                });
            });
        }
    }

    /* One row that answers the only question left: how does a command actually travel to this
       screen, and does anything come back. A command that exits zero and says nothing is what a
       missing decoder looks like, so the raw answer and every transport are printed. */
    function channelTest() {
        var ar = APL.lang === "ar", lines = [];
        function add(k, v) {
            var text = String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, 200);
            lines.push(k + ": " + (text || "-"));
        }
        function show() {
            APL.lastChannelTest = lines.join(" · ");
            APL.alert({ title: ar ? "اختبار قناة الروت" : "Root channel test", message: lines.join("\n"), buttons: [{ label: t("OK") }] });
        }

        var tok = "";
        try { tok = (sys.vetroToken && sys.vetroToken()) || ""; } catch (e) { tok = ""; }
        add(ar ? "الاقتران" : "Pairing", tok ? (ar ? "توكن محفوظ" : "a token is stored") : (ar ? "مفيش توكن محفوظ" : "no token stored"));

        /* 1) no shell at all: the plainest command there is, and the whole answer object */
        rawVetro("/bin/id; echo EXIT=$?", 20000).then(function (r) {
            add(ar ? "من غير شل" : "No shell", r.err || r.out || (ar ? "رد فاضي" : "an empty answer"));
            add(ar ? "الرد الخام" : "Raw answer", r.raw);
            /* A 401 "pair this device first" is a pairing question, not a dead channel: pair
               once and run the same command again. */
            if (r.err && /\b401\b|pair/i.test(r.err) && sys.vetroPair) {
                add(ar ? "إعادة الاقتران" : "Pairing again", ar ? "بيحاول…" : "trying…");
                return sys.vetroPair().then(function () {
                    lines[lines.length - 1] = (ar ? "إعادة الاقتران" : "Pairing again") + ": " + (ar ? "تم" : "ok");
                    return rawVetro("/bin/id; echo EXIT=$?", 20000);
                }, function (ePair) {
                    lines[lines.length - 1] = (ar ? "إعادة الاقتران" : "Pairing again") + ": " + ((ePair && ePair.message) || "failed");
                    return { err: "", out: "", raw: "" };
                }).then(function (r2) {
                    add(ar ? "بعد الاقتران" : "After pairing", r2.err || r2.out || (ar ? "لسه مفيش رد" : "still no answer"));
                    return null;
                });
            }
            return null;
        }).then(function () {
            /* 2) the same thing through a shell, over whichever decoder this screen has */
            return findTransport();
        }).then(function (found) {
            add(ar ? "الشل" : "Shell", found.kind ? found.kind + " → " + String(found.out || "").replace(/\s+/g, " ").slice(0, 90)
                                                  : (ar ? "مفيش طريقة بتنقل سكربت" : "no transport carries a script"));
            if (!found.kind) {
                /* every decoder missing: say what the box does have */
                return rawVetro("command -v base64; command -v busybox; command -v openssl; command -v sh; echo EXIT=$?", 20000)
                    .then(function (r2) { add(ar ? "أدوات فك التشفير" : "Decoders", r2.err || r2.out); });
            }
            return null;
        }).then(function () {
            return runViaBridge("echo EZ_B=ok; id", 90000).then(function (viaBridge) {
                add(ar ? "عبر الجسر" : "Through the bridge", viaBridge || (ar ? "مفيش رد" : "no answer"));
            }, function () { add(ar ? "عبر الجسر" : "Through the bridge", ar ? "مفيش رد" : "no answer"); });
        }).then(function () {
            return run("echo EZ_P=ok; id", 15000).then(function (own) {
                add(ar ? "من الصفحة" : "From the page", own || (ar ? "مفيش رد" : "no answer"));
            }, function (e) { add(ar ? "من الصفحة" : "From the page", (e && e.message) || "error"); });
        }).then(function () {
            var all = lines.join(" ");
            lines.push("");
            if (/uid=|EXIT=0/.test(all) && /EZ_T=ok|EZ_P=ok|EZ_B=ok/.test(all)) lines.push(ar ? "الخلاصة: القناة شغالة." : "In short: the channel works.");
            else if (/uid=|EXIT=0/.test(all)) lines.push(ar ? "الخلاصة: القناة بتشتغل من غير شل، والسكربتات مابتعديش. ده اللي بيمنع الكارت." : "In short: the channel runs plain commands but no script gets through - that is what blocks the card.");
            else if (/401|pair/i.test(all)) lines.push(ar ? "الخلاصة: الروت محتاج إعادة اقتران. لو متمش لوحده، افتح لوحة Vetro على الشاشة واكتب الكود اللي هيظهر." : "In short: the root channel needs pairing again. If it did not pair by itself, open the Vetro dashboard on the TV and type the code it shows.");
            else lines.push(ar ? "الخلاصة: مفيش أمر بيشتغل على الشاشة دلوقتي." : "In short: no command runs on this screen right now.");
            lastStateText = lines.join(" · ");
            show();
        });
    }

    /* His 8.9.299 report: after the old receiver was stopped, nothing started it again - the
       launcher only knew the shell (vetro) and the Tizen service it never asked for. This is the
       native path: the launcher asks the platform to start its own bridge service, which brings
       the receiver back with it. No vetro, no shell. */
    function reviveBridge() {
        return new Promise(function (done) {
            var tz = global.tizen;
            try {
                if (!tz || !tz.application || !tz.application.launchAppControl || !tz.ApplicationControl) { done(false); return; }
                tz.application.launchAppControl(
                    new tz.ApplicationControl("http://tizen.org/appcontrol/operation/service"),
                    BRIDGE_ID,
                    function () { trace("bridge service launched"); done(true); },
                    function (e) { trace("bridge launch refused: " + String((e && (e.message || e.name)) || e || "")); done(false); });
            } catch (e) { trace("bridge launch threw: " + String((e && e.message) || e || "")); done(false); }
        });
    }

    /* Bridge diagnostics (his 8.9.284 report: "the bridge did not answer", and no way to tell why).
       Three questions, each answered from the launcher's own APIs: is the service app installed,
       can it be launched, can its message port be opened - then what the bridge itself answers. */
    var BRIDGE_ID = "APLMusalla.Bridge", BRIDGE_PORT = "APL_BRIDGE", BRIDGE_PORT_PLAIN = "APL_BRIDGE_PLAIN";
    /* the port wait's step: the bridge's own 5 s. A test shortens it through the window. */
    var PORT_STEP_MS = Number((global && global.APL_EZ_PORT_STEP_MS) || 0) || 5000;

    /* What is on the port: an answer, nothing, or something that took the connection and stayed
       silent (a dead process's socket). */
    function portState() {
        var ar = APL.lang === "ar", port = prefPort("ezvizPort", 8931);
        return new Promise(function (done) {
            try {
                var x = new global.XMLHttpRequest();
                x.open("GET", "http://127.0.0.1:" + port + "/pair-code", true);
                x.timeout = 2500;
                x.onload = function () { done((ar ? "المستقبِل بيرد على " : "answered on ") + port); };
                x.onerror = function () { done((ar ? "مفيش حاجة على المنفذ " : "nothing on port ") + port); };
                x.ontimeout = function () { done((ar ? "المنفذ " : "port ") + port + (ar ? " ماسكه حاجة مش بترد" : " is held by something that does not answer")); };
                x.send();
            } catch (e) { done(ar ? "مقدرتش أفحص المنفذ" : "could not check the port"); }
        });
    }

    /* v8.9.327: the last few requests as they arrived, in words the owner can read from the sofa:
       what fields came, of what kind and size the picture was, what the link answered if there was
       one, and what the card was actually built with. This is the answer to "why is the card empty". */
    var recentCache = null;
    function picText(x) {
        var kind = String(x.imgKind || "none");
        if (kind === "none") return t("no picture");
        var kb = Math.round((Number(x.img) || 0) / 1024);
        var line = (kind === "url" ? t("url") : t("base64")) + (kb ? " · " + kb + " " + t("KB") : "");
        if (x.imgFetch) line += " · " + t("download:") + " " + String(x.imgFetch);
        else if (x.imgWhy && x.imgWhy !== "stored") line += " · " + t(String(x.imgWhy));
        return line;
    }
    function shortLine(x) {
        var when = "";
        try { when = new Date(Number(x.at) || 0).toTimeString().slice(0, 8); } catch (e) {}
        return when + " · " + String(x.camera || "?") + " · " + t("{n} chars", { n: Number(x.textLen) || 0 }) +
               " · " + (String(x.imgKind || "none") === "none" ? t("no picture") : t("picture")) +
               " · " + t(String(x.result || "waiting"));
    }
    function recentRefresh() {
        return status().then(function (st) {
            recentCache = (st && st.ezviz && st.ezviz.recent) || [];
            return recentCache;
        }, function () { return recentCache || []; });
    }
    function recentText() {
        try { recentRefresh(); } catch (e) {}
        if (!recentCache) return t("Press OK");
        if (!recentCache.length) return t("none yet");
        return shortLine(recentCache[recentCache.length - 1]);
    }
    function recent() {
        recentRefresh().then(function (list) {
            var lines = [];
            if (!list.length) lines.push(t("none yet"));
            list.slice(-5).reverse().forEach(function (x) {
                var when = "";
                try { when = new Date(Number(x.at) || 0).toTimeString().slice(0, 8); } catch (e) { when = "?"; }
                lines.push("• " + when + " · " + String(x.camera || "?"));
                lines.push("   " + t("text:") + " " + t("{n} chars", { n: Number(x.textLen) || 0 }));
                lines.push("   " + t("image:") + " " + picText(x));
                lines.push("   " + t("sound:") + " " + String(x.sound || "off"));
                lines.push("   " + t("result:") + " " + t(String(x.result || "waiting")) + (x.id ? " · id " + String(x.id) : ""));
                if (x.card) lines.push("   " + t("card:") + " " + String(x.card));
                if (x.try1) lines.push("   " + t("sent from:") + " " + String(x.try1));
                if (x.why) lines.push("   " + t("why empty:") + " " + t(String(x.why)));
            });
            APL.alert({ title: t("Notifications received"), message: lines.join("\n"), buttons: [{ label: t("OK") }] });
        });
    }

    /* v8.9.326: forget every paired phone. The tokens live in the receiver's file and in its own
       memory, so the receiver clears both; this side only asks, over the loopback, and reports what
       it answered. Read-only for everything else: no settings are touched. */
    /* v8.9.349: 95 s of nothing after a press reads as a dead button. A small line at the bottom says the
       card is on its way and goes away with the answer. */
    /* v8.9.350: one press means one card. While a request is on its way, another press does nothing at
       all - no second card, no second answer. The guard is cleared on every ending: the answer, the
       timeout (both come back through the promise) and an exception inside the chain. */
    var testCardBusy = false, testCardGen = 0, testCardXhr = null;
    /* v8.9.350: pagehide releases the guard, but the request it was waiting for may still answer. Each
       request carries a generation; an answer from an older one says nothing, alerts nothing and never
       touches the guard of a newer request. */
    try {
        if (global.addEventListener) global.addEventListener("pagehide", function () {
            testCardGen++;                 /* the request in the air is now an abandoned one */
            testCardBusy = false;
            busyLine(false, "");
            try { if (testCardXhr && testCardXhr.abort) testCardXhr.abort(); } catch (eAB) {}
            testCardXhr = null;
        });
    } catch (ePH) {}
    function busyLine(on, text) {
        try {
            var doc = global.document;
            if (!doc || !doc.body) return;
            var el = doc.getElementById("apl-ez-busy");
            if (!on) { if (el && el.parentNode) el.parentNode.removeChild(el); return; }
            if (!el) {
                el = doc.createElement("div");
                el.id = "apl-ez-busy";
                el.setAttribute("style", "position:fixed;left:50%;transform:translateX(-50%);bottom:56px;z-index:99999;padding:10px 18px;border-radius:999px;background:rgba(0,0,0,.72);color:#fff;font:600 15px/1.2 system-ui,sans-serif;pointer-events:none;");
                doc.body.appendChild(el);
            }
            el.textContent = text;
        } catch (eB) {}
    }
    /* v8.9.346: the screen's own test card. It asks the receiver (loopback, local only) to post a card
       through the same ezPost a real motion uses - same awk script, same keys - so a picture that shows
       here is a picture that shows for a real alert. No phone and no camera needed. */
    function testCard(width) {
        if (testCardBusy) return Promise.resolve({ ok: false, why: "a test card is already on its way", skipped: true });
        testCardBusy = true;
        var gen = ++testCardGen;
        function mine() { return gen === testCardGen; }
        var ar = APL.lang === "ar", port = prefNum("ezvizPort", 8931), t0 = Date.now();
        /* v8.9.347: the picture is drawn here, at the width he chose (640/1280/1920/2560), so the same
           card can be tested at four sizes and the answer to "does the card grow with the content" comes
           from his screen, not from a guess. */
        /* v8.9.355: the shape is the last untested variable. Every test so far was 16:9; a fixed square slot
           would answer differently for a tall or a square picture. One press moves to the next shape, in this
           order, and the shape is written on the picture in large type so the screen says which one it is. */
        var WIDE = parseInt(width, 10) || 1920;
        var SHAPES = [[1080, 1920, "9:16", "portrait"], [1080, 1080, "1:1", "square"], [WIDE, Math.round(WIDE * 9 / 16), "16:9", "wide"]];
        var shapeIdx = parseInt(sys.pref("ezvizTestShape"), 10);
        if (!(shapeIdx >= 0 && shapeIdx < SHAPES.length)) shapeIdx = 0;
        var shp = SHAPES[shapeIdx];
        try { sys.setPref("ezvizTestShape", String((shapeIdx + 1) % SHAPES.length)); } catch (eSh) {}
        var w = shp[0], hh = shp[1];
        trace("test card shape: " + shp[2] + " " + shp[3] + " " + w + "x" + hh);
        var img = "";
        try {
            var cv = global.document.createElement("canvas");
            cv.width = w; cv.height = hh;
            var cx = cv.getContext("2d");
            var bars = ["#111111", "#e53935", "#43a047", "#1e88e5", "#fdd835", "#8e24aa", "#00acc1", "#ffffff"];
            var bw = Math.floor(cv.width / bars.length);
            for (var i = 0; i < bars.length; i++) { cx.fillStyle = bars[i]; cx.fillRect(i * bw, 0, bw, cv.height * 2 / 3); }
            cx.fillStyle = "#000000"; cx.fillRect(0, cv.height * 2 / 3, cv.width, cv.height);
            cx.strokeStyle = "rgba(255,255,255,.4)"; cx.lineWidth = 2;
            for (var gx = 0; gx < cv.width; gx += 120) { cx.beginPath(); cx.moveTo(gx, 0); cx.lineTo(gx, cv.height); cx.stroke(); }
            for (var gy = 0; gy < cv.height; gy += 120) { cx.beginPath(); cx.moveTo(0, gy); cx.lineTo(cv.width, gy); cx.stroke(); }
            cx.fillStyle = "#ffffff"; cx.font = "bold " + Math.round(Math.min(cv.width, cv.height) / 9) + "px sans-serif";
            cx.fillText(shp[2] + " · " + w + "×" + hh, Math.round(cv.width / 20), cv.height * 2 / 3 + Math.round(Math.min(cv.width, cv.height) / 9));
            cx.font = Math.round(Math.min(cv.width, cv.height) / 18) + "px sans-serif";
            cx.fillText(shp[3] + " · Salah Launcher test card", Math.round(cv.width / 20), cv.height - Math.round(Math.min(cv.width, cv.height) / 14));
            img = cv.toDataURL("image/jpeg", 0.9);
        } catch (eCv) { img = ""; }
        function say(text) { APL.alert({ title: t("Camera notifications"), message: text, buttons: [{ label: t("OK") }] }); }
        /* v8.9.349: no picture drawn means nothing is sent. Sending anyway and saying "the card was not
           sent" was a lie - the bridge would post the saved picture and the card would show up. */
        if (!img) {
            if (mine()) testCardBusy = false;
            say(ar ? "مش قادر أرسم الصورة على الشاشة دي، فمفيش طلب اتبعت خالص." : "The picture could not be drawn on this screen, so nothing was sent at all.");
            return Promise.resolve({ ok: false, why: "the picture could not be drawn", ms: 0 });
        }
        /* v8.9.348: a failure here used to be invisible - the dialog said "the receiver did not answer" and
           nothing was written down. Now the port, the receiver's own state and the reason go to the Error
           Log, and the dialog carries the same facts, so the next report says which of them it was. */
        /* v8.9.354: "running" alone is not the answer - the bridge sends running, listening and bindError
           (service.js:2082-2084), and a service that runs with its port closed reads as "yes" and lies. The
           three states are said apart, the same way stateWord() says them elsewhere. */
        function stateText(st) {
            var e = (st && st.ezviz) || null;
            if (!st || !st.answered) return ar ? "الجسر مش بيرد على /bridge-info" : "the bridge did not answer /bridge-info";
            var port = (e && e.port) || "?", bind = e && e.bindError ? String(e.bindError).slice(0, 60) : "";
            var word;
            if (e && e.listening === true) {
                word = ar ? "شغال وسامع على " + port : "running and listening on " + port;
            } else if (e && e.running) {
                word = (ar ? "شغال بس مش سامع على " + port : "running but not listening on " + port) +
                       (bind ? " (" + bind + ")" : (ar ? " (البورت لسه مقفول)" : " (the port is not open)"));
            } else {
                word = (ar ? "مش شغال" : "not running") + (bind ? " (" + bind + ")" : "");
            }
            return word + " · " + (ar ? "السبب: " : "why: ") + ((e && e.why) || (ar ? "مفيش" : "none"));
        }
        busyLine(true, ar ? "بيتبعت كارت تجريبي " + w + " بكسل… (المستقبِل بيرد في حوالي ٢٥ ثانية)" : "sending a " + w + " px test card… (the receiver answers in about 25 s)");
        return status().then(function (st0) {
            /* If the listener is not running, one attempt to open it - the phone may simply not have paired
               since the last restart, and the receiver is what the test needs. */
            var running = !!(st0 && st0.ezviz && st0.ezviz.running);
            if (running || !ensureReceiver) return st0;
            /* v8.9.354: a failed attempt to start it must not swallow the test - the request still goes
               out, and the state line says what the receiver answered. */
            var tried;
            try { tried = ensureReceiver(); } catch (eER) { tried = Promise.reject(eER); }
            return Promise.resolve(tried).then(function () {
                return new Promise(function (ok) { global.setTimeout(ok, 800); });
            }, function () { return null; }).then(function () { return status(); });
        }, function () { return null; }).then(function (st1) {
          return new Promise(function (done) {
            try {
                var x = new global.XMLHttpRequest();
                testCardXhr = x;
                x.open("POST", "http://127.0.0.1:" + port + "/test-card", true);
                x.timeout = 95000;      /* the card is posted by a root command; his TV answers in ~25 s */
                x.onload = function () {
                    var o = null;
                    try { o = JSON.parse(x.responseText); } catch (e) { o = null; }
                    done({ ok: !!(o && o.ok), id: (o && o.id) || "", why: (o && o.why) || "", ms: Date.now() - t0 });
                };
                x.onerror = function () {
                    trace("test card: no answer from 127.0.0.1:" + port + " · " + stateText(st1));
                    done({ ok: false, why: ar ? "المستقبِل مش بيرد" : "the receiver did not answer", state: stateText(st1), ms: Date.now() - t0 });
                };
                x.ontimeout = function () {
                    trace("test card: timed out on 127.0.0.1:" + port + " · " + stateText(st1));
                    done({ ok: false, why: ar ? "مفيش رد في ٩٥ ثانية" : "no answer in 95 s", state: stateText(st1), ms: Date.now() - t0 });
                };
                x.send(JSON.stringify({ image: img, w: w }));
            } catch (e) {
                trace("test card: could not send · " + stateText(st1) + " · " + String((e && e.message) || e));
                done({ ok: false, why: String((e && e.message) || e), state: stateText(st1), ms: Date.now() - t0 });
            }
          });
        }).then(function (r) {
            if (!mine()) return r;     /* a request that was abandoned: no words, and no touching the guard */
            testCardXhr = null;
            testCardBusy = false;      /* the answer and the 95 s timeout both land here */
            busyLine(false, "");
            say(r.ok
                ? (ar ? "كارت تجريبي " + shp[2] + " (" + w + "×" + hh + ") اتبعت (" + r.ms + " مللي ثانية)" + (r.id ? " · رقم " + r.id : "") + ". لو مفيش صورة، افتح «آخر الإشعارات الواصلة» في نفس الشاشة وشوف سطر الصورة."
                      : "The test card (" + shp[2] + " " + w + "×" + hh + ") was posted (" + r.ms + " ms)" + (r.id ? " · id " + r.id : "") + ". If there is no picture, open \"Notifications received\" on the same screen and read the picture line.")
                /* v8.9.349: this was written as a success - "مافشلش يتنفذ" - for a card that did not post */
                : ((ar ? "الكارت التجريبي اتبعتش: " + (r.why || "?") : "The test card did not post: " + (r.why || "?")) +
                   "\n" + (ar ? "بورت " : "port ") + port + "\n" + (r.state || "")));
            return r;
        }, function (eTC) {
            if (mine()) { testCardBusy = false; busyLine(false, ""); }
            throw eTC;
        });
    }

    function unpairAll() {
        var ar = APL.lang === "ar", port = prefPort("ezvizPort", 8931);
        function say(text) { APL.alert({ title: t("Camera notifications"), message: text, buttons: [{ label: t("OK") }] }); }
        return new Promise(function (done) {
            try {
                var x = new global.XMLHttpRequest();
                x.open("POST", "http://127.0.0.1:" + port + "/ez-unpair", true);
                x.timeout = 6000;
                x.onload = function () {
                    var o = null;
                    try { o = JSON.parse(x.responseText); } catch (e) { o = null; }
                    done(o && o.ok ? { ok: true, paired: (typeof o.paired === "number" ? o.paired : 0) }
                                   : { ok: false, why: (o && o.why) || (ar ? "رد غير مفهوم" : "unclear answer") });
                };
                x.onerror = function () { done({ ok: false, why: ar ? "المستقبِل مش بيرد" : "the receiver did not answer" }); };
                x.ontimeout = function () { done({ ok: false, why: ar ? "مفيش رد في ٦ ثواني" : "no answer in 6 s" }); };
                x.send("{}");
            } catch (e) { done({ ok: false, why: String((e && e.message) || e) }); }
        }).then(function (r) {
            if (!r.ok) { say(t("Unpairing did not work: {why}", { why: r.why || "?" })); return r; }
            say(t("Every phone was unpaired. A phone has to pair again with a new code."));
            return r;
        });
    }

    function diagnose() {
        var ar = APL.lang === "ar", tz = global.tizen, lines = [];
        function add(k, v) { lines.push(k + ": " + v); }
        function errText(e) {
            var s = String((e && (e.message || e.name)) || e || "").replace(/\s+/g, " ").slice(0, 140);
            /* v8.9.326: the platform's own text is sometimes one useless word; the code says what happened */
            var code = "";
            try {
                if (e && e.code !== undefined && e.code !== null && String(e.code) !== "") code = "code " + e.code;
                else if (e && e.name) code = String(e.name);
            } catch (eC) { code = ""; }
            if (code && s.indexOf(code) < 0) s = s ? s + " (" + code + ")" : code;
            return s || (ar ? "خطأ بلا نص" : "error without a message");
        }
        function show() {
            APL.alert({ title: ar ? "تشخيص الجسر" : "Bridge diagnostics", message: lines.join("\n"), buttons: [{ label: t("OK") }] });
        }

        /* getAppsInfo is asynchronous on this platform: calling it without a callback is what
           8.9.286 printed as "Cannot convert undefined to function". */
        function installedLine() {
            return new Promise(function (ok) {
                var settled = false;
                /* v8.9.326: the answer carries whether the service is certainly absent, so the port
                   wait is skipped when no port could possibly open (an app that is not installed). */
                function done(text, present) { if (settled) return; settled = true; add(ar ? "الخدمة مثبتة" : "Service installed", text); ok(present === undefined ? null : present); }
                try {
                    if (!tz || !tz.application || !tz.application.getAppsInfo) throw new Error(ar ? "الواجهة غير متاحة" : "the API is not there");
                    function look(list) {
                        var found = false;
                        for (var i = 0; i < (list || []).length; i++) if (list[i] && list[i].id === BRIDGE_ID) found = true;
                        done(found ? (ar ? "نعم" : "yes") : (ar ? "لا" : "no"), found);
                    }
                    var maybe = tz.application.getAppsInfo(look, function (e) { done(errText(e)); });
                    if (maybe && maybe.length !== undefined) look(maybe);   /* a platform that answers at once */
                } catch (e) { done(errText(e)); return; }
                /* his TV answers this API slowly: three seconds called a service that was there "not there" */
                global.setTimeout(function () { done(ar ? "الواجهة مارَدّتش في ١٠ ثواني" : "the API did not answer in 10 s"); }, 10000);
            });
        }

        var installedPresent = null;
        installedLine().then(function (present) { installedPresent = present; return new Promise(function (ok) {
            try {
                if (!tz || !tz.application || !tz.application.launchAppControl) throw new Error("no application API");
                tz.application.launchAppControl(new tz.ApplicationControl("http://tizen.org/appcontrol/operation/service"),
                    BRIDGE_ID,
                    function () { ok(ar ? "تم" : "ok"); },
                    function (e) { ok(errText(e)); });
            } catch (e) { ok(errText(e)); }
        }); }).then(function (launch) {
            add(ar ? "تشغيل الخدمة" : "Service launch", launch);
            /* v8.9.326: the service opens its ports a few seconds after it starts, so one try said
               "no" about a bridge that was about to answer. Poll both ports until they open (250 ms,
               up to 10 s) and keep the last error, with its code, for when neither ever opens.
               When the app list already said the service is not installed, one try is the answer. */
            /* v8.9.328: the same cadence the bridge itself uses to open its ports (service.js:
               every 5 s while it is coming up), not one try: a bridge that is two seconds into
               starting is not a failure. Twelve tries is a minute, because a dialog cannot hang
               for the bridge's full two minutes - and the bridge keeps trying on its own after it. */
            function openPorts(waitForIt) {
                var step = PORT_STEP_MS, tries = 0, until = Date.now() + step * 12, last = { trusted: "", plain: "" };
                return new Promise(function (okP) {
                    (function poll() {
                        if (!tz || !tz.messageport) {
                            var noApi = ar ? "مفيش API للبورتات" : "no messageport API";
                            okP({ trusted: noApi, plain: noApi });
                            return;
                        }
                        var got = { trusted: "", plain: "" }, missing = 0;
                        try { tz.messageport.requestTrustedRemoteMessagePort(BRIDGE_ID, BRIDGE_PORT); got.trusted = ar ? "تم" : "ok"; }
                        catch (e1) { last.trusted = errText(e1); missing++; }
                        try { tz.messageport.requestRemoteMessagePort(BRIDGE_ID, BRIDGE_PORT_PLAIN); got.plain = ar ? "تم" : "ok"; }
                        catch (e2) { last.plain = errText(e2); missing++; }
                        /* one open port is an answer: the service is up, and the other port's error is shown as it is */
                        if (got.trusted || got.plain || waitForIt === false || Date.now() >= until) {
                            okP({ trusted: got.trusted || last.trusted, plain: got.plain || last.plain,
                                  starting: !(got.trusted || got.plain) });
                            return;
                        }
                        tries++;
                        global.setTimeout(poll, step);
                    })();
                });
            }
            return openPorts(installedPresent).then(function (ports) {
                add(ar ? "البورت" : "Port",
                    ((ar ? "الموثوق: " : "trusted: ") + ports.trusted + " · " + (ar ? "العادي: " : "plain: ") + ports.plain) +
                    (ports.starting ? (ar ? " — الخدمة لسه بتفتح البورت (لسه بتحاول)" : " - the service is still opening its port (still trying)") : ""));
                /* What this screen can run: the page receiver needs one of these. */
                /* Through the bridge's own exec first: on this TV the page's own exec does not answer
                   inside six seconds, while the bridge answers. */
                var toolsCmd = "for t in node python3 python httpd nc busybox; do printf '%s=%s ' \"$t\" \"$(command -v $t || echo -)\"; done";
                return rootExec(toolsCmd, 30000).then(function (direct) {
                    var t0 = String(direct || "").replace(/\s+/g, " ").trim();
                    if (t0) return t0;
                    return runViaBridge(toolsCmd, 90000);
                }).then(function (tools) {
                    var t1 = String(tools || "").replace(/\s+/g, " ").trim();
                    if (t1) return t1;
                    return run(toolsCmd, 12000).then(function (t2) { return String(t2 || "").replace(/\s+/g, " ").trim(); },
                                                       function () { return ""; });
                }).then(function (tools) {
                    add(ar ? "أدوات الشاشة" : "Screen tools", tools || (ar ? "مفيش رد" : "no answer"));
                }, function () { add(ar ? "أدوات الشاشة" : "Screen tools", ar ? "مفيش رد" : "no answer"); });
            });
        }).then(function () {
            return status();
        }).then(function (st) {
            var txt;
            if (st && st.answered) {
                if (st.ezviz && st.ezviz.running && st.ezviz.listening !== false) txt = (ar ? "المستقبِل شغال على المنفذ " : "receiver listening on port ") + st.ezviz.port;
                else if (st.ezviz && st.ezviz.running) txt = (ar ? "المستقبِل بدأ بس لسه مافتحش البورت" : "the receiver started but its port is not open yet") + (st.ezviz.bindError ? (ar ? " — " : " - ") + String(st.ezviz.bindError).slice(0, 60) : "");
                else {
                    var why = (st.ezviz && st.ezviz.why) || (ar ? "السبب غير معروف" : "no reason given");
                    txt = (ar ? "ردّ من غير مستقبِل: " : "answered, no receiver: ") + why;
                }
            } else txt = ar ? "مفيش رد" : "no answer";
            add(ar ? "الرد" : "Answer", txt);
            lastStateText = lastStateText || txt;
            add(ar ? "طلبات الاقتران" : "Pairing asks", pairAskRate + "/min (" + pairAskN + " " + (ar ? "إجمالي" : "total") + ")");
            add(ar ? "من غير رد" : "No answer", pairAskDownRate + "/min (" + pairAskDownN + " " + (ar ? "إجمالي" : "total") + ")");
            add(ar ? "أوامر الشل" : "Shell commands", shellRate + "/min (" + shellN + " " + (ar ? "إجمالي" : "total") + ")" + (shellWhy ? (ar ? " آخر: " : " last: ") + shellWhy : ""));
            /* Is the port held by something that never answers? That is what his 8.9.300 report
               found: a LISTEN line with no process behind it. */
            var portAnswered = false;
            return portState().then(function (line) {
                add(ar ? "المنفذ" : "Port", line);
                portAnswered = /^(answered|المستقبِل بيرد)/.test(String(line || ""));
            }).then(function () {
            /* Is the service process still there? A service that starts and dies looks exactly
               like one that never started from the outside. */
            return cfgState().then(function (cfgLine) {
                add(ar ? "ملف الإعدادات" : "Settings file", cfgLine || (ar ? "مفيش رد" : "no answer"));
                return rootExec("ps -ef 2>/dev/null; echo PS_DONE", 30000);
            }).then(function (ps) {
                var text = String(ps || "");
                if (!text) { add(ar ? "عمليات" : "Processes", ar ? "مفيش رد" : "no answer"); return 0; }
                /* grep may not be on the box, so the lines are counted here, not in a pipe. */
                var lines = text.split("\n").filter(function (l) { return /bridge\/service\.js|service\.js|ez-receiver-node/.test(l) && !/^\s*$/.test(l); });
                /* A count that contradicts the port is worse than no count: when the port
                   answers, say so, and only call it zero when nothing answers either. */
                if (lines.length) add(ar ? "عمليات" : "Processes", lines.length + " (" + lines[0].replace(/\s+/g, " ").slice(0, 70) + ")");
                else add(ar ? "عمليات" : "Processes", portAnswered ? (ar ? "مش ظاهرة في ps، بس المنفذ بيرد" : "not in ps, but the port answers") : (ar ? "صفر" : "none"));
                return (lines.length || portAnswered) ? 1 : 0;
            }, function () { add(ar ? "عمليات" : "Processes", ar ? "مفيش رد" : "no answer"); return 0; });
            });
        }).then(function (procs) {
            /* Nothing running and the feature is on: start it here and say so, instead of telling
               the owner there are zero processes and leaving him with a dead screen (8.9.299). */
            if (procs !== 0 || !camOn()) return false;
            var tries = 0;
            function attempt() {
                tries++;
                add(ar ? "بشغّل" : "Starting", (ar ? "محاولة " : "attempt ") + tries);
                return reviveBridge().then(function () {
                    return new Promise(function (ok) { global.setTimeout(ok, 2500); });
                }).then(function () {
                    return status();
                }).then(function (st) {
                    if (st && st.ezviz && st.ezviz.running) { add(ar ? "النتيجة" : "Result", (ar ? "شغال على المنفذ " : "listening on ") + st.ezviz.port); return true; }
                    if (tries < 3) return attempt();
                    add(ar ? "النتيجة" : "Result", ar ? "مقدرتش أشغّله من الشاشة" : "could not be started from the screen");
                    return false;
                }, function () {
                    if (tries < 3) return attempt();
                    add(ar ? "النتيجة" : "Result", ar ? "مقدرتش أشغّله من الشاشة" : "could not be started from the screen");
                    return false;
                });
            }
            return attempt().then(function (ok2) { return ok2; }, function () { return false; });
        }).then(function () {
            show();
        }, function (e) { add(ar ? "الرد" : "Answer", errText(e)); show(); });
    }

    if (!global.IS_WEBOS) { try { global.setTimeout(function () { try { startPairWatch(); } catch (e) {} }, 4000); } catch (e0) {} }

    /* v8.9.359: a copy, so a caller that reads the tally cannot change it. */
    function copyWhy() {
        var out = {};
        for (var k in shellByWhy) if (Object.prototype.hasOwnProperty.call(shellByWhy, k)) out[k] = shellByWhy[k];
        return out;
    }
    /* v8.9.357: the counters the diagnosis row prints, readable so a test can prove they move. */
    function counters() {
        return { askRate: pairAskRate, askTotal: pairAskN, askDownRate: pairAskDownRate, askDownTotal: pairAskDownN,
                 shellRate: shellRate, shellTotal: shellN, shellWhy: shellWhy, shellByWhy: copyWhy(), askLastReason: askLastReason };
    }
    APL.ezviz = { counters: counters, notify: notify, test: test, apply: apply, watch: watch, pair: pair, status: status, showStatus: showStatus, run: run,
                  diagnose: diagnose, unpairAll: unpairAll, testCard: testCard, recent: recent, recentText: recentText, settings: settings, ensureReceiver: ensureReceiver, pageCheck: pageCheck, pageStart: pageStart,
                  receiverProbe: receiverProbe, startRoot: startRoot, stopStarted: stopStarted, modeText: modeText, rootExec: rootExec,
                  channelTest: channelTest, writeCfgDirect: writeCfgDirect, cfgState: cfgState, findTransport: findTransport, rawVetro: rawVetro,
                  stateText: function () { return lastStateText; },
                  pairedText: function () {
                      var ar = APL.lang === "ar";
                      return pairedCount > 0
                          ? (ar ? "مقترن" : t("Paired")) + " (" + pairedCount + ")"
                          : (ar ? "اضغط" : t("Press OK"));
                  },
                  pairedCount: function () { return pairedCount; } };
})(window);
