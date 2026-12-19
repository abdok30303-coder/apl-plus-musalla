/* v8.9.156: the way to Vetro is the bridge, and the bridge tries every address before it gives up.

   Owner 19 Dec 2026, from the AI panel's findings: try 127.0.0.1, then localhost, then [::1], then the TV's own LAN
   address, three seconds each, and keep the one that answers; a "no" is never kept for good (retry with backoff up to
   two minutes); every Vetro call goes through the local bridge - a direct fetch from this page to 8099 cannot work,
   because the page runs from file:// and its Origin is "null", so the preflight fails with "TypeError: Failed to
   fetch"; the platform has to allow the loopback addresses, and what it refuses has to be visible on the diagnostic
   screen instead of silent.
*/
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
function read(p) { return fs.readFileSync(path.join(__dirname, "..", p), "utf8"); }
var sys = read("app/js/system.js");
var bridge = read("app/bridge/service.js");
var cfg = read("app/config.xml");
var bg = read("app/js/background-engine.js");
var alert = read("app/js/prayer-alert.js");

/* 1. the order that was asked for, and the TV's own address last */
assert.ok(/function getHosts\(\) \{\s*return \["127\.0\.0\.1", "::ffff:127\.0\.0\.1", "localhost", "::1"\]\.concat\(lanAddresses\(\)\);/.test(bridge),
    "the bridge does not try 127.0.0.1, localhost, [::1] and the LAN address in that order");
assert.ok(/workingHost = host;/.test(bridge), "the bridge does not keep the host that answered");
assert.ok(/function isLoopbackHost\(host\) \{/.test(bridge), "the loopback check is not shared");
assert.ok(/if \(isLoopbackHost\(host\)\) \{\s*headers\.Host = "127\.0\.0\.1:" \+ VETRO_PORT;/.test(bridge),
    "a loopback name is not presented to Vetro as the TV itself");

/* 2. v8.9.157: the bridge first, the direct call when the bridge is silent - two routes, not one */
assert.ok(/function vetroRoute\(method, path, body, waitMs\) \{/.test(sys), "there is no routed call");
assert.ok(/return vetroPing\(\)\.then\(function \(up\) \{\s*if \(!up\) return viaDirect\(/.test(sys),
    "a silent bridge does not fall back to the direct call");
assert.ok(/var isRead = basePath === "\/status" \|\| basePath === "\/probe" \|\| basePath === "\/screen";/.test(sys),
    "the resend guard is not default-deny: a command that is not a read could be sent a second way");
assert.ok(/function once\(\) \{ return vetroRoute\(method, path, body, waitMs\); \}/.test(sys), "vetroCall does not go through the routed call");
assert.ok(/function directCall\(method, path, body, ms\)/.test(sys) && /noteDirectHost\(h\)/.test(sys),
    "the direct call does not remember the address that answered");

/* 3. the platform is told the loopback addresses are allowed, and what it refuses is kept */
["http://127.0.0.1:8099", "http://localhost:8099", "http://[::1]:8099"].forEach(function (o) {
    assert.ok(cfg.indexOf('origin="' + o + '"') > 0, "config.xml does not allow " + o);
});
assert.ok(/connect-src [^<]*http:\/\/\[::1\]:\*/.test(cfg), "connect-src does not allow the loopback addresses");
assert.ok(/addEventListener\("securitypolicyviolation"/.test(sys), "a refusal by the platform is not recorded");
assert.ok(/global\.addEventListener\("error"/.test(sys), "a throw on the page is not recorded");

/* 4. the diagnostic (v8.9.157): no storm - the bridge's own state without asking anything, one ping, one health
   request, and every host by both methods behind its own button */
var st = read("app/js/settings-tree.js");
assert.ok(/function bridgeStateText\(\)/.test(sys), "the bridge's state is not readable without a request");
assert.ok(/return vetroPing\(true\)/.test(sys), "the check does not ping the bridge (which loads Vetro not at all)");
assert.ok(/return vetroRoute\("GET", "\/__vetro-health"/.test(sys), "the check does not ask the bridge for one health answer");
assert.ok(/vetroProbe: function \(host, method\)/.test(sys), "there is no single-row probe");
assert.ok(/return vetroGate\(function \(\) \{ return directOnce\(host, m, path, body, 3000\); \}\)/.test(sys),
    "a single-row probe does not go through the queue");
assert.ok(/vetroLogText: function \(\)/.test(sys) && /vetroLog\.push\(rec\)/.test(sys) && /vetroLog\.length > 50/.test(sys),
    "the last fifty requests are not kept");
assert.ok(/Vetro check by row/.test(st), "the settings have no row-by-row check");
assert.ok(/sys\.vetroProbe\(h, m\)/.test(st), "the row-by-row check does not call the single-row probe");
assert.ok(!/Promise\.all\(\[ask\("\/bridge-info"/.test(st), "Vetro Health still fires several requests at once");

/* 5. a "no" is never kept: the launcher asks again up to two minutes */
assert.ok(/AVAIL_GAPS = \[0, 10000, 30000, 60000, 120000\]/.test(bg), "the daemon question is not asked again up to two minutes");
assert.ok(/availableRetry: availableRetry/.test(bg), "the retry ladder is not offered");
assert.ok(/availableRetry \|\| APL\.bgAudio\.available/.test(alert), "the alert route still asks only once");
assert.ok(/var PROBE_GAPS = \[0, 5000, 20000, 45000, 90000, 120000\]/.test(alert), "the root probe stops asking before two minutes");
console.log("vetro-host-fallback: ok");
