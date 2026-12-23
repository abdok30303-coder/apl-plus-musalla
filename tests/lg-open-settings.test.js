/* node tests/lg-open-settings.test.js - opening the screen's own settings on an LG TV.
   Samsung starts org.tizen.menu through Vetro's root. webOS has its settings app, so on LG the layer opens
   com.webos.app.settings instead of failing with a root error. Real system.js, real layer, both platforms. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
var ROOT = path.join(__dirname, "..", "app", "js");

function loadLayer() {
    var calls = [];
    var g = {
        IS_WEBOS: true,
        webOSSystem: { call: function (uri, params, cb) { calls.push({ uri: uri, params: JSON.parse(params || "{}") }); cb({ returnValue: true, payload: JSON.stringify({ returnValue: true }) }); } },
        document: { addEventListener: function () {}, createElement: function () { return { style: {} }; } },
        console: console, setTimeout: function () { return 1; }, clearTimeout: function () {}
    };
    g.window = g; g.APL = { t: function (s) { return s; }, toast: function () {} };
    vm.createContext(g);
    vm.runInContext(fs.readFileSync(path.join(ROOT, "webos-tizen.js"), "utf8"), g);
    return { g: g, calls: calls };
}

var layer = loadLayer();
assert.strictEqual(typeof layer.g.APL_WEBOS.launch, "function", "the layer can launch an app on webOS");
layer.g.APL_WEBOS.launch("com.webos.app.settings", function () {}, function () {});
assert.ok(/com\.webos\.applicationManager\/launch$/.test(layer.calls[0].uri), "through the application manager: " + layer.calls[0].uri);
assert.strictEqual(layer.calls[0].params.id, "com.webos.app.settings", "the settings app id is passed");

function loadSys(opts) {
    var launched = [], fetches = 0, store = {};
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
    if (opts.webos) g.APL_WEBOS = { launch: function (id, ok) { launched.push(id); ok({ returnValue: true }); }, closeApp: function () {}, listRunning: function () {}, screenOff: function () {} };
    g.window = g;
    vm.createContext(g);
    vm.runInContext(fs.readFileSync(path.join(ROOT, "system.js"), "utf8"), g);
    return { g: g, launched: launched, fetches: function () { return fetches; } };
}

var lg = loadSys({ webos: true });
lg.g.APL.sys.openSamsungSettings("picture").then(function (p) {
    assert.strictEqual(lg.launched[0], "com.webos.app.settings", "an LG screen opens its own settings app");
    assert.strictEqual(lg.fetches(), 0, "and no root command is tried");

    var sam = loadSys({ webos: false });
    return sam.g.APL.sys.openSamsungSettings("picture").then(function () {
        assert.fail("without a bridge the Samsung route must not report success");
    }, function (e) {
        assert.ok(!/LG/.test(e.message), "Samsung keeps its own route: " + e.message);
        console.log("lg-open-settings: ok");
    });
}).catch(function (e) { console.error(e); process.exit(1); });
