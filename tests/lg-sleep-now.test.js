/* node tests/lg-sleep-now.test.js - turning the screen off on an LG TV.
   Samsung's sleep timer sends the power key through Vetro's root (input_keyevent). webOS has no key injection, but its
   power service turns the screen off. This runs the real system.js and the real webOS layer on both platforms. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
var ROOT = path.join(__dirname, "..", "app", "js");

/* ---- the layer: screenOff goes to the power service, and falls back to the second documented URI ---- */
function loadLayer(opts) {
    var calls = [], fail = opts.failFirst;
    var g = {
        IS_WEBOS: true,
        webOSSystem: {
            call: function (uri, params, cb) {
                calls.push(uri);
                if (fail && calls.length === 1) { cb({ returnValue: false, payload: JSON.stringify({ returnValue: false, errorText: "not supported" }) }); return; }
                cb({ returnValue: true, payload: JSON.stringify({ returnValue: true }) });
            }
        },
        document: { addEventListener: function () {}, createElement: function () { return { style: {} }; } },
        console: console, setTimeout: function () { return 1; }, clearTimeout: function () {}
    };
    g.window = g; g.APL = { t: function (s) { return s; }, toast: function () {} };
    vm.createContext(g);
    vm.runInContext(fs.readFileSync(path.join(ROOT, "webos-tizen.js"), "utf8"), g);
    return { g: g, calls: calls };
}

var layer = loadLayer({});
layer.g.APL_WEBOS.screenOff(function () {}, function () {});
assert.strictEqual(layer.calls.length, 1, "one call when the first URI answers");
assert.ok(/tvpower\/power\/turnOffScreen$/.test(layer.calls[0]), "the documented URI: " + layer.calls[0]);

var layer2 = loadLayer({ failFirst: true });
var ok2 = false;
layer2.g.APL_WEBOS.screenOff(function () { ok2 = true; }, function () {});
assert.strictEqual(layer2.calls.length, 2, "a refused first URI is followed by the second");
assert.ok(/turnOffDisplay$/.test(layer2.calls[1]), "the second form: " + layer2.calls[1]);
assert.ok(ok2, "and the caller hears success");

/* ---- system.js: sleepNow ---- */
function loadSys(opts) {
    var off = 0, store = {}, fetches = 0;
    var g = {
        IS_WEBOS: !!opts.webos, tizen: {}, webapis: {}, console: console,
        setTimeout: function () { return 1; }, clearTimeout: function () {}, setInterval: function () { return 1; }, clearInterval: function () {},
        fetch: function () { fetches++; return Promise.reject(new Error("no bridge")); },
        localStorage: { getItem: function (k) { return store[k] || null; }, setItem: function (k, v) { store[k] = v; }, removeItem: function (k) { delete store[k]; }, key: function () { return null; }, length: 0 },
        document: { addEventListener: function () {}, createElement: function () { return { style: {} }; }, body: { appendChild: function () {} } },
        navigator: { userAgent: "x" }, location: { search: "", href: "http://localhost/app/" },
        JSON: JSON, Date: Date, Promise: Promise, Math: Math
    };
    g.APL = { t: function (s) { return s; }, tx: function (s) { return s; }, toast: function () {}, digits: function (n) { return String(n); } };
    if (opts.webos) g.APL_WEBOS = { screenOff: function (ok) { off++; ok({ returnValue: true }); }, closeApp: function () {}, listRunning: function () {} };
    g.window = g;
    vm.createContext(g);
    vm.runInContext(fs.readFileSync(path.join(ROOT, "system.js"), "utf8"), g);
    return { g: g, off: function () { return off; }, fetches: function () { return fetches; } };
}

var lg = loadSys({ webos: true });
lg.g.APL.sys.sleepNow().then(function () {
    assert.strictEqual(lg.off(), 1, "the LG screen is turned off through its power service");
    assert.strictEqual(lg.fetches(), 0, "and no root command or bridge is touched");

    var sam = loadSys({ webos: false });
    return sam.g.APL.sys.sleepNow().then(function () {
        assert.fail("without a bridge the Samsung route must not report success");
    }, function (e) {
        assert.ok(!/LG/.test(e.message), "Samsung keeps its own route: " + e.message);
        console.log("lg-sleep-now: ok");
    });
}).catch(function (e) { console.error(e); process.exit(1); });
