/* node tests/wallpaper-current.test.js - v8.9.192
   The picture behind the Home Screen. What this test holds:
     1. APL.wallpapers exports current - the function launcher.js asks for the wallpaper. It did not, and
        wallpaperFor() therefore always answered null: the wallpaper never reached the screen and the Home
        Screen fell back to the app's own art or to a colour glow.
     2. current() answers a real picture path with the default settings (rotation over the local list).
     3. Home Wallpapers off answers null, so the app art shows as it should.
     4. A pinned picture answers that picture.
   The file is loaded whole, with the few browser pieces it touches stubbed. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "home-wallpapers.js"), "utf8");

function world(prefs) {
    var store = {}, w = {
        Promise: Promise, JSON: JSON, Error: Error, Math: Math, Date: Date, String: String, Object: Object,
        Array: Array, setTimeout: function () {}, clearTimeout: function () {}, setInterval: function () {}, clearInterval: function () {},
        navigator: { language: "en" },
        document: { createElement: function () { return { style: {}, appendChild: function () {}, setAttribute: function () {} }; },
                    documentElement: { appendChild: function () {} }, addEventListener: function () {} },
        Image: function () { this.onload = null; this.onerror = null; this.src = ""; },
        localStorage: {
            getItem: function (k) { return store[k] === undefined ? null : store[k]; },
            setItem: function (k, v) { store[k] = String(v); },
            removeItem: function (k) { delete store[k]; }
        },
        APL_ASSET: function (p) { return p; },
        APL: null,
        sys: null
    };
    var prefsAll = Object.assign({ wallpapers: true, wallpaperSource: "local", wallpaperPick: "", wallpaperEvery: 5,
        wallpaperUrl: "", onlineWallpaperSource: "both" }, prefs || {});
    var listeners = {};
    w.sys = {
        pref: function (k) { return prefsAll[k]; },
        setPref: function (k, v) { prefsAll[k] = v; },
        onPref: function (k, fn) { (listeners[k] = listeners[k] || []).push(fn); },
        t: function (s) { return s; },
        timers: { every: function () {} }
    };
    w.APL = {
        sys: w.sys, t: function (s) { return s; }, tx: function (s) { return s; }, lang: "en",
        toast: function () {}, timers: { every: function () {} }
    };
    w.window = w; w.global = w;
    vm.runInNewContext(src, w);
    return w;
}

/* 1. the export exists at all - this is the bug, and the assertion that would have caught it */
var w1 = world();
assert.ok(w1.APL.wallpapers, "home-wallpapers.js publishes APL.wallpapers");
assert.strictEqual(typeof w1.APL.wallpapers.current, "function",
    "APL.wallpapers.current is exported: launcher.js asks it for the Home Screen picture");

/* 2. with the defaults it answers a real picture from the local list */
var cur = w1.APL.wallpapers.current();
assert.ok(cur && typeof cur === "string", "current() answers a path, not null: " + cur);
assert.ok(/images\/wallpapers\/wp\d+\.webp$/.test(cur), "and it is one of the packaged wallpapers: " + cur);
var list = w1.APL.wallpapers.list();
assert.ok(list.length >= 6, "the local rotation has its six pictures: " + list.length);

/* 3. Home Wallpapers off: no wallpaper, the app's own art shows */
var w3 = world({ wallpapers: false });
assert.strictEqual(w3.APL.wallpapers.current(), null, "off answers null");

/* 4. a pinned picture is the one answered */
var w4 = world({ wallpaperPick: "images/wallpapers/wp04.webp" });
assert.strictEqual(w4.APL.wallpapers.current(), "images/wallpapers/wp04.webp", "a pinned picture is the one answered");

/* 5. and the caller is real: launcher.js asks for it */
var launcher = fs.readFileSync(path.join(__dirname, "..", "app", "js", "launcher.js"), "utf8");
assert.ok(/APL\.wallpapers\.current\(\)/.test(launcher), "launcher.js asks APL.wallpapers.current()");
assert.ok(/function wallpaperFor\(\)/.test(launcher), "and that is what wallpaperFor() reads");

console.log("PASS: the wallpaper behind the Home Screen - exported, a real path by default, null when off, pinned honoured");
