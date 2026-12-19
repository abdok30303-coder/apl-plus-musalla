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
assert.ok(!/\.requestServiceMessagePort\s*\(/.test(src), "the service still calls requestServiceMessagePort, which Tizen does not have");
assert.ok(/function sendHello\(\)/.test(src), "the service never sends its own hello");
assert.ok(/service: svcState,/.test(src), "/bridge-info does not carry the service's own state");
assert.ok(/guard\("ports", function \(\) \{ openPorts\(\); \}\)/.test(src), "onStart can still throw");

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
            if (n === "http") return { createServer: function () { return { on: function () {}, listen: function () { return this; } }; } };
            if (n === "os" || n === "fs" || n === "path") return require(n);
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

/* 3. v8.9.160: the four real functions only, a log, and a loopback diag server */
assert.ok(/localPort = m\.requestTrustedLocalMessagePort\(PORT_NAME\);/.test(src), "the trusted local port is not the one used");
assert.ok(/localPortPlain = m\.requestLocalMessagePort\(PORT_NAME_PLAIN\);/.test(src), "the plain local port is not the one used");
assert.ok(/var PORT_NAME = "APL_BRIDGE";/.test(src) && /var PORT_NAME_PLAIN = "APL_BRIDGE_PLAIN";/.test(src), "the port names changed");
assert.ok(/var BRIDGE_ID = "APLMusalla.Bridge"/.test(fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8")) ||
         /requestTrustedRemoteMessagePort\(BRIDGE_ID/.test(fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8")),
    "the launcher does not address the service by its full id");
assert.ok(/function blog\(line\)/.test(src) && /bridgeLog\.length > 200/.test(src), "the service keeps no log");
assert.ok(/fs\.appendFileSync\(BRIDGE_LOG_FILE/.test(src), "the log is not written to a file");
assert.ok(/function startHttp\(\)/.test(src) && /"\/diag"/.test(src) && /"\/log"/.test(src), "there is no loopback http server");
assert.ok(/diagServer\.listen\(DIAG_PORT, "127\.0\.0\.1"/.test(src), "the http server is not loopback-only");
assert.ok(/var DIAG_PORT = 8765;/.test(src), "the http port is not the one that was asked for");
assert.ok(/var ALLOWED_CMDS = \["id", "uname -r"\];/.test(src), "the http port is not limited to two commands");
assert.ok(/if \(ALLOWED_CMDS\.indexOf\(cmd\) < 0\)/.test(src), "an arbitrary command would run over the open port");
assert.ok(/if \(execSeen\[cmd\]\)/.test(src), "identical commands are not merged");
assert.ok(/if \(cmd !== "id" && rooting === "down"\)/.test(src), "a known-missing root still burns the full deadline, or the measurement itself is refused");
assert.ok(/started = true;[\s\S]{0,80}httpState = "open";/.test(src), "started is set before the port is open - the trap");
assert.ok(/module\.exports\.onStart = function \(\) \{ init\("onStart"\); \};/.test(src) && /init\("load"\)/.test(src), "init does not run on load and on onStart");
assert.ok(/function guard\(name, fn\)/.test(src), "no guarded step");
assert.ok(/if \(basePath === "\/exec"\) \{[\s\S]{0,220}execBusy = true;/.test(src), "two root commands can run at once");
assert.ok(/if \(timeout < 60000\) timeout = 60000;/.test(src), "a root command is not given sixty seconds");
assert.ok(/backslash - Vetro's root agent doubles them/.test(src), "a backslash in a command is not noted");

console.log("ok   bridge service: the platform API is found, the ports open, hello goes out, /__ping answers pong");
