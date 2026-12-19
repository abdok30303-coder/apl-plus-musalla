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

/* 2. no direct call from the page: every Vetro request goes through the bridge */
function body(name) {
    var i = sys.indexOf("function " + name + "(");
    assert.ok(i > 0, name + " is gone");
    return sys.slice(i, sys.indexOf("\n    }", i));
}
["vetroGet", "vetroPost"].forEach(function (fn) {
    assert.ok(body(fn).indexOf("global.fetch") < 0, fn + " still reaches 8099 directly from the page");
});
assert.ok(/no direct fetch to 8099 from this page/.test(sys), "the reason the direct route is gone is not written down");

/* 3. the platform is told the loopback addresses are allowed, and what it refuses is kept */
["http://127.0.0.1:8099", "http://localhost:8099", "http://[::1]:8099"].forEach(function (o) {
    assert.ok(cfg.indexOf('origin="' + o + '"') > 0, "config.xml does not allow " + o);
});
assert.ok(/connect-src [^<]*http:\/\/\[::1\]:\*/.test(cfg), "connect-src does not allow the loopback addresses");
assert.ok(/addEventListener\("securitypolicyviolation"/.test(sys), "a refusal by the platform is not recorded");
assert.ok(/global\.addEventListener\("error"/.test(sys), "a throw on the page is not recorded");

/* 4. the diagnostic: bridge health with the host it reached, then every host by both methods with code, text and time */
assert.ok(/bridgeRequest\("GET", "\/__vetro-health"/.test(sys), "the diagnostic does not ask the bridge which host it reached");
assert.ok(/function directTry\(host, method, path\)/.test(sys), "the host by method matrix is gone");
assert.ok(/directTry\(h, "GET", "\/status"\)/.test(sys) && /directTry\(h, "POST", "\/exec"\)/.test(sys),
    "the matrix does not try both methods on every host");
assert.ok(/new global\.AbortController/.test(sys), "a host that never answers would hold the screen for ever");
assert.ok(/add\("page violations"/.test(sys), "the platform's refusals are not shown on the screen");
assert.ok(/function findTvIp\(\)/.test(sys) && /systeminfo\.getPropertyValue\(n/.test(sys),
    "the TV's own address is not read, so the matrix cannot try it");

/* 5. a "no" is never kept: the launcher asks again up to two minutes */
assert.ok(/AVAIL_GAPS = \[0, 10000, 30000, 60000, 120000\]/.test(bg), "the daemon question is not asked again up to two minutes");
assert.ok(/availableRetry: availableRetry/.test(bg), "the retry ladder is not offered");
assert.ok(/availableRetry \|\| APL\.bgAudio\.available/.test(alert), "the alert route still asks only once");
assert.ok(/var PROBE_GAPS = \[0, 5000, 20000, 45000, 90000, 120000\]/.test(alert), "the root probe stops asking before two minutes");
console.log("vetro-host-fallback: ok");
