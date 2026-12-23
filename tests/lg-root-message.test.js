/* node tests/lg-root-message.test.js - what a root command says on an LG screen.
   Every root feature (the background daemon, game mode per input, safe restore, the /tmp clean-up) runs a shell command
   through Vetro. webOS gives an app no root at all, so on LG the honest answer is "this needs root and webOS has none",
   not "Vetro is not responding" (which sends the owner looking for an app that cannot help). This runs the real
   system.js on both platforms and reads what sys.exec answers. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");

function load(opts) {
    var store = {}, posts = [];
    var g = {
        IS_WEBOS: !!opts.webos,
        tizen: opts.tizen === false ? undefined : {},
        webapis: {},
        console: console,
        setTimeout: function () { return 1; }, clearTimeout: function () {},
        setInterval: function () { return 1; }, clearInterval: function () {},
        localStorage: {
            getItem: function (k) { return store[k] || null; },
            setItem: function (k, v) { store[k] = v; },
            removeItem: function (k) { delete store[k]; },
            key: function () { return null; }, length: 0
        },
        document: { addEventListener: function () {}, createElement: function () { return { style: {} }; }, body: { appendChild: function () {} } },
        navigator: { userAgent: "x" },
        location: { search: "", href: "http://localhost/app/" },
        fetch: function () { return Promise.reject(new Error("no bridge on this box")); },
        JSON: JSON, Date: Date, Promise: Promise, Math: Math
    };
    g.APL = { t: function (s) { return s; }, tx: function (s) { return s; }, toast: function () {}, digits: function (n) { return String(n); } };
    g.window = g;
    vm.createContext(g);
    vm.runInContext(SRC, g);
    return { g: g, posts: posts };
}

/* ---- 1. an LG screen: the answer names the platform limit ---- */
var lg = load({ webos: true });
assert.ok(lg.g.APL.sys && lg.g.APL.sys.exec, "system.js loaded and sys.exec exists");
lg.g.APL.sys.exec("ls -1 /tmp").then(function () {
    assert.fail("a root command must not succeed on LG");
}, function (e) {
    assert.ok(/LG/.test(e.message), "the message says which screen it is: " + e.message);
    assert.ok(/root/i.test(e.message), "and that root is what is missing: " + e.message);
    assert.ok(!/Vetro/i.test(e.message), "Vetro is not blamed on a screen that has no bridge: " + e.message);
    /* v8.9.209: and the app knows from the first second that there is no root, so nothing waits out a timeout first */
    assert.strictEqual(lg.g.APL.sys.noVetro(), true, "an LG screen reports no root from the start");

    /* ---- 2. a Samsung screen: the Vetro wording is untouched ---- */
    var sam = load({ webos: false });
    return sam.g.APL.sys.exec("ls -1 /tmp").then(function () {
        assert.fail("without a bridge the command must not succeed");
    }, function (e2) {
        assert.ok(!/LG/.test(e2.message), "Samsung never gets the LG wording: " + e2.message);
        assert.strictEqual(sam.g.APL.sys.noVetro(), false, "a Samsung screen still looks for Vetro");
        assert.ok(e2.message !== "Not on this screen (LG): this needs root, and webOS gives an app no root.", "Samsung keeps its own path: " + e2.message);
        console.log("lg-root-message: ok");
    });
}).catch(function (e) { console.error(e); process.exit(1); });
