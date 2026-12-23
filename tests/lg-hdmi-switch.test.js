/* node tests/lg-hdmi-switch.test.js - switching to an HDMI input on an LG screen.
   sources.js switches inputs through APL.sys.switchSource, which needs the Vetro root a Samsung screen may have and an
   LG screen never does. On webOS an input is an app (com.webos.app.hdmi1 ...), so switching means launching it. The
   real switchTo() is lifted out of sources.js and run here against stubs, on both platforms. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "sources.js"), "utf8");
var SHIM = fs.readFileSync(path.join(__dirname, "..", "app", "js", "webos-tizen.js"), "utf8");

/* ---- the real switchTo(), lifted from sources.js ---- */
var m = /function switchTo\(c\) \{[\s\S]*?\n    \}\n/.exec(SRC);
assert.ok(m, "switchTo() found in sources.js");

function run(opts) {
    var launched = [], switched = [], toasts = [];
    var APL = {
        t: function (s) { return s; },
        toast: function (msg) { toasts.push(msg); }
    };
    var sys = { PREVIEW: false, switchSource: function (t, p) { switched.push([t, p]); return Promise.resolve(); } };
    var global = {
        IS_WEBOS: !!opts.webos,
        tizen: { application: { launch: function (id, ok, err) { launched.push(id); ok && ok(); } } }
    };
    var fn = new Function("c", "APL", "sys", "global", m[0] + "\nreturn switchTo(c);");
    fn(opts.card, APL, sys, global);
    return { launched: launched, switched: switched, toasts: toasts };
}

/* ---- 1. an LG screen launches the input's app ---- */
var lg = run({ webos: true, card: { type: "HDMI", number: 2, name: "HDMI 2", port: "HDMI 2", sourceType: 14 } });
assert.deepStrictEqual(lg.launched, ["com.webos.app.hdmi2"], "the HDMI input is launched as the app webOS has for it");
assert.deepStrictEqual(lg.switched, [], "the Samsung route is not used on LG");
assert.ok(lg.toasts.length >= 1, "the owner is told the screen is switching");

/* ---- 2. a Samsung screen keeps its own route ---- */
var sam = run({ webos: false, card: { type: "HDMI", number: 1, name: "HDMI 1", port: "HDMI 1", sourceType: 13 } });
assert.deepStrictEqual(sam.launched, [], "nothing is launched on a Samsung screen");
assert.deepStrictEqual(sam.switched, [[13, "HDMI 1"]], "the Samsung route is used, unchanged");

/* ---- 3. an unsupported input on a Samsung screen still says so ---- */
var bad = run({ webos: false, card: { type: "USBC", number: 1, name: "USB-C", port: "USB-C", sourceType: -1 } });
assert.deepStrictEqual(bad.switched, [], "nothing is switched");
assert.ok(/isn't supported|not supported/.test(bad.toasts.join(" ")), "the owner is told it is not supported");

/* ---- 4. the input list answers an array on webOS (sources.js filters it synchronously) ---- */
var g = { IS_WEBOS: true, setTimeout: function (fn) { fn && fn(); }, console: console };
g.webOSSystem = { call: function (uri, params, cb) { cb({ returnValue: true, payload: "{}" }); } };
g.window = g;
vm.createContext(g);
vm.runInContext(SHIM, g);
var list = g.tizen.tvwindow.getAvailableSources();
assert.ok(Array.isArray(list), "getAvailableSources answers an array, so .filter cannot throw");
assert.strictEqual(list.length, 0, "and it is empty: webOS lists its inputs as apps");

console.log("lg-hdmi-switch: ok");
