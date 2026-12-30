/* ============================================================
   prayer-alert.js — spoken prayer alerts & task chimes via Vetro.

   Routes alerts through Vetro's persistent GStreamer root daemon first
   so alerts ALWAYS play reliably in both foreground and background
   (pausing & resuming Quran Radio automatically). Falls back to HTML5
   Audio + synthesized WebAudio chime on PC preview or when Vetro is
   unreachable.
   ============================================================ */
(function (global) {
    "use strict";
    function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */

    var APL = global.APL, sys = APL && APL.sys;
    if (!APL || !sys) return;

    var FILES = {
        fajr: "sounds/prayer/fajr.wav",
        dhuhr: "sounds/prayer/dhuhr.wav",
        asr: "sounds/prayer/asr.wav",
        maghrib: "sounds/prayer/maghrib.wav",
        isha: "sounds/prayer/isha.wav",
        task: "sounds/task-alert.wav",
        cannon: "sounds/ramadan-cannon.wav",
        "ramadan-cannon": "sounds/ramadan-cannon.wav"
    };
    var el = null, playingKey = "", resumeTimer = null;
    /* v8.9.136: a prayer alert does not bring back what it paused. The manager heard the Isha alert and then the
       radio's own adhan (the station broadcasts it at the same minute), which sounds like takbeer right after the
       alert. Only a non-prayer alert resumes now, and every alert records what was playing and what came back, for
       Settings > Alert Readiness Check. */
    var PRAYER_KEYS = { fajr: 1, dhuhr: 1, asr: 1, maghrib: 1, isha: 1, maghrib_ramadan: 1 };
    function isPrayerAlert(key) { return !!PRAYER_KEYS[String(key || "")]; }
    var wasPlaying = [];
    function sourcesPlaying() {
        var out = [];
        try { if (APL.radio && APL.radio.isPlaying && APL.radio.isPlaying()) out.push("radio"); } catch (e1) {}
        try { if (APL.audioPack && APL.audioPack.isPlaying && APL.audioPack.isPlaying()) out.push("recording"); } catch (e2) {}
        try { if (APL.quranAudio && APL.quranAudio.isPlaying && APL.quranAudio.isPlaying()) out.push("quran"); } catch (e3) {}
        try { if (APL.talawat && APL.talawat.isPlaying && APL.talawat.isPlaying()) out.push("talawat"); } catch (e4) {}
        return out;
    }

    function asset(p) { return p && global.APL_ASSET ? global.APL_ASSET(p) : p; }
    function volume() {
        var v = parseFloat(sys.pref("prayerAlertVolume"));
        return (v >= 0 && v <= 1) ? v : 0.92;
    }

    function audio() {
        if (el) return el;
        el = document.createElement("audio");
        el.preload = "auto";
        el.addEventListener("ended", finish);
        el.addEventListener("error", function () { beep(); finish(true); });   /* v8.9.136: the sound never played, so the paused sources come back */
        document.body.appendChild(el);
        return el;
    }

    function beep() {
        try {
            var AC = global.AudioContext || global.webkitAudioContext;
            if (!AC) return;
            var ctx = new AC();
            [0, 0.28, 0.56].forEach(function (t, i) {
                var o = ctx.createOscillator(), g = ctx.createGain();
                o.type = "sine";
                o.frequency.value = [523.25, 659.25, 880][i] || 880;
                g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
                g.gain.exponentialRampToValueAtTime(0.25 * volume(), ctx.currentTime + t + 0.04);
                g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.36);
                o.connect(g); g.connect(ctx.destination);
                o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.4);
            });
            setTimeout(function () { try { ctx.close(); } catch (e) {} }, 1400);
        } catch (e) {}
    }

    function finish(force) {   /* v8.9.136: force = the alert never played (daemon failed), so the paused sources come back whatever the key is */
        var ended = playingKey;                 /* v8.9.136: what just ended decides the resume and the diagnostic line */
        /* v8.9.143: the alert is over - started or not - so nothing is pending any more. A confirmed failure
           (force) and the alert's own end both land here. */
        clearLaunchPending(ended || launchPending);
        clearTimeout(resumeTimer);
        resumeTimer = null;
        playingKey = "";
        var resumed = [];
        if (force || !isPrayerAlert(ended)) {
            if (APL.radio && APL.radio.resumeAfterAlert) {
                resumed.push("radio");
                APL.radio.resumeAfterAlert().then(function (r) {
                    if (r && APL.toast) APL.toast(APL.t("Radio resumed"), true);
                });
            }
            /* v1.2.116: Surat Al-Kahf / the Eid takbeer (js/audio-pack.js) are paused and resumed like the radio */
            if (APL.audioPack && APL.audioPack.resumeAfterAlert) {
                resumed.push("recording");
                APL.audioPack.resumeAfterAlert().then(function (r) {
                    if (r && APL.toast) APL.toast(APL.t("Recording resumed"), true);
                });
            }
            if (APL.quranAudio && APL.quranAudio.resumeAfterAlert) {
                resumed.push("quran");
                APL.quranAudio.resumeAfterAlert().then(function (r) {
                    if (r && APL.toast) APL.toast(APL.lang === "ar" ? "تم استئناف تلاوة القرآن" : TX("Quran audio resumed"), true);
                });
            }
        }
        /* v8.9.268: a prayer alert that paused something ends with an offer, never with an automatic resume */
        if (!force && isPrayerAlert(ended) && (wasPlaying || []).length) {
            try { offerResume(); } catch (eO) {}
        }
        /* v8.9.143: the adhan ended, so the mute lifted for it can go back now - unless the user took the sound. */
        releaseMute("alert-end", ended);
        /* the line Settings > Alert Readiness Check shows: which alert, what it paused, what came back after it */
        diag({ lastAlert: { key: ended || "", at: Date.now(), wasPlaying: wasPlaying, resumed: resumed } });
        wasPlaying = [];
        /* v8.9.125: the adhan of an alarm launch ended: close the small card now, which also takes the TV back to
           the screen that was there before the alarm. The flag is cleared so a later alert cannot close a card twice. */
        if (alarmLaunchKey) {
            alarmLaunchKey = "";
            try { if (APL.adhanScreen && APL.adhanScreen.done) APL.adhanScreen.done("audio-end"); } catch (e5) {}
        }
    }
    /* v8.9.268: after a prayer alert the sound is NOT started again by itself. The radio begins the adhan in the same
       minute, and a resume that lands late is takbeer over the adhan. So: one card, one button, fifteen seconds, and
       any key - or the adhan starting - takes it away. */
    var offerEl = null, offerTimer = null, offerLeft = 0, offerKey = null;
    function closeOffer(resume) {
        if (offerTimer) { clearInterval(offerTimer); offerTimer = null; }
        if (offerKey) { try { document.removeEventListener("keydown", offerKey, true); } catch (e) {} offerKey = null; }
        if (offerEl && offerEl.parentNode) { try { offerEl.parentNode.removeChild(offerEl); } catch (e2) {} }
        offerEl = null;
        if (resume) resumePaused();
    }
    function resumePaused() {
        if (APL.radio && APL.radio.resumeAfterAlert) APL.radio.resumeAfterAlert().then(function (r) { if (r && APL.toast) APL.toast(APL.t("Radio resumed"), true); });
        if (APL.audioPack && APL.audioPack.resumeAfterAlert) APL.audioPack.resumeAfterAlert().then(function (r) { if (r && APL.toast) APL.toast(APL.t("Recording resumed"), true); });
        if (APL.quranAudio && APL.quranAudio.resumeAfterAlert) APL.quranAudio.resumeAfterAlert().then(function (r) { if (r && APL.toast) APL.toast(APL.lang === "ar" ? "تم استئناف تلاوة القرآن" : TX("Quran audio resumed"), true); });
        if (APL.talawat && APL.talawat.resumeAfterAlert) { try { APL.talawat.resumeAfterAlert(); } catch (eT) {} }
    }
    function offerResume() {
        closeOffer(false);
        var card = document.createElement("div");
        card.setAttribute("data-resume-offer", "1");
        card.style.cssText = "position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:60;" +
            "min-width:640px;max-width:1100px;box-sizing:border-box;padding:22px 30px;border-radius:22px;" +
            "background:linear-gradient(160deg,rgba(28,24,18,.96),rgba(14,12,10,.98));border:2px solid rgba(232,200,106,.55);" +
            "box-shadow:0 24px 60px rgba(0,0,0,.6);color:#F7F1E3;text-align:center;direction:rtl;font-size:26px;font-weight:600";
        var t = document.createElement("div");
        t.textContent = APL.lang === "ar" ? "تم إيقاف الصوت للأذان" : TX("The sound was paused for the adhan");
        var b = document.createElement("div");
        b.style.cssText = "margin-top:10px;color:#E8C86A;font-weight:700";
        b.textContent = (APL.lang === "ar" ? "OK للاستئناف · أي زرار للإلغاء · " : TX("OK to resume · any key to dismiss · ")) + "15";
        card.appendChild(t); card.appendChild(b);
        document.body.appendChild(card);
        offerEl = card;
        offerLeft = 15;
        offerTimer = setInterval(function () {
            offerLeft--;
            if (offerLeft <= 0) { closeOffer(false); return; }
            b.textContent = (APL.lang === "ar" ? "OK للاستئناف · أي زرار للإلغاء · " : TX("OK to resume · any key to dismiss · ")) + offerLeft;
            /* the adhan itself started on the radio: nothing to offer any more */
            try { if (APL.radio && APL.radio.isPlaying && APL.radio.isPlaying()) closeOffer(false); } catch (eR) {}
        }, 1000);
        offerKey = function (e) {
            var c = e && e.keyCode;
            try { e.preventDefault(); e.stopPropagation(); } catch (eP) {}
            if (c === 13 || c === 415 || c === 10252) { closeOffer(true); return; }
            closeOffer(false);
        };
        try { document.addEventListener("keydown", offerKey, true); } catch (eK) {}
    }

    /* v8.9.218: a recitation from تلاوات مختارة gives way to the adhan like the Quran page does */
    function pauseTalawat(prev) {
        if (!APL.talawat || !APL.talawat.isPlaying || !APL.talawat.isPlaying()) return prev;
        try {
            if (APL.talawat.pauseForAlert) APL.talawat.pauseForAlert();
            if (APL.toast) APL.toast(APL.lang === "ar" ? "تم إيقاف التلاوة مؤقتاً" : TX("Recitation paused"), true);
        } catch (eT) {}
        return true;
    }
    function pauseAudioPack() {
        var pPack = (!APL.audioPack || !APL.audioPack.isPlaying || !APL.audioPack.isPlaying())
            ? Promise.resolve(false)
            : APL.audioPack.pauseForAlert().then(function (p) { return !!p; }, function () { return false; });
        return pPack.then(function (apPaused) {
            if (APL.quranAudio && APL.quranAudio.isPlaying && APL.quranAudio.isPlaying()) {
                return APL.quranAudio.pauseForAlert().then(function (qaPaused) {
                    if (qaPaused && APL.toast) APL.toast(APL.lang === "ar" ? "تم إيقاف تلاوة القرآن مؤقتاً" : TX("Quran audio paused"), true);
                    return pauseTalawat(apPaused || qaPaused);
                }, function () { return pauseTalawat(apPaused); });
            }
            return pauseTalawat(apPaused);
        });
    }

    function playHtml(key, onStart) {
        if (key === "maghrib_ramadan") {
            var cannonSrc = asset("sounds/ramadan-cannon.wav");
            var adhanSrc = asset(FILES.maghrib);
            var startSeq = function () {
                var a = audio();
                a.volume = volume();
                playingKey = "maghrib_ramadan";
                /* v8.9.143: the cannon is the lead-in, not the adhan: the alert counts as played when the ADHAN part
                   starts (or, on the cannon's failure path, when the adhan starts in its place), never on the boom. */
                var onceAdhan = function () {
                    try { a.removeEventListener("playing", onceAdhan); } catch (e0) {}
                    try { if (onStart) onStart("maghrib_ramadan"); } catch (e1) {}
                };
                a.src = cannonSrc;
                var onCannonEnd = function () {
                    a.removeEventListener("ended", onCannonEnd);
                    a.src = adhanSrc;
                    try { a.addEventListener("playing", onceAdhan); } catch (e6) {}
                    a.addEventListener("ended", finish);
                    a.play().catch(function () { beep(); finish(true); });   /* v8.9.136: same: no adhan played, give the sources back */
                };
                a.removeEventListener("ended", finish);
                a.addEventListener("ended", onCannonEnd);
                a.play().catch(function () {
                    a.removeEventListener("ended", onCannonEnd);   /* v8.9.97: else the adhan starts a second time when it ends */
                    a.src = adhanSrc;
                    try { a.addEventListener("playing", onceAdhan); } catch (e7) {}
                    a.addEventListener("ended", finish);
                    a.play().catch(function () { beep(); finish(true); });   /* v8.9.136: same: no adhan played, give the sources back */
                });
                clearTimeout(resumeTimer);
                resumeTimer = setTimeout(finish, 26000);
            };
            pauseAudioPack().then(function (apPaused) {
                if (APL.radio && APL.radio.pauseForAlert && APL.radio.isPlaying()) {
                    APL.radio.pauseForAlert().then(function (paused) {
                        if (paused && APL.toast) APL.toast(APL.t("Quran Radio paused"), true);
                        setTimeout(startSeq, paused || apPaused ? 600 : 0);
                    }, startSeq);
                } else {
                    if (apPaused) setTimeout(startSeq, 600); else startSeq();
                }
            });
            return;
        }
        var src = asset(FILES[key] || FILES.isha);
        var start = function () {
            var a = audio();
            a.volume = volume();
            playingKey = key;
            if (onStart) {
                /* v8.9.143: recorded on the element's own 'playing' event, not on the call: a rejected play()
                   still falls through to finish(true) and must not count as "this prayer has been played". */
                var once = function () {
                    try { a.removeEventListener("playing", once); } catch (e0) {}
                    try { onStart(key); } catch (e1) {}
                };
                try { a.addEventListener("playing", once); } catch (e2) {}
            }
            try {
                a.src = src;
                var p = a.play();
                if (p && p.catch) p.catch(function () { beep(); finish(true); });   /* v8.9.136: the alert never played */
            } catch (e) { beep(); finish(true); return; }   /* v8.9.136: the alert never played */
            clearTimeout(resumeTimer);
            resumeTimer = setTimeout(finish, 20000);
        };
        pauseAudioPack().then(function (apPaused) {
            if (APL.radio && APL.radio.pauseForAlert && APL.radio.isPlaying()) {
                APL.radio.pauseForAlert().then(function (paused) {
                    if (paused && APL.toast) APL.toast(APL.t("Quran Radio paused"), true);
                    setTimeout(start, paused || apPaused ? 600 : 0);
                }, start);
            } else {
                if (apPaused) setTimeout(start, 600); else start();
            }
        });
    }

    /* v1.2.35: the root daemon plays the alert over the launcher's own AVPlay radio, which it
       cannot pause. So the launcher pauses the radio itself and resumes it after a FIXED delay
       (the daemon's PCM chime is about 1.5 s + its 4 s hold; the MP3 fallback is up to 5.7 s).
       Change DAEMON_ALERT_MS if the alert on the TV turns out shorter or longer. Untested on TV. */
    var DAEMON_ALERT_MS = 10000, daemonResume = null;
    function cancelDaemonResume() { clearTimeout(daemonResume); daemonResume = null; }
    function pauseRadioFirst(pauseRad) {
        return (pauseRad ? pauseAudioPack() : Promise.resolve(false)).then(function (apPaused) {
            if (!pauseRad || !APL.radio || !APL.radio.isPlaying || !APL.radio.isPlaying() || !APL.radio.pauseForAlert) {
                return apPaused;
            }
            return APL.radio.pauseForAlert().then(function (paused) {
                if (paused && APL.toast) APL.toast(APL.t("Quran Radio paused"), true);
                return paused || apPaused;
            }, function () { return apPaused; });
        });
    }
    function scheduleDaemonResume(customMs) {
        cancelDaemonResume();
        daemonResume = setTimeout(function () { daemonResume = null; finish(); }, customMs || DAEMON_ALERT_MS);
    }

    /* v8.9.100: an alert that fires while the launcher is behind another app cannot come out of the WebView.
       The TV gives the sound to the app in front, and system.js suspends our AudioContext the moment the page
       is hidden, so playHtml() only looks like it played and the alert was lost. In the background the alert
       goes through the root daemon or it does not play at all: one more install/availability attempt, then the
       reason is recorded (Settings > Error Log) instead of falling back to an element nobody can hear. */
    function hiddenNow() { try { return !!(global.document && global.document.hidden); } catch (e) { return false; } }
    function bgWhy() {
        try { var st = APL.bgAudio && APL.bgAudio.state && APL.bgAudio.state(); return (st && st.why) || "vetro unreachable"; } catch (e) { return "vetro unreachable"; }
    }
    function bgFailed(key) {
        /* v8.9.143: this is a confirmed failure - nothing will play - so the launch must stop being pending here.
           The paths that land here with nothing paused never call finish(), and the prayer would have stayed blocked
           for the whole safety window. */
        clearLaunchPending(key);
        var rec = { at: Date.now(), key: key, why: bgWhy() };
        try { APL.prayerAlert.bgFailure = rec; } catch (e) {}
        try { if (global.APL_ERRLOG && global.APL_ERRLOG.push) global.APL_ERRLOG.push("alert", "no background audio route: " + rec.why, "prayer-alert.js"); } catch (e2) {}
    }
    /* install() starts the bridge and re-deposits the daemon, so it is the one repair worth trying before giving up */
    function daemonReadyAgain() {
        if (!APL.bgAudio || !APL.bgAudio.install) return Promise.resolve(false);
        return Promise.resolve(APL.bgAudio.install()).then(function () { return APL.bgAudio.available(); }, function () { return false; });
    }

    function play(key, onStart) {
        var rawKey = key;
        var validKey = (rawKey === "maghrib_ramadan") ? "maghrib_ramadan" : (FILES[key] ? key : "isha");
        wasPlaying = sourcesPlaying();   /* v8.9.136: recorded before anything is paused, for the diagnostic line */
        var pauseRad = sys.pref("radioDuringAlert") !== false;
        var isMagRam = (validKey === "maghrib_ramadan");
        var resumeHold = isMagRam ? 22000 : DAEMON_ALERT_MS;
        var hidden = hiddenNow();

        /* failure before anything was paused: hidden = record why and stop, visible = HTML fallback as before */
        function htmlOrNothing() {
            if (hidden) { bgFailed(validKey); return; }
            playHtml(validKey, onStart);
        }
        /* failure AFTER the radio / recitation was paused: give them back, or they stay silent with no alert */
        function failedAfterPause(paused) {
            cancelDaemonResume();
            if (hidden) { bgFailed(validKey); if (paused) finish(true); return; }
            playHtml(validKey, onStart);   /* pauses again if needed and calls finish() itself */
        }

        if (APL.bgAudio && APL.bgAudio.playAlert) {
            var chain, attempted = false;
            try { chain = APL.bgAudio.available(); } catch (e0) { chain = Promise.resolve(false); }
            chain.then(function (ok) {
                if (ok) return true;
                return hidden ? daemonReadyAgain() : false;
            }, function () {
                return hidden ? daemonReadyAgain() : false;
            }).then(function (ok) {
                if (!ok) { htmlOrNothing(); return; }
                return pauseRadioFirst(pauseRad).then(function (paused) {
                    playingKey = validKey;
                    clearTimeout(resumeTimer);
                    resumeTimer = setTimeout(function () { playingKey = ""; }, isMagRam ? 24000 : 12000);
                    var started;
                    attempted = true;
                    try { started = Promise.resolve(APL.bgAudio.playAlert(validKey, volume(), pauseRad)); } catch (e1) { started = Promise.reject(e1); }
                    return started.then(function (st) {
                        if (!st) failedAfterPause(paused);
                        else {
                            /* v8.9.143: the alert really started - record it, so nothing plays this same prayer again */
                            if (onStart) { try { onStart(validKey); } catch (e5) {} }
                            if (paused) scheduleDaemonResume(resumeHold);
                        }
                    }, function () { failedAfterPause(paused); });
                });
            }).then(null, function () { if (!attempted) htmlOrNothing(); });   /* once the daemon was asked, never add HTML on top (double sound) */
            return;
        }
        htmlOrNothing();
    }

    /* ============================================================
       v8.9.121: the prayer alert with another app (or an HDMI input) in front, WITHOUT root.
       A Tizen alarm starts the launcher at the prayer time; the launcher is then the app in front, so its own audio is
       heard, and it plays the azan on the way in. Nothing here is required: no alarm API, a refused privilege or a
       missing app id all end in a quiet 0, and the old paths (the in-app timer, and the root daemon when there is one)
       carry on exactly as before.
       ============================================================ */
    var ALARM_KEY = "apl.alarmIds", ALERT_PARAM = "apl_alert";
    /* v8.9.125: set while the adhan playing belongs to an alarm launch, so the small adhan card is closed the
       moment that sound ends (js/adhan-screen.js). Empty on every other path. */
    var alarmLaunchKey = "";
    /* v8.9.143: the alarm has asked for the adhan but the sound has not started yet (no 'playing' event, no daemon
       answer). In that window the in-app timer and catchUp() must not start the same prayer on top of it - that was
       the other half of the doubled adhan. It clears when the sound starts, when it fails, or after 10 s. */
    var launchPending = "", launchPendingTimer = 0;
    var LAUNCH_PENDING_MS = 30000;   /* safety only: it never releases while an alert is still in progress */
    function markLaunchPending(k) {
        launchPending = String(k || "");
        try { clearTimeout(launchPendingTimer); } catch (e) {}
        launchPendingTimer = setTimeout(function () {
            /* v8.9.143: a timeout alone must not open the door to a second request - that is how the doubled adhan
               came back. It only releases when nothing is on the speakers any more (the alert never started at all);
               a start, a confirmed failure or the alert's own end release it sooner. */
            if (launchPending !== String(k || "")) return;
            if (playingKey) { diag({ launchPendingHeld: k, at: Date.now() }); return; }
            launchPending = "";
            diag({ launchPendingTimeout: k, at: Date.now() });
        }, LAUNCH_PENDING_MS);
    }
    function clearLaunchPending(k) {
        /* v8.9.143: compared as prayer identities - the Ramadan maghrib is pending as "maghrib" and ends as
           "maghrib_ramadan", and a strict string compare left it pending for the whole safety window. */
        if (k && launchPending && prayerKey(k) !== launchPending) return;
        launchPending = "";
        try { clearTimeout(launchPendingTimer); } catch (e) {}
    }
    function TZ(name) { try { return global.tizen && global.tizen[name] ? global.tizen[name] : null; } catch (e) { return null; } }
    /* v8.9.143: remember any volume listener registered before ours, so the mute fix never replaces one */
    try { watchVolumeControl(); } catch (eVol) {}
    function appId() { try { return global.tizen.application.getCurrentApplication().appInfo.id; } catch (e) { return null; } }
    /* v8.9.127: the stored list holds {id, at, key} so a re-sync can keep the alarms that are already right instead of
       clearing everything first. Older builds stored bare ids, so both shapes are read. */
    function alarmList() {
        var a;
        try { a = JSON.parse(global.localStorage.getItem(ALARM_KEY) || "[]"); } catch (e) { return []; }
        if (!Array.isArray(a)) return [];
        var out = [];
        a.forEach(function (e) {
            if (!e) return;
            if (typeof e === "string") { out.push({ id: e, at: 0, key: "" }); return; }
            /* v8.9.320: an entry marked as a failed removal keeps that mark through the record, so the next
               pass knows it was tried and refused rather than never tried at all. */
            if (e.id) out.push({ id: String(e.id), at: Number(e.at) || 0, key: String(e.key || ""), failed: !!e.failed, unverified: !!e.unverified });
        });
        return out;
    }
    function clearAlarms() {
        /* v8.9.142: an id is only dropped from the record when the system really let the alarm go. Before this, a
           missing alarm API deleted the ids and returned, and a remove() that threw still dropped the id, so an alarm
           kept opening the launcher at its prayer time while the app no longer knew what to remove. */
        var A = TZ("alarm"), n = 0, left = [], swept = 0, allGone = false;
        var list = alarmList();
        /* v8.9.320: the picture of what the screen held BEFORE anything was removed. A before/after
           comparison taken after the clear is a comparison of the clear with itself. */
        var pre = alertsState(A, list);
        var idsBefore = pre.known ? Object.keys(pre.ids) : [];
        if (A && typeof A.remove === "function") {
            list.forEach(function (e) {
                try { A.remove(e.id); n++; } catch (e2) { left.push(e); }
            });
        } else {
            left = list;
        }
        /* v8.9.142: alarms registered by a build that lost their ids, or by a firmware that refused remove(), are
           found by their own apl_alert payload. removeAll() covers every alarm this app registered (the prayer
           alerts are the only alarms it makes); getAll() is the fallback when removeAll is not there. */
        try {
            if (A && typeof A.removeAll === "function") { A.removeAll(); allGone = true; }
            else if (A && typeof A.getAll === "function") {
                A.getAll().forEach(function (al) {
                    if (!isAlertAlarm(al)) return;
                    try { A.remove(al.id); swept++; } catch (e4) {}
                });
            }
        } catch (e5) {}
        /* v8.9.317: removeAll() is taken on trust and never checked. A screen whose route is the daemon
           still opened the launcher at the prayer time, and an alarm left behind is the only thing that
           can do that - the daemon route registers none. So the list is read back and the answer is used: an alarm
           that is still there is removed by its own id, and what survives that is kept in the record
           instead of being declared gone.
           v8.9.318: "the screen says none" and "the screen does not say" are different answers. Tizen's
           documented Alarm list carries id, date, period, daysOfTheWeek and delay - no app control - so on a
           screen shaped that way nothing of ours can be recognised in it, and reporting zero would hide a
           real alarm behind a silent pass. Unknown is recorded as unknown. */
        var before = lastAlarmDiag();
        /* v8.9.318/319: the sweep goes by ids, not by what an alarm object looks like. The ids this app wrote
           down when it added each alarm are kept for attribution - they say which alarm is which prayer - but
           they are not a condition for cleaning: a stale alarm from an older build has neither an id in our
           record nor an app-control mark, and that is exactly the one that pulls the launcher in front.
           The list getAll() returns belongs to this app's own store, so everything in it is ours to remove. */
        var mine0 = alarmList();
        var st0 = pre, st1 = pre;
        /* v8.9.324: three answers, not two. "The count was zero last time and there is one now" is only true
           when this pass can actually count; if it cannot, the honest answer is that we do not know whether it
           came back or not - a guess here would report a new alarm that may not exist. */
        var cameBack = false;
        if (before && before.still === 0) {
            if (st0.known && idsBefore.length > 0) cameBack = true;
            else if (!st0.known) cameBack = "unknown";
        }
        /* what is still on the screen after removeAll, read now: the pre-snapshot is only for the comparison */
        var mid = alertsState(A, alarmList());
        /* v8.9.322: the newest answer we have, taken whatever happens next. A read that succeeds and then
           fails must not leave an older "none" standing as if it were the last word. */
        st1 = mid;
        if (mid.known && Object.keys(mid.ids).length) {
            Object.keys(mid.ids).forEach(function (id) { try { A.remove(id); swept++; } catch (e9) {} });
            st1 = alertsState(A, alarmList());
        }
        var idsAfter = st1.known ? Object.keys(st1.ids) : [];
        /* which ids were there before and are still there (a refusal), and which ones appeared meanwhile (a
           fresh registration, not a survivor) */
        var survived = idsAfter.filter(function (id) { return idsBefore.indexOf(id) !== -1; });
        var addedMeanwhile = idsAfter.filter(function (id) { return idsBefore.indexOf(id) === -1; });
        var unsure = !st1.known;
        var stillCount = idsAfter.length;
        /* v8.9.320: an id leaves the record only when the screen says it is gone. One that is still there
           stays, marked as a failed removal, and the next pass tries it again - the attribution (which alarm
           belongs to which prayer) is not thrown away because one attempt failed. */
        if (st1.known) {
            var mineIds = {};
            mine0.forEach(function (e) { if (e && e.id) mineIds[String(e.id)] = e; });
            left = idsAfter.map(function (id) {
                var e = mineIds[id];
                return { id: String(id), at: e ? (Number(e.at) || 0) : 0, key: e ? String(e.key || "") : "", failed: true };
            });
        } else {
            /* v8.9.321: the screen cannot be asked. removeAll() returning is not proof that anything went -
               an id leaves the record only when a list we can read says it is gone. The record stays, marked
               unverified, and the next pass tries those ids again. */
            left = list.map(function (e) {
                return { id: String(e.id), at: Number(e.at) || 0, key: String(e.key || ""), unverified: true };
            });
        }
        try {
            if (left.length) global.localStorage.setItem(ALARM_KEY, JSON.stringify(left));
            else global.localStorage.removeItem(ALARM_KEY);
        } catch (e6) {}
        if (left.length || swept || unsure || stillCount > 0 || idsBefore.length || (st1.unnamed || 0) > 0) {
            diag({ alarms: { cleared: n, swept: swept, left: left.length,
                             still: unsure ? "unknown" : stillCount,
                             appControl: st1.shape ? "yes" : "unknown",
                             idsBefore: idsBefore.length, idsAfter: idsAfter.length,
                             survived: survived.length, addedMeanwhile: addedMeanwhile.length,
                             ours: st1.ours || 0, marked: st1.marked || 0, unnamed: st1.unnamed || 0,
                             why: st1.why || (unsure ? "" : ""),
                             periods: st0.periods || [], cameBack: cameBack, at: Date.now() } });
        }
        return n + swept;
    }
    /* What the last pass recorded about the alarms still on the screen (or null). */
    function lastAlarmDiag() {
        try { var d = diag() || {}; return d.alarms || null; } catch (e) { return null; }
    }
    /* Every add() the app makes, with its time and who asked for it: an alarm that comes back after being
       cleared and one that is simply registered again look the same in a count, and this tells them apart. */
    function noteAlarmAdd(key, id, src) {
        try {
            var d = diag() || {}, list = (d.alarmAdds || []).slice(-11);
            list.push({ at: Date.now(), key: String(key || ""), id: String(id || ""), src: String(src || "") });
            diag({ alarmAdds: list });
        } catch (e) {}
    }
    /* v8.9.317: what marks an alarm of ours is the prayer name it carries in its own app control - not its
       id, not its name. The same test the sweep has always used, in one place. */
    function isAlertAlarm(al) {
        try {
            var ac = al && al.getAppControl ? al.getAppControl() : null;
            var d = ac && ac.data;
            for (var i = 0; d && i < d.length; i++) { if (d[i] && d[i].key === ALERT_PARAM) return true; }
        } catch (e) {}
        return false;
    }
    /* v8.9.318: what the screen says about our alarms. `ours` counts the ids this app wrote down when it
       added them, which needs nothing from the shape of the object; `marked` counts the alarms that still
       carry the app-control mark, and only means anything when the list carries app controls at all. */
    function alertsState(A, mine) {
        var none = { known: false, count: 0, ours: 0, marked: 0, shape: false, empty: false, ids: {}, periods: [], why: "" };
        if (!A || typeof A.getAll !== "function") { none.why = "no getAll"; return none; }
        var all;
        try { all = A.getAll(); } catch (e) { none.why = "getAll threw"; return none; }
        if (!all || typeof all.length !== "number") { none.why = "getAll gave nothing"; return none; }
        var ids = {}, shaped = 0, marked = 0, periods = [], unnamed = 0;
        for (var i = 0; i < all.length; i++) {
            var al = all[i];
            if (al && al.id !== undefined && al.id !== null) ids[String(al.id)] = al;
            else unnamed++;                       /* v8.9.375: an entry the screen did not name */
            if (al && typeof al.getAppControl === "function") shaped++;
            if (isAlertAlarm(al)) { marked++; periods.push(Number(al && al.period) || 0); }
        }
        var ours = 0;
        (mine || []).forEach(function (e) { if (e && e.id && ids[String(e.id)]) ours++; });
        /* an empty list is a definite answer: there is nothing on the screen, whatever shape it has */
        /* v8.9.375 (review round 2, رعد): a list that is NOT empty and carries no id at all is not an empty list. It is
           a list this app cannot name, and every reader here works by id - the record, the removal, the retry. Read as
           "nothing there" it deleted the record and forgot what to remove, which is the same symptom the owner
           reports: an alarm left on the screen that opens the launcher at the prayer time. So it answers unknown, the
           way a screen with no getAll() does, and clearAlarms keeps the record marked unverified. */
        var known = !(all.length > 0 && Object.keys(ids).length === 0);
        return { known: known, unnamed: unnamed, ours: ours, marked: marked, shape: shaped > 0, empty: all.length === 0,
                 ids: ids, periods: periods, count: Math.max(ours, shaped ? marked : 0),
                 why: known ? "" : "the list has no ids" };
    }
    /* The ones that survived removal, as the record keeps them, so a later pass can try again by id. */
    function alertsStillThere(A, mine) {
        var out = [], seen = {};
        if (!A || typeof A.getAll !== "function") return out;
        try {
            var ids = {};
            A.getAll().forEach(function (al) { if (al && al.id !== undefined && al.id !== null) ids[String(al.id)] = al; });
            (mine || []).forEach(function (e) {
                if (e && e.id && ids[String(e.id)] && !seen[String(e.id)]) {
                    seen[String(e.id)] = 1;
                    out.push({ id: String(e.id), at: Number(e.at) || 0, key: String(e.key || "") });
                }
            });
            A.getAll().forEach(function (al) {
                if (isAlertAlarm(al) && al && al.id !== undefined && al.id !== null && !seen[String(al.id)]) {
                    seen[String(al.id)] = 1;
                    out.push({ id: String(al.id), at: 0, key: "" });
                }
            });
        } catch (e) {}
        return out;
    }
    /* One alarm per prayer still ahead today, each carrying the prayer's name into the launch. */
    /* v8.9.375: the route has three answers, not two. "alarm" means the bridge and Vetro both answered and neither has a
       root the daemon can run on; "unknown" means the question was never answered - the bridge object was not loaded yet
       at 2.5 s after a start, a probe timed out, a reply carried no verdict. Registering a week of system alarms on
       "unknown" is what the owner keeps seeing: every prayer opens the launcher over an HDMI picture and cuts it. The
       unknown answer now registers nothing and asks again (the start-time retries and the six-hour pass do that), and
       only after several unanswered tries - when waiting longer would cost the alert itself - does it register anyway,
       with the reason written down. A real answer, either way, is acted on at once. */
    var alarmUnknownCount = 0, alarmUnknownAt = 0, ALARM_UNKNOWN_TRIES = 4, ALARM_UNKNOWN_MS = 180000;
    /* v8.9.375 (review, رعد): how close the next alert is, from the same source the alarm plan uses - the saved month
       or the local calculation, never the network. Waiting for a measurement is only free while there is time. */
    function nextPrayerAt() {
        var now = Date.now(), best = 0;
        try {
            var L = [];
            if (APL.prayer && typeof APL.prayer.upcoming === "function") L = APL.prayer.upcoming(1) || [];
            else if (APL.prayer && typeof APL.prayer.list === "function") L = APL.prayer.list() || [];
            L.forEach(function (t) {
                if (!t || !t.at || t.key === "sunrise" || !FILES[t.key]) return;
                var at = t.at.getTime ? t.at.getTime() : Number(t.at);
                if (!at || at < now + 30000) return;
                if (!best || at < best) best = at;
            });
        } catch (e) {}
        return best;
    }
    function alarmSync() {
        if (alertsOff()) { clearAlarms(); diag({ route: "off" }); return Promise.resolve(0); }
        return daemonVerdict(true).then(function (verdict) {
            if (verdict === "daemon") {
                /* the daemon already holds the times: drop any alarm left from a root-less period and register none,
                   so the TV never opens the launcher at the prayer time */
                var cleared = clearAlarms();
                alarmUnknownCount = 0; alarmUnknownAt = 0;
                diag({ route: "daemon", daemonAt: Date.now(), cleared: cleared });
                return 0;
            }
            if (verdict === "unknown") {
                /* v8.9.375 (review, رعد): the counter is deliberately not reset here. It counts how many times this
                   session asked and got no answer - not how many times it registered - so a fallback registration does
                   not make the next unanswered check look like the first one. */
                alarmUnknownCount++;
                if (!alarmUnknownAt) alarmUnknownAt = Date.now();
                var waited = Date.now() - alarmUnknownAt;
                /* v8.9.375 (review, رعد): a boot with less than the wait left before a prayer cannot afford the wait. If
                   the next prayer is inside it, the alarm goes in now: an alert that opens the launcher beats no alert. */
                var nextAt = nextPrayerAt(), gap = nextAt ? nextAt - Date.now() : 0;
                var soon = gap > 0 && gap < ALARM_UNKNOWN_MS;
                diag({ route: "unknown", routeAt: Date.now(), alarmUnknown: alarmUnknownCount, alarmUnknownFor: waited, nextPrayerIn: gap });
                if (!soon && alarmUnknownCount < ALARM_UNKNOWN_TRIES && waited < ALARM_UNKNOWN_MS) return 0;
                diag({ route: "alarm", routeWhy: soon ? "registered early: the next prayer is inside the wait" : "registered without a measured route", routeAt: Date.now() });
                return alarmSyncSystem();
            }
            alarmUnknownCount = 0; alarmUnknownAt = 0;
            return alarmSyncSystem();
        });
    }
    var ALARM_DAYS = 7;
    /* v8.9.127: registering a week is only useful if a failure never takes the working alarms with it. So the old
       list is read first, an alarm that is already right for the same prayer and minute is kept as it is, new ones are
       added one by one, and only when something is actually in place does the rest of the old list get removed. If the
       times are not ready, or every add fails, the old alarms are left exactly where they are. */
    function alarmSyncSystem() {
        var A = TZ("alarm"), made = [], kept = 0, failed = 0, removedStale = 0, removeFailed = 0, writeFails = 0, dropped = 0, unverifiedCount = 0, unnamedAdds = 0, recovered = 0, gaps = 0, assumedInPlace = 0;
        if (Date.now() - unnamedTriesAt > 1800000) { unnamedTries = {}; }
        if (!A || typeof A.add !== "function" || !global.tizen.AlarmAbsolute ||
            !global.tizen.ApplicationControl || !global.tizen.ApplicationControlData) {
            diag({ route: "alarm", skipped: "no alarm api", count: alarmList().length });
            return Promise.resolve(0);
        }
        var id = appId();
        if (!id) {
            diag({ route: "alarm", skipped: "no app id", count: alarmList().length });
            return Promise.resolve(0);
        }
        var now = Date.now(), L = [];
        /* a whole week ahead, offline: APL.prayer.upcoming() reads the saved month or the local calculation, never the
           network. A build without upcoming() falls back to the today-only list. */
        try {
            if (APL.prayer && typeof APL.prayer.upcoming === "function") L = APL.prayer.upcoming(ALARM_DAYS) || [];
            else if (APL.prayer && typeof APL.prayer.list === "function") L = APL.prayer.list() || [];
        } catch (e) { L = []; }
        var old = alarmList();
        /* the times are not ready yet (a cold start before the schedule loads): keep what is already registered */
        if (!L.length) {
            diag({ route: "alarm", synced: Date.now(), count: old.length, skipped: "no times", days: ALARM_DAYS, listLen: 0 });
            return Promise.resolve(0);
        }
        /* v8.9.374 (review): the record is the only handle the app has on state that lives in the TV, and this function
           used to answer "is this alarm already there?" from the record alone, without ever reading the screen. Both
           failure directions came from that one question: a record holding an id the TV no longer has made the add be
           skipped (a prayer with no alert, every sync), and a record that had lost an id made the alarm be added again
           (two alarms for one prayer). The system's own list answers it now, and the record is still written after every
           successful add, so no created alarm can be unknown to the app. */
        var plan = [];
        L.forEach(function (t) {
            if (!t || !t.at || t.key === "sunrise" || !FILES[t.key]) return;
            var at = t.at.getTime ? t.at.getTime() : Number(t.at);
            if (!at || at < now + 30000) return;
            plan.push({ key: t.key, at: at });
        });
        function alertKeyOf(al) {
            try {
                var ac = al && typeof al.getAppControl === "function" ? al.getAppControl() : null;
                var d = ac && ac.data ? ac.data : [];
                for (var i = 0; i < d.length; i++) {
                    if (d[i] && d[i].key === ALERT_PARAM) return String((d[i].value && d[i].value[0]) || "");
                }
            } catch (e) { return ""; }
            return "";
        }
        function alarmTime(al) {
            try {
                var d = al && al.date;
                if (!d) return 0;
                var t = (d instanceof Date) ? d.getTime() : new Date(d).getTime();
                return t > 0 ? t : 0;
            } catch (e) { return 0; }
        }
        /* v8.9.376 (review, رعد): the id of an alarm the platform accepted without naming it, read back from the
           screen's own list - a listed alarm with the same prayer and minute is the one that was just added */
        function recoverAdded(key, at, used) {
            var all = systemList();
            if (!all || !all.length) return "";
            for (var i = 0; i < all.length; i++) {
                var al = all[i];
                var aid = al && al.id !== undefined && al.id !== null ? String(al.id) : "";
                if (!aid || used[aid]) continue;
                if (alertKeyOf(al) === key && Math.abs(alarmTime(al) - at) <= 60000) return aid;
            }
            return "";
        }
        function systemList() {
            if (typeof A.getAll !== "function") return null;
            try { return A.getAll() || []; } catch (e) { return null; }
        }
        function writeRecord(list) {
            /* v8.9.374: a write that fails is retried once and then reported as failed - never as synced */
            for (var attempt = 0; attempt < 2; attempt++) {
                try { global.localStorage.setItem(ALARM_KEY, JSON.stringify(list)); return true; } catch (e6) { writeFails++; }
            }
            return false;
        }
        var listed = systemList();
        var used = {}, next = [];
        /* 1. the plan: an alarm the screen already holds for that prayer and minute is kept, the rest are added */
        plan.forEach(function (p) {
            var have = null, i, al, aid;
            if (listed) {
                for (i = 0; i < listed.length; i++) {
                    al = listed[i];
                    aid = al && al.id !== undefined && al.id !== null ? String(al.id) : "";
                    if (!aid || used[aid]) continue;
                    if (alertKeyOf(al) === p.key && Math.abs(alarmTime(al) - p.at) <= 60000) { have = { id: aid, at: p.at, key: p.key }; break; }
                }
            } else {
                /* this firmware cannot list its alarms: the record is the only handle there is */
                for (i = 0; i < old.length; i++) {
                    var e = old[i];
                    if (!e || !e.id || used[e.id]) continue;
                    if (e.key === p.key && Math.abs(Number(e.at) - p.at) <= 60000) { have = { id: e.id, at: p.at, key: p.key }; break; }
                }
            }
            if (have) { used[have.id] = 1; next.push(have); kept++; delete unnamedTries[p.key]; return; }
            /* v8.9.376 (review, رعد): a prayer whose add came back unnamed twice already is taken as in place rather
               than added a third time - the platform accepted it, this firmware simply cannot list it, and adding it
               again would put a second alarm on the same prayer. The gap is reported, never hidden. */
            if ((unnamedTries[p.key] || 0) >= 2) {
                /* v8.9.376 (review, رعد): an alarm taken as in place was not marked as used, and the sweep below deletes
                   every listed alarm that is not used - so the prayer this pass was protecting lost its alarm and was
                   not added again until the counter was cleared half an hour later. Its id on the screen is registered
                   here so the sweep leaves it alone; with no id on the screen it is a gap, retried on the next pass. */
                var keptId = recoverAdded(p.key, p.at, used);
                if (keptId) {
                    used[keptId] = 1;
                    next.push({ id: keptId, at: p.at, key: p.key });
                    assumedInPlace++;
                    delete unnamedTries[p.key];
                    return;
                }
                gaps++;
                unnamedTries[p.key] = 1;   /* one more add on the next pass, never a half-hour hole */
                lastAlarmError = "no alarm on the screen for " + p.key;
                return;
            }
            try {
                var data = [new global.tizen.ApplicationControlData(ALERT_PARAM, [p.key])];
                var ac = new global.tizen.ApplicationControl("http://tizen.org/appcontrol/operation/default", null, null, null, data);
                var nid = A.add(new global.tizen.AlarmAbsolute(new Date(p.at)), id, ac);
                /* v8.9.318: every add() is written down with its time and its caller */
                noteAlarmAdd(p.key, nid, "alarmSyncSystem");
                /* v8.9.376 (owner's screen, 30 Dec 2026): "no alarm id" was thrown here, and a throw counts as a failed add -
                   the sweep then kept every old alarm and the count came back after being zero. An add() that the platform
                   accepted without naming is not a failure: the alarm is there, the app simply cannot point at it. It is
                   counted as unnamed and the pass carries on, so the old ones are still cleaned and the new one still fires. */
                /* v8.9.376 (review, رعد): an empty id is neither a success nor a failure. Ask the screen what it now
                   holds: a listed alarm with the same prayer and minute gives back the id, and the prayer is in place.
                   Nothing listed means the week has a gap for that prayer - counted, reported, and the sweep still
                   runs, so one silent add cannot hold the old alarms back. */
                if (!nid) {
                    unnamedAdds++;
                    var got = recoverAdded(p.key, p.at, used);
                    if (got) { next.push({ id: got, at: p.at, key: p.key }); used[got] = 1; recovered++; delete unnamedTries[p.key]; writeRecord(next); return; }
                    gaps++;
                    unnamedTries[p.key] = (unnamedTries[p.key] || 0) + 1;
                    unnamedTriesAt = Date.now();
                    lastAlarmError = "unnamed add: " + p.key;
                    return;
                }
                delete unnamedTries[p.key];
                next.push({ id: String(nid), at: p.at, key: p.key });
                used[String(nid)] = 1;
                made.push(nid);
                writeRecord(next);
            } catch (e2) { failed++; lastAlarmError = (e2 && e2.message) || "add failed"; }
        });
        /* nothing in place at all: the old alarms stay exactly as they are, and nothing is removed.
           v8.9.376: an add the platform accepted without naming it still put an alarm on the screen, so it counts as
           something in place - the sweep must go on and clean the rest, which is the other half of the owner's
           "the count came back after it was zero". */
        if (!next.length && !unnamedAdds && !assumedInPlace) {
            diag({ route: "alarm", synced: Date.now(), count: old.length, added: 0, kept: 0, failed: failed,
                   removeFailed: removeFailed, recordWriteOk: true, error: lastAlarmError || "" });
            return Promise.resolve(0);
        }
        /* 2. the sweep: everything on the screen that is not one of the alarms this plan keeps is deleted, and the
              delete is confirmed against the screen's own list rather than taken on trust. A delete that throws, or
              that leaves the alarm listed, keeps the id in the record marked failed, so the next sync tries again
              instead of forgetting an alarm that still fires and still opens the launcher.
              A partial failure removes nothing, as before: nothing is ever lost to a bad run.
              v8.9.375 (review, رعد): the sweep cannot reach another app's alarms. Tizen keeps the alarm store per
              application - an alarm is registered under the app id that added it, and A.getAll()/A.removeAll() are
              that app's own store - so the ids deleted here are this launcher's prayer alarms and nothing else. */
        if (failed) {
            old.forEach(function (e) { if (e && e.id && !used[e.id]) { used[e.id] = 1; next.push(e); } });
        } else {
            var doomed = [];
            if (listed) {
                listed.forEach(function (al) {
                    var aid = al && al.id !== undefined && al.id !== null ? String(al.id) : "";
                    if (aid && !used[aid]) doomed.push({ id: aid });
                });
            } else {
                old.forEach(function (e) { if (e && e.id && !used[e.id]) doomed.push({ id: e.id, at: e.at, key: e.key }); });
            }
            doomed.forEach(function (d) {
                var gone = false, unverified = false;
                try { A.remove(d.id); gone = true; } catch (e3) { gone = false; }
                if (gone && typeof A.getAll === "function") {
                    try { gone = !A.getAll().some(function (al) { return al && String(al.id) === String(d.id); }); }
                    catch (e4) {
                        /* v8.9.374 (review): a failed confirmation read is "I do not know", never "it is gone". The old
                           code counted the read's failure as proof of the removal and dropped the id, so an alarm that
                           was still on the TV became untracked - the exact state that made the launcher open itself
                           with nothing left to remove. The id is kept, marked unverified, and the next sync tries again. */
                        gone = false;
                        unverified = true;
                    }
                }
                if (gone) { removedStale++; return; }
                next.push({ id: d.id, at: d.at || 0, key: d.key || "", failed: true, unverified: unverified });
                removeFailed++;
                if (unverified) unverifiedCount++;
            });
        }
        /* record ids the screen no longer has are not carried forward: they are gone, and keeping them is what made
           the old code skip an add for a prayer that had no alarm at all */
        old.forEach(function (e) { if (e && e.id && !used[e.id]) dropped++; });
        var wrote = writeRecord(next);
        diag({ route: "alarm", synced: Date.now(), count: next.length, added: made.length, unnamed: unnamedAdds, recovered: recovered, gap: gaps, assumed: assumedInPlace, kept: kept, failed: failed,
               removedStale: removedStale, removeFailed: removeFailed, dropped: dropped, unverified: unverifiedCount,
               recordWriteOk: wrote, writeFails: writeFails, listLen: L.length, days: ALARM_DAYS, error: lastAlarmError || "" });
        /* an unnamed add is not counted here: the count is what the screen can be held to */
        return Promise.resolve(next.length);
    }
    var lastAlarmError = "", lastAlarmAt = 0;
    /* v8.9.376 (review, رعد): how many times an add for a prayer came back unnamed, and when the last one was. Two
       attempts is the limit; the map is cleared after thirty minutes so a later boot tries again. */
    var unnamedTries = {}, unnamedTriesAt = 0;

    function alertsOff() { try { return !!(sys && sys.pref && sys.pref("prayerAlerts") === false); } catch (e) { return false; } }
    /* v8.9.142: switching the prayer alerts off must clear the alarms that are already registered, at that moment.
       The only clear used to be the next boot, the next return to the launcher or the six-hour tick, so a TV left on
       another app kept its week of alarms and the launcher still opened at every prayer time (silently: alarmPlay()
       suppresses the sound and the card when the alerts are off). */
    try {
        if (sys && sys.onPref) sys.onPref("prayerAlerts", function () { try { alarmSync(); } catch (e) {} });
    } catch (e) {}

    /* v8.9.124: which route carries the prayer alert.
       Root daemon reachable AND holding a fresh prayer schedule: the daemon plays the prayer itself in the background
       (js/prayer.js pushes 30 days of times on every sync), so NO system alarm is registered and the launcher is never
       pulled to the front. No root, or a schedule the daemon never received: the v8.9.121 system alarm starts the
       launcher at the prayer time and the launcher plays the adhan. The route is decided the same way everywhere, and
       written to apl.alarmDiag so Settings > Alert Readiness Check can say which one is in use. */
    /* v8.9.374 (review): the code never measured the age of the schedule, it measured how often the launcher was
       opened. apl.daemonScheduleAt is the time of the PUSH, and freshness was Date.now() minus that - so a TV left alone
       for a day and a half judged its own valid month stale and flipped the route to the system alarm, which is the
       thing that opens the launcher. What is judged now is the data itself: apl.daemonScheduleUntil is the last moment
       the pushed schedule covers, written on every successful push, and it counts as fresh while it still reaches a day
       ahead. A storage without that value is not fresh, and triggers a push - never a guess. */
    var SCHED_KEY = "apl.daemonScheduleAt", SCHED_UNTIL_KEY = "apl.daemonScheduleUntil";
    var SCHED_MARGIN_MS = 24 * 3600000, ROUTE_MS = 60000;
    /* v8.9.187: the answer is REMEMBERED, not worked out again at every question. Every question used to be a Vetro
       round trip; at a prayer time one slow or refused answer made the launcher believe there was no root, register
       system alarms instead of the daemon's own play, and the TV then opened the launcher on the screen to play the
       adhan - the owner's report ("التنبيه بقى يفتح اللانشر مع إن فيه روت"). The state is kept in the app's own
       storage, which survives a restart, and it is read with no call at all: no probe, no timeout, nothing that can be
       slow at the prayer time. A probe runs while the launcher is open and quiet - 45 s after a start, when the user
       comes back to it, and at most once a day - so a root that really went away is still noticed. The time of the
       last real check is stored with it and shown in Settings > Alert Readiness Check. */
    var ROUTE_KEY = "apl.daemonRoute", ROUTE_TTL_MS = 6 * 3600000;
    var routeCache = { at: 0, root: false, known: false };   /* v8.9.375: `known` is whether the answer came from evidence */
    function daemonScheduleFresh() {
        var until = 0;
        try { until = Number(global.localStorage.getItem(SCHED_UNTIL_KEY) || 0); } catch (e) { return false; }
        if (!(until > 0)) return false;                 /* written before this build: push again, never guess */
        return until > Date.now() + SCHED_MARGIN_MS;    /* it has to reach a day ahead to count as fresh */
    }
    function storedRoute() {
        try {
            var d = JSON.parse(global.localStorage.getItem(ROUTE_KEY) || "null");
            if (!d || typeof d !== "object") return null;
            var at = Number(d.at) || 0;
            if (!at) return null;
            /* v8.9.375 (review, رعد): whether the answer was evidence travels with it. A "not measured" written to
               storage and read back as a definite "no root" is the same mistake this build fixes, one restart later.
               A record written before this field existed counts as an answer, as it did then. */
            return { root: d.root === true, at: at, known: d.known !== false };
        } catch (e) { return null; }
    }
    function storeRoute(root, known) {
        routeCache = { at: Date.now(), root: !!root, known: known !== false };
        /* v8.9.374 (review): a setItem that threw was swallowed and the diagnostic still said the answer had been
           stored. It says what actually happened now: routeStoredOk is false when the TV refused the write. */
        var wrote = false;
        try { global.localStorage.setItem(ROUTE_KEY, JSON.stringify({ root: !!root, at: routeCache.at, known: routeCache.known })); wrote = true; } catch (e) { wrote = false; }
        try { diag({ routeStored: !!root, routeStoredAt: routeCache.at, routeStoredOk: wrote }); } catch (e2) {}
    }
    /* v8.9.374 (review): a successful push is proof the daemon holds the times now, so the route is written from that
       fact and the alarms the old answer registered are dropped in the same breath. Before this, a good push left the
       route on "alarm" and its week of system alarms alive until the next six-hour sync. */
    function daemonHolds() {
        routeCache = { at: Date.now(), root: true, known: true };
        routeProbeAt = Date.now();
        storeRoute(true);
        try { clearAlarms(); } catch (e) {}
    }
    /* A remembered answer, used as it is. `probe` asks for a fresh one: Settings, and the quiet background refresh.
       A Vetro that does not answer is not a "no root": the last good answer stands until a later check.
       v8.9.374: the order is now evidence taken here and now - is the bridge answering, then does the daemon hold
       fresh times (re-push when it does not) - and only then "alarm". Two silent failures used to decide it instead:
       a bridge object that had not loaded yet at the instant of a start overwrote a good answer with "no daemon", and a
       schedule stamp that had gone stale flipped the route to the system alarm without anyone being told. */
    var routeProbeAt = 0;
    function daemonVerdict(probe) {
        var st = storedRoute();
        if (!probe && st && Date.now() - st.at < ROUTE_TTL_MS) {
            /* v8.9.374 (review): the remembered answer is not used blind. It was one boolean holding two facts - is the
               daemon there, and is its schedule fresh - and the second fact can die while the first is still true. A
               schedule that was near the 36-hour line when the answer was written must not keep counting as fresh for
               the rest of the answer's life, so freshness is judged now, at the read. */
            if (st.known && (!st.root || daemonScheduleFresh())) {
                routeCache = { at: st.at, root: st.root, known: true };
                return Promise.resolve(st.root ? "daemon" : "alarm");
            }
            /* it said daemon, and the schedule it stood on is no longer fresh: measure again below */
        }
        /* v8.9.375 (review, رعد): the minute-long cache holds an answer only when it was one. Without `known` here the
           unknown answer measured above was turned back into "alarm" by the very next read in the same minute. */
        if (!probe && routeCache.at && Date.now() - routeCache.at < ROUTE_MS && routeCache.known) return Promise.resolve(routeCache.root ? "daemon" : "alarm");
        if (!APL.bgAudio || (!APL.bgAudio.available && !APL.bgAudio.availableProbe)) {
            /* the object is not loaded yet: that says nothing about the daemon, so the remembered answer stands - and a
               remembered "no" is not an answer either, so it is not turned into one (v8.9.375) */
            if (st && st.root) { routeCache = { at: st.at, root: true, known: true }; return Promise.resolve("daemon"); }
            return Promise.resolve("unknown");
        }
        /* one probe is shared for 30 s - but only a probe that answered may be shared. Reusing a silence is how five
           start-time syncs became five registrations of the same guess. */
        if (probe && routeProbeAt && Date.now() - routeProbeAt < 30000 && routeCache.known) return Promise.resolve(routeCache.root ? "daemon" : "alarm");
        routeProbeAt = Date.now();
        /* v8.9.375: the question carries its evidence. `definite` is false when nothing answered - a timeout, a silent
           bridge - and that is not a "no root". */
        function ask() {
            if (APL.bgAudio.availableProbe) {
                return Promise.resolve(APL.bgAudio.availableProbe()).then(function (r) {
                    return { ok: !!(r && r.ok), definite: !!(r && r.definite) };
                }, function () { return { ok: false, definite: false }; });
            }
            /* v8.9.375 (review, رعد): this fallback is for a build whose background object has no availableProbe. Its
               "yes" is an answer; its "false" is not, because that shape of the question could not say why. */
            return Promise.resolve(APL.bgAudio.available(true)).then(function (ok) {
                return { ok: !!ok, definite: !!ok };
            }, function () { return { ok: false, definite: false }; });
        }
        var p;
        try { p = ask(); } catch (e) { p = Promise.resolve({ ok: false, definite: false }); }
        return p.then(function (a) {
            if (a.ok || !APL.bgAudio.revive) return a;
            /* the bridge may be dead rather than absent: one revive, then ask again. A revive that fails is not
               evidence of anything, so the first answer - with its own evidence - is what stands. */
            return Promise.resolve(APL.bgAudio.revive()).then(function (r) {
                return (r && r.ok) ? ask() : a;
            }, function () { return a; });
        }).then(function (a) {
            if (a.ok) {
                if (daemonScheduleFresh()) { daemonHolds(); return "daemon"; }
                /* reachable but holding no fresh times: push them again and keep the daemon route when the push works */
                if (!APL.prayer || !APL.prayer.pushSchedule) { storeRoute(false, true); return "alarm"; }
                return Promise.resolve(APL.prayer.pushSchedule(true)).then(function (pushed) {
                    var fresh = pushed === true || daemonScheduleFresh();
                    if (fresh) { daemonHolds(); return "daemon"; }
                    storeRoute(false, true);
                    return "alarm";
                }, function () {
                    storeRoute(false, a.definite);
                    return a.definite ? "alarm" : "unknown";
                });
            }
            if (a.definite) { storeRoute(false, true); return "alarm"; }
            /* nothing answered: not a route, and not a reason to register anything */
            diag({ route: "unknown", routeAt: Date.now(), routeWhy: String(a.why || "no answer").slice(0, 80) });
            if (st && st.root) { routeCache = { at: st.at, root: true, known: true }; return "daemon"; }
            storeRoute(false, false);   /* v8.9.375 (review, رعد): written as "not measured", never as a "no" */
            return "unknown";
        }, function () {
            if (st && st.root) { routeCache = { at: st.at, root: true, known: true }; return "daemon"; }
            storeRoute(false, false);
            return "unknown";
        });
    }
    /* The same measurement as a yes/no, for the callers that only need "is the daemon route usable now". */
    function daemonRoute(probe) {
        return daemonVerdict(probe).then(function (v) { return v === "daemon"; });
    }
    /* The quiet re-check. v8.9.374: at every start, not only when the remembered answer is a day old - the thing it
       remembers (whether the daemon holds the times) can change under it, and a day of being wrong is what opened the
       launcher at every prayer. The probe is bounded now, so a dead bridge cannot hold this up. */
    function refreshRouteWhenQuiet() {
        try { daemonRoute(true); } catch (e) {}
    }
    try { if (global.setTimeout) global.setTimeout(function () { try { refreshRouteWhenQuiet(); } catch (e) {} }, 45000); } catch (e00) {}
    /* "fajr@2026-12-05_12:46" is the daemon's last-fired stamp: is it this prayer, close to this time? */
    function daemonPlayed(stamp, key, at) {
        var m = /^([a-z_]+)@(\d{4})-(\d{2})-(\d{2})_(\d{2}):(\d{2})$/.exec(String(stamp || ""));
        if (!m || (m[1] !== key && m[1].indexOf(key + "_") !== 0)) return false;
        var t = new Date(+m[2], +m[3] - 1, +m[4], +m[5], +m[6], 0, 0).getTime();
        return Math.abs(t - at) <= 15 * 60000;
    }
    /* v8.9.375: an answer that was never given is not a route, so a cache written by a silence reads as unknown here. */
    function routeName() { return (!routeCache.at || !routeCache.known) ? "unknown" : (routeCache.root ? "daemon" : "alarm"); }
    /* Settings asks this before showing the readiness lines, so the answer is measured now and not from a cold cache. */
    /* v8.9.323: one line to the bridge at every start, saying how this instance thinks it was started. The
       bridge runs whether the app is on screen or not, so after a start that showed nothing the record says
       whether the platform started the app at all. Read-only: one POST, and a failure is ignored. */
    function reportBoot(tries) {
        tries = tries || 0;
        try {
            if (!sys || !sys.bridge) return;
            var k = alertFromLaunch();
            var rec = { kind: k ? ("alert:" + k) : "manual", at: Date.now(), hidden: hiddenNow(),
                        v: String((global.APL_BUILD && global.APL_BUILD.version) || "") };
            var p = sys.bridge("POST", "/boot", JSON.stringify(rec), 4000);
            if (p && p.then) p.then(function () {}, function () {
                /* the bridge may still be coming up at this instant: two more tries, then let it go */
                if (tries < 2) setTimeout(function () { reportBoot(tries + 1); }, 6000);
            });
        } catch (e) {}
    }
    try { reportBoot(); } catch (e0) {}

    /* v8.9.326: the kind this app reports at start, in words. The screen printed the raw value,
       so an Arabic screen said "manual". An unknown value stays visible, marked as unknown, so a
       value nobody expected is seen rather than guessed at. */
    function bootKindText(kind) {
        var v = String(kind || "").trim();
        if (v === "manual") return APL.t("Started by hand");
        var m = /^alert:(.+)$/.exec(v);
        if (m) {
            var key = m[1].charAt(0).toUpperCase() + m[1].slice(1);
            return APL.t("Alert: {k}", { k: APL.t(key) });
        }
        return v ? v + " " + APL.t("(unknown)") : APL.t("(unknown)");
    }

    function routeCheck() {
        return daemonVerdict(true).then(function (verdict) {
            diag({ route: verdict, routeAt: Date.now(), scheduleAt: Number(global.localStorage.getItem(SCHED_KEY) || 0), scheduleUntil: Number(global.localStorage.getItem(SCHED_UNTIL_KEY) || 0) });
            return verdict;
        }, function () {
            /* v8.9.374 (review): "there is no root" and "I could not find out" are different answers. A failed check
               used to be recorded as the alarm route, which is the same mistake as the bridge overwrite: a failure to
               find out written down as a definite answer. */
            diag({ route: "unknown", routeAt: Date.now(), routeError: "the check did not finish" });
            return "unknown";
        });
    }
    /* v8.9.122: what this TV can do with the alarm path, so a silent failure is never silent again. */
    function alarmState() {
        var A = TZ("alarm"), d = diag();
        return { api: !!A, absolute: !!(global.tizen && global.tizen.AlarmAbsolute), control: !!(global.tizen && global.tizen.ApplicationControl),
                 app: appId() || "", scheduled: alarmList().length, lastError: lastAlarmError, at: lastAlarmAt,
                 off: alertsOff(), route: routeName(), routeAt: routeCache.at, scheduleAt: Number(global.localStorage.getItem(SCHED_KEY) || 0),
                 last: (d && d.lastAlert) || null, stored: storedRoute() };   /* v8.9.136 last alert; v8.9.187 the remembered route */
    }
    /* A real system alarm a minute from now: the only way to prove on a TV that the path fires without waiting for a prayer. */
    function alarmTest(seconds) {
        var A = TZ("alarm"), id = appId();
        var secs = Math.max(10, Math.min(120, Math.floor(Number(seconds) || 60)));
        if (!A || !global.tizen.AlarmAbsolute || !global.tizen.ApplicationControl || !id) {
            lastAlarmError = !A ? "no alarm api" : (!id ? "no app id" : "no alarm classes");
            return Promise.resolve({ ok: false, why: lastAlarmError });
        }
        try {
            var at = new Date(Date.now() + secs * 1000);
            var data = [new global.tizen.ApplicationControlData(ALERT_PARAM, ["fajr"])];
            var ac = new global.tizen.ApplicationControl("http://tizen.org/appcontrol/operation/default", null, null, null, data);
            var aid = A.add(new global.tizen.AlarmAbsolute(at), id, ac);
            noteAlarmAdd("single", aid, "alarmAdd");
            lastAlarmError = ""; lastAlarmAt = Date.now();
            return Promise.resolve({ ok: true, id: aid, at: at.getTime() });
        } catch (e) {
            lastAlarmError = (e && e.message) || "add failed";
            return Promise.resolve({ ok: false, why: lastAlarmError });
        }
    }
    var DIAG_KEY = "apl.alarmDiag";
    function diag(patch) {
        var d = {};
        try { d = JSON.parse(global.localStorage.getItem(DIAG_KEY) || "{}") || {}; } catch (e) { d = {}; }
        if (patch) {
            for (var k in patch) if (patch.hasOwnProperty(k)) d[k] = patch[k];
            try { global.localStorage.setItem(DIAG_KEY, JSON.stringify(d)); } catch (e2) {}
        }
        return d;
    }
    /* Do the alarms this app registered still exist in the system? This is what tells whether the TV drops them. */
    function alarmCheck() {
        var A = TZ("alarm"), ids = alarmList(), alive = 0, why = "";
        if (!A) return Promise.resolve({ registered: ids.length, alive: 0, why: "no alarm api" });
        ids.forEach(function (e) {
            try {
                if (typeof A.getRemainingSeconds === "function") { A.getRemainingSeconds(e.id); alive++; }
                else alive++;
            } catch (e) { why = (e && e.message) || "missing"; }
        });
        return Promise.resolve({ registered: ids.length, alive: alive, why: why });
    }
    var LAST_KEY = "apl.lastAlert";
    /* v8.9.143: one prayer, one name. The Ramadan maghrib plays a cannon then the adhan and the in-app timer calls it
       "maghrib_ramadan", while the schedule, the alarm and catchUp() call the same prayer "maghrib" - recording the
       audio variant made catchUp() replay it. Everything is stored under the prayer's own key. */
    function prayerKey(k) {
        k = String(k || "");
        return (k === "maghrib_ramadan" || k === "cannon" || k === "ramadan-cannon") ? "maghrib" : k;
    }
    /* v8.9.143: a TV whose localStorage refuses writes (quota, private mode) must not lose the "already played" record,
       or the adhan comes back on the next return. The last mark is kept in memory too and read from there when the
       stored one is missing or older. */
    var memAlert = null;
    function lastAlert() {
        var stored = null;
        try { stored = JSON.parse(global.localStorage.getItem(LAST_KEY) || "null"); } catch (e) { stored = null; }
        if (stored && memAlert && Number(memAlert.at || 0) > Number(stored.at || 0)) return memAlert;
        return stored || memAlert;
    }
    function markAlert(key) {
        var rec = { key: prayerKey(key), at: Date.now() };
        memAlert = rec;
        try { global.localStorage.setItem(LAST_KEY, JSON.stringify(rec)); } catch (e) { diag({ alertMarkInMemory: rec.key, at: rec.at }); }
    }
    /* v8.9.143: did this exact prayer already play a moment ago? Asked by the in-app timer (js/prayer.js) so an alarm
       launch and the timer cannot both play the same adhan, and by catchUp() so a return to the app does not repeat it. */
    function playedRecently(key, minutes) {
        var la = lastAlert();
        if (!la || !la.key || String(la.key) !== prayerKey(key)) return false;
        var win = (Number(minutes) || 15) * 60000;
        return (Date.now() - Number(la.at || 0)) < win;
    }
    /* Tizen does not wake an app that is already running for an alarm, so a prayer that came in while the launcher was
       behind another app is played the moment the launcher is in front again, if it is still close to the prayer time. */
    function catchUp(minutes) {
        /* always a promise: the answer may need one Vetro round trip (what the daemon last played) */
        return Promise.resolve().then(function () { return catchUpNow(minutes); });
    }
    function catchUpNow(minutes) {
        if (alertsOff()) return "";
        var win = (Number(minutes) || 8) * 60000, now = Date.now(), L = [];
        try { L = (APL.prayer && APL.prayer.list) ? (APL.prayer.list() || []) : []; } catch (e) { return ""; }
        var best = null;
        L.forEach(function (t) {
            if (!t || !t.at || t.key === "sunrise" || !FILES[t.key]) return;
            var at = t.at.getTime ? t.at.getTime() : Number(t.at);
            if (!at || at > now || now - at > win) return;
            if (!best || at > best.at) best = { key: t.key, at: at };
        });
        if (!best) return "";
        var la = lastAlert();
        if (la && String(la.key) === prayerKey(best.key) && la.at >= best.at) return "";
        var fire = function (daemonStamp) {
            if (typeof playingKey !== "undefined" && playingKey && playingKey === best.key) {
                /* v8.9.143: the same adhan is on the speakers right now (the alarm just started it) */
                markAlert(best.key);
                diag({ catchUpSkipped: best.key, why: "playing" });
                return "";
            }
            if (launchPending && launchPending === prayerKey(best.key)) {
                /* v8.9.143: the alarm has started it but the sound has not begun yet */
                diag({ catchUpSkipped: best.key, why: "launch-pending" });
                return "";
            }
            if (daemonPlayed(daemonStamp, best.key, best.at)) {
                /* the root daemon already played this prayer in the background: never play it a second time in the app */
                markAlert(best.key);
                diag({ catchUpSkipped: best.key, daemon: String(daemonStamp || "").slice(0, 40) });
                return "";
            }
            markAlert(best.key);
            try { play(best.key); } catch (e3) {}
            return best.key;
        };
        return daemonRoute().then(function (rooted) {
            if (!rooted || !APL.bgAudio || !APL.bgAudio.lastFired) return fire("");
            try {
                return Promise.resolve(APL.bgAudio.lastFired()).then(function (lf) { return fire(lf && lf.prayer); },
                                                                  function () { return fire(""); });
            } catch (e4) { return fire(""); }
        }, function () { return fire(""); });
    }
    /* Which prayer the launcher was started for (an alarm), or "" for a normal start. */
    function alertFromLaunch() {
        try {
            var app = global.tizen && global.tizen.application ? global.tizen.application.getCurrentApplication() : null;
            var ctl = app && app.getRequestedAppControl ? app.getRequestedAppControl() : null;
            var data = ctl && ctl.appControl ? ctl.appControl.data : null;
            for (var i = 0; data && i < data.length; i++) {
                if (data[i] && data[i].key === ALERT_PARAM) {
                    var v = data[i].value;
                    return String((v && v[0]) || "");
                }
            }
        } catch (e) {}
        try { var m = /[?&]apl_alert=([a-z_]+)/.exec(String(global.location && global.location.search || "")); if (m) return m[1]; } catch (e2) {}
        return "";
    }
    /* The screen must be on and the TV must not be muted, or the azan plays to nobody.
       v8.9.143: the mute we lift goes back only when the adhan has ENDED and only when the user has not touched the
       sound since. Before this, a blind setTimeout(restore, 20000) muted the TV again twenty seconds after the alarm
       even when the manager had just unmuted it (or was still listening), which is the "الكتم بيرجع" report.
       The Tizen TV audio API has no mute-change listener (tvaudiocontrol exposes only isMute/setMute), so what can
       be observed is the app's own mute control: every call to APL.sys.audio.setMute that is not ours means the
       user has taken the sound back, and then we leave it alone. */
    var MUTE_SAFETY_MS = 90000;     /* only if the adhan's own end never arrives (audio stuck): never a fixed 20 s */
    var muteLift = null;            /* { restore, timer, user, at } while a mute of ours is lifted */
    var volListener = null;         /* the volume listener in place on tvaudiocontrol, as far as this module can see */
    /* v8.9.143: tvaudiocontrol holds one volume listener and has no getter, so the only way not to clobber one that is
       already there is to remember every registration that goes through this object. Installed once, at load. */
    function watchVolumeControl() {
        try {
            var AC = TZ("tvaudiocontrol");
            if (!AC || typeof AC.setVolumeChangeListener !== "function" || AC.__aplVolWatch) return;
            var orig = AC.setVolumeChangeListener;
            AC.setVolumeChangeListener = function (cb) { volListener = cb || null; return orig.apply(AC, arguments); };
            AC.__aplVolWatch = true;
        } catch (e) {}
    }
    function muteUserTookOver() { if (muteLift) muteLift.user = true; }
    function watchMuteControl() {
        try {
            var A = APL.sys && APL.sys.audio;
            if (!A || typeof A.setMute !== "function" || A.__aplMuteWatch) return;
            var orig = A.setMute;
            A.setMute = function (m) { muteUserTookOver(); return orig.apply(A, arguments); };
            A.__aplMuteWatch = true;
        } catch (e) {}
    }
    /* why: "alert-end" (the adhan finished), "safety" (it never reported an end), "off" (the alerts were switched off).
       endedKey: the alert that just ended. A different alert ending (a task alert while the adhan plays) must not put
       the mute back on top of the adhan, so the lift keeps waiting for its own alert. */
    function releaseMute(why, endedKey) {
        var lift = muteLift;
        if (!lift) return "";
        if (endedKey && lift.key && String(endedKey) !== String(lift.key)) return "";
        muteLift = null;
        try { clearTimeout(lift.timer); } catch (e) {}
        try {
            if (lift.vol && lift.AC && typeof lift.AC.unsetVolumeChangeListener === "function") lift.AC.unsetVolumeChangeListener();
            if (lift.vol && lift.prevVol && lift.AC && typeof lift.AC.setVolumeChangeListener === "function") lift.AC.setVolumeChangeListener(lift.prevVol);
            if (lift.vol) volListener = lift.prevVol || null;
        } catch (e3) {}
        if (lift.user) { diag({ muteLeftToUser: why, at: Date.now() }); return "user"; }
        /* v8.9.143: if the TV is muted already (the user muted it, or something else did), there is nothing to put
           back - and no second setMute call on top of a state we did not set. */
        try {
            if (lift.AC && typeof lift.AC.getMute === "function" && lift.AC.getMute()) {
                diag({ muteAlreadyOn: why, at: Date.now() });
                return "already";
            }
        } catch (e4) {}
        try { lift.restore(); } catch (e2) {}
        diag({ muteRestored: why, at: Date.now() });
        return "restored";
    }
    function alarmAudible() {
        try { var P = TZ("power"); if (P && P.request) P.request("SCREEN_NORMAL"); } catch (e) {}
        watchMuteControl();
        var AC = TZ("tvaudiocontrol");
        if (!AC || !AC.getMute || !AC.setMute) return;
        var was = false;
        try { was = !!AC.getMute(); } catch (e2) { return; }
        if (!was) return;                       /* the TV was not muted: nothing was lifted, nothing to put back */
        try { AC.setMute(false); } catch (e3) { return; }
        muteLift = {
            at: Date.now(), user: false, AC: AC, vol: false,
            restore: function () { try { AC.setMute(true); } catch (e4) {} },
            timer: setTimeout(function () { releaseMute("safety"); }, MUTE_SAFETY_MS)
        };
        /* The one supported signal that the user wants to hear it: the TV's own volume. tvaudiocontrol has no
           mute-change listener, but it does have setVolumeChangeListener (Tizen TV AudioControl API), so a volume
           the user sets during the adhan means "leave my sound alone". */
        try {
            if (typeof AC.setVolumeChangeListener === "function") {
                /* v8.9.143: the API holds ONE volume listener. Chain whatever is already there (this module or another)
                   instead of replacing it, and put it back when the lift is released. */
                watchVolumeControl();
                var prev = volListener;
                var mine = function (v) {
                    try { if (prev) prev(v); } catch (e6) {}
                    muteUserTookOver();
                };
                AC.setVolumeChangeListener(mine);
                muteLift.vol = true;
                muteLift.prevVol = prev;
                volListener = mine;
            }
        } catch (e5) {}
    }
    /* v8.9.142: an alarm opened the app and the prayer alerts are off, so there is nothing to show and nothing to
       play. The alarm is the only reason the app is in front, so it leaves the same way the adhan card does: hide()
       puts the TV back on the screen that was there before, exit() is the fallback. Recorded for Alert Readiness. */
    function alarmLeave(key) {
        var how = "";
        diag({ launchOff: key, launchOffAt: Date.now() });
        try {
            var app = global.tizen && global.tizen.application ? global.tizen.application.getCurrentApplication() : null;
            if (app && typeof app.hide === "function") { app.hide(); how = "hide"; }
        } catch (e) { how = ""; }
        if (!how) {
            try { global.tizen.application.getCurrentApplication().exit(); how = "exit"; } catch (e2) { how = "none"; }
        }
        diag({ launchOffLeft: how });
        return how;
    }
    function alarmPlay() {
        var key = alertFromLaunch();
        if (!key) return "";
        /* v8.9.142: an alarm launch while the prayer alerts are off must not leave the TV sitting on the launcher.
           The alarm is the only thing that opened the app, so it leaves the way the adhan card does. */
        if (alertsOff()) { releaseMute("off"); alarmLeave(key); return ""; }
        diag({ launch: key, launchAt: Date.now() });
        /* v8.9.143: no blind timer. The mute goes back in finish() (the adhan's own end) or in the safety timer. */
        alarmAudible();
        if (muteLift) muteLift.key = key;
        /* v8.9.125: an alarm launch opens the small adhan card instead of the Home screen. It is one DOM node with an
           inline star, no library and no image, and the sound starts on the very next line; the card is closed by
           finish() the moment the adhan ends, so the TV returns to the screen that was there before the alarm. */
        alarmLaunchKey = key;
        /* the sound is asked for first and the screen is painted after it, so nothing waits on the layout */
        /* v8.9.143: the alarm launch used to play the adhan and record nothing, so coming back to the app within
           eight minutes made catchUp() play the very same adhan again. It is recorded the moment the sound starts. */
        var playKey = (key === "maghrib_ramadan" || key === "cannon" || key === "ramadan-cannon")
            ? "maghrib_ramadan" : (FILES[key] ? key : "isha");
        markLaunchPending(prayerKey(playKey));
        try {
            play(playKey, function (started) {
                markAlert(started);
                clearLaunchPending(started);
                diag({ launchPlayed: started, at: Date.now() });
            });
        } catch (e) {}
        try {
            if (APL.adhanScreen && APL.adhanScreen.show) {
                APL.adhanScreen.show({ key: key, holdMs: key === "maghrib_ramadan" ? 26000 : 22000 });
            }
        } catch (e0) {}
        return key;
    }
    if (global.document) {
        var armOnce = false;
        function arm() {
            if (armOnce) return;
            armOnce = true;
            /* v8.9.125: an alarm launch shows the card and starts the adhan first, before anything else boots */
            try { alarmPlay(); } catch (e) {}
            /* v8.9.126: and the week is re-registered every six hours, so a launcher left open for days keeps a full
               week of alarms ahead of it without anyone touching anything */
            try { setInterval(function () { try { alarmSync(); } catch (e3) {} }, 6 * 3600 * 1000); } catch (e1) {}
            /* the prayer times load late on a cold start, so the sync repeats until it registers at least one alarm */
            [2500, 12000, 30000, 60000, 120000].forEach(function (ms) {
                setTimeout(function () {
                    try {
                        alarmSync().then(function (n) {
                            if (n > 0) diag({ firstOkAt: ms });
                        }, function () {});
                    } catch (e2) {}
                }, ms);
            });
        }
        try {
            if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", arm);
            else arm();
        } catch (e0) { arm(); }
        /* the user comes back from another app: re-arm for the rest of the day (a no-op when it is already armed) */
        try { if (global.document && typeof document.addEventListener === "function") document.addEventListener("visibilitychange", function () {
            if (document.hidden) return;
            try { alarmSync(); } catch (e) {}
            try { refreshRouteWhenQuiet(); } catch (e3) {}
            try { catchUp(8); } catch (e2) {}
        }); } catch (e1) {}
    }
    /* v8.9.121: end of the alarm path */

    APL.prayerAlert = {
        daemonHolds: daemonHolds,   /* v8.9.374: a good push writes the route and drops the alarms it invalidates */
        play: play,
        test: function (key) { play(key || "isha"); },
        /* v8.7.35: the Background Test. The TV's root daemon waits and plays, so it works with another app in front. */
        testLater: function (key, seconds) {
            var k = FILES[key] ? key : "dhuhr";
            if (!APL.bgAudio || !APL.bgAudio.playAlertIn) return Promise.resolve(false);
            return APL.bgAudio.playAlertIn(k, seconds || 8, volume(), sys.pref("radioDuringAlert") !== false);
        },
        isPlaying: function () { return !!playingKey; },
        _isPrayerAlert: isPrayerAlert,     /* v8.9.136: tested on its own: a prayer alert resumes nothing */
        /* v8.9.143: the same two questions the in-app timer asks before it plays a prayer */
        lastAlert: lastAlert, playedRecently: playedRecently, launchPending: function () { return launchPending; },
        _releaseMute: releaseMute, _muteState: function () { return muteLift; }, _watchMuteControl: watchMuteControl,
        _sourcesPlaying: sourcesPlaying,
        bootKindText: bootKindText, alarmSync: alarmSync, clearAlarms: clearAlarms, alarmPlay: alarmPlay, alertFromLaunch: alertFromLaunch,
        alarmState: alarmState, alarmTest: alarmTest, catchUp: catchUp, alarmCheck: alarmCheck, alarmDiag: diag,
        routeCheck: routeCheck, daemonRoute: daemonRoute, daemonVerdict: daemonVerdict, daemonPlayed: daemonPlayed,
        filesPresent: function () {
            var ok = {};
            ["fajr", "dhuhr", "asr", "maghrib", "isha"].forEach(function (k) { ok[k] = asset(FILES[k]); });
            return ok;
        }
    };
})(window);
