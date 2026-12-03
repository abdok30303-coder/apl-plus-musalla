/* ============================================================
   radio.js — Qur'an Cairo (Egyptian Quran Radio), background-capable playback.

   v1.3.0 (his request, Dec 3): the station plays through the Vetro root
   daemon (GStreamer -> Pulse), so it keeps sounding while the launcher is in
   the background and over HDMI. The page is a controller: it starts the
   daemon, watches its status, and rotates the address if the stream stays
   dead. AVPlay/HTML5 in-page playback remains the fallback when the
   background engine is unavailable (that path is still foreground-only).
   Earlier (v1.2.37): the station played through Samsung AVPlay only, while
   APL Launcher is in front. What changed:
     - several direct MP3 stream URLs (site-config.js radio.urls) are tried
       in turn instead of one web-page address; the last good one goes first;
     - once playing, any error, end of stream, stall, or a player the TV
       released triggers an automatic reconnect with back-off, for as long as
       the radio is wanted and the launcher is in front;
     - the network coming back reconnects at once;
     - a failed resume after a prayer alert reconnects instead of throwing.
   Prayer alerts remain on their separate Pulse sample route.
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL, sys = APL && APL.sys;
    if (!APL || !sys) return;

    function T(x) { return APL.t ? APL.t(x) : x; }
    var SITE = global.APL_SITE || {};
    var CFG = SITE.radio || {};
    var DEFAULT_URLS = [
        "https://radio.xecod.com/station/quran-cairo",
        "https://stream.radiojar.com/8s5u5tpdtwzuv",
        "https://n12.radiojar.com/8s5u5tpdtwzuv"
    ];
    var INTENT_KEY = "apl.radio.wanted";
    var GOOD_KEY = "apl.radio.good";
    var PREPARE_TIMEOUT = 15000;      // one stream address
    var STALL_LIMIT = 20000;          // buffering this long = reconnect
    var WATCH_EVERY = 8000;           // player state check while playing
    var RETRY_MIN = 2000, RETRY_MAX = 15000;

    var av = global.webapis && global.webapis.avplay;
    var avOpen = false, session = 0;
    var h5 = null, h5Last = -1, h5Still = 0;      // second engine: the page's own audio element, used if AVPlay cannot play the station
    var prepareTimer = null, stallTimer = null, watchTimer = null, retryTimer = null;
    var abortAttempt = null, retryCount = 0, curUrl = "";
    var mode = "", playing = false, preparing = false, pausedForAlert = false, why = "";
    var waiters = [];
    /* v8.7.66: stations of the list (Shoutcast MP3) are watched more closely: the audio clock must keep moving, and after
       a stall the other host (backup.qurango.net) is tried first. Cairo keeps the old settings. */
    var avLast = -1, avStill = 0, avMoved = false, rot = 0;
    function isStation() { return !!(sys.pref("radioStation") && APL.radioStations && APL.radioStations.get(sys.pref("radioStation"))); }
    /* v8.9.104: episode-list stations (kids stories) remember where they stopped */
    function epStation() {
        var st = sys.pref("radioStation");
        return (st && APL.radioStations && typeof APL.radioStations.episodic === "function" && APL.radioStations.episodic(st)) ? st : "";
    }
    function epIndex() { var i = parseInt(storeGet("radio_ep_" + epStation()), 10); return (i > 0) ? i : 0; }
    function epSet(i) { var st = epStation(); if (st) storeSet("radio_ep_" + st, i > 0 ? String(i) : ""); }
    function epPos() { var i = parseInt(storeGet("radio_eppos_" + epStation()), 10); return (i > 0) ? i : 0; }
    function epPosSet(sec) { var st = epStation(); if (st) storeSet("radio_eppos_" + st, sec > 2 ? String(Math.round(sec)) : ""); }
    var pendingSeekMs = 0, epSaveTimer = null;

    function storeGet(k) { try { return global.localStorage.getItem(k) || ""; } catch (e) { return ""; } }
    function storeSet(k, v) { try { if (v) global.localStorage.setItem(k, v); else global.localStorage.removeItem(k); } catch (e) {} }

    /* Address list: a custom address from Settings first (the old web-page
       address of earlier builds is ignored), then the configured streams,
       with the last address that worked moved to the front. */
    function urls() {
        var out = [];
        function add(u) {
            u = String(u || "").trim();
            if (!/^https?:\/\//i.test(u)) return;
            if (out.indexOf(u) < 0) out.push(u);
        }
        /* v8.7.65: a station picked from the list (long press on the Radio tile) plays alone; no silent switch to Cairo */
        var st = sys.pref("radioStation");
        if (st && APL.radioStations) {
            APL.radioStations.urls(st).forEach(add);
            if (out.length) {
                var r = rot % out.length;
                if (r) out = out.slice(r).concat(out.slice(0, r));
                return out;
            }
        }
        add(sys.pref("radioUrl"));
        (CFG.urls && CFG.urls.length ? CFG.urls : DEFAULT_URLS).forEach(add);
        if (!out.length) DEFAULT_URLS.forEach(add);
        var good = storeGet(GOOD_KEY), gi = out.indexOf(good);
        if (gi > 0) { out.splice(gi, 1); out.unshift(good); }
        return out;
    }
    function url() { return curUrl || urls()[0]; }
    function wanted() { return storeGet(INTENT_KEY) === "1"; }
    function setWanted(on) { storeSet(INTENT_KEY, on ? "1" : ""); }
    function listeners(fn) { if (typeof fn === "function") waiters.push(fn); }
    function state() {
        return {
            playing: playing,
            starting: preparing,
            mode: mode,
            url: url(),
            why: why,
            background: mode === "daemon",
            solid: mode === "daemon" ? "daemon" : (mode === "avplay" || mode === "html5" ? "launcher" : ""),
            wanted: wanted(),
            bgReport: bgReport,
            pausedForAlert: pausedForAlert,
            engine: mode === "daemon" ? "Vetro" : (mode === "html5" ? "HTML5 audio" : "AVPlay")
        };
    }
    function changed() {
        var s = state();
        waiters.forEach(function (fn) { try { fn(s); } catch (e) {} });
    }
    function errorText(e) {
        var s = String((e && (e.message || e.name || e.code)) || e || "unknown error");
        return s.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").slice(0, 260);
    }
    function clearTimers() {
        if (prepareTimer) { clearTimeout(prepareTimer); prepareTimer = null; }
        if (stallTimer) { clearTimeout(stallTimer); stallTimer = null; }
        if (watchTimer) { clearInterval(watchTimer); watchTimer = null; }
        if (epSaveTimer) { clearInterval(epSaveTimer); epSaveTimer = null; }
    }
    function clearRetry() { if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; } }
    function closeH5() {
        if (!h5) return;
        var a = h5; h5 = null; h5Last = -1; h5Still = 0;
        try {
            a.onerror = a.onplaying = a.onended = null;
            a.pause();
            a.src = "";
            a.removeAttribute("src");
            a.load();
        } catch (e) {}
    }
    function closeAvPlay() {
        clearTimers();
        closeH5();
        var p = global.webapis && global.webapis.avplay;
        if (p) {
            try {
                var s = "";
                try { s = String(p.getState()); } catch (e0) {}
                if (s === "PLAYING" || s === "PAUSED" || s === "READY") {
                    try { p.stop(); } catch (e1) {}
                }
                try { p.close(); } catch (e2) {}
            } catch (e) {}
        }
        if (av && av !== p) {
            try {
                try { av.stop(); } catch (e3) {}
                try { av.close(); } catch (e4) {}
            } catch (e) {}
        }
        avOpen = false;
    }
    /* ---- one attempt on one address ---- */
    function openOne(targetUrl, token) {
        return new Promise(function (resolve, reject) {
            av = global.webapis && global.webapis.avplay;      // looked up again: it may not have existed at start-up
            if (!av || typeof av.open !== "function" || typeof av.prepareAsync !== "function") {
                reject(new Error("AVPlay API is unavailable on this TV."));
                return;
            }
            var settled = false;
            function bad(phase, e) {
                if (settled) return;
                settled = true;
                abortAttempt = null;
                closeAvPlay();
                reject(new Error("AVPlay " + phase + ": " + errorText(e)));
            }
            function runtimeFailure(phase, e) {
                if (token !== session) return;
                if (!settled) { bad(phase, e); return; }
                lostStream(token, phase, e);
            }
            closeAvPlay();
            abortAttempt = function () { bad("stopped", "stopped"); };
            try {
                av.open(targetUrl);
                avOpen = true;
                if (typeof av.setListener === "function") {
                    av.setListener({
                        onbufferingstart: function () {
                            if (token !== session) return;
                            if (settled && playing) {
                                if (stallTimer) clearTimeout(stallTimer);
                                /* v8.9.99: the message said 20 seconds while a picked station gives up after 10 (review R4) */
                                var stallMs = isStation() ? 10000 : STALL_LIMIT;
                                stallTimer = setTimeout(function () {
                                    stallTimer = null;
                                    runtimeFailure("stalled", "buffering for over " + (stallMs / 1000) + " seconds");
                                }, stallMs);
                            }
                        },
                        onbufferingcomplete: function () {
                            if (stallTimer) { clearTimeout(stallTimer); stallTimer = null; }
                        },
                        onstreamcompleted: function () {
                            if (epStation()) { episodeNext(token); return; }
                            runtimeFailure("stream ended", "the station closed the stream");
                        },
                        onerror: function (e) { runtimeFailure("error", e); }
                    });
                }
                prepareTimer = setTimeout(function () {
                    prepareTimer = null;
                    bad("prepare timed out", "no ready callback after " + (PREPARE_TIMEOUT / 1000) + " seconds");
                }, PREPARE_TIMEOUT);
                av.prepareAsync(function () {
                    if (settled) return;
                    if (token !== session) { bad("stopped", "stopped"); return; }
                    if (prepareTimer) { clearTimeout(prepareTimer); prepareTimer = null; }
                    try {
                        av.play();
                        settled = true;
                        abortAttempt = null;
                        resolve(true);
                    } catch (e) { bad("play", e); }
                }, function (e) { bad("prepare", e); });
            } catch (e) { bad("open", e); }
        });
    }

    /* ---- second engine: <audio>. Judged by the clock moving, not by a promise resolving. ---- */
    function openH5(targetUrl, token) {
        return new Promise(function (resolve, reject) {
            var a, done = false, t0 = Date.now(), poll = null, giveUp = null;
            function fin(ok, e) {
                if (done) return; done = true;
                clearInterval(poll); clearTimeout(giveUp); abortAttempt = null;
                if (ok) { h5 = a; resolve(true); return; }
                try { a.onerror = null; a.pause(); a.removeAttribute("src"); a.load(); } catch (e2) {}
                reject(new Error("HTML5 audio: " + errorText(e)));
            }
            try {
                a = new global.Audio();
                h5 = a;
                a.preload = "auto";
                a.onerror = function () { fin(false, "media error " + (a.error ? a.error.code : "?")); };
                abortAttempt = function () { fin(false, "stopped"); };
                a.src = targetUrl;
                var pr = a.play();
                if (pr && pr.catch) pr.catch(function (e) { fin(false, e); });
                poll = setInterval(function () {
                    if (token !== session) { fin(false, "stopped"); return; }
                    if (a.currentTime > 0.4 && !a.paused) fin(true);
                }, 300);
                giveUp = setTimeout(function () { fin(false, "no sound after 10 seconds"); }, 10000);
            } catch (e) { fin(false, e); }
        });
    }

    /* ---- try every address once, starting with the preferred one ---- */
    function connectChain(token) {
        var list = urls(), k = 0, lastWhy = "", errs = [];
        return new Promise(function (resolve, reject) {
            (function next() {
                if (token !== session) { reject(new Error("AVPlay stopped")); return; }
                if (k >= 2 * list.length) { reject(new Error(errs.length ? errs.join(" | ") : (lastWhy || "no stream address worked"))); return; }
                var useH5 = k >= list.length;
                curUrl = list[k % list.length]; k++;
                var step = k % list.length || list.length;
                why = (useH5 ? "HTML5 audio preparing… (" : "AVPlay preparing… (") + step + "/" + list.length + ")";
                changed();
                (useH5 ? openH5(curUrl, token) : openOne(curUrl, token)).then(function () {
                    if (token !== session) { closeAvPlay(); reject(new Error("AVPlay stopped")); return; }
                    storeSet(GOOD_KEY, curUrl);
                    mode = useH5 ? "html5" : "avplay";
                    resolve(true);
                }, function (e) {
                    lastWhy = errorText(e);
                    errs.push((useH5 ? "H" : "A") + step + " " + String(curUrl).replace(/^https?:\/\//, "").slice(0, 26) + " → " + lastWhy.slice(0, 70));
                    next();
                });
            })();
        });
    }

    function onConnected(token) {
        if (token !== session) return;
        preparing = false;
        playing = true;
        mode = h5 ? "html5" : "avplay";
        why = "";
        retryCount = 0;
        avLast = -1; avStill = 0; avMoved = false;
        clearRetry();
        // The TV can release a player without any callback (alert focus, source
        // change). Check the real player state while we believe we are playing.
        if (watchTimer) clearInterval(watchTimer);
        watchTimer = setInterval(function () {
            if (token !== session || !playing) return;
            var st = "";
            if (h5) {                                   // HTML5 engine: the clock must keep moving
                if (h5.ended && epStation()) { episodeNext(token); return; }
                var ct = h5.currentTime;
                h5Still = (ct === h5Last || h5.paused || h5.ended) ? h5Still + 1 : 0;
                h5Last = ct;
                if (h5Still >= (isStation() ? 3 : 2)) lostStream(token, "player state", "audio clock stopped");
                return;
            }
            try { st = String(av.getState()); } catch (e) { st = "ERROR"; }
            if (st === "PLAYING" && isStation()) {
                /* AVPlay can say PLAYING while the stream delivers nothing: judge by the play position moving */
                var cp = -1;
                try { cp = Number(av.getCurrentTime()); } catch (e5) { cp = -1; }
                if (cp >= 0) {
                    if (avLast >= 0 && cp !== avLast) { avMoved = true; avStill = 0; }
                    else if (avLast >= 0) avStill++;
                    avLast = cp;
                    if (avMoved && avStill >= 3) { lostStream(token, "no progress", "the audio position stopped moving"); return; }
                }
            }
            if (st !== "PLAYING") {
                if (document.hidden && bgOK()) {            // released while another app is in front: do not reopen now
                    closeAvPlay(); playing = false; mode = ""; clearTimers();
                    why = "Background: the TV released the player (" + st + ")"; changed();
                    return;
                }
                lostStream(token, "player state", st);
            }
        }, isStation() ? 4000 : WATCH_EVERY);
        if (pendingSeekMs > 0) {
            var sk = pendingSeekMs; pendingSeekMs = 0;
            try {
                if (h5) h5.currentTime = sk / 1000;
                else if (av) av.seekTo(sk);
            } catch (esk) {}
        }
        if (epStation() && !epSaveTimer) {
            epSaveTimer = setInterval(function () {
                if (!playing) return;
                var c = -1;
                try {
                    if (h5) c = h5.currentTime;
                    else if (av) c = Number(av.getCurrentTime()) / 1000;
                } catch (ec2) {}
                if (c > 0) epPosSet(c);
            }, 5000);
        }
        changed();
    }

    /* v8.9.104: one episode ended: move to the next (wrapping at the end) and keep playing */
    function episodeNext(token) {
        if (token !== session) return;
        var n = urls().length;
        if (!n) return;
        var idx = (epIndex() + 1) % n;
        epSet(idx);
        epPosSet(0);
        rot = idx;
        curUrl = "";
        connectChain(token).then(function () { onConnected(token); }, function (e) {
            if (token === session) runtimeFailure("episode", e);
        });
    }

    /* The stream dropped while we wanted it: reconnect, for as long as the
       radio is wanted and the launcher is in front. */
    function lostStream(token, phase, e) {
        if (token !== session) return;
        if (isStation()) rot++;                 // the next try starts on the other host
        closeAvPlay();
        playing = false;
        why = "AVPlay " + phase + ": " + errorText(e);
        scheduleRetry();
    }
    function scheduleRetry(immediate) {
        clearRetry();
        if (!wanted() || document.hidden || pausedForAlert) {
            preparing = false; playing = false; mode = "";
            changed();
            return;
        }
        var delay = immediate ? 0 : Math.min(RETRY_MIN * Math.pow(2, retryCount), RETRY_MAX);
        retryCount++;
        preparing = true;
        playing = false;
        mode = "avplay";
        if (delay) why = "Reconnecting in " + Math.round(delay / 1000) + "s… (" + why + ")";
        changed();
        var mine = session;
        retryTimer = setTimeout(function () {
            retryTimer = null;
            if (mine !== session || !wanted() || document.hidden) return;
            var token = ++session;
            connectChain(token).then(function () { onConnected(token); }, function (err) {
                if (token !== session) return;
                why = errorText(err);
                scheduleRetry();
            });
        }, delay);
    }

    /* ---- the background engine drives playback (v1.3.0) ---- */
    var DAEMON_DEAD_LIMIT = 3, daemonDead = 0;
    function daemonOK() { return !!(APL.bgAudio && typeof APL.bgAudio.start === "function" && typeof APL.bgAudio.status === "function"); }

    function daemonPoll(token) {
        APL.bgAudio.status().then(function (st) {
            if (token !== session || mode !== "daemon") return;
            if (st.playing || st.starting) {
                daemonDead = 0;
                /* the daemon may be on a fallback mirror: say so when the live address differs */
                var backup = !!(st.playing && st.url && curUrl && st.url !== curUrl);
                /* only a proven playback of the requested address earns the good-address mark
                   (BUSY/DEFERRED/YIELDED do not, and a fallback mirror proves nothing about it).
                   onDaemonUp flips playing before the first poll, so this must not sit behind
                   the !playing/preparing gate, and an adopted session can have an empty curUrl */
                if (st.playing && curUrl && !backup) storeSet(GOOD_KEY, curUrl);
                var newWhy = backup ? T("Playing from a backup source") : "";
                if (!playing || preparing || why !== newWhy) {
                    playing = true; preparing = !!st.starting; why = newWhy;
                    changed();
                }
                return;
            }
            if (st.paused || st.yielded) {
                /* the daemon pauses around alerts itself; YIELDED means a media app is in front (v4.18) */
                daemonDead = 0;
                if (playing || preparing) {
                    playing = false; preparing = false;
                    why = st.yielded ? T("Paused while a media app is open") : T("Paused");
                    changed();
                }
                return;
            }
            /* stopped underneath us: the daemon's supervisor usually revives a wanted stream
               within seconds; give it a few polls, then rotate the address */
            if (!wanted() || pausedForAlert) return;
            if (!why) { why = T("Reconnecting through the background engine…"); changed(); }
            daemonDead++;
            if (daemonDead < (epStation() ? 1 : DAEMON_DEAD_LIMIT)) return;
            daemonDead = 0;
            playing = false; preparing = false;
            rot++;
            var list = urls();
            if (epStation()) epSet(rot % list.length);
            curUrl = list[rot % list.length];
            why = T("Reconnecting through the background engine…");
            changed();
            APL.bgAudio.start(curUrl).then(function () {
                if (token !== session || mode !== "daemon") return;
                playing = true; preparing = false; why = "";
                changed();
            }, function (e) {
                if (token !== session || mode !== "daemon") return;
                why = errorText(e);
                changed();
            });
        }, function () {});
    }

    function onDaemonUp(token, st0) {
        if (token !== session) return;
        preparing = false;
        playing = !(st0 && (st0.yielded || st0.paused));
        mode = "daemon";
        why = (st0 && st0.yielded) ? T("Paused while a media app is open") : ((st0 && st0.paused) ? T("Paused") : "");
        retryCount = 0;
        daemonDead = 0;
        clearRetry();
        if (watchTimer) clearInterval(watchTimer);
        watchTimer = setInterval(function () {
            if (token !== session || mode !== "daemon") return;
            daemonPoll(token);
        }, WATCH_EVERY);
        daemonPoll(token);
        changed();
    }

    function startDaemon(targetUrl) {
        var token = ++session;
        preparing = true;
        playing = false;
        mode = "daemon";
        why = T("Starting through the background engine…");
        changed();
        return APL.bgAudio.available().then(function (ok) {
            if (!ok) throw new Error((APL.bgAudio.state && APL.bgAudio.state().why) || "background engine unavailable");
            return APL.bgAudio.start(targetUrl);
        }).then(function (res) {
            if (token !== session) throw new Error("stopped");
            onDaemonUp(token, res === "yielded" ? { yielded: true } : null);
            return true;
        });
    }

    /* ---- public controls ---- */
    function playAvPlay(targetUrl) {
        var token = ++session;
        preparing = true;
        playing = false;
        mode = "avplay";
        why = "AVPlay preparing…";
        changed();
        return connectChain(token).then(function () {
            onConnected(token);
            return true;
        }, function (e) {
            if (token === session) {
                closeAvPlay();
                preparing = false; playing = false; mode = "";
                why = errorText(e);
                setWanted(false);
                changed();
            }
            throw e;
        });
    }

    /* ---- public controls ---- */
    function play(forcedUrl) {
        if (playing && (mode === "avplay" || mode === "html5")) {
            return Promise.resolve(true);
        }
        if (preparing) return Promise.resolve(false);
        if (global.APL && global.APL.quranAudio && global.APL.quranAudio.pause) {
            try { global.APL.quranAudio.pause(); } catch (e) {}
        }
        pausedForAlert = false;
        clearRetry();
        retryCount = 0;
        rot = epStation() ? epIndex() : 0;
        setWanted(true);
        var targetUrl = forcedUrl || url();
        curUrl = targetUrl;
        if (epStation()) {
            /* episode lists (kids stories) play in-page so the saved position can be
               restored exactly; the daemon gains seeking with the v2 playlist player */
            pendingSeekMs = epPos() * 1000;
            bgReport = "";
            return playAvPlay(targetUrl);
        }
        if (daemonOK()) {
            return startDaemon(targetUrl).then(null, function (e) {
                preparing = false;
                mode = "";
                if (!av && typeof global.Audio !== "function") throw e;
                /* the engine failed: in-page playback still works, in front only */
                bgReport = T("Background engine unavailable: the radio stops when an app opens.");
                return playAvPlay(targetUrl);
            });
        }
        bgReport = T("Background engine unavailable: the radio stops when an app opens.");
        return playAvPlay(targetUrl);
    }

    function stop(clearIntent) {
        session++;
        clearRetry();
        clearTimers();
        if (clearIntent !== false) setWanted(false);
        var wasDaemon = mode === "daemon";
        curUrl = "";
        preparing = false;
        playing = false;
        mode = "";
        pausedForAlert = false;
        retryCount = 0;
        why = "";
        stopHoWatch();
        handedOff = false;
        var abort = abortAttempt;
        abortAttempt = null;
        closeAvPlay();
        if (abort) { try { abort(); } catch (e) {} }
        if (wasDaemon && daemonOK()) { try { APL.bgAudio.stop().catch(function () {}); } catch (e2) {} }
        changed();
        return Promise.resolve(true);
    }

    /* v8.9.99: "playing" means sounding or connecting, not merely wanted (review R1). isPlaying() and toggle()
       follow what the radio is really doing, the way the Living Mihrab's OK already does (ambient.js v8.7.44):
       with "wanted" alone in here, the control centre said "Playing" over a silent radio and the first OK
       stopped nothing. The wanted / leftover-player reading is gone; nothing else used it. */
    function isPlaying() {
        if (playing || preparing) return true;
        if (h5 && !h5.paused) return true;
        return false;
    }

    function toggle() {
        return isPlaying() ? stop() : play();
    }

    function ensure() {
        if (isPlaying()) return Promise.resolve(true);
        if (!wanted()) return Promise.resolve(false);
        return play();
    }

    function pauseForAlert() {
        if (mode === "daemon") return Promise.resolve(false);   /* the daemon pauses the radio around alerts itself (PAUSE_RADIO) */
        if (!isPlaying() || !wanted() || sys.pref("radioDuringAlert") === false) return Promise.resolve(false);
        pausedForAlert = true;
        why = "Paused for prayer alert";
        changed();
        try {
            clearTimers();
            if (h5) h5.pause(); else if (av) av.pause();
            playing = false;
            return Promise.resolve(true);
        } catch (e) {
            why = "AVPlay pause: " + errorText(e);
            changed();
            return Promise.resolve(false);
        }
    }

    function resumeAfterAlert() {
        if (mode === "daemon") return Promise.resolve(false);
        if (!pausedForAlert) return Promise.resolve(false);
        pausedForAlert = false;
        if (!wanted()) return Promise.resolve(false);
        if (document.hidden) return Promise.resolve(false);
        closeAvPlay();
        playing = false;
        return play();
    }

    var hiddenAt = 0, bgReport = "";
    function bgOK() { return true; }
    var hoTimer = null, handedOff = false;
    function hoOK() { return false; }
    function stopHoWatch() { if (hoTimer) { clearInterval(hoTimer); hoTimer = null; } }
    function startHoWatch() {}
    function doHandoff() {}
    function endHandoff() { return false; }

    function backInFront() {
        stopHoWatch();
        if (!hiddenAt) return;
        hiddenAt = 0;
        if (mode === "daemon") {
            /* re-attach: read the engine's real state and resume watching */
            if (daemonOK()) onDaemonUp(++session);
            return;
        }
        if (!wanted() || pausedForAlert) return;
        scheduleRetry(true);
    }

    function releaseForVideo() {
        if (mode === "daemon") return false;   /* GStreamer holds no AVPlay resource; the radio plays over HDMI */
        if (!playing && !preparing && !avOpen) return false;
        stop(true);
        why = "Stopped because an input was opened.";
        changed();
        return true;
    }

    function leftLauncher() {
        if (!playing && !preparing && !pausedForAlert && !wanted()) return;
        hiddenAt = Date.now();
        if (mode === "daemon") {
            /* the daemon keeps the stream alive; the page only stops watching until it is back */
            clearTimers();
            clearRetry();
            why = T("Keeps the radio playing while other apps are open, through Vetro.");
            changed();
            return;
        }
        closeAvPlay();
        playing = false;
        mode = "";
        why = "Stopped because Salah Launcher is no longer in front.";
        changed();
    }

    document.addEventListener("visibilitychange", function () {
        if (document.hidden) leftLauncher();
        else backInFront();
    });
    global.addEventListener("pagehide", function () {
        leftLauncher();
    });

    global.addEventListener("online", function () {
        if (retryTimer && wanted() && !isPlaying() && !pausedForAlert && !document.hidden) {
            clearRetry();
            retryCount = 0;
            scheduleRetry(true);
        }
    });

    /* v8.9.104: the daemon may already be playing (page reload, keeper restart):
       adopt its state instead of showing a silent stopped radio */
    if (daemonOK() && wanted()) {
        APL.bgAudio.status().then(function (st) {
            if (!st || playing || preparing || mode === "daemon") return;
            if (st.playing || st.starting) onDaemonUp(++session);
            else if (st.yielded) onDaemonUp(++session, { yielded: true });
            else if (st.paused) onDaemonUp(++session, { paused: true });
        }, function () {});
    }

    APL.radio = {
        play: play,
        stop: stop,
        releaseForVideo: releaseForVideo,
        toggle: toggle,
        ensure: ensure,
        isPlaying: isPlaying,
        /* v8.7.70: the play position in ms of the engine in use (-1 when unknown); the listening timer counts only while it moves */
        clock: function () {
            try {
                if (mode === "html5" && h5) return Math.round(h5.currentTime * 1000);
                if (mode === "avplay" && av) return Number(av.getCurrentTime());
            } catch (e) {}
            return -1;
        },
        state: state,
        wanted: wanted,
        pauseForAlert: pauseForAlert,
        resumeAfterAlert: resumeAfterAlert,
        onChange: listeners,
        name: CFG.name || "إذاعة القرآن الكريم من القاهرة",
        url: url,
        urls: urls,
        /* v8.9.104: kids episode progress for the stations picker: { i, n, pos } or null */
        episodeInfo: function (id) {
            if (!APL.radioStations || typeof APL.radioStations.episodic !== "function" || !APL.radioStations.episodic(id)) return null;
            var n = APL.radioStations.urls(id).length;
            var i = parseInt(storeGet("radio_ep_" + id), 10) || 0;
            var pos = parseInt(storeGet("radio_eppos_" + id), 10) || 0;
            if (!i && !pos) return null;
            var nm = (typeof APL.radioStations.epName === "function") ? APL.radioStations.epName(id, i) : "";
            return { i: i, n: n, pos: pos, name: nm };
        },
        epReset: function (id) {
            storeSet("radio_ep_" + id, "");
            storeSet("radio_eppos_" + id, "");
            if (id && id === sys.pref("radioStation")) { rot = 0; curUrl = ""; pendingSeekMs = 0; }
        }
    };
})(window);
