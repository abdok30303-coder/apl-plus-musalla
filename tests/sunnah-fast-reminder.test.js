/* node tests/sunnah-fast-reminder.test.js — Settings › Prayer and Quran › Sunnah Fast Reminder.
   prayer.js extrasTick draws the "tomorrow is a sunnah fast" line after Maghrib; the switch
   (pref sunnahFastReminder) must turn it off, and its default (unset) must keep today's behaviour. */
"use strict";
var fs = require("fs"), vm = require("vm"), assert = require("assert");

function load(prefs) {
    var lines = {}, toggles = [];
    var sandbox = {
        console: console, Date: Date, Math: Math, JSON: JSON, Intl: Intl, String: String, Number: Number, Object: Object, Array: Array,
        setTimeout: function () { return 0; }, clearTimeout: function () {}, setInterval: function () { return 0; }, clearInterval: function () {},
        addEventListener: function () {},
        localStorage: { getItem: function () { return null; }, setItem: function () {} },
        document: {
            body: { classList: { toggle: function (c, on) { toggles.push([c, on]); } } },
            addEventListener: function () {}, querySelector: function () { return null; }, querySelectorAll: function () { return []; },
            documentElement: { classList: { add: function () {}, remove: function () {}, toggle: function () {} }, style: {} }, createElement: function () { return { style: {}, classList: { add: function () {}, remove: function () {} }, appendChild: function () {} }; }
        },
        APL_SITE: { prayer: {} },
        APL: {
            lang: "ar",
            t: function (k) { return k; }, tx: function (k) { return k; },
            homeStatus: { set: function (k, v) { lines[k] = v; } },
            islamic: {
                /* tomorrow = 9 Muharram: the Ashura eve line */
                toHijri: function () { return { y: 1448, m: 1, d: 9 }; },
                jdn: function () { return 2460000; },
                weekday: function () { return 0; },
                clearCache: function () {}
            },
            sys: {
                pref: function (k) { return Object.prototype.hasOwnProperty.call(prefs, k) ? prefs[k] : null; },
                setPref: function (k, v) { prefs[k] = v; },
                onPref: function () {}
            }
        }
    };
    sandbox.window = sandbox;
    sandbox.global = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(__dirname + "/../app/js/prayer.js", "utf8"), sandbox);
    assert.ok(sandbox.APL.prayer && typeof sandbox.APL.prayer._extrasTick === "function", "prayer.js must expose _extrasTick for the switch test");
    return { tick: sandbox.APL.prayer._extrasTick, lines: lines, toggles: toggles };
}

/* 18:00 on a day whose Maghrib is 17:00: the after-Maghrib window */
var t = { maghrib: "17:00", isha: "18:30", fajr: "05:10" };
var now = new Date(2026, 10, 9, 18, 0, 0);
var day = "2026-11-09";

var on = load({});                        /* the pref was never set: the default must be ON */
on.tick(t, day, now);
assert.ok(on.lines.fast && on.lines.fast.length > 0, "default: the sunnah-fast line is drawn, got " + JSON.stringify(on.lines.fast));

var off = load({ sunnahFastReminder: false });
off.tick(t, day, now);
assert.strictEqual(off.lines.fast, "", "switch off: the sunnah-fast line must be empty");

var explicitOn = load({ sunnahFastReminder: true });
explicitOn.tick(t, day, now);
assert.ok(explicitOn.lines.fast && explicitOn.lines.fast.length > 0, "switch on: the line is drawn");

/* the Friday line is a separate row and must not be touched by this switch */
assert.strictEqual(typeof off.lines.friday, "string", "the Friday line is still written when the fast switch is off");

console.log("PASS: sunnah fast reminder — default on, off hides the line, the Friday line is unaffected");
