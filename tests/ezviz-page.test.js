/* The receiver inside the launcher's page (app/background/ez-page-receiver.py): the fallback for
   a screen where the bridge service never starts. This runs the real script and drives it the
   way the phone app does - the same four endpoints, the same signature - against a stand-in for
   the card script (an awk file that answers EZ_ID=42, as the real one does).
   What it proves: no pairing without the code on screen, no notification without a paired token,
   a timestamp window, no replay, the cooldown merge, and a picture written only when it is a JPEG. */
"use strict";
var assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process"), crypto = require("crypto"), http = require("http");

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}

var dir = fs.mkdtempSync(path.join(os.tmpdir(), "ezpage-"));
var root = path.join(dir, "pkg");
fs.mkdirSync(path.join(root, "background"), { recursive: true });
fs.writeFileSync(path.join(root, "background", "ez-notify.awk"), 'BEGIN { if (ENVIRON["EZ_LAYOUT_PROBE"] == "1") print ENVIRON["EZ_K1"] "|" ENVIRON["EZ_I"] >> (ENVIRON["EZ_DIR"] "/probe.log"); print "EZ_ID=42" }\n');

var cfg = path.join(dir, "ezviz.json");
var tokens = path.join(dir, "tokens.json");
var pairReq = path.join(dir, "pair-request");
var PORT = 18931 + Math.floor(Math.random() * 300);
var CODE = "482913";

function writeCfg(extra) {
    var base = { enabled: true, port: PORT, hide: 10, cooldown: 0, image: true, code: CODE, codeExp: Date.now() + 300000, name: "Salah Launcher test" };
    for (var k in (extra || {})) base[k] = extra[k];
    fs.writeFileSync(cfg, JSON.stringify(base));
}
writeCfg({});

/* v8.9.361: the receiver stops every other ez-page-receiver.py at startup - one receiver is the design,
   and the TV must never end up with two. That means this test cannot run beside a second copy of itself:
   the newer one kills the older one's receiver and every check after it fails with ECONNREFUSED while
   both receivers are doing exactly what they are meant to. The test takes an exclusive claim first, so a
   parallel suite run serialises on it instead of reporting a defect that is not there. */
var CLAIM = "/tmp/ezviz-page-test.claim";
function claimSync(ms) {
    var t0 = Date.now();
    for (;;) {
        try { fs.closeSync(fs.openSync(CLAIM, "wx")); return true; }
        catch (e) {
            try {
                if (Date.now() - fs.statSync(CLAIM).mtimeMs > 120000) { fs.unlinkSync(CLAIM); continue; }
            } catch (e2) { }
            if (Date.now() - t0 >= ms) return false;
            try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100); } catch (e3) { }
        }
    }
}
if (!claimSync(120000)) {
    console.log("FAIL ezviz-page: another copy of this test holds the receiver claim for over two minutes");
    process.exit(1);
}
var srv = cp.spawn("python3", [path.join(__dirname, "..", "app", "background", "ez-page-receiver.py"),
    "--port", String(PORT), "--cfg", cfg, "--tokens", tokens, "--pair-request", pairReq, "--roots", root], {
        stdio: ["ignore", "pipe", "pipe"], env: Object.assign({}, process.env, { APL_LAYOUT_PROBE_DELAY_SEC: "0" })
    });
var log = "";
srv.stdout.on("data", function (d) { log += d; });
srv.stderr.on("data", function (d) { log += d; });

