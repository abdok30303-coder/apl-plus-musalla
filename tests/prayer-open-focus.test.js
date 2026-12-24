/* node tests/prayer-open-focus.test.js - the prayer page always opens on the first tile of the first row, and
   left/right at the end of a row wrap to the far end of the same row instead of stopping dead.
   focusIndex is a module variable that outlives close(), so before this the page reopened on whatever tile was
   focused last - usually the occasions strip at the bottom, with nothing below it. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-page.js"), "utf8");

/* 1) open() starts the focus at the first tile, and does it before the first render */
var open = /function open\(\) \{([\s\S]*?)\n    \}/.exec(src);
assert.ok(open, "prayer-page.js has open()");
var body = open[1];
assert.ok(/focusIndex = 0;/.test(body), "open() puts the focus back on the first tile");
assert.ok(body.indexOf("focusIndex = 0;") < body.indexOf("render()"), "and it does that BEFORE the first render");
assert.ok(/openFlag = true;/.test(body), "open() still marks the page open");

/* 2) the entry points that want another place build the page themselves and set the focus AFTER the mode, so the
   reset in open() can never undo them */
["openHekam", "openRiyad"].forEach(function (fn) {
    var m = new RegExp("function " + fn + "\\(\\) \\{([\\s\\S]*?)\\n    \\}").exec(src);
    assert.ok(m, fn + "() is there");
    var b = m[1];
    assert.ok(!/open\(\);/.test(b), fn + "() does not go through open(), so the reset does not touch it");
    assert.ok(/mode = /.test(b) && /render\(\);/.test(b), fn + "() sets its own mode and renders");
    assert.ok(b.indexOf("mode = ") < b.indexOf("render();"), fn + "() sets the mode before it renders");
});

/* 3) left/right wraps inside the same row instead of stopping at its end */
assert.ok(/at the row's end the arrow wraps/.test(src), "the wrap is in place");
assert.ok(/var farX = null;/.test(src) && /dir < 0 \? t2\.x > farX : t2\.x < farX/.test(src), "the far column of the same row is found, on the side the arrow comes from");
assert.ok(/if \(far\) \{ nav\.focus\(far\.i\);/.test(src), "and the focus moves there");
assert.ok(!/if \(nx\) \{ nav\.focus\(nx\.i\); if \(APL\.sound\) APL\.sound\.tick\(\); \}\n\s*else if \(APL\.sound && APL\.sound\.edge\)/.test(src), "the old stop-dead branch is gone");
assert.ok(/rows\[cur\]\.t\.length/.test(src), "the wrap only looks inside the visible row");

/* 4) the bundle is rebuilt from this file (build-wgt refuses a stale bundle, this names it early) */
var bundle = fs.readFileSync(path.join(__dirname, "..", "app", "js", "app.bundle.js"), "utf8");
assert.ok(bundle.indexOf("at the row's end the arrow wraps") >= 0, "app.bundle.js carries this change - rebuild the bundle");
console.log("ok   the prayer page opens on the first tile, and left/right wrap inside the row");
