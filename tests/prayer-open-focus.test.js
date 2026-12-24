/* node tests/prayer-open-focus.test.js - the prayer page opens on the FIRST tile of the FIRST row, and the
   left/right arrows wrap around the visible row instead of stopping dead at its end.
   Why: focusIndex is a module variable that outlives a close, so the page used to reopen on whatever tile was
   focused last (usually the occasions strip at the bottom of the page), and from there the remote had nowhere
   to go: left/right stopped at the row's end and down found no row below. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-page.js"), "utf8");

/* 1. open() resets the focus before it renders */
var openBody = /function open\(\) \{([\s\S]*?)APL\.pushNav\(nav\);/.exec(src);
assert.ok(openBody, "open() is still there");
assert.ok(/focusIndex = 0;/.test(openBody[1]), "open() sets focusIndex = 0 before it renders and pushes the nav");
assert.ok(openBody[1].indexOf("focusIndex = 0;") < openBody[1].indexOf("render();"),
    "and it does that BEFORE the first render, so the first paint is the first tile");

/* 2. left/right wrap around the row */
var arrows = /code === APL\.KEY\.LEFT \|\| code === APL\.KEY\.RIGHT\) \{([\s\S]*?)dir = code === APL\.KEY\.UP \? -1 : 1;/.exec(src);
assert.ok(arrows, "the left/right branch of the row navigation is still there");
assert.ok(/var farX = null;/.test(arrows[1]) && /if \(far\) \{ nav\.focus\(far\.i\)/.test(arrows[1]),
    "at the row's end the arrow wraps to the far end of the same row");
assert.ok(/if \(nx\) \{ nav\.focus\(nx\.i\); if \(APL\.sound\) APL\.sound\.tick\(\); return true; \}/.test(arrows[1]),
    "and the normal step to the next column still happens first");

/* 3. the wrap stays inside one visible row: it picks a tile of the same row set, never another row */
assert.ok(arrows[1].indexOf("rows[cur].t") >= 0, "the wrap only looks at the current row's tiles");
assert.ok(!/rows\[cur [+-] 1\]/.test(arrows[1]), "the wrap never reaches into the row above or below");

/* 4. the row model itself is untouched: up/down still change rows, and render() still restores a kept index */
assert.ok(/dir = code === APL\.KEY\.UP \? -1 : 1;/.test(src), "up/down still move between rows");
assert.ok(/nav\.focus\(tiles\.length \? Math\.min\(keep, tiles\.length - 1\) : 0\);/.test(src),
    "render() still restores the tile the owner was on");
console.log("ok   the prayer page opens on the first tile and the arrows wrap around the row");
