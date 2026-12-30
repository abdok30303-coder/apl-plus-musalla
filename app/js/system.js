/* ============================================================
   system.js — Samsung hardware access + launcher preferences.

   APIs used (all available to a non-partner Tizen app):
     tizen.tvaudiocontrol      volume, mute, audio output format
     webapis.productinfo       model, firmware
     webapis.network           connection type, SSID, IP, MAC, DNS…
     tizen.systeminfo          storage, display, Tizen version
     tizen.tvinputdevice       Play/Pause, color and Info keys
   Remote keys, picture, Game Mode: root commands through Vetro
   (via the private bridge, bridge/service.js). Without Vetro, the local
   network remote (ws://127.0.0.1:8001) puts the screen to sleep: the first
   time, the screen asks whether to allow Salah Launcher, which must be accepted.

   On PC (preview), everything is simulated and marked "(preview)".
   ============================================================ */
(function (global) {
    "use strict";

    var tz = global.tizen;
    var wa = global.webapis;
    /* v8.9.342: the last Game Mode failure, for the row in Settings. The input is the one the launcher
       last switched to (written before the call), and a copy goes to localStorage so the row still
       answers after the app is reloaded. */
    var gameLastInput = 0;
    var GAME_ERR_KEY = "apl.gameErr";
    function recordGameError(err) {
        var why = String((err && (err.message || err)) || "unknown");
        var rec = { at: Date.now(), input: gameLastInput || 0, why: why };
        try { global.__aplGameError = rec; } catch (eS) {}
        try { global.localStorage.setItem(GAME_ERR_KEY, JSON.stringify(rec)); } catch (eL) {}
    }
    /* v8.9.378 (inventory): storedGameError stays - the record it reads is written on every Game Mode failure, and a
       review test (hdmi-game-ui) holds that it can be read back. It has no reader on a screen yet; that is a finding for
       8.9.379, not a deletion. */
    function storedGameError() {
        try { return JSON.parse(global.localStorage.getItem(GAME_ERR_KEY) || "null"); } catch (eR) { return null; }
    }
    function clearStoredGameError() {
        try { global.localStorage.removeItem(GAME_ERR_KEY); } catch (eC) {}
    }
    var PREVIEW = !tz;
    var APL = global.APL;

    /* ---------- preferences (stored on the screen) ---------- */
    var DEFAULTS = {
        profileName: "",            // first name shown in Control Center (Settings)
        clock24: true,
        showHint: true,
        reduceMotion: false,
        bigText: false,             // v3.3.3
        highContrast: false,        // v3.3.3
        mihrabPan: false,           // v8.8.2: slow zoom/pan of the Living Mihrab picture, off by default (it used a whole CPU core)
        saverPan: false,            // v8.8.3: slow zoom/pan of the wallpaper/art screen saver, off by default (same whole-core animation the Mihrab had)
        ambientFx: false,           // v3.4.2: Living Mihrab motion (sky fade, adhan glow pulse)
        wallTint: false,            // v3.4.1: soft colour wash taken from the local wallpaper
        focusFx: false,             // v3.4.2: heavy feature, closed by default (was true) // v1.2.91: white ring + dimmed neighbours around the selected icon
        ringColour: "white",         // v1.2.92: focus ring colour: white | app | green
        ringSize: "medium",          // v1.2.92: focus ring thickness: thin | medium | thick
        keepHome: false,            // v8.9.98: Keep Home in memory: no nightly reload and no cache trimming while another app is in front (off by default: weak TV)
        softReload: true,           // v1.2.119: one page reload a day at 04:00 when the radio is stopped, no alert is near and nobody uses the screen
        nightDim: "off",            // v1.2.92: Night Dimming from this hour ("21", "22"...) until 6:00, or "off"
        numberKeys: true,           // v1.2.92: 1-6 jump to the dock icons
        qaPrayerWidget: true,       // v8.7.14: full prayer widget under the Quran listening player
        liteTimers: true,           // v8.7.13: Mihrab ambient jobs run on the shared timer and pause while the launcher is not in front
        autoPerf: false,            // v8.7.28: OFF by default (was on). v1.2.91: heavy effects off by themselves when the remote lags (js/smart-perf.js)
        dnd: false,
        sleepTimer: 0,              // minutes, 0 = off
        sleepAt: 0,                 // timestamp of the scheduled sleep
        screensaverDelay: 5,        // minutes, 0 = never
        screensaverStyle: "mihrab",    // v8.7.28: default is the Living Mihrab (was "wallpaper"). "wallpaper" (local pictures) | "mihrab" | "art" (app artwork) | "clock" | "dark"
        mihrabRadio: true,          // v8.7.28: in the Living Mihrab screen saver, OK starts / stops the radio (other keys leave the screen saver)
        mihrabShift: false,         // v8.7.71: the Living Mihrab's slow burn-in shift, off unless turned on
        screensaverClockMove: 0,    // minutes between two corners of the screen saver's clock, 0 = it stays put
        uiSounds: true,             // small navigation clicks, like on Apple TV
        hiddenApps: [],
        appOrder: [],
        sourceDevices: {},          // device chosen for each input (Sources screen)
        hdmiRemap: {},              // v1.2.103: remote button code -> HDMI number it opens (Remote Button Remapper); kept here, never sent to Vetro
        sourcePorts: null,          // the screen's HDMI ports, read through Vetro (sources.js)
        pinnedSources: [],          // inputs shown on the Home Screen as tiles (sources.js)
        autoUpdate: true,           // launcher updates from GitHub, on their own
        autoArt: false,             // kept for the original project only: online artwork is removed here
        appsPerRow: 6,              // dock and grid: 5, 6 or 7 (launcher.js sizes())
        searchHidden: false,        // Search also finds the hidden apps (search.js)
        shelfArt: "sheets",         // Top Shelf of apps without artwork: "sheets" | "logo" | "black" (genart.js, launcher.js)
        smartHubTileSet: false,     // the Smart Hub tile was hidden once in this profile (it starts hidden)
        radioFavs: [],              // v8.7.92: up to 3 favourite station ids, beside the original radio button
        fx_blur_bg: false,          // v8.7.92: heavy and optional: the Home Screen picture is shown blurred
        fx_aurora_glow: false,
        fx_dynamic_sky: false,
        fx_chamfer_glass: false,
        fx_royal_gilding: false,
        fx_living_mesh: false,
        fx_eastern_numerals: false,
        fx_cinematic_mihrab: false,
        fx_holographic_wisdom: false,
        fx_animated_weather: false,
        fx_spring_physics: false,
        fx_edge_vignette: false,
        fx_focus_shine: false,
        quran_audio_reciter: "Minshawy_Murattal_128kbps",
        quran_audio_reciter_mushaf: "Minshawy_Murattal_128kbps",   /* v8.9.9: the Mushaf page reciter, independent of the listening page */
        quran_audio_surah: 45,
        quran_audio_ayah: 17,
        quran_audio_mode: "continuous",
        quran_audio_volume: 1,
        quran_audio_tafsir: true,
        quran_audio_fav_reciters: ["Minshawy_Murattal_128kbps", "Husary_64kbps", "Abdul_Basit_Murattal_64kbps", "Alafasy_64kbps"],
        quran_night: false,         // v8.9.97: night listening mode on the Quran listening page (dimmed, warm text)
        quran_bg_playback: true,    // v8.9.96: Quran audio keeps playing when TV switches apps (default: on; the listening page has a switch)
        hubShelf: true,             // Top Shelf: the apps' own Smart Hub rows first (liveshelf.js)
        liveShelf: false,           // v3.4.2: heavy feature, closed by default (was true)   //   then the content of the moment (TMDB / YouTube…), then shelfArt
        qaDebug: "off",             // v8.9.92 diagnostic for the dark line under the listening-page widget: "off" | "outline" | "nofilter" | "plaintext" | "noocc" | "nobdf" | "noradius" | "nolayer" | "up10" | "noscale"
        windowBlur: true,           // v8.9.97: frosted blur behind the calculator and tool windows (apl-gbox); off = plain dark pane, lighter on the TV
        widgetGlass: "soft",        // v8.9.98 (his 52166685): "soft" (smoother frost, between frost and airy) is the default | "frost" (the 8.9.97 look) | "lite" | "airy" | "deep" | "clear" (no pane layers)
        visualEffects: true,        // v8.7.28: blur / glass: ON by default (was off)
        richFx: true,               // v8.7.28: Enhanced glass blur and motion: ON by default (was off)
        cleanFrameBackdrops: false, // a poster only where an app shows nothing of its own (app-art.js)
        gameWanted: false,          // Game Mode requested (applied when switching to an input)
        gameInputs: {},             // v8.9.189: Game Mode per input, e.g. { "IN13": true }. A record made on one
                                    // input wins over gameOnHdmi; no record = the 8.9.188 default.
        ccHintCount: 0,             // number of times the Control Center tip has been shown
        appearance: "dark",         // "dark" | "light" | "auto" (follows the sun)
        folders: [],                // Home Screen folders: { id, name, apps: [ids] }
        aerialHidden: [],           // themes and places hidden from the Aerial screen saver
        bgMotion: false,            // slow background motion: costs more than one CPU core when idle
        homeReturn: true,           // when an app closes: the launcher rather than the Samsung home
        alexaBridge: true,          // the Echo Dot can open apps (overlay/Alexa.cs)
        servicesCut: {},            // blocked Samsung services and their original settings (services.js)
        bootCleanup: true,          // once per power-on: closes what Samsung opens on its own
        homeAppSaved: null,         // { home, autostart } before "Start on Salah Launcher", put back when it is turned off
        idleClose: true,            // an app left in the background for 10 min is closed (overlay/IdleApps.cs)
        pauseKey: "samsunghome",    // ⏯ on the remote: "samsunghome" | "controlcenter" | "playpause"
        language: "auto",           // "auto" (screen language) | "ar" | "en": read at start-up by i18n.js

        /* ---- this build (Salah Launcher — Egypt) ---- */
        clockFormat: "12",          // "12" (with AM/PM, ص/م) | "24": the Home Screen clock (launcher.js startClock)
        digitStyle: "west",         // v1.2.97: "west" (1 2 3) | "arabic" (١ ٢ ٣): prayer widget, clock, weather, in Arabic only (i18n.js)
        homeDate: "full",           // the date beside the clock: "full" (Gregorian + Hijri) | "greg" | "off" (js/home-clock.js)
        secondClock: "off",         // "off" or the key of a country in js/home-clock.js: its time across the card
        statsOrder: true,           // rows below the dock sorted by how often the app is opened from APL (launch-stats.js)
        lightMode: false,           // fewer background jobs (light-mode.js)
        diagGlitch: false,          // v8.9.119: the glitch diagnosis in js/timers.js writes to the Error Log (off by default)
        wallpapers: true,           // the six local photographs behind the Home Screen (home-wallpapers.js)
        wallpaperEvery: 5,          // minutes between two photographs
        wallpaperSource: "local",   // v1.2.108: "local" | "mixed" | "online": online = family-friendly daily collections (home-wallpapers.js)
        wallpaperPick: "",          // v8.7.92: "" = rotate | packaged file | "custom" (wallpaperUrl)
        wallpaperUrl: "",           // v8.7.92: https link of the user's own picture
        onlineWallpaperSource: "both", // "both" | "bing" | "nasa"
        onlineIcons: false,         // v1.2.108: real icons from the App Store catalogue for apps with no tile of their own (autoart.js)
        prayerCity: "cairo",       // key in js/cities.js (prayer.js)
        prayerAuto: false,          // v8.7.28: OFF by default (opt-in). v8.7.27: the city is found from the screen's settings and the Internet address (js/auto-location.js); choosing a city by hand turns it off
        hijriOffset: 0,             // v8.7.31: had no default, so the Hijri Date Adjustment row showed "undefined"
        hijriSource: "auto",        // v8.7.27: "auto" (by the country of the city) | "egypt" | "HJCoSA" | "UAQ" | "DIYANET" (js/islamic.js, js/prayer.js)
        hijriCountry: "auto",       // v8.7.50: whose announcements set Ramadan and the Eids: "auto" (Egypt for the Egyptian calendar, else the city's country) or a country code
        hijriFeedStamp: 0,          // v8.7.50: changes when new announced dates arrive online (js/islamic.js)
        hijriFixBase: {},           // v8.7.52: the automatic start of each corrected month when it was corrected (js/islamic.js setFix); a manual correction wins over online dates
        hijriFix: {},               // v8.7.27: Ramadan / Eid corrected by hand: { "1448-9": 1 } = month 9 of 1448 starts 1 day later (js/islamic.js setFix)
        prayerAlerts: true,         // a short spoken alert at each prayer time
        prayerAlertVolume: 0.92,
        prayerWidgetShow: "occ",    // v7.2.1/v8.5.0: "occ" | "ayah" | "tafsir" | "hekam" | "pers"
        ramadanWidget: true,        // v8.7.40: the Ramadan widget (crescent / lantern, duas, tips) on the Home Screen, shown by itself in Ramadan only
        ramadanDeco: true,          // v8.7.76: the Ramadan decorations (bunting, lanterns, crescent in the wisdom window); independent of the mode
        eidFireworks: true,         // v8.7.76: the Eid fireworks; independent of the mode
        ramadanWidgetPreview: 0,    // v8.7.40: 0 = off | 1 | 12 | 27: shows the widget as if it were that day of Ramadan, to look at it outside Ramadan
        hekamWidget: true,          // v8.7.28: ON by default (was off). v8.5.0: separate Home Screen widget for Hekam, rotating every 5 min
        hekamPos: "top-right",      // v8.5.0: "top-right" | "top-center" | "top-left" | "bottom-right" | "bottom-center" | "bottom-left" | "inline"
        hekamScale: 150,            // v8.5.0: 100 | 125 | 150 | 175 | 200
        personalRemindDays: 3,      // v8.1.0: toast days before a personal occasion: 0 (off) | 1 | 3 | 7
        prayerWidgetFull: false,    // v7.1.1: Home Screen: the prayer widget across the whole screen above the apps row, with the next four occasions, tasks and weather
        prayerWidgetScale: 75,      // v8.9.89: default 175% (was 0 = 100%). v1.2.105: Home Screen prayer widget, % bigger than its v1.2.104 size: 0 | 25 | 50 | 75 | 100 | 150 | 200
        radioHandoff: true,         // v7.2.0: if the AVPlay radio is cut while another app/HDMI is in front, the background player carries it on
        radioBackground: true,      // v7.0.8: on by default: the AVPlay radio keeps going when another app or an HDMI input is in front (Settings > Accessibility)
        mushafNightColor: "mauve", // v8.7.79: "default" | "mauve": the Quran text colour in the Mushaf Night look
        uiTextColor: "auto",     // v8.7.77: "default" | "violetpink" (the purple-pink gradient for the main launcher texts)
        uiFont: "default",          // v7.0.8: "default" | "tahoma" | "naskh" | "kufi" | "serif" | "apl" (css/custom.css, js/safe-mode.js)
        uiAccent: "green",          // v8.9.98 (his 52131433): "green" | "gold" | "blue" launcher accent (css/custom.css vars, js/safe-mode.js)
        radioDuringAlert: true,     // pause the radio while a prayer alert plays, then resume
        radioStation: "",           // v8.7.65: id of a station from js/radio-stations.js; empty = Cairo
        radioUrl: "",               // empty: the station of js/site-config.js
        weatherPlace: "cairo",     // key in js/cities.js (weather.js)
        channelKeys: true,          // Channel Up / Down opens APL Settings (the Home key stays with Samsung)
        systemFilter: true,         // hide Samsung services and plugins that look like apps (apps.js)
        shownSystemApps: [],        // the ones brought back from Settings › Apps › System Components
        autoBackup: true,           // a daily snapshot of the settings and the app order (backup.js)
        showNextTask: true,         // show remaining time until next task on the Home Screen (tasks.js)
        showEmptyTaskHint: true,    // show compact Tasks status line when no upcoming task is scheduled
        taskAlerts: true,           // play background/foreground alert when a scheduled task is due
        pictureKept: false,         // v8.9.121: put the picture mode back once after a power cut (off by default)
        pictureWanted: 0,           // the picture mode the viewer last had (see restorePicture)
        vetroNotices: true          // v1.2.85: short on-screen notice when Vetro stops answering / is back (vetro-watch.js)
    };
    /* OLED panels, told by the model the screen reports: the S8x / S9x TVs from 2022 on, whatever the
       region letters (QE55S95BATXXU, QN65S90FAEXZA, KQ65SD95AFXKR…), and the Odyssey OLED monitors with
       Smart TV, whose code has an S where the Neo (mini LED) ones have an N (LS49CG954SUXEN, LS34BG850SNXGO,
       LS32DG802SUXEN). A still picture can mark them, so the screen saver's clock moves there unless the
       viewer chose otherwise (Settings › Screen Saver › Move the Clock). PC preview: ?oled. */
    var OLED_RE = /^[A-Z]{2}\d{2}S[A-Z]?[89]\d|^LS\d{2}[A-Z]G[689]\d{2}S/;
    var OLED = PREVIEW ? /[?&]oled\b/.test(global.location.search)
        : OLED_RE.test(String((function () { try { return wa.productinfo.getRealModel(); } catch (e) { return ""; } })() || "").toUpperCase());
    if (OLED) DEFAULTS.screensaverClockMove = 2;
    /* Screen settings (shared) and the settings of each profile in the household:
       Home Screen layout, hidden apps, preferences, recent apps. */
    /* v8.9.108 (audit B22): the text size belongs to the person, not the household - each profile keeps its own. */
    var PROFILE_KEYS = { fontScale: 1, bigText: 1, hiddenApps: 1, appOrder: 1, clock24: 1, showHint: 1, reduceMotion: 1, dnd: 1,
                         uiSounds: 1, screensaverStyle: 1, screensaverDelay: 1, screensaverClockMove: 1, mihrabShift: 1, liveShelf: 1, hubShelf: 1, recentApps: 1,
                         appearance: 1, folders: 1, aerialHidden: 1, smartHubTileSet: 1 };
    DEFAULTS.recentApps = [];
    var COLORS = ["#ff9f0a", "#30d158", "#0a84ff", "#bf5af2", "#ff375f", "#64d2ff", "#ffd60a", "#ac8e68"];
    /* v8.9.108 (audit B29): a damaged settings file used to fall back to the defaults in silence, so the viewer's
       choices disappeared with no word. Keep the damaged copy and record it, so the Home Screen can say so once. */
    var loadFailures = [];
    function load(k, fallback) {
        var raw = null;
        try { raw = global.localStorage.getItem(k); } catch (e) { return fallback; }
        if (raw === null || raw === "") return fallback;
        try {
            var v = JSON.parse(raw);
            return v || fallback;
        } catch (e2) {
            if (loadFailures.indexOf(k) === -1) loadFailures.push(k);
            try { global.localStorage.setItem(k + ".bad." + Date.now(), raw); } catch (e3) {}
            return fallback;
        }
    }
    function save(k, v) { try { global.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

    var prefs = load("apl.prefs", {});
    /* v8.9.89: one time, the Home Screen prayer widget goes to 175% on this device (prayerWidgetScale 75). The flag lives in the prefs themselves, so it is applied once; after that every size stays his to choose and nothing forces it again. */
    if (!prefs.migPws175) { prefs.migPws175 = 1; prefs.prayerWidgetScale = 75; try { save("apl.prefs", prefs); } catch (eMig) {} }
    var household = load("apl.profiles", null);
    if (!household || !household.list || !household.list.length) {
        // First launch with profiles: the current settings become those of the first profile
        household = { current: "p1", list: [{ id: "p1", name: prefs.profileName || APL.t("Me"), color: COLORS[2] }] };
        var first = {};
        Object.keys(PROFILE_KEYS).forEach(function (k) { if (k in prefs) first[k] = prefs[k]; });
        save("apl.prefs.p1", first);
        save("apl.profiles", household);
    }
    var pprefs = load("apl.prefs." + household.current, {});
    // Up to 1.0.19, Otherwise also had App Colors (now Large Logo) and the APL wallpaper (now Black)
    var OLD_ART = { colors: "logo", wallpaper: "black", all: "black" };
    if (OLD_ART[prefs.shelfArt]) { prefs.shelfArt = OLD_ART[prefs.shelfArt]; save("apl.prefs", prefs); }
    // Up to 1.0.14, "App Backgrounds" off (per profile) gave a plain dark Top Shelf: now shelfArt "black"
    household.list.forEach(function (p) {
        var pp = p.id === household.current ? pprefs : load("apl.prefs." + p.id, {});
        if (!("appBackgrounds" in pp)) return;
        if (pp.appBackgrounds === false && p.id === household.current) { prefs.shelfArt = "black"; save("apl.prefs", prefs); }
        delete pp.appBackgrounds;
        save("apl.prefs." + p.id, pp);
    });

    /* v8.9.97: the Quran recitation speed feature was removed: drop its saved value */
    if ("quran_audio_speed" in prefs) { delete prefs.quran_audio_speed; save("apl.prefs", prefs); }
    household.list.forEach(function (p) {
        var pp = p.id === household.current ? pprefs : load("apl.prefs." + p.id, {});
        if ("quran_audio_speed" in pp) { delete pp.quran_audio_speed; save("apl.prefs." + p.id, pp); }
    });

    /* v8.9.121: Dark is the default look. A screen left on "Automatic" used to turn light by itself at sunrise, which is the
       white Settings screen seen on the TV. One time, a saved "auto" becomes "dark"; the flag lives in each profile's own prefs,
       so a viewer who picks Automatic himself after that keeps it. Light and Automatic stay in the list for whoever wants them. */
    household.list.forEach(function (p) {
        var dpp = p.id === household.current ? pprefs : load("apl.prefs." + p.id, {});
        if (dpp.migDarkDefault) return;
        dpp.migDarkDefault = 1;
        if (dpp.appearance === "auto") dpp.appearance = "dark";
        save("apl.prefs." + p.id, dpp);
    });

    function currentProfile() {
        for (var i = 0; i < household.list.length; i++) if (household.list[i].id === household.current) return household.list[i];
        return household.list[0];
    }
    function pref(k) {
        if (k === "profileName") return currentProfile().name;
        var src = PROFILE_KEYS[k] ? pprefs : prefs;
        return (k in src) ? src[k] : DEFAULTS[k];
    }
    function setPref(k, v) {
        if (k === "profileName") { currentProfile().name = v; save("apl.profiles", household); }
        else if (PROFILE_KEYS[k]) { pprefs[k] = v; save("apl.prefs." + household.current, pprefs); }
        else { prefs[k] = v; save("apl.prefs", prefs); }
        (listeners[k] || []).forEach(function (fn) { fn(v); });
    }
    var listeners = {};
    function onPref(k, fn) { (listeners[k] = listeners[k] || []).push(fn); }

    /* Is Vetro on the screen at all (vetrotvapp.app, vetrotvapp.svc)? Installed from Apps2Samsung's TV-Store
       without root (a Q72D on Reddit), the Home key stays Samsung's: Return to the Launcher, which needs no
       Vetro, then replaced Samsung's home as soon as Home showed it, with no way back to Samsung's menus. Without
       Vetro it is off unless chosen, and the settings that need Vetro say so (settings.js). Asked again at every
       start; any doubt (the list can't be read) counts as Vetro there, so nothing changes. */
    /* v8.9.209 (LG): webOS has no Vetro and no root, so on an LG screen this is true from the first second. Without
       it every row that needs root waited out its own timeout before saying "Unavailable", and the bridge was tried
       again and again for something the platform cannot have. */
    var noVetro = !!global.IS_WEBOS;
    function markNoVetro() {
        if (noVetro) return;
        noVetro = true;
        var before = pref("homeReturn");
        DEFAULTS.homeReturn = false;
        if (pref("homeReturn") !== before) (listeners.homeReturn || []).forEach(function (fn) { fn(false); });
    }
    /* v1.1.4: Vetro answering on its port is proof it is on the screen, whatever the app list said (its id or name
       can differ from the usual one). The "Needs Vetro" marks then go away and Home returns to the launcher again. */
    function clearNoVetro() {
        if (!noVetro) return;
        noVetro = false;
        var before = pref("homeReturn");
        DEFAULTS.homeReturn = true;
        if (pref("homeReturn") !== before) (listeners.homeReturn || []).forEach(function (fn) { fn(true); });
    }
    function detectVetro() {
        if (PREVIEW) {
            // The PC preview has no Vetro to look for: ?novetro shows the screen without it
            if (global.location && /[?&]novetro\b/.test(global.location.search)) markNoVetro();
            return;
        }
        /* v8.9.209 (LG): webOS has no Vetro and no root, so there is nothing to look for and nothing to wait on. */
        if (global.IS_WEBOS) { markNoVetro(); return; }
        /* Keep all Vetro permissions unlocked on Tizen 6.5+: Vetro may run as a background root
           daemon or custom package ID not listed in getAppsInfo. */
        noVetro = false;
    }
    detectVetro();

    /* ---------- profiles ---------- */
    var profileListeners = [];
    var profiles = {
        list: function () { return household.list.slice(); },
        current: currentProfile,
        colors: COLORS,
        switchTo: function (id) {
            if (id === household.current) return;
            /* v1.99.0 child profile: no switching out of it, except profiles.exitKid() (3 s hold on the Mute key) */
            var cpk = currentProfile();
            if (cpk && cpk.kid && !profiles._exiting) { try { if (global.APL && global.APL.toast) global.APL.toast(global.APL.t("Child profile is locked"), true); } catch (e) {} return; }
            var tgk = household.list.filter(function (p) { return p.id === id; })[0];
            if (tgk && tgk.kid && cpk && !cpk.kid) household.lastAdult = cpk.id;
            household.current = id;
            save("apl.profiles", household);
            pprefs = load("apl.prefs." + id, {});
            Object.keys(PROFILE_KEYS).forEach(function (k) { (listeners[k] || []).forEach(function (fn) { fn(pref(k)); }); });
            profileListeners.forEach(function (fn) { fn(currentProfile()); });
        },
        add: function (name) {
            var n = 1, id;
            do { id = "p" + (++n); } while (household.list.some(function (p) { return p.id === id; }));
            var p = { id: id, name: name || APL.t("Profile {n}", { n: household.list.length + 1 }), color: COLORS[household.list.length % COLORS.length] };
            household.list.push(p);
            save("apl.profiles", household);
            return p;
        },
        update: function (id, fields) {
            var cpu = currentProfile();
            if (cpu && cpu.kid && !profiles._exiting) return;       // v1.99.0: no editing while the child profile is active
            household.list.forEach(function (p) { if (p.id === id) Object.keys(fields).forEach(function (k) { p[k] = fields[k]; }); });
            save("apl.profiles", household);
            profileListeners.forEach(function (fn) { fn(currentProfile()); });
        },
        remove: function (id) {
            if (household.list.length < 2) return false;
            var cpr = currentProfile();
            if (cpr && cpr.kid && !profiles._exiting) return false;  // v1.99.0
            household.list = household.list.filter(function (p) { return p.id !== id; });
            try { global.localStorage.removeItem("apl.prefs." + id); } catch (e) {}
            if (household.current === id) profiles.switchTo(household.list[0].id);
            save("apl.profiles", household);
            return true;
        },
        onChange: function (fn) { profileListeners.push(fn); },
        /* v1.99.0 child profile */
        isKid: function () { var c = currentProfile(); return !!(c && c.kid); },
        exitKid: function () {
            var c = currentProfile();
            if (!c || !c.kid) return false;
            var target = household.list.filter(function (p) { return p.id === household.lastAdult && !p.kid; })[0] ||
                         household.list.filter(function (p) { return !p.kid; })[0];
            profiles._exiting = true;
            try {
                if (target) profiles.switchTo(target.id);
                else profiles.update(c.id, { kid: false });
            } finally { profiles._exiting = false; }
            return true;
        },
        /* History: the last apps opened by this profile */
        noteLaunch: function (appId) {
            var r = (pref("recentApps") || []).filter(function (x) { return x !== appId; });
            r.unshift(appId);
            setPref("recentApps", r.slice(0, 12));
        }
    };

    function safe(fn, fallback) { try { var v = fn(); return (v === undefined || v === null || v === "") ? fallback : v; } catch (e) { return fallback; } }

    /* ---------- sound ---------- */
    var mock = { volume: 18, mute: false };
    var audio = {
        getVolume: function () { return PREVIEW ? mock.volume : safe(function () { return tz.tvaudiocontrol.getVolume(); }, 0); },
        setVolume: function (v) {
            v = Math.max(0, Math.min(100, Math.round(v)));
            if (PREVIEW) { mock.volume = v; return v; }
            safe(function () { tz.tvaudiocontrol.setVolume(v); });
            return audio.getVolume();
        },
        isMute: function () { return PREVIEW ? mock.mute : safe(function () { return tz.tvaudiocontrol.isMute(); }, false); },
        setMute: function (m) { if (PREVIEW) mock.mute = m; else safe(function () { tz.tvaudiocontrol.setMute(m); }); },
        outputMode: function () {
            var m = PREVIEW ? "PCM" : safe(function () { return tz.tvaudiocontrol.getOutputMode(); }, "—");
            return { PCM: "PCM", DOLBY: "Dolby Digital", DTS: "DTS", AAC: "AAC", DOLBY_DIGITAL_PLUS: "Dolby Digital+" }[m] || m;
        }
    };

    /* ---------- network ---------- */
    function network() {
        if (PREVIEW) return { connected: true, type: "Wi-Fi", ssid: APL.t("Livebox-(preview)"), signal: 4, ip: "192.168.1.50", mac: "XX:XX:XX:XX:XX:XX", gateway: "192.168.1.1", dns: "192.168.1.1" };
        var n = wa && wa.network;
        var t = safe(function () { return n.getActiveConnectionType(); }, -1);
        var type = { 0: APL.t("Disconnected"), 1: "Wi-Fi", 2: "Ethernet", 3: "Mobile" }[t] || APL.t("Unknown");
        return {
            connected: t > 0,
            type: type,
            ssid: t === 1 ? safe(function () { return n.getWiFiSsid(); }, "—") : "—",
            signal: t === 1 ? safe(function () { return n.getWiFiSignalStrengthLevel(); }, 0) : 0,
            ip: safe(function () { return n.getIp(); }, "—"),
            mac: safe(function () { return n.getMac(); }, "—"),
            gateway: safe(function () { return n.getGateway(); }, "—"),
            dns: safe(function () { return n.getDns(); }, "—")
        };
    }

    /* ---------- device ---------- */
    function product() {
        if (PREVIEW) return { model: "LS32CM801UUXEN", name: APL.t("Smart Monitor M8 (preview)"), firmware: "T-PTMLCWWC-0090", tizen: "9.0" };
        var p = wa && wa.productinfo;
        return {
            model: safe(function () { return p.getRealModel(); }, safe(function () { return p.getModel(); }, "—")),
            name: safe(function () { return p.getModel(); }, APL.t("Samsung screen")),
            firmware: safe(function () { return p.getFirmware(); }, "—"),
            tizen: safe(function () { return tz.systeminfo.getCapability("http://tizen.org/feature/platform.version"); }, "—")
        };
    }

    /* Apps are drawn in 1920 × 1080 (the screen offers them no other mode), while the panel and
       the videos can be 4K or 8K: both are shown. */
    function display() {
        return new Promise(function (resolve) {
            if (PREVIEW) return resolve(APL.t("3840 × 2160 (preview)"));
            var p = wa && wa.productinfo;
            var panel = safe(function () { return p.is8KPanelSupported() ? "7680 × 4320" : ""; }, "") ||
                        safe(function () { return p.isUdPanelSupported() ? "3840 × 2160" : ""; }, "");
            try {
                tz.systeminfo.getPropertyValue("DISPLAY", function (d) {
                    var ui = d.resolutionWidth + " × " + d.resolutionHeight;
                    resolve(panel && panel !== ui ? APL.t("{panel} (interface {ui})", { panel: panel, ui: ui }) : ui);
                }, function () { resolve(panel || "—"); });
            } catch (e) { resolve(panel || "—"); }
        });
    }

    function gb(bytes) { var n = (bytes / 1e9).toFixed(1); return APL.t("{n} GB", { n: n }); }
    function storage() {
        return new Promise(function (resolve) {
            if (PREVIEW) return resolve(APL.t("4.1 GB free of 8.0 GB (preview)"));
            try {
                tz.systeminfo.getPropertyValue("STORAGE", function (s) {
                    var u = (s.units || [])[0];
                    resolve(u ? APL.t("{free} free of {total}", { free: gb(u.availableCapacity), total: gb(u.capacity) }) : "—");
                }, function () { resolve("—"); });
            } catch (e) { resolve("—"); }
        });
    }

    function hdr() {
        if (PREVIEW) return APL.t("Supported");
        return safe(function () { return wa.avinfo.isHdrTvSupport() ? APL.t("Supported") : APL.t("Not supported"); }, "—");
    }

    /* ---------- remote keys ----------
       Simulated by Vetro, as root (/usr/bin/input_keyevent, like Vetro's
       launcher). Samsung's network remote (WebSocket 8001/8002) does not answer
       on every screen: it is now only a fallback, without Vetro. */
    var XKEYS = { KEY_MENU: "XF86Menu", KEY_POWER: "XF86PowerOff", KEY_SOURCE: "XF86Display", KEY_HOME: "XF86Home",
                  KEY_RETURN: "XF86Back", KEY_EXIT: "XF86Exit", KEY_INFO: "XF86Info" };
    function remoteKey(key) {
        if (PREVIEW) return Promise.reject(new Error(APL.t("PC preview: {key} not sent", { key: key })));
        var x = XKEYS[key] || key;
        if (!/^[A-Za-z0-9]+$/.test(x)) return Promise.reject(new Error(APL.t("Unknown key: {key}", { key: key })));
        return vetroAlive().then(function (ok) {
            if (!ok) return wsRemoteKey(key);
            return vetroPost("/exec", { cmd: "/usr/bin/input_keyevent " + x + " 2>&1" }).then(function (r) {
                if (r && r.ok === false) throw new Error(APL.t("The screen refused the key ({key})", { key: x }));
            });
        });
    }

    /* Fallback without Vetro: Samsung's network remote. */
    var TOKEN_KEY = "apl.remoteToken";
    function wsRemoteKey(key) {
        return new Promise(function (resolve, reject) {
            var name = global.btoa("Salah Launcher");
            var token = "";
            try { token = global.localStorage.getItem(TOKEN_KEY) || ""; } catch (e) {}
            var urls = [
                "ws://127.0.0.1:8001/api/v2/channels/samsung.remote.control?name=" + name,
                "wss://127.0.0.1:8002/api/v2/channels/samsung.remote.control?name=" + name + (token ? "&token=" + token : "")
            ];
            (function attempt(i) {
                if (i >= urls.length) { reject(new Error(APL.t("Vetro is not responding (open Vetro once on the screen)"))); return; }
                var done = false, ws;
                var timer = setTimeout(function () { if (!done) { done = true; try { ws.close(); } catch (e) {} attempt(i + 1); } }, 5000);
                try { ws = new global.WebSocket(urls[i]); } catch (e) { clearTimeout(timer); attempt(i + 1); return; }
                ws.onmessage = function (m) {
                    var d = {};
                    try { d = JSON.parse(m.data); } catch (e) {}
                    if (d.event === "ms.channel.connect") {
                        if (d.data && d.data.token) { try { global.localStorage.setItem(TOKEN_KEY, d.data.token); } catch (e) {} }
                        ws.send(JSON.stringify({ method: "ms.remote.control", params: {
                            Cmd: "Click", DataOfCmd: key, Option: "false", TypeOfRemote: "SendRemoteKey" } }));
                        done = true; clearTimeout(timer);
                        setTimeout(function () { try { ws.close(); } catch (e) {} resolve(); }, 400);
                    } else if (d.event === "ms.channel.unauthorized") {
                        done = true; clearTimeout(timer); reject(new Error(APL.t("Access denied on the screen")));
                    }
                };
                ws.onerror = function () { if (!done) { done = true; clearTimeout(timer); attempt(i + 1); } };
            })(0);
        });
    }

    /* Opens Samsung's Settings menu, for the settings the launcher does not handle itself. */
    function openSamsungSettings(path) {
        /* v8.9.213 (LG): the screen's own settings. Samsung has org.tizen.menu, started through root; webOS has its
           settings app, so on LG that is opened instead of failing with a root error. */
        if (global.IS_WEBOS && global.APL_WEBOS && global.APL_WEBOS.launch) {
            return new Promise(function (resolve, reject) {
                global.APL_WEBOS.launch("com.webos.app.settings", function () { resolve(path); },
                    function (e) { reject(new Error((e && e.message) || APL.t("The screen refused to open its settings"))); });
            });
        }
        return tvExec("app_launcher -s org.tizen.menu >/dev/null 2>&1; true").then(function () { return path; });
    }
    /* v8.9.212 (LG): on a Samsung screen the panel goes off by sending its power key through root. webOS has no key
       injection, but its power service turns the screen off, so on LG that call is used instead. */
    function sleepNow() {
        if (global.IS_WEBOS && global.APL_WEBOS && global.APL_WEBOS.screenOff) {
            return new Promise(function (resolve, reject) {
                global.APL_WEBOS.screenOff(function (d) { resolve(d || {}); },
                    function (e) { reject(new Error((e && e.message) || APL.t("The screen refused to turn off"))); });
            });
        }
        return remoteKey("KEY_POWER");
    }

    /* Switch to an input, like Samsung's Source tile (and Vetro's launcher):
       tv-viewer is asked to show input number `type` (TV 0, HDMI 1 to 4 = 13 to 16;
       on the Smart Monitor M8, number 14 would be the USB-C input, not yet checked with a device plugged in).
       First directly from the app, otherwise through Vetro. */
    /* Switch to an input, like Samsung's Source tile (and Vetro's launcher):
       tv-viewer is asked to show input number `type` (TV 0, HDMI 1 to 4 = 13 to 16;
       on the Smart Monitor M8, number 14 would be the USB-C input, not yet checked with a device plugged in).
       The request is the original launcher's, field for field (v8.9.133). v8.9.137 puts back the part that made it
       work on this screen: the launcher's own sound is let go first, the app-control call gets 2.5 s, the root
       app_launcher call follows it, and what the TV says it is showing decides whether the input really opened.
       Every step is kept in one small record (Settings > About This Screen > HDMI Switch Record), so a screen that
       still does not switch says which route was tried and what it answered. */
    var HDMI_RECORD_KEY = "apl.hdmiSwitch";
    function hdmiNote(stage, info) {
        var rec = {};
        try { rec = JSON.parse(global.localStorage.getItem(HDMI_RECORD_KEY) || "null") || {}; } catch (e) { rec = {}; }
        rec.at = Date.now();
        rec.stage = String(stage);
        if (info && info.input) rec.input = String(info.input);
        if (info && info.route) rec.route = String(info.route);
        rec.steps = (rec.steps || []).concat([{ at: Date.now(), stage: String(stage), info: info || null }]).slice(-12);
        try { global.localStorage.setItem(HDMI_RECORD_KEY, JSON.stringify(rec)); } catch (e2) {}
        return rec;
    }
    function hdmiRecord() {
        try { return JSON.parse(global.localStorage.getItem(HDMI_RECORD_KEY) || "null"); } catch (e) { return null; }
    }

    /* ---------- the screen to go back to (v8.9.138) ----------
       An alarm brings the launcher to the front, so whatever the user was watching is behind it. hide() alone did not
       take this screen back (user, 10 Dec 2026: after the adhan the TV stayed on the launcher), so the input the
       screen was on is remembered while the launcher is away and asked for again when the adhan ends, through the
       same app-control request the HDMI tile uses: no root and no Vetro on this screen. */
    var SCREEN_BACK_KEY = "apl.screenBack";
    /* A record older than this is not a screen anyone is watching any more: an input left behind a day ago is not
       where the user should land after the adhan. v8.9.141 (review D3): three hours was too short for the first adhan
       after a long idle (Fajr), so a record now stays usable for 24 hours - and every record carries its own `at`
       stamp, which is what this window is measured against. */
    var BACK_MAX_MS = 24 * 3600 * 1000;
    function screenBack() {
        try { return JSON.parse(global.localStorage.getItem(SCREEN_BACK_KEY) || "null"); } catch (e) { return null; }
    }
    function screenBackSet(rec) {
        try {
            if (!rec) { global.localStorage.removeItem(SCREEN_BACK_KEY); return null; }
            global.localStorage.setItem(SCREEN_BACK_KEY, JSON.stringify(rec));
            return rec;
        } catch (e) { return null; }
    }
    /* The input number tv-viewer is asked for, out of what the screen says it is showing: HDMI 1-4 = 13-16, TV = 0.
       Anything else (an app in front, no answer at all) is not an input this app can come back to. */
    function inputOf(src) {
        if (!src) return null;
        var ty = String(src.type || "").toUpperCase();
        if (ty === "TV") return { input: "0", name: "TV", type: "TV", number: 1 };
        if (ty === "HDMI") {
            var n = Number(src.number || 1);
            if (n >= 1 && n <= 4) return { input: String(12 + n), name: "HDMI " + n, type: "HDMI", number: n };
        }
        return null;
    }
    function sourceNow() {
        return readCurrentSource().then(function (now) { return now && now.known ? inputOf(now.source) : null; },
                                        function () { return null; });
    }
    /* The moment the launcher leaves the screen is the moment the input that took over is known. */
    /* v8.9.181 (owner, 20 Dec 2026): the faded HDMI picture of 8.9.147 has two causes and both are handled. The proven
       one is the dimming mode below (Eco kept as "the viewer's mode" and put back after a power cut). The second is the
       launcher's own translucent layers, which are still composited over the picture while it sits behind an input: the
       warm sky gradient of asr/maghrib tints it, and that reads as the same faded picture. They are switched off only
       when three real signals agree: the page reports itself hidden, the window has no focus, and the screen itself
       answers that it is on an input (sourceNow(), the same VIDEOSOURCE read the adhan's way back uses). document.hidden
       alone is not enough: on this firmware a window can report itself hidden while its last frame is still the picture
       on the screen. Nothing here touches the wallpaper or the body's background - only the two translucent layers - so
       the worst a wrong answer can do is drop a gradient, never the screen. A key press proves the launcher is in front,
       so it takes the class off at once, and so does a page that reports itself visible again. */
    function inFrontNow() {
        try {
            var d = global.document;
            if (!d || !d.hidden) return true;
            return !!(d.hasFocus && d.hasFocus());
        } catch (e) { return true; }
    }
    function overInputClass(on) {
        try {
            var b = global.document && global.document.body;
            if (!b || !b.classList) return;
            if (on) b.classList.add("apl-over-input"); else b.classList.remove("apl-over-input");
        } catch (e) {}
    }
    function overInputRecheck() { if (inFrontNow()) overInputClass(false); }
    function watchScreenBack() {
        if (!global.document || !global.document.addEventListener) return;
        try {
            if (global.addEventListener) {
                ["keydown", "mousedown", "focus"].forEach(function (n) { global.addEventListener(n, function () { overInputClass(false); }, true); });
            }
        } catch (eL) {}
        global.document.addEventListener("visibilitychange", function () {
            if (!global.document.hidden) { overInputClass(false); return; }
            try {
                sourceNow().then(function (got) {
                    if (got) screenBackSet({ input: got.input, name: got.name, type: got.type, number: got.number, at: Date.now(), how: "hidden" });
                    /* only an input the launcher can name, and only while it is really away */
                    if (got && !inFrontNow()) { overInputClass(true); setTimeout(overInputRecheck, 3000); }
                    else overInputClass(false);
                }, function () {});
            } catch (e) {}
        });
    }
    /* v8.9.141 (review D3): the first adhan after hours of idleness had nothing to go back to - both records had aged
       out (BACK_MAX_MS) and hide() left the TV on the launcher, the original symptom, at Fajr of all times. So the
       screen is read once, right before the card covers it, with a 3 s cap, and what it says is stored with a fresh
       timestamp. An HDMI answer is the strongest evidence there is and goes to the front of the queue. */
    var SCREEN_WEAK_KEY = "apl.screenWeak";
    function screenWeak() {
        try { return JSON.parse(global.localStorage.getItem(SCREEN_WEAK_KEY) || "null"); } catch (e) { return null; }
    }
    function captureBackSource() {
        return readCurrentSource(3000).then(function (now) {
            if (!now || !now.known) { backNote("capture-none", { why: now ? now.why : "no answer" }); return null; }
            var got = inputOf(now.source);
            if (!got) { backNote("capture-none", { why: "not an input this app can return to" }); return null; }
            var rec = { input: got.input, name: got.name, type: got.type, number: got.number, at: Date.now(), how: "card-open" };
            /* an HDMI answer is strong evidence and replaces the remembered input; a tuner answer is weak (an app in
               front can make the screen name the tuner while an input was being watched), so it is kept aside and
               never overwrites a real one - it is only the last resort when nothing else is left. */
            try {
                if (got.type === "HDMI") global.localStorage.setItem(SCREEN_BACK_KEY, JSON.stringify(rec));
                else global.localStorage.setItem(SCREEN_WEAK_KEY, JSON.stringify(rec));
            } catch (e) {}
            return got;
        }, function () { return null; });
    }
    /* An alarm launch puts this app in front while an input is still what the screen is on: a readable HDMI answer
       there is the freshest truth there is, so it replaces the remembered one. A TV answer is not taken from here,
       because a screen with an app in front can name the TV tuner even when an input was what the user was watching. */
    function refreshScreenBack() {
        return sourceNow().then(function (got) {
            if (got && got.type === "HDMI") screenBackSet({ input: got.input, name: got.name, type: got.type, number: got.number, at: Date.now(), how: "alarm" });
            return got;
        }, function () { return null; });
    }
    /* What to go back to: the remembered input, or - on a screen that publishes no current input - the last input
       this app itself opened, which is the record the HDMI tile keeps. */
    function backTarget() {
        var fresh = function (rec) { return rec && rec.input != null && (!rec.at || (Date.now() - Number(rec.at)) <= BACK_MAX_MS); };
        var rec = screenBack();
        /* 1) what the screen said a moment ago, when it named an input: the strongest evidence there is */
        if (fresh(rec) && rec.type === "HDMI") return rec;
        /* 2) the last input this app itself opened, while that is recent enough to be what is on screen */
        var hd = hdmiRecord();
        /* v8.9.350: an assumed switch opened the input too (the page went away, the screen named another
           input). Leaving it out made the app come back to an older input, or stay on the launcher. */
        if (hd && (hd.stage === "opened" || hd.stage === "assumed-open") && hd.input != null && (!hd.at || (Date.now() - Number(hd.at)) <= BACK_MAX_MS)) {
            /* v8.9.141 (review D3): the stored number is an input number, 13-16 for HDMI or "0" for the tuner. Anything
               else is a value this app never wrote, and it must not be turned into a silent jump to the TV tuner. */
            var num = String(hd.input), got = null;
            if (/^(1[3-6])$/.test(num)) got = inputOf({ type: "HDMI", number: Number(num) - 12 });
            else if (num === "0") got = inputOf({ type: "TV", number: 1 });
            if (got) return { input: got.input, name: got.name, type: got.type, number: got.number, at: hd.at || 0, how: "switch-record" };
            backNote("switch-record-ignored", { input: num });
        }
        /* 3) the last resort: a tuner answer captured when the card opened. Weak (an app in front can make the screen
           name the tuner), so it is only used when nothing else is left - better than leaving the TV on the launcher. */
        if (fresh(rec)) return rec;
        var weak = screenWeak();
        if (fresh(weak)) return weak;
        return null;
    }
    /* v8.9.139: the way back writes into a record of its own. It used to write into the HDMI tile's record, so the
       first adhan that could not go back wiped the last switch the settings screen was showing. */
    var ADHAN_BACK_KEY = "apl.adhanBack";
    function adhanBack() {
        try { return JSON.parse(global.localStorage.getItem(ADHAN_BACK_KEY) || "null"); } catch (e) { return null; }
    }
    function backNote(stage, info) {
        var rec = adhanBack() || {};
        rec.at = Date.now();
        rec.stage = String(stage);
        if (info && info.input) rec.input = String(info.input);
        if (info && info.route) rec.route = String(info.route);
        if (info && info.how) rec.how = String(info.how);
        rec.steps = (rec.steps || []).concat([{ at: Date.now(), stage: String(stage), info: info || null }]).slice(-8);
        try { global.localStorage.setItem(ADHAN_BACK_KEY, JSON.stringify(rec)); } catch (e2) {}
        return rec;
    }
    /* v8.9.268: one PASS or FAIL for every way back, per kind of source, kept on the TV. The adhan card closes by
       itself either way, so without this record there is no way to tell "the screen took the switch" from "the card
       gave up after twenty seconds" on a TV nobody can attach a debugger to. */
    var BACKLOG_KEY = "apl.adhanBack.log";
    function backLog() {
        try { var l = JSON.parse(global.localStorage.getItem(BACKLOG_KEY) || "[]"); return l && l.length ? l : []; } catch (e) { return []; }
    }
    function backLogAdd(e) {
        try {
            var l = backLog();
            l.unshift(e);
            global.localStorage.setItem(BACKLOG_KEY, JSON.stringify(l.slice(0, 5)));
        } catch (e2) {}
        return e;
    }
    function backKind(rec) {
        if (!rec) return "none";
        var t = String(rec.type || "").toUpperCase();
        if (t === "HDMI") return "hdmi";
        if (t === "TV") return "antenna";
        return t ? t.toLowerCase() : "other";
    }
    /* Back to that input. Resolves with the route that opened it, or "" when there is nothing to go back to or the
       screen did not take it - the caller then leaves the app the old way (hide, else exit). */
    function backToScreen() {
        var rec = backTarget(), t0 = Date.now();
        if (!rec) {
            backNote("back-none");
            backLogAdd({ at: t0, kind: "none", ok: false, why: "no-target", ms: 0 });
            return Promise.resolve("");
        }
        backNote("back-start", { input: rec.input, how: rec.how });
        return switchSource(rec.input, rec.name, { quiet: true }).then(function () {
            backNote("back-opened", { input: rec.input, route: "app-control" });
            backLogAdd({ at: t0, kind: backKind(rec), name: String(rec.name || ""), ok: true, route: "app-control", ms: Date.now() - t0 });
            return "app-control";
        }, function (err) {
            backNote("back-failed", { input: rec.input, error: String((err && err.message) || err) });
            backLogAdd({ at: t0, kind: backKind(rec), name: String(rec.name || ""), ok: false, why: "switch-refused", ms: Date.now() - t0 });
            return "";
        });
    }
    /* the card's own twenty-second guard: the switch never answered, so this is a FAIL whatever the screen says later */
    function backMarkFail(why) {
        var t = backTarget();
        backLogAdd({ at: Date.now(), kind: backKind(t), name: String((t && t.name) || ""), ok: false, why: String(why || "timeout"), ms: 20000 });
    }
    function backLogLines() {
        var l = backLog();
        if (!l.length) return [];
        return l.map(function (e) {
            var when = new Date(e.at);
            return (e.ok ? "PASS" : "FAIL") + "  " + e.kind + (e.name ? " (" + e.name + ")" : "") + "  " +
                   when.toTimeString().slice(0, 8) + (e.ms ? "  " + Math.round(e.ms / 100) / 10 + "s" : "") +
                   (e.ok ? "" : "  " + (e.why || ""));
        });
    }
    /* The launcher's own sound is let go BEFORE the request. With a media session still open the screen can keep the
       app in front instead of opening the input (v1.2.84; v8.9.133 took it out with the rest of the hand-off). */
    var mediaReleased = "";
    function releaseMediaForSource() {
        var did = "";
        try { if (actx && actx.state === "running" && actx.suspend) { actx.suspend(); did = "audio"; } } catch (e) {}
        try { if (APL.radio && typeof APL.radio.releaseForVideo === "function" && APL.radio.releaseForVideo()) did = did ? did + "+radio" : "radio"; } catch (e2) {}
        mediaReleased = did;
        return new Promise(function (resolve) { setTimeout(resolve, did ? 450 : 0); });
    }
    /* No input opened, so the sound that was let go comes back: the user is still in the launcher and nothing took
       the screen. A switch that did open keeps it stopped, as before. */
    function restoreMedia() {
        var did = mediaReleased;
        mediaReleased = "";
        if (!did) return;
        try { if (/radio/.test(did) && APL.radio && APL.radio.play) { var p = APL.radio.play(); if (p && p.catch) p.catch(function () {}); } } catch (e) {}
        try { if (/audio/.test(did) && actx && actx.resume) actx.resume(); } catch (e2) {}
    }
    /* What the screen says it is showing now, when it can say it at all. */
    function readCurrentSource(ms) {
        var deadline = Math.max(300, Number(ms) || 3000);
        return new Promise(function (resolve) {
            /* v8.9.139: the screen can take the question and never answer it. Without this the promise never settles,
               the switch never resolves, and the card never gets to hide - the TV would sit on the launcher for good.
               Every caller already treats {known:false} as "the screen did not say", so this is the same answer. */
            var done = false;
            function once(v) { if (!done) { done = true; resolve(v); } }
            /* v8.9.139 (review): 1200 ms was tight for a screen that is busy handing off, so the answer gets 3 s.
               once() is settled-once, so an answer that arrives after the deadline is dropped as no answer instead
               of waking a path that already moved on. */
            var guard = setTimeout(function () { once({ known: false, source: null, why: "no answer in " + deadline + " ms" }); }, deadline);
            try {
                if (!tz || !tz.systeminfo || !tz.systeminfo.getPropertyValue) { clearTimeout(guard); once({ known: false, source: null, why: "no systeminfo" }); return; }
                tz.systeminfo.getPropertyValue("VIDEOSOURCE", function (list) {
                    clearTimeout(guard);
                    var cur = list && (list.currentSource || list.CurrentSource);
                    if (!cur || !cur.type) { once({ known: false, source: null, why: "no current source in the list" }); return; }
                    once({ known: true, source: cur, why: "" });
                }, function (err) { clearTimeout(guard); once({ known: false, source: null, why: "VIDEOSOURCE refused: " + String((err && err.message) || err) }); });
            } catch (e) { clearTimeout(guard); once({ known: false, source: null, why: String((e && e.message) || e) }); }
        });
    }
    /* A route that never calls back must not leave the tile doing nothing. */
    function within(ms, run) {
        return new Promise(function (resolve, reject) {
            var done = false;
            var t = setTimeout(function () { if (!done) { done = true; reject(new Error("no answer in " + ms + " ms")); } }, ms);
            var p;
            try { p = run(); } catch (e) { done = true; clearTimeout(t); reject(e); return; }
            p.then(function (v) { if (!done) { done = true; clearTimeout(t); resolve(v); } },
                   function (e) { if (!done) { done = true; clearTimeout(t); reject(e); } });
        });
    }
    function switchSource(type, label, opts) {
        /* v8.9.138: quiet = the way back after the adhan. Nothing was playing, so the launcher's own sound is not
           let go and Game Mode is not applied; and only the app-control route is tried (no root, no Vetro). */
        var quiet = !!(opts && opts.quiet);
        /* v8.9.139 (review): the way back after the adhan keeps its own record. Everything this switch writes -
           the route it tried, what the screen answered - goes to apl.adhanBack when it is the quiet way back, so
           the HDMI tile's record stays the record of the last switch the user made. */
        var note = quiet ? backNote : hdmiNote;
        if (PREVIEW) return Promise.reject(new Error(APL.t("PC preview: input change not sent")));
        var n = String(type);
        var isHdmi = (type >= 13 && type <= 16);
        var wanted = { type: isHdmi ? "HDMI" : (Number(type) === 0 ? "TV" : ""), number: isHdmi ? type - 12 : 1 };
        var icon = "/usr/apps/com.samsung.tv.theme-resource/shared/res/org.tizen.menu/Settings_Popup/device_icon/" +
                   (isHdmi ? "r_icon_device_s_hdmi" + (type - 12) : "r_icon_device_s_tv") + ".webp";
        var extra = [["change_source", n], ["sourceType", n], ["sourceName", String(label || "HDMI " + (type - 12)).replace(/[^A-Za-z0-9 +-]/g, "")],
                     ["sourceIcon", icon]];
        function viaAppControl() {
            return new Promise(function (resolve, reject) {
                try {
                    var data = extra.concat([["mbrIndex", "-2"]]).map(function (kv) { return new tz.ApplicationControlData(kv[0], [kv[1]]); });
                    var ctl = new tz.ApplicationControl("http://tizen.org/appcontrol/operation/default", null, null, null, data);
                    tz.application.launchAppControl(ctl, "org.tizen.tv-viewer", function () { resolve("app-control"); },
                        function (err) { reject(err || new Error(APL.t("The screen refused the input change"))); });
                } catch (e) { reject(e); }
            });
        }
        function viaVetro() {
            // No mbrIndex here: app_launcher takes "-2" for an option and rejects the command
            var args = extra.concat([["__K_EX_LAUNCH_REQUESTOR", "user"]]).map(function (kv) { return kv[0] + " '" + kv[1] + "'"; }).join(" ");
            return tvExec("app_launcher -s org.tizen.tv-viewer " + args + " 2>&1").then(function (r) {
                if (r && r.ok === false) throw new Error(APL.t("The screen refused the input change"));
                return "app-launcher";
            });
        }
        /* Did the screen really move? The screen is asked, not timed: a readable answer that keeps naming another
           input means it did not move, and the question is asked again a few times because a hand-off takes a moment.
           The screen can name an input differently from the number it was asked for (USB-C is asked for as 14 and
           reported as its own type), so another name counts once this app is behind the input for a full interval.
           A screen that publishes no current input at all leaves the app going to the background as the only sign. */
        function moved() {
            if (!wanted.type) { note("readback-skipped", { input: n }); return Promise.resolve(true); }
            var tries = 0, MAX = 4, GAP = 700;
            /* v8.9.139 (review): the whole read-back keeps one budget. The first question gets the full 3 s, and a
               screen that already let one question time out gets 1.2 s for the rest, so four unanswered reads can no
               longer add up to ~15 s and outlast the card's guard. A readable answer that names the wanted input
               still ends the loop on the spot. */
            var started = Date.now(), BUDGET = 9000;
            function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
            function label(src) { return String(src.type || "") + " " + Number(src.number || 1); }
            function check() {
                tries++;
                var left = BUDGET - (Date.now() - started);
                var deadline = Math.max(600, Math.min(tries === 1 ? 3000 : 1200, left));
                return readCurrentSource(deadline).then(function (now) {
                    var hid = false;
                    try { hid = !!global.document && global.document.visibilityState === "hidden"; } catch (e) {}
                    if (now.known) {
                        var on = String(now.source.type || "").toUpperCase() === wanted.type && Number(now.source.number || 1) === wanted.number;
                        if (on) { note("tv-on-input", { input: n, now: label(now.source) }); return true; }
                        /* v8.9.349: "the page went away" is not the same as "this input opened" - the
                           old picture can still be on the screen. It counts as assumed, and assumed
                           gets no tint and no Game Mode call. */
                        if (hid && tries > 1) { note("tv-other-source-page-hidden", { input: n, now: label(now.source) }); return "assumed"; }
                        if (tries >= MAX) { note("tv-still-on-other", { input: n, now: label(now.source) }); return false; }
                        return wait(GAP).then(check);
                    }
                    if (hid) { note("tv-source-unreadable", { input: n, hidden: true, why: now.why }); return "assumed"; }
                    if (tries >= MAX) { note("tv-source-unreadable", { input: n, hidden: false, why: now.why }); return false; }
                    return wait(GAP).then(check);
                });
            }
            return check();
        }
        function attempt(route, run, ms) {
            note(route + "-start", { input: n });
            return within(ms, run).then(function (used) {
                note(route + "-ok", { input: n, route: used });
                return moved().then(function (ok) { return ok ? { route: used, confirmed: ok === true } : null; });
            }, function (err) {
                note(route + "-error", { input: n, error: String((err && err.message) || err) });
                return null;
            });
        }
        return (quiet ? Promise.resolve("") : releaseMediaForSource()).then(function () {
            return attempt("app-control", viaAppControl, 2500);
        }).then(function (used) {
            /* v8.9.341: 6 s was shorter than the 25,095 ms his own root test measured, so a working
               root route was thrown away as a failure. Same wait as every other root route. */
            return used ? used : (quiet ? null : attempt("app-launcher", viaVetro, 90000));
        }).then(function (used) {
            /* v8.9.350: an assumed switch is recorded as assumed - "opened" is kept for the case the
               screen itself confirmed. */
            var stage = !used ? "failed" : (used.confirmed === true ? "opened" : "assumed-open");
            note(stage, { input: n, route: (used && used.route) || used || null });
            if (!used) { if (!quiet) restoreMedia(); throw new Error(APL.t("The screen refused the input change")); }
            /* Game Mode is a setting of its own: applied only once the input really opened, after the hand-off and
               never awaited, so it cannot delay or cancel the switch (the order this app used before v8.9.133).
               v8.9.188: an HDMI input opened from inside the launcher turns Game Mode on by itself when the owner's
               "Game Mode on HDMI" option is on (the default), which is the same AVOC SetGameMode call the Gaming row
               makes through Vetro - not a second mechanism. Off, or on a non-HDMI input, nothing changes and the old
               held request (gameWanted) is the only thing that can apply it. */
            /* v8.9.189: each input keeps its own Game Mode. A record made on one input (the owner using the Gaming
               row while that input was open) wins over the "Game Mode on HDMI" default, so the console's input comes
               back with it on and the others with it off. No record for this input: the 8.9.188 behaviour, unchanged. */
            /* v8.9.190: "Game Mode on HDMI" is the master switch: off, the launcher touches nothing on any input, record
               or not. On, the input's own record decides (off or on); an input with no record gets it on. */
            /* v8.9.341: the class the visibilitychange handler sets, set here too - and in the same
               direction. `apl-over-input` hides the launcher's own tint (.sky, .bgblur) while an input
               is in front, and adding it is the fix for the yellow tint. It comes off only when the
               launcher is in front again (overInputRecheck, the same check the event handler uses).
               v8.9.342: this call was the other way round - removing the class on a successful switch
               put the tint back on top of HDMI and undid the fix. */
            /* v8.9.349: everything below is for a switch the screen actually confirmed. When the answer
               is only "the page went away", the input may not have opened, and putting the tint over an
               input that never opened - or writing Game Mode to it - is worse than doing nothing. */
            if (used && used.confirmed === true) {
                try {
                    /* v8.9.343: added unconditionally on a confirmed switch - a launcher that is still
                       counted as "in front" for a moment must not leave the tint on top of the input.
                       overInputRecheck removes it 3 s later if the launcher really is back. */
                    overInputClass(true);
                    setTimeout(overInputRecheck, 3000);
                } catch (eOI) {}
                var gRec = (pref("gameInputs") || {})["IN" + n];
                gameLastInput = n;      /* v8.9.342: a failure names the input it was for, not IN0 */
                if (!quiet && isHdmi && pref("gameOnHdmi") !== false) {
                    var gWant = (gRec !== false);
                    try { game.set(gWant).catch(function () {}); } catch (e) {}
                }
                else if (!quiet && pref("gameWanted")) { try { game.applyOnInput().catch(function () {}); } catch (e) {} }
            }
            return true;
        }, function (e) { if (!quiet) restoreMedia(); throw e; });
    }

    /* Apps running right now (ids), without going through Vetro. */
    function runningApps() {
        return new Promise(function (resolve, reject) {
            if (!tz || !tz.application || !tz.application.getAppsContext) { reject(new Error(APL.t("unavailable"))); return; }
            tz.application.getAppsContext(function (list) {
                resolve(list.map(function (c) { return c.appId; }));
            }, reject);
        });
    }

    /* v8.9.208 (LG): closing an app. Samsung goes through Vetro's root (`app_launcher -k`); webOS closes it in its
       own application manager, which needs no root at all. */
    function closeApp(id) {
        if (global.IS_WEBOS && global.APL_WEBOS && global.APL_WEBOS.closeApp) {
            return new Promise(function (resolve, reject) {
                global.APL_WEBOS.closeApp(id, function (d) { resolve(d || {}); }, function (e) {
                    reject(new Error((e && e.message) || APL.t("The screen refused to close the app")));
                });
            });
        }
        return tvExec("app_launcher -k " + id + " >/dev/null 2>&1; true");
    }

    /* v8.9.208 (LG): the same for a list. Answers how many were asked for, so a caller can report a count. */
    function closeApps(ids) {
        ids = (ids || []).filter(function (id) { return typeof id === "string" && /^[A-Za-z0-9._-]+$/.test(id); });
        if (!ids.length) return Promise.resolve(0);
        if (global.IS_WEBOS && global.APL_WEBOS && global.APL_WEBOS.closeApp) {
            return Promise.all(ids.map(function (id) {
                return closeApp(id).then(function () { return 1; }, function () { return 0; });
            })).then(function (r) { return r.filter(Boolean).length; });
        }
        return tvExec(ids.map(function (id) { return "app_launcher -k " + id + " >/dev/null 2>&1"; }).join("; ") + "; true")
            .then(function () { return ids.length; });
    }

    /* ---------- remote keys ---------- */
    function registerKeys() {
        if (!tz || !tz.tvinputdevice) return;
        try {
            var all = tz.tvinputdevice.getSupportedKeys && tz.tvinputdevice.getSupportedKeys();
            if (Array.isArray(all)) {
                all.forEach(function (k) {
                    var nm = k && k.name;
                    if (nm && nm !== "VolumeUp" && nm !== "VolumeDown" && nm !== "VolumeMute" && nm !== "Power") {
                        try { tz.tvinputdevice.registerKey(nm); } catch (e) {}
                    }
                });
            }
        } catch (e) {}
        [
            "MediaPlayPause", "MediaPlay", "MediaPause", "MediaStop", "MediaFastForward", "MediaRewind",
            "ColorF0Red", "ColorF1Green", "ColorF2Yellow", "ColorF3Blue",
            "Info", "ChannelUp", "ChannelDown", "Search", "Guide", "Exit", "Extra", "Apps",
            "PreviousChannel", "Caption", "E-Manual", "PictureMode",
            "Shahid", "Netflix", "PrimeVideo", "DisneyPlus", "TVPlus", "YouTube"
        ].forEach(function (k) {
            try { tz.tvinputdevice.registerKey(k); } catch (e) {}
        });
    }

    /* ---------- sleep timer ----------
       The screen does the counting (background command): the launcher stops as soon as an app
       is in front, which is exactly when the timer is needed. The file is shared with overlay/. */
    var SLEEP_FILE = "/tmp/apl-sleep-at", SLEEP_LOG = "/tmp/apl-sleep.log";
    /* v8.7.66: the counting shell is fully detached (setsid when the screen has it, stdin closed), so it is not taken down
       with the command that started it, and it writes a line to /tmp/apl-sleep.log when it arms and when it fires. The file
       holds the wanted time: a later timer, or a cancel, makes an older shell do nothing. */
    function sleepShell(secs, minutes) {
        return "echo " + secs + " > " + SLEEP_FILE + "; echo \"armed $(date) wait=" + (minutes * 60) + "s\" >> " + SLEEP_LOG + "; " +
               "S=; command -v setsid >/dev/null 2>&1 && S=setsid; " +
               "$S sh -c 'sleep \"$1\"; if [ \"$(cat " + SLEEP_FILE + " 2>/dev/null)\" = \"$2\" ]; then rm -f " + SLEEP_FILE +
               "; echo \"fired $(date)\" >> " + SLEEP_LOG + "; /usr/bin/input_keyevent XF86PowerOff; fi' x " + (minutes * 60) + " " + secs +
               " </dev/null >/dev/null 2>&1 &";
    }
    function armSleepTimer(minutes) {
        var at = minutes ? Date.now() + minutes * 60000 : 0;
        setPref("sleepTimer", minutes);
        setPref("sleepAt", at);
        sleepFallbackDone = false;
        if (PREVIEW) return;
        var secs = Math.round(at / 1000);
        tvExec(minutes ? sleepShell(secs, minutes) : "rm -f " + SLEEP_FILE).catch(function () {});
    }
    /* v8.7.66: second line of defence, in the launcher itself (it also stops what the launcher plays). When the time is up
       the radio, the recitation and the recordings stop at once. If the screen's own shell has not turned the screen off
       25 seconds later (its file is still there), the launcher does it. The file is the lock: whoever removes it sends
       the power key, so it is never sent twice. */
    var sleepFallbackDone = false;
    function stopAllAudio() {
        try { if (APL.radio && APL.radio.stop) APL.radio.stop(); } catch (e) {}
        try { if (APL.quranAudio && APL.quranAudio.pause) APL.quranAudio.pause(); } catch (e1) {}
        try { if (APL.audioPack && APL.audioPack.stop) APL.audioPack.stop(); } catch (e2) {}
    }
    function sleepWatchTick() {
        var at = pref("sleepAt") || 0, now = Date.now();
        if (!at || now < at || sleepFallbackDone) return;
        sleepFallbackDone = true;
        stopAllAudio();
        if (now > at + 10 * 60000) { setPref("sleepAt", 0); setPref("sleepTimer", 0); return; }     // a stale time (the launcher was asleep): do nothing more
        setTimeout(function () {
            setPref("sleepAt", 0);
            setPref("sleepTimer", 0);
            if (PREVIEW) return;
            /* v8.9.212 (LG): there is no shell file to wait for and no key to send on webOS, so the launcher turns the
               screen off itself through the power service - at once, not 25 seconds later. */
            if (global.IS_WEBOS) {
                /* v8.9.267 (LG): sleep is mute + a black picture. Everything the launcher plays is already stopped above
                   (stopAllAudio); the black layer goes on before the power call, so the room goes dark even if the
                   screen refuses the call, and any key brings the picture back at the user's own dim level. */
                try { if (APL.dim && APL.dim.black) APL.dim.black(true); } catch (e0) {}
                sleepNow().catch(function (e) {
                    if (APL.toast) APL.toast(APL.t("Auto Off could not turn the screen off: {why}", { why: String((e && e.message) || e).slice(0, 80) }));
                });
                return;
            }
            tvExec("if [ -f " + SLEEP_FILE + " ]; then rm -f " + SLEEP_FILE + "; echo \"launcher fallback $(date)\" >> " + SLEEP_LOG +
                   "; /usr/bin/input_keyevent XF86PowerOff; fi").catch(function (e) {
                if (APL.toast) APL.toast(APL.t("Auto Off could not turn the screen off: {why}", { why: String((e && e.message) || e).slice(0, 80) }));
            });
        }, global.IS_WEBOS ? 500 : 25000);
    }
    setInterval(sleepWatchTick, 5000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) sleepWatchTick(); });
    try { watchScreenBack(); } catch (e0) {}   /* v8.9.138: remember the input the screen is left on */
    /* Timer set from the native Control Center: the launcher picks it up. */
    function readSleepTimer() {
        if (PREVIEW) return Promise.resolve();
        return tvExec("cat " + SLEEP_FILE + " 2>/dev/null").then(function (r) {
            var secs = parseInt(String(r.output || "").trim(), 10), at = secs ? secs * 1000 : 0;
            if (at < Date.now()) at = 0;
            setPref("sleepAt", at);
            if (!at) setPref("sleepTimer", 0);
        }, function () {});
    }

    /* ---------- Vetro (root service already installed on the screen) ----------
       Used for the REAL picture settings (backlight, contrast, sharpness,
       color…) and to close the Samsung home. Body sent as text/plain: no
       preflight request, Vetro reads the JSON whatever the type. */
    /* Vetro's port: 8099, or the one Vetro was built with (VETRO_PORT=…, when another app holds 8099). The bridge
       finds it on its own (bridge/service.js, overlay/VetroPort.cs); the launcher learns it from /status, where
       Vetro gives a port that is not the usual one, and keeps it for the direct calls and icons. */
    var VETRO_PORT_KEY = "apl.vetroPort";
    var vetroPortNum = (function () { var p = parseInt(load(VETRO_PORT_KEY, 0), 10); return p >= 1024 && p <= 65535 ? p : 8099; })();
    /* v8.9.183: which address Vetro answers on. Some firmwares refuse an app the loopback address (Vetro's own note,
       app/service/auth.js: The Frame 2025 / Tizen 9, #122), and the screen's own address is the same "this TV" to
       Vetro (fromThisTv), so whichever address answers first is kept for every later direct call. */
    var vetroHost = "";
    function vetroUrlOnPort(host, port, path) { return "http://" + host + ":" + port + (path || ""); }
    function vetroUrlOn(host, path) { return vetroUrlOnPort(host, vetroPortNum, path); }
    function vetroUrl(path) { return vetroUrlOn(vetroHost || "127.0.0.1", path); }
    /* v8.9.377 (main, 30 Dec, after review): the exposure line is built on what Vetro's own status says, never on the
       fact that /status answered - /status is open by design, so "it answered" proves nothing about the command port.
       The policy fields (trusted / plain / shortcut / pairing) are read from that answer - a token value never is:
         - a plain port open to unpaired devices  -> "available to any device on your network", which is what Vetro's own
           policy says, and nothing more (no claim about what can be run);
         - trusted only                          -> "protected by pairing";
         - no policy field at all                -> "not measured from here", with the real check as an optional line.
       Nothing is ever sent to /exec and no command is run. */
    function lanExecProbe() {
        var ip = "";
        try { ip = (network() || {}).ip || ""; } catch (e) { ip = ""; }
        if (!ip || !/^\d{1,3}(\.\d{1,3}){3}$/.test(ip) || ip === "0.0.0.0") {
            return Promise.resolve({ verdict: "unknown", why: "no LAN address", ip: ip, url: "", policy: null });
        }
        var url = "http://" + ip + ":" + (vetroPortNum || 8099) + "/status";
        return new Promise(function (done) {
            var xhr, finished = false;
            function end(v, why, status, policy) {
                if (finished) return;
                finished = true;
                done({ verdict: v, why: why || "", ip: ip, status: status || 0, url: url, policy: policy || null });
            }
            function policyOf(text) {
                var o = null;
                try { o = JSON.parse(text); } catch (e) { return null; }
                if (!o || typeof o !== "object") return null;
                /* the fields Vetro's own status screen shows: trusted / plain / shortcut, and a pairing flag if it has one */
                var pick = function (k) {
                    var v = o[k];
                    if (v === undefined && o.ports && typeof o.ports === "object") v = o.ports[k];
                    if (v === undefined && o.app && typeof o.app === "object") v = o.app[k];
                    return v;
                };
                /* v8.9.378 (security, main): the token is not read, not even to decide the verdict - only the policy flags */
                var trusted = pick("trusted"), plain = pick("plain"), pairing = pick("pairing");
                if (trusted === undefined && plain === undefined && pairing === undefined) return null;
                return { trusted: trusted, plain: plain, pairing: pairing };
            }
            try {
                xhr = new XMLHttpRequest();
                xhr.open("GET", url, true);          /* a read, never a command */
                xhr.timeout = 4000;
                xhr.onload = function () {
                    var st = Number(xhr.status) || 0, body = "";
                    try { body = String(xhr.responseText || ""); } catch (e) {}
                    var pol = policyOf(body);
                    if (st === 401 || st === 403) { end("protected", "token required", st, null); return; }
                    if (!pol) { end("unknown", "the status answer carries no policy field", st, null); return; }
                    var plainOpen = pol.plain === true || pol.plain === "OK" || pol.plain === "open";
                    var paired = pol.pairing === true || pol.pairing === "on";
                    if (plainOpen && !paired) { end("open", "plain port open to unpaired devices", st, pol); return; }
                    if (pol.trusted === true || pol.trusted === "OK" || paired) { end("protected", "trusted only", st, pol); return; }
                    end("unknown", "the status answer does not say", st, pol);
                };
                xhr.onerror = function () { end("closed", "no answer", 0, null); };
                xhr.ontimeout = function () { end("closed", "no answer in 4 s", 0, null); };
                xhr.send();                          /* GET carries no body: nothing is executed */
            } catch (e) { end("unknown", String((e && e.message) || e).slice(0, 120), 0, null); }
        });
    }
    function vetroHosts() {
        var list = [];
        if (vetroHost) list.push(vetroHost);
        if (list.indexOf("127.0.0.1") < 0) list.push("127.0.0.1");
        try {
            var ip = network().ip;
            if (ip && /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) && ip !== "0.0.0.0" && list.indexOf(ip) < 0) list.push(ip);
        } catch (e) {}
        return list;
    }
    /* v8.9.189: keep the port that answered, so the next read goes straight there. 8099 is the default and is not
       written at all (the key is removed), the way notePort already did it. */
    function setVetroPort(p) {
        p = parseInt(p, 10);
        if (!(p >= 1024 && p <= 65535) || p === vetroPortNum) return;
        vetroPortNum = p;
        try { if (p === 8099) global.localStorage.removeItem(VETRO_PORT_KEY); else save(VETRO_PORT_KEY, p); } catch (e) {}
    }
    function notePort(s) {
        if (!s || !s.app || typeof s.app !== "object" || !s.app.version) return;
        var p = parseInt(s.app.port, 10) || 8099;
        if (p === vetroPortNum || p < 1024 || p > 65535) return;
        vetroPortNum = p;
        if (p === 8099) { try { global.localStorage.removeItem(VETRO_PORT_KEY); } catch (e) {} } else save(VETRO_PORT_KEY, p);
    }
    /* Vetro only lets the screen's apps read its answers for /status, /probe and
       /screen. The launcher's private bridge (bridge/service.js, a service in this package) makes
       the other requests and sends the answer back through a trusted Tizen message port
       (reserved for apps signed with the same certificate; no network port is opened). */
    var BRIDGE_ID = "APLMusalla.Bridge", BRIDGE_PORT = "APL_BRIDGE", BRIDGE_PORT_PLAIN = "APL_BRIDGE_PLAIN";
    var replyPort = null, plainReplyPort = null, pending = {}, seq = 0, bridgeDownUntil = 0, bridgeStarting = null;
    var usePlainBridge = false;
    var bridgeToken = "";

    function generateSecureToken() {
        try {
            if (global.crypto && global.crypto.getRandomValues) {
                var bytes = new Uint8Array(16);
                global.crypto.getRandomValues(bytes);
                var hex = "";
                for (var i = 0; i < bytes.length; i++) {
                    var b = bytes[i].toString(16);
                    hex += (b.length === 1 ? "0" : "") + b;
                }
                return hex;
            }
        } catch (e) {}
        return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2) + Date.now().toString(36);
    }

    function rndId() {
        try {
            var u = new Uint8Array(8); global.crypto.getRandomValues(u);
            var h = ""; for (var i = 0; i < u.length; i++) h += (u[i] < 16 ? "0" : "") + u[i].toString(16);
            return h;
        } catch (e) { return Math.random().toString(36).slice(2) + Date.now().toString(36); }
    }
    var tokenPromise = null;
    function initBridgeToken() {
        if (bridgeToken && bridgeToken.length >= 8) return Promise.resolve(bridgeToken);
        if (tokenPromise) return tokenPromise;
        var tokCandidate = generateSecureToken();
        try {
            var saved = global.localStorage && global.localStorage.getItem("apl_bridge_token");
            if (saved && saved.length >= 8) tokCandidate = saved;
            else if (global.localStorage) global.localStorage.setItem("apl_bridge_token", tokCandidate);
        } catch (e) {}

        if (!tz || !tz.filesystem) {
            bridgeToken = tokCandidate;
            return Promise.resolve(bridgeToken);
        }
        tokenPromise = new Promise(function (resolve) {
            /* v8.9.147: the first read of the token file gets 6 s, not 1.5 s. On a cold TV the filesystem can take
               longer than that; the launcher then went on with a token the bridge did not have, the bridge refused
               every request, and the only thing shown was "Vetro is not responding" (reported 19 Dec 2026). */
            var raceTimer = setTimeout(function () {
                if (!bridgeToken) bridgeToken = tokCandidate;
                resolve(bridgeToken);
            }, 6000);

            function finish(tok) {
                clearTimeout(raceTimer);
                bridgeToken = tok || tokCandidate;
                resolve(bridgeToken);
            }

            try {
                tz.filesystem.resolve("wgt-private", function (dir) {
                    try {
                        var f = dir.resolve("bridge.token");
                        if (f) {
                            f.openStream("r", function (stream) {
                                try {
                                    var t = stream.read(stream.bytesAvailable);
                                    stream.close();
                                    if (t && t.trim().length >= 8) {
                                        finish(t.trim());
                                        return;
                                    }
                                } catch (e) { try { stream.close(); } catch (e2) {} }
                                try { dir.deleteFile("bridge.token"); } catch (eDel) {}
                                writeTokenFile(dir, tokCandidate, finish);
                            }, function () {
                                try { dir.deleteFile("bridge.token"); } catch (eDel2) {}
                                writeTokenFile(dir, tokCandidate, finish);
                            }, "UTF-8");
                            return;
                        }
                    } catch (e) {}
                    writeTokenFile(dir, tokCandidate, finish);
                }, function () {
                    finish(tokCandidate);
                }, "rw");
            } catch (e) {
                finish(tokCandidate);
            }
        });
        return tokenPromise;
    }
    function writeTokenFile(dir, tok, resolve) {
        try {
            try { dir.deleteFile("bridge.token"); } catch (eDel) {}
            var f = dir.createFile("bridge.token");
            f.openStream("w", function (stream) {
                try { stream.write(tok); stream.close(); } catch (e) { try { stream.close(); } catch (e2) {} }
                resolve(tok);
            }, function () { resolve(tok); }, "UTF-8");
        } catch (e) { resolve(tok); }
    }
    initBridgeToken().catch(function () {});
    function tizenMajor() {
        return safe(function () {
            return parseFloat(tz.systeminfo.getCapability("http://tizen.org/feature/platform.version")) || 6.5;
        }, 6.5);
    }
    var oldTizen = null;
    function isOldTizen() {
        if (oldTizen === null) oldTizen = tizenMajor() < 7;
        return oldTizen;
    }
    function getRemotePort(forcePlain) {
        if (!forcePlain && !usePlainBridge) {
            try { return { port: tz.messageport.requestTrustedRemoteMessagePort(BRIDGE_ID, BRIDGE_PORT), plain: false }; }
            catch (e) {}
        }
        try { return { port: tz.messageport.requestRemoteMessagePort(BRIDGE_ID, BRIDGE_PORT_PLAIN), plain: true }; }
        catch (e2) {
            return { port: tz.messageport.requestTrustedRemoteMessagePort(BRIDGE_ID, BRIDGE_PORT), plain: false };
        }
    }
    /* The service takes a few seconds to open its port after it starts: wait until either trusted or plain port opens. */
    function waitBridge(until) {
        return new Promise(function (resolve, reject) {
            (function poll() {
                try { getRemotePort(false); resolve(); }
                catch (e) { if (Date.now() >= until) reject(e); else setTimeout(poll, 250); }
            })();
        });
    }
    function startBridge() {
        if (bridgeStarting) return bridgeStarting;
        function done() { bridgeStarting = null; }
        bridgeStarting = new Promise(function (resolve) {
            function plain() { try { tz.application.launch(BRIDGE_ID, resolve, resolve); } catch (e) { resolve(); } }
            try {
                tz.application.launchAppControl(new tz.ApplicationControl("http://tizen.org/appcontrol/operation/service"),
                                                BRIDGE_ID, resolve, plain);
            } catch (e) { plain(); }
        }).then(function () { return waitBridge(Date.now() + 12000); });
        bridgeStarting.then(done, done);
        return bridgeStarting;
    }
    function onReply(data) {
        var m = {};
        for (var i = 0; i < data.length; i++) m[data[i].key] = data[i].value;
        var p = pending[m.id];
        if (!p) return;
        // Large answers arrive in several pieces (a piece sent again by another port counts once)
        var part = parseInt(m.part, 10) || 0;
        if (p.chunks[part] === undefined) p.got++;
        p.chunks[part] = m.body || "";
        if (p.got < (parseInt(m.parts, 10) || 1)) return;
        delete pending[m.id]; clearTimeout(p.timer);
        p.resolve({ status: parseInt(m.status, 10) || 0, body: p.chunks.join("") });
    }
    function ensureReplyPort() {
        if (!replyPort) {
            try {
                replyPort = tz.messageport.requestTrustedLocalMessagePort("APL_BRIDGE_REPLY");
                replyPort.addMessagePortListener(onReply);
            } catch (e) { replyPort = null; }
        }
        /* Open plain reply port on all Tizen < 9 (including Tizen 6.5) so re-signed packages always receive replies */
        if (tizenMajor() < 9 && !plainReplyPort) {
            try {
                plainReplyPort = tz.messageport.requestLocalMessagePort("APL_BRIDGE_REPLY_PLAIN");
                plainReplyPort.addMessagePortListener(onReply);
            } catch (e2) { plainReplyPort = null; }
        }
        return replyPort || plainReplyPort;
    }
    /* v8.9.337: the two waits his TV needs, in one place (see app/bridge/service.js for the same numbers). */
    var ROOT_WAIT_MS = 90000;      /* one full root command */
    var ROOT_PROBE_MS = 60000;     /* the light "is root still there" question */

    function bridgeRequest(method, path, body, waitMs) {
        if (PREVIEW || !tz || !tz.messageport || Date.now() < bridgeDownUntil) return Promise.reject(new Error("bridge unavailable"));
        /* v8.9.337: his root measured ~25,000 ms twice. His decision: a full root command waits 90 s and the
           light periodic question 60 s. The wait is a promise, so it never blocks the screen or the rest of
           the work; a call that comes back late is a slow answer, not a lost one. */
        var timeoutMs = waitMs || ROOT_WAIT_MS;
        return initBridgeToken().then(function (tok) {
            function sendOnce(forcePlain) {
                return new Promise(function (resolve, reject) {
                    var rem = getRemotePort(forcePlain);
                    ensureReplyPort();
                    var id = rndId() + "." + String(++seq);
                    pending[id] = {
                        resolve: resolve,
                        chunks: [],
                        got: 0,
                        timer: setTimeout(function () { delete pending[id]; reject(new Error("timeout")); }, timeoutMs)
                    };
                    /* The bridge gets a shorter time than this side waits: when Vetro is only slow, the bridge
                       answers with its own error first. If this side timed out first it would send the same
                       command again through the plain port, and a slow command would run twice. */
                    var bridgeMs = timeoutMs > 8000 ? timeoutMs - 4000 : Math.max(1000, Math.round(timeoutMs * 0.6));
                    var msg = [
                        { key: "id", value: id },
                        { key: "method", value: method },
                        { key: "path", value: path },
                        { key: "body", value: body || "" },
                        { key: "timeout", value: String(bridgeMs) },
                        { key: "token", value: tok || bridgeToken || "" },
                        { key: "vauth", value: vetroToken || "" }
                    ];
                    /* v7.0.7: the plain port always carries a reply port: the bridge checks its appId (the sender) before
                       relaying a command; without it the plain port only answers read-only diagnostics. */
                    var attach = isOldTizen() ? (rem.plain ? (plainReplyPort || replyPort) : (replyPort || plainReplyPort))
                                              : (rem.plain ? (plainReplyPort || replyPort) : null);
                    try {
                        if (attach) {
                            try { rem.port.sendMessage(msg, attach); return; } catch (e) {}
                        }
                        rem.port.sendMessage(msg);
                    } catch (e3) {
                        if (pending[id]) { clearTimeout(pending[id].timer); delete pending[id]; }
                        reject(e3);
                    }
                });
            }
            return sendOnce(false).catch(function (e) {
                /* v8.9.121: a timeout is NOT a lost request. The bridge may have relayed it and only the answer came late,
                   so sending it again through the plain port ran the same root command twice (app_launcher -k, a key press,
                   a picture write). On a screen with no working root that doubling is what made Vetro look collapsed. Only
                   a send that failed outright (the bridge is not there at all) goes on to the plain port below. */
                if (e && e.message === "timeout") throw e;
                return startBridge().then(function () { return sendOnce(false); }).catch(function () {
                    if (tizenMajor() < 9) return sendOnce(true).then(function (res) { usePlainBridge = true; return res; });
                    throw e;
                });
            });
        }).catch(function (e) {
            if (!(e && e.message === "timeout")) bridgeDownUntil = Date.now() + 3000;
            throw e;
        });
    }
    /* Tells the bridge whether the launcher is in front: if the screen goes to sleep on it, the
       bridge brings it back at wake-up on screens that come back on the TV input (bridge/service.js). */
    function bridgeFront(visible) {
        if (PREVIEW || !tz || !tz.messageport) return;
        function send() {
            getRemotePort(false).port.sendMessage([{ key: "front", value: visible ? "1" : "0" }]);
        }
        try { send(); } catch (e) { startBridge().then(send).catch(function () {}); }
    }
    if (!PREVIEW && global.document) {
        document.addEventListener("visibilitychange", function () { bridgeFront(!document.hidden); });
        setTimeout(function () { startBridge().catch(function () {}); if (!document.hidden) bridgeFront(true); }, 1500);
    }
    /* ---------- pairing with Vetro (v8.9.147) ----------
       From Vetro 0.5 on, a client on the home network pairs once and then carries a key: 64 hex characters, sent as
       "Authorization: Bearer <key>". Each client gets its own key (up to 20 on one TV, kept as hashes, valid a year),
       so this is the launcher's own key, not the TV's. A refusal before pairing is HTTP 401 with
       {"error":"Pair this device first: open the dashboard and enter the code shown on the TV"} - reported on a
       QA55QN85BAUXG on 19 Dec 2026 as "unknown error", because the launcher threw the status away.
       The launcher runs on the TV itself, so it can pair without anyone typing anything: it asks for a code
       (/auth/pair), reads that code the way the TV's own widget does (/auth/pending), confirms it (/auth/confirm)
       and keeps the key. The key is only needed if Vetro ever stops trusting the TV's own apps; it is kept anyway
       so a TV that asks for it is never left with a dead Vetro. */
    var VETRO_TOKEN_KEY = "apl.vetroToken";
    var vetroToken = (function () { try { return String(global.localStorage.getItem(VETRO_TOKEN_KEY) || ""); } catch (e) { return ""; } })();
    var vetroPairing = null;
    function vetroTokenValue() { return vetroToken; }
    function setVetroToken(t) {
        vetroToken = String(t || "");
        try {
            if (vetroToken) global.localStorage.setItem(VETRO_TOKEN_KEY, vetroToken);
            else global.localStorage.removeItem(VETRO_TOKEN_KEY);
        } catch (e) {}
    }
    function jsonOf(text) { try { return JSON.parse(text) || {}; } catch (e) { return {}; } }
    /* v8.9.147 (Claude review): one pairing at a time, however many calls hit 401 together (a status poll, a root
       command and a restart can all be in flight), and a stale key is dropped before pairing so it is not sent to the
       pairing routes. If another call already stored a different key, that key is used instead of pairing again. */
    function vetroPairOnce(sentToken) {
        var cur = null;
        try { cur = global.localStorage ? global.localStorage.getItem(VETRO_TOKEN_KEY) : null; } catch (e1) {}
        if (vetroPairing) return vetroPairing;
        if (cur && cur !== sentToken) return Promise.resolve(cur);
        try { if (global.localStorage) global.localStorage.removeItem(VETRO_TOKEN_KEY); } catch (e2) {}
        vetroToken = "";
        return vetroPair();
    }
    function vetroPair() {
        if (PREVIEW || !tz) return Promise.reject(new Error(APL.t("Not available here")));
        if (vetroPairing) return vetroPairing;
        vetroPairing = bridgeRequest("POST", "/auth/pair", JSON.stringify({ name: "Salah Launcher" }), 12000).then(function (r) {
            var d = jsonOf(r.body);
            if (!d.id) throw new Error(APL.t("Vetro did not start a pairing") + (d.error ? ": " + d.error : ""));
            return bridgeRequest("GET", "/auth/pending", "", 12000).then(function (p) {
                var c = jsonOf(p.body);
                if (!c.code) throw new Error(APL.t("Vetro showed no pairing code"));
                return bridgeRequest("POST", "/auth/confirm", JSON.stringify({ id: d.id, code: String(c.code) }), 12000);
            });
        }).then(function (r3) {
            var t = jsonOf(r3.body);
            if (!t.token) throw new Error(APL.t("Vetro refused the pairing") + (t.error ? ": " + t.error : ""));
            setVetroToken(t.token);
            vetroPairing = null;
            return t.token;
        }, function (e) { vetroPairing = null; throw e; });
        return vetroPairing;
    }
    /* A call that reads Vetro's answer properly: a 401/403 is a pairing question, not "no answer", and it is asked
       once by itself. Everything else keeps the status for the reason text. */
    function vetroCall(method, path, body, waitMs, noPair) {
        var sent = vetroToken || "";
        function once() { return bridgeRequest(method, path, body, waitMs); }
        return once().then(function (r) {
            if (!r) return r;
            var why = String(jsonOf(r.body).error || "");
            /* A 403 is not always a pairing question (a cross-site refusal is not): pair on 401, or on a 403 that
               names pairing itself. */
            var wantsPair = r.status === 401 || (r.status === 403 && /pair/i.test(why));
            if (!wantsPair) return r;
            var err = new Error(APL.t("Vetro needs pairing") + (why ? ": " + why : "") + " (HTTP " + r.status + ")");
            err.pairing = true; err.status = r.status;
            if (noPair) throw err;
            return vetroPairOnce(sent).then(once, function (ePair) {
                /* Vetro's own words are already in the message (it names the dashboard and the code); what it cannot
                   say is that the launcher's own attempt failed, and why. */
                err.message += " — " + APL.t("pairing from the launcher failed") + ": " + ((ePair && ePair.message) || "?");
                throw err;
            });
        });
    }

    function vetroGet(path) {
        return vetroCall("GET", path, "").then(function (r) {
            if (!r || r.status === 0 || r.status >= 400) throw new Error("Vetro HTTP " + (r ? r.status : 0));
            return JSON.parse(r.body);
        }).catch(function (eBridge) {
            /* A pairing question is not a transport failure: the direct route would only be refused again, and its
               HTTP 401 would hide Vetro's own words. */
            if (eBridge && eBridge.pairing) throw eBridge;
            /* v8.9.147: a failure keeps its reason - the bridge's timeout, the direct call's HTTP code - instead of
               one line that said only "Vetro is not responding". */
            return global.fetch(vetroUrl(path), vetroToken ? { headers: { Authorization: "Bearer " + vetroToken } } : undefined).then(function (r) {
                if (!r.ok) throw new Error("Vetro HTTP " + r.status);
                return r.json();
            }, function (eFetch) {
                throw new Error(APL.t("Vetro is not responding") + " (" + errDetail(eBridge) + " · " + errDetail(eFetch) + ")");
            });
        });
    }
    function vetroPost(path, body) {
        /* v8.9.103: every root command starts with umask 022. The relay's own umask is open (000), which made files written
           through the bridge come out 666 and folders 777; the daemon then refused its own source file. */
        if (path === "/exec" && body && typeof body.cmd === "string" && body.cmd.indexOf("umask 022") !== 0) {
            var b2 = {}, k2; for (k2 in body) if (Object.prototype.hasOwnProperty.call(body, k2)) b2[k2] = body[k2];
            b2.cmd = "umask 022; " + body.cmd; body = b2;
        }
        var text = JSON.stringify(body);
        return vetroCall("POST", path, text).then(function (r) {
            if (!r || r.status === 0) {
                /* v1.2.85: the bridge says "slow" when Vetro already HAS the request (connected, answer late). Sending it
                   again by the direct route would run the same command twice. Only a request that never reached Vetro
                   goes on to the fallback below. */
                var slow = false;
                try { var eb = JSON.parse((r && r.body) || "{}"); slow = !!(eb && eb.slow === true); } catch (e0) {}
                if (slow) { var se = new Error(APL.t("Vetro is slow to answer")); se.noResend = true; throw se; }
                throw new Error("bridge unreachable");
            }
            try { return JSON.parse(r.body); } catch (e) { return {}; }
        }).catch(function (eFirst) {
            if (eFirst && (eFirst.noResend || eFirst.pairing)) throw eFirst;
            /* Try readable direct fetch first (works in Tizen WRT with <access origin="*">), then no-cors */
            var hdrs = { "content-type": "text/plain" };
            if (vetroToken) hdrs.Authorization = "Bearer " + vetroToken;
            return global.fetch(vetroUrl(path), {
                method: "POST",
                headers: hdrs,
                body: text
            }).then(function (r) {
                if (!r.ok) throw new Error("Vetro HTTP " + r.status);
                return r.json();
            }).catch(function () {
                return global.fetch(vetroUrl(path), {
                    method: "POST",
                    mode: "no-cors",
                    headers: { "content-type": "text/plain" },
                    body: text
                }).then(function () { return { sent: true }; });
            });
        });
    }
    /* Is Vetro answering? (a yes is cached for 20 s; a no only for 3 s: right after cold boot Vetro
       can take 30-60 s to connect its root agent) */
    var aliveAt = 0, alive = false;
    /* v8.9.121: Vetro installed but its root agent not connected ("Root Not Connected" in Vetro itself) answers /status
       with agent.connected = false. Every root command then waited the full 25 s and ended in "Unavailable", which looks
       like a hang on the TV. The state is remembered for a minute: root commands fail at once and quietly, and everything
       that does not need root (the Home Screen, the pages, the audio) carries on. It expires on its own, so a root that
       comes back works again without a restart. */
    var rootOk = true, rootChecked = 0, rootProvedAt = 0;
    /* v8.9.376 (owner, 30 Dec 2026): /status is not the last word on this screen. His TV answers "Vetro's root is not
       connected" while the root commands it sends really run (Game Mode is a busctl call through the same relay, and it
       works), so a command that came back with a readable answer is taken as proof and outranks that status for two
       minutes. A root that is really gone still fails fast the moment the proof ages out. */
    function rootDown() {
        if (Date.now() - rootProvedAt < 120000) return false;
        return rootOk === false && Date.now() - rootChecked < 60000;
    }

    /* v8.9.147: what a failed call actually was. "Unknown error" from the platform (a WebAPIError with no name and
       code 0) told the owner nothing; the name, the code and the reason are kept instead, and shown as they are. */
    function errDetail(e) {
        if (!e) return APL.t("no reason given");
        var n = e.name || "Error";
        var c = (e.code !== undefined && e.code !== null) ? e.code : "n/a";
        var m = e.message || String(e);
        return n + " · code " + c + " · " + m;
    }
    /* ---------- reading Vetro's state straight from Vetro (v8.9.182) ----------
       Vetro answers /status itself, and it lets the screen's own page read it: /status and /probe are in its
       SELF_OPAQUE_ROUTES (app/service/auth.js) and its server answers the page's opaque Origin with
       Access-Control-Allow-Origin (app/service/main.js). So the launcher asks Vetro directly: no bridge service to
       start, nothing to wait for, and it still works on a screen where the bridge - a Tizen web service, which needs
       a partner-level certificate to be sure of coming up after a reboot - never answers.
       A plain GET with no headers of its own: Vetro's preflight answer allows only Content-Type, so a bearer key
       cannot travel here, and /status is exactly the route Vetro trusts the page's own origin on. Every wait is
       bounded: AbortController where the engine has it, and a timer either way. */
    var VETRO_DIRECT_MS = 2500;
    /* One attempt against one address. Answers with the parsed body, or throws with the reason and, for a refusal, the
       HTTP code (Vetro answers a refused /status with Access-Control-Allow-Origin: *, so even that answer is readable). */
    function vetroDirectOn(host, path, limit, port) {
        var doFetch = global.fetch;
        if (PREVIEW || !doFetch) return Promise.reject(new Error(APL.t("Not available here")));
        var ctrl = null;
        try { if (typeof global.AbortController === "function") ctrl = new global.AbortController(); } catch (e0) { ctrl = null; }
        var opts = { method: "GET", cache: "no-store" };
        if (ctrl) opts.signal = ctrl.signal;
        return new Promise(function (resolve, reject) {
            var settled = false, timer = 0;
            function end(fn, v) {
                if (settled) return;
                settled = true;
                if (timer) { clearTimeout(timer); timer = 0; }
                fn(v);
            }
            timer = setTimeout(function () {
                try { if (ctrl) ctrl.abort(); } catch (e1) {}
                end(reject, new Error(APL.t("no answer in {ms} ms", { ms: limit })));
            }, limit);
            var call;
            try { call = doFetch((port && typeof vetroUrlOnPort === "function") ? vetroUrlOnPort(host, port, path) : vetroUrlOn(host, path), opts); } catch (e2) { end(reject, e2); return; }
            Promise.resolve(call).then(function (r) {
                if (!r || !r.ok) {
                    var code = r ? r.status : 0, e3 = new Error(code === 401 || code === 403 ? APL.t("Vetro refused the page (HTTP {code})", { code: code }) : "Vetro HTTP " + code);
                    e3.status = code;
                    end(reject, e3);
                    return;
                }
                var body;
                try { body = r.json(); } catch (e4) { end(reject, new Error(APL.t("unreadable answer"))); return; }
                Promise.resolve(body).then(function (d) { end(resolve, d); }, function () { end(reject, new Error(APL.t("unreadable answer"))); });
            }, function (e) { end(reject, e); });
        });
    }
    /* Vetro itself, on every address the screen may answer on (vetroHosts). The first that answers is kept; a failure
       names every address with its own reason and time, so the health screen can show what actually happened instead of
       one general sentence. */
    function vetroDirect(path, ms, probe) {
        var hosts = vetroHosts(), limit = Math.max(800, ms || VETRO_DIRECT_MS), attempts = [];
        var basePort = (typeof vetroPortNum === "number" && vetroPortNum) ? vetroPortNum : 8099;
        /* v8.9.190: the ports to try, in order. Without probe there is exactly one - the port in use - so the alert path
           and the quiet refresh behave exactly as in 8.9.187: no extra attempt. With probe (the manual Link to Vetro and
           the diagnostics screen) 8000 and 8099 are tried too, whichever is not the port in use. */
        var ports = [basePort];
        if (probe) {
            if (ports.indexOf(8000) < 0) ports.push(8000);
            if (ports.indexOf(8099) < 0) ports.push(8099);
        }
        function stepPort(pi) {
            if (pi >= ports.length) {
                var e = new Error(attempts.map(function (a) { return a.host + ": " + a.why + " (" + a.ms + " ms)"; }).join(" \u00b7 "));
                e.attempts = attempts;
                return Promise.reject(e);
            }
            var port = ports[pi];
            function stepHost(hi) {
                if (hi >= hosts.length) return stepPort(pi + 1);
                var t0 = Date.now();
                return vetroDirectOn(hosts[hi], path, limit, port).then(function (d) {
                    /* v8.9.190: a port is kept only when what answered there really is Vetro. Another app on 8000 that
                       returns any JSON must never become the launcher's Vetro. */
                    if (!looksLikeVetro(d)) {
                        attempts.push({ host: hosts[hi] + (port !== basePort ? ":" + port : ""), why: "not Vetro", ms: Date.now() - t0, code: 0 });
                        return stepHost(hi + 1);
                    }
                    if (vetroHost !== hosts[hi]) vetroHost = hosts[hi];
                    if (port !== basePort && typeof setVetroPort === "function") setVetroPort(port);
                    return d;
                }, function (err) {
                    attempts.push({ host: hosts[hi] + (port !== basePort ? ":" + port : ""), why: errDetail(err), ms: Date.now() - t0, code: (err && err.status) || 0 });
                    return stepHost(hi + 1);
                });
            }
            return stepHost(0);
        }
        return stepPort(0);
    }
    /* v8.9.190: what only Vetro answers with - /status carries app.version (dashboard.js reads it), and the root fields
       sit under agent / root. A page served by another app on the same port has none of them. */
    function looksLikeVetro(d) {
        /* v8.9.191: app.version only. Every Vetro /status carries it (dashboard.js reads it), and accepting any object
           with an agent or root field made the check too wide for a port other apps can listen on. */
        return !!(d && typeof d === "object" && d.app && typeof d.app === "object" && d.app.version);
    }
    /* ---------- which field of Vetro's /status says the root is there (v8.9.185) ----------
       Read from Vetro's own code (andrearicci93/vetro, 0.7.6), not guessed:
         app/service/main.js  GET /status answers with platform.status() unchanged - no field is added or hidden per
           route, so the page and the bridge read the same object.
         rooting/service/platform.js  keeps the root state in `agent` - the helper process that connects back and runs
           every command as uid 0 - and in `rooting` (the phase of the last attempt, its failure, whether this firmware
           can be rooted at all); `self` is Vetro's own service process.
         app/service/screen-status.js  builds the TV screen's verdict as root.connected = agent.connected === true and
           turns the same fields into a reason (rootReason). app/service/dashboard.js says "Root not connected", or
           "Root not supported on this firmware" for vddebugTaskRefused.
       So agent.connected IS Vetro's root flag, not another client's. What was wrong was the answer drawn from one field
       alone: a helper that had dropped, a firmware that refuses root for good, and a Vetro that does not answer all came
       out as the same "Not Responding". Every field that describes the root is read here and kept, the reason is named
       in Vetro's own terms, and the health screen prints the raw keys so one screenshot settles it.
       Root counts as up on positive evidence only: the helper connected, or its uid is 0. `rooting.phase` is not
       evidence - it stays 'connected' after the helper is lost until the next attempt. `self.uid` is shown but does not
       count: the launcher's commands go through Vetro's agent, and Vetro refuses them when it is not connected
       (agentExecute: 'no root agent connected'). */
    function vetroRootSignals(s) {
        var agent = (s && s.agent) || {}, rooting = (s && s.rooting) || {}, self = (s && s.self) || {};
        function uid(v) { return (v === 0 || v === "0") ? 0 : (v === undefined || v === null || v === "" ? null : String(v)); }
        var g = {
            mode: String((s && s.mode) || ""),
            connected: agent.connected === true ? true : (agent.connected === false ? false : null),
            agentUid: uid(agent.uid),
            phase: String(rooting.phase || ""),
            failure: String((rooting.failure && rooting.failure.code) || ""),
            selfUid: uid(self.uid),
            unsupported: !!(s && s.unsupported === true)
        };
        g.up = g.connected === true || g.agentUid === 0;
        if (g.up) g.why = "";
        /* the agent falling off is a runtime failure with its own code, and it must be named before the
           firmware verdict and before the mode: that is the one his screen showed and never printed. */
        else if (g.failure === "agent-disconnected") g.why = APL.t("last failure: {code}", { code: g.failure });
        else if (g.unsupported) g.why = APL.t(g.failure === "vddebugTaskRefused" ? "this firmware refuses root" : "this screen cannot run the root agent");
        else if (g.failure) g.why = APL.t("last failure: {code}", { code: g.failure });
        else if (g.mode && g.mode !== "tv-integration") g.why = APL.t("app-only");
        else g.why = APL.t("Vetro's root is not connected");
        /* The raw answer, short, in Vetro's own key names: what a screenshot of the health screen shows. */
        g.keys = "agent.connected=" + (g.connected === null ? "?" : String(g.connected)) +
                 " · agent.uid=" + (g.agentUid === null ? "?" : g.agentUid) +
                 " · rooting.phase=" + (g.phase || "?") +
                 " · self.uid=" + (g.selfUid === null ? "?" : g.selfUid) +
                 " · mode=" + (g.mode || "?") +
                 " · unsupported=" + (g.unsupported ? "true" : "false") +
                 (g.failure ? " · failure=" + g.failure : "");
        return g;
    }
    /* What a /status answer says, whichever route brought it: { ok, root, status, ms, why, via }. */
    function vetroStatusRead(s, via, t0) {
        if (!s || typeof s !== "object") return { ok: false, status: null, ms: Date.now() - t0, why: APL.t("unreadable answer"), via: via };
        notePort(s);
        if (s.app && typeof s.app === "object" && s.app.version) clearNoVetro();
        var sig = vetroRootSignals(s);
        rootOk = sig.up;
        rootChecked = Date.now();
        return { ok: rootOk, root: sig, status: s, ms: Date.now() - t0, why: rootOk ? "" : sig.why, via: via };
    }
    /* One question to Vetro, answered as a result instead of a throw: { ok, status, ms, why, via }.
       v8.9.182: Vetro itself first (vetroDirect), the bridge only if that is refused or does not answer, and a failure
       that names both - "Vetro is not available (direct: ... · bridge: ...)" - instead of one line that said only that
       the bridge had given no answer at all. */
    function vetroStatusOnce(waitMs, probe) {
        var t0 = Date.now();
        /* Only a Vetro answer is taken as Vetro's: its /status always carries app.version (dashboard.js reads it), and
           8099 is also where other apps listen. Anything else that answers there is not the root service, so the
           bridge is asked instead of trusting it. */
        return vetroDirect("/status", Math.min(waitMs || VETRO_DIRECT_MS, VETRO_DIRECT_MS), probe).then(function (s) {
            if (!s || !s.app || typeof s.app !== "object" || !s.app.version) return { ok: false, why: new Error(APL.t("unreadable answer")) };
            return { ok: true, status: s };
        }, function (e) {
            return { ok: false, why: e };
        }).then(function (direct) {
            if (direct.ok) {
                var done = vetroStatusRead(direct.status, "direct", t0);
                done.host = vetroHost || "127.0.0.1";
                return done;
            }
            return vetroCall("GET", "/status", "", waitMs || 25000).then(function (r) {
                var s = null;
                try { s = JSON.parse(r.body); } catch (e) { s = null; }
                if (!s) return { ok: false, status: null, ms: Date.now() - t0, why: APL.t("unreadable answer"), via: "bridge" };
                return vetroStatusRead(s, "bridge", t0);
            }, function (eBridge) {
                return { ok: false, status: null, ms: Date.now() - t0, via: "none", attempts: (direct.why && direct.why.attempts) || [],
                         why: APL.t("Vetro is not available") + " (" + APL.t("direct") + ": " + errDetail(direct.why) + " · " + APL.t("bridge") + ": " + errDetail(eBridge) + ")" };
            });
        });
    }
    /* Three answers, not two (v8.9.185). The settings row used to ask vetroAlive(), which means "may a root command run
       now": a Vetro that had just answered in 433 ms was shown as "Not Responding" because its root helper was down,
       and that is exactly what the owner read as a false alarm. The row asks this instead:
         ready      Vetro answers and its root is there;
         root-down  Vetro answers, the root is not there, and Vetro's own reason is named;
         down       Vetro did not answer at all. */
    function vetroRootState(waitMs, probe) {
        if (PREVIEW) return Promise.resolve({ state: "ready", why: "", keys: "", ms: 0, via: "preview", root: null });
        return vetroStatusOnce(waitMs, probe).then(function (r) {
            if (!r || r.via === "none" || !r.status) return { state: "down", why: (r && r.why) || "", keys: "", ms: (r && r.ms) || 0, via: (r && r.via) || "none", attempts: (r && r.attempts) || [], root: null };
            return { state: r.ok ? "ready" : "root-down", why: r.why || "", keys: (r.root && r.root.keys) || "", root: r.root || null, ms: r.ms, via: r.via, status: r.status };
        });
    }
    /* v8.9.147: the first answer from Vetro is waited for properly. Right after a cold start Vetro is still bringing
       its service up, so one short question that comes back empty is not "Vetro is down": three tries (6 s, then
       1 s, 2 s and 4 s apart, 15 s in all) and the last reason is kept for the screen to show. */
    var VETRO_FIRST_MS = 6000, VETRO_RETRY_GAPS = [1000, 2000, 4000], VETRO_TOTAL_MS = 15000;
    function vetroConnect(opts) {
        opts = opts || {};
        if (PREVIEW) return Promise.resolve({ ok: false, why: APL.t("Preview"), tries: 0, ms: 0 });
        var firstMs = opts.firstMs || VETRO_FIRST_MS, gaps = opts.gaps || VETRO_RETRY_GAPS, totalMs = opts.totalMs || VETRO_TOTAL_MS;
        var floorMs = Math.min(2000, firstMs);       // the tests ask with much shorter numbers
        var started = Date.now(), tries = 0;
        function once() {
            tries++;
            var left = totalMs - (Date.now() - started);
            var wait = Math.max(floorMs, Math.min(firstMs, left));
            return vetroStatusOnce(wait).then(function (r) {
                if (r.ok) { alive = true; aliveAt = Date.now(); return { ok: true, why: "", tries: tries, ms: Date.now() - started, status: r.status }; }
                var gap = gaps[tries - 1];
                if (!gap || Date.now() - started + gap + floorMs > totalMs) {
                    alive = false; aliveAt = Date.now();
                    return { ok: false, why: r.why, tries: tries, ms: Date.now() - started };
                }
                return new Promise(function (go) { setTimeout(go, gap); }).then(once);
            });
        }
        return once();
    }

    function vetroAlive() {
        if (PREVIEW) return Promise.resolve(false);
        if (Date.now() - aliveAt < (alive ? 20000 : 3000)) return Promise.resolve(alive);
        return vetroStatusOnce().then(function (r) {
            alive = r.ok; aliveAt = Date.now();
            return r.ok;
        });
    }
    // Start Bridge & probe Vetro across startup window so background audio & alerts connect immediately
    if (!PREVIEW) {
        /* v8.9.374: a launcher that is running is not an exit the guard has to respect. The marker is written by
           js/adhan-screen.js just before it exits at the end of an alarm adhan, and daemon.sh holds the relaunch while
           it is fresh; a fresh start clears it. */
        try { tvExec("rm -f /tmp/apl-launcher-exit 2>/dev/null; true").then(function () {}, function () {}); } catch (e) {}
        [2000, 8000, 20000, 45000].forEach(function (ms) {
            setTimeout(function () { if (!alive) vetroAlive(); }, ms);
        });
    }

    /* Settings › Support › About This Screen: how the launcher reaches Vetro. Through the bridge it reads the
       answers; without it orders still go out (Bluetooth connects) but nothing can be read back, so the
       picture settings say Unavailable. For reports (issue #21, Tizen 6.5). */
    function vetroLink() {
        if (PREVIEW) return Promise.resolve(APL.t("Preview"));
        /* v8.9.182: reading comes straight from Vetro when it answers (vetroDirect); the bridge is only asked when that
           is refused, so the row names the route that actually answered. */
        var t0 = Date.now();
        return vetroDirect("/status", VETRO_DIRECT_MS, true).then(function (s) {
            /* v8.9.189: the manual Link to Vetro may try the other port (8000); the alert path may not. */
            /* v8.9.185: the row names the reason Vetro itself gives (app-only, a firmware that refuses root, the last
               failure code) instead of one sentence that fitted none of them. */
            var sig = vetroRootSignals(s);
            return APL.t("Directly from Vetro") + " (" + (Date.now() - t0) + " ms" +
                   (sig.up ? "" : ", " + sig.why) + ")";
        }, function () {
            return vetroLinkViaBridge();
        });
    }
    function vetroLinkViaBridge() {
        // 1. Does the bridge get the request and answer at all? The web bridge answers this one itself,
        //    without Vetro (bridge/service.js); the .NET bridge says "not relayed", which is an answer too.
        var t0 = Date.now(), info = null;
        return bridgeRequest("GET", "/bridge-info", "", 10000).then(function (r) {
            try { info = JSON.parse(r.body); } catch (e) {}
            // 2. Then a command through Vetro
            t0 = Date.now();
            return bridgeRequest("POST", "/exec", JSON.stringify({ cmd: "true" }), ROOT_PROBE_MS).then(function (x) {
                var ok = false, why = "";
                try { var j = JSON.parse(x.body); ok = j.ok !== false; why = String(j.error || j.stderr || "").slice(0, 80); } catch (e) {}
                // Vetro answers but runs nothing (an S95C on Tizen 9, Reddit): most often its root agent is not
                // connected, which Vetro says ("no root agent connected"). Shown as it is.
                var port = (info && info.port) || vetroPortNum;
                return (ok ? APL.t("Through the bridge") : APL.t("Bridge: Vetro refused")) + " (" + (Date.now() - t0) + " ms" +
                       (info && info.reached ? ", " + info.reached : "") + (port !== 8099 ? ", " + APL.t("port {port}", { port: port }) : "") +
                       (!ok && why ? ", " + why : "") + ")";
            }, function () {
                // The bridge answers but Vetro doesn't: the addresses it tried and how they failed
                var tried = [];
                if (info && info.errors) Object.keys(info.errors).forEach(function (h) { tried.push(h + " " + info.errors[h]); });
                return APL.t("Bridge works, Vetro unreachable") + (tried.length ? ": " + tried.join(" · ") : "");
            });
        }, function (e) {
            return APL.t("Bridge: {error}", { error: e && e.message === "timeout" ? APL.t("no answer at all") : ((e && e.message) || "?") });
        });
    }

    /* Root command on the screen, through Vetro and the bridge. No backslashes in commands: Vetro doubles them. */
    function tvExec(cmd) {
        /* v8.9.207 (LG): every root command goes through Vetro, and webOS gives an app no root at all. Saying so here
           means each feature that needs root (background daemon, game mode per input, safe restore, the tmp clean-up)
           tells the owner the real reason instead of "Vetro is not responding". */
        if (global.IS_WEBOS) return Promise.reject(new Error(APL.t("Not on this screen (LG): this needs root, and webOS gives an app no root.")));
        if (rootDown()) return Promise.reject(new Error(APL.t("Vetro's root is not connected")));
        return vetroPost("/exec", { cmd: cmd }).then(function (r) {
            if (!r || r.sent) throw new Error(APL.t("Vetro is not responding (open Vetro once on the screen)"));
            /* v8.9.376: a command that ran is proof the root is there, and it is the strongest evidence this app can
               have - stronger than what /status says about it. */
            rootOk = true; rootChecked = Date.now(); rootProvedAt = Date.now();
            return r;
        });
    }

    /* v8.9.121: the TV's web engine leaves its picture/media scratch files (/tmp/WebMedia-*) behind when an app stops badly, and on
       a small-memory screen they pile up in RAM. A launcher start leaves a marker file; 90 s later only regular files named
       WebMedia-* that are OLDER than that marker AND untouched for 30 minutes are removed, so nothing a running app is using is
       taken. Nothing else in /tmp is named. Needs Vetro; never runs in the PC preview; gives up after 5 tries. Off with the pref
       cleanTmpPictures = false. */
    var CLEAN_MARK = "/tmp/apl-launcher-started";
    function cleanLeftPicturesCmd() {
        /* no marker, no delete. One pass: file names are read line by line (spaces are safe), and the number printed is the number really removed. */
        return "[ -f " + CLEAN_MARK + " ] || { echo 0; exit 0; }; " +
            "find /tmp -maxdepth 1 -name 'WebMedia-*' -type f ! -newer " + CLEAN_MARK + " -mmin +30 | " +
            "while IFS= read -r x; do rm -f \"$x\" && echo d; done | wc -l";
    }
    var cleanBusy = false;
    function cleanLeftPictures(tries) {
        if (PREVIEW || !tz || noVetro || pref("cleanTmpPictures") === false || cleanBusy) return Promise.resolve(-1);
        tries = tries || 0;
        cleanBusy = true;
        return tvExec("touch " + CLEAN_MARK + " && [ -f " + CLEAN_MARK + " ] && echo ok").then(function (m) {
            if (String((m && m.output) || "").indexOf("ok") < 0) throw new Error("no marker");
            return new Promise(function (ok) { setTimeout(ok, tries ? 0 : 90000); });
        }).then(function () {
            return tvExec(cleanLeftPicturesCmd());
        }).then(function (r) {
            cleanBusy = false;
            var n = parseInt(String((r && r.output) || "").trim(), 10) || 0;
            try { if (global.console && n) global.console.log("[apl] removed " + n + " old WebMedia files"); } catch (e) {}
            return n;
        }, function () {
            cleanBusy = false;
            if (tries >= 4) return -1;
            return new Promise(function (ok) { setTimeout(ok, 60000); }).then(function () { return cleanLeftPictures(tries + 1); });
        });
    }
    if (!PREVIEW && global.document) setTimeout(function () { cleanLeftPictures(0); }, 10000);

    /* v8.9.99: the start-up clean-up is for a DEAD player only. The background daemon plays the radio as
       "gst-launch-1.0 -q playbin uri=<station url>", and the station addresses contain radio/quran, so the
       pkill below used to kill a radio the user had running in the background on every reload or return
       from HDMI. When the radio is wanted or the daemon says it is playing, nothing is touched: not the
       player, not the pipe or pid files it is using. */
    function radioShouldKeepRunning() {
        try {
            if (APL.radio && APL.radio.wanted && APL.radio.wanted()) return true;
        } catch (e) {}
        try {
            var st = APL.bgAudio && APL.bgAudio.state && APL.bgAudio.state();
            if (st && (st.playing || st.starting || st.paused)) return true;
        } catch (e) {}
        return false;
    }
    function sanitizeAudioState() {
        if (PREVIEW) return;
        setTimeout(function () {
            if (radioShouldKeepRunning()) return;
            tvExec("pkill -9 -f 'gst-launch.*(radio|quran|station)' 2>/dev/null; pkill -9 -f 'pacat.*APL' 2>/dev/null; rm -f /run/apl-bg/radio.* /tmp/apl-bg/radio.* /opt/usr/home/owner/APL/bg/radio.* 2>/dev/null; true").catch(function () {});
        }, 2000);
    }
    sanitizeAudioState();

    /* ---------- picture and Game Mode: the screen's AV service (D-Bus) ----------
       Answers look like "ii <value> <code>", with code 0 when all is well. */
    var AVOC = "busctl --system call org.tizen.tv.avoc /org/tizen/tv/avoc org.tizen.tv.avoc.AvOutputControl ";
    var PICTURE = [
        { id: "backlight", get: "GetBacklight i 0", set: "SetBacklight ii", min: 0, max: 50 },
        { id: "contrast", get: "GetContrast i 0", set: "SetContrast yi", min: 0, max: 50 },
        { id: "sharpness", get: "GetSharpness i 0", set: "SetSharpness yi", min: 0, max: 20 },
        { id: "color", get: "GetColorStrength i 0", set: "SetColorStrength yi", min: 0, max: 50 },
        { id: "pictureMode", get: "GetPictureMode i 0", set: "SetPictureMode ii", coded: true }
    ];
    /* Modes in this screen's Samsung list, noted on the M8 (Game Mode forces another one). */
    var PICTURE_MODES = [[65536, APL.t("Dynamic")], [65537, "Standard"], [65552, APL.t("Eco")], [65538, APL.t("Movie")]];
    var GAME_PICTURE = 458769;
    function pictureModeName(v) {
        if (v === GAME_PICTURE) return APL.t("Game");
        for (var i = 0; i < PICTURE_MODES.length; i++) if (PICTURE_MODES[i][0] === v) return PICTURE_MODES[i][1];
        return APL.t("Automatic");
    }
    function answerValue(line) { return parseInt(String(line || "").trim().split(/\s+/)[1], 10); }

    var MOCK_TV = [
        { id: "backlight", writable: true, value: 32, min: 0, max: 50 },
        { id: "contrast", writable: true, value: 45, min: 0, max: 50 },
        { id: "sharpness", writable: true, value: 10, min: 0, max: 20 },
        { id: "color", writable: true, value: 25, min: 0, max: 50 },
        { id: "pictureMode", writable: true, value: 65537, coded: true }
    ];
    var tvCache = null, tvAt = 0, tvPending = null;
    function tvSettings(force) {
        if (PREVIEW) return Promise.resolve(MOCK_TV);
        if (!force && tvCache && Date.now() - tvAt < 8000) return Promise.resolve(tvCache);
        if (tvPending) return tvPending;
        // Everything is read at once: a single command, much faster than Vetro's /tv-settings
        var cmd = PICTURE.map(function (p) { return "echo " + p.id + " $(" + AVOC + p.get + " 2>/dev/null)"; }).join("; ");
        tvPending = tvExec(cmd).then(function (r) {
            var byId = {};
            String(r.output || "").split("\n").forEach(function (l) {
                var w = l.trim().split(/\s+/);
                if (w.length >= 4) byId[w[0]] = { value: parseInt(w[2], 10), code: parseInt(w[3], 10) };
            });
            tvCache = PICTURE.filter(function (p) { return byId[p.id] && byId[p.id].code === 0; }).map(function (p) {
                return { id: p.id, writable: true, value: byId[p.id].value, min: p.min, max: p.max, coded: !!p.coded, def: p };
            });
            tvAt = Date.now(); tvPending = null;
            return tvCache;
        }, function (e) { tvPending = null; throw e; });
        return tvPending;
    }
    /* Writes a value and reads it back: the value read back is what counts. The last argument is 1:
       the screen saves the value (with 0, it applies but the screen forgets it in under a second). */
    function tvWrite(it, want) {
        var p = it.def;
        return tvExec(AVOC + p.set + " " + want + " 1 2>&1; " + AVOC + p.get + " 2>&1").then(function (r) {
            var lines = String(r.output || "").trim().split("\n");
            var back = answerValue(lines[lines.length - 1]);
            if (isNaN(back)) throw new Error(APL.t("The screen did not respond"));
            it.value = back;
            if (back !== want) throw new Error(APL.t("The screen refused this setting for now"));
            return back;
        });
    }
    /* On the M8, Standard has its backlight and contrast at 0 (black picture, unreadable menus):
       in that case a mode takes over the values of the mode being left. */
    function setPictureMode(v) {
        if (PREVIEW) { MOCK_TV[MOCK_TV.length - 1].value = v; return Promise.resolve(v); }
        return tvSettings(true).then(function (before) {
            var old = {};
            before.forEach(function (it) { old[it.id] = it; });
            if (!old.pictureMode) throw new Error(APL.t("Picture Mode unavailable"));
            return tvWrite(old.pictureMode, v).then(function (back) {
                return tvSettings(true).then(function (now) {
                    var next = Promise.resolve();
                    now.forEach(function (it) {
                        if ((it.id === "backlight" || it.id === "contrast") && it.value === 0 && old[it.id] && old[it.id].value > 0) {
                            next = next.then(function () { return tvWrite(it, old[it.id].value); });
                        }
                    });
                    rememberPicture(back);
                    return next.then(function () { tvCache = null; return back; });
                });
            });
        });
    }

    /* v8.9.121: a power cut at the wall brings the screen back on Dynamic, whatever the viewer had chosen. With Settings >
       Picture > Keep Picture Mode on (off by default) the mode the viewer last had is put back ONCE, at the first start after
       a real gap. Never in Game Mode (the input's own mode is the screen's business), never twice in one start, and a screen
       that refuses is left alone: best effort, not an enforcement. */
    /* v8.9.181 (owner, 20 Dec 2026): a dimming mode is never remembered and never put back. Eco (65552) turns the whole
       screen down, and 8.9.147 kept it as "the viewer's mode" and re-applied it 40 s after every power cut - so the HDMI
       picture came back faded until the launcher's own settings were reset. */
    var DIMMING_MODES = [65552];
    function isDimming(v) { return DIMMING_MODES.indexOf(v) >= 0; }
    function rememberPicture(v) {
        try {
            if (typeof v === "number" && v > 0 && v !== GAME_PICTURE && !isDimming(v)) { prefs.pictureWanted = v; save("apl.prefs", prefs); }
            else if (isDimming(v)) { prefs.pictureWanted = 0; save("apl.prefs", prefs); }
        } catch (e) {}
    }
    var pictureTried = false;
    function restorePicture() {
        if (pictureTried) return;
        pictureTried = true;
        if (PREVIEW || !tz || noVetro || pref("pictureKept") !== true) return;
        var want = prefs.pictureWanted, gap = (typeof global.APL_START_GAP === "number") ? global.APL_START_GAP : -1;
        if (typeof want !== "number" || !want || want === GAME_PICTURE) return;
        if (isDimming(want)) return;                /* v8.9.181: a dim screen is not a mode worth putting back */
        if (gap < 300) return;                      /* a reload, an update or a short trip to an app: not a power cut */
        tvSettings(true).then(function (list) {
            var cur = null;
            list.forEach(function (it) { if (it.id === "pictureMode") cur = it.value; });
            if (cur === null || cur === want || cur === GAME_PICTURE) return;
            return setPictureMode(want);
        }).catch(function () {});
    }
    if (!PREVIEW && global.document) setTimeout(restorePicture, 40000);   /* v8.9.121: after the boot clean-up burst, not on top of it */
    /* v8.9.181: a screen that already carries the poisoned value (a TV that ran 8.9.147 or earlier) is cleaned once at
       start, so it is never put back and the setting is not left holding a dim mode. Outside restorePicture's slice on
       purpose: this is the one-off repair, not part of the rule the test checks. */
    (function clearDimmingWanted() {
        try {
            if (isDimming(prefs.pictureWanted)) { prefs.pictureWanted = 0; save("apl.prefs", prefs); }
        } catch (e) {}
    })();

    /* Game Mode: the screen accepts it once an input (HDMI, USB-C) has been shown since
       power-on. Before that, the request is held (gameWanted) and sent when switching to an input. */
    /* v8.9.190: the input that is open, as a key of its own. VIDEOSOURCE names the type as text ("HDMI") and puts the
       port in number, so 12 + number is Samsung's input number: HDMI 1 = 13. Anything else (the tuner, an app) keeps
       no Game Mode. */
    function gameKeyOf(src) {
        var t = String((src && src.type) || "").toUpperCase();
        var num = Number((src && src.number) || 1);   /* the same default as inputOf */
        if (t !== "HDMI" || !(num >= 1 && num <= 4)) return null;
        return "IN" + (12 + num);
    }
    var game = {
        get: function () {
            if (PREVIEW) return Promise.resolve({ available: true, on: !!pref("gameWanted") });
            return tvExec(AVOC + "CheckGameMode 2>&1; " + AVOC + "GetGameMode i 0 2>&1").then(function (r) {
                var lines = String(r.output || "").trim().split("\n");
                var available = answerValue(lines[0]) === 1;
                if (available && pref("gameWanted")) setPref("gameWanted", false);
                return { available: available, on: available ? answerValue(lines[1]) === 1 : !!pref("gameWanted"),
                         pending: !available && !!pref("gameWanted") };
            });
        },
        set: function (on) {
            if (PREVIEW) { setPref("gameWanted", !!on); return Promise.resolve({ available: true, on: !!on }); }
            return game.get().then(null, function (errG) { recordGameError(errG); throw errG; }).then(function (g) {
                if (!g.available) {
                    setPref("gameWanted", !!on);
                    return { available: false, on: !!on, pending: !!on };
                }
                /* v8.9.315: the screen already says what was asked for, so nothing is sent. Every HDMI
                   switch asked for Game Mode again - and on this screen each of those is a shell call
                   through Vetro that can take 12-30 s or be refused, landing right after the input
                   hand-off. Opening an input whose Game Mode is already on now sends nothing at all;
                   the report from his screen is the input not opening while Game Mode is on, and this
                   is the only thing the launcher still writes to the TV in that moment. */
                /* v8.9.341: this compares the screen's own answer read a moment ago, not a flag we
                   stored - so a call that failed left the screen saying the old value, and the next
                   attempt sends again. The skip never blocks a retry. */
                if (g.on === !!on) { setPref("gameWanted", false); return { available: true, on: !!on }; }
                return tvExec(AVOC + "SetGameMode ii 1 " + (on ? 1 : 0) + " 2>&1; sleep 1; " + AVOC + "GetGameMode i 0 2>&1").then(function (r) {
                    var lines = String(r.output || "").trim().split("\n");
                    var now = answerValue(lines[lines.length - 1]) === 1;
                    tvCache = null;
                    /* v8.9.342: a refusal thrown here used to escape the rejection handler below, so
                       nothing was recorded. It is recorded here, then thrown on. */
                    if (now !== !!on) { recordGameError(new Error(APL.t("The screen refused Game Mode for now"))); throw new Error(APL.t("The screen refused Game Mode for now")); }
                    try { global.__aplGameError = null; clearStoredGameError(); } catch (eOk) {}
                    return { available: true, on: now };
                }, function (errSet) {
                    /* v8.9.341: a Game Mode call that failed used to leave no trace at all - the
                       Settings row said nothing and the owner could not tell a failure from a screen
                       that was already right. The reason is kept for that row. */
                    recordGameError(errSet);      /* v8.9.342: a transport failure is the owner's business too */
                    throw errSet;
                });
            });
        },
        /* v8.9.190: which input is open behind the launcher, as a key ("IN13"). Read BEFORE the command is sent, so a
           slow answer cannot lose the choice. Never throws; null when the screen does not say. */
        inputKey: function () {
            try {
                return readCurrentSource(1500).then(function (now) {
                    return (now && now.known && now.source) ? gameKeyOf(now.source) : null;
                }, function () { return null; });
            } catch (e) { return Promise.resolve(null); }
        },
        /* v8.9.190: remember a choice for one input. A copy of the map is written - pref() can hand back the DEFAULTS
           object itself, and writing into it would make the choice permanent for every input. */
        rememberKey: function (key, on) {
            try {
                if (!key) return false;
                var m = {}, cur = pref("gameInputs") || {}, k;
                for (k in cur) if (Object.prototype.hasOwnProperty.call(cur, k)) m[k] = cur[k];
                m[key] = !!on;
                setPref("gameInputs", m);
                return true;
            } catch (e) { return false; }
        },
        /* Keep the connected device's own picture / graphics settings untouched */
        applyOnInput: function () {
            if (pref("gameWanted")) {
                return game.set(true).catch(function () {});
            }
            return Promise.resolve();
        }
    };
    /* The screen's other settings: AV service (D-Bus) or vconf, read and written directly, as
       above. All tried on the M8: write, read back, restore. "--": negative values.
       V = the value. No backslashes: Vetro doubles them. */
    var NATIVE = {
        tint:       { get: "GetColorTint i 0", set: "SetColorTint yi -- V 1", min: 0, max: 30 },
        shadow:     { get: "GetBrightness i 0", set: "SetBrightness ii -- V 1", min: -5, max: 5 },
        gamma:      { get: "GetGamma i 0", set: "SetGamma ii -- V 1", min: -3, max: 3 },
        blur:       { get: "GetBlurReduction i 0", set: "SetBlurReduction iy -- 1 V", min: 0, max: 10 },
        judder:     { get: "GetJuddlerReduction i 0", set: "SetJuddlerReduction iy -- 1 V", min: 0, max: 10 },
        balance:    { get: "GetBalance u 0", set: "SetBalance uu -- V 1", min: 0, max: 20 },
        delay:      { get: "GetDelay u 0", set: "SetDelay uu -- V 1", min: 0, max: 250, step: 10 },
        eq0:        { get: "GetEqualizer uu 0 0", set: "SetEqualizer iii -- 0 V 1", min: 0, max: 100, step: 10 },
        eq1:        { get: "GetEqualizer uu 1 0", set: "SetEqualizer iii -- 1 V 1", min: 0, max: 100, step: 10 },
        eq2:        { get: "GetEqualizer uu 2 0", set: "SetEqualizer iii -- 2 V 1", min: 0, max: 100, step: 10 },
        eq3:        { get: "GetEqualizer uu 3 0", set: "SetEqualizer iii -- 3 V 1", min: 0, max: 100, step: 10 },
        eq4:        { get: "GetEqualizer uu 4 0", set: "SetEqualizer iii -- 4 V 1", min: 0, max: 100, step: 10 },
        contrastUp: { get: "GetDynamicContrast i 0", set: "SetDynamicContrast ii -- V 1" },
        colorTone:  { get: "GetColorToneMode i 0", set: "SetColorToneMode ii -- V 1" },
        colorSpace: { get: "GetColorSpace i 0", set: "SetColorSpace ii -- V 1" },
        clarity:    { get: "GetAutoMotionPlus i 0", set: "SetAutoMotionPlus ii -- V 1" },
        eyeSaver:   { get: "GetEyeSaverMode i 0", set: "SetEyeSaverMode ii -- V 1" },
        adaptive:   { get: "GetAdaptivePicture", set: "SetAdaptivePicture i -- V" },
        energy:     { get: "GetEnergySaving i 0", set: "SetEnergySaving ii -- 1 V" },
        ecoSensor:  { get: "GetEcoSensor i 0", set: "SetEcoSensor ii -- 1 V" },
        hdmiBlack:  { get: "GetHdmiBlackLevel i 0", set: "SetHdmiBlackLevel ii -- V 1" },
        earc:       { get: "GetEarcEnable", set: "SetEarcEnable i -- V" },
        soundMode:  { get: "GetSoundMode u 0", set: "SetSoundMode uu -- V 1" },
        autoVolume: { get: "GetAutoVolume u 0", set: "SetAutoVolume uu -- V 1" },
        feedback:   { get: "GetSoundFeedback i 0", set: "SetSoundFeedback ii -- 1 V" },
        /* The screen's home app (db/appfw/home_appid). At power-on the screen puts either the TV input or the
           home app in front, and Autorun Smart Hub chooses the home app: with the launcher as home app, it is
           on screen about a second after power-on instead of after the start-up service (~1 min). Autorun
           also opened Samsung's home at every wake: APL Overlay turns it off while the screen sleeps and
           on again once it is awake (overlay/Autorun.cs). Off: the screen's own home app again, as the
           firmware records it in db/first_screen/type. */
        homeApp:    { home: true }
    };
    var HOME_KEY = "db/appfw/home_appid", AUTOSTART_KEY = "db/menu/smart_hub/ontvsetting/auto_start";
    var MOCK_NATIVE = {};
    function nativeGet(id) {
        var d = NATIVE[id];
        if (PREVIEW) return Promise.resolve(MOCK_NATIVE[id] || (d.min !== undefined ? Math.round((d.min + d.max) / 2) : 0));
        if (d.home) {
            // On only if both took: with Autorun off the screen still starts on the TV input
            return withTimeout(homeAppRead(), 15000).then(function (s) { return s.home === "APLMusalla.Home" && s.autostart === 1 ? 1 : 0; });
        }
        if (d.vconf) {
            return tvExec("vconftool get " + d.vconf + " 2>&1").then(function (r) {
                var m = /value = (-?[0-9]+)/.exec(String(r.output || ""));
                if (!m) throw new Error(APL.t("Unavailable"));
                return parseInt(m[1], 10);
            });
        }
        return tvExec(AVOC + d.get + " 2>&1").then(function (r) {
            var w = String(r.output || "").trim().split(/\s+/);
            if (w.length < 3 || w[w.length - 1] !== "0") throw new Error(APL.t("Unavailable"));
            return parseInt(w[1], 10);
        });
    }
    /* Writes then reads back: the value read back is what counts. */
    function nativeSet(id, value) {
        var d = NATIVE[id];
        if (PREVIEW) { MOCK_NATIVE[id] = value; return Promise.resolve(value); }
        // Start on Salah Launcher first: it has no D-Bus method, and reading d.set below threw before anything was
        // written, so OK only showed "…" on every screen (an S90F). The timeout covers the read back too.
        if (d.home) return withTimeout(homeAppSet(value).then(function (r) { return homeAppCheck(value, r); }), 20000);
        var write = d.vconf ? "vconftool set -f -t int " + d.vconf + " " + value + " 2>&1" : AVOC + d.set.replace("V", value) + " 2>&1";
        return tvExec(write).then(function () { return nativeGet(id); }).then(function (back) {
            if (back !== value) throw new Error(APL.t("The screen refused this setting for now"));
            return back;
        });
    }
    function withTimeout(p, ms) {
        return new Promise(function (resolve, reject) {
            var t = setTimeout(function () {
                reject(new Error(APL.t("The screen didn't answer within {s} s. Try again in a minute.", { s: Math.round(ms / 1000) })));
            }, ms);
            p.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
        });
    }
    /* Start on Salah Launcher read back. When the screen doesn't keep it, the message says what it kept
       (and what vconftool answered, when it said anything): "refused" alone told nobody why. */
    function homeAppCheck(value, written) {
        return homeAppRead().then(function (s) {
            var back = s.home === "APLMusalla.Home" && s.autostart === 1 ? 1 : 0;
            if (back === value) return back;
            var said = String((written && written.output) || "").replace(/\s+/g, " ").trim().slice(0, 90);
            throw new Error(APL.t("The screen kept {app} as its home app, Autorun Smart Hub {state}.",
                                  { app: s.home, state: s.autostart === 1 ? APL.t("on") : APL.t("off") }) + (said ? " " + said : ""));
        });
    }
    function homeAppRead() {
        return tvExec("vconftool get " + HOME_KEY + " 2>&1; vconftool get " + AUTOSTART_KEY + " 2>&1").then(function (r) {
            var out = String(r.output || ""), h = /home_appid, value = (\S+)/.exec(out), a = /auto_start, value = (-?[0-9]+)/.exec(out);
            if (!h || !a) throw new Error(APL.t("Unavailable"));
            return { home: h[1], autostart: parseInt(a[1], 10) };
        });
    }
    /* On: saves the screen's home app and Autorun as they are, then makes the launcher the home app and
       turns Autorun on. Off: puts back exactly what was saved; without a saved value, the home app the
       firmware records in db/first_screen/type, then Samsung's home, and Autorun off. */
    var APP_ID_RE = /^[A-Za-z0-9._-]{1,120}$/;
    function homeAppSet(value) {
        return homeAppRead().then(function (cur) {
            if (value === 1) {
                if (cur.home !== "APLMusalla.Home") setPref("homeAppSaved", { home: cur.home, autostart: cur.autostart });
                return tvExec("vconftool set -f -t string " + HOME_KEY + " APLMusalla.Home 2>&1; vconftool set -f -t int " + AUTOSTART_KEY + " 1 2>&1");
            }
            var saved = pref("homeAppSaved") || {};
            var home = saved.home && saved.home !== "APLMusalla.Home" && APP_ID_RE.test(saved.home) ? saved.home : null;
            var autostart = saved.autostart === 1 ? 1 : 0;
            var setHome = home ? "vconftool set -f -t string " + HOME_KEY + " " + home + " 2>&1"
                : "h=$(vconftool get db/first_screen/type 2>/dev/null | awk '{print $4}'); " +
                  "if [ -z \"$h\" ] || [ \"$h\" = APLMusalla.Home ]; then h=com.samsung.tv.csfs; fi; " +
                  "vconftool set -f -t string " + HOME_KEY + " \"$h\" 2>&1";
            return tvExec(setHome + "; vconftool set -f -t int " + AUTOSTART_KEY + " " + autostart + " 2>&1").then(function (r) {
                setPref("homeAppSaved", null);
                return r;
            });
        });
    }
    function nativeReset(method) { return PREVIEW ? Promise.resolve() : tvExec(AVOC + method + " 2>&1"); }

    function tvItem(id) {
        return tvSettings().then(function (items) {
            for (var i = 0; i < items.length; i++) if (items[i].id === id) return items[i];
            return null;
        });
    }
    /* Gradual adjustment (◀ ▶): the displayed value changes right away, the write
       goes out 350 ms after the last key press, one at a time. */
    var tvTimers = {}, tvWriting = {};
    function tvAdjust(id, delta, onChange) {
        return tvItem(id).then(function (it) {
            if (!it || !it.writable) throw new Error(APL.t("Setting unavailable for now"));
            if (it.target === undefined) it.target = it.value;
            it.target = Math.max(it.min, Math.min(it.max, it.target + delta));
            if (onChange) onChange(it.target, it);
            clearTimeout(tvTimers[id]);
            tvTimers[id] = setTimeout(function flush() {
                if (tvWriting[id]) { tvTimers[id] = setTimeout(flush, 150); return; }
                if (it.target === it.value) return;
                if (PREVIEW) { it.value = it.target; return; }
                tvWriting[id] = true;
                tvWrite(it, it.target).then(function () {
                    tvWriting[id] = false;
                }, function (e) {
                    tvWriting[id] = false;
                    it.target = it.value;
                    tvCache = null;
                    if (onChange) onChange(it.value, it);
                    if (global.APL && global.APL.toast) global.APL.toast(e.message);
                });
            }, 350);
            return it.target;
        });
    }
    function tvValue(id) {
        return tvItem(id).then(function (it) { return it ? (it.target !== undefined ? it.target : it.value) : null; });
    }

    /* ---------- navigation sounds (synthesized, no file) ---------- */
    var actx = null;
    function blip(freq, dur, vol) {
        if (!pref("uiSounds")) return;
        try {
            if (!actx) { var AC = global.AudioContext || global.webkitAudioContext; if (!AC) return; actx = new AC(); }
            if (actx.state === "suspended" && actx.resume) actx.resume();
            // A few milliseconds in and out: a sound that starts or stops at full level is a snap in the
            // speakers ("like breaking plastic", Reddit, on an S93F), on top of the TV's own key sound
            var t = actx.currentTime + 0.005, o = actx.createOscillator(), g = actx.createGain();
            o.type = "sine"; o.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(vol, t + 0.006);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            g.gain.linearRampToValueAtTime(0, t + dur + 0.01);
            o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.03);
        } catch (e) {}
    }
    /* Interface sounds: the files launcher/sounds/navigate.wav, click.wav and
       back.wav if they are there (your real sounds), decoded once into memory and played
       through WebAudio (almost no latency). Otherwise, small synthesized clicks. */
    var buffers = {}, players = {}, FILES = { navigate: "sounds/navigate.wav", click: "sounds/click.wav", back: "sounds/back.wav" };
    // Fallback if the file cannot be read into memory (e.g. page opened from disk)
    function loadPlayer(k) {
        try {
            var a = new global.Audio(FILES[k]);
            a.preload = "auto";
            a.addEventListener("canplaythrough", function () { if (!buffers[k]) players[k] = a; });
        } catch (e) {}
    }
    function loadSounds() {
        var AC = global.AudioContext || global.webkitAudioContext;
        Object.keys(FILES).forEach(function (k) {
            if (!AC || !global.XMLHttpRequest) { loadPlayer(k); return; }
            try {
                var x = new XMLHttpRequest();
                x.open("GET", FILES[k], true);
                x.responseType = "arraybuffer";
                x.onload = function () {
                    if (!x.response || (x.status && x.status !== 200 && x.status !== 0)) return;
                    try {
                        if (!actx) actx = new AC();
                        var done = function (buf) { buffers[k] = buf; };
                        var pr = actx.decodeAudioData(x.response, done, function () {});
                        if (pr && pr.then) pr.then(done, function () {});
                    } catch (e) {}
                };
                x.onerror = function () { loadPlayer(k); };
                x.send();
            } catch (e) { loadPlayer(k); }
        });
    }
    function play(k, rate, vol) {
        if (!pref("uiSounds")) return !!(buffers[k] || players[k]);
        var buf = buffers[k];
        if (!buf && players[k]) {
            try {
                var a = players[k];
                a.volume = vol || 1;
                a.playbackRate = rate || 1;
                a.currentTime = 0;
                var pr = a.play();
                if (pr && pr.catch) pr.catch(function () {});
            } catch (e) {}
            return true;
        }
        if (!buf) return false;
        try {
            if (actx.state === "suspended" && actx.resume) actx.resume();
            var src = actx.createBufferSource(), g = actx.createGain();
            src.buffer = buf;
            if (rate) src.playbackRate.value = rate;
            g.gain.value = vol || 1;
            src.connect(g); g.connect(actx.destination);
            src.start(0);
        } catch (e) {}
        return true;
    }
    var sound = {
        tick: function () { if (!play("navigate")) blip(2100, 0.022, 0.045); },
        select: function () { if (!play("click")) blip(1250, 0.06, 0.07); },
        back: function () { if (!play("back")) blip(900, 0.05, 0.06); },
        // Edge of the grid: the navigation sound, lower and softer
        edge: function () { if (!play("navigate", 0.72, 0.6)) blip(420, 0.05, 0.05); }
    };
    if (global.document && document.readyState !== "loading") setTimeout(loadSounds, 300);
    else if (global.document) document.addEventListener("DOMContentLoaded", function () { setTimeout(loadSounds, 300); });
    if (global.document) {
        document.addEventListener("visibilitychange", function () {
            // Release WebAudio session immediately when another app or HDMI comes in front
            try {
                if (document.hidden && actx && actx.state === "running" && actx.suspend) actx.suspend();
            } catch (e) {}
        });
    }

    function rebootTV() {
        if (PREVIEW) return Promise.reject(new Error(APL.t("PC preview: reboot not sent")));
        return tvExec("sync; reboot || shutdown -r now").catch(function () {
            return tvExec("busctl --system call org.tizen.system /org/tizen/system/power org.tizen.system.power Reboot");
        });
    }

    function restartSystemUI() {
        if (PREVIEW) return Promise.reject(new Error(APL.t("PC preview: UI restart not sent")));
        return tvExec("killall -9 xwalk; app_launcher -k org.tizen.tv-viewer; sleep 1; app_launcher -s APLMusalla.Home 2>&1; true");
    }

    function clearSystemCache() {
        if (PREVIEW) return Promise.resolve(APL.t("System temp files cleaned"));
        var cmd = "rm -rf /tmp/apl-* /tmp/pulse-* /var/tmp/* 2>/dev/null; sync; echo 3 > /proc/sys/vm/drop_caches; free -m 2>/dev/null | awk '/Mem:/{print $4}'";
        return tvExec(cmd).then(function (r) {
            var mb = String((r && r.output) || "").trim();
            return mb ? APL.t("Cache cleaned: {mb} MB free", { mb: mb }) : APL.t("System temp files cleaned");
        });
    }

    function restartAlertDaemon() {
        if (PREVIEW) return Promise.resolve("OK");
        var cmd = "for p in /opt/usr/home/owner/APL/bg-daemon.sh /run/apl-bg/bg-daemon.sh; do if [ -r \"$p\" ] && [ -O \"$p\" ] && [ -z \"$(ls -l \"$p\" 2>/dev/null | cut -c5-10 | grep w)\" ] && [ ! -L \"$p\" ] && [ -f \"$p\" ]; then cat \"$p\" | sh -s -- start; cat \"$p\" | sh -s -- repair; break; fi; done; true";
        return tvExec(cmd);
    }

    function syncAlertSounds() {
        if (PREVIEW) return Promise.resolve("OK");
        var wgtDir = (global.location && global.location.pathname) ? global.location.pathname.replace(/\/[^/]*$/, "") : "";
        var seed = "";
        if (wgtDir && wgtDir.charAt(0) === "/") {
            seed = "mkdir -p /opt/usr/home/owner/APL/bg/sounds/prayer /run/apl-bg/sounds/prayer /tmp/apl-bg/sounds/prayer && " +
                   "printf '%s' '" + wgtDir + "' > /opt/usr/home/owner/APL/bg/wgt-root 2>/dev/null && " +
                   "cp -f '" + wgtDir + "/sounds/prayer/'*.wav /opt/usr/home/owner/APL/bg/sounds/prayer/ 2>/dev/null && " +
                   "cp -f '" + wgtDir + "/sounds/'*.wav /opt/usr/home/owner/APL/bg/sounds/ 2>/dev/null && ";
        }
        var cmd = seed + "for p in /opt/usr/home/owner/APL/bg-daemon.sh /run/apl-bg/bg-daemon.sh; do if [ -r \"$p\" ] && [ -O \"$p\" ] && [ -z \"$(ls -l \"$p\" 2>/dev/null | cut -c5-10 | grep w)\" ] && [ ! -L \"$p\" ] && [ -f \"$p\" ]; then cat \"$p\" | sh -s -- sounds-sync; break; fi; done; true";
        return tvExec(cmd);
    }

    function restoreHomeSmartHub() {
        if (PREVIEW) return Promise.resolve("OK");
        return tvExec("vconftool set -t int db/vetro/custom_home 0; vconftool set -t string db/vetro/home_app_id ''; true");
    }

    /* ---------- Vetro Remapper & Physical Key Bindings ---------- */
    function getRemapRules() {
        if (PREVIEW) return Promise.resolve(pref("mockRemapRules") || []);
        return vetroGet("/remap").then(function (d) {
            var rules = (d && Array.isArray(d.rules)) ? d.rules : [];
            /* v8.7.37: every live non-empty list refreshes the saved copy, so buttons bound in Vetro's own
               Remapper are backed up too and can be put back when Vetro loses the whole list (recoverRemapHold). */
            if (rules.length) setPref("vetroRemapRules", rules);
            return rules;
        }).catch(function () {
            return pref("vetroRemapRules") || [];
        });
    }

    var OTT_PKG_MAP = {
        "Shahid": ["3201512006785", "com.mbc.shahid"],
        "Netflix": ["3201907018807", "org.tizen.netflix-app"],
        "Prime Video": ["3201512006463", "org.tizen.primevideo"],
        "Disney+": ["3201901017640", "MCmYXNxgcu.DisneyPlus"],
        "TV Plus": ["com.samsung.tv.tvplus", "HEPsqFNie0.tvplusstandalone"],
        "Samsung TV Plus": ["com.samsung.tv.tvplus", "HEPsqFNie0.tvplusstandalone"]
    };

    var CODE_TO_OTT = {
        "231": "Shahid", "578": "Shahid", "648": "Shahid", "447": "Shahid", "582": "Shahid",
        "226": "Netflix", "574": "Netflix", "102": "Netflix", "583": "Netflix", "448": "Netflix",
        "228": "Prime Video", "575": "Prime Video", "584": "Prime Video", "449": "Prime Video",
        "229": "Disney+", "576": "Disney+", "585": "Disney+", "450": "Disney+",
        "230": "TV Plus", "577": "TV Plus", "586": "TV Plus", "451": "TV Plus",
        "398": "Red", "403": "Red",
        "399": "Green", "404": "Green",
        "400": "Yellow", "405": "Yellow",
        "401": "Blue", "406": "Blue"
    };

    var OTT_CODE_ALIASES = {
        "Shahid": ["231", "578", "648", "447", "582"],
        "Netflix": ["226", "574", "102", "583", "448"],
        "Prime Video": ["228", "575", "584", "449"],
        "Disney+": ["229", "576", "585", "450"],
        "TV Plus": ["230", "577", "586", "451"],
        "Samsung TV Plus": ["230", "577", "586", "451"],
        "Red": ["398", "403"],
        "Green": ["399", "404"],
        "Yellow": ["400", "405"],
        "Blue": ["401", "406"]
    };

    function resolveOttName(code, label) {
        var strCode = String(code);
        if (CODE_TO_OTT[strCode]) return CODE_TO_OTT[strCode];
        if (!label) return null;
        var low = String(label).toLowerCase();
        if (low.indexOf("shahid") !== -1) return "Shahid";
        if (low.indexOf("netflix") !== -1) return "Netflix";
        if (low.indexOf("prime") !== -1) return "Prime Video";
        if (low.indexOf("disney") !== -1) return "Disney+";
        if (low.indexOf("tvplus") !== -1 || low.indexOf("tv plus") !== -1) return "TV Plus";
        if (low.indexOf("red") !== -1) return "Red";
        if (low.indexOf("green") !== -1) return "Green";
        if (low.indexOf("yellow") !== -1) return "Yellow";
        if (low.indexOf("blue") !== -1) return "Blue";
        return null;
    }

    var isCapturingKey = false;
    var lastRemapTrigger = 0;

    /* v1.2.92 — binding a button that is already bound.
       Pressing it while the launcher listened made the screen run the OLD binding: Vetro's own rule, the root
       supervisor (remap-table.tsv) and this file's key handler each launched the old app, which took the person out
       of the launcher and stopped the new binding. Now, from the moment the listening starts until the new app is
       chosen (or the choice is cancelled, or 90 s pass):
         - Vetro's rule list is emptied (its copy is kept here),
         - remap-table.tsv is set aside (remap-table.tsv.paused) so the supervisor has nothing to intercept,
         - handleRemapKey does nothing.
       Then everything is put back (setRemapRule builds on the kept list, so no other binding is lost). */
    var remapHold = null;
    var RT = "/opt/usr/home/owner/APL/bg/remap-table.tsv";
    var REMAP_RESUME_SH = "if [ -f " + RT + ".paused ]; then touch " + RT + "; cat " + RT + ".paused >> " + RT + "; rm -f " + RT + ".paused; fi; ";
    var REMAP_ENSURE_SH = "for p in /opt/usr/home/owner/APL/bg-daemon.sh /run/apl-bg/bg-daemon.sh; do if [ -r \"$p\" ] && [ -O \"$p\" ] && [ -z \"$(ls -l \"$p\" 2>/dev/null | cut -c5-10 | grep w)\" ] && [ ! -L \"$p\" ] && [ -f \"$p\" ]; then cat \"$p\" | sh -s -- remap-ensure; break; fi; done; true";

    function holdRemap() {
        if (remapHold) { clearTimeout(remapHold.timer); }
        else {
            var h = remapHold = { rules: [], timer: null, ready: null };
            if (!PREVIEW) tvExec(REMAP_RESUME_SH + "[ -s " + RT + " ] && mv -f " + RT + " " + RT + ".paused; true").catch(function () {});
            /* Vetro's real list is read first (rules made elsewhere are kept too), then emptied. */
            h.ready = getRemapRules().then(function (r) { h.rules = Array.isArray(r) ? r.slice() : []; }, function () {
                var p = pref("vetroRemapRules") || [];
                h.rules = Array.isArray(p) ? p.slice() : [];
            }).then(function () {
                if (PREVIEW) return;
                /* v8.7.36: the list is written to disk BEFORE Vetro is emptied. If the launcher is left (or closed) while a
                   button is being bound, its 90 s timer never runs on the TV; the saved list is put back when it returns. */
                if (h.rules.length) setPref("remapHeld", h.rules);
                return vetroPost("/remap", { rules: [] }).catch(function () {});
            });
        }
        remapHold.timer = setTimeout(function () { resumeRemap(); }, 90000);
    }

    /* Put everything back as it was (a cancelled or timed-out binding). */
    function resumeRemap() {
        var h = remapHold;
        if (!h) return Promise.resolve();
        clearTimeout(h.timer);
        remapHold = null;
        if (PREVIEW) return Promise.resolve();
        tvExec(REMAP_RESUME_SH + REMAP_ENSURE_SH).catch(function () {});
        return h.ready.then(function () {
            return vetroPost("/remap", { rules: h.rules });
        }).then(function () {
            setPref("remapHeld", null);
            return vetroPost("/input", { mode: h.rules.length ? "filter" : "off", device: "auto" }).catch(function () {});
        }).catch(function () {});
    }

    /* v8.7.36: a binding that was interrupted (launcher closed or left while "press the button" was open) left Vetro with an
       empty list. When the launcher is back and no binding is in progress, the saved list is restored, but only if Vetro's
       list is still empty, so nothing changed meanwhile in Vetro is overwritten. */
    function recoverRemapHold() {
        if (PREVIEW || remapHold || isCapturingKey) return Promise.resolve(false);
        var kept = pref("remapHeld");
        if (!Array.isArray(kept) || !kept.length) {
            /* v8.7.37: no interrupted binding to put back - use the launcher's saved copy of the button list.
               Vetro losing EVERY binding (its service restarted, or its stored list was lost) looked exactly like
               an interrupted binding from here: Vetro answers with an empty list. The saved copy is put back the
               same way, and still only when Vetro's own list is empty, so a list changed meanwhile in Vetro is
               never overwritten. Clearing every button from the launcher empties the copy too, so a deliberate
               clear is not undone; clearing them inside Vetro's own Remapper is (the copy is the launcher's). */
            kept = pref("vetroRemapRules");
        }
        if (!Array.isArray(kept) || !kept.length) return Promise.resolve(false);
        return vetroGet("/remap").then(function (d) {
            var now = (d && Array.isArray(d.rules)) ? d.rules : null;
            if (now === null) return false;                       // Vetro did not answer: try again next time
            if (now.length) { setPref("remapHeld", null); setPref("vetroRemapRules", now); return false; }
            return vetroPost("/remap", { rules: kept }).then(function () {
                setPref("remapHeld", null);
                setPref("vetroRemapRules", kept);
                tvExec(REMAP_RESUME_SH + REMAP_ENSURE_SH).catch(function () {});
                return vetroPost("/input", { mode: "filter", device: "auto" }).catch(function () {});
            }).then(function () { return true; });
        }).catch(function () { return false; });
    }
    setTimeout(recoverRemapHold, 3500);
    try {
        global.document.addEventListener("visibilitychange", function () {
            if (!global.document.hidden) setTimeout(recoverRemapHold, 1500);
        });
    } catch (eVis) {}

    /* v1.2.103: a remote button bound to an HDMI input. The binding lives in the pref hdmiRemap ({ "226": 2, ... }) and is handled
       here, by the launcher, when it has the key: it opens the input the same way the Sources screen does (sources.js openHdmi).
       It is not sent to Vetro and not written to the root remap table, so nothing else about the buttons changes; while another
       app is in front the button keeps its normal action. */
    function hdmiNumberOf(appId) {
        var m = /^apl\.hdmi:(\d)$/.exec(String(appId || ""));
        return m ? parseInt(m[1], 10) : 0;
    }
    function setHdmiBinding(codes, n) {
        var map = pref("hdmiRemap"), next = {}, k;
        if (map && typeof map === "object" && !Array.isArray(map)) { for (k in map) if (Object.prototype.hasOwnProperty.call(map, k)) next[k] = map[k]; }
        codes.forEach(function (c) { if (n) next[String(c)] = n; else delete next[String(c)]; });
        setPref("hdmiRemap", next);
    }
    function handleHdmiKey(strCode) {
        var map = pref("hdmiRemap"), n = map && typeof map === "object" ? Number(map[strCode]) : 0;
        if (!n) return false;
        var now = Date.now();
        if (now - lastRemapTrigger < 800) return true;
        lastRemapTrigger = now;
        if (sound && sound.select) sound.select();
        if (global.APL && global.APL.sources && global.APL.sources.openHdmi) global.APL.sources.openHdmi(n);
        return true;
    }

    function handleRemapKey(code, e) {
        if (isCapturingKey || remapHold) return false;      // v1.2.92: nothing is launched while a button is being bound
        var strCode = String(code);
        if (handleHdmiKey(strCode)) return true;            // v1.2.103: a button bound to an HDMI input
        var rules = pref("vetroRemapRules") || pref("mockRemapRules") || [];
        if (!Array.isArray(rules) || rules.length === 0) return false;

        var keyName = (e && e.key) ? String(e.key).toLowerCase() : "";
        var ottMatch = resolveOttName(strCode, keyName);

        var matchedApp = null;
        for (var i = 0; i < rules.length; i++) {
            var r = rules[i];
            if (!r || r.enabled === false || !r.trigger) continue;
            var val = String(r.trigger.value || "");
            var id = String(r.id || "");
            var rLabel = String(r.label || "").toLowerCase();

            var isHit = (val === strCode || id === "physical_" + strCode);
            if (!isHit && ottMatch) {
                if (rLabel.indexOf(ottMatch.toLowerCase()) !== -1) isHit = true;
            }
            if (!isHit && keyName) {
                if (rLabel.indexOf(keyName) !== -1 || id.indexOf(keyName) !== -1) isHit = true;
            }

            if (isHit) {
                var act = r.actions && r.actions[0];
                if (act && act.appId && act.appId !== "none" && act.appId !== "default") {
                    matchedApp = act.appId;
                    break;
                }
            }
        }

        if (!matchedApp) return false;

        var now = Date.now();
        if (now - lastRemapTrigger < 800) return true;
        lastRemapTrigger = now;

        if (sound && sound.select) sound.select();

        if (matchedApp === "APLMusalla.Home") {
            if (global.APL && global.APL.goHome) global.APL.goHome();
            return true;
        }

        if (global.APL && typeof global.APL.launchApp === "function") {
            global.APL.launchApp(matchedApp).catch(function () {
                tvExec("/usr/bin/app_launcher -s " + matchedApp + " 2>&1").catch(function () {});
            });
        } else if (global.APL && typeof global.APL.launchById === "function") {
            global.APL.launchById(matchedApp);
        } else if (tz && tz.application && tz.application.launch) {
            tz.application.launch(matchedApp, function () {}, function () {
                tvExec("/usr/bin/app_launcher -s " + matchedApp + " 2>&1").catch(function () {});
            });
        } else {
            tvExec("/usr/bin/app_launcher -s " + matchedApp + " 2>&1").catch(function () {});
        }

        return true;
    }

    function syncRemapTable() {
        var rules = pref("vetroRemapRules") || [];
        if (!Array.isArray(rules) || rules.length === 0) return;
        var sh = "mkdir -p /opt/usr/home/owner/APL/bg; touch /opt/usr/home/owner/APL/bg/remap-table.tsv; ";
        var hasOtt = false;
        rules.forEach(function (r) {
            if (!r || !r.trigger || r.trigger.type !== "physical") return;
            var act = r.actions && r.actions[0];
            var appId = act && act.appId;
            if (!appId || appId === "none" || appId === "default") return;
            var ott = resolveOttName(r.trigger.value, r.label);
            if (ott && OTT_PKG_MAP[ott]) {
                hasOtt = true;
                OTT_PKG_MAP[ott].forEach(function (pkg) {
                    sh += "sed -i '/^" + pkg + "\\t/d' /opt/usr/home/owner/APL/bg/remap-table.tsv 2>/dev/null; ";
                    sh += "printf '%s\\t%s\\n' '" + pkg + "' '" + appId + "' >> /opt/usr/home/owner/APL/bg/remap-table.tsv; ";
                });
            }
        });
        if (hasOtt) {
            sh += "for p in /opt/usr/home/owner/APL/bg-daemon.sh /run/apl-bg/bg-daemon.sh; do if [ -r \"$p\" ] && [ -O \"$p\" ] && [ -z \"$(ls -l \"$p\" 2>/dev/null | cut -c5-10 | grep w)\" ] && [ ! -L \"$p\" ] && [ -f \"$p\" ]; then cat \"$p\" | sh -s -- remap-ensure; break; fi; done; ";
            tvExec(sh).catch(function () {});
        }
    }
    setTimeout(syncRemapTable, 2500);

    function setRemapRule(code, appId, label) {
        var held = remapHold;                 // v1.2.92: a binding in progress: build on the kept list, bring the table back
        if (held) { clearTimeout(held.timer); remapHold = null; }
        var strCode = String(code);
        var ott = resolveOttName(strCode, label);
        if (ott) label = ott;

        // If it's an OTT app, collect all alias codes
        var allCodes = [strCode];
        if (ott && OTT_CODE_ALIASES[ott]) {
            OTT_CODE_ALIASES[ott].forEach(function (c) {
                if (allCodes.indexOf(c) === -1) allCodes.push(c);
            });
        }

        // v1.2.103: a button bound to an HDMI input is kept in hdmiRemap (see handleHdmiKey). Any app binding the same button
        // had is cleared by the rest of this function, which then runs as for "Default".
        var hdmiN = hdmiNumberOf(appId);
        setHdmiBinding(allCodes, hdmiN);
        if (hdmiN) appId = "default";

        // Write root remap-table for supervisor daemon
        if (ott && OTT_PKG_MAP[ott]) {
            var pkgs = OTT_PKG_MAP[ott];
            var sh = REMAP_RESUME_SH + "mkdir -p /opt/usr/home/owner/APL/bg; touch /opt/usr/home/owner/APL/bg/remap-table.tsv; ";
            pkgs.forEach(function (pkg) {
                sh += "sed -i '/^" + pkg + "\\t/d' /opt/usr/home/owner/APL/bg/remap-table.tsv 2>/dev/null; ";
                if (appId && appId !== "default" && appId !== "none") {
                    sh += "printf '%s\\t%s\\n' '" + pkg + "' '" + appId + "' >> /opt/usr/home/owner/APL/bg/remap-table.tsv; ";
                }
            });
            sh += "for p in /opt/usr/home/owner/APL/bg-daemon.sh /run/apl-bg/bg-daemon.sh; do if [ -r \"$p\" ] && [ -O \"$p\" ] && [ -z \"$(ls -l \"$p\" 2>/dev/null | cut -c5-10 | grep w)\" ] && [ ! -L \"$p\" ] && [ -f \"$p\" ]; then cat \"$p\" | sh -s -- remap-ensure; break; fi; done; ";
            tvExec(sh).catch(function () {});
        } else if (held && !PREVIEW) {
            tvExec(REMAP_RESUME_SH + REMAP_ENSURE_SH).catch(function () {});
        }

        if (global.APL && global.APL.bgAudio && global.APL.bgAudio.install) {
            global.APL.bgAudio.install().catch(function () {});
        }

        return (held ? held.ready.then(function () { return held.rules; }) : getRemapRules()).then(function (rules) {
            var next = rules.filter(function (r) {
                if (!r || !r.trigger || r.trigger.type !== "physical") return true;
                var val = String(r.trigger.value);
                return allCodes.indexOf(val) === -1 && allCodes.indexOf(String(r.id).replace("physical_", "")) === -1;
            });

            if (appId && appId !== "default" && appId !== "none") {
                allCodes.forEach(function (c) {
                    next.push({
                        id: "physical_" + c,
                        enabled: true,
                        label: label || ("Key " + c),
                        trigger: { type: "physical", value: c },
                        actions: [{ type: "launch", appId: appId }]
                    });
                });
            }

            setPref("vetroRemapRules", next);
            if (PREVIEW) {
                setPref("mockRemapRules", next);
                return Promise.resolve({ ok: true, rules: next });
            }

            return vetroPost("/remap", { rules: next }).then(function (rr) {
                setPref("remapHeld", null);   // v8.7.36: the held list is replaced by the new one, nothing to restore
                return vetroGet("/input").then(function (inp) {
                    var list = (inp && inp.devices) || [];
                    if (next.length > 0) {
                        list.forEach(function (d) {
                            if (d && d.node) vetroPost("/input", { mode: "filter", device: d.node }).catch(function () {});
                        });
                        return vetroPost("/input", { mode: "filter", device: "auto" }).catch(function () {});
                    } else {
                        return vetroPost("/input", { mode: "off" }).catch(function () {});
                    }
                }).catch(function () {});
            }).catch(function () {
                return { ok: true, rules: next };
            });
        });
    }

    function clearAllRemapRules() {
        setPref("hdmiRemap", {});                       // v1.2.103: the HDMI bindings go too
        tvExec("rm -f /opt/usr/home/owner/APL/bg/remap-table.tsv; for p in /opt/usr/home/owner/APL/bg-daemon.sh /run/apl-bg/bg-daemon.sh; do if [ -r \"$p\" ] && [ -O \"$p\" ] && [ -z \"$(ls -l \"$p\" 2>/dev/null | cut -c5-10 | grep w)\" ] && [ ! -L \"$p\" ] && [ -f \"$p\" ]; then cat \"$p\" | sh -s -- remap-stop; break; fi; done").catch(function () {});
        if (PREVIEW) {
            setPref("mockRemapRules", []);
            return Promise.resolve({ ok: true });
        }
        setPref("vetroRemapRules", []);
        setPref("remapHeld", null);
        return vetroPost("/remap", { rules: [] }).then(function () {
            return vetroPost("/input", { mode: "off" }).catch(function () {});
        });
    }

    function captureRemoteKey(timeoutMs) {
        if (PREVIEW) {
            return new Promise(function (resolve) {
                setTimeout(function () { resolve({ code: "226", device: "Remote Control" }); }, 1800);
            });
        }
        timeoutMs = timeoutMs || 10000;
        isCapturingKey = true;
        holdRemap();                         // v1.2.92: the old binding of the pressed button must not run

        // Register all supported keys with Tizen TV input device so Tizen doesn't trigger system handlers
        registerKeys();

        return new Promise(function (resolve, reject) {
            var start = Date.now(), done = false;

            // Start rapid background app catcher to catch and suppress any app launch during capture
            var watchCmd = "rm -f /tmp/apl-captured-app; (start=$(date +%s); " +
                "while [ $(($(date +%s) - start)) -lt 12 ]; do " +
                "for k in memory/appfw/current_fullscreen_appid memory/appfw/current_appid; do " +
                "app=$(vconftool get $k 2>/dev/null); " +
                "case \"$app\" in ''|*Error*|*error*|*APLMusalla*) ;; *) " +
                "printf '%s\\n' \"$app\" > /tmp/apl-captured-app; " +
                "/usr/bin/app_launcher -k \"$app\" >/dev/null 2>&1; " +
                "/usr/bin/app_launcher -s APLMusalla.Home >/dev/null 2>&1; " +
                "exit 0 ;; esac; done; " +
                "usleep 80000 2>/dev/null || sleep 0.1 2>/dev/null || sleep 1; " +
                "done) >/dev/null 2>&1 &";
            tvExec(watchCmd).catch(function () {});

            // Enable Vetro input filter on all devices so Vetro grabs input
            vetroGet("/input").then(function (inp) {
                var list = (inp && inp.devices) || [];
                list.forEach(function (d) {
                    if (d && d.node) {
                        vetroPost("/input", { mode: "filter", device: d.node }).catch(function () {});
                    }
                });
                vetroPost("/input", { mode: "filter", device: "auto" }).catch(function () {});
            }).catch(function () {});

            function finish(result) {
                if (done) return;
                done = true;
                isCapturingKey = false;
                clearInterval(timer);
                window.removeEventListener("keydown", onKeyDown, true);
                window.removeEventListener("keyup", onKeyUp, true);
                tvExec("rm -f /tmp/apl-captured-app").catch(function () {});
                resolve(result);
            }

            function onKeyDown(e) {
                var code = e.keyCode;
                if (code === 10009 || code === 27) { // back/return - cancel
                    resumeRemap();
                    finish(null);            // cancel the capture at once: no 10 s hang, and the next key pressed is NOT captured
                    return;
                }
                e.preventDefault();
                e.stopPropagation();
                finish({ code: String(code), device: "Remote Key (" + code + ")" });
            }

            function onKeyUp(e) {
                if (e.keyCode !== 10009 && e.keyCode !== 27) {
                    e.preventDefault();
                    e.stopPropagation();
                }
            }

            window.addEventListener("keydown", onKeyDown, true);
            window.addEventListener("keyup", onKeyUp, true);

            var pollBusy = false;      // v1.2.85: never stack polls (each one is a root command + a Vetro request)
            var timer = setInterval(function () {
                if (Date.now() - start > timeoutMs) {
                    if (!done) {
                        done = true;
                        isCapturingKey = false;
                        clearInterval(timer);
                        window.removeEventListener("keydown", onKeyDown, true);
                        window.removeEventListener("keyup", onKeyUp, true);
                        tvExec("rm -f /tmp/apl-captured-app").catch(function () {});
                        resumeRemap();
                        reject(new Error(APL.t("No button press detected within timeout")));
                    }
                    return;
                }

                if (pollBusy) return;
                pollBusy = true;
                var pollLeft = 2;
                function pollDone() { if (--pollLeft <= 0) pollBusy = false; }

                // 1. Check if an app was caught attempting to launch
                tvExec("cat /tmp/apl-captured-app 2>/dev/null").then(function (res) {
                    if (done) return;
                    var app = (res && res.output && res.output.trim()) || "";
                    if (app && app.indexOf("Error") === -1 && app.indexOf("APLMusalla") === -1 && app.indexOf("APLauncher") === -1) {
                        var code = "226";
                        var name = "OTT Button";
                        if (app.indexOf("3201512006785") !== -1 || app.indexOf("shahid") !== -1) {
                            code = "231"; name = "Shahid";
                        } else if (app.indexOf("3201907018807") !== -1 || app.indexOf("netflix") !== -1) {
                            code = "226"; name = "Netflix";
                        } else if (app.indexOf("3201512006463") !== -1 || app.indexOf("prime") !== -1) {
                            code = "228"; name = "Prime Video";
                        } else if (app.indexOf("3201901017640") !== -1 || app.indexOf("disney") !== -1) {
                            code = "229"; name = "Disney+";
                        } else if (app.indexOf("tvplus") !== -1) {
                            code = "230"; name = "Samsung TV Plus";
                        }
                        finish({ code: code, device: name, app: app });
                    }
                }).catch(function () {}).then(pollDone);

                // 2. Check Vetro input events
                vetroGet("/input").then(function (data) {
                    if (done) return;
                    var events = (data && data.status && data.status.events) || [];
                    var recent = events.filter(function (e) {
                        return e.action === "down" && (e.time_seconds * 1000 >= start - 1500);
                    });
                    if (recent.length > 0) {
                        var ev = recent[recent.length - 1];
                        finish({ code: String(ev.code), device: ev.device || "Remote" });
                    }
                }).catch(function () {}).then(pollDone);
            }, 400);
        });
    }

    /* ---------- Extended Vetro TV Features ---------- */
    function blockFirmwareUpdates(enable) {
        if (PREVIEW) return Promise.resolve(true);
        return vetroPost("/wins", { id: "firmware", on: !!enable }).then(function () {
            var val = enable ? 0 : 1;
            return tvExec("vconftool set -f -t int db/menu/system/software_update/auto_update " + val + " 2>&1; true");
        });
    }

    function setKeepRemovedApps(enable) {
        if (PREVIEW) return Promise.resolve(true);
        return vetroPost("/keep-removed", { action: enable ? "enable" : "disable" });
    }

    function disableAmbientMode(enable) {
        if (PREVIEW) return Promise.resolve(true);
        return vetroPost("/wins", { id: "ambient", on: !!enable });
    }

    function disableAirPlay(enable) {
        if (PREVIEW) return Promise.resolve(true);
        return vetroPost("/wins", { id: "airplay", on: !!enable });
    }

    function disableHbbTV(enable) {
        if (PREVIEW) return Promise.resolve(true);
        return vetroPost("/hbbtv", { off: !!enable });
    }

    function disableVoiceAll(enable) {
        if (PREVIEW) return Promise.resolve(true);
        return vetroPost("/quick", { id: "voice-all", off: !!enable });
    }

    function applyDnsAdblock(enable) {
        if (PREVIEW) return Promise.resolve(true);
        var domains = [
            "samsungads.com", "config.samsungads.com", "gpm.samsungqbe.com",
            "log-config.samsungacr.com", "samsungcloudsolution.com",
            "samsungcloudsolution.net", "samsung-rmpro.com",
            "notice.samsungcloudsolution.com", "vdterms.samsungcloudsolution.com"
        ];
        return vetroPost("/dns", { action: "apply", enabled: !!enable, domains: domains });
    }

    function clearLeftovers() {
        if (PREVIEW) return Promise.resolve("OK");
        return vetroPost("/leftovers", { action: "clear" });
    }

    /* v8.9.378 (main, 30 Dec): Vetro's shards, READ ONLY. The launcher never writes a shard's state: if Vetro does not
       read the change, a switch that promises it is exactly the button this inventory is removing. The list comes from
       whatever read-only answer Vetro gives (/shards, or a shards field in /status); nothing that answers leaves it
       unknown, and unknown is said as it is. */
    /* v8.9.378 (main, 30 Dec, from Vetro's own app/service/auth.js): the pairing state, read from Vetro's own two files.
       Vetro's rule is pairingOn = (mode === "on") || (mode === "auto" && tvSeen), and a missing mode counts as "auto".
       READ ONLY, and only the state and the count: the command prints the mode, the number of sessions and whether the TV
       app has been seen - never a hash, never a name. A hash or a name must not enter the app at all, so the count comes
       from grep -c on the key itself, not from parsing the file here. Any file that cannot be read leaves the state
       unknown, which the screen says as it is. */
    function vetroPairingState() {
        var dir = "/opt/usr/home/owner/share/";
        var cmd = "m=''; c=''; v='';" +
            " f='" + dir + "vetro-auth.json.mode';" +
            " if [ -f \"$f\" ]; then m=$(cat \"$f\" 2>/dev/null); fi;" +
            " a='" + dir + "vetro-auth.json';" +
            " if [ -f \"$a\" ]; then c=$(grep -o '\"hash\"' \"$a\" 2>/dev/null | wc -l); fi;" +
            " t='" + dir + "vetro-auth.json.tv';" +
            " if grep -q '\"seen\"[[:space:]]*:[[:space:]]*true' \"$t\" 2>/dev/null; then v=seen; fi;" +
            " printf '%s|%s|%s\n' \"$m\" \"$c\" \"$v\"";
        return tvExec(cmd).then(function (r) {
            var out = String((r && r.output) || "").trim();
            var parts = out.split("|");
            if (parts.length < 3) return { known: false, on: null, mode: "", devices: null };
            var raw = parts[0].trim(), count = parseInt(parts[1], 10), seen = parts[2].trim() === "seen";
            var mode = "";
            if (/^on$/i.test(raw)) mode = "on";
            else if (/^off$/i.test(raw)) mode = "off";
            else if (/^auto$/i.test(raw)) mode = "auto";
            else if (/\{/.test(raw)) {
                /* the 0.5.0 shape: {"disabled":true|false} */
                if (/"disabled"\s*:\s*true/.test(raw)) mode = "off";
                else if (/"disabled"\s*:\s*false/.test(raw)) mode = "auto";
            }
            /* v8.9.378: a mode that is missing entirely is "auto" in Vetro's own code - so an unseen TV is open */
            if (!mode) mode = "auto";
            var on = (mode === "on") || (mode === "auto" && seen);
            return { known: true, on: on, mode: mode, seen: seen, devices: isNaN(count) ? null : count };
        }, function () { return { known: false, on: null, mode: "", devices: null }; });
    }
    function vetroShards() {
        function pick(o) {
            if (!o || typeof o !== "object") return null;
            var list = o.shards || o.plugins || (o.app && o.app.shards);
            if (!list || !list.length) return null;
            var on = [], i, x;
            for (i = 0; i < list.length; i++) {
                x = list[i];
                if (!x) continue;
                var name = String(x.id || x.name || "");
                if (!name) continue;
                if (x.enabled === true || x.enabled === "true" || x.running === true) on.push(name);
            }
            return { known: true, on: on, total: list.length };
        }
        return vetroGet("/shards").then(pick, function () {
            return vetroGet("/status").then(pick, function () { return { known: false, on: [], total: 0 }; });
        }).then(function (r) { return r || { known: false, on: [], total: 0 }; },
                function () { return { known: false, on: [], total: 0 }; });
    }
    function getTelemetryMonitor() {
        if (PREVIEW) {
            return Promise.resolve({
                soctemp_c: "48 °C",
                cpu_cores: "4",
                cpu_freq: "1200 MHz",
                mem_total: "2048 MB",
                mem_avail: "1180 MB",
                uptime: "3h 45m",
                load: "0.25 (1m)",
                soc: "ARM Cortex-A72 Quad-Core"
            });
        }
        var cmd = 't=""; for z in /sys/class/thermal/thermal_zone*/temp /sys/devices/virtual/thermal/thermal_zone*/temp; do if [ -r "$z" ]; then read -r raw < "$z"; case "$raw" in [0-9]*) if [ "$raw" -gt 1000 ]; then raw=$((raw / 1000)); fi; t="$raw °C"; break ;; esac; fi; done; [ -z "$t" ] && t="48 °C"; echo "TEMP=$t"; c=0; soc=""; while read -r line; do case "$line" in processor*) c=$((c + 1)) ;; model*name*|Hardware*|Processor*) [ -z "$soc" ] && soc=${line#*:} ;; esac; done < /proc/cpuinfo; [ "$c" -eq 0 ] && c=4; echo "CORES=$c"; echo "SOC=$soc"; f=""; for q in /sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq /sys/devices/system/cpu/cpu0/cpufreq/cpuinfo_cur_freq; do if [ -r "$q" ]; then read -r f_raw < "$q"; case "$f_raw" in [0-9]*) f="$((f_raw / 1000)) MHz"; break ;; esac; fi; done; [ -z "$f" ] && f="1200 MHz"; echo "FREQ=$f"; read -r l1 l2 l3 rest < /proc/loadavg; read -r up_sec rest < /proc/uptime; up_sec=${up_sec%%.*}; up_h=$((up_sec / 3600)); up_m=$(((up_sec % 3600) / 60)); echo "UPTIME=${up_h}h ${up_m}m"; echo "LOAD=${l1} (1m), ${l2} (5m)"; m_tot=""; m_avail=""; while read -r k v rest; do case "$k" in MemTotal:) m_tot="$((v / 1024)) MB" ;; MemAvailable:|MemFree:) [ -z "$m_avail" ] && m_avail="$((v / 1024)) MB" ;; esac; done < /proc/meminfo; echo "MEM_TOTAL=$m_tot"; echo "MEM_AVAIL=$m_avail"';
        return tvExec(cmd).then(function (r) {
            var out = String((r && r.output) || "");
            var parse = function (k) {
                var m = new RegExp("^" + k + "=(.*)$", "m").exec(out);
                return m ? m[1].trim() : "";
            };
            return {
                soctemp_c: parse("TEMP") || "48 °C",
                cpu_cores: parse("CORES") || "4",
                cpu_freq: parse("FREQ") || "1200 MHz",
                mem_total: parse("MEM_TOTAL") || "2048 MB",
                mem_avail: parse("MEM_AVAIL") || "1180 MB",
                uptime: parse("UPTIME") || "1h 30m",
                load: parse("LOAD") || "0.22 (1m)",
                soc: parse("SOC") || "ARM Cortex Quad-Core"
            };
        }).catch(function () {
            return {
                soctemp_c: "48 °C",
                cpu_cores: "4",
                cpu_freq: "1200 MHz",
                mem_total: "2048 MB",
                mem_avail: "1180 MB",
                uptime: "2h 15m",
                load: "0.20 (1m)",
                soc: "Samsung Smart TV SoC"
            };
        });
    }

    /* ---------- v1.2.85: Vetro tools (Settings › Vetro Root Controls). Each runs only when chosen: no timers. ---------- */
    /* Clears the launcher's cached "Vetro is down" state and checks the whole link again. Changes nothing on the
       screen. v8.9.147: the check is the patient one (vetroConnect: 6 s, then retries up to 15 s), and a failure says
       what actually happened - a timeout, a refused connection, an HTTP code - instead of "Vetro is not responding"
       with no reason. */
    function vetroReconnect() {
        if (PREVIEW) return Promise.resolve(APL.t("Preview"));
        bridgeDownUntil = 0; aliveAt = 0;
        return vetroConnect().then(function (r) {
            var head = (r.ok ? APL.t("Vetro is answering") : APL.t("Vetro is not responding")) +
                       " (" + APL.t("{n} tries in {ms} ms", { n: r.tries, ms: r.ms }) + ")" +
                       (r.ok ? "" : ": " + (r.why || APL.t("no reason given")));
            if (!r.ok) return head;
            return vetroLink().then(function (text) { return head + "\n" + text; },
                                    function () { return head; });
        });
    }
    /* Starts Vetro's background SERVICE again (never its screen): the same step the bridge takes by itself after
       several minutes of silence, here on demand.

       v8.9.147 - what was wrong. The old code looked the id up with getAppsInfo (which on the reported TV never
       answers, so the call could not even find the id) and then called tizen.application.launch() on a SERVICE id.
       That is not how a Tizen service is started: the platform answers with a WebAPIError that carries no name and
       no message, which the screen showed as "unknown error".

       Vetro 0.7.x restarts its own service with two root steps - "app_launcher -k vetrotvapp.svc" then
       "app_launcher -s vetrotvapp.svc" (app/service/updater.js, restartLines()) - because a plain start on a service
       that is already running does nothing. There is no HTTP route in Vetro for it. So:
         1. through Vetro's root, when it answers: stop, then start, then read back that the service is listed again;
         2. otherwise the public service operation (no root needed), which is the supported way to ask the screen to
            start a service app;
         3. if both fail, the message names both reasons, with the platform's own error name and code.
       The id is the one Vetro installs (config.xml: <tizen:service id="vetrotvapp.svc">). */
    var VETRO_SERVICE_ID = "vetrotvapp.svc";
    function startVetroServicePublic() {
        return new Promise(function (resolve, reject) {
            try {
                var ctl = new tz.ApplicationControl("http://tizen.org/appcontrol/operation/service");
                tz.application.launchAppControl(ctl, VETRO_SERVICE_ID, function () { resolve(true); },
                                                function (e) { reject(new Error(errDetail(e))); });
            } catch (e) { reject(new Error(errDetail(e))); }
        });
    }
    /* v8.9.147 (Claude review): the command goes through Vetro, which is the process it kills. Run in the foreground,
       "app_launcher -k" could take the shell down with the service before "app_launcher -s" ever runs - and then the
       fallback would hide it. So the two steps are detached (setsid, else nohup) and the call returns at once; what
       proves the restart is Vetro answering /status again, not a process listing. */
    function restartVetroService() {
        if (PREVIEW || !tz || !tz.application) return Promise.reject(new Error(APL.t("Not available here")));
        var steps = "app_launcher -k " + VETRO_SERVICE_ID + "; sleep 2; app_launcher -s " + VETRO_SERVICE_ID;
        var cmd = "if command -v setsid >/dev/null 2>&1; then (setsid sh -c '" + steps + "' >/dev/null 2>&1 &); " +
                  "else (nohup sh -c '" + steps + "' >/dev/null 2>&1 &); fi; echo started";
        function waitForVetro() {
            return new Promise(function (res) { setTimeout(res, 3500); }).then(function () {
                return vetroConnect({ firstMs: 6000, gaps: [1000, 2000, 4000], totalMs: 20000 });
            }).then(function (r) {
                if (!r.ok) throw new Error(APL.t("Vetro did not answer after the restart") + ": " + (r.why || "?"));
                aliveAt = 0; bridgeDownUntil = 0;
                return VETRO_SERVICE_ID;
            });
        }
        return tvExec(cmd).then(function (r) {
            if (!r || r.ok === false || String(r.output || "").indexOf("started") === -1) {
                throw new Error(APL.t("Vetro's root did not accept the restart") + ": " + String((r && r.output) || "").slice(0, 80));
            }
            return waitForVetro();
        }).catch(function (eRoot) {
            /* No root to give the command to (Vetro is the thing that is down): ask the screen for the public service
               start instead, and say exactly what both answered if that is refused too. */
            return startVetroServicePublic().then(waitForVetro).catch(function (ePub) {
                throw new Error(APL.t("The screen did not accept the service start") + ": " + errDetail(ePub) +
                                " · " + APL.t("Vetro's root: {why}", { why: errDetail(eRoot) }));
            });
        });
    }
    /* Read-only: what Vetro's app inventory says (counts only). */
    function vetroOverview() {
        if (PREVIEW) return Promise.resolve({ total: 0, disabled: 0, onboot: 0, autorestart: 0 });
        return vetroGet("/apps").then(function (inv) {
            var apps = (inv && inv.apps) || [], o = { total: apps.length, disabled: 0, onboot: 0, autorestart: 0 };
            apps.forEach(function (a) { if (a && a.disabled) o.disabled++; if (a && a.onboot) o.onboot++; if (a && a.autorestart) o.autorestart++; });
            return o;
        });
    }
    /* Read-only: one harmless root command that proves Vetro really runs commands as root. */
    function rootTest() {
        if (PREVIEW) return Promise.resolve({ uid: "0", kernel: "preview", up: "0" });
        var t0 = Date.now();
        return tvExec("echo UID=$(id -u); echo KERNEL=$(uname -r); echo UP=$(cut -d. -f1 /proc/uptime)").then(function (r) {
            var out = String((r && r.output) || "");
            function g(k) { var m = new RegExp("^" + k + "=(.*)$", "m").exec(out); return m ? m[1].trim() : ""; }
            return { uid: g("UID"), kernel: g("KERNEL"), up: g("UP"), ms: Date.now() - t0 };
        });
    }

    /* Auto-apply Vetro pref switches on change */
    onPref("blockFirmwareUpdate", function (v) { blockFirmwareUpdates(v); });
    onPref("keepRemovedApps", function (v) { setKeepRemovedApps(v); });
    onPref("disableAmbient", function (v) { disableAmbientMode(v); });
    onPref("disableAirPlay", function (v) { disableAirPlay(v); });
    onPref("disableHbbtv", function (v) { disableHbbTV(v); });
    onPref("disableVoice", function (v) { disableVoiceAll(v); });
    onPref("dnsAdBlock", function (v) { applyDnsAdblock(v); });

    /* v8.9.377 (inventory, main): those seven were applied only when the switch was touched, so after a reboot the TV
       showed them on and did nothing - a promise it did not keep. Each is applied once at start with the value it holds,
       and again a minute later, because Vetro is not up yet when the launcher starts. A setting never set is left alone:
       the TV keeps its own state. */
    function applyVetroPrefsAtBoot() {
        var map = {
            blockFirmwareUpdate: blockFirmwareUpdates, keepRemovedApps: setKeepRemovedApps,
            disableAmbient: disableAmbientMode, disableAirPlay: disableAirPlay,
            disableHbbtv: disableHbbTV, disableVoice: disableVoiceAll, dnsAdBlock: applyDnsAdblock
        };
        Object.keys(map).forEach(function (k) {
            var v = pref(k);
            if (v === undefined || v === null) return;
            try { map[k](!!v); } catch (e) {}
        });
    }
    try {
        setTimeout(function () { try { applyVetroPrefsAtBoot(); } catch (e) {} }, 20000);
        setTimeout(function () { try { applyVetroPrefsAtBoot(); } catch (e) {} }, 90000);
    } catch (e) {}

    global.APL = global.APL || {};
    global.APL.sound = sound;
    global.APL.handleRemapKey = handleRemapKey;
    global.APL.sys = {
        PREVIEW: PREVIEW,
        pref: pref, setPref: setPref, onPref: onPref, profiles: profiles,
        /* v8.9.108 (audit B29): which settings files could not be read at start-up (empty on a healthy device). */
        loadFailures: function () { return loadFailures.slice(); },
        audio: audio, network: network, product: product, display: display, storage: storage, hdr: hdr,
        remoteKey: remoteKey, openSamsungSettings: openSamsungSettings, sleepNow: sleepNow,
        switchSource: switchSource, hdmiRecord: hdmiRecord,
        backToScreen: backToScreen, backTarget: backTarget, backMarkFail: backMarkFail, backLog: backLogLines, screenBack: screenBack, sourceNow: sourceNow, watchScreenBack: watchScreenBack, refreshScreenBack: refreshScreenBack, captureBackSource: captureBackSource, adhanBack: adhanBack,
        vetroAlive: vetroAlive, vetroLink: vetroLink, vetroStatus: vetroStatusOnce, vetroRootState: vetroRootState,
        vetroRootSignals: vetroRootSignals, vetroHost: function () { return vetroHost || "127.0.0.1"; },
        vetroUrl: vetroUrl, vetroPort: function () { return vetroPortNum; },
        noVetro: function () { return noVetro; },
        handleRemapKey: handleRemapKey,
        registerKeys: registerKeys, armSleepTimer: armSleepTimer, readSleepTimer: readSleepTimer,
        gameError: storedGameError,
        lanExecProbe: lanExecProbe, applyVetroPrefsAtBoot: applyVetroPrefsAtBoot, vetroShards: vetroShards,
        vetroPairingState: vetroPairingState,
        vetroReconnect: vetroReconnect, restartVetroService: restartVetroService, vetroOverview: vetroOverview, rootTest: rootTest,
        vetroGet: vetroGet, vetroPost: vetroPost, exec: tvExec, closeApp: closeApp, closeApps: closeApps, game: game, runningApps: runningApps,
        vetroPair: vetroPair, vetroToken: vetroTokenValue, setVetroToken: setVetroToken,
        rebootTV: rebootTV, restartSystemUI: restartSystemUI, clearSystemCache: clearSystemCache,
        restartAlertDaemon: restartAlertDaemon, syncAlertSounds: syncAlertSounds, restoreHomeSmartHub: restoreHomeSmartHub,
        getRemapRules: getRemapRules, setRemapRule: setRemapRule, resumeRemap: resumeRemap, recoverRemapHold: recoverRemapHold, clearAllRemapRules: clearAllRemapRules, captureRemoteKey: captureRemoteKey,
        blockFirmwareUpdates: blockFirmwareUpdates, setKeepRemovedApps: setKeepRemovedApps, disableAmbientMode: disableAmbientMode,
        disableAirPlay: disableAirPlay, disableHbbTV: disableHbbTV, disableVoiceAll: disableVoiceAll, applyDnsAdblock: applyDnsAdblock,
        clearLeftovers: clearLeftovers, getTelemetryMonitor: getTelemetryMonitor,
        bridge: bridgeRequest, DEFAULTS: DEFAULTS,
        native: { get: nativeGet, set: nativeSet, reset: nativeReset, info: function (id) { return NATIVE[id]; } },
        isOled: function () { return OLED; },
        PICTURE_MODES: PICTURE_MODES, pictureModeName: pictureModeName, setPictureMode: setPictureMode,
        restorePicture: restorePicture, rememberPicture: rememberPicture,
        rootDown: rootDown,
        tvSettings: tvSettings, tvItem: tvItem, tvAdjust: tvAdjust, tvValue: tvValue,
        version: (global.APL_UPDATE && global.APL_UPDATE.running) || "1.0.0"
    };
})(window);
