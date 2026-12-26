/* ============================================================
   apps.js — enumerate installed Tizen apps and launch them.
   Works on the TV (uses window.tizen) and in a desktop browser
   (falls back to DEMO_APPS so you can preview the UI on your PC).
   ============================================================ */
(function (global) {
    "use strict";

    var MY_APP_ID = "APLMusalla.Home";

    /* Apps you told us you actually use — pinned to the front, in this order.
       TizenTube is recognised by its name (see isTizenTube) and always comes first.
       9Ur5IzDKqV.TizenYouTube is Samsung's own YouTube app, not TizenTube. */
    var FAVORITES = [
        "RLG7q8qF4a.dummy",                 // YouTube Dummy -> shown with YouTube icon
        "AquaPlay02.AquaPlay",              // AquaPlay: its widgets show on the dock
        "6YLB5zo9te.HotIptv",               // Hot IPTV
        "org.apps2samsung.overscan",        // Overscan (replaces Samsung Internet when it is installed)
        "org.tizen.browser"                 // Samsung Internet
    ];
    var OVERSCAN = "org.apps2samsung.overscan";
    /* v8.9.342 (his request, 26 Dec): a tile in the row that opens Samsung's own main screen. The TV
       belongs to this launcher, so the route has to work while THIS app is the default one - that is
       the point of it: a way out of the launcher that does not need the TV's own menu. */
    var SAMSUNG_TILE = "apl.samsunghome";
    var SAMSUNG_HOME = "org.tizen.samsungmenu";       /* Samsung's own main screen on Tizen TVs */
    var SAMSUNG_HOME_ALT = "org.tizen.samsung.applauncher";
    var samsungStatus = { ok: null, route: "", why: "", at: 0, pending: false, tries: [] };
    function lastSamsungStatus() { return { ok: samsungStatus.ok, route: samsungStatus.route, why: samsungStatus.why, at: samsungStatus.at, pending: !!samsungStatus.pending, tries: samsungStatus.tries || [] }; }
    function samsungSave() {
        try { global.localStorage.setItem("apl.samsungHome", JSON.stringify(samsungStatus)); } catch (eS) {}
    }
    /* v8.9.344: the wait is 30 s and it runs in the background, so the screen has to say that something
       is happening - otherwise a slow root route looks like a press that did nothing. A small line at the
       bottom, and a class on the tile itself, for as long as any route is working. */
    function samsungWorking(on) {
        try {
            var doc = global.document;
            if (!doc || !doc.body) return;
            var el = doc.getElementById("apl-samsung-opening");
            if (on) {
                if (!el) {
                    el = doc.createElement("div");
                    el.id = "apl-samsung-opening";
                    el.setAttribute("style", "position:fixed;left:50%;transform:translateX(-50%);bottom:56px;z-index:99999;padding:10px 18px;border-radius:999px;background:rgba(0,0,0,.72);color:#fff;font:600 15px/1.2 system-ui,sans-serif;pointer-events:none;");
                    doc.body.appendChild(el);
                }
                el.textContent = global.APL.t("Opening Samsung's screen…");
            } else if (el && el.parentNode) {
                el.parentNode.removeChild(el);
            }
            var tile = doc.querySelector('[data-app-id="' + SAMSUNG_TILE + '"]');
            if (tile && tile.classList) tile.classList[on ? "add" : "remove"]("is-opening");
        } catch (eW) {}
    }
    function samsungNote(ok, route, why) {
        samsungStatus = {
            ok: !!ok, route: String(route || ""), why: String(why || ""), at: Date.now(),
            pending: false, tries: samsungStatus.tries || []
        };
        samsungSave();
        samsungWorking(false);
    }
    /* Three routes, tried in order, each only when the one before it failed:
         1. the app itself, through the Tizen application manager (works whether or not this launcher
            is the default - it launches a different app);
         2. the same app through the root app_launcher, for a firmware where the manager refuses it;
         3. the alternative Samsung menu id, for a firmware that names it differently.
       Whichever answers first wins, and the attempt and the outcome are written down for Settings. */
    function openSamsungHome() {
        /* a new press starts a new attempt: what is kept is the list of routes tried this time, and the
           record says "pending" until a route answers or the chain ends */
        samsungStatus = { ok: null, route: "", why: "", at: Date.now(), pending: true, tries: [] };
        samsungSave();
        samsungWorking(true);
        var lateRun = null;   /* the root command keeps running after its route is cut; see below */
        var routes = [
            { name: "tizen-launch", run: function () { return launchApp(SAMSUNG_HOME); } },
            { name: "root-app_launcher", run: function () {
                /* v8.9.344: the bridge's own root command was measured at ~25 s on his screen, so the
                   wait here is 30 s - a shorter one cut a route that was still working. The wait is in
                   the background: the press has already returned and the screen is usable meanwhile. */
                var run = global.APL.sys.exec("app_launcher -s " + SAMSUNG_HOME + " 2>&1").then(function (r) {
                    var out = String((r && r.output) || "");
                    if (!/launch|already/i.test(out)) throw new Error(out.slice(0, 120) || "no answer from app_launcher");
                });
                lateRun = run;
                return new Promise(function (ok, no) {
                    var done = false;
                    var t = setTimeout(function () { if (done) return; done = true; no(new Error("no answer in 30 s")); }, 30000);
                    run.then(function () { if (done) return; done = true; clearTimeout(t); ok(); },
                             function (e) { if (done) return; done = true; clearTimeout(t); no(e); });
                });
            } },
            { name: "alt-id", run: function () { return launchApp(SAMSUNG_HOME_ALT); } }
        ];
        var why = [];
        function attempt(i) {
            if (i >= routes.length) {
                var reason = why.join(" · ").slice(0, 200);
                samsungNote(false, "", reason);
                /* v8.9.345: what he sees carries no technical detail - the reason lives in the record
                   and in the Settings row, not on the screen in front of him. */
                return Promise.reject(new Error(global.APL.t("If the screen did not open, press again")));
            }
            return routes[i].run().then(function () { samsungNote(true, routes[i].name, ""); return routes[i].name; },
                function (e) {
                    why.push(routes[i].name + ": " + String((e && (e.message || e)) || "failed").slice(0, 60));
                    samsungStatus.tries = why.slice();      /* v8.9.344: every route tried, not only the last */
                    samsungSave();
                    return attempt(i + 1);
                });
        }
        /* v8.9.344: the chain runs in the background. The press returns at once, so a slow root route
           never holds the row or stops him moving around the screen; the reason appears once every
           route has finished, never at the first interruption. */
        attempt(0).then(function () { return null; }, function (e) {
            try { if (global.APL.toast) global.APL.toast(String((e && e.message) || e)); } catch (eT) {}
            /* and if the cut root command answers afterwards, the record turns to success - the screen
               did open, so it must not stay written down as a failure */
            if (lateRun) {
                lateRun.then(function () {
                    if (samsungStatus.ok === true) return;
                    samsungNote(true, "root-app_launcher (late)", "");
                    try { if (global.APL.toast) global.APL.toast(global.APL.t("Samsung's screen opened.")); } catch (eL) {}
                }, function () {});
            }
            return null;
        });
        return Promise.resolve("started");
    }
    /* The PC preview and the online demo: a dock anyone could have (TizenTube, then these), not the
       favourites of the screen this launcher was made on. */
    var DEMO_FAVORITES = ["RLG7q8qF4a.dummy", "demo.netflix", "demo.prime", "demo.disney", "demo.appletv"];
    function favorites() { return hasTizen() ? FAVORITES : DEMO_FAVORITES; }

    /* Nicer names + accent colours for known apps. Everything else
       falls back to its Tizen name + a neutral accent. */
    var TIZENTUBE = { name: "TizenTube", accent: "#1fb6e6", eyebrow: "VIDEO", tile: "images/tile-tizentube.png", live: "youtube" };
    var YOUTUBE_DUMMY = { key: "youtube", name: "YouTube", accent: "#ff0000", eyebrow: "VIDEO", tile: "images/apps/youtube-tile.png", live: "youtube" };
    /* TizenTube: by its name (TizenTube, TizenTube Cobalt…) or its package xvvl3S1TT1. */
    function isTizenTube(id, name) { return /tizen ?tube/i.test(String(name || "")) || /^xvvl3S1TT1\./.test(id); }
    /* YouTube Dummy (RLG7q8qF4a.dummy or third-party app named "dummy" / "YouTube Dummy") -> YouTube tile & name */
    function isDummyYouTube(id, name) {
        var sId = String(id || "");
        if (/^RLG7q8qF4a\.dummy$/i.test(sId)) return true;
        if (!/^(com\.samsung\.|org\.tizen\.|com\.tizen\.|tizen\.|dir\.|org\.volt\.|samsung\.)/i.test(sId) && /\.dummy$/i.test(sId)) return true;
        var n = String(name || "").trim();
        return /^(youtube\s*|yt\s*)?dummy$/i.test(n);
    }
    var META = {
        "AquaPlay02.AquaPlay":            { eyebrow: "TELEVISION", live: "trending" },
        "xvvl3S1bvH.TizenBrewStandalone": { name: "TizenBrew",  accent: "#1fb6e6", eyebrow: "APPS", tile: "images/tile-tizenbrew.png", live: "youtube" },
        "6YLB5zo9te.HotIptv":             { name: "Hot IPTV",   accent: "#ff7a1a", eyebrow: "TELEVISION",   tile: "images/tile-hotiptv.png", live: "trending" },
        "org.apps2samsung.overscan":      { name: "Overscan",   accent: "#2b6fff", eyebrow: "BROWSER" },
        "org.tizen.browser":              { name: "Internet",   accent: "#2b6fff", eyebrow: "BROWSER",      tile: "images/tile-internet.png" },
        "org.tizen.browser.wrt":          { name: "Internet",   accent: "#2b6fff", eyebrow: "BROWSER",      tile: "images/tile-internet.png" }
    };

    /* Catalogue of common apps (catalog.js, generated by tools/art).
       Recognised by Tizen id, else by name: the ids of
       Samsung apps vary by country, their names don't. */
    var CAT_BY_ID = {}, CAT_BY_NAME = [], CAT_BY_KEY = {};
    (global.APL_CATALOG || []).forEach(function (c) {
        CAT_BY_KEY[c.key] = c;
        (c.ids || []).forEach(function (id) { CAT_BY_ID[id] = c; });
        (c.match || []).forEach(function (re) {
            try { CAT_BY_NAME.push({ re: new RegExp(re, "i"), c: c }); } catch (e) {}
        });
    });

    var VETRO = { name: "Vetro", accent: "#3b6fd8", eyebrow: "SYSTEM" };
    var STORE = { name: "App Store", accent: "#1c6ef2", eyebrow: "APPS" };
    // Samsung's own store ids only: a third-party app whose id ends in ".Store" (Apps2Samsung's
    // TV-Store, A2STVStore.Store) is an app of its own, not a second App Store tile to drop.
    var STORE_ID = /^com\.samsung\.[\w.]*\.store$|^com\.samsungapps\.|^org\.volt\.apps$/i;

    /* v8.9.313: one place decides what the store is, used by every rule below.
       STORE_ID's second alternative is anchored to the com.samsungapps. prefix, so a third-party id
       that merely contains the word (com.example.samsungapps) is an app of its own, not the store.
       Inside that namespace only an id whose last part is store, tvstore, appstore or a store counts
       as the store: com.samsungapps.something, .restore, .datastore, .storemanager and the like are
       Samsung services, and they stay in Settings > Apps > System Components instead of becoming a
       second App Store tile that opens something else. */
    function isStoreId(id) {
        if (!STORE_ID.test(id)) return false;
        if (/^com\.samsungapps\./i.test(id) && !/(^|\.)(?:tv|app|a)?store$/i.test(id)) return false;
        return true;
    }

    function lookup(id, name) {
        if (isTizenTube(id, name)) return TIZENTUBE;
        if (isDummyYouTube(id, name)) return CAT_BY_KEY.youtube || YOUTUBE_DUMMY;
        if (META[id]) return META[id];            // favourites: always take priority
        if (/^vetrotvapp/i.test(id) || /^vetro$/i.test(String(name || "").trim())) return CAT_BY_KEY.vetro || VETRO;
        if (isStoreId(id)) return CAT_BY_KEY.appstore || STORE;
        if (CAT_BY_ID[id]) return CAT_BY_ID[id];
        var n = String(name || "").trim();
        for (var i = 0; i < CAT_BY_NAME.length; i++) {
            if (CAT_BY_NAME[i].re.test(n)) return CAT_BY_NAME[i].c;
        }
        return {};
    }

    /* Hide known system/placeholder entries even if they report show=true. */
    var BLOCKLIST = {};
    [MY_APP_ID].forEach(function (id) { BLOCKLIST[id] = true; });

    /* Only REAL applications: not Samsung's services, plugins and
       internal screens (Channel-list, SAFCommonPlugin, Setting…). */
    /* v8.9.310: com.sec. is Samsung's own namespace too - Samsung Push Service, the preinstalled
       browser and the rest live there - and it was missing, so the widened rule below could let a
       Samsung service into the app row. com.samsungapps. and com.sec.android. are the same family.
       The store is matched by STORE_ID before this line, so it is still kept. */
    var SYSTEM_ID = /^(com\.samsung\.|com\.sec\.|com\.samsungapps\.|org\.tizen\.|com\.tizen\.|tizen\.|dir\.|org\.volt\.|samsung\.)/i;
    var TECH_NAME = /plugin|provider|service|display|daemon|agent|widget|^setting$|channel-?list|multifunction/i;
    /* Samsung's preinstalled streaming apps, under Samsung ids and so filtered out with its services: the
       real apps, not the "-dummy" entries that stand for them in Samsung's home. Apple TV is aria-video.
       Reported on Tizen 6.5 (issue #21); the same ids on the M8. Netflix too (org.tizen.netflix-app, on the
       M8 and an S95C reported on Reddit): it was missing from the Home Screen and from Show on Home Screen. */
    var PRELOADED = ["org.tizen.primevideo", "com.samsung.tv.aria-video", "org.tizen.netflix-app"];
    /* Not com.samsung.tv.tvPlusDeeplinker, Samsung TV Plus's entry on Tizen 6.5: launched alone it doesn't
       open TV Plus (#21). The Samsung TV Plus app from the store (HEPsqFNie0.tvplusstandalone) is listed. */
    function isRealApp(id, name, show) {
        if (FAVORITES.indexOf(id) !== -1 || isTizenTube(id, name) || isDummyYouTube(id, name)) return true;
        if (PRELOADED.indexOf(id) !== -1) return true;
        if (/^org\.tizen\.browser/.test(id)) return true;
        if (/^vetrotvapp/i.test(id) || /^vetro$/i.test(String(name || "").trim())) return true;
        if (isStoreId(id)) return true;                                    // Samsung App Store
        var n = String(name || "").trim();
        for (var k = 0; k < CAT_BY_NAME.length; k++) {                     // apps known to the catalogue
            var c = CAT_BY_NAME[k].c;
            if (!CAT_BY_NAME[k].re.test(n)) continue;
            if (c.hide) return false;                                      // SmartThings: never
            if (c.system || !SYSTEM_ID.test(id)) return true;              // Samsung TV Plus: a Samsung app to keep
        }
        if (SYSTEM_ID.test(id)) return false;
        if (TECH_NAME.test(String(name || ""))) return false;
        if (CAT_BY_ID[id]) return true;
        if (/^[A-Za-z0-9]{10}\.[A-Za-z0-9._-]+$/.test(id)) return true;   // Store apps and installed apps (v8.9.97: ids with more dots too, the same shape launchDeepLink accepts)
        /* v8.9.309: an app installed from a computer or a community catalogue (Apps2Samsung and the
           like) has a perfectly valid Tizen id whose first part is not ten characters -
           co.tbrkr.herald.tv, for one. The store-shaped rule above missed every one of them, so a
           newly installed app was filed as a system component and never appeared (his 25 Dec
           report). A valid id, already marked to appear in the menu, is a real app. */
        if (show && /^[A-Za-z0-9][A-Za-z0-9_-]*(\.[A-Za-z0-9][A-Za-z0-9_-]*)+$/.test(id)) return true;
        if (/^\d{9,14}$/.test(id)) return true;                         // Samsung apps from the Store (Netflix…)
        return false;
    }

    /* Demo set used only when window.tizen is absent (PC preview). */
    var DEMO_APPS = [
        // TizenBrew: the launcher shows it as TizenTube (one tile, as on a screen)
        { id: "xvvl3S1bvH.TizenBrewStandalone", name: "TizenBrew", icon: null },
        { id: "RLG7q8qF4a.dummy",               name: "dummy",     icon: null },
        { id: "org.tizen.browser",              name: "Internet",  icon: null },
        { id: "demo.crunchyroll", name: "Crunchyroll", icon: null },
        { id: "demo.twitch",      name: "Twitch",      icon: null },
        // Examples for the PC preview
        { id: "IkWsFHtOY9.Stremio",       name: "Stremio",     icon: null },
        { id: "kIciSQlYEM.plex",          name: "Plex",        icon: null },
        // Common Samsung apps (recognised by their name)
        { id: "demo.netflix",   name: "Netflix",          icon: null },
        { id: "demo.prime",     name: "Prime Video",      icon: null },
        { id: "demo.disney",    name: "Disney+",          icon: null },
        { id: "demo.appletv",   name: "Apple TV",         icon: null },
        { id: "demo.spotify",   name: "Spotify",          icon: null },
        { id: "demo.tvplus",    name: "Samsung TV Plus",  icon: null },
        { id: "demo.canal",     name: "CANAL+",           icon: null },
        { id: "demo.tf1",       name: "TF1+",             icon: null },
        { id: "demo.m6",        name: "M6+",              icon: null },
        { id: "demo.arte",      name: "arte",             icon: null },
        { id: "demo.max",       name: "HBO Max",          icon: null },
        { id: "demo.music",     name: "Apple Music",      icon: null },
        { id: "demo.xbox",      name: "Xbox",             icon: null },
        { id: "TSLinkTV01.TizenSteamLink", name: "Tizen Steam Link", icon: null },
        { id: "MoonLightS.MoonlightWasm",  name: "Moonlight",        icon: null },
        { id: "demo.ligue1",    name: "Ligue 1+",         icon: null },
        { id: "com.samsung.tv.store", name: "Apps", icon: null },
        { id: "vetrotvapp.ui",  name: "Vetro",            icon: null }
    ];

    /* A Samsung service, plugin or internal screen that still reports show=true. It used to be
       dropped outright: nothing could bring it back if the filter was wrong. It is now kept with
       system:true and hidden from the Home Screen (launcher.js), with Settings › Apps ›
       System Components to show it again. Nothing is deleted or disabled on the screen. */
    var NEVER_FILTER = /^(org\.tizen\.browser|vetrotvapp|com\.samsung\.tv\.store)/i;
    function looksLikeSystem(id, name) {
        if (isDummyYouTube(id, name)) return false;
        if (!SYSTEM_ID.test(id)) return false;
        if (NEVER_FILTER.test(id)) return false;
        if (FAVORITES.indexOf(id) !== -1 || isTizenTube(id, name)) return false;
        if (PRELOADED.indexOf(id) !== -1) return false;
        if (/^org\.tizen\.browser/.test(id)) return false;
        if (isStoreId(id)) return false;
        var n = String(name || "").trim();
        for (var k = 0; k < CAT_BY_NAME.length; k++) {
            var c = CAT_BY_NAME[k].c;
            if (!CAT_BY_NAME[k].re.test(n)) continue;
            if (c.system) return false;                 // Samsung TV Plus and other real apps
        }
        if (CAT_BY_ID[id]) return false;                // apps the catalogue knows
        return true;
    }

    function hasTizen() {
        return typeof global.tizen !== "undefined" &&
               global.tizen.application &&
               typeof global.tizen.application.getAppsInfo === "function";
    }

    /* Images: on the screen, or on GitHub if they come from an update (boot.js) */
    function asset(p) { return p && global.APL_ASSET ? global.APL_ASSET(p) : p; }

    var iconsRaw = null, iconsMap = {};
    function decorate(app) {
        var m = lookup(app.id, app.name);
        var custom = null;
        try {
            var rawIcons = global.localStorage.getItem("apl.customIcons") || "{}";
            if (rawIcons !== iconsRaw) { iconsMap = JSON.parse(rawIcons) || {}; iconsRaw = rawIcons; }   /* v8.9.97: parsed once per change, not once per app */
            var customMap = iconsMap;
            custom = customMap[app.id] || null;
            /* v8.7.88: two bundled tiles became lossless WebP; an icon chosen before keeps working */
            if (typeof custom === "string") custom = custom.replace(/images\/apps\/prayer-tile(-mosque)?\.png$/, "images/apps/prayer-tile$1.webp");
        } catch (e) {}
        return {
            id: app.id,
            name: m.name || app.name || app.id,
            icon: app.icon || null,
            accent: m.accent || app.accent || null,
            eyebrow: global.APL.t(m.eyebrow || "APP"),
            tile: custom || asset(m.tile) || null,
            customTile: !!custom,
            key: m.key || null,
            live: m.live || null,             // "youtube" for TizenTube             // full-frame artwork of the tile (like tvOS icons)
            favorite: favorites().indexOf(app.id) !== -1 || isTizenTube(app.id, app.name) || isDummyYouTube(app.id, app.name)
        };
    }

    /* Favourites first (in declared order), then the rest alphabetically. */
    /* v8.9.97: one collator for the whole sort (localeCompare with options built a new one for every comparison) */
    var COLL = null, collLoc = null;
    function cmpName(x, y) {
        var loc = global.APL.locale;
        if (!COLL || collLoc !== loc) {
            collLoc = loc;
            try { COLL = new global.Intl.Collator(loc, { sensitivity: "base" }); } catch (e) { COLL = { compare: function (p, q) { return String(p).localeCompare(String(q), loc, { sensitivity: "base" }); } }; }
        }
        return COLL.compare(x, y);
    }
    function order(apps) {
        var favRank = {};
        favorites().forEach(function (id, i) { favRank[id] = i; });
        apps.forEach(function (a) {
            if (a.name === "TizenTube") favRank[a.id] = -2;
            else if (isDummyYouTube(a.id, a.name)) favRank[a.id] = -1;
        });
        return apps.slice().sort(function (a, b) {
            var fa = (a.id in favRank), fb = (b.id in favRank);
            if (fa && fb) return favRank[a.id] - favRank[b.id];
            if (fa) return -1;
            if (fb) return 1;
            return cmpName(a.name, b.name);
        });
    }

    /* A single App Store tile: the screen sometimes lists two entries for the Samsung
       store (the store and the old Apps panel). com.samsung.tv.store is kept. */
    function dedupe(apps) {
        var stores = apps.filter(function (a) { return isStoreId(a.id); });
        if (stores.length < 2) return apps;
        var keep = stores.filter(function (a) { return a.id === "com.samsung.tv.store"; })[0] || stores[0];
        return apps.filter(function (a) { return !isStoreId(a.id) || a === keep; });
    }

    /* v8.7.57: the last list of apps the screen gave (id, name, icon only), kept so the next start can draw the
       Home Screen at once instead of waiting 8 to 9 s for the screen's answer. loadApps() still runs and its answer replaces
       it. Any problem here returns null: the launcher then waits for the screen exactly as before. */
    var APPS_CACHE = "apl.appsCache.v1";
    function saveAppCache(raw, rawSystems) {
        try { global.localStorage.setItem(APPS_CACHE, JSON.stringify({ t: Date.now(), apps: raw, sys: rawSystems })); } catch (e) {}
    }
    function cachedApps() {
        try {
            if (!hasTizen()) return null;
            var c = JSON.parse(global.localStorage.getItem(APPS_CACHE) || "null");
            if (!c || !c.apps || !c.apps.length || c.apps.length > 1500) return null;
            if (!c.t || Date.now() - c.t > 30 * 86400000) return null;   /* v8.9.97: a cache older than 30 days is not drawn */
            var apps = [], systems = [], i, a;
            for (i = 0; i < c.apps.length; i++) {
                a = c.apps[i];
                if (!a || typeof a.id !== "string" || !a.id) continue;
                apps.push(decorate({ id: a.id, name: a.name, icon: a.icon }));
            }
            if (!apps.length) return null;
            var sy = c.sys || [];
            for (i = 0; i < sy.length; i++) {
                a = sy[i];
                if (!a || typeof a.id !== "string" || !a.id) continue;
                var d = decorate({ id: a.id, name: a.name, icon: a.icon });
                d.system = true;
                systems.push(d);
            }
            systemApps = systems;
            overscanInstalled = apps.some(function (x) { return x.id === OVERSCAN; });
            if (overscanInstalled) apps = apps.filter(function (x) { return !/^org\.tizen\.browser/.test(x.id); });
            return order(dedupe(apps));
        } catch (e) { return null; }
    }

    /* v8.9.147: the screen's list of apps is asked for three times before the Home Screen gives up on it.
       On the TV this was reported from (QA55QN85BAUXG, Tizen 6.5, firmware T-PTMUABC-1722.1) getAppsInfo took the
       question and never answered it: the launcher waited on the splash for good, and Vetro's own probe reports the
       same call as "No answer in time: Installed apps" (it gives it 8 s). Each try here gets 5 s, with 1 s and 2 s
       between them, so the worst case is 18 s and never a screen that waits forever. A late answer still counts: the
       callback of a try that already timed out settles the whole sequence, so a slow screen is not asked for nothing. */
    var APPS_TRIES = 3, APPS_TRY_MS = 5000, APPS_GAPS = [1000, 2000];
    /* The last outcome, for Settings and the error log: { ok, tries, ms, reason, at }. */
    var appsStatus = { ok: null, tries: 0, ms: 0, reason: "", at: 0 };

    function errName(e) {
        if (!e) return "no reason given";
        var out = [];
        if (e.name) out.push(String(e.name));
        if (e.code !== undefined && e.code !== null && String(e.code) !== "") out.push("code " + e.code);
        var m = e.message ? String(e.message) : "";
        if (m && out.indexOf(m) === -1) out.push(m);
        return out.length ? out.join(" · ") : String(e);
    }

    function appsInfo(tries, tryMs, gaps) {
        tries = tries || APPS_TRIES; tryMs = tryMs || APPS_TRY_MS; gaps = gaps || APPS_GAPS;
        return new Promise(function (resolve, reject) {
            var done = false, made = 0, started = Date.now(), guard = null;
            function settle(ok, value, why) {
                if (done) return;
                done = true;
                if (guard) { try { clearTimeout(guard); } catch (e) {} }
                appsStatus = { ok: !!ok, tries: made, ms: Date.now() - started, reason: why || "", at: Date.now() };
                if (ok) resolve(value); else reject(new Error(why));
            }
            function attempt(n) {
                made = n;
                guard = setTimeout(function () {
                    if (done) return;
                    if (n >= tries) {
                        settle(false, null, "no answer after " + n + (n === 1 ? " try" : " tries") +
                                             " (" + Math.round((Date.now() - started) / 1000) + " s)");
                        return;
                    }
                    setTimeout(function () { if (!done) attempt(n + 1); }, gaps[n - 1] || 1000);
                }, tryMs);
                try {
                    global.tizen.application.getAppsInfo(function (list) { settle(true, list || [], ""); },
                                                       function (e) { settle(false, null, "the screen refused: " + errName(e)); });
                } catch (e) { settle(false, null, "the call threw: " + errName(e)); }
            }
            attempt(1);
        });
    }

    /* The answer, turned into the Home Screen's list. Unchanged from v8.9.146 apart from being a function of its own. */
    function fromList(list) {
        var apps = [], systems = [], rawApps = [], rawSys = [];
        for (var i = 0; i < list.length; i++) {
            var a = list[i];
            // `show:true` == meant to appear in the real Samsung menu.
            // This is what strips the ~250 internal services.
            if (!a.show && !isDummyYouTube(a.id, a.name)) continue;
            if (BLOCKLIST[a.id]) continue;
            if (!isRealApp(a.id, a.name, a.show)) {
                // Kept aside, not dropped: Settings › Apps › System Components shows it again
                if (looksLikeSystem(a.id, a.name)) {
                    var sy = decorate({ id: a.id, name: a.name, icon: a.iconPath });
                    sy.system = true;
                    systems.push(sy);
                    rawSys.push({ id: a.id, name: a.name, icon: a.iconPath });
                }
                continue;
            }
            apps.push(decorate({ id: a.id, name: a.name, icon: a.iconPath }));
            rawApps.push({ id: a.id, name: a.name, icon: a.iconPath });
        }
        systemApps = systems;
        // A screen that answers with nothing gets nothing: the demo apps are for the PC
        // preview only. Showing them here made the launcher look populated when the
        // enumeration had in fact failed.
        if (!apps.length) return [];
        /* v8.9.342: the way out of the launcher sits first in the row, built like every other tile so
           focus, size and navigation are the same code path. It goes on the live list only - the saved
           list is kept exactly as it was read, and this tile is not an installed app anyway. */
        apps.unshift(decorate({ id: SAMSUNG_TILE, name: "Samsung", icon: null, tile: "images/apps/samsung-home-tile.png" }));
        // Overscan takes the place of Samsung Internet
        overscanInstalled = apps.some(function (a) { return a.id === OVERSCAN; });
        if (overscanInstalled) apps = apps.filter(function (a) { return !/^org\.tizen\.browser/.test(a.id); });
        saveAppCache(rawApps, rawSys);        // v8.7.57: the last list, to draw the Home Screen at once at the next start
        return order(dedupe(apps));
    }

    /* v8.9.147: an unanswered list is said out loud, and the last saved list is what the Home Screen keeps.
       An empty Home Screen drawn from no answer at all looked like "the apps are gone". */
    function appsFailed(err) {
        var st = appsStatus, cached = cachedApps();
        var reason = (st && st.reason) || (err && err.message) || "no answer";
        try { if (global.APL_ERRLOG && global.APL_ERRLOG.push) global.APL_ERRLOG.push("apps", "app list: " + reason, "apps.loadApps"); } catch (e) {}
        try {
            if (global.APL.toast) {
                global.APL.toast(global.APL.t("The screen did not answer the app list after {n} tries ({s} s)", {
                    n: (st && st.tries) || APPS_TRIES, s: Math.round(((st && st.ms) || 0) / 1000)
                }) + " — " + (cached && cached.length ? global.APL.t("showing the last list the screen gave")
                                                      : global.APL.t("no saved list: the screen gave no apps")), true);
            }
        } catch (eT) {}
        return cached || [];
    }

    function loadApps(opts) {      /* opts only shortens the retry for tests; every caller passes nothing */
        if (!hasTizen()) return Promise.resolve(order(DEMO_APPS.map(decorate)));
        return appsInfo(opts && opts.tries, opts && opts.ms, opts && opts.gaps).then(function (list) {
            try { return fromList(list); } catch (e) { return appsFailed(e); }
        }, function (err) { return appsFailed(err); });
    }

    /* The last outcome of the app list, read by Settings › Apps and the Error Report. */
    function lastAppsStatus() { return { ok: appsStatus.ok, tries: appsStatus.tries, ms: appsStatus.ms, reason: appsStatus.reason, at: appsStatus.at }; }

    /* Websites added as apps (they open in Internet). The list is
       personal: "webApps" in js/keys.local.js (never published), filled in
       by APL Launcher Setup. E.g.: webApps: [{ name: "My site", url: "https://example.com/" }] */
    function slug(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

    var overscanInstalled = false;
    var systemApps = [];
    /* Overscan receives no address at launch: it reads the page to start on from its settings
       file. We write it there (without changing the file's owner), then restart it.
       Already open on that site: it resumes as it was, video included. */
    var OVERSCAN_SETTINGS = "/opt/usr/home/owner/apps_rw/" + OVERSCAN + "/data/settings.tsv";
    var overscanUrl = null;
    function openInOverscan(url) {
        if (!/^https?:\/\/[^\s'"\\]+$/.test(url)) return Promise.reject(new Error(global.APL.t("Invalid address")));
        return global.APL.sys.runningApps().then(function (ids) {
            if (overscanUrl === url && ids.indexOf(OVERSCAN) !== -1) return launchApp(OVERSCAN);
            overscanUrl = url;
            var F = OVERSCAN_SETTINGS;
            var cmd = "app_launcher -k " + OVERSCAN + " >/dev/null 2>&1; " +
                "touch '" + F + "'; chown owner:system_share '" + F + "'; chsmack -a 'User::Pkg::" + OVERSCAN + "' '" + F + "'; " +
                "{ grep -vE '^(startup|hints)' '" + F + "'; echo 'hints\t0'; echo 'startupMode\turl'; echo 'startupUrl\t" + url + "'; } > /tmp/apl-overscan.tsv; " +
                "cat /tmp/apl-overscan.tsv > '" + F + "'; rm -f /tmp/apl-overscan.tsv; app_launcher -s " + OVERSCAN + " >/dev/null 2>&1; true";
            return global.APL.sys.exec(cmd).then(function () {});
        });
    }

    function openUrl(url) {
        if (overscanInstalled) return openInOverscan(url);
        return new Promise(function (resolve, reject) {
            if (!hasTizen() || !global.tizen.ApplicationControl || !global.tizen.application.launchAppControl) {
                reject(new Error(global.APL.t("PC preview: would open {url} in Internet", { url: url })));
                return;
            }
            var ctl = new global.tizen.ApplicationControl("http://tizen.org/appcontrol/operation/view", url, null, null, null);
            global.tizen.application.launchAppControl(ctl, "org.tizen.browser", function () { resolve(); }, function () {
                // Fallback: the browser chosen by the screen
                global.tizen.application.launchAppControl(ctl, null, function () { resolve(); },
                    function (e) { reject(new Error((e && e.message) || global.APL.t("Can't open Internet"))); });
            });
        });
    }

    function webApps() {
        var list = (global.APL_KEYS && global.APL_KEYS.webApps) || [];
        return list.filter(function (w) { return w && w.name && /^https?:\/\//.test(w.url || ""); }).map(function (w, wi) {
            var a = decorate({ id: "web." + (slug(w.name) || ("x" + wi)), name: w.name, icon: null });   /* v8.9.97: an Arabic-only name has no ASCII slug; the index keeps each id unique */
            a.virtual = true; a.web = true; a.url = w.url; a.live = w.live || a.live;
            a.run = function () {
                openUrl(w.url).catch(function (e) { if (global.APL.toast) global.APL.toast(e.message); });
            };
            return a;
        });
    }

    /* v8.9.346: every way this can be answered - the Tizen callbacks, runningApps, resumeApp - can stay
       silent for good (the same firmware that never called back from getAppsInfo). A silent call used to
       leave the caller waiting forever: on the Samsung tile that meant the "opening" line stayed on the
       screen and no other route was ever tried. Forty seconds is longer than a launch needs and short
       enough that the next route still matters. */
    var LAUNCH_WAIT_MS = 40000;
    function launchApp(id) {
        /* v8.9.342: the Samsung tile is not an installed app - it is the way back to the TV's own
           screen, so it takes the route chain instead of a plain launch. */
        if (id === SAMSUNG_TILE) return openSamsungHome();
        var work = new Promise(function (resolve, reject) {
            if (!hasTizen() || typeof global.tizen.application.launch !== "function") {
                reject(new Error(global.APL.t("PC preview: launch unavailable ({id})", { id: id })));
                return;
            }
            function plain() {
                global.tizen.application.launch(id, function () { resolve(); },
                    function (e) { reject(new Error((e && e.message) || global.APL.t("Can't launch the app"))); });
            }
            // Already open: it comes back as it was. Without SkipReload, the screen reloads
            // the whole web app (and TizenTube starts over from scratch through TizenBrew).
            global.APL.sys.runningApps().then(function (ids) {
                if (ids.indexOf(id) === -1) { plain(); return; }
                resumeApp(id, resolve, plain);
            }, plain);
        });
        /* the wait itself, inside launchApp so every caller gets it, not only the Samsung chain */
        return new Promise(function (resolve, reject) {
            var done = false;
            var t = setTimeout(function () {
                if (done) return;
                done = true;
                /* v8.9.347: the app's id stays in the technical log, not in the words he reads - the
                   message reaches him through toast(err.message) in six places in launcher.js. */
                try { if (global.APL_ERRLOG && global.APL_ERRLOG.push) global.APL_ERRLOG.push("apps", "launch: no answer for " + id, "apps.launchApp"); } catch (eL) {}
                reject(new Error(global.APL.t("The screen did not answer when launching")));
            }, LAUNCH_WAIT_MS);
            work.then(function () { if (done) return; done = true; clearTimeout(t); resolve(); },
                      function (e) { if (done) return; done = true; clearTimeout(t); reject(e); });
        });
    }
    /* An item from the app's own Smart Hub rows, opened the way Samsung's home opens its tiles: the
       tile's data in PAYLOAD, operation eden_resume. Apps read it at start-up only (a running Plex comes
       to the front but stays where it was), so a running app starts again. As root, through Vetro:
       the payload goes base64, Vetro doubles backslashes. */
    function launchDeepLink(id, data) {
        if (!/^[A-Za-z0-9]{10}[.][A-Za-z0-9._-]+$/.test(id)) return Promise.reject(new Error(global.APL.t("Can't launch the app")));
        var b64 = global.btoa(unescape(encodeURIComponent(JSON.stringify({ values: data }))));
        var bin = "/opt/usr/apps/" + id.split(".")[0] + "/bin/" + id;
        return global.APL.sys.exec("for p in $(ps -eo pid,args | awk '$2 == \"" + bin + "\" {print $1}'); do kill $p; done; sleep 1; " +
            "P=$(printf '%s' '" + b64 + "' | base64 -d); " +
            "app_launcher -s " + id + " __APP_SVC_OP_TYPE__ http://samsung.com/appcontrol/operation/eden_resume PAYLOAD \"$P\" 2>&1 | tail -1").then(function (r) {
            if (!/launched/.test(String(r.output || ""))) throw new Error(global.APL.t("Can't launch the app"));
        });
    }
    function resumeApp(id, ok, failed) {
        try {
            var T = global.tizen;
            var ctl = new T.ApplicationControl("http://tizen.org/appcontrol/operation/default", null, null, null,
                                               [new T.ApplicationControlData("SkipReload", ["Yes"])]);
            T.application.launchAppControl(ctl, id, function () { ok(); }, failed);
        } catch (e) { failed(); }
    }

    /* TizenTube without going through TizenBrew's screen. If it is already running, it comes back as it
       was, video included. Otherwise TizenBrew starts, restarts itself in debug mode (the screen briefly
       goes back through Samsung's home), then waits for the module to be chosen: the screen makes that
       choice itself (the launcher, in the background, can no longer do anything at that point). */
    var BREW = "xvvl3S1bvH.TizenBrewStandalone";
    function tubeWatcher() {
        return "(n=0; seen=0; while [ $n -lt 40 ]; do sleep 1; n=$((n+1)); " +
            "a=$(vconftool get memory/appfw/current_fullscreen_appid 2>/dev/null); " +
            "case \"$a\" in " +
            "*csfs*|*home.sidebar*|*coba.newhome*|*home.media*) seen=1; app_launcher -s " + MY_APP_ID + ";; " +
            "*TizenBrew*) if [ $seen = 1 ] || [ $n -ge 12 ]; then sleep 4; input_keyevent Down; sleep 1; input_keyevent Return; break; fi;; " +
            "esac; done) >/dev/null 2>&1 &";
    }
    function launchTizenTube() {
        return global.APL.sys.runningApps().then(function (ids) {
            if (ids.indexOf(BREW) !== -1) return launchApp(BREW);
            global.APL.holdVeil(24000);
            return global.APL.sys.exec(tubeWatcher()).then(function () { return launchApp(BREW); }, function () { return launchApp(BREW); });
        });
    }

    /* v8.7.42: open a YouTube video the way the user wants: 1) the "YouTube Dummy" app on this TV, 2) TizenTube, 3) the installed YouTube app,
       4) last resort the TV browser. The video id goes both in the link and in PAYLOAD ("v=ID"), the form YouTube apps read at start-up.
       Whether each app then plays the video itself depends on the app: untested on the TV. */
    function openYouTube(videoId) {
        var url = "https://www.youtube.com/watch?v=" + videoId;
        return new Promise(function (resolve, reject) {
            var T = global.tizen;
            function browser() { openUrl(url).then(function () { resolve("browser"); }, reject); }
            if (!hasTizen() || !T.application || typeof T.application.getAppsInfo !== "function" || !T.ApplicationControl) { browser(); return; }
            T.application.getAppsInfo(function (list) {
                var dummy = null, tube = null, yt = null, i, a;
                for (i = 0; i < list.length; i++) {
                    a = list[i];
                    if (isDummyYouTube(a.id, a.name)) dummy = dummy || a.id;
                    else if (a.id === BREW || isTizenTube(a.id, a.name)) tube = tube || a.id;
                    else if (/^(9Ur5IzDKqV\.TizenYouTube|9uQXbeqlCA\.YouTube|111299001912)$/.test(a.id)) yt = yt || a.id;
                }
                /* v8.7.44: the app that reads the video is tried first. The Samsung YouTube app takes the video as PAYLOAD "v=ID" with the
                   plain "default" operation (the form Samsung's own cast and SmartThings launch use); the JSON-wrapped payload of 8.7.42-8.7.43
                   only opened its home screen. TizenTube takes it as the module's args (the way its own DIAL service starts it). The Dummy app
                   is a stand-in whose behaviour is unknown, so it comes after them. A launch that "succeeds" cannot be told from one that
                   only opened the home screen, so the last resort (the browser) is the one that surely opens the video. */
                var order = [];
                if (yt) order.push(["youtube", yt]);
                if (tube) order.push(["tube", tube]);
                if (dummy) order.push(["dummy", dummy]);
                function next(k) {
                    if (k >= order.length) { browser(); return; }
                    var kind = order[k][0], id = order[k][1];
                    try {
                        var ctl;
                        if (kind === "tube") {
                            ctl = new T.ApplicationControl("http://tizen.org/appcontrol/operation/view", null, null, null,
                                [new T.ApplicationControlData("module", [JSON.stringify({ moduleName: "@foxreis/tizentube", moduleType: "npm", args: "v=" + videoId })])]);
                            T.application.launchAppControl(ctl, BREW, function () { resolve(kind); }, function () { next(k + 1); });
                            return;
                        }
                        ctl = new T.ApplicationControl("http://tizen.org/appcontrol/operation/default", null, null, null,
                            [new T.ApplicationControlData("PAYLOAD", ["v=" + videoId])]);
                        T.application.launchAppControl(ctl, id, function () { resolve(kind); }, function () { next(k + 1); });
                    } catch (e) { next(k + 1); }
                }
                next(0);
            }, browser);
        });
    }

    /* v8.7.46: the Ramadan & Eid songs stream from the archive.org links the user supplied (nothing is stored in the launcher or
       the release). A small full-screen player: OK = pause / play, Left / Right = 10 s back / forward, Back or Stop = close. If the file
       cannot start within 15 s, or fails, the YouTube route (openYouTube) is used instead. */
    var SONG_PLAYER = null;
    function closeSongPlayer(closeSettings) {
        var p = SONG_PLAYER; if (!p) return; SONG_PLAYER = null;
        songListeners(false);
        /* v8.7.56: the Settings list stays open behind the player (playSong no longer closes it), so Back and the end of the song return to the nasheeds list; only the YouTube fallback closes Settings */
        if (closeSettings) { try { if (global.APL && global.APL.settings && global.APL.settings.isOpen && global.APL.settings.isOpen()) global.APL.settings.close(); } catch (e) {} }
        try { clearInterval(p.tick); clearTimeout(p.guard); p.audio.pause(); p.audio.removeAttribute("src"); p.audio.load(); } catch (e) {}
        try { if (p.box && p.box.parentNode) p.box.parentNode.removeChild(p.box); } catch (e) {}
    }
    function playSongStream(song) {
        var doc = global.document, A = global.APL;
        closeSongPlayer();
        function fallback() {
            closeSongPlayer(true);
            if (A.toast) A.toast(A.t(song.yt ? "Couldn't stream the song, opening YouTube" : "Couldn't play the song"), false);
            if (song.yt && A.openYouTube) A.openYouTube(song.yt).catch(function () {});
        }
        try { if (A.quranAudio && A.quranAudio.pause) A.quranAudio.pause(); } catch (e) {}
        try { if (A.talawat && A.talawat.pause) A.talawat.pause(); } catch (eT) {}
        try { if (A.radio && A.radio.isPlaying && A.radio.isPlaying()) A.radio.stop(); } catch (e) {}
        var box = doc.createElement("div");
        box.style.cssText = "position:fixed;left:0;top:0;right:0;bottom:0;z-index:99999;background:rgba(6,10,20,.99);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:inherit;text-align:center";
        var ttl = doc.createElement("div"); ttl.style.cssText = "font-size:54px;font-weight:700;color:#ffe2a0;margin:0 80px 30px"; ttl.textContent = song.title;
        var st = doc.createElement("div"); st.style.cssText = "font-size:34px;opacity:.9;margin-bottom:26px"; st.textContent = A.t("Loading…");
        var bar = doc.createElement("div"); bar.style.cssText = "width:1000px;height:10px;border-radius:5px;background:rgba(255,255,255,.2);overflow:hidden";
        var fill = doc.createElement("div"); fill.style.cssText = "width:0;height:100%;background:#ffd98a"; bar.appendChild(fill);
        var tm = doc.createElement("div"); tm.style.cssText = "font-size:30px;margin-top:18px;direction:ltr"; tm.textContent = "0:00";
        var hint = doc.createElement("div"); hint.style.cssText = "font-size:26px;opacity:.7;margin-top:34px;white-space:pre-wrap"; hint.textContent = A.t("OK: pause / play   Left / Right: 10 s   Back: close");
        box.appendChild(ttl); box.appendChild(st); box.appendChild(bar); box.appendChild(tm); box.appendChild(hint);
        doc.body.appendChild(box);
        var au = new global.Audio(); au.preload = "auto";
        var p = SONG_PLAYER = { box: box, audio: au, tick: 0, guard: 0 };
        songListeners(true);
        function fmt(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60); }
        au.addEventListener("playing", function () { clearTimeout(p.guard); st.textContent = A.t("Playing"); });
        au.addEventListener("waiting", function () { if (SONG_PLAYER === p) st.textContent = A.t("Loading…"); });
        au.addEventListener("pause", function () { if (SONG_PLAYER === p && !au.ended) st.textContent = A.t("Paused"); });
        au.addEventListener("ended", function () { closeSongPlayer(); });
        au.addEventListener("error", function () { if (SONG_PLAYER === p) fallback(); });
        p.tick = setInterval(function () {
            if (SONG_PLAYER !== p) return;
            var d = au.duration;
            fill.style.width = (d > 0 ? Math.min(100, au.currentTime / d * 100) : 0) + "%";
            tm.textContent = fmt(au.currentTime) + (d > 0 && isFinite(d) ? " / " + fmt(d) : "");
        }, 500);
        p.guard = setTimeout(function () { if (SONG_PLAYER === p && (au.paused || au.readyState < 3)) fallback(); }, 15000);
        au.src = song.url;
        try { var pr = au.play(); if (pr && pr.catch) pr.catch(function () { if (SONG_PLAYER === p && au.error) fallback(); }); } catch (e) { fallback(); }
    }
    /* v8.7.46: the player's keys are caught in the capture phase of the window, before the launcher's own key handling, so Back (10009,
       Esc, Backspace, XF86Back) always closes it and stops the sound, whatever else the launcher thinks is in front. The handler is also on
       the TV's hardware-key event, and the sound stops when the page is hidden. */
    function songKey(code, key) {
        var p = SONG_PLAYER; if (!p) return false;
        var au = p.audio;
        if (code === 10009 || code === 27 || code === 8 || code === 413 || code === 10182 || key === "XF86Back" || key === "GoBack" || key === "BrowserBack") { closeSongPlayer(); return true; }
        if (code === 38 || code === 40) return true;   /* v8.9.97: Up/Down no longer close the player (only Back does); they are swallowed so the launcher does not move underneath */
        if (code === 13 || code === 415 || code === 19 || code === 10252) { if (au.paused) { var q = au.play(); if (q && q.catch) q.catch(function () {}); } else au.pause(); return true; }
        if (code === 37 || code === 412) { try { au.currentTime = Math.max(0, au.currentTime - 10); } catch (e) {} return true; }
        if (code === 39 || code === 417) { try { au.currentTime = au.currentTime + 10; } catch (e) {} return true; }
        return false;
    }
    function songDown(e) {
        if (SONG_PLAYER && songKey(e.keyCode, e.key)) { e.preventDefault(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); else if (e.stopPropagation) e.stopPropagation(); }
    }
    function songUp(e) {
        if (SONG_PLAYER && (e.keyCode === 10009 || e.keyCode === 27 || e.keyCode === 13 || e.keyCode === 8)) { e.preventDefault(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); }
    }
    function songHw(e) { if (SONG_PLAYER && e && e.keyName === "back") closeSongPlayer(); }
    function songVis() { if (SONG_PLAYER && global.document.hidden) closeSongPlayer(); }
    /* the key listeners exist only while the player is open: they are added when it opens and removed when it closes */
    function songListeners(on) {
        var m = on ? "addEventListener" : "removeEventListener";
        try {
            global[m]("keydown", songDown, true); global[m]("keyup", songUp, true); global[m]("tizenhwkey", songHw, true);
            global.document[m]("visibilitychange", songVis);
        } catch (e) {}
    }
    global.APL = global.APL || {};
    global.APL.songPlayerOpen = function () { return !!SONG_PLAYER; };

    /* Is the app still installed? (checks an uninstall done through Vetro) */
    function isInstalled(id) {
        return new Promise(function (resolve) {
            if (!hasTizen()) { resolve(false); return; }
            try {
                global.tizen.application.getAppsInfo(function (list) {
                    for (var i = 0; i < list.length; i++) if (list[i].id === id) { resolve(true); return; }
                    resolve(false);
                }, function () { resolve(true); });
            } catch (e) { resolve(true); }
        });
    }

    global.APL = global.APL || {};
    global.APL.loadApps = loadApps;
    global.APL.cachedApps = cachedApps;



    global.APL.appsStatus = lastAppsStatus;      /* v8.9.147: the last outcome of the app list (Settings › Apps, Error Report) */
    global.APL.fromList = fromList;              /* v8.9.309: the filter, so a test can check it */
    global.APL.appsInfo = appsInfo;              /* v8.9.147: the retry itself (tests ask with shorter numbers) */
    /* The Samsung services and plugins kept aside (system:true), for Settings › Apps */
    global.APL.systemApps = function () { return systemApps.slice(); };
    global.APL.isInstalled = isInstalled;
    global.APL.webApps = webApps;
    global.APL.openUrl = openUrl;
    global.APL.launchApp = launchApp;
    global.APL.lastSamsungStatus = lastSamsungStatus;   /* v8.9.342: which route opened it, or why none did */
    global.APL.launchDeepLink = launchDeepLink;
    global.APL.launchTizenTube = launchTizenTube;
    global.APL.openYouTube = openYouTube;
    global.APL.playSongStream = playSongStream;
    global.APL.TIZENTUBE_ART = { tile: asset(TIZENTUBE.tile) };
    global.APL.FAVORITES = FAVORITES;

})(window);
