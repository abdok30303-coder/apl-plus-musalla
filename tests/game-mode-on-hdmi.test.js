/* node tests/game-mode-on-hdmi.test.js - v8.9.188
   Game Mode when an HDMI input is opened from the launcher.
   What this test holds:
     1. The HDMI settings menu carries the option, and it is ON unless the owner turns it off (pref !== false).
     2. Opening an HDMI input from the launcher applies Game Mode through the call the app already uses (AVOC
        SetGameMode through Vetro, js/system.js game.set), never a second mechanism and never a fake switch.
     3. It is applied only for an HDMI input, only on a real switch (not the quiet way back after an adhan), and never
        awaited, so it cannot delay or cancel the switch.
     4. A non-HDMI input and the option switched off leave the old behaviour exactly as it was.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path");
var sys = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");
var tree = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");

/* 1. the option, on by default */
assert.ok(/toggle\(APL\.t\("Game Mode on HDMI"\), "gameOnHdmi",/.test(tree), "the option is a row in the HDMI menu");
var hdmiMenu = tree.slice(tree.indexOf('menu("HDMI", "hdmi", ['), tree.indexOf('], APL.t("HDMI input settings."))'));
assert.ok(hdmiMenu.indexOf("gameOnHdmi") > 0, "and it sits in the HDMI menu itself, not somewhere else");
assert.ok(/pref\("gameOnHdmi"\) !== false/.test(sys), "on by default: only an explicit off switches it off");

/* 2. the real path: the call the Gaming row already makes */
var gameBlock = sys.slice(sys.indexOf("var game = {"), sys.indexOf("applyOnInput: function ()"));
assert.ok(/SetGameMode ii 1 /.test(gameBlock), "Game Mode is set through AVOC SetGameMode");
assert.ok(/var AVOC = "busctl --system call org\.tizen\.tv\.avoc/.test(sys), "through the screen's own AVOC service");
assert.ok(/tvExec\(/.test(gameBlock), "which needs root, as the existing Game Mode row does");

/* 3. only on an HDMI switch, only on a real one, never awaited */
var sw = sys.slice(sys.indexOf("function switchSource"), sys.indexOf("/* Apps running right now"));
var i = sw.indexOf('pref("gameOnHdmi") !== false');
assert.ok(i > 0, "the switch asks the option");
var line = sw.slice(sw.lastIndexOf("\n", i), sw.indexOf("\n", i));
assert.ok(/!quiet && isHdmi/.test(line), "only a real switch (not the quiet way back) and only an HDMI input: " + line.trim());
/* v8.9.190: the branch is a block now - the input's own record decides, and the master switch gates the whole thing */
var blk = sw.slice(i - 120, sw.indexOf("else if (!quiet && pref(\"gameWanted\"))", i));
assert.ok(/game\.set\(gWant\)\.catch/.test(blk), "the call is not awaited and cannot fail the switch: " + blk.replace(/\s+/g, " ").slice(0, 200));
assert.ok(/var gWant = \(gRec !== false\);/.test(blk), "an input recorded as off is the only thing that turns it off");
assert.ok(sw.indexOf("game.set(gWant)") > sw.indexOf('note(used ? "opened"'), "applied after the input really opened");

/* 4. the old behaviour is still there for everything else */
assert.ok(/else if \(!quiet && pref\("gameWanted"\)\)/.test(sw), "the held request still applies on other inputs");
console.log("ok   game mode on HDMI: on by default, the real AVOC call, after the input opens, never awaited");
