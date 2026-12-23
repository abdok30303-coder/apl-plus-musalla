/* node tests/lg-decisions-267.test.js - the 8.9.267 decisions on LG, one check per change.
   The order behind these rows: on an LG screen nothing may be listed that cannot work, and what is listed must do
   something visible. Five rows that need root or a Samsung service are not built on LG; the adhan limit is said in one
   line; the brightness slider moves a real dim layer instead of asking a service webOS does not have; volume and mute go;
   sleep blacks the picture out itself; and the dim layer has to stay under every piece of text so no pair loses contrast.
   This file is the regression line for all of that: static markers for the wiring, and the real lgPrune run in a sandbox. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
var ROOT = path.join(__dirname, "..");
function read(p) { return fs.readFileSync(path.join(ROOT, p), "utf8"); }

var tree = read("app/js/settings-tree.js");
var cc = read("app/js/controlcenter.js");
var sys = read("app/js/system.js");
var css = read("app/css/launcher.css");
var ar = read("app/js/lang-ar.js");

/* ---------- 1. the five rows are not built on LG ---------- */
assert.ok(/global\.IS_WEBOS \? lgPrune\(t\) : t/.test(tree), "build() must prune on LG only");
["Game Mode", "Game Mode on HDMI", "Kid Mode Limits"].forEach(function (k) {
    assert.ok(tree.indexOf('"' + k + '"') !== -1, "LG_GONE is missing " + k);
});
/* the Vetro menu keeps its working rows under an honest name, and every root-only row (vetro() marks them) goes */
assert.ok(/var LG_VETRO = \["Vetro Root Controls"/.test(tree), "the Vetro menu must be renamed, not dropped");
assert.ok(/if \(n\.vetro === true\) continue;/.test(tree), "root-only rows must not be built on LG");
assert.ok(/n\.type === "volume" \|\| n\.type === "mute"/.test(tree), "volume/mute rows must be dropped on LG");

/* the real prune function, lifted out of the file and run against a tree shaped like the Settings screen */
var start = tree.indexOf("    var LG_VETRO = [");
var end = tree.indexOf("    function build() { var t = enTree(build0());");
assert.ok(start > 0 && end > start, "lgPrune block not found");
var src = tree.slice(start, end);
var sandbox = { global: { IS_WEBOS: true }, APL: { lang: "ar" }, Array: Array };
vm.runInNewContext(src + "\nthis.prune = lgPrune;", sandbox);
var prune = sandbox.prune;

var sample = { children: [
    { label: "Control Center" },
    { label: "Vetro Root Controls", children: [{ label: "Restart Alert & Audio Daemon", vetro: true }, { label: "Play a Test Alert" }] },
    { label: "Gaming", children: [{ label: "Game Mode" }] },
    { label: "وضع اللعب" },
    { label: "قيود وضع الطفل" },
    { label: "Sound", children: [{ type: "volume", label: "Volume" }, { type: "mute", label: "Mute" },
                                 { label: "Sound Effects" }, { label: "Auto Volume" }] },
    { label: "About" }
] };
var out = prune(sample).children.map(function (n) { return n.label; });
assert.strictEqual(JSON.stringify(out), JSON.stringify(["Control Center", "فحص التنبيه والأذان", "Sound", "About"]), "pruned screen: " + JSON.stringify(out));
var sound = prune(sample).children.filter(function (n) { return n.label === "Sound"; })[0];
assert.strictEqual(JSON.stringify(sound.children.map(function (n) { return n.label; })), JSON.stringify(["Sound Effects", "Auto Volume"]),
    "volume/mute dropped, their neighbours kept");
assert.strictEqual(sample.children.filter(function (n) { return n.label === "Sound"; })[0].children.length, 4,
    "prune must not mutate the tree it was given in a way that loses the Samsung rows");

/* Samsung keeps every row: build() does not prune when IS_WEBOS is false */
assert.ok(!/function build\(\) \{ return lgPrune/.test(tree), "Samsung path must not prune");

/* ---------- 2. the adhan limit: one line, both languages ---------- */
assert.ok(/function lgAlertNote\(\)/.test(tree), "lgAlertNote missing");
assert.ok(/APL\.lang === "ar"/.test(tree), "the line must pick its language");
assert.ok(/\\u0627\\u0644\\u0623\\u0630\\u0627\\u0646/.test(tree), "Arabic line missing");
assert.ok(/the adhan does not play while the app is closed/.test(tree), "English line missing");
assert.ok(/global\.IS_WEBOS \? lgAlertNote\(\) : null/.test(tree), "the line must be on LG only");
assert.ok(/the adhan does not play while the app is closed/.test(tree) && /Do not rely on the app alone/.test(tree),
    "the line must say what to do instead");

/* ---------- 3. brightness -> a real dim layer ---------- */
assert.ok(/var DIM_MAX = 70/.test(cc), "dim cap changed without a new contrast measurement");
assert.ok(/type: "dim"/.test(cc), "LG slider must be the dim slider");
assert.ok(/global\.IS_WEBOS\s*\n?\s*\? \{ cls: "slider", type: "dim"/.test(cc), "the dim slider must replace backlight on LG");
assert.ok(/type: "backlight", icon: "sun", title: APL\.t\("Brightness"\)/.test(cc), "Samsung keeps the real backlight slider");
assert.ok(/z-index:" \+ DIM_Z/.test(cc), "the layer must take its z-index from DIM_Z");
assert.ok(/pointer-events:none/.test(cc), "the dim layer must not swallow the remote");
assert.ok(/APL\.dim = \{ apply: dimApply/.test(cc), "APL.dim must be exposed (sleep and boot use it)");
assert.ok(/dimApply\(\);\s*\/\* the saved dim is on from the first frame/.test(cc), "the saved dim must apply at boot");

/* the structural claim: the layer sits above the wallpaper and below the text. The wallpaper layers must have no
   z-index of their own (auto), so a z-index:1 layer paints above them; and DIM_Z must stay under the lowest content. */
["#bgA", "#bgB", "#bgBlur", "#skyA", "#skyB", ".scrim"].forEach(function (sel) {
    var re = new RegExp("(^|\\n)" + sel.replace(/[.#]/g, "\\$&") + "\\s*\\{([^}]*)\\}", "g"), m;
    while ((m = re.exec(css))) {
        assert.ok(!/z-index/.test(m[2]), sel + " now has a z-index: the dim layer would fall behind the wallpaper");
    }
});
var dz = Number((cc.match(/DIM_Z = (\d+)/) || [])[1]);
assert.ok(dz >= 0 && dz < 5, "DIM_Z must stay below the content layers (the lowest content z-index is 5)");

/* ---------- 4. no Game Mode tile in the control center on LG ---------- */
assert.ok(/global\.IS_WEBOS \? null : \{ cls: "round", icon: "gamepad"/.test(cc), "the Game Mode tile must be gated on LG");

/* ---------- 5. sleep = mute + black ---------- */
assert.ok(/APL\.dim\.black\(true\)/.test(sys), "sleep must black the picture out on LG");
assert.ok(sys.indexOf("APL.dim.black(true)") < sys.indexOf("sleepNow().catch(function (e) {"),
    "the black layer must go on before the power call, so a refused call still darkens the room");
assert.ok(/function stopAllAudio\(\)/.test(sys) && sys.indexOf("stopAllAudio();") < sys.indexOf("APL.dim.black(true)"),
    "the sound must be stopped before the picture goes");

/* ---------- 6. the new row speaks Arabic ---------- */
assert.ok(/"App dimming": "تعتيم التطبيق"/.test(ar), "the dim slider needs its Arabic label");

console.log("lg-decisions-267: ok");
