/* node tests/iqama-screen.test.js - the iqama mihrab: its own screen inside the launcher, a countdown read from the
   wall clock, a soft lock that says what it can and cannot stop, and a three-second Back to leave. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
function mkEl(tag) {
    var e = { tagName: String(tag || "div").toUpperCase(), className: "", textContent: "", style: {}, children: [], parentNode: null, _on: {}, id: "" };
    e.appendChild = function (c) { c.parentNode = e; e.children.push(c); return c; };
    e.removeChild = function (c) { e.children = e.children.filter(function (x) { return x !== c; }); c.parentNode = null; return c; };
    e.setAttribute = function () {}; e.getAttribute = function () { return null; };
    e.addEventListener = function (k, fn) { (e._on[k] = e._on[k] || []).push(fn); };
    e.removeEventListener = function (k, fn) { e._on[k] = (e._on[k] || []).filter(function (x) { return x !== fn; }); };
    Object.defineProperty(e, "innerHTML", { get: function () { return e._html || ""; }, set: function (v) { e._html = String(v); } });
    return e;
}
var doc = { head: mkEl("head"), body: mkEl("body"), createElement: function (t) { return mkEl(t); },
    addEventListener: function (k, fn) { (doc._on[k] = doc._on[k] || []).push(fn); },
    removeEventListener: function (k, fn) { doc._on[k] = (doc._on[k] || []).filter(function (x) { return x !== fn; }); },
    _on: {} };
doc.head.appendChild = function (c) { c.parentNode = doc.head; doc.head.children.push(c); return c; };
var timers = [];
var g = { document: doc, setInterval: function (fn, ms) { timers.push({ fn: fn, ms: ms, i: true }); return timers.length; },
    clearInterval: function () {}, setTimeout: function (fn, ms) { timers.push({ fn: fn, ms: ms }); return timers.length; },
    clearTimeout: function () {}, tizen: { tvinputdevice: { registerKey: function () {} } }, webapis: { appcommon: { setScreenSaver: function () {} } } };
g.APL = { lang: "ar", t: function (s) { return s; }, tx: function (s) { return s; }, digits: function (s) { return s; } };
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "iqama.js"), "utf8");
new Function("window", "document", "setInterval", "clearInterval", "setTimeout", "clearTimeout", "tizen", "webapis", src)(
    g, doc, g.setInterval, g.clearInterval, g.setTimeout, g.clearTimeout, g.tizen, g.webapis);
var I = g.APL.iqama;
assert.ok(I && typeof I.start === "function" && typeof I.stop === "function", "the launcher has an iqama screen");
assert.strictEqual(I.exitHoldMs, 3000, "the way out is a three-second hold");
assert.strictEqual(I._mmss(20 * 60000), "20:00", "twenty minutes reads 20:00");
assert.strictEqual(I._mmss(65 * 1000), "01:05", "a minute and five seconds keeps its zero");
assert.strictEqual(I._mmss(0), "00:00", "and the end is zero");
assert.strictEqual(I._nameOf("isha"), "العشاء", "the prayer is named in Arabic");
assert.ok(/Date\.now\(\)/.test(src) && /function leftMs\(\) \{ return Math\.max\(0, until - Date\.now\(\)\); \}/.test(src), "the countdown comes from the wall clock, not from a count of ticks");
assert.ok(/position:fixed;top:0;right:0;bottom:0;left:0;z-index:12000/.test(src), "it covers the screen from inside the launcher, spelled out for the TV's Chromium");
assert.ok(/addEventListener\("keydown", keyHandler, true\)/.test(src) && /registerKey/.test(src), "the keys are captured and registered: a soft lock");
assert.ok(/hold Back for three seconds|Hold Back for three seconds/.test(src) || /رجوع ٣ ثواني/.test(src), "the screen tells the user how to leave");
assert.ok(!/tvwindow|setSource/i.test(src), "it touches no TVWindow and no source switch: it is a screen of the launcher, not a layer over another app");
assert.ok(/setScreenSaver\(false\)/.test(src) && /setScreenSaver\(true\)/.test(src), "the TV's own screen saver is held off while it is up, and given back after");
console.log("ok   the iqama mihrab: own screen, wall-clock countdown, soft lock, three-second Back");
