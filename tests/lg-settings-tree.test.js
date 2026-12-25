/* node tests/lg-settings-tree.test.js - the Samsung-only rows are not offered on an LG screen.
   Everything in "Vetro Root Controls" that needs root on a Samsung TV through Vetro is left out of the LG tree; what is left
   in that menu (the alert check and the in-app adhan test, which do work on webOS) stays, under a name that does not promise
   root. v8.9.267 also took the Game Mode, Kid Mode Limits and Volume/Mute rows out on LG. Samsung keeps its tree untouched.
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
/* v8.9.267: the menu is not dropped (the alert check and the adhan test live in it) and not left under a name that
   promises root it cannot deliver - it is renamed on LG, and every root-only row inside it is gone. */
assert.strictEqual(lg.indexOf("Vetro Root Controls"), -1, "an LG screen is not offered Vetro Root Controls");
assert.ok(lg.indexOf("فحص التنبيه والأذان") >= 0, "the LG menu is named for what is left in it");
function labels(json) {
    var out = [];
    (function walk(n) {
        if (Array.isArray(n)) return n.forEach(walk);
        if (!n || typeof n !== "object") return;
        if (n.label) out.push(n.label);
        if (n.children) walk(n.children);
    })(JSON.parse(json));
    return out;
}
var lgL = labels(lg), samL = labels(sam);
["Volume", "Mute", "Game Mode", "قيود وضع الطفل"].forEach(function (k) {
    assert.strictEqual(lgL.indexOf(k), -1, k + " is not built on LG");
    assert.ok(samL.indexOf(k) >= 0, k + " is still there on Samsung");
});
assert.ok(lgL.indexOf("Auto Volume") >= 0, "the rows that do work are untouched (Auto Volume)");
assert.strictEqual(sam.indexOf("About Vetro") >= 0, true, "a Samsung screen still explains what Vetro is");
assert.strictEqual(lg.indexOf("About Vetro"), -1, "an LG screen is not told about a Samsung-only root tool");
/* the rest of the tree is still there: the LG tree is large and keeps the ordinary pages */
assert.ok(lg.length > 40000, "the LG tree still holds the ordinary settings (" + lg.length + " chars)");
assert.ok(lg.indexOf("Alert Readiness Check") >= 0, "and the alert check row is still reachable there");
assert.ok(sam.length > lg.length, "the Samsung tree is the larger one (" + sam.length + " vs " + lg.length + ")");

console.log("lg-settings-tree: ok");

/* v8.9.306: camera notifications are a root receiver + the bridge + Samsung's notification card. webOS has none of
   them, so the menu is not built on LG at all (it used to be built and every row failed). */
var st2 = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");
assert.ok(/Camera notifications[\s\S]{0,400}?إشعارات الكاميرا/.test(st2) || /"Camera notifications"/.test(st2),
    "the camera-notifications menu is named in LG_GONE");
assert.ok(/if \(!global\.IS_WEBOS\) global\.setTimeout\(function \(\) \{ try \{ watch\(\)/.test(
    fs.readFileSync(path.join(__dirname, "..", "app", "js", "ezviz.js"), "utf8")),
    "ezviz.js starts no timer on webOS");
