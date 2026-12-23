/* node tests/lg-app-list.test.js - an LG screen's own apps reach the launcher's grid.
   apps.js asks tizen.application.getAppsInfo and, when it is missing, hasTizen() is false and the launcher falls
   back to its built-in catalogue - so on webOS the grid never showed what is installed on the TV. webos-tizen.js
   now answers it from com.webos.applicationManager/listApps. This runs the real shim in a sandbox with a fake
   webOSSystem.call and checks the mapping, the filtering, and the preview path. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "webos-tizen.js"), "utf8");
var APPS_JS = fs.readFileSync(path.join(__dirname, "..", "app", "js", "apps.js"), "utf8");

function env(opts) {
    var calls = [];
    var g = {
        IS_WEBOS: !!opts.webos,
        setTimeout: function (fn) { fn && fn(); },
        console: console,
        webOSSystem: opts.webos ? {
            call: function (uri, params, cb) {
                calls.push(uri);
                if (/applicationManager\/listApps$/.test(uri)) {
                    cb({ returnValue: true, payload: JSON.stringify({ apps: opts.apps }) });
                    return;
                }
                cb({ returnValue: true, payload: "{}" });
            }
        } : null
    };
    g.window = g;
    vm.createContext(g);
    vm.runInContext(SRC, g);
    return { g: g, calls: calls };
}

var TV_APPS = [
    { id: "com.abdok.salahlauncher", title: "Salah Launcher", icon: "icon.png" },
    { id: "com.webos.app.launcher", title: "Home" },
    { id: "com.webos.app.livetv", title: "Live TV" },
    { id: "youtube.leanback.v4", title: "YouTube", icon: "https://example.invalid/yt.png", version: "2.0", vendor: "Google" },
    { id: "netflix", title: "Netflix" },
    { id: "com.example.hidden", title: "Hidden", visible: false }
];

/* ---- 1. the shim answers the call the grid makes ---- */
var e1 = env({ webos: true, apps: TV_APPS });
assert.strictEqual(typeof e1.g.tizen.application.getAppsInfo, "function", "getAppsInfo exists on webOS");
assert.strictEqual(typeof e1.g.tizen.application.ApplicationControl, "function", "ApplicationControl exists (the grid's second condition)");
assert.strictEqual(typeof e1.g.tizen.application.ApplicationControlData, "function", "ApplicationControlData exists");

/* ---- 2. it reads listApps and maps the fields the grid uses ---- */
var got = null;
e1.g.tizen.application.getAppsInfo(function (list) { got = list; }, function (e) { throw new Error("error path: " + JSON.stringify(e)); });
assert.ok(Array.isArray(got), "getAppsInfo answers a list");
assert.ok(e1.calls.some(function (u) { return /applicationManager\/listApps$/.test(u); }), "the answer comes from listApps");

var ids = got.map(function (a) { return a.id; });
assert.ok(ids.indexOf("youtube.leanback.v4") >= 0, "an installed app is in the list");
assert.ok(ids.indexOf("netflix") >= 0, "a second installed app is in the list");
assert.ok(ids.indexOf("com.abdok.salahlauncher") === -1, "the launcher itself is not in its own grid");
assert.ok(ids.indexOf("com.webos.app.launcher") === -1, "the TV's own home app is left out");
assert.ok(ids.indexOf("com.webos.app.livetv") === -1, "the TV's own live TV app is left out");
assert.ok(ids.indexOf("com.example.hidden") === -1, "an app the TV marks hidden is left out");

var yt = got.filter(function (a) { return a.id === "youtube.leanback.v4"; })[0];
assert.strictEqual(yt.name, "YouTube", "the title becomes the name");
assert.strictEqual(yt.icon, "https://example.invalid/yt.png", "the icon is carried");
assert.strictEqual(yt.iconPath, "https://example.invalid/yt.png", "iconPath carries it too");
assert.strictEqual(yt.version, "2.0", "the version is carried");
assert.strictEqual(yt.vendor, "Google", "the vendor is carried");
var nf = got.filter(function (a) { return a.id === "netflix"; })[0];
assert.strictEqual(nf.name, "Netflix", "an app without a title falls back to its id only when the title is missing");

/* ---- 3. the browser preview still answers, without pretending to be the TV ---- */
var e2 = env({ webos: false });
var got2 = null;
e2.g.tizen.application.getAppsInfo(function (list) { got2 = list; });
assert.ok(Array.isArray(got2) && got2.length > 0, "the preview answers a list");
assert.ok(got2.every(function (a) { return a.id !== "com.abdok.salahlauncher"; }), "the preview leaves the launcher out too");
assert.ok(e2.calls.length === 0, "the preview never calls luna");

/* ---- 4. the grid really does depend on this ---- */
assert.ok(/typeof global\.tizen\.application\.getAppsInfo === "function"/.test(APPS_JS),
    "apps.js still decides hasTizen() on getAppsInfo, which is why the shim has to answer it");

console.log("lg-app-list: ok");
