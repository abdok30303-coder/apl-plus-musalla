/* node tests/ezviz-network.test.js - the camera-notification receiver must be reachable from the phone on the LAN.
   The phone cannot reach 127.0.0.1: that address means "this TV" to the TV only, so a receiver bound to loopback is
   invisible on the network - which is exactly the "No TV found" the owner hit.
   The rules this file locks down, checked only once the EZVIZ feature is in the tree:
     1. the receiver binds 0.0.0.0 (every interface), never 127.0.0.1 / localhost;
     2. the address the page shows is a real LAN address, or the "not connected" wording - never 127.0.0.1;
     3. the mDNS announcement carries a LAN address, not loopback. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
function read(p) { try { return fs.readFileSync(path.join(__dirname, "..", p), "utf8"); } catch (e) { return null; } }
var svc = read("app/bridge/service.js") || "";
var ez = read("app/js/ezviz.js");
var tree = read("app/js/settings-tree.js") || "";
var langAr = read("app/js/lang-ar.js") || "";

var hasFeature = /ezviz|EZVIZ/i.test(svc) || !!ez;
if (!hasFeature) {
    console.log("ok   ezviz-network: the camera-notification feature is not in this tree yet - nothing to check (this test switches on with it)");
    process.exit(0);
}

/* 1) the bind: 0.0.0.0, never loopback */
var listens = svc.match(/\.listen\([^)]*\)/g) || [];
var ezListen = listens.filter(function (l) { return /EZ_PORT|ezPort|8931/.test(l); });
assert.ok(ezListen.length > 0, "the EZVIZ receiver has a listen() call");
ezListen.forEach(function (l) {
    assert.ok(/0\.0\.0\.0|["']::["']|undefined|function/.test(l) || !/127\.0\.0\.1|localhost/.test(l), "the receiver never binds loopback: " + l);
});
assert.ok(!/listen\(\s*(EZ_PORT|ezPort|8931)[^)]*["'](127\.0\.0\.1|localhost)["']/.test(svc), "the EZVIZ port is not bound to 127.0.0.1 / localhost");

/* 2) the address shown to the phone is a LAN address, or the not-connected wording */
var shown = [];
[["app/js/ezviz.js", ez], ["app/js/settings-tree.js", tree]].forEach(function (pair) {
    if (!pair[1]) return;
    var lines = pair[1].split(/\r?\n/);
    lines.forEach(function (line, i) {
        if (/127\.0\.0\.1|localhost/.test(line) && !/^\s*(\/\/|\*|<!--)/.test(line)) shown.push(pair[0] + ":" + (i + 1) + " " + line.trim().slice(0, 80));
    });
});
assert.deepStrictEqual(shown, [], "no address shown to the phone is loopback: " + shown.join(" | "));
assert.ok(/lanAddresses|lanIPv4|networkInterfaces/.test(svc), "the bridge has a LAN address helper to show");
assert.ok(/غير متصل بالشبكة/.test(langAr) || /غير متصل بالشبكة/.test(tree) || /غير متصل بالشبكة/.test(ez || ""), "there is a wording for a TV with no network, instead of an address");

/* 3) mDNS advertises on the network interface */
var mdns = /mdns|bonjour|multicast|224\.0\.0\.251/i.test(svc) || /mdns|bonjour|multicast/i.test(ez || "");
if (mdns) {
    assert.ok(!/(mdns|bonjour)[\s\S]{0,400}?127\.0\.0\.1/i.test(svc), "the mDNS announcement does not carry a loopback address");
}
console.log("ok   ezviz-network: the receiver binds 0.0.0.0, the page shows a LAN address or says the TV is not connected, and mDNS never carries loopback");
