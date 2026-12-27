/* Discovery and pairing, end to end, on one machine:
     - the real receiver block lifted out of app/bridge/service.js, serving /pair-code and /pair,
     - a real mDNS responder answering for the launcher's own service,
     - the phone's real Discovery, Mdns and Pairer code, compiled for the desktop.
   Nothing here is a stand-in for the code that ships. */
"use strict";
var fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm"), crypto = require("crypto");
var http = require("http"), dgram = require("dgram"), cp = require("child_process");

var SRC = fs.readFileSync("/workspace/apl/app/bridge/service.js", "utf8");
var start = SRC.indexOf("/* ============================================================================\n   EZVIZ camera alerts");
var end = SRC.indexOf("module.exports.onStart = function () {");
var dir = fs.mkdtempSync(path.join(os.tmpdir(), "ezpair-"));
var block = SRC.slice(start, end)
    .replace('var EZ_CFG = "/opt/usr/home/owner/APL/ezviz.json";', 'var EZ_CFG = "' + dir + '/ezviz.json";')
    .replace('var EZ_TOKENS = "/opt/usr/apps/APLMusalla/data/ezviz-tokens.json";', 'var EZ_TOKENS = "' + dir + '/tokens.json";')
    .replace('var EZ_IMG = "/tmp/apl-ez-cam.jpg";', 'var EZ_IMG = "' + dir + '/cam.jpg";')
    .replace('var EZ_PAIR_REQ = "/opt/usr/apps/APLMusalla/data/ezviz-pair-request";', 'var EZ_PAIR_REQ = "' + dir + '/pair-request";');

var posted = [];
var ctx = {
    require: require, fs: fs, crypto: crypto, http: http, Buffer: Buffer, JSON: JSON, Date: Date,
    setInterval: setInterval, clearInterval: clearInterval, console: console,
    errorLog: [], noteBridgeError: function () {},
    packageRoots: function () { return ["/opt/usr/apps/APLMusalla"]; },
    forwardToVetro: function (m, p, body, t, cb) { posted.push(JSON.parse(body).cmd); cb(null, 200, "EZ_ID=1\n"); }
};
ctx.global = ctx;
vm.runInNewContext(block + "\n;this.ezTick=ezTick;this.ezStatus=ezStatus;this.ezMdnsStart=ezMdnsStart;this.ezMdnsStop=ezMdnsStop;", ctx);

var PORT = 19731 + Math.floor(Math.random() * 200);
var MDNS_PORT = 15353 + Math.floor(Math.random() * 200);
var CODE = "482913";
function writeCfg(exp) {
    fs.writeFileSync(path.join(dir, "ezviz.json"), JSON.stringify({
        enabled: true, port: PORT, hide: 10, cooldown: 30, image: false,
        code: CODE, codeExp: exp, name: "Salah Launcher 8.9.285"
    }));
}
writeCfg(Date.now() + 300000);
ctx.ezTick();

/* the launcher's own responder, started on a free port so the test needs no root */
ctx.ezMdnsStart(MDNS_PORT);

var pass = 0, fail = 0;
function check(n, c, d) { if (c) { pass++; console.log("PASS  " + n); } else { fail++; console.log("FAIL  " + n + (d ? "  ->  " + d : "")); } }

function runJava() {
    return new Promise(function (ok) {
        var child = cp.spawn("/tmp/jdk/jdk-17.0.21.1+2/bin/java",
            ["-cp", path.join(__dirname, "out"), "com.instinct.ezcam.PairTest", "127.0.0.1", String(PORT), String(MDNS_PORT)]);
        var buf = "";
        child.stdout.on("data", function (d) { buf += d; });
        child.stderr.on("data", function (d) { buf += d; });
        child.on("close", function () { ok(buf); });
    });
}

setTimeout(async function () {
    var out = await runJava();
    console.log(out.trim());
    var f = {};
    out.split("\n").forEach(function (l) { var i = l.indexOf("="); if (i > 0) f[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });

    check("the phone reads the pairing code from the TV with nothing typed", f.CODE_READ === CODE, f.CODE_READ);
    check("it pairs on its own with that code", f.AUTO_PAIRED === "true", out);
    check("the token is kept", f.TOKEN_SAVED === "true", out);
    check("the address is kept", f.IP_SAVED === "true", out);
    check("the sweep finds the TV and sees its receiver", /127\.0\.0\.1\/true\//.test(f.SCAN_FOUND || ""), f.SCAN_FOUND);
    check("mDNS finds the launcher by name and port", /Salah Launcher/.test(f.MDNS_FOUND || "") &&
        new RegExp("@" + "\\d+\\.\\d+\\.\\d+\\.\\d+:" + PORT).test(f.MDNS_FOUND || ""), f.MDNS_FOUND);
    /* v8.9.314: the code is no longer announced on the network. The record names the screen and
       its port, and no numbers travel in it. */
    check("mDNS names the screen and its port but carries no code", /Salah Launcher/.test(f.MDNS_FOUND || "") && !/code=\d{6}/.test(f.MDNS_FOUND || ""), f.MDNS_FOUND);
    check("the TV counted one paired phone", ctx.ezStatus().paired === 1, JSON.stringify(ctx.ezStatus()));

    /* the window closes: the code is no longer handed out */
    writeCfg(Date.now() - 1000);
    /* the phone asks the screen to show its numbers */
    function postPairRequest() {
        return new Promise(function (ok) {
            var req = http.request({ host: "127.0.0.1", port: PORT, path: "/pair-request", method: "POST" },
                function (r) { r.resume(); ok(r.statusCode); });
            req.on("error", function () { ok(0); });
            req.end();
        });
    }
    check("the phone can ask the screen for its numbers", f.ASK === "asked", f.ASK);
    var asked = await postPairRequest();
    var reqFile = path.join(dir, "pair-request");
    var stamp = "";
    try { stamp = fs.readFileSync(reqFile, "utf8").trim(); } catch (e) {}
    check("the ask is written where the launcher reads it", /^\d{10,}$/.test(stamp), stamp);
    check("a second ask inside 10 s is refused, not queued", asked === 429, asked);

    var closedCode = await new Promise(function (ok) {
        http.get("http://127.0.0.1:" + PORT + "/pair-code", function (r) { r.resume(); ok(r.statusCode); })
            .on("error", function () { ok(0); });
    });
    check("a closed pairing window hands out no code", closedCode === 404, closedCode);

    console.log("\n" + pass + " passed, " + fail + " failed");
    try { ctx.ezMdnsStop(); } catch (e) {}
    process.exit(fail ? 1 : 0);
}, 700);
