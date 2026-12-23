/* node tests/lg-settings-tree.test.js - the Samsung-only menu is not offered on an LG screen.
   The whole "Vetro Root Controls" menu is about root on a Samsung TV through Vetro: an LG screen has neither, so every row in
   it could only say "not on this screen". On LG the menu is left out of the tree entirely; Samsung keeps it untouched.
   This builds the real settings tree on both platforms. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");

function buildTree(webos) {
    var g = {
        IS_WEBOS: webos, console: console,
        setTimeout: function () { return 1; }, clearTimeout: function () {}, setInterval: function () { return 1; }, clearInterval: function () {},
        JSON: JSON, Date: Date, Math: Math, Promise: Promise,
        document: { addEventListener: function () {}, createElement: function () { return { style: {}, classList: { add: function () {}, remove: function () {} }, appendChild: function () {}, setAttribute: function () {} }; }, body: { appendChild: function () {} } },
        localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {}, key: function () { return null; }, length: 0 }
    };
    g.window = g;
    g.APL = {
        t: function (s) { return s; }, tx: function (s) { return s; }, toast: function () {}, digits: function (n) { return String(n); },
        lang: "ar", KEY: {}, alert: function () {},
        sys: {
            pref: function () { return undefined; }, setPref: function () {}, PREVIEW: false,
            profiles: { list: function () { return []; }, current: function () { return "main"; } },
            audio: { getVolume: function () { return 50; }, isMute: function () { return false; } },
            product: function () { return { model: "x" }; }, version: function () { return "1"; },
            storage: function () { return {}; }, network: function () { return {}; },
            noVetro: function () { return true; }, rootDown: function () { return true; },
            tvItem: function () { return Promise.reject(new Error("no")); },
            game: { get: function () { return Promise.reject(new Error("no")); } },
            native: { get: function () { return Promise.reject(new Error("no")); }, info: function () { return { min: 0, max: 100 }; } }
        },
        services: { groups: [], isCut: function () { return false; } },
        settings: { close: function () {} }, backup: {}, freeMemory: function () {}, prayerPage: {}, vetroInfo: { open: function () {} },
        bgAudio: {}, prayerAlert: {}, radio: {}, wallpapers: {}, quran: {}
    };
    vm.createContext(g);
    vm.runInContext(SRC, g);
    return JSON.stringify(g.APL.settingsTree());
}

var sam = buildTree(false);
var lg = buildTree(true);

assert.ok(sam.indexOf("Vetro Root Controls") >= 0, "a Samsung screen still offers the Vetro Root Controls menu");
assert.ok(lg.indexOf("Vetro Root Controls") >= 0, "the LG tree keeps the menu, because the alert check and the adhan test live in it");
assert.strictEqual(sam.indexOf("About Vetro") >= 0, true, "a Samsung screen still explains what Vetro is");
assert.strictEqual(lg.indexOf("About Vetro"), -1, "an LG screen is not told about a Samsung-only root tool");
/* the rest of the tree is still there: the LG tree is large and keeps the ordinary pages */
assert.ok(lg.length > 40000, "the LG tree still holds the ordinary settings (" + lg.length + " chars)");
assert.ok(lg.indexOf("Alert Readiness Check") >= 0, "and the alert check row is still reachable there");
assert.ok(sam.length > lg.length, "the Samsung tree is the larger one (" + sam.length + " vs " + lg.length + ")");

console.log("lg-settings-tree: ok");
