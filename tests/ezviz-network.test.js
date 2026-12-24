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
assert.ok(/ezServer\.listen\(port, "0\.0\.0\.0"/.test(svc), "the receiver listens on 0.0.0.0 (every interface), not on loopback");
var listenLines = svc.split(/\r?\n/).filter(function (l) { return /\.listen\(/.test(l) && /ez|8931|port/.test(l); });
listenLines.forEach(function (l) {
    assert.ok(!/["'](127\.0\.0\.1|localhost)["']/.test(l), "no EZVIZ listen on loopback: " + l.trim().slice(0, 90));
});
assert.ok(!/ezServer\.listen\([^)]*127\.0\.0\.1/.test(svc), "the EZVIZ port is not bound to 127.0.0.1");

/* 2) the address shown to the phone is a LAN address, or the not-connected wording */
var addrFn = /function usableAddress\(v\) \{([\s\S]*?)\n    \}/.exec(ez || svc);
assert.ok(addrFn, "the bridge has a usable-address helper for the phone to be given");
assert.ok(/\^127\\\./.test(addrFn[1]) || /127\\\./.test(addrFn[1]), "and that helper rejects loopback addresses");
assert.ok(/0\.0\.0\.0/.test(addrFn[1]), "and the wildcard address is never shown as the TV's address");
assert.ok(!/return\s*["']127\.0\.0\.1["']/.test(svc) && !/return\s*["']127\.0\.0\.1["']/.test(ez || ""), "no code returns 127.0.0.1 as the address to show");
assert.ok(/غير متصل بالشبكة/.test(langAr) || /غير متصل بالشبكة/.test(tree) || /غير متصل بالشبكة/.test(ez || ""), "there is a wording for a TV with no network, instead of an address");

/* 3) mDNS advertises on the network interface */
var mdns = /mdns|bonjour|multicast|224\.0\.0\.251/i.test(svc) || /mdns|bonjour|multicast/i.test(ez || "");
if (mdns) {
    assert.ok(!/(mdns|bonjour)[\s\S]{0,400}?127\.0\.0\.1/i.test(svc), "the mDNS announcement does not carry a loopback address");
}
console.log("ok   ezviz-network: the receiver binds 0.0.0.0, the page shows a LAN address or says the TV is not connected, and mDNS never carries loopback");
