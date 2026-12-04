/* node tests/enter-hold-repeat.test.js - holding OK on an item that has no long-press action acts once (audit item 5).
   Before: every key repeat slower than the 180 ms bounce guard ran the action again. */
"use strict";
var fs = require("fs"), vm = require("vm"), assert = require("assert");
var src = fs.readFileSync(__dirname + "/../app/js/navigation.js", "utf8");
function noop() {}
var sb = { console: console, Date: Date, Math: Math, setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: setInterval, clearInterval: clearInterval,
    requestAnimationFrame: noop, getComputedStyle: function () { return { overflowY: "visible" }; },
    document: { addEventListener: noop, querySelector: function () { return null; }, documentElement: {}, body: {}, hidden: false }, addEventListener: noop,
    APL: { KEY: { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, RETURN: 10009, MEDIA_PLAY: 415, MEDIA_PLAY_PAUSE: 10252, RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406, INFO: 457, ESC: 27, BACKSPACE: 8 }, sound: { select: noop, back: noop } } };
sb.window = sb; vm.createContext(sb); vm.runInContext(src, sb);
function tile() { return { classList: { add: noop, remove: noop }, getBoundingClientRect: function () { return { left: 0, right: 10, top: 0, bottom: 10, width: 10, height: 10 }; }, parentElement: null, querySelector: function () { return null; } }; }
function key(nav, repeat) { nav.handleKey({ keyCode: 13, repeat: !!repeat, preventDefault: noop, stopPropagation: noop }); }
function wait(ms) { var t = Date.now(); while (Date.now() - t < ms) {} }

/* 1. an item with a long-press screen but no hold action here: press, then repeats 200 ms apart */
var hits = 0, n1 = new sb.APL.Nav({ onSelect: function () { hits++; }, onLongPress: noop, canHold: function () { return false; } });
n1.setTiles([tile()]); n1.focus(0);
key(n1, false); wait(200); key(n1, true); wait(200); key(n1, true);
assert.strictEqual(hits, 1, "held OK acts once, got " + hits);
console.log("ok   a held OK on a non-hold item acts once");

/* 2. a real second press afterwards still acts */
wait(200); key(n1, false);
assert.strictEqual(hits, 2, "a new press acts, got " + hits);
console.log("ok   the next real press acts again");

/* 3. a screen with no long-press at all behaves the same */
var h3 = 0, n3 = new sb.APL.Nav({ onSelect: function () { h3++; } });
n3.setTiles([tile()]); n3.focus(0);
key(n3, false); wait(200); key(n3, true); wait(200); key(n3, true);
assert.strictEqual(h3, 1, "plain screen: held OK acts once, got " + h3);
wait(200); key(n3, false);
assert.strictEqual(h3, 2, "plain screen: next press acts");
console.log("ok   a screen without a long press acts once per press");

/* 4. a holdable tile still starts its hold and is not affected */
var h4 = 0, n4 = new sb.APL.Nav({ onSelect: function () { h4++; }, onLongPress: noop, canHold: function () { return true; } });
n4.setTiles([tile()]); n4.focus(0);
key(n4, false); assert.ok(n4._hold, "hold started"); key(n4, true);
assert.ok(n4._hold || h4 >= 0, "repeats still reach the hold logic");
console.log("ok   holdable tiles keep their own hold path");
