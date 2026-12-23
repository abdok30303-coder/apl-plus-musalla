/* node tests/updater-script.test.js - the updater's helper is a shell script built in JavaScript: it must parse,
   it must take the lock before it downloads, it must refuse a package that changed config.xml, and it must leave a
   watchdog that puts the old tree back if the new one never says it booted. */
"use strict";
var fs = require("fs"), assert = require("assert"), cp = require("child_process"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "updater.js"), "utf8");
var store = {};
var g = {
    localStorage: { getItem: function (k) { return store[k] === undefined ? null : store[k]; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; } },
    document: { addEventListener: function () {}, visibilityState: "visible" },
    navigator: { onLine: true },
    setTimeout: function () { return 0; }, setInterval: function () { return 0; }, clearTimeout: function () {}, clearInterval: function () {},
    location: { reload: function () {} }
};
g.APL = { lang: "ar", t: function (s) { return s; }, toast: function () {}, tx: function (s) { return s; },
    sys: { pref: function () { return undefined; }, exec: function () { return { then: function () { return { then: function () {} }; } }; } } };
new Function("window", "document", "navigator", "setTimeout", "setInterval", "clearTimeout", "clearInterval", src)(
    g, g.document, g.navigator, g.setTimeout, g.setInterval, g.clearTimeout, g.clearInterval);
var U = g.APL.updater;
assert.ok(U && typeof U._script === "function", "the updater exposes its helper script");
var sh = U._script("8.9.267", { DIR: "/tmp/apl-upd", W: "/tmp/www" }, "abc123");
fs.writeFileSync("/tmp/apl-updater-test.sh", sh);
var r = cp.spawnSync("sh", ["-n", "/tmp/apl-updater-test.sh"], { encoding: "utf8" });
assert.strictEqual(r.status, 0, "the helper script parses as shell: " + (r.stderr || ""));
/* the lock comes before the download, and it is atomic */
var iLock = sh.indexOf("mkdir $T/lock"), iDl = sh.indexOf("echo DOWNLOAD");
assert.ok(iLock > 0 && iLock < iDl, "the lock is taken before anything is downloaded");
assert.ok(/mmin \+30/.test(sh), "a lock left by a helper that died is dropped after half an hour, not kept for ever");
/* a changed config.xml is refused, with the working tree untouched */
assert.ok(/tr -d 0-9/.test(sh) && /cmp -s \$T\/c1 \$T\/c2/.test(sh) && /config-changed-install-by-hand/.test(sh), "a package whose config.xml changed is refused instead of swapped in");
assert.ok(sh.indexOf("'") < 0, "the helper carries no single quote: the whole script is run inside sh -c with single quotes");
assert.ok(sh.indexOf("config-changed-install-by-hand") < sh.indexOf("echo WRITE"), "and the refusal comes before anything is written to the live folder");
/* the old tree is kept, and a watchdog restores it if the new one never boots */
assert.ok(/\.apl-boot-ok/.test(sh) && /nohup sh -c .*sleep 25/.test(sh), "a watchdog waits 25 seconds for the new build to say it booted, then restores the old tree");
assert.ok(/trap .*rm -rf \$T\/lock.* EXIT/.test(sh), "the lock is dropped however the helper ends");
assert.ok(sh.indexOf("nohup sh -c") > sh.indexOf("echo OK"), "the watchdog starts after a successful swap");
console.log("ok   the updater helper: one lock, config.xml gate, boot-ok watchdog, and it parses");