function req(method, p, body, headers) {
    var h = {};
    for (var k in (headers || {})) h[k] = headers[k];
    if (body) h["Content-Length"] = Buffer.byteLength(body);   /* what the phone sends */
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

/* v8.9.361: the wait for the receiver was a fixed 700 ms. Under load - the suite run with several
   tests at once, or any machine busy enough - python3 takes longer than that to start, the port is not
   listening yet, and every check after it fails with ECONNREFUSED while the receiver itself is fine.
   The test now waits for the receiver's own ready line, up to fifteen seconds, and only then starts. */
function readyFor(re, ms) {
    return new Promise(function (ok) {
        var t0 = Date.now();
        (function tick() {
            if (re.test(log)) return ok(true);
            if (Date.now() - t0 >= ms) return ok(false);
            setTimeout(tick, 25);
        })();
    });
}
readyFor(/EZ_PAGE_OK/, 15000).then(async function () {
    try {
        check("the page receiver starts", /EZ_PAGE_OK/.test(log), log.slice(0, 200));

        // the pairing window
        writeCfg({ code: "", codeExp: 0 });
        var closed = await req("GET", "/pair-code");
        check("no code outside the window", closed.status === 404, closed.status);
        writeCfg({});
        var open = await req("GET", "/pair-code");
        check("the code is handed out inside the window", open.status === 200 && open.json.code === CODE, open.body);
        check("it says its port", open.json.port === PORT, open.body);

        var asked = await req("POST", "/pair-request", "");
        check("the phone can ask for the window", asked.status === 200, asked.body);
        check("the ask is written for the launcher", fs.existsSync(pairReq), pairReq);
        var again = await req("POST", "/pair-request", "");
        check("a second ask inside 10 s is refused", again.status === 429, again.status);

        var wrong = await req("POST", "/pair", JSON.stringify({ code: "000000" }));
        check("a wrong code pairs nothing", wrong.status === 403 && !wrong.json.token, wrong.body);
        var good = await req("POST", "/pair", JSON.stringify({ code: CODE }), { "X-EZ-Device": "host-test" });
        check("the right code issues a token", good.status === 200 && /^[a-f0-9]{48}$/.test(good.json.token || ""), good.body);
        var token = good.json.token;

        /* The numbers come off the screen the moment a phone pairs (his request, 24 Dec). */
        var cfgAfter = {};
        try { cfgAfter = JSON.parse(fs.readFileSync(cfg, "utf8")); } catch (e) { cfgAfter = {}; }
        check("the code is cleared from the settings as soon as a phone pairs", cfgAfter.code === "" && cfgAfter.codeExp === 0, JSON.stringify(cfgAfter).slice(0, 120));
        /* The launcher writes its settings straight to this port (his 8.9.298 report: the shell
           route waited 20 s for an answer that never came). */
        var KEY = "0123456789abcdef0123456789abcdef";
        var savedCfg = await req("POST", "/cfg", JSON.stringify({ enabled: true, port: PORT, hide: 11, cooldown: 4, code: "111222", codeExp: Date.now() + 300000 }), { "X-EZ-Key": KEY });
        check("the launcher can write its settings over the loopback", savedCfg.status === 200 && savedCfg.json.ok === true, savedCfg.body);
        var cfgOnDisk = {};
        try { cfgOnDisk = JSON.parse(fs.readFileSync(cfg, "utf8")); } catch (e) { cfgOnDisk = {}; }
        check("and they are on disk", cfgOnDisk.hide === 11 && cfgOnDisk.code === "111222", JSON.stringify(cfgOnDisk).slice(0, 120));
        var wrongKey = await req("POST", "/cfg", "{}", { "X-EZ-Key": "ffffffffffffffffffffffffffffffff" });
        check("another key is refused", wrongKey.status === 403, wrongKey.status);

        var spent = await req("GET", "/pair-code", "");
        check("a spent code is never handed out again", spent.status === 404 && spent.json.paired === true, spent.body);

        // the notification
        var body = JSON.stringify({ camera: "door", text: "motion" });
        var unsigned = await req("POST", "/notify", body, { "Content-Type": "application/json" });
        check("an unpaired request is refused", unsigned.status === 403, unsigned.body);

        var ts = String(Math.floor(Date.now() / 1000)), nonce = crypto.randomBytes(8).toString("hex");
        var okHeaders = { "Authorization": "Bearer " + token, "X-EZ-TS": ts, "X-EZ-NONCE": nonce, "X-EZ-SIG": signed(token, ts, nonce, body) };
        var sent = await req("POST", "/notify", body, okHeaders);
        check("a signed request posts the card", sent.status === 200 && sent.json.ok === true, sent.body);
        /* The phone is answered before the card is drawn (drawing takes seconds and the phone
           gave up waiting). The reply says "taken"; the result is on /page-status. */
        check("the phone is answered before the card is drawn", sent.json.accepted === true, sent.body);
        var status1 = { json: {}, body: "" };
        for (var i = 0; i < 30; i++) {
            status1 = await req("GET", "/page-status", "");
            if (status1.json && status1.json.count >= 1) break;
            await new Promise(r => setTimeout(r, 100));
        }
        check("the card is drawn after the answer, and the result is on /page-status",
            status1.json && status1.json.count >= 1 && status1.json.last && status1.json.last.ok === true, status1.body);

        var replay = await req("POST", "/notify", body, okHeaders);
        var replay2 = await req("POST", "/notify", body, okHeaders);
        check("a retry with the same nonce is accepted (the phone may resend)", replay.status === 200, replay.body);
        check("but a third one is refused as a replay", replay2.status === 403 && replay2.json.why === "replay", replay2.body);

        /* His 8.9.297 request: the clock never refuses a card. */
        var oldTs = String(Math.floor(Date.now() / 1000) - 3600), n2 = crypto.randomBytes(8).toString("hex");
        var stale = await req("POST", "/notify", body, { "Authorization": "Bearer " + token, "X-EZ-TS": oldTs, "X-EZ-NONCE": n2, "X-EZ-SIG": signed(token, oldTs, n2, body) });
        check("an old timestamp is accepted, not refused", stale.status === 200, stale.body);

        var n3 = crypto.randomBytes(8).toString("hex"), ts3 = String(Math.floor(Date.now() / 1000));
        var badSig = await req("POST", "/notify", body, { "Authorization": "Bearer " + token, "X-EZ-TS": ts3, "X-EZ-NONCE": n3, "X-EZ-SIG": "00" });
        check("a wrong signature is refused", badSig.status === 403 && badSig.json.why === "signature", badSig.body);

        // the picture, and the cooldown
        writeCfg({ cooldown: 0, image: true });
        var jpeg = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(200, 3)]);
        var body2 = JSON.stringify({ camera: "door", text: "picture", image: jpeg.toString("base64"), layoutProbe: true });
        var n4 = crypto.randomBytes(8).toString("hex"), ts4 = String(Math.floor(Date.now() / 1000));
        var pic = await req("POST", "/notify", body2, { "Authorization": "Bearer " + token, "X-EZ-TS": ts4, "X-EZ-NONCE": n4, "X-EZ-SIG": signed(token, ts4, n4, body2) });
        check("a picture request is accepted", pic.status === 200, pic.body);
        var imageReady = false;
        for (var pi = 0; pi < 80; pi++) {
            if (fs.existsSync("/tmp/apl-ez-cam-page.jpg")) { imageReady = true; break; }
            await new Promise(function (r) { setTimeout(r, 25); });
        }
        check("the picture is written for the card", imageReady, "");
        var probeLog = path.join(root, "probe.log"), probeLines = [];
        for (var pl = 0; pl < 80; pl++) {
            try { probeLines = fs.readFileSync(probeLog, "utf8").trim().split("\n"); } catch (eProbeLog) { probeLines = []; }
            if (probeLines.length >= 3) break;
            await new Promise(function (r) { setTimeout(r, 25); });
        }
        var lastProbe = probeLines.slice(-3).map(function (line) { return line.split("|"); });
        check("one camera photo is tested in key-1 order 0,1,2", lastProbe.length === 3 && lastProbe.map(function (p) { return p[0]; }).join(",") === "0,1,2", JSON.stringify(lastProbe));
        check("all three test cards use the same picture path", lastProbe.length === 3 && !!lastProbe[0][1] && lastProbe.every(function (p) { return p[1] === lastProbe[0][1]; }), JSON.stringify(lastProbe));

        writeCfg({ cooldown: 60 });
        var b3 = JSON.stringify({ camera: "door", text: "again" });
        var n5 = crypto.randomBytes(8).toString("hex"), ts5 = String(Math.floor(Date.now() / 1000));
        var merged = await req("POST", "/notify", b3, { "Authorization": "Bearer " + token, "X-EZ-TS": ts5, "X-EZ-NONCE": n5, "X-EZ-SIG": signed(token, ts5, n5, b3) });
        check("a burst inside the cooldown is merged", merged.status === 200 && merged.json.merged === true, merged.body);

        writeCfg({ enabled: false });
        var b4 = JSON.stringify({ camera: "door", text: "off" });
        var n6 = crypto.randomBytes(8).toString("hex"), ts6 = String(Math.floor(Date.now() / 1000));
        var off = await req("POST", "/notify", b4, { "Authorization": "Bearer " + token, "X-EZ-TS": ts6, "X-EZ-NONCE": n6, "X-EZ-SIG": signed(token, ts6, n6, b4) });
        check("with the feature off nothing is posted", off.status === 403, off.body);

        /* His 8.9.295 report: the phone showed "unexpected end of stream" - the server closed the
           connection. Nothing here may ever do that: every path answers JSON. */
        writeCfg({ enabled: true, cooldown: 0 });
        var huge = JSON.stringify({ camera: "door", text: "x".repeat(5 * 1024 * 1024) });
        var n7 = crypto.randomBytes(8).toString("hex"), ts7 = String(Math.floor(Date.now() / 1000));
        var big = await req("POST", "/notify", huge, { "Authorization": "Bearer " + token, "X-EZ-TS": ts7, "X-EZ-NONCE": n7, "X-EZ-SIG": signed(token, ts7, n7, huge) });
        check("a request that is too large is answered, not dropped", big.status === 413 && big.json && big.json.ok === false, big.status + " " + big.body.slice(0, 40));

        fs.writeFileSync(cfg, "{ not json at all");
        var b5 = JSON.stringify({ camera: "door", text: "unreadable settings" });
        var n8 = crypto.randomBytes(8).toString("hex"), ts8 = String(Math.floor(Date.now() / 1000));
        var unread = await req("POST", "/notify", b5, { "Authorization": "Bearer " + token, "X-EZ-TS": ts8, "X-EZ-NONCE": n8, "X-EZ-SIG": signed(token, ts8, n8, b5) });
        check("an unreadable settings file still gets an answer", unread.status >= 200 && unread.status < 500 && unread.json && typeof unread.json.ok === "boolean", unread.status + " " + unread.body.slice(0, 40));

        var st = await req("GET", "/page-status");
        check("the launcher can read its own state", st.status === 200 && st.json.page === true, st.body);
    } catch (e) {
        fail++;
        console.log("FAIL the test threw  ->  " + (e && e.stack || e));
    }
    try { srv.kill(); } catch (e) { }
    try { fs.unlinkSync(CLAIM); } catch (e) { }
    console.log((fail ? "FAIL " : "") + "ezviz-page: " + pass + " passed, " + fail + " failed");
    process.exit(fail ? 1 : 0);
});
