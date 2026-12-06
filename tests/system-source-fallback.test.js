/* v8.9.133: the HDMI input screen is the original launcher's again, field for field.
   The request is the four fields the original sends, the app-control call carries mbrIndex and
   nothing else, the app_launcher call carries the requestor and nothing else, and none of this
   fork's hand-off (native helper, read-back, route ladder, step log) is left in the path. */
var assert = require("assert"), fs = require("fs"), path = require("path");
function read(p) { return fs.readFileSync(path.join(__dirname, "..", "app", "js", p), "utf8"); }
var sys = read("system.js"), src = read("sources.js"), tree = read("settings-tree.js");

/* system.js: the original switchSource, and only it */
assert(sys.indexOf("function switchSource(type, label) {") > 0, "the original switchSource is there");
assert(sys.indexOf("function switchSource(target)") < 0, "the fork's target-based switchSource is gone");
assert.strictEqual(sys.split('["change_source", n]').length - 1, 1, "the request is built once");
assert(sys.indexOf('["sourceName", String(label || "HDMI " + (type - 12)).replace(/[^A-Za-z0-9 +-]/g, "")]') > 0,
    "the source name is the original's (sanitised, tile label first)");
assert.strictEqual(sys.split('"sourceIcon"').length - 1, 1, "the icon field is sent once");
assert(sys.indexOf('+ ".webp";') > 0, "the icon is the theme asset with the original extension");
assert.strictEqual(sys.split('["mbrIndex", "-2"]').length - 1, 1, "mbrIndex belongs to the app-control call only");
assert.strictEqual(sys.split('__K_EX_LAUNCH_REQUESTOR').length - 1, 1, "the requestor belongs to the app_launcher call only");
assert(sys.indexOf('app_launcher -s org.tizen.tv-viewer " + args') > 0, "the root route is the original app_launcher call");
assert(sys.indexOf("game.applyOnInput().then(function () {") > 0, "Game Mode is applied the original way, before the request");

/* nothing of the fork's hand-off is left */
["APLSourceHandoff", "tvwindow.setSource", "noteSourceStep", "nativeHandoffReport", "hdmiPictureFix",
 "hdmiPicFix", "hdmiTvName", "hdmiViaHome", "apl.lastSourceSwitch", "apl.sourceSteps"].forEach(function (dead) {
    assert(sys.indexOf(dead) < 0, "system.js still mentions " + dead);
});

/* sources.js: the original screen, the original call */
assert(src.indexOf('sys.switchSource(c.sourceType, c.type === "TV" ? "TV" : c.port)') > 0, "the original call is used");
assert(src.indexOf("APL.hdmiArt") < 0, "the HDMI number art is gone from the screen");
assert(src.indexOf("noteSourceStep") < 0, "no step log on the tile");
assert(src.indexOf("APL.icon(c.icon, 64, 1.7)") > 0, "the input tiles are the original glass icons");
assert(src.indexOf('titleEl.textContent = APL.t("Sources")') > 0, "the screen title is the translated one");
assert(src.indexOf('icon: onHome ? "minus" : "plus"') > 0, "the picker asks for the original plus icon");
assert(src.indexOf("if (state === undefined || state === \"2\") continue;") > 0, "the port list is the original rule");

/* settings: the fork's HDMI toggles and its hand-off diagnostic are gone with the code */
["hdmiTvName", "hdmiPicFix", "hdmiViaHome", "nativeHandoffReport"].forEach(function (dead) {
    assert(tree.indexOf(dead) < 0, "settings-tree.js still mentions " + dead);
});

console.log("ok");
