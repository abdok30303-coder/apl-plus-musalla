/* v8.9.130: what the Settings screen needs around it so tests/settings-cover-shot.html can draw the real
   settings.js + settings-tree.js at 1920x1080 without the rest of the launcher. Anything the screen asks for
   that is not defined here answers with a harmless universal stub: callable, any property, empty length. */
(function (global) {
    "use strict";
    var stub = (function make() {
        var f = function () { return make(); };
        return new Proxy(f, {
            get: function (t, k) {
                if (k === "length") return 0;
                if (k === "then") return undefined;              // never look like a promise
                if (k === Symbol.toPrimitive) return function () { return ""; };
                if (k === "toString") return function () { return ""; };
                if (k === "forEach" || k === "map" || k === "filter" || k === "slice") return function () { return make(); };
                if (k === "indexOf") return function () { return -1; };
                if (k === "hasOwnProperty") return function () { return false; };
                return make();
            },
            apply: function () { return make(); }
        });
    })();

    var prefs = {
        hdmiCover: false, hdmiCoverDim: 40, hdmiCoverColor: "black",
        uiSounds: true, bigText: false, fontScale: "100", highContrast: false, reduceMotion: false,
        hiddenApps: [], aerialHidden: [], lang: "ar"
    };

    var real = {
        lang: "ar",
        rtl: true,
        toast: function () {},
        tip: function () {},
        sound: { tick: function () {}, back: function () {}, select: function () {} },
        icon: function (name, size) {
            return '<svg class="stubico" width="' + (size || 60) + '" height="' + (size || 60) + '" viewBox="0 0 24 24" aria-hidden="true">' +
                   '<circle cx="12" cy="12" r="9" fill="none" stroke="#c9973b" stroke-width="1.4"/></svg>';
        },
        sys: new Proxy({
            PREVIEW: true,
            pref: function (k) { return prefs[k]; },
            setPref: function (k, v) { prefs[k] = v; },
            noteSourceStep: function () {},
            audio: { isMute: function () { return false; }, volume: function () { return 20; }, outputMode: function () { return "-"; } }
        }, { get: function (t2, k2) { if (k2 in t2) return t2[k2]; return function () { return undefined; }; } }),
        coverLock: { unlocked: function () { return true; }, isSet: function () { return true; }, wasSet: function () { return true; } },
        wallpapers: { preview: function () {}, list: function () { return []; } },
        settings: null,
        pushNav: function () {},
        popNav: function () {}
    };

    /* keep whatever i18n.js and navigation.js already put on APL (APL.t above all) */
    try { for (var k0 in window.APL) { if (!(k0 in real)) real[k0] = window.APL[k0]; } } catch (e0) {}

    global.APL = new Proxy(real, {
        get: function (t, k) {
            if (k in t) return t[k];
            if (k === "settings" || k === "settingsTree" || k === "t") return t[k];
            return stub;
        }
    });
})(window);
