/* node tests/lg-close-app.test.js - closing an app on an LG screen.
   The launcher closes apps with `app_launcher -k`, a root command run through Vetro, and webOS gives an app no root.
   webOS closes an app in its own application manager, so the webOS layer hands system.js that one call and the
   launcher uses it. This runs the real system.js and the real layer on both platforms. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");

var ROOT = path.join(__dirname, "..", "app", "js");

/* ---- the layer: closeApp/listRunning go to the webOS application manager ---- */
function loadLayer(opts) {
    var calls = [];
    var g = {
        IS_WEBOS: !!opts.webos,
        webOSSystem: opts.webos ? {
            call: function (uri, params, cb) {
                calls.push({ uri: uri, params: JSON.parse(params || "{}") });
                cb({ returnValue: true, payload: JSON.stringify({ returnValue: true, apps: [{ id: "com.webos.app.browser" }] }) });
            }
        } : undefined,
        document: { addEventListener: function () {}, createElement: function () { return { style: {} }; } },
        console: console,
        setTimeout: function (fn) { return 1; }, clearTimeout: function () {}
    };
    g.window = g;
    g.APL = { t: function (s) { return s; }, toast: function () {} };
    vm.createContext(g);
    vm.runInContext(fs.readFileSync(path.join(ROOT, "webos-tizen.js"), "utf8"), g);
    return { g: g, calls: calls };
}

var lgLayer = loadLayer({ webos: true });
assert.ok(lgLayer.g.APL_WEBOS, "the layer exposes its own close call on webOS");
lgLayer.g.APL_WEBOS.closeApp("com.webos.app.browser", function () {}, function () {});
assert.strictEqual(lgLayer.calls.length, 1, "one luna call");
assert.ok(/com\.webos\.applicationManager\/close$/.test(lgLayer.calls[0].uri), "through the application manager: " + lgLayer.calls[0].uri);
assert.strictEqual(lgLayer.calls[0].params.id, "com.webos.app.browser", "with the app id");

/* the preview (no webOS) must not pretend it can close anything */
var fakeLayer = loadLayer({ webos: false });
assert.strictEqual(fakeLayer.g.APL_WEBOS, null, "the browser preview exposes no close call");

/* ---- system.js: closeApp / closeApps ---- */
function loadSys(opts) {
    var closed = [], fetches = [], store = {};
    var g = {
        IS_WEBOS: !!opts.webos,
        tizen: {},
        webapis: {},
        console: console,
        setTimeout: function () { return 1; }, clearTimeout: function () {},
        setInterval: function () { return 1; }, clearInterval: function () {},
        fetch: function () { fetches.push(1); return Promise.reject(new Error("no bridge")); },
        localStorage: {
            getItem: function (k) { return store[k] || null; }, setItem: function (k, v) { store[k] = v; },
            removeItem: function (k) { delete store[k]; }, key: function () { return null; }, length: 0
        },
        document: { addEventListener: function () {}, createElement: function () { return { style: {} }; }, body: { appendChild: function () {} } },
        navigator: { userAgent: "x" }, location: { search: "", href: "http://localhost/app/" },
        JSON: JSON, Date: Date, Promise: Promise, Math: Math
    };
    g.APL = { t: function (s) { return s; }, tx: function (s) { return s; }, toast: function () {}, digits: function (n) { return String(n); } };
    if (opts.webos) {
        g.APL_WEBOS = {
            closeApp: function (id, ok) { closed.push(id); ok({ returnValue: true }); },
            listRunning: function () {}
        };
    }
    g.window = g;
    vm.createContext(g);
    vm.runInContext(fs.readFileSync(path.join(ROOT, "system.js"), "utf8"), g);
    return { g: g, closed: closed, fetches: fetches };
}

var lgSys = loadSys({ webos: true });
assert.ok(lgSys.g.APL.sys.closeApp && lgSys.g.APL.sys.closeApps, "system.js exposes both on webOS");
lgSys.g.APL.sys.closeApps(["com.webos.app.browser", "com.webos.app.hdmi1", "bad id; rm -rf /"]).then(function (n) {
    assert.strictEqual(n, 2, "two safe ids closed, the injected one dropped");
    assert.deepStrictEqual(lgSys.closed, ["com.webos.app.browser", "com.webos.app.hdmi1"], "through the webOS manager, in order");
    assert.strictEqual(lgSys.fetches.length, 0, "the Vetro bridge is never touched on LG");

    /* Samsung: the root route, unchanged */
    var samSys = loadSys({ webos: false });
    return samSys.g.APL.sys.closeApps(["org.tizen.netflix-app"]).then(function () {
        assert.fail("without a bridge the root route must not report success");
    }, function (e) {
        assert.ok(!/LG/.test(e.message), "Samsung never gets the LG wording: " + e.message);
        console.log("lg-close-app: ok");
    });
}).catch(function (e) { console.error(e); process.exit(1); });
