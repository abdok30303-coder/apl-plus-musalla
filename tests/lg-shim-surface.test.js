/* node tests/lg-shim-surface.test.js - every tizen call the app makes is answered by the webOS layer.
   The shared code calls tizen.* everywhere and webos-tizen.js is the whole platform difference on an LG screen. A
   member the layer does not have is a throw (or a silent fallback) that only shows up on a real TV, so this test reads
   the call sites out of app/js and checks each one against the real shim, run in a sandbox.
   The three Tizen classes at the top (AlarmAbsolute, ApplicationControl, ApplicationControlData) are deliberately
   absent: the alert path checks for them and skips the system alarms when they are missing. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");

var JS = path.join(__dirname, "..", "app", "js");
var SRC = fs.readFileSync(path.join(JS, "webos-tizen.js"), "utf8");

/* ---- the real shim, in a sandbox ---- */
function shim(opts) {
    var g = { IS_WEBOS: !!opts.webos, setTimeout: function (fn) { fn && fn(); }, console: console };
    g.webOSSystem = opts.webos ? { call: function (uri, params, cb) { cb({ returnValue: true, payload: "{}" }); } } : null;
    g.window = g;
    vm.createContext(g);
    vm.runInContext(SRC, g);
    return g.tizen;
}

/* ---- every tizen member the app calls ---- */
var files = fs.readdirSync(JS).filter(function (f) { return /\.js$/.test(f) && !/^(app\.bundle|webos-)/.test(f); });
var code = files.map(function (f) { return fs.readFileSync(path.join(JS, f), "utf8"); }).join("\n");
var calls = {}, m;
var re = /tizen\.([a-zA-Z_]+)\.([a-zA-Z_]+)\s*\(/g;
while ((m = re.exec(code))) calls[m[1] + "." + m[2]] = 1;

/* the constructors the alert path checks for by name; missing them is a supported state, not a defect */
var CONSTRUCTORS = { AlarmAbsolute: 1, ApplicationControl: 1, ApplicationControlData: 1 };
/* v8.9.307: the only clipboard call in the tree is the EZVIZ "copy the TV address" row, and it is written as a
   capability check (`if (tizen.clipboard && tizen.clipboard.setData)`), so a shim without a clipboard makes the row
   disappear instead of throwing - and the whole camera menu is not built on LG anyway (settings-tree LG_GONE). webOS
   gives an app no clipboard, so the layer deliberately has none: that is the honest answer, not a gap. */
var CAPABILITY_GUARDED = { "clipboard.setData": 1 };

var T = shim({ webos: true });
var missing = Object.keys(calls).filter(function (k) {
    var a = k.split(".")[0], b = k.split(".")[1];
    if (CONSTRUCTORS[a] || CAPABILITY_GUARDED[k]) return false;
    return !(T[a] && typeof T[a][b] === "function");
});
assert.deepStrictEqual(missing, [], "every tizen call the app makes is answered by the layer: " + missing.join(", "));
assert.ok(Object.keys(calls).length >= 6, "the scan really found the call sites (" + Object.keys(calls).length + ")");

/* ---- the members added in 8.9.198 ---- */
var app = T.application.getCurrentApplication();
assert.ok(app && app.appInfo, "getCurrentApplication answers an object with appInfo");
assert.strictEqual(app.appInfo.id, "com.abdok.salahlauncher", "the app id is the one in appinfo.json");
assert.strictEqual(typeof app.getRequestedAppControl, "function", "the launch parameters are readable");
assert.strictEqual(app.getRequestedAppControl().appControl.data.length, 0, "no launch parameters on a plain start");
assert.strictEqual(typeof app.hide, "function", "hide exists");
assert.strictEqual(typeof app.exit, "function", "exit exists");
assert.doesNotThrow(function () { app.hide(); app.exit(); }, "hide/exit never throw");

assert.strictEqual(typeof T.time.setDateTimeChangeListener, "function", "the clock watcher's listener is accepted");
assert.strictEqual(typeof T.time.unsetDateTimeChangeListener, "function", "and can be removed");
assert.doesNotThrow(function () { T.time.setDateTimeChangeListener(function () {}); }, "registering never throws");
assert.ok(T.system.power && typeof T.system.power.getPowerState === "function", "the power state can be asked for");

/* ---- the browser preview answers the same surface ---- */
var F = shim({ webos: false });
var missingFake = Object.keys(calls).filter(function (k) {
    var a = k.split(".")[0], b = k.split(".")[1];
    if (CONSTRUCTORS[a] || CAPABILITY_GUARDED[k]) return false;
    return !(F[a] && typeof F[a][b] === "function");
});
assert.deepStrictEqual(missingFake, [], "the preview answers the same calls: " + missingFake.join(", "));
assert.strictEqual(F.application.getCurrentApplication().appInfo.id, "com.abdok.salahlauncher", "the preview reports the same app id");

console.log("lg-shim-surface: ok (" + Object.keys(calls).length + " call sites checked)");

/* ---- volume and mute ask the service the screen actually has (8.9.200) ---- */
var VOL = shim({ webos: true });
var vols = [];
(function () {
    var g = { IS_WEBOS: true, setTimeout: function (fn) { fn && fn(); }, console: console };
    g.webOSSystem = { call: function (uri, params, cb) {
        vols.push(uri);
        /* the first address is refused, so the fallback runs too */
        if (/com\.webos\.audio\//.test(uri)) { cb({ returnValue: false, payload: "{\"errorText\":\"no such method\"}" }); return; }
        cb({ returnValue: true, payload: "{}" });
    } };
    g.window = g;
    vm.createContext(g);
    vm.runInContext(SRC, g);
    g.tizen.tvaudiocontrol.setVolume(12);
    g.tizen.tvaudiocontrol.setMute(true);
})();
assert.ok(vols.some(function (u) { return /luna:\/\/com\.webos\.audio\/setVolume$/.test(u); }), "volume is set on com.webos.audio first");
assert.ok(vols.some(function (u) { return /luna:\/\/com\.webos\.audio\/setMuted$/.test(u); }), "mute uses setMuted on com.webos.audio");
assert.ok(vols.some(function (u) { return /com\.webos\.service\.audio\/setVolume$/.test(u); }), "the old volume address is the fallback");
assert.ok(vols.some(function (u) { return /com\.webos\.service\.audio\/setMute$/.test(u); }), "the old mute address is the fallback");
