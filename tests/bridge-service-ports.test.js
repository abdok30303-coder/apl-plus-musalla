/* v8.9.158: the service starts, opens its ports - and answers.

   Owner 19 Dec 2026, reading the launcher's own screen: "service APLMusalla.Bridge, registered in config.xml ·
   trusted port open · plain port open · launched 34 s ago · last reply never · last error timeout". So the service
   was there and never answered a single message. In a Tizen Node service the platform object is not always a global,
   and a missing one made openPorts() throw into a silent catch. This runs the real service with a fake platform: the
   ports are opened through whichever API exists, a hello goes out unprompted, and /__ping is answered with pong
   before any other logic.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "bridge", "service.js"), "utf8");

/* 1. the platform object is looked for in both places, and the outcome is kept */
assert.ok(/if \(typeof tizen !== "undefined" && tizen && tizen\.messageport\) \{ tz = tizen; tzWhy = "global tizen"; return; \}/.test(src),
    "the service does not use the global tizen when there is one");
assert.ok(/var t = require\("tizen"\);/.test(src), "the service does not try require('tizen')");
assert.ok(/svcState\.ports\.trusted = "failed: "/.test(src), "a port that fails to open says nothing about it");
assert.ok(/requestServiceMessagePort/.test(src), "the third kind of port is not tried when the platform has it");
assert.ok(/function sendHello\(\)/.test(src), "the service never sends its own hello");
assert.ok(/service: svcState,/.test(src), "/bridge-info does not carry the service's own state");
assert.ok(/svcErr\("onStart openPorts", e1\)/.test(src), "onStart can still throw");

/* 2. run it: a fake platform that records every port and every send */
function world(withTizen) {
    var sent = [], listeners = {}, opened = [];
    function localPort(name) {
        opened.push(name);
        return {
            addMessagePortListener: function (cb) { listeners[name] = cb; }
        };
    }
    var mp = {
        requestTrustedLocalMessagePort: function (n) { return localPort("trusted:" + n); },
        requestLocalMessagePort: function (n) { return localPort("plain:" + n); },
        requestRemoteMessagePort: function (app, n) { return { sendMessage: function (p) { sent.push({ to: "plain:" + n, p: p }); } }; },
        requestTrustedRemoteMessagePort: function (app, n) { return { sendMessage: function (p) { sent.push({ to: "trusted:" + n, p: p }); } }; }
    };
    var w = {
        Buffer: Buffer, JSON: JSON, Date: Date, Math: Math, Number: Number, String: String, Array: Array, Object: Object,
        setTimeout: function () { return 1; }, clearTimeout: function () {},
        setInterval: function () { return 2; }, clearInterval: function () {},
        __dirname: "/app/bridge",
        process: { on: function () {}, cwd: function () { return "/app"; }, env: {} },
        require: function (n) {
            if (n === "http" || n === "os" || n === "fs" || n === "path") return require(n);
            if (n === "tizen") { if (!withTizen) throw new Error("not found"); return { messageport: mp }; }
            throw new Error("unexpected require " + n);
        },
        module: { exports: {} },
        console: console
    };
    if (withTizen) w.tizen = { messageport: mp };
    w.exports = w.module.exports;
    w.window = w; w.global = w;
    vm.runInNewContext(src, w);
    return { w: w, sent: sent, listeners: listeners, opened: opened };
}

/* the global tizen is there: the ports open, the hello goes out, and a ping is answered with pong */
var A = world(true);
A.w.module.exports.onStart();
assert.ok(A.opened.indexOf("trusted:APL_BRIDGE") >= 0, "the trusted port was not opened: " + JSON.stringify(A.opened));
assert.ok(A.opened.indexOf("plain:APL_BRIDGE_PLAIN") >= 0, "the plain port was not opened: " + JSON.stringify(A.opened));
var hello = A.sent.filter(function (x) { return x.p && x.p[0] && x.p[0].key === "bridgeHello"; });
assert.ok(hello.length === 1, "the service did not say hello");
assert.ok(/"api":"global tizen"/.test(hello[0].p[0].value), "the hello does not name the API it used: " + hello[0].p[0].value);

var ping = A.listeners["trusted:APL_BRIDGE"];
assert.ok(typeof ping === "function", "no listener was registered on the trusted port");
A.sent.length = 0;
ping([{ key: "id", value: "abc.1" }, { key: "method", value: "GET" }, { key: "path", value: "/__ping" }], null);
assert.strictEqual(A.sent.length, 1, "a ping was not answered: " + JSON.stringify(A.sent));
var reply = A.sent[0].p;
var body = reply.filter(function (k) { return k.key === "body"; })[0].value;
assert.ok(/"pong":true/.test(body), "the answer is not a pong: " + body);
assert.ok(/"messages":1/.test(body), "the answer does not say a message arrived: " + body);
assert.strictEqual(reply.filter(function (k) { return k.key === "id"; })[0].value, "abc.1", "the answer lost the request id");

/* no platform object at all: onStart must not throw, and nothing pretends to be open */
var B = world(false);
B.w.module.exports.onStart();
assert.ok(B.opened.length === 0, "ports were opened with no platform object: " + JSON.stringify(B.opened));
assert.ok(B.sent.length === 0, "something was sent with no platform object");

console.log("ok   bridge service: the platform API is found, the ports open, hello goes out, /__ping answers pong");
