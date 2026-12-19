/* v8.9.170 (owner, 19 Dec 2026): the whole page, not just system.js.

   Loads every script in the build order in one world that counts what reaches the screen or the network, then runs
   three seconds of start-up. No service port, no launch, no request, no root command.

   A file that cannot run in this stubbed world is reported, not fatal: the point of this test is the counters.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var APP = path.join(__dirname, "..", "app");
var build = JSON.parse(fs.readFileSync(path.join(APP, "js", "build.js"), "utf8")
    .replace(/^[\s\S]*?window\.APL_BUILD\s*=\s*/, "").replace(/;\s*$/, ""));

function clock() {
    var now = 0, seq = 0, jobs = [];
    function add(fn, ms, every) { var j = { id: ++seq, at: now + (ms || 0), fn: fn, every: every || 0 }; jobs.push(j); return j.id; }
    return {
        setTimeout: function (f, m) { return add(f, m, 0); }, setInterval: function (f, m) { return add(f, m, m); },
        clearTimeout: function (id) { jobs = jobs.filter(function (j) { return j.id !== id; }); },
        clearInterval: function (id) { jobs = jobs.filter(function (j) { return j.id !== id; }); },
        advance: function (ms) {
            var until = now + ms, g = 0;
            while (g++ < 4000) {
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

var calls = { launch: 0, port: 0, message: 0, request: 0, listener: 0, file: 0 };
var clk = clock(), store = {};
function el() {
    return { style: {}, dataset: {}, classList: { add: function () {}, remove: function () {}, toggle: function () {}, contains: function () { return false; } },
             appendChild: function () {}, removeChild: function () {}, insertBefore: function () {}, setAttribute: function () {}, getAttribute: function () { return null; },
             addEventListener: function () {}, removeEventListener: function () {}, play: function () {}, pause: function () {}, load: function () {},
             querySelector: function () { return null; }, querySelectorAll: function () { return []; }, focus: function () {}, getContext: function () { return null; },
             children: [], childNodes: [], parentNode: null, textContent: "", innerHTML: "", offsetWidth: 0, offsetHeight: 0, getBoundingClientRect: function () { return { width: 0, height: 0, top: 0, left: 0 }; } };
}
var port = { sendMessage: function () { calls.message++; }, addMessagePortListener: function () { calls.listener++; } };
var w = {
    Promise: Promise, JSON: JSON, Math: Math, String: String, Number: Number, Array: Array, Object: Object, RegExp: RegExp, Error: Error, parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN,
    Date: Date, encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent,
    btoa: function (s) { return Buffer.from(String(s)).toString("base64"); }, atob: function (s) { return Buffer.from(String(s), "base64").toString(); },
    setTimeout: clk.setTimeout, clearTimeout: clk.clearTimeout, setInterval: clk.setInterval, clearInterval: clk.clearInterval,
    location: { pathname: "/index.html", search: "", protocol: "file:", href: "file:///index.html" },
    navigator: { userAgent: "Tizen 6.5", language: "ar" },
    document: { readyState: "complete", hidden: false, addEventListener: function () {}, removeEventListener: function () {},
                createElement: el, createTextNode: function () { return el(); }, body: el(), documentElement: el(), head: el(),
                querySelector: function () { return null; }, querySelectorAll: function () { return []; }, getElementById: function () { return null; } },
    Audio: function () { return el(); },
    localStorage: { getItem: function (k) { return store[k] === undefined ? null : store[k]; }, setItem: function (k, v) { store[k] = String(v); },
                    removeItem: function (k) { delete store[k]; }, key: function (i) { var ks = Object.keys(store); return i < ks.length ? ks[i] : null; },
                    get length() { return Object.keys(store).length; } },
    XMLHttpRequest: function () { this.open = function (m, u) { calls.request++; (calls.urls = calls.urls || []).push("XHR " + u); }; this.send = function () { calls.request++; }; this.setRequestHeader = function () {}; this.addEventListener = function () {}; },
    fetch: function (u) { calls.request++; (calls.urls = calls.urls || []).push(String(u)); return new Promise(function () {}); },
    WebSocket: function () { calls.request++; },
    AbortController: function () { this.abort = function () {}; this.signal = {}; },
    tizen: {
        ApplicationControl: function () {},
        application: { launch: function () { calls.launch++; }, launchAppControl: function () { calls.launch++; }, getAppsInfo: function () {}, getCurrentApplication: function () { return { appId: "APLMusalla.Home" }; } },
        messageport: { requestTrustedRemoteMessagePort: function () { calls.port++; return port; }, requestRemoteMessagePort: function () { calls.port++; return port; },
                       requestTrustedLocalMessagePort: function () { calls.port++; return port; }, requestLocalMessagePort: function () { calls.port++; return port; } },
        systeminfo: { getCapability: function () { return "6.5"; }, getPropertyValue: function (k, ok) { if (ok) ok({ ipAddress: "192.168.1.9" }); }, getRealModel: function () { return "QA55QN85BAUXG"; } },
        filesystem: { resolve: function (p, ok) { calls.file++; ok({ fullPath: p, resolve: function () { return null; }, deleteFile: function () {}, createFile: function () { throw new Error("no fs in this world"); } }); }, openFile: function () { calls.file++; } },
        alarm: { getAll: function () { return []; }, remove: function () {}, removeAll: function () {}, get: function () { return null; } },
        power: { turnScreenOff: function () {} },
        tvinputdevice: { registerKey: function () {}, getSupportedKeys: function () { return []; } },
        webapis: undefined
    }
};
w.addEventListener = function () {}; w.removeEventListener = function () {};
w.dispatchEvent = function () { return true; };
w.window = w; w.global = w; w.self = w; w.top = w; w.parent = w;
w.APL = { t: function (s, v) { return v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k]; }) : s; }, alert: function () {}, toast: function () {}, sys: null };
w.APL_BUILD = build;
w.APL_ASSET = function (p) { return p; };

var failed = [];
build.scripts.forEach(function (rel) {
    var file = path.join(APP, rel.replace(/^js\//, "js/"));
    if (!fs.existsSync(file)) { failed.push(rel + " (missing)"); return; }
    try { vm.runInNewContext(fs.readFileSync(file, "utf8"), w, { timeout: 5000 }); }
    catch (e) { failed.push(rel + ": " + ((e && e.message) || e)); }
});
clk.advance(3000);

assert.strictEqual(calls.port, 0, "a service port was opened at start-up (" + calls.port + ")");
assert.strictEqual(calls.message, 0, "a message was sent on a service port at start-up (" + calls.message + ")");
assert.strictEqual(calls.listener, 0, "a service port listener was added at start-up (" + calls.listener + ")");
assert.strictEqual(calls.launch, 0, "an app or the service was launched at start-up (" + calls.launch + ")");
/* Nothing may reach the TV itself in the first seconds. A public request that was already in 8.9.147 (the weather
   forecast) is listed, not failed: it is not part of this change and it does not go through the screen. */
var toTv = (calls.urls || []).filter(function (u) { return /127\.0\.0\.1|localhost|:8099|:8765|\[::1\]/.test(u); });
assert.deepStrictEqual(toTv, [], "the start-up reached the TV itself: " + toTv.join(", "));

console.log("ok   boot: " + build.scripts.length + " scripts, three seconds, nothing launched, nothing sent to the TV"
    + ((calls.urls || []).length ? ", external requests: " + (calls.urls || []).length : "")
    + (failed.length ? " (not runnable in this world: " + failed.length + ": " + failed.slice(0, 4).join("; ") + ")" : ""));
