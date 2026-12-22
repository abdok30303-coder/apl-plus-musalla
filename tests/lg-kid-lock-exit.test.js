/* node tests/lg-kid-lock-exit.test.js - a child profile on an LG screen is never a lock-out.
   Leaving a child profile is a three-second hold on the remote's Mute key, taken over with
   tizen.tvinputdevice.registerKey. webOS does not hand Mute to an app and the webOS layer's registerKey is a no-op, so
   on an LG screen that exit would not exist. Back is a key every webOS app receives, so a three-second hold on Back
   does the same job there. Samsung keeps the Mute key alone. This runs the real kid-lock.js in a sandbox with a fake
   clock and a fake profile store. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "kid-lock.js"), "utf8");

function run(opts) {
    var timers = [], nextId = 1, exits = 0, toasts = [], listeners = {};
    var g = {
        IS_WEBOS: !!opts.webos,
        setTimeout: function (fn, ms) { var id = nextId++; timers.push({ id: id, fn: fn, ms: ms }); return id; },
        clearTimeout: function (id) { timers = timers.filter(function (t) { return t.id !== id; }); },
        addEventListener: function (type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
        document: { addEventListener: function () {}, hidden: false },
        console: console
    };
    g.APL = {
        t: function (s) { return s; },
        toast: function (m) { toasts.push(m); },
        sys: {
            profiles: {
                isKid: function () { return opts.kid !== false; },
                exitKid: function () { exits++; return true; },
                onChange: function () {},
                registerKey: function () {}
            },
            audio: { setMute: function () {}, isMute: function () { return false; } }
        }
    };
    g.window = g;
    vm.createContext(g);
    vm.runInContext(SRC, g);
    return {
        g: g,
        fire: function (type, keyCode, key) {
            (listeners[type] || []).forEach(function (fn) {
                fn({ keyCode: keyCode, key: key || "", preventDefault: function () {}, stopImmediatePropagation: function () {} });
            });
        },
        advance: function (ms) {
            var due = timers.filter(function (t) { return t.ms <= ms; });
            timers = timers.filter(function (t) { return t.ms > ms; });
            due.forEach(function (t) { t.fn(); });
            return due.length;
        },
        exits: function () { return exits; },
        toasts: toasts
    };
}

/* ---- 1. an LG screen: a three-second hold on Back leaves the child profile ---- */
var lg = run({ webos: true });
lg.fire("keydown", 461, "Back");
assert.strictEqual(lg.exits(), 0, "the exit does not happen on key-down");
assert.strictEqual(lg.advance(3000), 1, "a timer of three seconds is armed");
assert.strictEqual(lg.exits(), 1, "the hold exits the child profile");
assert.ok(lg.toasts.length >= 1, "the owner is told the child mode was left");

/* ---- 2. a short Back press changes nothing (it must still navigate) ---- */
var short = run({ webos: true });
short.fire("keydown", 461, "Back");
short.fire("keyup", 461, "Back");
assert.strictEqual(short.advance(5000), 0, "no timer survives a short press");
assert.strictEqual(short.exits(), 0, "a short Back press does not exit the child profile");

/* ---- 3. the Mute key still works on an LG screen when it does arrive ---- */
var mute = run({ webos: true });
mute.fire("keydown", 449, "VolumeMute");
assert.strictEqual(mute.advance(3000), 1, "the Mute hold still arms its timer");
assert.strictEqual(mute.exits(), 1, "the Mute hold still exits");

/* ---- 4. a Samsung screen is untouched: Back does nothing there ---- */
var sam = run({ webos: false });
sam.fire("keydown", 461, "Back");
assert.strictEqual(sam.advance(5000), 0, "no timer is armed for Back on a Samsung screen");
assert.strictEqual(sam.exits(), 0, "Back never exits a child profile on a Samsung screen");
sam.fire("keydown", 449, "VolumeMute");
assert.strictEqual(sam.advance(3000), 1, "the Mute key still does on a Samsung screen");

/* ---- 5. outside a child profile nothing happens on either platform ---- */
var adult = run({ webos: true, kid: false });
adult.fire("keydown", 461, "Back");
assert.strictEqual(adult.advance(5000), 0, "no Back hold outside a child profile");

console.log("lg-kid-lock-exit: ok");
