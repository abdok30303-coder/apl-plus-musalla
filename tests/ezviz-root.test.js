/* The receiver as an ordinary process (app/background/ez-receiver-node.js), for a screen where
   the Tizen service never starts. This runs the real script against the real receiver block
   lifted out of bridge/service.js, with a stand-in for the card script (an awk file that answers
   EZ_ID=42). It proves the process serves the same endpoints with the same signature rules, and
   that it stops listening when the feature is switched off. */
"use strict";
var fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process"), crypto = require("crypto"), http = require("http");

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}

var dir = fs.mkdtempSync(path.join(os.tmpdir(), "ezroot-"));
var pkg = path.join(dir, "pkg");
fs.mkdirSync(path.join(pkg, "background"), { recursive: true });
fs.writeFileSync(path.join(pkg, "background", "ez-notify.awk"), 'BEGIN { print "EZ_ID=77" }\n');
var service = path.join(__dirname, "..", "app", "bridge", "service.js");

var cfg = path.join(dir, "ezviz.json");
var tokens = path.join(dir, "tokens.json");
var pairReq = path.join(dir, "pair-request");
var PORT = 19131 + Math.floor(Math.random() * 300);
var CODE = "731904";

function writeCfg(extra) {
    var base = { enabled: true, port: PORT, hide: 10, cooldown: 0, image: false, code: CODE, codeExp: Date.now() + 300000, name: "Salah Launcher test" };
    for (var k in (extra || {})) base[k] = extra[k];
    fs.writeFileSync(cfg, JSON.stringify(base));
}
writeCfg({});

var proc = cp.spawn("node", [path.join(__dirname, "..", "app", "background", "ez-receiver-node.js"),
    "--service", service, "--cfg", cfg, "--tokens", tokens, "--pair-request", pairReq, "--roots", pkg],
    { stdio: ["ignore", "pipe", "pipe"] });
var log = "";
proc.stdout.on("data", function (d) { log += d; });
proc.stderr.on("data", function (d) { log += d; });

function req(method, p, body, headers) {
    var h = {};
    for (var k in (headers || {})) h[k] = headers[k];
    if (body) h["Content-Length"] = Buffer.byteLength(body);
    return new Promise(function (ok) {
        var r = http.request({ host: "127.0.0.1", port: PORT, method: method, path: p, headers: h }, function (res) {
            var buf = "";
            res.on("data", function (d) { buf += d; });
            res.on("end", function () { ok({ status: res.statusCode, body: buf, json: (function () { try { return JSON.parse(buf); } catch (e) { return {}; } })() }); });
        });
        r.on("error", function (e) { ok({ status: 0, body: String(e), json: {} }); });
        if (body) r.write(body);
        r.end();
    });
}
function signed(token, ts, nonce, body) {
    return crypto.createHmac("sha256", token).update(ts + "." + nonce + "." + body).digest("hex");
}

setTimeout(async function () {
    try {
        check("the receiver starts under node", /EZ_RECV port=\d+ listening=1/.test(log), log.slice(0, 300));

        var code = await req("GET", "/pair-code");
        check("it hands out the code on the screen", code.status === 200 && code.json.code === CODE, code.body);

        var wrong = await req("POST", "/pair", JSON.stringify({ code: "000000" }));
        check("a wrong code pairs nothing", wrong.status === 403, wrong.body);
        var good = await req("POST", "/pair", JSON.stringify({ code: CODE }));
        check("the right code issues a token", good.status === 200 && /^[a-f0-9]{48}$/.test(good.json.token || ""), good.body);
        var token = good.json.token;

        var body = JSON.stringify({ camera: "door", text: "motion" });
        var unsigned = await req("POST", "/notify", body);
        check("an unpaired request is refused", unsigned.status === 403, unsigned.body);

        var ts = String(Math.floor(Date.now() / 1000)), nonce = crypto.randomBytes(8).toString("hex");
        var headers = { "Authorization": "Bearer " + token, "X-EZ-TS": ts, "X-EZ-NONCE": nonce, "X-EZ-SIG": signed(token, ts, nonce, body) };
        var sent = await req("POST", "/notify", body, headers);
        check("a signed request posts the card", sent.status === 200 && sent.json.ok === true, sent.body);

        /* A retry of the same request is accepted once (the phone may resend when the answer was
           lost); the third one is a replay and is refused. */
        var replay = await req("POST", "/notify", body, headers);
        check("a retry of the same request is accepted", replay.status === 200, replay.body);
        var replay2 = await req("POST", "/notify", body, headers);
        check("and the third one is refused", replay2.status === 403, replay2.body);

        /* switching the feature off must close the socket, not leave a listener behind */
        writeCfg({ enabled: false });
        await new Promise(function (ok) { setTimeout(ok, 3000); });
        var afterOff = await req("GET", "/pair-code");
        check("the socket closes when the feature is switched off", afterOff.status === 0, afterOff.status + " " + afterOff.body);

        writeCfg({});
        await new Promise(function (ok) { setTimeout(ok, 2500); });
        /* 8.9.301: the receiver may move to the next free port when the old socket is still
           closing, so the probe follows the port it reports, not the one we asked for. */
        var pm = log.match(/port=(\d+) listening=1/g);
        if (pm && pm.length) PORT = parseInt(/(\d+)/.exec(pm[pm.length - 1])[1], 10);
        var back = await req("GET", "/pair-code");
        /* A paired screen answers 404 with paired:true instead of handing the spent code out
           again - either answer proves the socket is back. */
        check("and it comes back when the feature is on again", back.status === 200 || (back.status === 404 && /paired/.test(back.body)), back.status + " " + back.body);
    } catch (e) {
        fail++;
        console.log("FAIL the test threw  ->  " + (e && e.stack || e));
    }
    try { proc.kill("SIGTERM"); } catch (e) { }
    console.log((fail ? "FAIL " : "") + "ezviz-root: " + pass + " passed, " + fail + " failed");
    process.exit(fail ? 1 : 0);
}, 900);
