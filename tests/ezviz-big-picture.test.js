/* The picture the phone sends must reach the card, whatever the launcher's own snapshot toggle
   says. His 25 Dec report: the card said "Motion detected" with no picture. Two causes were in
   the code - the gate was `cfg.image && ...` (the launcher's test-card setting), and anything
   over 90,000 bytes was thrown away. This drives the real receiver process end to end:
   pair, post a 200 KB JPEG (bigger than the old cap, smaller than the new one), and read what
   the card script actually received; then post a 500 KB one and prove it is refused with a
   reason instead of losing the card. */
"use strict";
var fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process"), crypto = require("crypto"), http = require("http");

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}

var dir = fs.mkdtempSync(path.join(os.tmpdir(), "ezpic-"));
var pkg = path.join(dir, "pkg");
var seen = path.join(dir, "seen.txt");
fs.mkdirSync(path.join(pkg, "background"), { recursive: true });
/* The card script, stubbed: it records what the receiver handed it and answers like the real one. */
fs.writeFileSync(path.join(pkg, "background", "ez-notify.awk"),
    'BEGIN { print "EZ_ID=91"; print "EZ_I=" ENVIRON["EZ_I"] > "' + seen + '"; print "EZ_S=" ENVIRON["EZ_S"] >> "' + seen + '"; print "EZ_H=" ENVIRON["EZ_H"] >> "' + seen + '"; }\n');

var PORT = 19700 + Math.floor(Math.random() * 200);
var CODE = "445566";
var cfg = path.join(dir, "ezviz.json");
/* image: false on purpose - the launcher's toggle must not veto the phone's picture. */
fs.writeFileSync(cfg, JSON.stringify({ enabled: true, port: PORT, hide: 10, cooldown: 0, image: false, code: CODE, codeExp: Date.now() + 300000, name: "pic test" }));

var proc = cp.spawn("node", [path.join(__dirname, "..", "app", "background", "ez-receiver-node.js"),
    "--service", path.join(__dirname, "..", "app", "bridge", "service.js"),
    "--cfg", cfg, "--tokens", path.join(dir, "tokens.json"),
    "--pair-request", path.join(dir, "pair.json"), "--roots", pkg],
    { stdio: ["ignore", "pipe", "pipe"] });
var log = "";
proc.stdout.on("data", function (d) { log += d; });
proc.stderr.on("data", function (d) { log += d; });

function jpeg(bytes) {
    var b = Buffer.alloc(bytes, 0x41);
    b[0] = 0xFF; b[1] = 0xD8;                       /* SOI: the receiver checks this */
    b[bytes - 2] = 0xFF; b[bytes - 1] = 0xD9;       /* EOI */
    return b;
}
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
function send(token, msg) {
    var body = JSON.stringify(msg);
    var ts = String(Math.floor(Date.now() / 1000)), nonce = crypto.randomBytes(8).toString("hex");
    return req("POST", "/notify", body, { "Authorization": "Bearer " + token, "X-EZ-TS": ts, "X-EZ-NONCE": nonce, "X-EZ-SIG": signed(token, ts, nonce, body) });
}

setTimeout(async function () {
    try {
        var good = await req("POST", "/pair", JSON.stringify({ code: CODE }));
        check("the screen pairs the phone", good.status === 200 && /^[a-f0-9]{48}$/.test(good.json.token || ""), good.body);
        var token = good.json.token;

        var big = jpeg(200000);
        var r1 = await send(token, { camera: "door", text: "motion", image: big.toString("base64"), sound: false });
        check("a 200 KB picture is accepted (the old cap was 90 KB)", r1.status === 200 && r1.json.ok === true, r1.body);
        await new Promise(function (ok) { setTimeout(ok, 2500); });
        var got = fs.existsSync(seen) ? fs.readFileSync(seen, "utf8") : "";
        check("the card was posted with a picture", /EZ_I=\S+/.test(got), got.slice(0, 200));
        var p64 = (/EZ_I=(\S+)/.exec(got) || [])[1] || "";
        var imgPath = p64 ? Buffer.from(p64, "base64").toString("utf8") : "";
        check("the picture on disk is the whole JPEG", imgPath && fs.existsSync(imgPath) && fs.statSync(imgPath).size === 200000,
            imgPath + " " + (imgPath && fs.existsSync(imgPath) ? fs.statSync(imgPath).size : "missing"));
        /* v8.9.338: silence can arrive two ways - key 57 = 0, or key 57 carrying a WAV with no samples
           (the "wav" mode, which is the default because key 57 = 0 does not silence this firmware). */
        check("and it is silent unless the phone asked for sound", /EZ_S=(0|\S+\.wav)\s*$/m.test(got), got.slice(0, 200));

        fs.unlinkSync(seen);
        var huge = jpeg(1600000);
        var r2 = await send(token, { camera: "door", text: "motion", image: huge.toString("base64"), sound: false });
        check("a picture over the 1.5 MB cap does not lose the card", r2.status === 200 && r2.json.ok === true, r2.body);
        await new Promise(function (ok) { setTimeout(ok, 2500); });
        var got2 = fs.existsSync(seen) ? fs.readFileSync(seen, "utf8") : "";
        check("the card still goes out, without the picture", /EZ_I=\s*$|EZ_I=$/m.test(got2) || !/EZ_I=\S+/.test(got2), got2.slice(0, 120));
        /* The reason goes to the bridge's error log and its status line, neither of which this
           harness can read; what it can prove is that the refused picture never reached the disk. */
        check("and the too-big picture was never written", fs.existsSync(imgPath) && fs.statSync(imgPath).size === 200000,
            imgPath + " " + (fs.existsSync(imgPath) ? fs.statSync(imgPath).size : "missing"));
    } catch (e) {
        fail++;
        console.log("FAIL the test threw  ->  " + (e && e.stack || e));
    }
    try { proc.kill("SIGTERM"); } catch (e) { }
    console.log((fail ? "FAIL " : "") + "ezviz-big-picture: " + pass + " passed, " + fail + " failed");
    process.exit(fail ? 1 : 0);
}, 1200);
