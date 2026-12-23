/* ============================================================
   controlcenter.js — Control Center in the style of tvOS 26 / 27.

   Glass tiles float at the top right, over the Home Screen:
     Sleep (large square) · Wi-Fi · Do Not Disturb
     Audio (sound output: screen, AirPods…) · Sleep Timer
     ○ Game Mode (direct)  ○ Accessibility  ○ AirPlay and iPhone  ○ Sources
     Brightness (real, through Vetro)
     Screen Saver · Settings
   "Audio" opens the list of outputs: the screen's speakers and paired
   Bluetooth devices (AirPods, headphones, speakers), connected with one
   click, and the search to pair new ones, right here.
   "AirPlay and iPhone" explains screen mirroring and the iPhone as a
   remote.

   Opening: Play/Pause, holding Home or the red button (C on the keyboard
   in the preview). Closing: the same button or Back.
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL, sys = APL.sys, K = APL.KEY;
    var root, panel, timeEl, avatarEl, viewport, body, captionEl, nav;
    var items = [], view = "main", lastMainIndex = 2, scrollY = 0;
    var isOpen = false;

    var TIMERS = [0, 15, 30, 60, 90, 120];
    var ALL = APL.t("All Settings"), CNX = ALL + " › " + APL.t("Connection");

    function el(tag, cls, html) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (html !== undefined) e.innerHTML = html;
        return e;
    }

    function samsung(path, hint) {
        return function () {
            sys.openSamsungSettings(path).then(function () {
                close();
                /* v8.9.218 (LG): on an LG screen this opens the TV's own settings app, so the toast must not say "Samsung". */
                /* v8.9.218 (LG): the Samsung menu path means nothing on webOS, where this opens the TV's own settings app,
                   so the LG toast names no path at all. */
                APL.toast(hint || (global.IS_WEBOS ? APL.t("The screen's own settings are open.")
                                                   : APL.t("Samsung settings opened — {path}", { path: path })), true);
            }, function (e) { APL.toast(e.message); });
        };
    }
    function openSettings(section) { return function () { close(); APL.settings.open(section); }; }

    function remaining() {
        var at = sys.pref("sleepAt");
        if (!at) return APL.t("Not set");
        if (at <= Date.now()) return APL.t("Not set");        // expired: no "1 min" left on the label
        return Math.max(1, Math.round((at - Date.now()) / 60000)) + " min";
    }

    /* ---------- Bluetooth (AirPods, headphones, speakers) ----------
       The screen has no BlueZ on D-Bus: the list, the search and pairing go through
       the Tizen API (tizen.bluetooth), the sound connection through Samsung's Bluetooth
       manager (root command through Vetro). */
    var BT_MGR = "gdbus call --system --dest com.samsung.tv.bt.connectionmanager --object-path /com/samsung/tv/bt/connectionmanager --method ";
    var BT_ADDR = /^[0-9A-F]{2}(:[0-9A-F]{2}){5}$/i;
    var AUDIO_NAME = /airpods|beats|buds|casque|headphone|headset|écouteur|ecouteur|enceinte|speaker|soundbar|barre de son|sony|bose|jbl|marshall|sennheiser/i;
    var PHONE_NAME = /airpods|buds|casque|headphone|headset|écouteur|ecouteur|beats/i;
    var bt = { list: null, at: 0, failed: false, busy: false };
    var scan = { on: false, found: {}, pairing: null };
    var keepFocus = false;                     // after a connection: focus stays on the same row

    // PC preview: examples (not real devices)
    var MOCK_BT = [
        { address: "mock1", name: "AirPods Pro", kind: "headphones", connected: false, battery: 95 },
        { address: "mock2", name: APL.t("Soundbar"), kind: "speaker", connected: false, battery: null }
    ];
    var MOCK_SCAN = [{ address: "mock3", name: APL.t("Demo AirPods"), kind: "headphones" }];

    function adapter() {
        try { return global.tizen.bluetooth.getDefaultAdapter(); } catch (e) { return null; }
    }

    /* Bluetooth class: 4 = audio and video; 1, 2 and 6 = headset, hands-free kit, headphones. */
    function kindOf(d) {
        var cls = d.deviceClass || {}, name = d.name || "";
        if (PHONE_NAME.test(name) || (cls.major === 4 && (cls.minor === 1 || cls.minor === 2 || cls.minor === 6))) return "headphones";
        if (cls.major === 4 || AUDIO_NAME.test(name)) return "speaker";
        return null;                                         // sound only (not controllers, keyboards…)
    }
    function devOf(d) {
        return { address: d.address, name: d.name || APL.t("Bluetooth device"), kind: kindOf(d),
                 connected: !!d.isConnected, bonded: !!d.isBonded, battery: null };
    }

    function btRefresh(force) {
        if (sys.PREVIEW) { bt.list = MOCK_BT; bt.failed = false; return Promise.resolve(bt.list); }
        if (!force && bt.list && Date.now() - bt.at < 15000) return Promise.resolve(bt.list);
        return new Promise(function (resolve, reject) {
            var a = adapter();
            if (!a) { reject(new Error("unavailable")); return; }
            a.getKnownDevices(resolve, reject);
        }).then(function (list) {
            // Paired devices only: the screen's list also keeps those seen during a search
            bt.list = list.map(devOf).filter(function (d) { return d.kind && d.bonded; });
            bt.at = Date.now(); bt.failed = false;
            // Who receives the sound: Samsung's manager knows, not Tizen's "isConnected"
            return sys.exec(BT_MGR + "org.tizen.btapp.ApiInterface.get_connected_bt_speaker_info 2>&1").then(function (r) {
                var on = String(r.output || "").toUpperCase();
                bt.list.forEach(function (d) { d.connected = on.indexOf(d.address.toUpperCase()) !== -1; });
                return bt.list;
            }, function () { return bt.list; });
        }).catch(function () { bt.failed = true; bt.list = bt.list || []; return bt.list; });
    }

    /* Waits for the device to reach the wanted state: Bluetooth answers within a few seconds. */
    function btWait(address, connected, tries) {
        return btRefresh(true).then(function () {
            var now = (bt.list || []).filter(function (d) { return d.address === address; })[0];
            if (!!(now && now.connected) === connected || tries <= 0) return now;
            return new Promise(function (r) { setTimeout(r, 1500); }).then(function () { return btWait(address, connected, tries - 1); });
        });
    }

    function btDone() {
        bt.busy = false;
        if (isOpen && view === "audio") { keepFocus = true; render(); keepFocus = false; }
    }

    function btConnect(dev) {
        /* v8.9.108 (review 4/21): the Vetro command carries the address, so it is checked here too and not only
           at the button (btToggle already filters, this is the same rule one level in). */
        if (!dev || !BT_ADDR.test(String(dev.address))) return;
        bt.busy = true;
        APL.toast(APL.t("Connecting to “{name}”…", { name: dev.name }), true);
        // replace_current_bluetooth_speaker returns 0 but does nothing when no device is already connected
        sys.exec(BT_MGR + "org.tizen.btapp.ApiInterface.buds_switching_connect " + dev.address + " 2>&1").catch(function () {}).then(function () {
            return btWait(dev.address, true, 10);
        }).then(function (now) {
            if (now && now.connected) APL.toast(APL.t("Sound on “{name}”", { name: now.name }), true);
            else APL.toast(APL.t("“{name}” isn't responding: open the case or turn on the headphones, then try again.", { name: dev.name }));
            btDone();
        }, function (e) {   /* cgn-19/Claude-5 M2: any rejection must still free bt.busy */
            try { if (global.console && console.error) console.error("btConnect failed: " + (e && e.message)); } catch (eC) {}
            btDone();
        });
    }

    function btDisconnect(dev, after) {
        bt.busy = true;
        APL.toast(APL.t("Disconnecting “{name}”…", { name: dev.name }), true);
        // buds_switching_disconnect returns 12 and disconnects nothing
        sys.exec(BT_MGR + "org.tizen.btapp.ApiInterface.disconnect_last_btspk_list 2>&1").catch(function () {}).then(function () {
            return btWait(dev.address, false, 6);
        }).then(function (now) {
            if (now && now.connected) APL.toast(APL.t("“{name}” is still connected: try again in a moment.", { name: dev.name }));
            else APL.toast(APL.t("Sound on the screen's speakers"), true);
            btDone();
            if (after) after(now);
        }, function (e) {   /* cgn-19/Claude-5 M3: any rejection must still free bt.busy */
            try { if (global.console && console.error) console.error("btDisconnect failed: " + (e && e.message)); } catch (eC) {}
            btDone();
            if (after) after(null);
        });
    }

    function btToggle(dev) {
        if (bt.busy) return;
        if (sys.PREVIEW) {
            MOCK_BT.forEach(function (d) { d.connected = d === dev ? !d.connected : false; });
            APL.toast(dev.connected ? APL.t("Sound on “{name}”", { name: dev.name }) : APL.t("“{name}” disconnected", { name: dev.name }), true);
            render(); return;
        }
        if (!BT_ADDR.test(dev.address)) return;
        if (dev.connected) btDisconnect(dev); else btConnect(dev);
    }

    /* Forget a device (long press on its row): it will need to be paired again. */
    function btForget(dev) {
        if (!dev || sys.PREVIEW) return;
        APL.alert({
            title: APL.t("Forget “{name}”?", { name: dev.name }),
            message: APL.t("You'll need to pair it again to use it."),
            buttons: [
                { label: APL.t("Cancel") },
                { label: APL.t("Forget"), destructive: true, run: function () {
                    var a = adapter();
                    if (!a) return;
                    a.destroyBonding(dev.address, function () {
                        APL.toast(APL.t("“{name}” forgotten", { name: dev.name }), true);
                        btRefresh(true).then(function () { if (isOpen && view === "audio") render(); });
                    }, function (e) { APL.toast(APL.t("Couldn't forget this device: {error}", { error: e.message })); });
                } }
            ],
            focus: 0
        });
    }

    /* ---------- search and pairing, right here ---------- */
    function paintPair() { if (isOpen && view === "pair") render(); }

    function scanStop() {
        if (!scan.on) return;
        scan.on = false;
        ++scanGen;   /* cgn-19: callbacks from the stopped scan are ignored */
        var a = adapter();
        if (a) { try { a.stopDiscovery(function () {}, function () {}); } catch (e) {} }
    }

    var scanGen = 0;
    function scanStart() {
        var gen = ++scanGen;
        scan.found = {};
        if (sys.PREVIEW) {
            scan.on = false;
            MOCK_SCAN.forEach(function (d) { scan.found[d.address] = d; });
            paintPair();
            return;
        }
        var a = adapter();
        if (!a) { APL.toast(APL.t("Bluetooth unavailable on this screen")); return; }
        function ended() { if (gen !== scanGen) return; scan.on = false; paintPair(); }
        try {
            scan.on = true;
            a.discoverDevices({
                onstarted: function () { if (gen === scanGen) paintPair(); },
                ondevicefound: function (d) {
                    if (gen !== scanGen) return;                     /* cgn-19: a stale session's device */
                    if (d.isBonded || !d.name) return;               // already paired: it is in the Audio list
                    var dev = devOf(d);
                    if (!dev.kind || scan.found[dev.address]) return;
                    scan.found[dev.address] = dev;
                    paintPair();
                },
                ondevicedisappeared: function () {},
                onfinished: ended
            }, function (e) { ended(); APL.toast(APL.t("Search failed: {error}", { error: e.message })); });
        } catch (e) { ended(); APL.toast(APL.t("Search failed: {error}", { error: e.message })); }
    }

    function btPair(dev) {
        if (scan.pairing) return;
        if (sys.PREVIEW) { APL.toast(APL.t("Preview: “{name}” would be paired", { name: dev.name }), true); return; }
        var a = adapter();
        if (!a || !BT_ADDR.test(dev.address)) return;
        scan.pairing = dev.address;
        scanStop();
        APL.toast(APL.t("Pairing “{name}”…", { name: dev.name }), true);
        try {
            a.createBonding(dev.address, function (d) {
                scan.pairing = null;
                var done = devOf(d);
                APL.toast(APL.t("“{name}” is paired", { name: done.name }), true);
                btRefresh(true).then(function () {
                    /* cgn-19: connecting after the user left the panel hijacks the TV's sound */
                    if (isOpen && view === "pair") { show("audio"); btConnect(done); }
                });
            }, function (e) {
                scan.pairing = null;
                APL.toast(APL.t("“{name}” couldn't be paired: put it back in pairing mode, then try again. ({error})", { name: dev.name, error: e.message }));
                paintPair();
            });
        } catch (e) {
            scan.pairing = null;
            APL.toast(APL.t("Pairing failed: {error}", { error: e.message }));
        }
    }

    /* ---------- Game Mode ---------- */
    var gameState = { on: false, pending: false, busy: false };
    function gameRefresh() {
        return sys.game.get().then(function (g) {
            gameState.on = g.on;
            gameState.pending = !!g.pending;
            if (isOpen && view === "main") refresh();
        }, function () {});
    }
    function gameToggle() {
        if (gameState.busy) return;
        gameState.busy = true;
        var want = !gameState.on;
        /* v8.9.190: read the open input first, then keep the choice for that input alone - the same rule as the
           Gaming row in Settings. */
        var gKeyP = null;
        try { gKeyP = sys.game.inputKey ? sys.game.inputKey() : null; } catch (e) {}
        APL.toast(want ? APL.t("Turning on Game Mode…") : APL.t("Turning off Game Mode…"), true);
        sys.game.set(want).then(function (g) {
            gameState.busy = false;
            gameState.on = g.on;
            gameState.pending = !!g.pending;
            if (g.pending) APL.toast(APL.t("Game Mode requested: it will turn on as soon as you switch to HDMI or USB-C"), true);
            else APL.toast(g.on ? APL.t("Game Mode on") : APL.t("Game Mode off"), true);
            /* v8.9.191: wait for the input read instead of reading a variable the command may have beaten */
            try {
                var saveC = function (k) { try { if (k && sys.game.rememberKey) sys.game.rememberKey(k, g.on); } catch (e) {} };
                if (gKeyP && gKeyP.then) gKeyP.then(saveC, function () { saveC(null); }); else saveC(null);
            } catch (e) {}
            if (isOpen) refresh();
            // Game Mode has its own brightness: the slider picks up the screen's
            nav.tiles.forEach(function (t) {
                if (t._item.type === "backlight") sys.tvItem("backlight").then(function (m) { if (m && isOpen) drawBacklight(t, m.value, m); }, function () {});
            });
        }, function (e) {
            gameState.busy = false;
            APL.toast(e.message);
        });
    }

    function speakersToTv() {
        var on = (bt.list || []).filter(function (d) { return d.connected; });
        if (!on.length) { APL.toast(APL.t("Sound is already coming from the screen"), true); return; }
        if (bt.busy) return;
        /* cgn-19: on.forEach(btToggle) silently disconnected only the first speaker (btToggle's
           busy guard swallowed the rest). One at a time, re-reading the list between rounds. */
        (function one() {
            var cur = (bt.list || []).filter(function (d) { return d.connected; })[0];
            if (!cur) return;
            btDisconnect(cur, function () { setTimeout(one, 400); });
        })();
    }

    function outputName() {
        var on = (bt.list || []).filter(function (d) { return d.connected; })[0];
        return on ? on.name : APL.t("TV Speakers");
    }

    /* ---------- views ---------- */
    /* v8.9.121: Adaptive Picture (the screen's own light sensor) from the Control Center, next to Search. Off by default: the
       screen's setting is only changed when the viewer asks. Everything here is bounded and quiet: if the screen or Vetro
       cannot answer, the tile says Unavailable and does nothing; a refused change leaves the tile showing what the screen
       really has, never what was asked for. */
    var ap = { known: false, on: false, busy: false, reading: false, at: 0 };
    function apRead() {
        var N = APL.sys && APL.sys.native;
        if (!N || !N.get) return Promise.resolve();
        return Promise.race([
            N.get("adaptive"),
            new Promise(function (ok) { setTimeout(function () { ok(undefined); }, 6000); })
        ]).then(function (n) {
            if (n === undefined) { ap.known = false; return; }
            ap.known = true; ap.on = !!n;
        }, function () { ap.known = false; });
    }
    function apRefresh() {
        if (ap.busy || ap.reading) return;
        if (ap.known && Date.now() - ap.at < 30000) return;
        ap.reading = true;
        apRead().then(function () { ap.reading = false; ap.at = Date.now(); show("main"); });
    }
    function apToggle() {
        if (ap.busy) return;
        if (!ap.known) { try { APL.toast(APL.t("Unavailable"), true); } catch (e) {} return; }
        var want = ap.on ? 0 : 1;
        ap.busy = true; show("main");
        var N = APL.sys && APL.sys.native;
        var setP = (N && N.set) ? N.set("adaptive", want) : Promise.reject(new Error(APL.t("Unavailable")));
        Promise.race([setP, new Promise(function (ok, no) { setTimeout(function () { no(new Error(APL.t("Unavailable"))); }, 8000); })])
            .then(function () { return N.get("adaptive"); })
            .then(function (n) {
                ap.busy = false; ap.known = true; ap.on = !!n; ap.at = Date.now();
                if (ap.on && !APL.sys.pref("adaptiveHinted")) {
                    APL.sys.setPref("adaptiveHinted", true);
                    try { APL.toast(APL.t("Adaptive Picture adjusts the screen to the light in the room.")); } catch (e2) {}
                }
                show("main");
            }, function (e) {
                ap.busy = false; ap.at = 0;                 /* the next render re-reads the real state */
                try { APL.toast((e && e.message) || APL.t("Unavailable"), true); } catch (e3) {}
                show("main");
            });
    }

    /* v8.9.267 (LG): a webOS app cannot touch the screen's backlight. The slider that used to sit here asked Samsung's
       tvaudiocontrol for a value webOS never answers, so it looked live and did nothing.
       On LG the slider now moves something the app really owns: a black layer over the wallpaper and the backdrop,
       at z-index 1 - above #bgA/#bgB/#bgBlur/#skyA/#skyB/.scrim, below every piece of content (the lowest is z-index 5).
       Text is not covered, so no text pair loses contrast; a darker backdrop can only raise it. The earlier plan (a layer
       over the whole frame) was measured and dropped: at 30 % the dimmest real pair fell from 4.68:1 to 3.24:1, and even
       10 % took it under 4.5:1. The cap is 70 %: past that the wallpaper is a flat black and the slider stops meaning
       anything. Sleep uses the same layer raised above everything (dimBlack). */
    var DIM_MAX = 70, DIM_Z = 1, DIM_TOP = 2147483000, dimEl = null;
    function dimValue() {
        var v = Number(sys.pref("dim"));
        if (!isFinite(v) || v < 0) v = 0;
        return Math.min(DIM_MAX, Math.round(v));
    }
    function dimEl_() {
        if (dimEl && dimEl.parentNode) return dimEl;
        dimEl = document.createElement("div");
        dimEl.id = "apl-dim";
        dimEl.setAttribute("aria-hidden", "true");
        dimEl.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;background:#000;" +
            "pointer-events:none;z-index:" + DIM_Z + ";opacity:0;transition:opacity .18s linear";
        document.body.appendChild(dimEl);
        return dimEl;
    }
    function dimApply() {
        if (!global.IS_WEBOS) return;
        var e = dimEl_();
        if (e.style.zIndex === String(DIM_TOP)) return;         /* asleep: black stays black until a key */
        e.style.opacity = String(dimValue() / 100);
    }
    /* Sleep on LG: the screen-off call can fail, so the launcher blacks itself out first. Any key brings the picture
       back (the dim the user chose, not black) without waiting for the power state. */
    function dimBlack(on) {
        if (!global.IS_WEBOS) return;
        var e = dimEl_();
        if (on) {
            e.style.transition = "none";
            e.style.zIndex = String(DIM_TOP);
            e.style.opacity = "1";
            if (!dimBlack.bound) {
                dimBlack.bound = true;
                document.addEventListener("keydown", function () {
                    var d = dimEl;
                    if (!d) return;
                    d.style.zIndex = String(DIM_Z);
                    d.style.transition = "opacity .18s linear";
                    d.style.opacity = String(dimValue() / 100);
                }, true);
            }
        } else {
            e.style.zIndex = String(DIM_Z);
            e.style.transition = "opacity .18s linear";
            e.style.opacity = String(dimValue() / 100);
        }
    }
    function dimSet(v) {
        v = Math.max(0, Math.min(DIM_MAX, Math.round(v)));
        sys.setPref("dim", v);
        dimApply();
    }

    function mainItems() {
        apRefresh();                      /* the screen's own value, read once when the panel opens */
        return [
            { cls: "big", icon: "power", title: APL.t("Sleep"),
              select: function () { sys.sleepNow().catch(function (e) { APL.toast(e.message); }); } },
            { cls: "pill", icon: "wifi", title: "Wi-Fi", tint: "#0a84ff",
              sub: function () { var n = sys.network(); return n.connected ? (n.type === "Wi-Fi" ? n.ssid : n.type) : APL.t("Disconnected"); },
              on: function () { return sys.network().connected; }, select: openSettings(APL.t("Connection")) },
            { cls: "pill", icon: "moon", title: APL.t("Do Not Disturb"), tint: "#5e5ce6",
              sub: function () { return sys.pref("dnd") ? APL.t("On") : APL.t("Off"); },
              on: function () { return sys.pref("dnd"); }, select: function () { sys.setPref("dnd", !sys.pref("dnd")); } },
            { cls: "pill", icon: "airplayAudio", title: "Audio", sub: outputName, select: function () { show("audio"); } },
            { cls: "pill", icon: "timer", title: APL.t("Sleep Timer"), tint: "#ff9f0a", sub: remaining,
              on: function () { return !!sys.pref("sleepAt"); },
              select: function () {
                  var i = TIMERS.indexOf(sys.pref("sleepTimer"));
                  var next = TIMERS[(i + 1) % TIMERS.length];
                  sys.armSleepTimer(next);
                  APL.toast(next ? APL.t("Going to sleep in {n} min", { n: next }) : APL.t("Sleep Timer off"), true);
              } },
            /* v8.9.267 (LG): no game mode on webOS (no per-input picture control, nothing to switch), so the tile is not
               built at all rather than shown dead. */
            global.IS_WEBOS ? null : { cls: "round", icon: "gamepad", title: APL.t("Game Mode"), tint: "#30d158",
              sub: function () { return gameState.pending ? APL.t("When you switch to HDMI or USB-C") : gameState.on ? APL.t("On") : APL.t("Off"); },
              on: function () { return gameState.on; }, select: gameToggle },
            { cls: "round", icon: "access", title: APL.t("Accessibility"), select: openSettings(APL.t("General & Privacy")) },
            { cls: "round", icon: "airplay", title: APL.t("AirPlay and iPhone"), select: function () { show("airplay"); } },
            { cls: "round", icon: "source", title: "Sources", select: function () { close(); APL.openSources(); } },
            /* v8.9.267 (LG): the real backlight slider only exists where the screen answers for it. */
            global.IS_WEBOS
                ? { cls: "slider", type: "dim", icon: "sun", title: APL.t("App dimming") }
                : { cls: "slider", type: "backlight", icon: "sun", title: APL.t("Brightness") },
            { cls: "pill", icon: "airplayAudio", title: APL.t("Quran Radio"), tint: "#0f8a5f",
              sub: function () { return APL.radio && APL.radio.isPlaying() ? APL.t("Playing") : APL.t("Stopped"); },
              on: function () { return !!(APL.radio && APL.radio.isPlaying()); },
              select: function () {
                  if (!APL.radio) return;
                  APL.radio.toggle().then(function () { show("main"); }, function (e) { APL.toast(e.message); });
              } },
            /* v8.9.108 (review 12/51): the panel said nothing about the next prayer. A pill like the Tasks one:
               the name and what is left, and OK opens the prayer page. */
            { cls: "pill", icon: "mosque", title: APL.t("Next prayer"), tint: "#e0b45c",
              /* the pill's sub line is one short line: the name and the clock time (the countdown is on the Home widget) */
              sub: function () {
                  var n = APL.prayer && APL.prayer.next ? APL.prayer.next() : null;
                  if (!n) return APL.t("No data");
                  var hm = APL.prayer && APL.prayer.hhmm ? APL.prayer.hhmm(n.time) : n.time;
                  return n.name + " · " + hm;
              },
              on: function () { return !!(APL.prayer && APL.prayer.next && APL.prayer.next()); },
              select: function () { close(); if (APL.prayerPage && APL.prayerPage.open) APL.prayerPage.open(); } },
            { cls: "pill", icon: "timer", title: APL.t("Tasks"), tint: "#2563eb",
              sub: function () {
                  var nx = APL.tasks && APL.tasks.next();
                  if (nx) return APL.tasks.left(nx.ms);
                  var msd = APL.tasks && APL.tasks.missed ? APL.tasks.missed() : null;
                  return msd ? APL.t("missed its time") : APL.t("Add Task");
              },
              on: function () { return !!(APL.tasks && APL.tasks.next()); },
              select: function () { close(); if (APL.tasksPage) APL.tasksPage.open(); } },
            { cls: "pill", icon: "photo", title: APL.t("Screensaver"), sub: function () { return APL.t("Start"); },
              select: function () { close(); if (APL.screensaver) APL.screensaver.start(); } },
            { cls: "pill", icon: "gear", title: APL.t("Settings"), sub: function () { return APL.t("All settings"); },
              select: openSettings() },
            { cls: "pill", icon: "eye", title: APL.t("Adaptive Picture"), tint: "#0a84ff",
              sub: function () { return ap.busy ? APL.t("Applying…") : !ap.known ? APL.t("Unavailable") : ap.on ? APL.t("On") : APL.t("Off"); },
              on: function () { return !!(ap.known && ap.on); },
              select: apToggle },
            { cls: "round", icon: "search", title: APL.t("Search"), start: true,
              select: function () { close(); if (APL.search) APL.search.open(); } }
        ];
    }

    function audioItems() {
        var list = bt.list || [], out = [{ cls: "head", title: "Audio" }];
        var phones = list.filter(function (d) { return d.kind === "headphones"; });
        var speakers = list.filter(function (d) { return d.kind === "speaker"; });
        var any = list.some(function (d) { return d.connected; });
        function devRow(d) {
            return { cls: "row", icon: d.kind === "headphones" ? "headphones" : "speaker", title: d.name,
                     sub: function () { return (d.connected ? APL.t("Connected") : APL.t("Not connected")) + (d.battery != null ? " · " + d.battery + " %" : ""); },
                     check: function () { return d.connected; }, select: function () { btToggle(d); },
                     hold: function () { btForget(d); } };
        }
        if (phones.length) {
            out.push({ cls: "section", title: APL.t("Headphones") });
            phones.forEach(function (d) { out.push(devRow(d)); });
        }
        out.push({ cls: "section", title: APL.t("Speakers") });
        out.push({ cls: "row", icon: "display", title: APL.t("TV Speakers"), sub: function () { return APL.t("Samsung screen"); },
                   check: function () { return !any; }, select: speakersToTv });
        speakers.forEach(function (d) { out.push(devRow(d)); });
        out.push({ cls: "section", title: bt.failed ? APL.t("Bluetooth list unavailable") : APL.t("Other Devices") });
        out.push({ cls: "row", icon: "bluetooth", title: APL.t("Pair AirPods or Headphones…"),
                   sub: function () { return APL.t("Searches for nearby devices"); },
                   select: function () { show("pair"); } });
        return out;
    }

    function pairItems() {
        var out = [{ cls: "head", title: APL.t("Pair a Device") }];
        var found = Object.keys(scan.found).map(function (k) { return scan.found[k]; });
        out.push({ cls: "section", title: scan.on ? APL.t("Searching…") : APL.t("Devices Found") });
        found.forEach(function (d) {
            out.push({ cls: "row", icon: d.kind === "headphones" ? "headphones" : "speaker", title: d.name,
                       sub: function () { return scan.pairing === d.address ? APL.t("Pairing…") : APL.t("OK to pair"); },
                       select: function () { btPair(d); } });
        });
        if (!found.length && !scan.on) {
            out.push({ cls: "row", icon: "bluetooth", title: APL.t("No Devices Found"),
                       sub: function () { return APL.t("Make sure it's in pairing mode"); } });
        }
        out.push({ cls: "section", title: APL.t("AirPods: case open, button on the back held down") });
        out.push({ cls: "row", icon: "bluetooth", title: scan.on ? APL.t("Searching…") : APL.t("Search Again"),
                   sub: function () { return APL.t("Takes a few dozen seconds"); },
                   select: function () { if (!scan.on) scanStart(); } });
        return out;
    }

    function airplayItems() {
        return [
            { cls: "head", title: APL.t("AirPlay and iPhone") },
            { cls: "section", title: APL.t("From iPhone") },
            { cls: "row", icon: "split", title: APL.t("Mirror the Screen"),
              sub: function () { return APL.t("Control Center › Screen Mirroring › this screen"); } },
            { cls: "row", icon: "airplay", title: APL.t("Send a Video or Photos"),
              sub: function () { return APL.t("AirPlay button in the app, then choose this screen"); } },
            { cls: "row", icon: "remote", title: APL.t("iPhone as a Remote"),
              sub: function () { return APL.t("Home app: add the screen, then Control Center › Remote"); } },
            { cls: "row", icon: "lock", title: APL.t("Connection Code"),
              sub: function () { return APL.t("The screen shows it when the iPhone connects · set it in: Require Code"); },
              select: samsung(CNX + " › " + APL.t("Apple AirPlay Settings") + " › " + APL.t("Require Code")) },
            { cls: "section", title: APL.t("On the Screen") },
            { cls: "row", icon: "gear", title: APL.t("AirPlay and HomeKit Settings"),
              sub: function () { return APL.t("Screen name, passcode, HomeKit"); },
              select: samsung(CNX + " › " + APL.t("Apple AirPlay Settings")) }
        ];
    }

    function show(v) {
        if (view === "main") lastMainIndex = nav.index;
        view = v;
        if (v === "audio") { render(); btRefresh(true).then(function () { if (isOpen && view === "audio") render(); }); return; }
        render();
        if (v === "pair") scanStart();
    }

    /* ---------- rendering ---------- */
    /* A tile's content is written without touching its glass. innerHTML also wiped
       the pane glass.js lays in each tile, and the Control Center redraws every
       tile every 15 s and after each OK: all the buttons showed their plain fill
       until their panes came back, half a second on the M8. Content that has not
       changed is not written at all. */
    function fill(t, html) {
        if (t.__html === html) return;
        t.__html = html;
        var panes = [], i;
        for (i = 0; i < t.children.length; i++) {
            if (t.children[i].classList.contains("cg__glass")) panes.push(t.children[i]);
        }
        t.innerHTML = html;
        for (i = panes.length - 1; i >= 0; i--) t.insertBefore(panes[i], t.firstChild);
    }

    function esc(v) { return String(v === null || v === undefined ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

    function draw(it, t) {
        if (it.cls === "avatar") return;
        var on = it.on && it.on();
        t.classList.toggle("is-on", !!on);
        if (it.on) t.setAttribute("aria-pressed", on ? "true" : "false");   /* v8.9.108 (Voice Guide): the state in words for a screen reader */
        if (it.tint) t.style.setProperty("--tint", it.tint);
        if (it.cls === "slider") { if (it.type === "dim") drawDim(t, null); else drawBacklight(t, null, null); return; }
        /* v8.9.108 (audit A12): a circle that has an on/off state says it in words too; before this the
           Game Mode tile carried its "On"/"Off" in it.sub and draw() dropped it, so the state was colour only. */
        if (it.cls === "round") {
            fill(t, APL.icon(it.icon, 44, 1.9) + (it.on ? '<span class="cc__state">' + esc(it.on() ? APL.t("On") : APL.t("Off")) + "</span>" : ""));
            return;
        }
        if (it.cls === "big") {
            fill(t, '<span class="cc__bigico">' + APL.icon(it.icon, 92, 1.7) + '</span><span class="cc__title">' + esc(it.title) + '</span>');
            return;
        }
        var check = it.check ? '<span class="cc__check">' + (it.check() ? APL.icon("check", 30, 2.6) : "") + '</span>' : "";
        fill(t, '<span class="cc__ico">' + APL.icon(it.icon, it.cls === "row" ? 32 : 38, 2) + '</span>' +
            '<span class="cc__txt"><span class="cc__title">' + esc(it.title) + '</span>' +
            (it.sub ? '<span class="cc__sub">' + esc(it.sub()) + '</span>' : '') + '</span>' + check);
    }

    function drawDim(t, v) {
        var val = (v === null || v === undefined) ? dimValue() : v;
        t.setAttribute("aria-valuemin", "0"); t.setAttribute("aria-valuemax", String(DIM_MAX));
        t.setAttribute("aria-valuenow", String(val)); t.setAttribute("aria-valuetext", String(val) + "%");
        fill(t, '<span class="cc__ico">' + APL.icon("sun", 38, 2) + '</span>' +
            '<span class="cc__bar"><i style="width:' + Math.round(100 * val / DIM_MAX) + '%"></i></span>' +
            '<span class="cc__val">' + val + '%</span>');
    }

    function drawBacklight(t, v, meta) {
        if (meta) { t.setAttribute("aria-valuemin", String(meta.min)); t.setAttribute("aria-valuemax", String(meta.max)); }
        if (v !== null && v !== undefined) { t.setAttribute("aria-valuenow", String(v)); t.setAttribute("aria-valuetext", String(v)); }
        var pct = (v === null || !meta) ? 0 : Math.round(100 * (v - meta.min) / Math.max(1, meta.max - meta.min));
        fill(t, '<span class="cc__ico">' + APL.icon("sun", 38, 2) + '</span>' +
            '<span class="cc__bar"><i style="width:' + pct + '%"></i></span>' +
            '<span class="cc__val">' + (v === null ? "—" : v) + '</span>');
    }

    function render() {
        var keep = nav.index;                  // Bluetooth search: the list grows, focus stays in place
        items = view === "main" ? mainItems() : view === "audio" ? audioItems() : view === "pair" ? pairItems() : airplayItems();
        body.innerHTML = "";
        body.className = "cc__body cc__body--" + view;
        scrollY = 0;
        body.style.transform = "translateY(0)";
        var focusables = [], rounds = null;
        captionEl = null;
        items.forEach(function (it) {
            if (it.cls === "head") {
                var h = el("div", "cc__sheethead", APL.icon("chevron", 30, 2.6) + "<span></span>");
                h.lastChild.textContent = it.title;
                body.appendChild(h);
                return;
            }
            if (it.cls === "section") {
                var s = el("div", "cc__section");
                s.textContent = it.title;
                body.appendChild(s);
                return;
            }
            var t = el("div", "cc__t cc__t--" + it.cls);
            t._item = it;
            /* v8.9.108 (Voice Guide): name and role for a screen reader (the circles have no visible label) */
            t.setAttribute("role", it.cls === "slider" ? "slider" : "button");
            t.setAttribute("aria-label", String(it.title || it.icon || ""));
            draw(it, t);
            if (it.cls === "round") {
                if (!rounds) { rounds = el("div", "cc__rounds"); body.appendChild(rounds); }
                if (it.start) rounds.style.justifyContent = "flex-start";      // Search sits at the left edge
                rounds.appendChild(t);
            } else {
                if (rounds && it.cls !== "round") {
                    captionEl = el("div", "cc__caption");
                    captionEl.__group = rounds;             // the circles this label names
                    body.appendChild(captionEl);
                    rounds = null;
                }
                body.appendChild(t);
            }
            focusables.push(t);
        });
        /* A row with one circle (Search sits on its own) does not need the height
           of a row of four: it stays the small button it was. */
        [].forEach.call(body.querySelectorAll(".cc__rounds"), function (r) {
            if (r.children.length === 1) r.classList.add("cc__rounds--solo");
        });
        /* A round row can be the last group (Search sits on its own): it needs
           its caption all the same, since the circles carry no label. */
        if (rounds) {
            captionEl = el("div", "cc__caption");
            captionEl.__group = rounds;
            body.appendChild(captionEl);
        }
        focusables.forEach(function (t) {
            if (t._item.type === "backlight") {
                sys.tvItem("backlight").then(function (m) {
                    if (m && isOpen) drawBacklight(t, m.target !== undefined ? m.target : m.value, m);
                }, function () {});
            }
        });
        if (view === "main") {
            // The avatar at the top right: the household's profiles
            avatarEl._item = { cls: "avatar", title: APL.t("Profiles"), select: function () { close(); if (APL.profilesUI) APL.profilesUI.open(); } };
            focusables.unshift(avatarEl);
        }
        nav.setTiles(focusables);
        var start = view === "main" ? Math.min(lastMainIndex, focusables.length - 1) : 0;
        // Audio sub-panel: the connected device first, as on tvOS
        if (view === "audio" && !keepFocus) focusables.forEach(function (t, i) { if (t._item.check && t._item.check() && !start) start = i; });
        if (view === "pair" || keepFocus) start = Math.min(keep || 0, focusables.length - 1);
        nav.focus(start);
        paintCaption(nav.current());
        /* The new tiles get their glass in this same frame: waiting for glass.js
           to notice them showed their plain fill for a moment as the panel opened. */
        if (APL.glass && APL.glass.paint) APL.glass.paint();
    }

    function captionOf(it) {
        if (!it || it.cls !== "round") return "";
        return it.sub ? it.title + " · " + it.sub() : it.title;
    }

    /* The round buttons carry no label of their own, so the row under them does.
       There is more than one round row (Game Mode… Sources, then Search), so the
       label is written on the caption that belongs to the focused circle's row
       and every other one is left empty. */
    function paintCaption(t) {
        var caps = body ? body.querySelectorAll(".cc__caption") : [], i, g;
        for (i = 0; i < caps.length; i++) {
            g = caps[i].__group;
            caps[i].textContent = (t && g && g.contains(t)) ? captionOf(t._item) : "";
        }
    }

    function refresh() {
        nav.tiles.forEach(function (t) { if (t._item.type !== "backlight") draw(t._item, t); });
        paintCaption(nav.current());
        var d = new Date(), h = d.getHours(), m = ((d.getMinutes()) < 10 ? "0" : "") + d.getMinutes();
        timeEl.textContent = sys.pref("clockFormat") === "24" ? ((h) < 10 ? "0" : "") + h + ":" + m : ((h % 12) || 12) + ":" + m;
        if (APL.profilesUI) APL.profilesUI.paint(avatarEl, sys.profiles.current());
    }

    function ensureVisible(t) {
        var view = (viewport && viewport.clientHeight ? viewport.clientHeight - 24 : 800), top = t.offsetTop, h = t.offsetHeight;
        if (top + scrollY < 0) scrollY = -top + 10;
        else if (top + h + scrollY > view) scrollY = view - top - h;
        body.style.transform = "translateY(" + scrollY + "px)";
    }

    function buildDom() {
        root = el("section", "cc");
        root.appendChild(el("div", "cc__dim"));
        panel = el("div", "cc__panel");
        var head = el("header", "cc__head");
        timeEl = el("div", "cc__time");
        var icons = el("div", "cc__heads");
        icons.appendChild(el("span", "cc__headico", APL.icon("sliders", 28, 2)));
        avatarEl = el("span", "cc__avatar");
        icons.appendChild(avatarEl);
        head.appendChild(timeEl); head.appendChild(icons);
        viewport = el("div", "cc__viewport");
        body = el("div", "cc__body");
        viewport.appendChild(body);
        panel.appendChild(head); panel.appendChild(viewport);
        root.appendChild(panel);
        document.body.appendChild(root);

        nav = new APL.Nav({
            rows: true,     /* v7.0.5: LEFT/RIGHT stay in the row (no diagonal jumps in the tile grid) */
            onFocus: function (i, t) {
                ensureVisible(t);
                paintCaption(t);
            },
            onSelect: function (i, t) {
                var it = t._item;
                if (it.type === "dim") { dimSet(dimValue() ? 0 : 30); drawDim(t, dimValue()); return; }
                if (it.type === "backlight") {
                    sys.tvItem("backlight").then(function (m) { if (!m || !m.writable) APL.toast(APL.t("Brightness unavailable right now")); },
                                                 function (e) { APL.toast(e.message); });
                    return;
                }
                if (it.select) it.select();
                if (isOpen && nav.tiles.indexOf(t) !== -1) refresh();
            },
            canHold: function (i) { var t = nav.tiles[i]; return !!(t && t._item && t._item.hold); },
            onLongPress: function (i, t) { if (t._item.hold) t._item.hold(); },
            onBack: function () {
                if (view === "pair") { scanStop(); show("audio"); return; }
                if (view !== "main") { view = "main"; render(); return; }
                close();
            },
            onKey: function (code) {
                var t = nav.current(), it = t && t._item;
                if (it && it.type === "dim" && (code === K.LEFT || code === K.RIGHT)) {
                    dimSet(dimValue() + (code === K.RIGHT ? 5 : -5));
                    drawDim(t, dimValue());
                    return true;
                }
                if (it && it.type === "backlight" && (code === K.LEFT || code === K.RIGHT)) {
                    sys.tvAdjust("backlight", code === K.RIGHT ? 2 : -2, function (v, meta) { drawBacklight(t, v, meta); })
                        .catch(function (e) { APL.toast(e.message); });
                    return true;
                }
                return false;
            }
        });
    }

    function open() {
        if (!root) buildDom();
        view = "main";
        /* v8.9.108 (audit): the place the viewer left is kept between openings (it was reset to 2 every time, wiping what show()
           saved). The first opening, and a last place on "Sleep" (1), start on Wi-Fi (2): never "Sleep" by mistake. */
        if (!(lastMainIndex >= 0) || lastMainIndex === 1) lastMainIndex = 2;
        render();
        refresh();
        root.classList.add("is-open");
        document.body.classList.add("has-cc");
        try { if (APL.glass && APL.glass.paint) APL.glass.paint(); } catch (e) {}      // v8.6.6: the tiles' glass in the same frame as the panel, not 40-90 ms later
        /* v8.9.267 (LG): while the panel is open the wallpaper is behind the panel's own dark backdrop, so the dim
           layer is moved inside the panel root, above that backdrop and below the panel: the slider's effect is
           visible while it moves. On close it goes back to the page. */
        if (global.IS_WEBOS && dimEl && root && panel) { dimEl.style.zIndex = "0"; root.insertBefore(dimEl, panel); }
        APL.pushNav(nav);
        isOpen = true;
        btRefresh(false).then(function () { if (isOpen && view === "main") refresh(); });
        gameRefresh();
        sys.readSleepTimer().then(function () { if (isOpen && view === "main") refresh(); });
    }

    function close() {
        if (!isOpen) return;
        scanStop();
        if (global.IS_WEBOS && dimEl) { dimEl.style.zIndex = String(DIM_Z); document.body.appendChild(dimEl); }
        root.classList.remove("is-open");
        document.body.classList.remove("has-cc");
        APL.popNav(nav);
        isOpen = false;
    }

    APL.timers.every("cc-refresh", 15000, function () { if (isOpen) refresh(); });   // v1.2.100: shared timer

    APL.dim = { apply: dimApply, set: dimSet, value: dimValue, black: dimBlack, max: DIM_MAX };
    dimApply();                     /* the saved dim is on from the first frame, before the panel is ever opened */

    APL.controlCenter = {
        open: open, close: close, isOpen: function () { return isOpen; },
        toggle: function () { if (isOpen) close(); else open(); },
        openAirPlay: function () { if (!isOpen) open(); show("airplay"); },     // no second pushNav when already open
        openAudio: function () { if (!isOpen) open(); show("audio"); }
    };
})(window);
