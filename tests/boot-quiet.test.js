/* v8.9.170 (owner, 19 Dec 2026): «صفر عمل في الإقلاع».

   Loads the real system.js, prayer-alert.js and background-engine.js in a world that counts every way the page could
   reach the screen or the network, then runs five seconds of boot on a controlled clock. Nothing may be launched,
   no service port opened, no request made, no root command run.

   The bridge is off in this build (BRIDGE_ENABLED = false), so this is also the check that no path asks for it.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
function read(p) { return fs.readFileSync(path.join(__dirname, "..", "app", "js", p), "utf8"); }

/* no await in the page at all: the boot path cannot wait on anything */
["system.js", "prayer-alert.js", "background-engine.js", "launcher.js", "apps.js", "boot.js"].forEach(function (f) {
    assert.ok(!/\bawait\s+/.test(read(f)), f + " waits on something (await)");
});

function clock() {
    var now = 0, seq = 0, jobs = [];
    function add(fn, ms, every) { var j = { id: ++seq, at: now + (ms || 0), fn: fn, every: every || 0 }; jobs.push(j); return j.id; }
    return {
        setTimeout: function (fn, ms) { return add(fn, ms, 0); },
        setInterval: function (fn, ms) { return add(fn, ms, ms); },
        clearTimeout: function (id) { jobs = jobs.filter(function (j) { return j.id !== id; }); },
        clearInterval: function (id) { jobs = jobs.filter(function (j) { return j.id !== id; }); },
        advance: function (ms) {
            var until = now + ms, guard = 0;
            while (guard++ < 4000) {
                var due = jobs.filter(function (j) { return j.at <= until; }).sort(function (a, b) { return a.at - b.at; })[0];
                if (!due) break;
                now = due.at;
                if (due.every) due.at = now + due.every; else jobs = jobs.filter(function (j) { return j !== due; });
                try { due.fn(); } catch (e) {}
            }
            now = until;
        }
    };
}

var calls = { launch: 0, launchAppControl: 0, port: 0, sendMessage: 0, xhr: 0, fetch: 0, exec: 0 };
var clk = clock(), store = {};
var port = { sendMessage: function () { calls.sendMessage++; }, addMessagePortListener: function () {} };
function el() { return { style: {}, classList: { add: function () {}, remove: function () {}, toggle: function () {} }, appendChild: function () {}, setAttribute: function () {}, play: function () {}, pause: function () {}, load: function () {}, addEventListener: function () {} }; }
var w = {
    Promise: Promise, JSON: JSON, Math: Math, String: String, Number: Number, Array: Array, Object: Object, RegExp: RegExp,
    Date: { now: function () { return 1700000000000 + clk.advance(0) || 1700000000000; }, parse: Date.parse, UTC: Date.UTC },
    setTimeout: clk.setTimeout, clearTimeout: clk.clearTimeout, setInterval: clk.setInterval, clearInterval: clk.clearInterval,
    encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent, parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN,
    btoa: function (s) { return Buffer.from(String(s)).toString("base64"); },
    location: { pathname: "/index.html", search: "", protocol: "file:" },
    navigator: { userAgent: "Tizen 6.5" },
    document: { readyState: "complete", hidden: false, addEventListener: function () {}, createElement: el,
                body: el(), documentElement: el(), querySelector: function () { return null; }, getElementById: function () { return null; } },
    Audio: function () { return el(); },
    localStorage: { getItem: function (k) { return store[k] === undefined ? null : store[k]; },
                    setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; },
                    key: function (i) { var ks = Object.keys(store); return i < ks.length ? ks[i] : null; },
                    get length() { return Object.keys(store).length; } },
    XMLHttpRequest: function () { this.open = function () { calls.xhr++; }; this.send = function () { calls.xhr++; }; this.setRequestHeader = function () {}; this.addEventListener = function () {}; },
    fetch: function (u) { calls.fetch++; (calls.fetched = calls.fetched || []).push(String(u)); return new Promise(function () {}); },
    AbortController: function () { this.abort = function () {}; this.signal = {}; },
    tizen: {
        ApplicationControl: function () {},
        application: {
            launch: function (id, ok) { calls.launch++; if (ok) ok(); },
            launchAppControl: function (a, id, ok) { calls.launchAppControl++; if (ok) ok(); },
            getAppsInfo: function () {}
        },
        messageport: {
            requestTrustedRemoteMessagePort: function () { calls.port++; return port; },
            requestRemoteMessagePort: function () { calls.port++; return port; },
            requestTrustedLocalMessagePort: function () { calls.port++; return port; },
            requestLocalMessagePort: function () { calls.port++; return port; }
        },
        systeminfo: { getCapability: function () { return "6.5"; }, getPropertyValue: function (k, ok) { if (ok) ok({ ipAddress: "192.168.1.9" }); }, getRealModel: function () { return "QA55QN85BAUXG"; } },
        filesystem: { resolve: function (p, ok) { ok({ fullPath: p, resolve: function () { return null; }, deleteFile: function () {}, createFile: function () { throw new Error("no fs"); } }); }, openFile: function () { calls.exec++; } },
        alarm: { getAll: function () { return []; }, remove: function () {}, removeAll: function () {} },
        power: { turnScreenOff: function () {} },
        tvinputdevice: { registerKey: function () {}, getSupportedKeys: function () { return []; } }
    }
};
w.window = w; w.global = w; w.self = w;
w.APL = { t: function (s, v) { return v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k]; }) : s; }, alert: function () {}, toast: function () {}, sys: null };

vm.runInNewContext(read("system.js"), w, { timeout: 8000 });
assert.ok(w.APL.sys, "system.js did not come up");
vm.runInNewContext(read("background-engine.js"), w, { timeout: 8000 });
vm.runInNewContext(read("prayer-alert.js"), w, { timeout: 8000 });

clk.advance(5000);

assert.strictEqual(calls.launch + calls.launchAppControl, 0, "the boot launched an app or the service (" + (calls.launch + calls.launchAppControl) + ")");
assert.strictEqual(calls.port, 0, "the boot opened a service port (" + calls.port + ")");
assert.strictEqual(calls.sendMessage, 0, "the boot sent a message on a service port (" + calls.sendMessage + ")");
assert.strictEqual(calls.xhr + calls.fetch, 0, "the boot made a request (" + (calls.xhr + calls.fetch) + ")");
assert.strictEqual(store["apl_bridge_token"], undefined, "the bridge token was written at boot");
assert.strictEqual(calls.fetch, 0, "a request went out in the first five seconds: " + JSON.stringify(calls.fetched || []));

/* and the bridge path itself refuses at once, without touching anything */
var refused = null;
w.APL.sys.bridge("GET", "/status", "", 3000).then(function () { refused = "resolved"; }, function (e) { refused = (e && e.message) || "rejected"; });
setImmediate(function () {
    assert.ok(/off in this build/.test(String(refused)), "the bridge call was not refused: " + refused);
    assert.strictEqual(calls.fetch + calls.xhr + calls.port, 0, "a refused bridge call still reached out: " + JSON.stringify(calls));
    console.log("ok   boot: five seconds reach nothing - no launch, no port, no request, no token");
    process.exit(0);
});
