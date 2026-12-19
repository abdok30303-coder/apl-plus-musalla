/* node tests/search-nav-rows.test.js - v8.9.148 (user, 19 Dec 2026): on the Search screen, LEFT/RIGHT on a result
   must move to the app beside it and stop at the end of the row, not jump up to the letter bar. The bar is one press
   of UP away. The screen already asks for Nav's rows mode; the v8.7.67 rule that turned LEFT/RIGHT into "next letter"
   is what sent the focus up there, and it is gone. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "navigation.js"), "utf8");

function noop() {}
var sandbox = {
    console: console, Date: Date, Math: Math, setTimeout: setTimeout, clearTimeout: clearTimeout,
    setInterval: setInterval, clearInterval: clearInterval, requestAnimationFrame: noop,
    getComputedStyle: function () { return { overflowY: "visible" }; },
    document: { addEventListener: noop, querySelector: function () { return null; }, documentElement: {}, body: {}, hidden: false },
    addEventListener: noop,
    APL: { KEY: { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, RETURN: 10009, MEDIA_PLAY: 415, MEDIA_PLAY_PAUSE: 10252, RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406, INFO: 457, ESC: 27, BACKSPACE: 8 },
           sound: { select: noop, back: noop, tick: noop, edge: noop } }
};
sandbox.window = sandbox; vm.createContext(sandbox); vm.runInContext(src, sandbox);

/* A tile at a grid position: 6 columns, the letters on a row of their own above the results. */
function tile(x, y, w, h, tag) {
    return {
        tag: tag || "", _app: true,
        classList: { add: noop, remove: noop, toggle: noop, contains: function () { return false; } },
        getBoundingClientRect: function () { return { left: x, right: x + w, top: y, bottom: y + h, width: w, height: h }; },
        parentElement: null, parentNode: null, offsetParent: {}, querySelector: function () { return null; }
    };
}
var W = 190, H = 120, GAP = 24, COLS = 6;
function grid(row, col, tag) { return tile(85 + col * (W + GAP), 400 + row * (H + 90), W, H, tag); }

/* the letter bar (row 0 of the nav, above the results) + two full rows of results + one short last row */
var tiles = [tile(85, 240, 200, 60, "tool")];
for (var i = 0; i < 8; i++) tiles.push(tile(300 + i * 90, 240, 70, 60, "key" + i));
var keyCount = tiles.length;
for (i = 0; i < COLS * 2; i++) tiles.push(grid(0, i % COLS, "app" + i));
for (i = 0; i < 3; i++) tiles.push(grid(1, i, "app" + (COLS * 2 + i)));

var edges = 0, nav = new sandbox.APL.Nav({ rows: true, onSelect: noop, onBack: noop, onEdge: function () { edges++; } });
nav.setTiles(tiles);
sandbox.APL.pushNav(nav);

function at(i) { nav.focus(i); }
var base = keyCount;                     // first result tile

/* 1. RIGHT on a result goes to the app beside it, and so does LEFT back */
at(base);
nav.move("right");
assert.strictEqual(nav.index, base + 1, "RIGHT moves to the app beside it");
nav.move("left");
assert.strictEqual(nav.index, base, "LEFT comes back");

/* 2. the end of a row stops instead of climbing into the letter bar */
at(base + COLS - 1);                      // last app of the first result row
nav.move("right");
assert.strictEqual(nav.index, base + COLS - 1, "at the end of the row the focus stays on the app");
assert.strictEqual(edges, 1, "and the screen is told it was an edge");

/* 3. the short last row: no app beside the third one, so it stays put */
var lastRow = base + COLS * 2;
at(lastRow + 2);
nav.move("right");
assert.strictEqual(nav.index, lastRow + 2, "a lone app at the end of the last row stays put");
assert.strictEqual(edges, 2, "edge reported, no jump upwards");

/* 4. LEFT on the first app of a row also stops */
at(base + COLS);
nav.move("left");
assert.strictEqual(nav.index, base + COLS, "the first app of a row does not jump to the row above");

/* 5. UP from the first result row still reaches the letter bar, which is how a letter is chosen now */
at(base);
nav.move("up");
assert.ok(nav.index < keyCount, "UP from the results reaches the letter bar (index " + nav.index + ")");

/* 6. DOWN from the bar goes back into the results */
at(1);
nav.move("down");
assert.ok(nav.index >= base, "DOWN from the letters goes into the results");

/* ---- and the screen itself no longer intercepts LEFT/RIGHT on an app ---- */
var search = fs.readFileSync(path.join(__dirname, "..", "app", "js", "search.js"), "utf8");
assert.ok(!/left\/right = next\/previous letter/.test(search), "the v8.7.67 'next letter' rule is gone");
assert.ok(!/code === K\.LEFT \? dx >= -1 : dx <= 1/.test(search), "and its geometry with it");
assert.ok(/rows: true,     \/\* v7\.0\.5: LEFT\/RIGHT stay in the row/.test(search), "the screen still asks for rows mode");
assert.ok(/if \(code >= 48 && code <= 57\) \{ type\(String\(code - 48\)\); return true; \}/.test(search), "the digits still filter");
console.log("ok   search nav: left/right stay in the results row, stop at its ends, UP reaches the letters");
