/* v8.9.164: the open port is tested by making requests to it, not by matching text.

   The review caught the worst kind of test: 158 green checks while the token check could never refuse anything
   (verifyPlainToken ends in `return true`). So this starts the real service, a fake Vetro beside it, and asks over
   HTTP: no token, a wrong token, the right token, an unknown path, a preflight, and two commands at once.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path"), http = require("http");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "bridge", "service.js"), "utf8");

function listen(server, port) {
    return new Promise(function (resolve, reject) {
        server.once("error", reject);
        server.listen(port, "127.0.0.1", function () { resolve(server); });
    });
}
function post(port, p, body, headers) {
    return new Promise(function (resolve, reject) {
        var payload = Buffer.from(JSON.stringify(body || {}), "utf8");
        var req = http.request({ host: "127.0.0.1", port: port, path: p, method: "POST",
                                 headers: Object.assign({ "content-type": "text/plain", "content-length": payload.length }, headers || {}) },
            function (res) {
                var chunks = [];
                res.on("data", function (c) { chunks.push(c); });
                res.on("end", function () { resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }); });
            });
        req.on("error", reject);
        req.end(payload);
    });
}
function get(port, p, method) {
    return new Promise(function (resolve, reject) {
        var req = http.request({ host: "127.0.0.1", port: port, path: p, method: method || "GET" }, function (res) {
            var chunks = [];
            res.on("data", function (c) { chunks.push(c); });
            res.on("end", function () { resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }); });
        });
        req.on("error", reject);
        req.end();
    });
}

var vetroCalls = 0, vetroConcurrent = 0, vetroMaxConcurrent = 0;
var vetro = http.createServer(function (req, res) {
    var u = String(req.url || "").split("?")[0];
    if (u === "/exec") {
        vetroCalls++; vetroConcurrent++;
        vetroMaxConcurrent = Math.max(vetroMaxConcurrent, vetroConcurrent);
        var chunks = [];
        req.on("data", function (c) { chunks.push(c); });
        req.on("end", function () {
            setTimeout(function () {
                vetroConcurrent--;
                res.writeHead(200, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ ok: true, stdout: "uid=0(root) gid=0(root) groups=0(root)\n" }));
            }, 150);
        });
        return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ app: { version: "0.5" }, agent: { connected: true } }));
});

var TOKEN = "0123456789abcdef0123456789abcdef";
var listeners = {};
var tizenStub = {
    messageport: {
        requestTrustedLocalMessagePort: function (n) { return { addMessagePortListener: function (cb) { listeners[n] = cb; }, sendMessage: function () {} }; },
        requestLocalMessagePort: function (n) { return { addMessagePortListener: function (cb) { listeners[n] = cb; }, sendMessage: function () {} }; },
        requestTrustedRemoteMessagePort: function () { return { sendMessage: function () {} }; },
        requestRemoteMessagePort: function () { return { sendMessage: function () {} }; }
    },
    application: { launch: function () {}, launchAppControl: function () {}, getAppsInfo: function () {} },
    ApplicationControl: function () {}
};

var w = {
    Buffer: Buffer, JSON: JSON, Date: Date, Math: Math, Number: Number, String: String, Array: Array, Object: Object,
    setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: setInterval, clearInterval: clearInterval,
    __dirname: path.join(__dirname, "..", "app", "bridge"),
    process: { on: function () {}, cwd: function () { return "/app"; }, env: {} },
    require: function (n) { if (n === "http" || n === "os" || n === "fs" || n === "path" || n === "crypto") return require(n); if (n === "tizen") throw new Error("not found"); throw new Error("unexpected " + n); },
    module: { exports: {} }, console: console, tizen: tizenStub
};
w.exports = w.module.exports;
w.window = w; w.global = w;
vm.runInNewContext(src, w);

var main = w.module.exports;

listen(vetro, 8099).then(function () {
    main.onStart();
    /* wait for the service's own port */
    return new Promise(function (resolve, reject) {
        var tries = 0;
        (function poll() {
            get(8765, "/diag").then(function () { resolve(); }, function () {
                if (++tries > 60) return reject(new Error("the service never opened 8765"));
                setTimeout(poll, 100);
            });
        })();
    });
}).then(function () {
    /* the launcher pins its token on the trusted port, as it does on a real TV */
    var cb = listeners["APL_BRIDGE"];
    assert.ok(typeof cb === "function", "no trusted listener");
    cb([{ key: "id", value: "pin.1" }, { key: "method", value: "GET" }, { key: "path", value: "/status" }, { key: "token", value: TOKEN }], null);
    return new Promise(function (r) { setTimeout(r, 100); });
}).then(function () {
    /* 1. no token */
    return post(8765, "/exec", { cmd: "id" }).then(function (r) {
        assert.strictEqual(r.status, 403, "a command with no token was not refused: " + r.status + " " + r.body);
        /* 2. a wrong token */
        return post(8765, "/exec", { cmd: "id", token: "ffffffffffffffffffffffffffffffff" });
    });
}).then(function (r) {
    assert.strictEqual(r.status, 403, "a command with a wrong token was not refused: " + r.status + " " + r.body);
    assert.strictEqual(vetroCalls, 0, "Vetro was asked to run something before the token was checked");
    /* 3. the right token */
    return post(8765, "/exec", { cmd: "id", token: TOKEN });
}).then(function (r) {
    assert.strictEqual(r.status, 200, "the right token was refused: " + r.status + " " + r.body);
    var j = {};
    try { j = JSON.parse(r.body); } catch (e) {}
    assert.ok(/uid=0/.test(String(j.vetro || "")), "the answer does not carry uid=0: " + r.body);
    assert.ok(r.headers["access-control-allow-origin"], "the answer has no CORS header - the page would throw it away");
    /* 4. a path that does not exist, and a preflight */
    return get(8765, "/nope");
}).then(function (r) {
    assert.strictEqual(r.status, 404, "an unknown path is not a 404: " + r.status);
    return get(8765, "/exec", "OPTIONS");
}).then(function (r) {
    assert.strictEqual(r.status, 204, "OPTIONS is not answered: " + r.status);
    assert.ok(r.headers["access-control-allow-origin"], "the preflight carries no CORS header");
    /* 5. two commands at once: the service runs one, the second waits */
    var before = vetroCalls;
    return Promise.all([post(8765, "/exec", { cmd: "id", token: TOKEN }), post(8765, "/exec", { cmd: "id", token: TOKEN })]).then(function (both) {
        assert.ok(both[0].status === 200 || both[1].status === 200, "neither of two commands succeeded");
        assert.ok(vetroMaxConcurrent <= 1, "the service ran " + vetroMaxConcurrent + " commands at once");
        assert.ok(vetroCalls > before, "the commands never reached Vetro");
        return get(8765, "/diag");
    });
}).then(function (r) {
    var d = {};
    try { d = JSON.parse(r.body); } catch (e) {}
    assert.strictEqual(r.status, 200, "the service did not survive the refused requests: " + r.status);
    assert.ok(typeof d.upSec === "number", "the diag has no uptime");
    assert.ok(d.tokenMisses >= 2, "the refused tokens were not counted: " + JSON.stringify(d.tokenMisses));
    console.log("ok   bridge http: no token 403, wrong token 403, right token 200 with uid=0, 404, preflight, one command at a time, service alive (up " + d.upSec + "s, " + d.tokenMisses + " token misses)");
    vetro.close();
    process.exit(0);
}).catch(function (e) { console.error(e); try { vetro.close(); } catch (e2) {} process.exit(1); });
