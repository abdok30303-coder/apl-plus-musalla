/* node tests/lg-updater.test.js - the update path on an LG screen never reaches for the Samsung .wgt.
   The launcher's updater reads app/version.json on main and installs releases/salah-launcher-v<v>.wgt through
   Vetro root. On webOS neither works: the package is an .ipk and there is no Vetro, so the check must read the LG
   channel index (docs/lg-repo/apps.json) and install() must tell the owner how an LG build is updated instead of
   starting a swap that cannot succeed. Guarded by IS_WEBOS; the Samsung path must stay exactly as it was.
   This runs the real updater.js in a sandbox with a stubbed XHR and records every URL it asks for. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "updater.js"), "utf8");
var LG_INDEX = "https://abdok30303-coder.github.io/apl-plus-musalla/lg-repo/apps.json";

function env(opts) {
    var log = [];
    function XHR() {}
    XHR.prototype.open = function (m, u) { this.url = u; log.push(u); };
    XHR.prototype.send = function () {
        var self = this, r = opts.route(String(self.url));
        if (r === null) { self.status = 404; if (self.onload) self.onload(); return; }
        self.status = 200; self.responseText = JSON.stringify(r);
        if (self.onload) self.onload();
    };
    var g = {
        IS_WEBOS: !!opts.webos,
        APL_UPDATE: { installed: opts.running || "8.9.195", running: opts.running || "8.9.195", fromBundle: false },
        location: { pathname: "/index.html" },
        localStorage: { s: {}, getItem: function (k) { return this.s[k] || null; }, setItem: function (k, v) { this.s[k] = String(v); }, removeItem: function (k) { delete this.s[k]; } },
        XMLHttpRequest: XHR,
        setTimeout: function () {}, setInterval: function () {},
        console: console
    };
    g.window = g;
    g.__toasts = []; g.__alerts = [];
    g.APL = {
        lang: "ar", tx: function (s) { return s; },
        toast: function (m) { g.__toasts.push(m); },
        alert: function (o) { g.__alerts.push(o); }
    };
    vm.createContext(g);
    vm.runInContext(SRC, g);
    return { g: g, log: log };
}

function lgIndex(version) {
    return { packages: [{ manifest: { version: version, ipkUrl: "https://example.invalid/salah-launcher-lg-v" + version + ".ipk", ipkSize: 27124508, ipkHash: { sha256: "abc" } } }] };
}

(async function () {
    /* ---- 1. on an LG screen the check reads the LG channel index, and only that ---- */
    var e1 = env({ webos: true, route: function (u) { return u.indexOf(LG_INDEX) === 0 ? lgIndex("8.9.196") : null; } });
    var r1 = await e1.g.APL.updater.check(true);
    assert.strictEqual(r1.ok, true, "the LG check answers");
    assert.strictEqual(r1.newer, true, "8.9.196 is newer than the running 8.9.195");
    assert.strictEqual(r1.version, "8.9.196", "the version comes from the LG index");
    assert.strictEqual(r1.lg, true, "the answer is marked as the LG line");
    assert.ok(/salah-launcher-lg-v8\.9\.196\.ipk$/.test(r1.ipk), "the answer carries the LG package URL");
    assert.strictEqual(e1.log.filter(function (u) { return /releases\/salah-launcher-v.*\.wgt/.test(u); }).length, 0, "no Samsung .wgt is asked for on LG");
    assert.strictEqual(e1.log.filter(function (u) { return /raw\.githubusercontent\.com\/.*app\/version\.json/.test(u); }).length, 0, "the Samsung version file is not read on LG");
    assert.strictEqual(e1.log.filter(function (u) { return u.indexOf(LG_INDEX) === 0; }).length, 1, "the LG index is read once");

    /* ---- 2. same version: not newer ---- */
    var e2 = env({ webos: true, route: function (u) { return u.indexOf(LG_INDEX) === 0 ? lgIndex("8.9.195") : null; } });
    var r2 = await e2.g.APL.updater.check(true);
    assert.strictEqual(r2.newer, false, "the same version is not an update");
    assert.ok(/محدّث/.test(e2.g.__toasts.join(" ")), "the owner is told the launcher is up to date");

    /* ---- 3. install() on LG explains the .ipk route and never starts the .wgt install ---- */
    var e3 = env({ webos: true, route: function (u) { return u.indexOf(LG_INDEX) === 0 ? lgIndex("8.9.196") : null; } });
    var done = await e3.g.APL.updater.install();
    assert.strictEqual(done, false, "install() reports that nothing was installed");
    var msg = (e3.g.__alerts[0] && e3.g.__alerts[0].message) || "";
    assert.ok(/ares-install/.test(msg), "the message names the LG install command");
    assert.ok(/\.ipk/.test(msg), "the message names the .ipk");
    assert.ok(/8\.9\.196/.test(msg), "the message names the newer LG version");
    assert.strictEqual(e3.log.filter(function (u) { return /\.wgt/.test(u); }).length, 0, "nothing downloads a .wgt on LG");

    /* ---- 4. the Samsung path is untouched: no IS_WEBOS means app/version.json and the .wgt ---- */
    var e4 = env({ webos: false, route: function (u) {
        if (/raw\.githubusercontent\.com\/.*app\/version\.json/.test(u)) return { version: "8.9.196", notes: "" };
        if (u.indexOf(LG_INDEX) === 0) return lgIndex("8.9.196");
        return null;
    } });
    var r4 = await e4.g.APL.updater.check(true);
    assert.strictEqual(r4.ok, true, "the Samsung check answers");
    assert.strictEqual(r4.newer, true, "the Samsung check compares with app/version.json");
    assert.ok(!r4.lg, "the Samsung answer is not marked as the LG line");
    assert.strictEqual(e4.log.filter(function (u) { return u.indexOf(LG_INDEX) === 0; }).length, 0, "the LG index is never read on a Samsung TV");

    console.log("lg-updater: ok");
})().catch(function (e) { console.error(e); process.exit(1); });
