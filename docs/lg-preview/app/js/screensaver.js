/* ============================================================
   screensaver.js — screen saver (custom build, local images only).

   Styles (Settings › Screen Saver › Type):
     "wallpaper" (the default here): the six wallpapers packaged in
        the .wgt (images/wallpapers/), crossfading every 20 s with the
        wallpaper's name at the bottom left. Nothing is downloaded.
     "art": the apps' own artwork (packaged tiles / icons), scrolling.
     "dark": a clock on a black background.
     "clock": the clock over the artwork.
   The clock is always the launcher's clock (12h with ص/م or AM/PM,
   Settings › Clock Format).

   The original "Aerial" style — Apple's videos streamed from
   sylvan.apple.com — is GONE in this build: window.APL_AERIALS is an
   empty list (js/aerials.js) and no video path is left in this file.
   With a stored "aerial" preference the screen saver simply shows the
   local wallpapers, so an old setting can never bring the network back.

   On request, the clock moves from corner to corner (OLED screens).
   Any key exits the screen saver without triggering an action.
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL, sys = APL.sys;
    var root, layers, labelEl, timeEl;
    var active = false, lastInput = Date.now(), slideTimer = null;
    var idx = 0, cur = 0, wIdx = -1;

    function el(tag, cls) { var e = document.createElement(tag); e.className = cls; return e; }

    function buildDom() {
        root = el("div", "saver");
        layers = [el("div", "saver__img"), el("div", "saver__img")];
        layers.forEach(function (l) { root.appendChild(l); });
        root.appendChild(el("div", "saver__shade"));
        timeEl = el("div", "saver__time");
        labelEl = el("div", "saver__label");
        /* v8.9.108 (audit B38): what is playing, under the clock, for as long as the screen saver is up */
        nowEl = el("div", "saver__now");
        root.appendChild(timeEl); root.appendChild(labelEl); root.appendChild(nowEl);
        /* v8.9.7 (round-9 improvement 3): the hadith card, hidden until a hadith slide is up */
        hadithEl = el("div", "saver__hadith");
        hadithEl.innerHTML = '<div class="saver__hadith-t"></div><div class="saver__hadith-e"></div><div class="saver__hadith-b"></div><div class="saver__hadith-r"></div>';
        root.appendChild(hadithEl);
        document.body.appendChild(root);
    }

    /* v8.9.7: every third slide sets the pictures aside and shows a sahih hadith on the dark screen —
       Arabic, the English translation, and the book + number reference (js/hadith-saver.js, lazy-loaded).
       The wallpaper name label stays out of the way. Until the data file lands, slides stay pictures. */
    var hadithEl = null, slideN = 0;
    function showHadith() {
        if (!APL.hadithSaver || !hadithEl) return false;
        var hx = APL.hadithSaver.next();
        if (!hx) return false;
        crossfade(null, false);
        var arUI = String(APL.lang || "en").indexOf("ar") === 0;
        hadithEl.children[0].textContent = hx.ar;
        hadithEl.children[1].textContent = hx.en;
        /* v8.9.98: the reward, or the narration around a dhikr, is a note under the text — never inside the line
           the viewer recites. Entries without one simply leave this line out. */
        var ben = arUI ? (hx.bn || "") : (hx.bnEn || hx.bn || "");
        hadithEl.children[2].textContent = ben;
        hadithEl.children[2].setAttribute("dir", arUI ? "rtl" : "ltr");
        hadithEl.children[2].style.display = ben ? "" : "none";
        hadithEl.children[3].textContent = arUI ? hx.refAr : hx.refEn;
        hadithEl.classList.add("is-on");
        showLabel("");
        return true;
    }
    function hideHadith() { if (hadithEl) hadithEl.classList.remove("is-on"); }

    /* The same clock as the Home Screen: 12h with ص/م (AM/PM) unless the user
       chose 24h in Settings. */
    function clock() {
        var d = new Date(), m = (d.getMinutes() < 10 ? "0" : "") + d.getMinutes();
        if (sys.pref("clockFormat") === "24") {
            var h24 = d.getHours();
            timeEl.textContent = APL.digits((h24 < 10 ? "0" : "") + h24 + ":" + m);
            return;
        }
        var h = d.getHours(), h12 = (h % 12) || 12;
        var ar = String(APL.lang || "en").indexOf("ar") === 0;
        timeEl.textContent = APL.digits(h12 + ":" + m) + " " + (h < 12 ? (ar ? "ص" : "AM") : (ar ? "م" : "PM"));
    }

    /* v8.9.108 (audit B38): a quiet line that says the Quran is still playing (or the radio, or a sound pack).
       It only asks the players; it never starts, stops or changes anything, and it says nothing when silent. */
    var nowEl = null;
    function paintNow() {
        if (!nowEl) return;
        var txt = "";
        try { txt = APL.audioNow ? APL.audioNow() : ""; } catch (e) { txt = ""; }
        nowEl.textContent = txt ? "\u266a " + txt : "";
        nowEl.classList.toggle("is-shown", !!txt);
    }
    var labelT1 = 0, labelT2 = 0;
    function showLabel(text) {
        labelEl.classList.remove("is-shown");
        labelEl.textContent = text || "";
        if (labelT1) { clearTimeout(labelT1); labelT1 = 0; }   /* v8.8.2: two labels in quick succession no longer fight over the same timers */
        if (labelT2) { clearTimeout(labelT2); labelT2 = 0; }
        if (!text) return;
        labelT1 = setTimeout(function () { labelT1 = 0; labelEl.classList.add("is-shown"); }, 1800);
        labelT2 = setTimeout(function () { labelT2 = 0; labelEl.classList.remove("is-shown"); }, 9000);
    }

    function crossfade(url, pan) {
        pan = pan && sys.pref("saverPan") === true;   /* v8.8.3: the pan/zoom used a whole CPU core - opt-in now, like the Mihrab */
        var nextLayer = layers[1 - cur];
        nextLayer.style.backgroundImage = url ? "url('" + url + "')" : "none";
        nextLayer.classList.remove("is-on", "is-pan-a", "is-pan-b");
        void nextLayer.offsetWidth;
        nextLayer.classList.add("is-on", pan ? "is-pan-a" : "is-pan-b");
        layers[cur].classList.remove("is-on");
        cur = 1 - cur;
    }

    /* ---------- local wallpapers ---------- */
    function wallpaperName(w) {
        var ar = String(APL.lang || "en").indexOf("ar") === 0;
        return (ar ? w.ar : w.en) || w.en || "";
    }

    function nextWallpaper() {
        clock();
        slideN++;
        if (slideN % 3 === 0 && showHadith()) return;
        hideHadith();
        var list = (APL.wallpapers && APL.wallpapers.list()) || [];
        if (!list.length) { startArt(); return; }
        // Start from the wallpaper the Home Screen is showing, then move forward.
        if (wIdx < 0) wIdx = APL.wallpapers.index ? (APL.wallpapers.index() || 0) : 0;
        else wIdx = (wIdx + 1) % list.length;
        var w = list[wIdx % list.length];
        crossfade(w.file, wIdx % 2 === 0);
        showLabel(wallpaperName(w));
    }

    function startWallpapers() {
        clearInterval(slideTimer);
        root.classList.remove("is-video");
        wIdx = -1;
        nextWallpaper();
        slideTimer = setInterval(nextWallpaper, 20000);
    }

    /* ---------- app artwork ---------- */
    function slides() {
        var list = ((APL.allApps && APL.allApps()) || []).filter(function (a) { return a.bg; });
        return list.length ? list : [{ name: "Salah Launcher", bg: null }];
    }

    function nextArt() {
        clock();
        slideN++;
        if (slideN % 3 === 0 && showHadith()) return;
        hideHadith();
        var list = slides(), s = list[idx % list.length]; idx++;
        crossfade(s.bg || null, idx % 2 === 0);
        showLabel(s.name);
    }

    function startArt() {
        clearInterval(slideTimer);
        root.classList.remove("is-video");
        nextArt();
        slideTimer = setInterval(nextArt, 14000);
    }

    /* ---------- moving clock ----------
       Settings › Screen Saver › Move the Clock, for OLED screens: every 1 to 5 minutes the clock goes to
       the next corner, clockwise, a few pixels off each time, so it never lands twice on the same spot.
       Each corner is measured from its own two edges, so a wider time (9:59, then 10:00) grows inward. */
    var moveTimer = null, corner = 0, EDGE_X = 90, EDGE_Y = 60, JITTER = 28;
    function nudge(edge) { return (edge + Math.floor(Math.random() * (JITTER + 1))) + "px"; }
    function placeClock(c) {
        var s = timeEl.style, right = c === 1 || c === 2, bottom = c >= 2;
        s.top = bottom ? "auto" : nudge(EDGE_Y);
        s.bottom = bottom ? nudge(EDGE_Y) : "auto";
        s.left = right ? "auto" : nudge(EDGE_X);
        s.right = right ? nudge(EDGE_X) : "auto";
        s.width = "auto"; s.transform = "none"; s.textAlign = right ? "right" : "left";
        // The wallpaper's name sits at the bottom left: across the screen while the clock is there
        labelEl.style.left = c === 3 ? "auto" : "";
        labelEl.style.right = c === 3 ? EDGE_X + "px" : "";
    }
    function moveClock() {
        if (!active) return;
        corner = (corner + 1) % 4;                              // 0 top left, 1 top right, 2 bottom right, 3 bottom left
        if (root.classList.contains("no-motion")) { placeClock(corner); return; }
        timeEl.classList.add("is-away");                        // fades out, moves, fades back in
        setTimeout(function () {
            if (!active) return;
            placeClock(corner);
            timeEl.classList.remove("is-away");
        }, 900);
    }
    function startMoving() {
        stopMoving();
        var every = sys.pref("screensaverClockMove");
        if (!every) return;
        root.classList.add("is-moving");
        corner = 1;                                             // top right, where the small clock always was
        placeClock(corner);
        moveTimer = setInterval(moveClock, every * 60000);
    }
    function stopMoving() {
        clearInterval(moveTimer);
        moveTimer = null;
        timeEl.removeAttribute("style");
        labelEl.removeAttribute("style");
        timeEl.classList.remove("is-away");
        root.classList.remove("is-moving");
    }

    /* ---------- start / stop ---------- */
    /* v8.9.120: start({ style: "mihrab", lock: true }) is the Prayer Lock Time screen (js/prayer-flow.js): the Living Mihrab on the Home Screen,
       whatever the Screen Saver type is set to, and ANY key leaves it (OK does not toggle the radio there). Plain start() is unchanged. */
    var lockMode = false;
    function start(opts) {
        if (active) return;
        lockMode = !!(opts && opts.lock);
        if (!root) buildDom();
        if (APL.lazyLoad) APL.lazyLoad("js/hadith-saver.js");
        active = true;
        /* v8.9.256: a recitation screen of the page never stands over the mihrab: it goes the moment any screen saver starts */
        try { if (APL.talawat && APL.talawat.closeReels) APL.talawat.closeReels(); } catch (eCR) {}
        document.body.classList.add("screensaver-active");
        var style = (opts && opts.style) || sys.pref("screensaverStyle");
        // An "aerial" preference stored by an older version: local wallpapers, never a video.
        if (style === "aerial") style = "wallpaper";
        if (style === "mihrab") document.body.classList.add("mihrab-active");
        if (APL.updateHekam) APL.updateHekam();
        if (style === "mihrab" && APL.armHekam) APL.armHekam();      /* v8.7.69: in the Living Mihrab the wisdom changes every 2 minutes */
        root.classList.toggle("no-motion", !!sys.pref("reduceMotion"));
        root.classList.toggle("no-pan", !!sys.pref("reduceMotion") || sys.pref("saverPan") !== true);
        root.classList.add("is-active");
        clock();
        paintNow();
        root.classList.toggle("is-dark", style === "dark" || style === "black");
        root.classList.toggle("is-black", style === "black");        /* v8.7.71: a plain black screen, no clock */
        root.classList.toggle("is-clock", style === "clock");
        root.classList.toggle("is-mihrab", style === "mihrab");
        if (style === "mihrab" && APL.ambient) { APL.ambient.start(root); return; }   // v3.4.1
        if (style === "black") return;
        startMoving();
        if (style === "dark") return;
        // Wallpapers switched off in Settings: the apps' own artwork instead.
        if (style === "wallpaper" && (!APL.wallpapers || APL.wallpapers.current())) { startWallpapers(); return; }
        startArt();
    }

    function stop() {
        if (!active) return;
        active = false;
        lockMode = false;
        document.body.classList.remove("screensaver-active", "mihrab-active");
        if (APL.armHekam) APL.armHekam();
        clearInterval(slideTimer);
        if (APL.ambient) APL.ambient.stop();
        hideHadith();
        root.classList.remove("is-mihrab", "is-black");
        stopMoving();
        layers.forEach(function (l) { l.classList.remove("is-on"); l.style.backgroundImage = "none"; });
        root.classList.remove("is-active", "is-video");
        lastInput = Date.now();
    }

    // Any key: resets the idle time; if the screen saver is running, exits it without acting.
    APL.addHotkey(function (keyCode) {
        lastInput = Date.now();
        if (active) {
            /* v8.7.28: Living Mihrab with its radio button: OK starts / stops the radio and the screen saver stays; any other key leaves it */
            if (!lockMode && keyCode === 13 && sys.pref("screensaverStyle") === "mihrab" && sys.pref("mihrabRadio") !== false && APL.ambient && APL.ambient.toggleRadio) {
                APL.ambient.toggleRadio();
                return true;
            }
            stop();
            return true;
        }
        return false;
    });

    APL.timers.every("screensaver", 10000, function () {      // v1.2.100: shared timer, also while hidden (as before)
        var delay = sys.pref("screensaverDelay");
        // Only with the launcher really in front: an app over it can leave the page "visible", and the
        // screen saver would then greet the return to the Home Screen
        var front = document.visibilityState !== "hidden" && (!document.hasFocus || document.hasFocus());
        /* v8.7.80: the Mushaf reading page, the surah list and the Quran listening page block it; the Quran index, search and Prayer and Quran pages allow it. v8.7.72: the Mushaf is never covered by the screen saver (or the Living Mihrab and its wisdom box), also while a recitation plays with no key pressed */
        if (document.body.classList.contains("has-mushaf-read") || document.body.classList.contains("quran-audio-active") || (APL.quranAudio && APL.quranAudio.isOpen && APL.quranAudio.isOpen())
            || document.body.classList.contains("reels-active") || (APL.talawat && APL.talawat.isReelsOpen && APL.talawat.isReelsOpen())) { if (active) stop(); lastInput = Date.now(); return; }
        if (!active && delay && front && Date.now() - lastInput > delay * 60000) start();
        if (active) clock();
    }, { hidden: true });

    // Back from an app, or Home (an app control, not a key): the Home Screen, never the screen saver.
    // The idle time starts again from there, not from the last key pressed in the launcher.
    function back() { if (active) stop(); lastInput = Date.now(); }
    document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "hidden") stop();
        else back();
    });
    global.addEventListener("appcontrol", back);

    APL.screensaver = { start: start, stop: stop, isActive: function () { return active; } };
})(window);
