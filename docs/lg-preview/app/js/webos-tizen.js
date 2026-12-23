/* ============================================================
   webos-tizen.js — the Tizen API, answered by webOS (branch feat/lg-webos).

   Loaded right after webos-boot.js, and only when webos-boot.js says this is not
   a Tizen screen. The launcher keeps asking for `tizen.*` exactly as it does on a
   Samsung TV (system.js reads `var tz = global.tizen`), so this file is the whole
   platform difference for everything the app already knows how to do.

   Two backends, one code path:
     IS_WEBOS  - luna calls (com.webos.*), through webOSSystem.call / the service
     otherwise - a browser: the same calls answer plausible stand-in data, so the
                 page can be looked at on a computer (the preview build). Every
                 answer that would need the TV is marked FAKE below.

   What is REAL on the TV and what is a stand-in is listed at the bottom of this
   comment, and the preview shows the same list in its badge.
   ============================================================ */
(function (global) {
    "use strict";
    if (global.tizen) return;                 /* a Tizen screen: nothing to do */
    var FAKE = !global.IS_WEBOS;
    var PS = global.webOSSystem || global.PalmSystem || null;

    function noop() {}
    function later(fn, v) { setTimeout(function () { try { fn && fn(v); } catch (e) {} }, 0); }
    function fail(fn, msg) { setTimeout(function () { try { fn && fn({ name: "Error", message: msg || "not available" }); } catch (e) {} }, 0); }

    /* ---------- luna ---------- */
    function luna(uri, params, ok, err) {
        try {
            PS.call("luna://" + uri, JSON.stringify(params || {}),
                function (m) {
                    var d = {};
                    try { d = JSON.parse(m.payload || "{}"); } catch (e) {}
                    if (m.returnValue === false) { err && err({ name: "LunaError", message: d.errorText || d.errorCode || "refused" }); return; }
                    ok && ok(d);
                });
        } catch (e) { err && err(e); }
    }

    /* ---------- the fake apps the browser preview shows ---------- */
    function fakeIcon(letter, colour) {
        var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" rx="26" fill="' + colour + '"/>' +
            '<text x="60" y="80" font-family="sans-serif" font-size="58" font-weight="700" fill="#fff" text-anchor="middle">' + letter + '</text></svg>';
        return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    }
    var FAKE_APPS = [
        { id: "com.webos.app.livetv", title: "Live TV", icon: fakeIcon("TV", "#1f6feb") },
        { id: "com.webos.app.hdmi1", title: "HDMI 1", icon: fakeIcon("1", "#2f81f7") },
        { id: "com.webos.app.browser", title: "Internet", icon: fakeIcon("W", "#2ea043") },
        { id: "com.webos.app.photovideo", title: "Photos", icon: fakeIcon("P", "#bf3989") },
        { id: "com.webos.app.music", title: "Music", icon: fakeIcon("M", "#a371f7") },
        { id: "com.webos.app.settings", title: "Settings", icon: fakeIcon("S", "#6e7781") },
        { id: "youtube.leanback.v4", title: "YouTube", icon: fakeIcon("Y", "#d1242f") },
        { id: "com.abdok.salahlauncher", title: "Salah Launcher", icon: fakeIcon("ص", "#1a7f37") }
    ];

    var volume = 20, muted = false;

    var tizen = {
        /* ---------- systeminfo ---------- */
        systeminfo: {
            getPropertyValue: function (name, ok, err) {
                if (!FAKE) {
                    luna("com.webos.service.tv.systeminfo/getSystemInfo",
                        { keys: ["modelName", "firmwareVersion", "sdkVersion"] },
                        function (d) {
                            var s = d || {};
                            if (name === "DISPLAY") return ok && ok({ resolutionWidth: 1920, resolutionHeight: 1080 });
                            if (name === "LOCALE") return luna("com.webos.settingsservice/getSystemSettings", { category: "option", keys: ["localeInfo"] }, function (o) {
                                ok && ok({ language: (o && o.settings && o.settings.localeInfo && o.settings.localeInfo.locale) || "en-US" });
                            }, function () { ok && ok({ language: "en-US" }); });
                            if (name === "MEMORY") return ok && ok({ total: 0, available: 0 });
                            if (name === "STORAGE") return ok && ok({ units: [] });
                            if (name === "VIDEOSOURCE") return ok && ok({ currentSource: { type: "TV", number: 1 }, sources: [] });
                            return ok && ok(s);
                        }, function (e) { err && err(e); });
                    return;
                }
                /* browser: stand-in answers */
                if (name === "DISPLAY") return later(ok, { resolutionWidth: 1920, resolutionHeight: 1080, dotsPerInch: 72 });
                if (name === "LOCALE") return later(ok, { language: "ar-EG", country: "EG" });
                if (name === "MEMORY") return later(ok, { total: 2097152, available: 1048576 });
                if (name === "STORAGE") return later(ok, { units: [{ name: "internal", size: 4294967296, available: 2147483648 }] });
                if (name === "VIDEOSOURCE") return later(ok, { currentSource: { type: "TV", number: 1 }, sources: [{ type: "TV", number: 1 }, { type: "HDMI", number: 1 }] });
                later(ok, {});
            },
            getCapability: function (name, ok, err) {
                if (!FAKE) { luna("com.webos.service.tv.systeminfo/getSystemInfo", { keys: ["sdkVersion"] }, function (d) { ok && ok((d && d.sdkVersion) || "6.0"); }, function (e) { err && err(e); }); return; }
                later(ok, "6.0");
            },
            getCount: function () { later(function () {}); }
        },

        /* ---------- application ---------- */
        application: {
            getAppsContext: function (ok, err) {
                if (!FAKE) {
                    /* v8.9.208 (LG): listRunningApps is the service that answers this question; listApps carries a
                       `running` flag that some webOS builds leave out, and then the switcher showed no apps at all. */
                    luna("com.webos.applicationManager/listRunningApps", {}, function (d) {
                        var list = (d && d.apps) || [];
                        ok && ok(list.map(function (a) { return { id: a.id }; }));
                    }, function () {
                        luna("com.webos.applicationManager/listApps", {}, function (d) {
                            var list = (d && d.apps) || [];
                            ok && ok(list.filter(function (a) { return a.running; }).map(function (a) { return { id: a.id }; }));
                        }, function (e) { err && err(e); });
                    });
                    return;
                }
                later(ok, [{ id: "com.webos.app.browser" }]);
            },
            launch: function (id, ok, err) {
                if (!FAKE) { luna("com.webos.applicationManager/launch", { id: id }, function (d) { ok && ok(d); }, function (e) { err && err(e); }); return; }
                later(ok, {});
            },
            /* v8.9.199 (LG): the app sends an ApplicationControl with data (apps.js builds one for a URL and for a
               YouTube video). webOS takes launch parameters as a flat object, so the control's data pairs are passed
               through as params instead of being dropped. */
            launchAppControl: function (ctl, id, ok, err) {
                var params = {}, data = (ctl && ctl.data) || [], i, d;
                for (i = 0; i < data.length; i++) {
                    d = data[i];
                    if (d && d.key) params[d.key] = (d.value && d.value.length === 1) ? d.value[0] : d.value;
                }
                /* v8.9.199 (LG): openUrl sends the address as the control's uri, and webOS reads the browser's address
                   from params.target. Passed through best effort - if the screen's browser ignores it, it opens its
                   own start page, which is where it went before this change. Not verified on a real LG screen. */
                if (!params.target && ctl && /^https?:\/\//i.test(String(ctl.uri || ""))) params.target = ctl.uri;
                if (!FAKE) { luna("com.webos.applicationManager/launch", { id: id || "com.webos.app.browser", params: params }, function (x) { ok && ok(x); }, function (e) { err && err(e); }); return; }
                later(ok, {});
            },
            /* v8.9.198 (LG): the app asks for itself in four places - the alert path's app id (prayer-alert), the
               kid-limit relaunch, the adhan screen's hide/exit and the launch parameters (launcher.js). Without
               getCurrentApplication each of those threw and was caught, so on LG the app had no id of its own.
               appInfo.id is the id in appinfo.json; hide/exit are best effort because webOS closes an app through
               the system, and the launch parameters come back empty rather than throwing. */
            getCurrentApplication: function () {
                return {
                    appInfo: { id: "com.abdok.salahlauncher", name: "Salah Launcher" },
                    getRequestedAppControl: function () { return { appControl: { data: [] } }; },
                    hide: function () { try { if (PS && PS.deactivate) PS.deactivate(); } catch (e) {} },
                    exit: function () { try { if (PS && PS.deactivate) PS.deactivate(); } catch (e) {} }
                };
            },
            /* v8.9.197 (LG): the app grid asks for getAppsInfo. Without it apps.js's hasTizen() is false, the launcher
               gives up on the screen's own apps and falls back to the built-in catalogue - on an LG TV that meant a
               launcher that never listed what is installed on the TV. listApps is the webOS answer, mapped to the shape
               the grid already reads (id, name, icon). The launcher itself and the TV's own home/panel apps are left
               out, the same way a Samsung screen does not list its service apps. */
            getAppsInfo: function (ok, err) {
                if (!FAKE) {
                    luna("com.webos.applicationManager/listApps", {}, function (d) {
                        var list = (d && d.apps) || [], out = [], i, a;
                        for (i = 0; i < list.length; i++) {
                            a = list[i] || {};
                            if (!a.id || a.visible === false) continue;
                            if (a.id === "com.abdok.salahlauncher") continue;
                            if (/^com\.webos\.(app\.)?(home|launcher|livetv|settings)$/.test(a.id)) continue;
                            out.push({ id: a.id, name: a.title || a.id, iconPath: a.icon || "", icon: a.icon || "",
                                       version: a.version || "", vendor: a.vendor || "" });
                        }
                        ok && ok(out);
                    }, function (e) { err && err(e); });
                    return;
                }
                later(ok, FAKE_APPS.filter(function (a) { return a.id !== "com.abdok.salahlauncher"; })
                    .map(function (a) { return { id: a.id, name: a.title, iconPath: a.icon, icon: a.icon }; }));
            },
            ApplicationControl: function (op, uri, mime, cat, data) { this.operation = op; this.uri = uri; this.data = data || []; },
            ApplicationControlData: function (k, v) { this.key = k; this.value = v; }
        },

        /* ---------- sound ---------- */
        tvaudiocontrol: {
            getVolume: function () { return volume; },
            /* v8.9.200 (LG): the volume lives on com.webos.audio on an LG screen (setMuted / setVolume / volumeUp /
               volumeDown - the service the atlas lists), not on com.webos.service.audio, which is where this used to
               ask. The old address stays as the fallback, so a screen that answers the other one is not left worse off. */
            setVolume: function (v) {
                volume = v;
                if (FAKE) return;
                luna("com.webos.audio/setVolume", { volume: v }, noop, function () {
                    luna("com.webos.service.audio/setVolume", { volume: v }, noop, noop);
                });
            },
            isMute: function () { return muted; },
            setMute: function (m) {
                muted = !!m;
                if (FAKE) return;
                luna("com.webos.audio/setMuted", { muted: muted }, noop, function () {
                    luna("com.webos.service.audio/setMute", { mute: muted }, noop, noop);
                });
            },
            getOutputMode: function () { return "PCM"; },
            setOutputMode: noop
        },

        /* ---------- remote keys ---------- */
        tvinputdevice: {
            registerKey: function () {},
            registerKeyBatch: function () {},
            getSupportedKeys: function () { return []; },
            unregisterKey: function () {}
        },

        /* ---------- the rest: present so nothing throws ---------- */
        /* v8.9.205 (LG): sources.js asks this synchronously and calls .filter on the answer, so a call that answers
           nothing made it throw and fall back through its catch. An empty list is the honest answer here: webOS lists
           its inputs as apps (com.webos.app.hdmiN), not through this API. */
        tvwindow: { getAvailableSources: function () { return []; } },
        time: {
            getCurrentDateTime: function (ok) { var d = new Date(); later(ok, { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hours: d.getHours(), minutes: d.getMinutes(), seconds: d.getSeconds() }); },
            /* v8.9.198 (LG): the launcher watches for the screen's clock changing (js/time-watch.js). webOS has no such
               listener here, and a throw would break the watcher, so the call is accepted and simply never fires. */
            setDateTimeChangeListener: function () {}, unsetDateTimeChangeListener: function () {}
        },
        filesystem: { resolve: function (p, ok, err) { err && err(new Error("no filesystem here")); } },
        messageport: {
            requestLocalMessagePort: function () { return { addMessagePortListener: noop, removeMessagePortListener: noop }; },
            requestTrustedLocalMessagePort: function () { return { addMessagePortListener: noop, removeMessagePortListener: noop }; },
            requestRemoteMessagePort: function () { return { addMessagePortListener: noop, removeMessagePortListener: noop }; },
            requestTrustedRemoteMessagePort: function () { return { addMessagePortListener: noop, removeMessagePortListener: noop }; }
        },
        system: {
            getPropertyValue: function () { return null; },
            /* v8.9.198 (LG): only read to label the power state; null means "not known", which the caller already handles */
            power: { getPowerState: function (ok) { later(ok, null); }, turnScreenOn: function () {}, turnScreenOff: function () {} }
        },
        btapp: {}, bluetooth: { getDefaultAdapter: function () { return null; } },
        /* v8.9.199 (LG): Tizen exposes these two at the top level (tizen.ApplicationControl), and that is how apps.js
           builds one - `new T.ApplicationControl(...)`. With only the nested copies the constructor threw, the catch
           sent every launch down its browser fallback, and openYouTube could never reach an app on an LG screen. */
        ApplicationControl: function (op, uri, mime, cat, data) { this.operation = op; this.uri = uri; this.mime = mime; this.category = cat; this.data = data || []; },
        ApplicationControlData: function (k, v) { this.key = k; this.value = v; },
        _aplFake: FAKE,
        _aplFakeApps: FAKE ? FAKE_APPS : null
    };

    global.tizen = tizen;

    /* v8.9.208 (LG): on a Samsung screen the launcher closes an app with `app_launcher -k`, a root command. webOS
       closes an app through its own application manager, so the layer hands system.js exactly that one call. */
    global.APL_WEBOS = FAKE ? null : {
        call: luna,
        closeApp: function (id, ok, err) { luna("com.webos.applicationManager/close", { id: id }, ok, err); },
        listRunning: function (ok, err) { luna("com.webos.applicationManager/listRunningApps", {}, ok, err); },
        /* v8.9.212 (LG): the screen off. Samsung turns the panel off with a remote key sent through root; webOS has no
           key injection, but its power service turns the screen off. The URI differs between webOS versions, so two
           documented forms are tried in order, and the caller hears the refusal if neither answers. */
        screenOff: function (ok, err) {
            luna("com.webos.service.tvpower/power/turnOffScreen", { reason: "remoteKey" }, function (d) { ok && ok(d); }, function (e1) {
                luna("com.webos.service.tvpower/power/turnOffDisplay", { reason: "remoteKey" }, function (d2) { ok && ok(d2); }, function (e2) { err && err(e2 || e1); });
            });
        },
        screenOn: function (ok, err) { luna("com.webos.service.tvpower/power/turnOnScreen", { reason: "remoteKey" }, ok, err); },
        /* v8.9.213 (LG): open another app by id - used to open the TV's own settings, which is where the picture, sound
           and network menus live on webOS (there is no Samsung menu app to start). */
        launch: function (id, ok, err) { luna("com.webos.applicationManager/launch", { id: id }, ok, err); }
    };
})(window);
