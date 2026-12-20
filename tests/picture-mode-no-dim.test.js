/* v8.9.148: the launcher never puts a dimming picture mode back on the screen.

   The owner 19 Dec 2026: «البهتان في الـHDMI مشكلة كانت موجودة زمان وحلّيناها بس بعد فترة رجعت»، and the fix that
   worked was resetting the launcher's own settings, which cleared the remembered picture mode. The mechanism:
   Settings > Picture > Keep Picture Mode remembers the last mode the launcher set and re-applies it once, 40 s after
   a power cut. Eco (65552) dims the whole screen, so a remembered Eco came back on every start and the HDMI picture
   looked faded until the settings were reset. The guard: a dimming mode is never remembered, never put back.
*/
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");

assert.ok(/var DIMMING_MODES = \[65552\];/.test(src), "the dimming mode list is missing");
assert.ok(/function isDimming\(v\) \{ return DIMMING_MODES\.indexOf\(v\) >= 0; \}/.test(src), "isDimming() is missing");
assert.ok(/&& !isDimming\(v\)\) \{ prefs\.pictureWanted = v;/.test(src), "a dimming mode is still remembered as the viewer's mode");
assert.ok(/else if \(isDimming\(v\)\) \{ prefs\.pictureWanted = 0;/.test(src), "remembering a dimming mode does not clear the saved one");
assert.ok(/if \(isDimming\(want\)\) return;/.test(src), "restorePicture() would still put a dimming mode back");

var a = src.indexOf("var DIMMING_MODES"), b = src.indexOf("if (!PREVIEW && global.document) setTimeout(restorePicture");
assert(a > 0 && b > a, "picture block found");
var code = src.slice(a, b) + "\nthis.isDimming = isDimming; this.rememberPicture = rememberPicture;";
var prefs = {}, saved = 0;
var ctx = { APL: { t: function (x) { return x; } }, prefs: prefs, save: function () { saved++; },
    GAME_PICTURE: 458769, PREVIEW: false, tz: {}, noVetro: false, pref: function (k) { return k === "pictureKept" ? true : undefined; },
    global: {}, tvSettings: function () { return Promise.resolve([]); }, setPictureMode: function () { throw new Error("must not be called"); } };
vm.runInNewContext(code, ctx);
ctx.rememberPicture(65552);
assert.strictEqual(prefs.pictureWanted, 0, "Eco is not kept as the viewer's mode");
ctx.rememberPicture(65538);
assert.strictEqual(prefs.pictureWanted, 65538, "a normal mode is still remembered");
assert(ctx.isDimming(65552) && !ctx.isDimming(65538), "the dimming test answers right");

console.log("ok   picture mode: Eco is never remembered and never put back, so the HDMI picture cannot come back faded");
