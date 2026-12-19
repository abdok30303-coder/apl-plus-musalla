/* v8.9.167: after a dialog closes, the screen always has a focus.

   Measured on his screen with the 8.9.165 banner: "keys 0" while the screen was drawn and the page was visible. The
   What's New dialog opens with nothing focused, hideRest() hides every other child of <body>, and giveBack() then
   tried to focus body - which cannot take focus - so the remote did nothing after it closed. The first tile on the
   Home Screen now takes the focus, and the banner says who holds it.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
function read(p) { return fs.readFileSync(path.join(__dirname, "..", p), "utf8"); }
var menu = read("app/js/appmenu.js"), banner = read("app/js/boot-banner.js"), sys = read("app/js/system.js");

/* 1. the dialog puts the focus back on a Home element */
assert.ok(/function refocusHome\(\)/.test(menu), "there is no refocus after a dialog");
assert.ok(/hideRest\(false\); giveBack\(alertOpener\); alertOpener = null;\s*\n\s*refocusHome\(\);/.test(menu), "closing a dialog does not refocus the screen");
assert.ok(/#row0 \.tile, #rows \.tile, \.home \.tile/.test(menu), "the refocus does not look at the Home Screen tiles");

/* 2. run it: body has the focus, a tile gets it; a tile already focused is left alone */
var a = menu.indexOf("    function refocusHome() {"), b = menu.indexOf("    function buildMenu() {");
assert.ok(a > 0 && b > a, "refocusHome is found");
var code = menu.slice(a, b) + "\nthis.refocusHome = refocusHome; this.setDoc = function (d) { document = d; };";
var focused = 0;
var tile = { focus: function () { focused++; } };
function makeDoc(active) {
    /* in a real page, "nothing is focused" is activeElement === document.body */
    var body = { tagName: "BODY" };
    var d = { documentElement: { tagName: "HTML" }, body: body, querySelector: function () { return tile; } };
    d.activeElement = active === "body" ? body : active;
    return d;
}
var w = { document: makeDoc("body") };
w.window = w; w.global = w;
vm.runInNewContext(code, w);
w.refocusHome();
assert.strictEqual(focused, 1, "with nothing focused the Home tile did not take the focus");

focused = 0;
w.setDoc(makeDoc(tile));
w.refocusHome();
assert.strictEqual(focused, 0, "an already focused tile was disturbed");

/* 3. the banner says who holds the focus, how many tiles and whether a layer is open */
assert.ok(/line7\.textContent = "focus: " \+ focus \+ " · tiles " \+ tiles \+ " · layer " \+ overlay;/.test(banner), "the banner has no focus line");
assert.ok(/focus = "BODY \(nothing focused\)";/.test(banner), "the banner cannot say that nothing is focused");
assert.ok(/doc\.querySelector\("\.aplalert\.is-open/.test(banner), "the banner does not look for an open layer");

/* 4. the three sound files that were never in the package are no longer requested */
assert.ok(/var buffers = \{\}, players = \{\}, FILES = \{\};/.test(sys), "the launcher still asks for the missing sound files");
assert.ok(!/FILES\s*=\s*\{[^}]*sounds\//.test(sys), "a sound file is still in the request list");

console.log("ok   focus: the Home tile takes it after a dialog, the banner says who holds it, and the missing sounds are gone");
