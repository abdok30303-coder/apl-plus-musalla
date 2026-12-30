/* ============================================================
   background-engine.js — Vetro root audio and alert engine (v4.6).

   Deploys a detached root alert keeper plus the audio supervisor to persistent
   TV storage. Schedules and alert audio survive when the WGT WebView is
   suspended behind YouTube, IPTV, Samsung TV+, or an HDMI input.
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL, sys = APL && APL.sys;
    if (!APL || !sys) return;

    var PERSIST_DIR = "/opt/usr/home/owner/APL";
    var PERSIST_SCRIPT = PERSIST_DIR + "/bg-daemon.sh";
    var RUN_SCRIPT = "/run/apl-bg/bg-daemon.sh";
    var DATA_DIR = PERSIST_DIR + "/bg";
    var DAEMON_VERSION = "4.36";   /* v8.9.366: must move with DAEMON_VER in daemon.sh */

    var installed = false, installing = null, checking = null, queues = {};
    var soundsChecked = false, soundsSyncing = null, soundsFallbackTried = false;
    var state = { playing: false, starting: false, paused: false, phase: "STOPPED", url: "", pid: "", why: "" };
    var cachedCfg = { prayerAlerts: true, taskAlerts: true, pauseRadio: true, alertVol: "0.92" };

    function preview() { return !!sys.PREVIEW; }
    function script() { return global.APL_BG_DAEMON || ""; }

    function runExec(cmd) {
        return sys.exec(cmd).then(function (r) {
            if (!r) throw new Error("Vetro root command returned empty response");
            if (r.ok === false) {
                var why = String(r.error || r.stderr || r.output || "root command failed").replace(/[\r\n]+/g, " ").trim();
                throw new Error(why.slice(0, 260));
            }
            if (r.exit_code !== undefined && Number(r.exit_code) !== 0) {
                var why = String(r.error || r.stderr || r.output || "root command exit " + r.exit_code).replace(/[\r\n]+/g, " ").trim();
                throw new Error(why.slice(0, 260));
            }
            return String(r.output !== undefined ? r.output : (r.result !== undefined ? r.result : "")).trim();
        });
    }

    function execCheck(cmd) {
        return sys.exec(cmd).then(function (r) {
            if (!r) return false;
            if (r.ok === false) return false;
            if (r.exit_code !== undefined && Number(r.exit_code) !== 0) return false;
            return true;
        }, function () { return false; });
    }

    /* v8.9.374: a probe that cannot end is worse than one that reports failure. The readiness check hung for ever on a
       bridge that had stopped answering, so the owner could not tell a dead bridge from a slow one. Every question this
       file asks the bridge or Vetro is now raced against a hard timer, and the caller gets a failure it can print. */
    function bounded(p, ms, label) {
        return new Promise(function (resolve, reject) {
            var done = false;
            var t = global.setTimeout(function () {
                if (done) return;
                done = true;
                reject(new Error((label || "probe") + " gave no answer in " + ms + " ms"));
            }, ms);
            Promise.resolve(p).then(function (v) {
                if (done) return;
                done = true; global.clearTimeout(t); resolve(v);
            }, function (e) {
                if (done) return;
                done = true; global.clearTimeout(t); reject(e);
            });
        });
    }

    /* v8.9.374: when the bridge last answered, so the screen can say it instead of leaving a blank wait. */
    var LAST_OK_KEY = "apl.bgLastOk";
    function markAnswered() { try { global.localStorage.setItem(LAST_OK_KEY, String(Date.now())); } catch (e) {} }
    function lastAnswered() { try { return Number(global.localStorage.getItem(LAST_OK_KEY) || 0) || 0; } catch (e) { return 0; } }

    /* v8.9.374: the bridge is the only thing that can play the adhan in the background, and nothing restarted it when it
       stopped answering: the guard restarts a MISSING bridge process only (daemon.sh app_proc_alive), and install()
       trusts a flag for the rest of the session. So a bridge that died kept the app on the system-alarm route, where
       every prayer opened the launcher. revive() asks the bridge a bounded question, and when it does not answer the
       bridge is killed and started again from the root side (daemon.sh bridge-restart), then asked again. */
    var reviving = null, revivedAt = 0, reviveTriedAt = 0;
    function bridgeAlive(ms) {
        if (!sys || typeof sys.bridge !== "function") return Promise.resolve(false);
        var wait = Math.max(1500, ms || 4000);
        return bounded(sys.bridge("GET", "/bridge-info", "", wait), wait + 2000, "bridge").then(function (r) {
            if (r && r.ok === false) return false;
            markAnswered();
            return true;
        }, function () { return false; });
    }
    function revive() {
        if (preview()) return Promise.resolve({ ok: false, why: "preview" });
        if (reviving) return reviving;
        /* v8.9.376 (review, رعد): the attempt time was written and never read, so the launcher could launch the bridge
           again right after the guard had. One cooldown, read by both sides. */
        if (reviveTriedAt && Date.now() - reviveTriedAt < 45000) {
            return bridgeAlive(3000).then(function (upNow) {
                return upNow ? { ok: true, how: "already answering" } : { ok: false, why: "cooling after the last attempt" };
            });
        }
        reviving = bridgeAlive(4000).then(function (up) {
            if (up) { revivedAt = Date.now(); return { ok: true, how: "already answering" }; }
            return bounded(execCheck(runner("bridge-restart") + " 2>&1"), 30000, "bridge restart").then(function (started) {
                return bridgeAlive(6000).then(function (up2) {
                    if (up2) {
                        availOkAt = 0; revivedAt = Date.now();
                        return { ok: true, how: started ? "restarted" : "answers after the restart command reported a failure" };
                    }
                    return { ok: false, why: started ? "started but still silent" : "the restart command failed" };
                });
            }, function (e) {
                return { ok: false, why: String((e && e.message) || e).slice(0, 160) };
            });
        }).then(function (r) {
            reviving = null; reviveTriedAt = Date.now();
            return r;
        }, function (e) {
            reviving = null; reviveTriedAt = Date.now();
            return { ok: false, why: String((e && e.message) || e).slice(0, 160) };
        });
        return reviving;
    }

    // Tizen 6.5 UEP rejects an unsigned shell pathname from writable storage.
    // The source is readable, so feed it to the signed system shell on stdin.
    /* POSIX single-quote a value for a shell command: ' becomes '\'' so a quote in a path cannot end the string. */
    function shq(v) { return "'" + String(v).replace(/'/g, "'\\''") + "'"; }

    function daemonRun(path, args) {
        return "APL_DAEMON_SOURCE=" + shq(path) + "; export APL_DAEMON_SOURCE; cat " + shq(path) + " | sh -s -- " + args;
    }

    function validDaemonTest(path) {
        // Some Tizen BusyBox grep builds do not support the option combination
        // used in v1.2.19. Keep this verification entirely POSIX: the shell
        // strips the final newline from v, then compares the exact version.
        // Quotes below are shell quotes, not literal backslash-quote characters.
        var versionRun = "APL_DAEMON_SOURCE=" + shq(path) + " sh -c 'cat \"$APL_DAEMON_SOURCE\" | sh -s -- version' 2>/dev/null";
        // v8.9.103: a file group or others can write is not valid either (the daemon rejects it), so it is
        // re-deposited with safe permissions instead of being trusted because its version number matches.
        return "[ -r " + shq(path) + " ] && [ ! -L " + shq(path) + " ] && [ -O " + shq(path) + " ] && [ -z \"$(ls -l " + shq(path) + " 2>/dev/null | cut -c5-10 | grep w)\" ] && v=$(" + versionRun + ") && [ \"$v\" = '" + DAEMON_VERSION + "' ]";
    }

    // Prefer the persistent copy, but only if its stdin-loaded command reports
    // the exact daemon version expected by this build. A failed persistent upload
    // must never mask the verified /run fallback on Tizen 6.5.
    function runner(args) {
        return "if " + validDaemonTest(PERSIST_SCRIPT) + "; then " + daemonRun(PERSIST_SCRIPT, args) +
               "; elif " + validDaemonTest(RUN_SCRIPT) + "; then " + daemonRun(RUN_SCRIPT, args) +
               "; else echo MISSING_DAEMON; fi";
    }

    function toBase64Utf8(str) {
        var utf8 = unescape(encodeURIComponent(String(str || "")));
        return global.btoa(utf8);
    }

    function arrayBufferToBase64(buf) {
        var bytes = new Uint8Array(buf);
        var chunks = [], step = 8192;
        for (var i = 0; i < bytes.length; i += step) {
            chunks.push(String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + step, bytes.length))));
        }
        return global.btoa(chunks.join(""));
    }

    function fetchLocalBinaryBase64(relPath) {
        var resolved = relPath && global.APL_ASSET ? global.APL_ASSET(relPath) : relPath;
        return new Promise(function (resolve, reject) {
            try {
                var xhr = new XMLHttpRequest();
                xhr.open("GET", resolved, true);
                xhr.responseType = "arraybuffer";
                xhr.onload = function () {
                    if ((xhr.status === 200 || xhr.status === 0) && xhr.response && xhr.response.byteLength > 0) {
                        resolve(arrayBufferToBase64(xhr.response));
                    } else {
                        reject(new Error("sound load failed: " + relPath));
                    }
                };
                xhr.onerror = function () { reject(new Error("sound xhr error: " + relPath)); };
                xhr.send();
            } catch (e) { reject(e); }
        });
    }

    // Stage every root-side file and rename it atomically. The detached keeper can
    // read schedules/config at any moment, so it must never see a half-written file.
    function writeRemoteBase64(destPath, b64, executable) {
        /* Tizen 6.5 MessagePort accepts replies in chunks but does not chunk outgoing
           commands. 24 KB base64 commands can silently disappear on some TVs even
           while small bridge checks succeed. Keep every upload command well below
           the message-port limit. */
        var chunkLen = 6000;
        var dir = destPath.slice(0, destPath.lastIndexOf("/"));
        var stage = destPath + ".apl-next";
        var parts = [];
        for (var i = 0; i < b64.length; i += chunkLen) parts.push(b64.slice(i, i + chunkLen));
        /* v8.9.103: the relay runs with an open umask. Nobody but root may write in the folder (a file in a folder
           others can write can be replaced), and the schedule / config files are readable by root only. */
        var dirMode = (dir === DATA_DIR) ? "700" : "go-w";
        var p = runExec("mkdir -p '" + dir + "' && chmod " + dirMode + " '" + dir + "' && rm -f '" + stage + "' '" + stage + ".b64' && : > '" + stage + ".b64'");
        parts.forEach(function (part) {
            p = p.then(function () {
                return runExec("printf '%s' '" + part + "' >> '" + stage + ".b64'");
            });
        });
        return p.then(function () {
            var tail = executable ? " && chmod 755 '" + stage + "'" : " && chmod 600 '" + stage + "'";
            var exists = executable ? "[ -x '" + destPath + "' ]" : "[ -f '" + destPath + "' ]";
            // Do not depend on echo output here: this TV's Vetro relay returns
            // a reliable exit code but an empty stdout even for `echo`.
            return runExec("base64 -d '" + stage + ".b64' > '" + stage + "' && [ -s '" + stage + "' ]" + tail +
                           " && mv -f '" + stage + "' '" + destPath + "' && " + exists +
                           " && rm -f '" + stage + ".b64'").then(function () { return true; });
        });
    }

    function ensureSounds() {
        if (soundsChecked) return Promise.resolve(true);
        if (soundsSyncing) return soundsSyncing;
        /* v1.2.45: the root daemon copies the sounds out of the installed package itself
           (a few fast cp commands). The launcher no longer uploads the adhan files in
           hundreds of chunks, which made the first alert wait (or never play). */
        var wgtDir = (global.location && global.location.pathname) ? global.location.pathname.replace(/\/[^/]*$/, "") : "";
        var seedCmd = "";
        if (wgtDir && /^\/[\w\-.\/]+$/.test(wgtDir)) {   /* v8.9.97: a path with a quote or a space is never put into the shell command */
            seedCmd = "mkdir -p '" + DATA_DIR + "/sounds/prayer' && printf '%s' '" + wgtDir + "' > '" + DATA_DIR + "/wgt-root' 2>/dev/null; " +
                      "cp -f '" + wgtDir + "/sounds/prayer/'*.wav '" + DATA_DIR + "/sounds/prayer/' 2>/dev/null; " +
                      "cp -f '" + wgtDir + "/sounds/'*.wav '" + DATA_DIR + "/sounds/' 2>/dev/null; ";
        }
        soundsSyncing = execCheck(seedCmd + runner("sounds-sync") + " >/dev/null 2>&1").then(function () {
            return execCheck(runner("sounds-ok") + " >/dev/null 2>&1");
        }).then(function (ok) {
            if (ok || soundsFallbackTried) return ok;
            soundsFallbackTried = true;
            /* Last resort, once per launch: only the small task chime is uploaded. */
            return fetchLocalBinaryBase64("sounds/task-alert.wav").then(function (b64) {
                return writeRemoteBase64(DATA_DIR + "/sounds/task-alert.wav", b64, false);
            }).catch(function () {}).then(function () {
                return execCheck(runner("sounds-ok") + " >/dev/null 2>&1");
            });
        }).then(function (ok) {
            soundsChecked = !!ok;
            soundsSyncing = null;
            return soundsChecked;
        }, function () {
            soundsSyncing = null;
            return false;
        });
        return soundsSyncing;
    }

    function parseStatusLine(out) {
        var f = String(out || "").trim().split(/\s+/), phase = (f[0] || "STOPPED").toUpperCase();
        state.phase = phase;
        state.playing = phase === "PLAYING";
        state.starting = phase === "STARTING";
        state.paused = phase === "PAUSED";
        state.yielded = phase === "YIELDED";
        if (phase === "PLAYING") {
            state.pid = f[1] || "";
            state.url = f[2] || "";
            state.why = "";
        } else {
            state.pid = "";
            state.url = f[1] || state.url || "";
        }
        return state;
    }

    function binaryRadioStatus() {
        var pauseCheck = "test -f '" + DATA_DIR + "/radio.paused' || test -f /run/apl-bg/radio.paused || test -f /tmp/apl-bg/radio.paused";
        var wantedCheck = "test -f '" + DATA_DIR + "/radio.want' || test -f /run/apl-bg/radio.want || test -f /tmp/apl-bg/radio.want";
        var pidCheck = "p=$(cat /run/apl-bg/audio.pid /tmp/apl-bg/audio.pid 2>/dev/null | head -1); test -n \"$p\" && kill -0 \"$p\" 2>/dev/null";
        return execCheck(pauseCheck).then(function (pausedNow) {
            if (pausedNow) return parseStatusLine("PAUSED");
            return execCheck(pidCheck).then(function (live) {
                if (live) return parseStatusLine("PLAYING");
                return execCheck(wantedCheck).then(function (wantedNow) {
                    return parseStatusLine(wantedNow ? "STARTING" : "STOPPED");
                });
            });
        });
    }

    function status() {
        if (preview()) return Promise.resolve(state);
        return runExec(runner("status") + " 2>/dev/null | tail -1").then(function (out) {
            // Some Vetro root agents preserve exit status but strip stdout. In that
            // case the daemon did answer; obtain its state through file/PID checks.
            if (!out || out === "MISSING_DAEMON") return binaryRadioStatus();
            return parseStatusLine(out);
        }, function (e) {
            state.playing = false; state.phase = "UNKNOWN";
            state.why = (e && e.message) || "vetro";
            return state;
        });
    }

    var availOkAt = 0;
    /* v8.9.375: whether the last answer was an ANSWER. `false` from this probe used to mean two different things - the
       root is gone, and the question never got through - and the caller could not tell them apart, so a timeout was
       written down as "no root" and a week of system alarms went in on it. Only an answer counts as evidence now. */
    var availDefinite = false;
    /* v8.9.376 (owner, 30 Dec 2026): this check asked "does the reply carry ok:true and an exit_code?" and read every
       other shape as "no root". On his screen Vetro answers /exec and the commands really run - Game Mode is a busctl
       call through the same relay and it works - but the reply does not carry the two fields the check demanded, so the
       launcher wrote down "no root", fell to the system alarm, and the alarm opened the launcher at every prayer. The
       command's own output is the proof now: the probe prints a token and asks for the player, and the answer is read
       from whatever field the reply puts it in. A reply with no readable body is still not an answer. */
    var PROBE_TOKEN = "APLROOTPROOF";
    var PROBE_CMD = "echo " + PROBE_TOKEN + "; { command -v gst-launch-1.0 >/dev/null 2>&1 || command -v gst-launch >/dev/null 2>&1; } || echo NOGST";
    function probeText(r) {
        if (!r || typeof r !== "object") return "";
        var parts = [];
        ["output", "result", "stdout", "out"].forEach(function (k) { if (typeof r[k] === "string") parts.push(r[k]); });
        return parts.join("\n");
    }
    /* What one /exec answer proves: did the command run at all, and is there a player to run it with. */
    function readRootProbe(r) {
        if (!r || typeof r !== "object" || r.sent) return { answer: false, ran: false, player: false, why: "no readable answer" };
        var text = probeText(r);
        var ran = text.indexOf(PROBE_TOKEN) !== -1;
        if (!ran && r.ok === false) return { answer: true, ran: false, player: false, why: String(r.error || r.stderr || "the command did not run").slice(0, 120) };
        if (!ran && r.exit_code !== undefined) ran = Number(r.exit_code) === 0;
        if (!ran) return { answer: false, ran: false, player: false, why: "an answer with no verdict" };
        var player = text.indexOf("NOGST") === -1;
        return { answer: true, ran: true, player: player, why: player ? "" : "no gstreamer" };
    }
    function available(force) {
        if (preview()) return Promise.resolve(false);
        /* v8.7.35: a good answer is reused for 5 minutes, so a test alert does not wait for one more round trip to Vetro */
        /* v8.9.374: unless the caller asks for the truth now. A cached yes kept the app believing in a bridge that had
           already died, which is half of why a dead bridge turned every adhan into a full-screen launch. */
        if (!force && availOkAt && Date.now() - availOkAt < 300000) return Promise.resolve(true);
        if (checking) return checking;
        checking = bounded(sys.exec(PROBE_CMD), 12000, "Vetro").then(function (r) {
            checking = null;
            var proof = readRootProbe(r);
            /* v8.9.376: an explicit refusal is an answer; a reply with nothing readable in it is not */
            availDefinite = !!proof.answer;
            if (!proof.ran || !proof.player) {
                availOkAt = 0;
                state.why = proof.why || "no gstreamer";
                return false;
            }
            state.why = "";
            availOkAt = Date.now();
            return true;
        }, function (e) {
            checking = null;
            availOkAt = 0;
            availDefinite = false;
            state.why = (e && e.message) || "vetro";
            return false;
        });
        return checking;
    }

    /* v8.9.375: the same question, with the evidence attached. `definite: false` means the question was never answered -
       a timeout, a bridge that stayed silent, a reply with nothing usable in it - and a caller that is about to
       register system alarms must not act on that: an alarm is what opens the launcher at the prayer time. */
    function availableProbe() {
        if (preview()) return Promise.resolve({ ok: false, definite: false, why: "preview" });
        return available(true).then(function (ok) {
            return { ok: !!ok, definite: !!availDefinite, why: state.why || "" };
        }, function (e) {
            return { ok: false, definite: false, why: String((e && e.message) || e).slice(0, 120) };
        });
    }

    function daemonReady() {
        // && and || have the same left-associative precedence in POSIX sh.
        // Group each complete test so a valid persistent daemon does not then
        // accidentally require the missing /run fallback to pass as well.
        return execCheck("if { " + validDaemonTest(PERSIST_SCRIPT) + "; } || { " +
                         validDaemonTest(RUN_SCRIPT) + "; }; then exit 0; else exit 1; fi");
    }

    function deployDaemonAt(path, b64, label) {
        /* v8.9.103: written executable (chmod 755). A file written with the relay's open umask came out 666 and the
           daemon refuses to run a source that group or others can write, so nothing in the background ever started. */
        return writeRemoteBase64(path, b64, true).then(function () {
            return execCheck(validDaemonTest(path));
        }).then(function (ok) {
            if (!ok) throw new Error(label + " verification failed");
            return path;
        });
    }

    function install() {
        if (preview()) return Promise.reject(new Error(APL.t("Preview: the background player is set on the screen")));
        if (installed) return Promise.resolve(true);
        if (installing) return installing;
        var text = script();
        if (!text) return Promise.reject(new Error("daemon script missing"));

        installing = daemonReady().then(function (ready) {
            if (ready) {
                /* v8.9.103: once per session, make sure the folders holding the daemon are not writable by others */
                return execCheck("chmod go-w '" + PERSIST_DIR + "' '/run/apl-bg' 2>/dev/null; true").then(function () { return true; });
            }
            var b64 = toBase64Utf8(text);
            // /opt is preferred because it survives a reboot. If this firmware or
            // root agent rejects that location, a verified /run copy still lets us
            // collect the current-session audio evidence.
            return deployDaemonAt(PERSIST_SCRIPT, b64, "persistent daemon").catch(function (persistentError) {
                return deployDaemonAt(RUN_SCRIPT, b64, "runtime daemon").catch(function (runtimeError) {
                    throw new Error("persistent: " + ((persistentError && persistentError.message) || "failed") +
                                    " | runtime: " + ((runtimeError && runtimeError.message) || "failed"));
                });
            });
        }).then(function () {
            return daemonReady();
        }).then(function (ready) {
            if (!ready) throw new Error("daemon verification failed");
            installed = true;
            installing = null;
            return true;
        }, function (e) {
            installing = null;
            throw e;
        });
        return installing;
    }

    function binaryReport(title, reason) {
        var compact = String((reason && reason.message) || reason || "").replace(/[\r\n]+/g, " ").slice(0, 360);
        var pulseList = "p=$(find /run /var/run /tmp -type s -path '*/pulse*/native' 2>/dev/null | head -n 1); test -n \"$p\" && PULSE_RUNTIME_PATH=\"${p%/native}\" PULSE_SERVER=\"unix:$p\" pactl list sink-inputs 2>/dev/null | grep -E -q 'APLMusalla.Home|APL Launcher|APL Radio|APL Alert'";
        var fg = "{ vconftool get memory/appfw/current_fullscreen_appid 2>/dev/null; vconftool get memory/appfw/current_appid 2>/dev/null; vconftool get memory/appfw/foreground_appid 2>/dev/null; }";
        var checks = [
            ["ROOT_EXEC", "true"],
            ["PERSIST_DAEMON", validDaemonTest(PERSIST_SCRIPT)],
            ["RUN_DAEMON", validDaemonTest(RUN_SCRIPT)],
            ["BASE64", "command -v base64 >/dev/null 2>&1"],
            ["TMP_WRITE", "t=/tmp/.apl-write-probe; : > \"$t\" 2>/dev/null && rm -f \"$t\""],
            ["PERSIST_WRITE", "t='" + PERSIST_DIR + "/.apl-write-probe'; mkdir -p '" + PERSIST_DIR + "' 2>/dev/null && : > \"$t\" 2>/dev/null && rm -f \"$t\""],
            ["RADIO_WANTED", "test -f '" + DATA_DIR + "/radio.want' || test -f /run/apl-bg/radio.want || test -f /tmp/apl-bg/radio.want"],
            ["RADIO_PAUSED", "test -f '" + DATA_DIR + "/radio.paused' || test -f /run/apl-bg/radio.paused || test -f /tmp/apl-bg/radio.paused"],
            ["RADIO_PID_ALIVE", "p=$(cat /run/apl-bg/audio.pid /tmp/apl-bg/audio.pid 2>/dev/null | head -1); test -n \"$p\" && kill -0 \"$p\" 2>/dev/null"],
            ["PULSE_SOCKET", "find /run /var/run /tmp -type s -path '*/pulse*/native' -print -quit 2>/dev/null | grep -q ."],
            ["PACTL", "command -v pactl >/dev/null 2>&1"],
            ["APL_STREAM", pulseList],
            ["FG_YOUTUBE", fg + " | grep -qi youtube"],
            ["FG_HDMI", fg + " | grep -Eqi 'org.tizen.tv-viewer|hdmi'"],
            ["FG_APL", fg + " | grep -qi APLMusalla"],
            ["LOG_FOREGROUND_REBIND", "grep -q 'foreground audio transition detected' /run/apl-bg/audio.log /tmp/apl-bg/audio.log 2>/dev/null"],
            ["LOG_REBIND_SNAPSHOT", "grep -q 'after-foreground-rebind' /run/apl-bg/audio.log /tmp/apl-bg/audio.log 2>/dev/null"]
        ];
        var lines = [title, "ROOT_STDOUT=unavailable; exit-status probes", compact ? "NOTE=" + compact : ""], chain = Promise.resolve();
        checks.forEach(function (pair) {
            chain = chain.then(function () {
                return execCheck(pair[1]).then(function (ok) { lines.push(pair[0] + "=" + (ok ? "yes" : "no")); });
            });
        });
        return chain.then(function () { return lines.filter(function (x) { return x !== ""; }).join("\n"); });
    }

    function bootstrapDiagnostic(reason) {
        return binaryReport("APL_AUDIO_DIAGNOSTIC_BOOTSTRAP", reason);
    }

    function safeArg(s) {
        return "'" + String(s || "").replace(/'/g, "%27") + "'";
    }

    /* v8.9.98 (his go, Dec 3): "cmd 2>&1 | tail -1" made the pipeline's exit status tail's, never the
       daemon's, so a silently dying daemon looked successful. Carry the daemon's own status as a marker
       line through the pipe and strip it here; a failed command with no output is now an error. */
    function runDaemonCmd(fullArgs) {
        return runExec("{ " + runner(fullArgs) + " 2>&1; echo \"__RC=$?\"; } | tail -2").then(function (out) {
            var m = /__RC=(\d+)\s*$/.exec(out || "");
            if (m) {
                out = String(out).slice(0, m.index).replace(/\s+$/, "");
                if (+m[1] !== 0 && !out) throw new Error("The background player command failed (exit " + m[1] + ")");
            }
            return out;
        });
    }

    function command(action, argLine) {
        var qk = action + "|" + (argLine || "");   /* v8.9.97: keyed by the arguments too, so a second call with other arguments is not answered with the first one's result */
        if (queues[qk]) return queues[qk];
        var fullArgs = action + (argLine ? " " + argLine : "");
        var p = install().then(function () {
            return runDaemonCmd(fullArgs);
        }).then(function (out) {
            if (out === "MISSING_DAEMON") {
                installed = false;
                return install().then(function () {
                    return runDaemonCmd(fullArgs);
                });
            }
            return out;
        }).then(function (out) {
            queues[qk] = null;
            return out;
        }, function (e) {
            queues[qk] = null;
            throw e;
        });
        queues[qk] = p;
        return p;
    }

    function start(url) {
        return command("start", safeArg(url)).then(function (out) {
            // v8.9.98: empty output is NOT proof of success - a daemon that dies silently
            // produces exactly that. Only an explicit PLAYING/STARTING is; silence and
            // anything else is settled by the real status query below.
            if (out && /^YIELDED/.test(out)) {
                /* a media app owns the audio: the daemon recorded the want and plays
                   when it closes. Not an error, and no in-page fallback may fire. */
                state.phase = "YIELDED"; state.yielded = true; state.playing = false; state.starting = false;
                state.url = url; state.why = "";
                return "yielded";
            }
            if (out && /^(BUSY|DEFERRED)/.test(out)) {
                /* a spawn is already running, or an alert is sounding first: the
                   daemon will play shortly; the page keeps polling status */
                state.phase = "STARTING"; state.starting = true; state.playing = false;
                state.url = url; state.why = "";
                return "starting";
            }
            if (out && /^PLAYING|^STARTING/.test(out)) {
                state.playing = true; state.starting = !/^PLAYING/.test(out || "STARTING");
                state.paused = false; state.phase = state.starting ? "STARTING" : "PLAYING";
                state.url = url; state.why = "";
                return true;
            }
            return status().then(function (s) {
                if (s.playing || s.starting) return true;
                throw new Error(/NOGST/.test(out) ? APL.t("No player on this screen") : APL.t("The background player did not start"));
            });
        });
    }

    function stop() {
        return command("stop").then(function () { return status(); }).then(function () { state.playing = false; return true; });
    }

    function pause() {
        return command("pause").then(function () { return status(); }).then(function () { state.playing = false; return true; });
    }

    function resume() {
        return command("resume").then(function (out) {
            if (out && /^PLAYING/.test(out)) { state.playing = true; state.paused = false; state.phase = "PLAYING"; return true; }
            return status().then(function (s) { state.playing = s.playing; return s.playing; });
        });
    }

    function ensure() {
        if (preview()) return Promise.resolve(state);
        return command("ensure").then(function (out) {
            if (!out || /^PLAYING|^STARTING|^PAUSED/.test(out)) return status();
            var u = state.url || "";
            if (!u) return status();
            return start(u).then(function () { return status(); }, function () { return status(); });
        }, function (e) {
            state.playing = false; state.why = (e && e.message) || "vetro";
            return state;
        });
    }

    function writeAlertConfig() {
        var content = [
            "PRAYER_ALERTS=" + (cachedCfg.prayerAlerts ? "1" : "0"),
            "TASK_ALERTS=" + (cachedCfg.taskAlerts ? "1" : "0"),
            "PAUSE_RADIO=" + (cachedCfg.pauseRadio ? "1" : "0"),
            "ALERT_VOL=" + cachedCfg.alertVol
        ].join("\n") + "\n";
        return writeRemoteBase64(DATA_DIR + "/alert-config.env", toBase64Utf8(content), false);
    }

    function syncPrayerSchedule(entries, cfg) {
        if (preview()) return Promise.resolve(false);
        if (cfg) {
            if ("prayerAlerts" in cfg) cachedCfg.prayerAlerts = !!cfg.prayerAlerts;
            if ("pauseRadio" in cfg) cachedCfg.pauseRadio = !!cfg.pauseRadio;
            if ("alertVol" in cfg && isFinite(cfg.alertVol)) {
                cachedCfg.alertVol = String(Math.max(0.1, Math.min(1.5, Number(cfg.alertVol))).toFixed(2));
            }
        }
        return install().then(ensureSounds).then(function () {
            var lines = (entries || []).map(function (e) {
                return [Math.floor(Number(e.epoch) || 0), String(e.id || "").replace(/[\t\r\n]/g, " "), "prayer", String(e.key || "isha").replace(/[\t\r\n]/g, " ")].join("\t");
            }).filter(function (l) { return /^[1-9]/.test(l); }).join("\n") + "\n";
            return writeRemoteBase64(DATA_DIR + "/prayer-schedule.tsv", toBase64Utf8(lines), false);
        }).then(writeAlertConfig).then(function () {
            return command("tick");
        });
    }

    function syncTaskSchedule(entries, enabled) {
        if (preview()) return Promise.resolve(false);
        if (typeof enabled === "boolean") cachedCfg.taskAlerts = enabled;
        return install().then(ensureSounds).then(function () {
            var lines = (entries || []).map(function (e) {
                return [Math.floor(Number(e.epoch) || 0), String(e.id || "").replace(/[\t\r\n]/g, " "), "task", "task"].join("\t");
            }).filter(function (l) { return /^[1-9]/.test(l); }).join("\n") + "\n";
            return writeRemoteBase64(DATA_DIR + "/task-schedule.tsv", toBase64Utf8(lines), false);
        }).then(writeAlertConfig).then(function () {
            return command("tick");
        });
    }

    function playAlert(key, volume, pauseRadio) {
        if (preview()) return Promise.reject(new Error("preview"));
        var vol = isFinite(volume) ? String(Math.max(0.1, Math.min(1.5, Number(volume))).toFixed(2)) : cachedCfg.alertVol;
        var pr = pauseRadio === false ? "0" : "1";
        // Alerts, unlike a read-only report, need the durable local sound library.
        return install().then(ensureSounds).then(function () {
            return command("alert", safeArg(key || "isha") + " " + safeArg(vol) + " " + safeArg(pr));
        }).then(function (out) {
            return !out || /^ALERTING/.test(out || "");
        });
    }

    /* v8.7.35: this TV's root relay can drop the text a command prints, which made every line of the readiness check
       show a red X even when the keeper was running. When the daemon's reply is empty the same facts are read with
       yes/no probes (process id files and the Pulse socket), which do not depend on printed text. */
    function healthByProbes() {
        var out = { keeper: false, supervisor: false, alert: false, hdmi: false, pulse: "", probed: true };
        return execCheck("p=$(cat '" + DATA_DIR + "/alert-keeper.pid' 2>/dev/null | head -1); test -n \"$p\" && kill -0 \"$p\" 2>/dev/null").then(function (k) {
            out.keeper = k;
            return execCheck("p=$(cat /run/apl-bg/audio.sup /tmp/apl-bg/audio.sup 2>/dev/null | head -1); test -n \"$p\" && kill -0 \"$p\" 2>/dev/null");
        }).then(function (s) {
            out.supervisor = s;
            return execCheck("p=$(cat /run/apl-bg/alert.pid /tmp/apl-bg/alert.pid 2>/dev/null | head -1); test -n \"$p\" && kill -0 \"$p\" 2>/dev/null");
        }).then(function (a) {
            out.alert = a;
            return execCheck("find /run /var/run /tmp -type s -path '*/pulse*/native' -print -quit 2>/dev/null | grep -q .");
        }).then(function (pl) {
            out.pulse = pl ? "found" : "";
            return out;
        });
    }

    function health() {
        if (preview()) return Promise.resolve({ keeper: false, supervisor: false, alert: false });
        return install().then(function () {
            return runExec(runner("health") + " 2>/dev/null | tail -1");
        }).then(function (line) {
            var out = {}, re = /([a-z]+)=([^\s]+)/g, m;
            while ((m = re.exec(line || ""))) out[m[1]] = m[2];
            if (out.keeper === undefined) return healthByProbes();
            return { keeper: out.keeper === "1", supervisor: out.supervisor === "1", alert: out.alert === "1", hdmi: out.hdmi === "1", pulse: (out.pulse && out.pulse !== "none") ? out.pulse : "" };
        }).then(null, function (e) {
            return healthByProbes().then(function (h) { h.why = (e && e.message) || "daemon not installed"; return h; }, function () {
                return { keeper: false, supervisor: false, alert: false, pulse: "", why: (e && e.message) || "vetro" };
            });
        });
    }

    /* v8.9.101: the readiness screen showed the root keeper stopped and the supervisor disconnected after an
       update, and nothing started them again until a schedule changed. This checks, and when the keeper is down
       it re-deposits the daemon, asks it to tick (a tick starts the keeper and the supervisor) and checks again.
       The result says whether it was repaired, or why not (the last matching lines of the daemon log). */
    var lastEnsureAt = 0;
    function ensureRunning(force) {
        if (preview()) return Promise.resolve({ keeper: false, supervisor: false, alert: false, pulse: "" });
        lastEnsureAt = Date.now();
        function pause(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
        return health().then(function (h) {
            if (h && h.keeper && !force) return h;
            h.cfg = null;
            installed = false;
            return install().then(function () { return command("tick"); }).then(function () { return pause(2500); })
                .then(function () { return health(); }).then(function (h2) {
                    if (h2 && h2.keeper) { h2.repaired = true; return h2; }
                    /* what the daemon itself reads, so the screen does not guess from the settings screen's own values */
                    var cfgP = runExec("cat '" + DATA_DIR + "/alert-config.env' 2>/dev/null").then(function (t) {
                        var c = {}; String(t || "").split(/\r?\n/).forEach(function (l) { var m = /^(PRAYER_ALERTS|TASK_ALERTS)=([01])$/.exec(l); if (m) c[m[1]] = m[2] === "1"; });
                        h2.cfg = (c.PRAYER_ALERTS !== undefined || c.TASK_ALERTS !== undefined) ? c : null;
                    }, function () {});
                    return cfgP.then(function () { return runExec("tail -n 60 /run/apl-bg/audio.log /tmp/apl-bg/audio.log 2>/dev/null | grep -iE 'rejected|gone|keeper|spawn|source' | tail -n 2").then(function (t) {
                        if (/writable by group or other/.test(String(t || ""))) h2.permsFix = true;
                        h2.why = h2.why || String(t || "").replace(/[\r\n]+/g, " | ").slice(0, 160) || "tick sent, keeper did not start";
                        return h2;
                    }, function (e) { h2.why = h2.why || (e && e.message) || "keeper did not start"; return h2; }); });
                }, function (e) { return { keeper: false, supervisor: false, alert: false, pulse: "", why: (e && e.message) || "repair failed" }; });
        }, function (e) { return { keeper: false, supervisor: false, alert: false, pulse: "", why: (e && e.message) || "vetro" }; });
    }
    /* a quiet self-check: shortly after start and when the app comes back to the front after 10 minutes or more */
    if (!preview()) {
        setTimeout(function () { ensureRunning(false).then(null, function () {}); }, 20000);
        try {
            document.addEventListener("visibilitychange", function () {
                if (!document.hidden && Date.now() - lastEnsureAt > 600000) ensureRunning(false).then(null, function () {});
            });
        } catch (e0) {}
    }

    function soundsOk() {
        if (preview()) return Promise.resolve(false);
        return install().then(function () { return execCheck(runner("sounds-ok") + " >/dev/null 2>&1"); }, function () { return false; });
    }

    /* v8.7.35: play a test alert after N seconds. The wait runs in the root daemon, because the launcher's own timer
       stops as soon as another app (YouTube, an HDMI input) comes in front, so a timer here never fired there. */
    function playAlertIn(key, seconds, volume, pauseRadio) {
        if (preview()) return Promise.reject(new Error("preview"));
        var vol = isFinite(volume) ? String(Math.max(0.1, Math.min(1.5, Number(volume))).toFixed(2)) : cachedCfg.alertVol;
        var pr = pauseRadio === false ? "0" : "1";
        var secs = Math.max(1, Math.min(120, Math.floor(Number(seconds) || 8)));
        Object.keys(queues).forEach(function (qq) { if (qq.indexOf("alert-in|") === 0) queues[qq] = null; });
        return install().then(ensureSounds).then(function () {
            return command("alert-in", secs + " " + safeArg(key || "dhuhr") + " " + safeArg(vol) + " " + safeArg(pr));
        }).then(function (out) {
            return !out || /^SCHEDULED/.test(out || "");
        });
    }

    function repairAudio() { return command("repair"); }

    /* Alert readiness: what the prayer/task alerts need, as plain yes/no lines. Read-only: starts no audio. */
    var READINESS_TOTAL_MS = 45000;
    var READY_FAIL_KEY = "apl.bgReadinessFail";
    function markReadinessFail(why) { try { global.localStorage.setItem(READY_FAIL_KEY, JSON.stringify({ at: Date.now(), why: String(why || "the bridge did not answer").slice(0, 140) })); } catch (e) {} }
    function lastReadinessFail() { try { return JSON.parse(global.localStorage.getItem(READY_FAIL_KEY) || "null"); } catch (e) { return null; } }
    function clearReadinessFail() { try { global.localStorage.removeItem(READY_FAIL_KEY); } catch (e) {} }
    /* v8.9.374 (review): the check could still look hung - eight to ten probes, each with its own ceiling, and the lines
       joined only at the end. So: one total cap for the whole check, lines handed over as each probe returns (onLine),
       and the failure remembered as well as the success, so the next open says what happened without probing again. */
    function readiness(onLine) {
        if (preview()) return Promise.resolve("Preview: nothing to check here");
        var lines = [], out = {};
        function emit() {
            if (typeof onLine !== "function") return;
            try { onLine(lines.join("\n")); } catch (e) {}
        }
        function row(k, v) { out[k] = v; lines.push(k + ": " + (v === true ? "OK" : v === false ? "NO" : v)); emit(); }
        /* every probe is bounded. None of these had a timeout, so a bridge that stopped answering left the screen
           waiting for ever - the owner pressed the check and it never came back. */
        function chk(label, cmd, ms) {
            return bounded(execCheck(cmd), ms || 8000, label).then(function (ok) { row(label, ok); return ok; },
                                                                    function () { row(label, false); return false; });
        }
        function sentence() {
            var last = lastAnswered();
            lines.push(APL.t("The bridge is not answering. It last answered at {t}.", {
                t: last ? new Date(last).toTimeString().slice(0, 8) : APL.t("no answer recorded yet")
            }));
            var f = lastReadinessFail();
            if (f && f.at) lines.push(APL.t("The last check failed at {t}.", { t: new Date(f.at).toTimeString().slice(0, 8) }));
            lines.push(APL.t("Until it answers, the prayer alert opens the launcher to play the adhan."));
            emit();
            return lines.join("\n");
        }
        var chain = bounded(available(true), 15000, "Vetro").then(function (up) {
            row("Vetro reachable (port 8099) + GStreamer", up);
            if (!up) { lines.push("Why: " + (state.why || "unknown")); emit(); return null; }
            return bounded(install(), 20000, "install").then(function () { row("Daemon installed", true); }, function (e) {
                row("Daemon installed", false); lines.push("Why: " + String((e && e.message) || e).slice(0, 200)); emit();
            }).then(function () {
                /* the check repairs before it reports. A bridge that is not answering is killed and started again
                   once, so pressing the check is also how the daemon route comes back without a TV restart. */
                return bounded(revive(), 40000, "revive").then(function (r) {
                    row("Bridge answers", !!(r && r.ok));
                    if (r && r.why) { lines.push("Why: " + String(r.why).slice(0, 200)); emit(); }
                }, function (e) { row("Bridge answers", false); lines.push("Why: " + String((e && e.message) || e).slice(0, 200)); emit(); });
            }).then(function () {
                return chk("Pulse socket found", "find /run /var/run /tmp -type s -path '*/pulse*/native' -print -quit 2>/dev/null | grep -q .");
            }).then(function () { return chk("pactl available", "command -v pactl >/dev/null 2>&1"); })
              .then(function () { return chk("Alert sounds stored on the TV", runner("sounds-ok") + " >/dev/null 2>&1", 15000); })
              .then(function () {
                  return bounded(health(), 20000, "health").then(function (h) { row("Alert keeper running", !!h.keeper); row("Pulse route", h.pulse || "unknown"); },
                                                                  function () { row("Alert keeper running", false); });
              });
        }).then(function () {
            lines.push("");
            if (out["Bridge answers"] !== true) { markReadinessFail(state.why || "the bridge did not answer"); return sentence(); }
            clearReadinessFail();
            lines.push(out["Pulse socket found"] === true && out["pactl available"] === true
                ? "Next: press \"Play a Test Alert\" with YouTube or an HDMI input in front, and listen."
                : "The test alert is not likely to be heard until the NO lines above are fixed.");
            emit();
            return lines.join("\n");
        }, function () {
            /* even a failure before the first row ends with the same sentence, never with nothing */
            markReadinessFail(state.why || "the check stopped early");
            return sentence();
        });
        /* the total cap: whatever is still running, the screen gets an answer and what has been measured so far */
        return bounded(chain, READINESS_TOTAL_MS, "the whole check").then(function (text) {
            return text;
        }, function () {
            markReadinessFail("the check ran past " + Math.round(READINESS_TOTAL_MS / 1000) + " s");
            lines.push("");
            lines.push(APL.t("The check stopped after {n} seconds.", { n: String(Math.round(READINESS_TOTAL_MS / 1000)) }));
            return sentence();
        });
    }

    // Read-only decoder availability snapshot. It executes no playback command.
    function decoderSnapshot() {
        if (preview()) return Promise.resolve("APL_DECODER_CAPABILITY_SNAPSHOT preview");
        return install().then(function () {
            return runExec(runner("decoder-snapshot") + " 2>&1");
        }).then(function (out) {
            return "APL_DECODER_CAPABILITY_SNAPSHOT\n" + String(out || "no decoder snapshot returned").slice(0, 1600);
        }, function (e) {
            return "APL_DECODER_CAPABILITY_SNAPSHOT\nERROR=" + String((e && e.message) || e || "unknown").replace(/[\r\n]+/g, " ").slice(0, 420);
        });
    }

    // Read-only Pulse connectivity snapshot. It executes no playback command.
    function pulseSnapshot() {
        if (preview()) return Promise.resolve("APL_PULSE_CONNECTION_SNAPSHOT preview");
        return install().then(function () {
            return runExec(runner("pulse-snapshot") + " 2>&1");
        }).then(function (out) {
            return "APL_PULSE_CONNECTION_SNAPSHOT\n" + String(out || "no snapshot returned").slice(0, 2400);
        }, function (e) {
            return "APL_PULSE_CONNECTION_SNAPSHOT\nERROR=" + String((e && e.message) || e || "unknown").replace(/[\r\n]+/g, " ").slice(0, 420);
        });
    }

    // Read-only report used after reproducing an external-video handoff. The
    // direct MessagePort response is shown first because some older root-agent /
    // Vetro combinations resolve commands but lose their JSON body on the way
    // back to the WebView. Do not infer "yes" from such an empty reply.
    function transportProbe() {
        if (!sys.bridge) return Promise.resolve({ usable: false, report: "APL_VETRO_TRANSPORT\nBRIDGE_API=missing" });
        return sys.bridge("POST", "/exec", JSON.stringify({ cmd: "printf APL_TRANSPORT_PROBE" }), 60000).then(function (r) {
            var status = r && r.status, raw = String((r && r.body) || ""), data = null;
            try { data = JSON.parse(raw); } catch (e) {}
            var lines = [
                "APL_VETRO_TRANSPORT",
                "HTTP_STATUS=" + (status || 0),
                "REPLY_BYTES=" + raw.length,
                "JSON_REPLY=" + (data ? "yes" : "no")
            ];
            if (data) {
                lines.push("JSON_KEYS=" + Object.keys(data).sort().join(","));
                lines.push("EXEC_OK=" + (data.ok === true ? "yes" : data.ok === false ? "no" : "missing"));
                lines.push("EXIT_CODE=" + (data.exit_code === undefined ? "missing" : data.exit_code));
                lines.push("OUTPUT_BYTES=" + String(data.output || "").length);
                lines.push("STDERR_BYTES=" + String(data.stderr || "").length);
                if (data.error !== undefined) lines.push("VETRO_ERROR=" + String(data.error || "").replace(/[\r\n]+/g, " ").slice(0, 420));
                lines.push("PROBE_OUTPUT=" + String(data.output || "").replace(/[\r\n]+/g, " ").slice(0, 100));
            } else if (raw) {
                lines.push("RAW_REPLY=" + raw.replace(/[\r\n]+/g, " ").slice(0, 420));
            }
            return { usable: !!(data && typeof data.ok === "boolean" && data.exit_code !== undefined), report: lines.join("\n") };
        }, function (e) {
            return { usable: false, report: "APL_VETRO_TRANSPORT\nBRIDGE_ERROR=" + String((e && e.message) || e || "unknown").replace(/[\r\n]+/g, " ").slice(0, 420) };
        });
    }

    function installFailureReport(reason) {
        var why = String((reason && reason.message) || reason || "daemon install failed").replace(/[\r\n]+/g, " ").slice(0, 360);
        var probe = [
            "echo APL_DAEMON_INSTALL_DEBUG",
            "echo FAILURE=" + why.replace(/[^A-Za-z0-9 ._:/=-]/g, "_"),
            "for p in '" + PERSIST_SCRIPT + "' '" + RUN_SCRIPT + "'; do",
            "echo PATH=$p",
            "if [ -e \"$p\" ]; then",
            "ls -l \"$p\" 2>&1",
            "wc -c < \"$p\" 2>/dev/null | sed 's/^/BYTES=/'",
            "head -n 1 \"$p\" 2>/dev/null | sed 's/^/FIRST=/'",
            "sh -n < \"$p\" 2>/dev/null; echo SYNTAX_EXIT=$?",
            "v=$(APL_DAEMON_SOURCE=\"$p\" sh -c 'cat \"$APL_DAEMON_SOURCE\" | sh -s -- version' 2>&1); rc=$?; echo \"VERSION=$v\"; echo VERSION_EXIT=$rc",
            "else echo MISSING; fi",
            "done"
        ].join("\n");
        return runExec(probe).then(function (out) {
            return "APL_DAEMON_INSTALL_DEBUG\n" + String(out || "no debug output").slice(0, 2600);
        }, function (e) {
            return "APL_DAEMON_INSTALL_DEBUG\nFAILURE=" + why + "\nDEBUG_COMMAND_ERROR=" +
                   String((e && e.message) || e || "unknown").replace(/[\r\n]+/g, " ").slice(0, 420);
        });
    }

    function diagnostic() {
        if (preview()) return Promise.resolve("APL_AUDIO_DIAGNOSTIC preview");
        return transportProbe().then(function (probe) {
            // With no verifiable raw response, the old result could only mark every
            // check yes. Return the transport facts instead of a misleading report.
            if (!probe.usable) return probe.report;
            return install().then(function () {
                return runExec(runner("diagnostic") + " 2>&1");
            }).then(function (out) {
                if (out && out !== "MISSING_DAEMON") return probe.report + "\n\n" + out;
                return binaryReport("APL_AUDIO_DIAGNOSTIC", "daemon command completed; root stdout unavailable").then(function (report) {
                    return probe.report + "\n\n" + report;
                });
            }, function (e) {
                return installFailureReport(e).then(function (report) {
                    return probe.report + "\n\n" + report;
                });
            });
        });
    }

    function lastFired() {
        if (preview()) return Promise.resolve({ prayer: "", task: "" });
        return install().then(function () {
            return runExec(runner("last-fired") + " 2>/dev/null | tail -1");
        }).then(function (line) {
            var mp = /PRAYER=([^\t\r\n]*)/.exec(line || "");
            var mt = /TASK=([^\t\r\n]*)/.exec(line || "");
            return { prayer: mp ? mp[1] : "", task: mt ? mt[1] : "" };
        }, function () { return { prayer: "", task: "" }; });
    }

    APL.bgAudio = {
        scriptPath: PERSIST_SCRIPT,
        available: available,
        availableProbe: availableProbe,
        readRootProbe: readRootProbe,   /* v8.9.376: the probe's own verdict, so a test can hold it */
        revive: revive,
        lastAnswered: lastAnswered,
        install: install,
        start: start,
        stop: stop,
        ensure: ensure,
        hdmiRecover: function () { return command("hdmi-recover"); },
        repairAudio: repairAudio,
        decoderSnapshot: decoderSnapshot,
        pulseSnapshot: pulseSnapshot,
        diagnostic: diagnostic,
        health: health,
        ensureRunning: ensureRunning,
        readiness: readiness,
        pause: pause,
        resume: resume,
        status: status,
        state: function () { return state; },
        playAlert: playAlert,
        playAlertIn: playAlertIn,
        soundsOk: soundsOk,
        test: function (key) { return playAlert(key || "dhuhr"); },
        syncPrayerSchedule: syncPrayerSchedule,
        syncTaskSchedule: syncTaskSchedule,
        lastFired: lastFired,
        log: function () { return runExec(runner("log") + " 2>/dev/null | tail -12"); }
    };
})(window);
