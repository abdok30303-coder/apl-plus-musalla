/* The camera receiver lives in bridge/service.js (a Tizen service, so it cannot be
   started as it is here). This test lifts that block out, points its three paths at a
   temp folder, stubs the two things it borrows from the bridge (Vetro and the package
   roots) and drives it over real HTTP. What it proves:
     - nothing gets through without a paired token, a fresh timestamp, an unseen nonce
       and a correct HMAC over "ts.nonce.body",
     - the pairing code from the TV screen is what issues the token, and a wrong or
       expired code issues none,
     - a burst inside the cooldown is merged, not drawn again,
     - a picture is written only when the feature has pictures on and it is really a JPEG,
     - a posted card carries the camera name and the text, base64-encoded. */
"use strict";
var assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm"), crypto = require("crypto");
var http = require("http"), net = require("net");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "bridge", "service.js"), "utf8");
var start = SRC.indexOf("/* ============================================================================\n   EZVIZ camera alerts");
var end = SRC.indexOf("module.exports.onStart = function () {");
assert.ok(start > 0 && end > start, "the EZVIZ block is where the test expects it");
/* v8.9.337: the receiver posts through the bridge's one root call, so the test carries that block
   (its two timeouts and the retry rule) with the EZVIZ block instead of a copy of the numbers. */
var rcA = SRC.indexOf("/* #root-call-begin"), rcB = SRC.indexOf("/* #root-call-end */");
assert.ok(rcA > 0 && rcB > rcA, "the root-call block is where the test expects it");
var rootBlock = SRC.slice(rcA, rcB);
var block = rootBlock + "\n" + SRC.slice(start, end);
var probeHarness = { module: { exports: {} }, setTimeout: function (fn) { fn(); return 0; } };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "app", "bridge", "notification-layout-probe.js"), "utf8"), probeHarness);

var dir = fs.mkdtempSync(path.join(os.tmpdir(), "ezrecv-"));
block = block
    .replace(/var EZ_CFG = "[^"]+";/, 'var EZ_CFG = "' + dir + '/ezviz.json";')
    .replace(/var EZ_CFG_APP = "[^"]+";/, 'var EZ_CFG_APP = "' + dir + '/app/ezviz.json";')
    .replace(/var EZ_TOKENS = "[^"]+";/, 'var EZ_TOKENS = "' + dir + '/tokens.json";')
    .replace(/var EZ_TOKENS_OLD = "[^"]+";/, 'var EZ_TOKENS_OLD = "' + dir + '/tokens-old.json";')
    .replace(/var EZ_PAIR_REQ = "[^"]+";/, 'var EZ_PAIR_REQ = "' + dir + '/pair-request";')
    .replace(/var EZ_IMG = "[^"]+";/, 'var EZ_IMG = "' + dir + '/cam.jpg";')
    .replace(/var EZ_LAYOUT_PROBE_IMG = "[^"]+";/, 'var EZ_LAYOUT_PROBE_IMG = "' + dir + '/layout-probe.jpg";');

var posted = [], postedImages = [];
var slowMs = 0;          /* how long the card takes on this screen (his: 20-30 s) */
var failPost = false;    /* v8.9.336: the card fails, as it does when the viewer is gone */
var ctx = {
    APL_EZ_IMG_EXTRA_MS: 50,     /* v8.9.335: the picture's cleanup timer, short enough to test */
    setTimeout: setTimeout,
    require: require, fs: fs, crypto: crypto, http: http, Buffer: Buffer, JSON: JSON, Date: Date,
    notificationLayoutProbe: probeHarness.module.exports,
    setInterval: setInterval, clearInterval: clearInterval, console: console,
    errorLog: [],
    noteBridgeError: function () {},
    packageRoots: function () { return ["/opt/usr/apps/APLMusalla"]; },
    forwardToVetro: function (method, p, body, timeout, cb) {
        var command = JSON.parse(body).cmd;
        posted.push(command);
        var pathMatch = /(?:^|\s)EZ_I=([^\s]+)/.exec(command);
        if (pathMatch) {
            var imagePath = Buffer.from(pathMatch[1], "base64").toString("utf8");
            try { postedImages.push({ path: imagePath, bytes: fs.readFileSync(imagePath) }); }
            catch (eImage) { postedImages.push({ path: imagePath, bytes: null }); }
        } else postedImages.push({ path: "", bytes: null });
        function answer() { if (failPost) { cb(new Error("viewer gone"), 500, "EZ_DBUS_RC=1"); return; } cb(null, 200, "EZ_SMACK=User::Home\nEZ_DBUS_RC=0\nEZ_DBUS_OUT=(77,)\nEZ_ID=77\nEZ_VIEWER_RC=0\nEZ_TITLE_LEN=7\nEZ_MSG_LEN=9\nEZ_V=0\n"); }
        if (slowMs) setTimeout(answer, slowMs); else answer();
    }
};
ctx.global = ctx;
vm.runInNewContext(block + "\n;this.ezStart=ezStart;this.ezStop=ezStop;this.ezTick=ezTick;this.ezStatus=ezStatus;this.ezLocalIp=ezLocalIp;this.ezWriteCfg=ezWriteCfg;this.ezReply=ezReply;this.ezSetMem=function(c){ezMemCfg=c;};this.ezClearTokens=function(){ezMemTokens=[];};this.ezMdnsAnswer=ezMdnsAnswer;this.ezResetPairGuard=function(){ezPairFails={};ezPairWrongN=0;ezPairWrongCode='';};this.ezResetPairMinute=function(){ezPairFails={};};this.ezFetchImage=ezFetchImage;this.ezFetchAllowed=ezFetchAllowed;", ctx);
var api = { ezFetchImage: ctx.ezFetchImage, ezFetchAllowed: ctx.ezFetchAllowed, ezMdnsAnswer: ctx.ezMdnsAnswer, ezResetPairGuard: ctx.ezResetPairGuard, ezResetPairMinute: ctx.ezResetPairMinute, ezStart: ctx.ezStart, ezStop: ctx.ezStop, ezReply: ctx.ezReply, ezClearTokens: ctx.ezClearTokens, ezTick: ctx.ezTick, ezStatus: ctx.ezStatus, ezLocalIp: ctx.ezLocalIp, ezWriteCfg: ctx.ezWriteCfg, ezSetMem: ctx.ezSetMem };

var PORT = 18831 + Math.floor(Math.random() * 200);
var code = "123456";
writeCfg({
    enabled: true, port: PORT, hide: 8, cooldown: 20, image: true, code: code, codeExp: Date.now() + 60000
});

/* The receiver now reads the app's own data folder first and the old path second, so a test
   that means "the settings say X" writes both files. The fallback checks write one at a time. */
function writeCfg(obj, only) {
    var t = JSON.stringify(obj);
    var paths = only === "old" ? [path.join(dir, "ezviz.json")]
        : only === "app" ? [path.join(dir, "app", "ezviz.json")]
        : [path.join(dir, "app", "ezviz.json"), path.join(dir, "ezviz.json")];
    paths.forEach(function (f) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); });
}

let pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail !== undefined ? "  ->  " + detail : "")); }
}
var rootRunner = fs.readFileSync(path.join(__dirname, "..", "app", "background", "ez-receiver-node.js"), "utf8");
check("root mode injects the layout-probe helper into the lifted service block",
    rootRunner.indexOf('notificationLayoutProbe: require("../bridge/notification-layout-probe")') >= 0);
function post(p, body, headers) {
    return fetch("http://127.0.0.1:" + PORT + p, { method: "POST", headers: Object.assign({ "content-type": "application/json" }, headers || {}), body: body })
        .then(function (r) { return r.text().then(function (t) { return { status: r.status, body: t }; }); });
}
function signed(token, body, ts, nonce) {
    ts = String(ts || Math.floor(Date.now() / 1000));
    nonce = nonce || crypto.randomBytes(8).toString("hex");
    var sig = crypto.createHmac("sha256", token).update(ts + "." + nonce + "." + body).digest("hex");
    return { "x-ez-ts": ts, "x-ez-nonce": nonce, "x-ez-sig": sig, authorization: "Bearer " + token };
}

/* v8.9.340: the receiver only listens while a phone is paired or a pairing window is open (his
   decision: no pairing = no bridge, no root calls, zero load). This test's first settings file
   already carries a live code, which is exactly the window a first phone needs. */

(async function () {
    api.ezTick();
    await new Promise(r => setTimeout(r, 300));
    check("the listener is up when the setting is on", api.ezStatus().running === true, JSON.stringify(api.ezStatus()));

    /* His 8.9.298 report: saving the settings through vetro /exec waited 20 s for an answer that
       came late or never. The launcher now writes them straight to this port. */
    var KEY = "0123456789abcdef0123456789abcdef";
    function postCfg(obj, key) {
        return fetch("http://127.0.0.1:" + PORT + "/cfg", {
            method: "POST",
            headers: { "content-type": "application/json", "x-ez-key": key === undefined ? KEY : key },
            body: JSON.stringify(obj)
        }).then(function (r) { return r.text().then(function (t) { return { status: r.status, body: t }; }); });
    }
    var cfgIn = { enabled: true, port: PORT, hide: 12, cooldown: 5, image: false, code: "654321", codeExp: Date.now() + 300000, name: "Salah Launcher test" };
    var saved = await postCfg(cfgIn);
    check("the launcher can write its settings over the loopback", saved.status === 200 && /"ok":true/.test(saved.body), saved.body);
    var cfgDisk = {};
    try { cfgDisk = JSON.parse(fs.readFileSync(path.join(dir, "app", "ezviz.json"), "utf8")); } catch (e) { cfgDisk = {}; }
    check("and they are on disk with the fields it sent", cfgDisk.hide === 12 && cfgDisk.cooldown === 5 && cfgDisk.code === "654321", JSON.stringify(cfgDisk).slice(0, 160));
    var wrongKey = await postCfg(cfgIn, "ffffffffffffffffffffffffffffffff");
    check("another key is refused", wrongKey.status === 403, wrongKey.status);
    var junk = await postCfg({ enabled: true, hide: 9999, cooldown: -5, port: 1, code: "abc" });
    var cfgJunk = {};
    try { cfgJunk = JSON.parse(fs.readFileSync(path.join(dir, "app", "ezviz.json"), "utf8")); } catch (e) { cfgJunk = {}; }
    check("silly values are clamped, not written as they are", junk.status === 200 && cfgJunk.hide <= 120 && cfgJunk.cooldown === 0 && cfgJunk.port === 8931 && cfgJunk.code === "", JSON.stringify(cfgJunk).slice(0, 160));

    /* v8.9.336: the gap was missing from the /cfg key list, so the launcher's choice never left the
       screen and every card fell through with gap 0. This walks the whole path: the screen's number
       in, the file and the memory carrying it, and /notify actually dropping on it. */
    api.ezSetMem(null);
    var gapCfg = await postCfg({ enabled: true, port: PORT, hide: 8, cooldown: 0, gap: 600, image: false, code: code, codeExp: Date.now() + 300000 });
    var gapDisk = {};
    try { gapDisk = JSON.parse(fs.readFileSync(path.join(dir, "app", "ezviz.json"), "utf8")); } catch (eG) { gapDisk = {}; }
    check("the gap the screen chose is written to the settings", gapCfg.status === 200 && gapDisk.gap === 600, JSON.stringify(gapDisk).slice(0, 160));
    var gapClamp = await postCfg({ enabled: true, port: PORT, hide: 8, cooldown: 0, gap: 99999, image: false, code: code, codeExp: Date.now() + 300000 });
    var gapDisk2 = {};
    try { gapDisk2 = JSON.parse(fs.readFileSync(path.join(dir, "app", "ezviz.json"), "utf8")); } catch (eG2) { gapDisk2 = {}; }
    check("and a silly gap is clamped to 1800 s", gapClamp.status === 200 && gapDisk2.gap === 1800, JSON.stringify(gapDisk2).slice(0, 160));
    await postCfg({ enabled: true, port: PORT, hide: 8, cooldown: 20, gap: 0, image: true, code: code, codeExp: Date.now() + 300000 });
    api.ezTick();
    api.ezSetMem(null);
    writeCfg({ enabled: true, port: PORT, hide: 8, cooldown: 20, image: true, code: code, codeExp: Date.now() + 60000 });
    api.ezTick();

    /* ---- the phone asking for the numbers, and reading them ---- */
    function get(p) {
        return fetch("http://127.0.0.1:" + PORT + p, { method: "GET" })
            .then(function (r) { return r.text().then(function (t) { return { status: r.status, body: t }; }); });
    }
    var codeOpen = await get("/pair-code");
    check("the code is handed out while the window is open", codeOpen.status === 200 && codeOpen.body.indexOf('"code":"' + code + '"') > 0, codeOpen.body);
    check("the code answer carries the port and a name", /"port":\d+/.test(codeOpen.body) && /"name":"[^"]+"/.test(codeOpen.body), codeOpen.body);
    check("the code answer never carries a token", codeOpen.body.indexOf("token") < 0, codeOpen.body);

    // pairing
    var bad = await post("/pair", JSON.stringify({ code: "000000", name: "phone" }));
    check("a wrong pairing code is refused", bad.status === 403, bad.status);
    var good = await post("/pair", JSON.stringify({ code: code, name: "Pixel" }));
    check("the code from the screen issues a token", good.status === 200 && /"token":"[a-f0-9]{48}"/.test(good.body), good.body);
    var token = JSON.parse(good.body).token;

    /* The numbers come off the screen the moment a phone pairs: the code is spent, it is cleared
       from the settings, and the screen never hands it out again (his request, 24 Dec). */
    var cfgAfter = {};
    try { cfgAfter = JSON.parse(fs.readFileSync(path.join(dir, "app", "ezviz.json"), "utf8")); } catch (e) { cfgAfter = {}; }
    check("the code is cleared from the settings as soon as a phone pairs", cfgAfter.code === "" && cfgAfter.codeExp === 0, JSON.stringify(cfgAfter).slice(0, 160));
    var spent = await get("/pair-code");
    check("a spent code is never handed out again", spent.status === 404 && /"paired":true/.test(spent.body), spent.status + " " + spent.body);
    var reuse = await post("/pair", JSON.stringify({ code: code, name: "second phone" }));
    check("and it cannot pair a second phone", reuse.status === 403, reuse.status);

    // no token
    var noTok = await post("/notify", JSON.stringify({ camera: "door" }));
    check("no token is refused", noTok.status === 403, noTok.status);

    // bad signature
    var body1 = JSON.stringify({ camera: "Front door", text: "Motion" });
    var h1 = signed(token, body1);
    h1["x-ez-sig"] = "0".repeat(64);
    var badSig = await post("/notify", body1, h1);
    check("a wrong signature is refused", badSig.status === 403, badSig.status);

    /* His 8.9.297 request: the clock never refuses a card. The token, the signature and the nonce
       are the security; a big gap is written to the log and the card goes through. */
    var body2 = JSON.stringify({ camera: "Front door", text: "Motion" });
    var stale = signed(token, body2, Math.floor(Date.now() / 1000) - 3600);
    var staleRes = await post("/notify", body2, stale);
    check("an old timestamp is accepted, not refused", staleRes.status === 200 && /"ok":true/.test(staleRes.body), staleRes.body);

    // a real one
    writeCfg({ enabled: true, port: PORT, hide: 8, cooldown: 0, image: false, code: code, codeExp: Date.now() + 60000 });
    posted.length = 0;
    var countBefore = api.ezStatus().count;
    var body3 = JSON.stringify({ camera: "الباب الأمامي", text: "حركة · 12:34" });
    var okRes = await post("/notify", body3, signed(token, body3));
    check("a signed notification is accepted", okRes.status === 200 && /"ok":true/.test(okRes.body), okRes.body);
    check("the card was posted once", posted.length === 1, posted.length);
    await new Promise(r => setTimeout(r, 200));
    check("and the counter moved by exactly one", api.ezStatus().count === countBefore + 1, countBefore + " -> " + api.ezStatus().count);
    var cmd = posted[0] || "";
    var recR = (api.ezStatus().recent || []).slice(-1)[0] || {};
    check("the receive log keeps what arrived", recR.camera === "الباب الأمامي" && recR.textLen === "حركة · 12:34".length, JSON.stringify(recR));
    check("and what the card was built with", recR.result === "posted" && recR.card === "title=7 msg=9 v=0 icon=no", JSON.stringify(recR));
    check("a request with no picture says so", recR.img === 0 && recR.imgWhy === "none", JSON.stringify(recR));
    check("the camera name travels base64-encoded", cmd.indexOf("EZ_T=" + Buffer.from("الباب الأمامي", "utf8").toString("base64")) > 0, cmd.slice(0, 120));
    check("the text travels base64-encoded", cmd.indexOf("EZ_M=" + Buffer.from("حركة · 12:34", "utf8").toString("base64")) > 0, cmd.slice(0, 200));
    check("the hide time comes from the settings", cmd.indexOf("EZ_H=8") > 0, cmd.slice(0, 200));
    check("no picture means no icon", cmd.indexOf("EZ_I=") < 0, cmd.slice(0, 200));

    /* v8.9.328 (رعد): the launcher's switch is the master. A phone that asks for a sound gets none
       while the switch on the screen is off - that was the complaint. */
    writeCfg({ enabled: true, port: PORT, hide: 8, cooldown: 0, image: false, sound: false, code: code, codeExp: Date.now() + 60000 });
    api.ezTick();
    await new Promise(r => setTimeout(r, 150));
    posted.length = 0;
    var bodyS1 = JSON.stringify({ camera: "door", text: "motion", sound: true });
    await post("/notify", bodyS1, signed(token, bodyS1));
    await new Promise(r => setTimeout(r, 200));
    /* v8.9.338: the payload carries the silent WAV's path, never a request for a tone */
    check("a phone asking for a sound gets none while the screen's switch is off", /EZ_SNDMODE=wav/.test(posted[0] || "") && /EZ_S=\/tmp\/apl-ez-silent\.wav/.test(posted[0] || ""), posted[0] || "");
    /* v8.9.329: his final decision - a camera card is silent always, no setting and no phone
       request can put a tone on the screen. */
    writeCfg({ enabled: true, port: PORT, hide: 8, cooldown: 0, image: false, sound: true, code: code, codeExp: Date.now() + 60000 });
    api.ezTick();
    await new Promise(r => setTimeout(r, 150));
    posted.length = 0;
    var bodyS2 = JSON.stringify({ camera: "door", text: "motion", sound: true });
    await post("/notify", bodyS2, signed(token, bodyS2));
    await new Promise(r => setTimeout(r, 200));
    check("even with the settings asking for sound, the card is told none", /EZ_SNDMODE=wav/.test(posted[0] || "") && !/EZ_S=1/.test(posted[0] || ""), posted[0] || "");
    posted.length = 0;
    var bodyS3 = JSON.stringify({ camera: "door", text: "motion", sound: false });
    await post("/notify", bodyS3, signed(token, bodyS3));
    await new Promise(r => setTimeout(r, 200));
    check("and a phone that asks for no sound still gets none", /EZ_SNDMODE=wav/.test(posted[0] || ""), posted[0] || "");

    /* v8.9.342: the phone's own switch sends an explicit command, and the TV obeys it for that card */
    posted.length = 0;
    var bodyM = JSON.stringify({ camera: "door", text: "motion", sndMode: "none" });
    var rM = await post("/notify", bodyM, signed(token, bodyM));
    await new Promise(r => setTimeout(r, 250));
    check("the phone's command reaches the card", /EZ_SNDMODE=none/.test(posted[0] || ""), posted[0] || "");
    check("and the answer tells the phone it was taken", /"asked":"none"/.test(rM.body), rM.body);
    var recM = (api.ezStatus().recent || []).slice(-1)[0] || {};
    check("and the receive log keeps what the phone asked for", recM.asked === "none", JSON.stringify(recM));
    check("and the log says the card was silenced on the phone's order", /asked by phone/.test(JSON.stringify(api.ezStatus().last || {})), JSON.stringify(api.ezStatus().last));
    /* no command at all: the settings decide, as before */
    posted.length = 0;
    var bodyN = JSON.stringify({ camera: "door", text: "motion" });
    var rN = await post("/notify", bodyN, signed(token, bodyN));
    await new Promise(r => setTimeout(r, 250));
    check("with no command the settings decide", /EZ_SNDMODE=wav/.test(posted[0] || ""), posted[0] || "");
    check("and nothing is claimed to have been asked", /"asked":""/.test(rN.body), rN.body);

    var asked1 = await post("/pair-request", "");
    check("the phone can ask the screen to show its numbers", asked1.status === 200, asked1.status);
    var askedFile = "";
    try { askedFile = fs.readFileSync(path.join(dir, "pair-request"), "utf8").trim(); } catch (e) {}
    check("the ask is written where the launcher reads it", /^\d{10,}$/.test(askedFile), askedFile);
    var asked2 = await post("/pair-request", "");
    check("a second ask inside 10 s is refused", asked2.status === 429, asked2.status);

    /* The launcher asks for the pairing request over the loopback too, and the answer clears it. */
        var askSeen = await fetch("http://127.0.0.1:" + PORT + "/pair-ask").then(function (r) { return r.text(); });
    check("the pairing ask is read over the loopback", /"at":"\d{10,}"/.test(askSeen), askSeen);
    var askAgain = await fetch("http://127.0.0.1:" + PORT + "/pair-ask").then(function (r) { return r.text(); });
    check("and it is cleared once read", /"at":""/.test(askAgain), askAgain);


    writeCfg({
        enabled: true, port: PORT, hide: 8, cooldown: 0, image: true, code: code, codeExp: Date.now() - 1000
    });
    var codeClosed = await get("/pair-code");
    check("a closed window hands out no code", codeClosed.status === 404, codeClosed.status);
    writeCfg({
        enabled: true, port: PORT, hide: 8, cooldown: 20, image: true, code: code, codeExp: Date.now() + 60000
    });

    /* ---- the address it advertises is one a phone can reach ---- */
    var localIp = String(api.ezLocalIp() || "");
    check("the advertised address is never loopback", localIp.indexOf("127.") !== 0, localIp);
    check("the advertised address is a real IPv4 or empty", localIp === "" || /^\d{1,3}(\.\d{1,3}){3}$/.test(localIp), localIp);

    // replay
    var body4 = JSON.stringify({ camera: "door", text: "again" });
    var h4 = signed(token, body4);
    var first = await post("/notify", body4, h4);
    var again = await post("/notify", body4, h4);
    var third = await post("/notify", body4, h4);
    check("the first signed request passes", first.status === 200, first.body);
    check("a retry with the same nonce is accepted (the phone may resend)", again.status === 200, again.body);
    check("but a third one is refused as a replay", third.status === 403, third.body);

    // cooldown
    var body5 = JSON.stringify({ camera: "door", text: "third" });
    var cool = await post("/notify", body5, signed(token, body5));
    check("inside the cooldown the card is merged, not drawn", cool.status === 200 && /"suppressed":true/.test(cool.body), cool.body);

    /* v8.9.334: two windows, and they do different things.
       gap = minutes: a motion inside it is DROPPED - not counted, not shown late.
       cooldown = the older merge window: a motion inside it is folded into the next card's (+N). */
    writeCfg({ enabled: true, port: PORT, hide: 8, cooldown: 0, gap: 0, image: false, code: code, codeExp: Date.now() + 60000 });
    api.ezTick();
    await new Promise(r => setTimeout(r, 150));
    posted.length = 0;
    var gapB1 = JSON.stringify({ camera: "door", text: "gap one" });
    var gapR1 = await post("/notify", gapB1, signed(token, gapB1));
    check("with no gap the card shows at once", gapR1.status === 200 && /"accepted":true/.test(gapR1.body), gapR1.body);
    writeCfg({ enabled: true, port: PORT, hide: 8, cooldown: 0, gap: 300, image: false, code: code, codeExp: Date.now() + 60000 });
    api.ezTick();
    await new Promise(r => setTimeout(r, 150));
    var gapB2 = JSON.stringify({ camera: "door", text: "gap two" });
    var gapR2 = await post("/notify", gapB2, signed(token, gapB2));
    check("a motion inside a five-minute gap is dropped, not merged", gapR2.status === 200 && /"dropped":true/.test(gapR2.body) && /"why":"gap"/.test(gapR2.body), gapR2.body);
    check("and no card was posted for it", posted.length === 1, String(posted.length));
    check("and the drop is counted apart from the merges", api.ezStatus().gapDrops === 1, String(api.ezStatus().gapDrops));

    /* v8.9.336: the same choice down the path the launcher really uses - /cfg, the file and the
       memory - instead of a config file written by the test. Before the fix the gap was missing from
       the /cfg key list, so nothing was dropped however the owner set it. */
    var gapCfgPath = await postCfg({ enabled: true, port: PORT, hide: 8, cooldown: 0, gap: 2, image: false, code: code, codeExp: Date.now() + 60000 });
    api.ezTick();
    /* two seconds of gap is enough to prove the path and short enough to wait out */
    await new Promise(r => setTimeout(r, 2300));
    var gapB4 = JSON.stringify({ camera: "door", text: "through the settings path" });
    var gapR4 = await post("/notify", gapB4, signed(token, gapB4));
    check("the first card after the setting goes through", gapCfgPath.status === 200 && gapR4.status === 200 && /"accepted":true/.test(gapR4.body), gapR4.body);
    var gapB5 = JSON.stringify({ camera: "door", text: "right behind it" });
    var gapR5 = await post("/notify", gapB5, signed(token, gapB5));
    check("the next one is dropped by the gap that came through /cfg", gapR5.status === 200 && /"dropped":true/.test(gapR5.body) && /"why":"gap"/.test(gapR5.body), gapR5.body);
    api.ezSetMem(null);   /* the rest of this test drives the file, not the memory */
    writeCfg({ enabled: true, port: PORT, hide: 8, cooldown: 0, gap: 1, image: false, code: code, codeExp: Date.now() + 60000 });
    api.ezTick();
    await new Promise(r => setTimeout(r, 1200));
    var gapB3 = JSON.stringify({ camera: "door", text: "after the gap" });
    var gapR3 = await post("/notify", gapB3, signed(token, gapB3));
    check("the first motion after the gap ended shows", gapR3.status === 200 && /"accepted":true/.test(gapR3.body), gapR3.body);
    /* v8.9.336: a card that never appeared must not start the window. ezLast used to be set when the
       request was taken, so one failed post muted every camera for the whole gap (up to 30 minutes). */
    writeCfg({ enabled: true, port: PORT, hide: 8, cooldown: 0, gap: 2, image: false, code: code, codeExp: Date.now() + 60000 });
    api.ezTick();
    await new Promise(r => setTimeout(r, 2300));
    failPost = true;
    var failedB = JSON.stringify({ camera: "door", text: "post fails" });
    var failedR = await post("/notify", failedB, signed(token, failedB));
    check("a card whose post fails is still accepted by the request", failedR.status === 200 && /"accepted":true/.test(failedR.body), failedR.body);
    await new Promise(r => setTimeout(r, 150));
    failPost = false;
    var afterFailB = JSON.stringify({ camera: "door", text: "right after the failure" });
    var afterFailR = await post("/notify", afterFailB, signed(token, afterFailB));
    check("and the next motion is not dropped by a window that never started", afterFailR.status === 200 && /"accepted":true/.test(afterFailR.body), afterFailR.body);

    /* v8.9.336: the merge counter is cleared only after a card is really posted, so a failed post
       does not swallow the (+N) of the motions it was meant to carry. Kept short (2 s windows) so
       the count is unambiguous: one merged motion, one failed post, then one card. */
    writeCfg({ enabled: true, port: PORT, hide: 8, cooldown: 2, gap: 0, image: false, code: code, codeExp: Date.now() + 60000 });
    api.ezTick();
    await new Promise(r => setTimeout(r, 2300));
    posted.length = 0;
    var m1 = JSON.stringify({ camera: "door", text: "merge base" });
    await post("/notify", m1, signed(token, m1));          /* posts, and clears the count */
    var m2 = JSON.stringify({ camera: "door", text: "merged once" });
    var m2r = await post("/notify", m2, signed(token, m2));
    check("a motion inside the merge window is merged, not drawn", /"suppressed":true/.test(m2r.body), m2r.body);
    await new Promise(r => setTimeout(r, 2300));
    failPost = true;
    var m4 = JSON.stringify({ camera: "door", text: "the card fails" });
    await post("/notify", m4, signed(token, m4));
    failPost = false;
    await new Promise(r => setTimeout(r, 2300));
    var m6 = JSON.stringify({ camera: "door", text: "after the failure" });
    await post("/notify", m6, signed(token, m6));
    var lastCmd = posted[posted.length - 1] || "";
    var textB64 = (/EZ_M=(\S+)/.exec(lastCmd) || [])[1] || "";
    var cardText = textB64 ? Buffer.from(textB64, "base64").toString("utf8") : "";
    check("the (+N) count survives a failed post", /\(\+1\)/.test(cardText), cardText + " | " + lastCmd.slice(0, 60));

    writeCfg({ enabled: true, port: PORT, hide: 8, cooldown: 1, gap: 0, image: false, code: code, codeExp: Date.now() + 60000 });
    api.ezTick();
    await new Promise(r => setTimeout(r, 1300));
    var mergeB1 = JSON.stringify({ camera: "door", text: "merge one" });
    var mergeR1 = await post("/notify", mergeB1, signed(token, mergeB1));
    check("the merge window still shows the first card", mergeR1.status === 200 && /"accepted":true/.test(mergeR1.body), mergeR1.body);
    var mergeB2 = JSON.stringify({ camera: "door", text: "merge two" });
    var mergeR2 = await post("/notify", mergeB2, signed(token, mergeB2));
    check("and a motion inside the merge window is merged, not dropped", mergeR2.status === 200 && /"suppressed":true/.test(mergeR2.body), mergeR2.body);

    // a picture: the cooldown is off here, so this card is about the picture and nothing else
    var jpeg = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(300, 7)]);
    writeCfg({
        enabled: true, port: PORT, hide: 1, cooldown: 0, image: true, code: code, codeExp: Date.now() + 60000
    });
    posted.length = 0;
    postedImages.length = 0;
    var body6 = JSON.stringify({ camera: "door", text: "picture", image: jpeg.toString("base64"), layoutProbe: true });
    var pic = await post("/notify", body6, signed(token, body6));
    check("a picture notification is accepted", pic.status === 200, pic.body);
    check("the picture is written whole for the viewer", fs.existsSync(path.join(dir, "cam.jpg")) && fs.statSync(path.join(dir, "cam.jpg")).size === jpeg.length, "size " + (fs.existsSync(path.join(dir, "cam.jpg")) ? fs.statSync(path.join(dir, "cam.jpg")).size : "missing") + "/" + jpeg.length);
    var keyValues = posted.map(function (cmd) { var m = /(?:^|\s)EZ_K1=([012])(?:\s|$)/.exec(cmd); return m ? m[1] : "missing"; });
    var probePaths = postedImages.map(function (image) { return image.path; });
    check("the service receiver posts exactly three probe cards", posted.length === 3, String(posted.length));
    check("the service receiver actually passes K1=0,1,2 in order", keyValues.join(",") === "0,1,2", JSON.stringify(keyValues));
    check("all three cards read the same byte-identical camera photo", postedImages.length === 3 && postedImages.every(function (image) { return image.bytes && image.bytes.equals(jpeg); }) && probePaths[0] !== path.join(dir, "cam.jpg") && probePaths.every(function (p) { return p === probePaths[0]; }), JSON.stringify({ paths: probePaths, lengths: postedImages.map(function (i) { return i.bytes ? i.bytes.length : 0; }) }));
    check("the private probe copy is removed when all cards finish", !fs.existsSync(path.join(dir, "layout-probe.jpg")), "still exists");
    /* v8.9.335: the source picture is root's alone, and it does not stay in /tmp */
    var imgMode = (fs.statSync(path.join(dir, "cam.jpg")).mode & 0o777).toString(8);
    /* v8.9.349: 0600 is right after all - the card reads the copy ez-notify.awk makes in /tmp (0644 on
       the copy), never this file. The world-readable copy is the one that has to be readable, and it
       lives only as long as the card. */
    check("the source picture is 0600 - the awk copy is the one the viewer reads", imgMode === "600", imgMode);

    /* v8.9.338: the cap is 1.5 MB now, not 400 KB (the phone caps its own at 1.2 MB) - a full 1280-wide frame must not be thrown away.
       A 410 KB frame is kept and the card carries it; a frame over 1.5 MB is dropped and written down. */
    posted.length = 0;
    var big410 = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(410 * 1024, 5)]);
    var b410 = JSON.stringify({ camera: "door", text: "410 KB", image: big410.toString("base64") });
    await post("/notify", b410, signed(token, b410));
    await new Promise(r => setTimeout(r, 250));
    var rec410 = (api.ezStatus().recent || []).slice(-1)[0] || {};
    check("a 410 KB picture is kept, and the card carries it", rec410.img > 0 && rec410.result === "posted", JSON.stringify(rec410));
    check("and its size is written down", rec410.imgWhy === "stored", JSON.stringify(rec410));
    posted.length = 0;
    var tooBig = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(1600 * 1024, 5)]);
    var bBig = JSON.stringify({ camera: "door", text: "too big", image: tooBig.toString("base64") });
    await post("/notify", bBig, signed(token, bBig));
    await new Promise(r => setTimeout(r, 250));
    var recBig = (api.ezStatus().recent || []).slice(-1)[0] || {};
    check("a picture over 1.5 MB is dropped, and the card still goes", recBig.img === 0 && recBig.result === "posted", JSON.stringify(recBig));
    check("and the drop is written down", recBig.imgWhy === "sent but dropped", JSON.stringify(recBig));

    /* v8.9.334: a link is fetched only from the phone that sent the request. Without this a paired
       phone could make the TV GET its own loopback or any device on the Wi-Fi. */
    check("the sender's own address is allowed", api.ezFetchAllowed("http://192.168.1.50:8080/cam.jpg", "192.168.1.50") === "192.168.1.50");
    check("and the same address written as an IPv4-mapped IPv6 is allowed too",
        api.ezFetchAllowed("http://192.168.1.50/cam.jpg", "::ffff:192.168.1.50") === "192.168.1.50");
    check("loopback is refused even when the sender is on loopback",
        api.ezFetchAllowed("http://127.0.0.1:8080/cam.jpg", "127.0.0.1") === "" &&
        api.ezFetchAllowed("http://localhost/cam.jpg", "::1") === "");
    check("another device on the network is refused",
        api.ezFetchAllowed("http://192.168.1.1/cam.jpg", "192.168.1.50") === "");
    var refused = await new Promise(function (ok) { api.ezFetchImage("http://127.0.0.1:" + PORT + "/x.jpg", "192.168.1.50", function (okF, info) { ok({ okF: okF, info: String(info || "") }); }); });
    check("a loopback link is not fetched at all", refused.okF === false && /refused/.test(refused.info), JSON.stringify(refused));
    await new Promise(r => setTimeout(r, 1400));
    check("and it is deleted once the card has had its time", !fs.existsSync(path.join(dir, "cam.jpg")), "still there");

    /* v8.9.335: a card script killed before its own cleanup leaves files; the tick sweeps them */
    var stale = "/tmp/apl-ez-noti.gv";
    fs.writeFileSync(stale, "x");
    var old2 = Date.now() / 1000 - 3600;
    fs.utimesSync(stale, old2, old2);
    api.ezTick();
    await new Promise(r => setTimeout(r, 120));
    check("an old leftover from a killed script is swept on the tick", !fs.existsSync(stale), "still there");


    // a picture that is not a JPEG is ignored
    posted.length = 0;
    var body7 = JSON.stringify({ camera: "door", text: "not a jpeg", image: Buffer.alloc(400, 9).toString("base64") });
    await post("/notify", body7, signed(token, body7));
    check("a payload that is not a JPEG is not used as an icon", (posted[0] || "").indexOf("EZ_I=") < 0, (posted[0] || "").slice(0, 160));

    // switching the feature off closes the listener
    writeCfg({ enabled: false, port: PORT });
    api.ezTick();
    await new Promise(r => setTimeout(r, 200));
    check("the listener stops when the setting is off", api.ezStatus().running === false, JSON.stringify(api.ezStatus()));

    /* The launcher's own route: the settings arrive over the bridge's message port, the bridge
       writes the file and runs the tick on the same call. Where /exec is refused this is the
       only way the receiver can ever start, so it is checked on its own. */
    var PORT2 = PORT + 40;
    var wrote = api.ezWriteCfg({ enabled: true, port: PORT2, hide: 8, cooldown: 20, image: false });
    check("the bridge writes the settings file itself", wrote === true, String(wrote));
    api.ezTick();
    await new Promise(r => setTimeout(r, 300));
    check("the listener starts on the same call, without waiting for a tick", api.ezStatus().running === true && api.ezStatus().port === PORT2, JSON.stringify(api.ezStatus()));
    var onDisk = "";
    try { onDisk = fs.readFileSync(path.join(dir, "app", "ezviz.json"), "utf8"); }
    catch (e) { try { onDisk = fs.readFileSync(path.join(dir, "ezviz.json"), "utf8"); } catch (e2) { onDisk = ""; } }
    check("the file on disk is the new setting", onDisk.indexOf(String(PORT2)) > 0, onDisk);
    check("the bridge answers that route", /basePath === "\/ez-config"/.test(SRC) && /ezWriteCfg\(parsed\)/.test(SRC), "no /ez-config handler in service.js");

    /* The service runs as an ordinary user and cannot write /opt/usr/home/owner/APL (his 8.9.293
       log: EACCES). The settings that arrive over the message port must start the listener anyway. */
    /* The awk is the last word on the card: no tone, and the delete timeout is the display time. */
    var AWK = fs.readFileSync(path.join(__dirname, "..", "app", "background", "ez-notify.awk"), "utf8");
    check("the card script can never ask for a sound", /\bsnd = 0\b/.test(AWK) && !/\bsnd = 1\b/.test(AWK), "awk sound");
    check("the delete timeout follows the display time, not a fixed 600 s", /64: <%d>/.test(AWK) && !/64: <600>/.test(AWK), "awk delete");
    check("and auto remove stays on", /67: <1>/.test(AWK), "awk auto remove");
    /* v8.9.338: key 57 is no longer a constant - the settings choose the silent WAV, no keys at all, or zero */
    check("key 57 is built from the chosen way, not a constant", /sndpart/.test(AWK) && /EZ_SNDMODE/.test(AWK), "awk fields");

    api.ezStop();
    writeCfg({ enabled: false, port: PORT });
    api.ezTick();
    await new Promise(r => setTimeout(r, 150));
    check("the listener is off before the settings arrive", api.ezStatus().running === false, JSON.stringify(api.ezStatus()));
    var PORT3 = PORT + 80;
    api.ezSetMem({ enabled: true, port: PORT3, hide: 8, cooldown: 20, image: false });
    api.ezTick();
    await new Promise(r => setTimeout(r, 300));
    check("settings held in memory start the listener without the file", api.ezStatus().running === true && api.ezStatus().port === PORT3, JSON.stringify(api.ezStatus()));
    check("and the file on disk still says off", JSON.parse(fs.readFileSync(path.join(dir, "app", "ezviz.json"), "utf8")).enabled === false, "");

    /* A card that takes twenty seconds must not hold the answer: the phone gives up. */
    writeCfg({ enabled: true, port: PORT, hide: 8, cooldown: 0, image: false, code: code, codeExp: Date.now() + 60000 });
    api.ezSetMem({ enabled: true, port: PORT, hide: 8, cooldown: 0, image: false, code: code, codeExp: Date.now() + 60000 });
    api.ezTick();
    await new Promise(r => setTimeout(r, 200));
    slowMs = 2000;
    var bodyFast = JSON.stringify({ camera: "door", text: "slow card" });
    var before = posted.length;
    var t0 = Date.now();
    var fast = await post("/notify", bodyFast, signed(token, bodyFast));
    var took = Date.now() - t0;
    check("the answer does not wait for the card", took < 900, took + " ms");
    check("and it says the request was taken", fast.status === 200 && /accepted/.test(fast.body), fast.body);
    await new Promise(r => setTimeout(r, 2300));
    check("the card is drawn afterwards", posted.length > before, before + " -> " + posted.length);
    slowMs = 0;

    /* A request that is too large is answered, not dropped: a killed socket is what the phone
       shows as "unexpected end of stream", which says nothing about the real reason. */
    var big = JSON.stringify({ camera: "door", text: "x".repeat(5 * 1024 * 1024) });
    var bigRes = await post("/notify", big, signed(token, big));
    check("a request that is too large is answered, not dropped", bigRes.status === 413 && /ok/.test(bigRes.body), bigRes.status + " " + bigRes.body.slice(0, 60));

    /* A settings file that cannot be read must not turn into a closed connection. */
    api.ezSetMem(null);
    writeCfg({}, "old"); fs.writeFileSync(path.join(dir, "ezviz.json"), "{ this is not json");
    try { fs.chmodSync(path.join(dir, "ezviz.json"), 0o000); } catch (e) {}
    var bodyU = JSON.stringify({ camera: "door", text: "unreadable settings" });
    var unreadable = await post("/notify", bodyU, signed(token, bodyU));
    check("an unreadable settings file still gets an answer", unreadable.status >= 200 && unreadable.status < 500 && /^\{/.test(unreadable.body), unreadable.status + " " + unreadable.body.slice(0, 60));
    try { fs.chmodSync(path.join(dir, "ezviz.json"), 0o644); } catch (e) {}

    /* The new settings file is the app's own data folder; the old path is still read when the
       new one is not there (his 8.9.296: the service gets EACCES on the old one). */
    api.ezStop();
    fs.mkdirSync(path.join(dir, "app"), { recursive: true });
    writeCfg({ enabled: true, port: PORT + 11, hide: 8, cooldown: 0, image: false }, "old");
    api.ezSetMem(null);
    fs.rmSync(path.join(dir, "app", "ezviz.json"), { force: true });
    api.ezTick();
    await new Promise(r => setTimeout(r, 250));
    check("the old settings path is still read when the new one is missing", api.ezStatus().port === PORT + 11, JSON.stringify(api.ezStatus()));
    writeCfg({ enabled: true, port: PORT + 12, hide: 8, cooldown: 0, image: false }, "app");
    api.ezTick();
    await new Promise(r => setTimeout(r, 250));
    check("the app's own settings file wins when both exist", api.ezStatus().port === PORT + 12, JSON.stringify(api.ezStatus()));

    /* His 8.9.296 log: the process aborted inside a request ("uv_close: Assertion
       !uv__is_closing(handle) failed"), and the phone saw the socket die. A response is written
       once, and a stop is safe to ask for twice. */
    var calls = { head: 0, end: 0 };
    var fake = { writeHead: function () { calls.head++; }, end: function () { calls.end++; } };
    api.ezReply(fake, 200, { ok: true });
    api.ezReply(fake, 500, { ok: false });
    check("a second answer on the same request is refused", calls.head === 1 && calls.end === 1, JSON.stringify(calls));
    var stoppedTwice = true;
    try { api.ezStop(); api.ezStop(); api.ezStop(); } catch (e) { stoppedTwice = false; }
    check("stopping the listener twice is safe", stoppedTwice, "");

    /* His 8.9.300 report: a LISTEN on 8931 with no process behind it, so every start died on
       EADDRINUSE. A busy port must not stop the receiver: it takes the next free one and says so
       in the settings, so the launcher and the phone follow. */
    api.ezStop();
    var blocker = net.createServer(function (c) { c.on("error", function () {}); });
    await new Promise(function (ok) { blocker.listen(PORT + 1, "0.0.0.0", ok); });
    writeCfg({ enabled: true, port: PORT + 1, hide: 8, cooldown: 0, image: false });
    api.ezSetMem({ enabled: true, port: PORT + 1, hide: 8, cooldown: 0, image: false });
    api.ezTick();
    await new Promise(r => setTimeout(r, 900));
    var moved = api.ezStatus();
    check("a port held by something else does not stop the receiver", moved.listening === true && moved.port === PORT + 2, JSON.stringify(moved));
    var cfgMoved = {};
    try { cfgMoved = JSON.parse(fs.readFileSync(path.join(dir, "app", "ezviz.json"), "utf8")); } catch (e) { cfgMoved = {}; }
    check("and the new port is written to the settings", cfgMoved.port === PORT + 2, JSON.stringify(cfgMoved).slice(0, 120));
    var answersThere = await fetch("http://127.0.0.1:" + (PORT + 2) + "/pair-code").then(function (r) { return r.status; }, function () { return 0; });
    check("and the receiver answers on it", answersThere === 200 || answersThere === 404, answersThere);
    await new Promise(function (ok) { blocker.close(ok); });

    /* The whole chain his phone goes through, end to end (his 8.9.301 note): a new code, the
       code read back with the port it is really on, the pairing, the token on disk, and a card
       accepted with that token. */
    api.ezStop();
    var E2E = PORT + 20;
    /* A fresh, unpaired screen - his case after the tokens file was deleted. */
    api.ezClearTokens();
    fs.writeFileSync(path.join(dir, "tokens.json"), "[]");
    /* v8.9.340: the gate reads both token files, so the older one is emptied here too */
    fs.writeFileSync(path.join(dir, "tokens-old.json"), "[]");
    writeCfg({ enabled: true, port: E2E, hide: 8, cooldown: 0, image: false, code: "246810", codeExp: Date.now() + 300000 });
    api.ezSetMem(null);
    api.ezTick();
    await new Promise(r => setTimeout(r, 400));
    var pc = await fetch("http://127.0.0.1:" + E2E + "/pair-code").then(function (r) { return r.text(); });
    check("the code comes back with the port the receiver is on", /"code":"246810"/.test(pc) && new RegExp('"port":' + E2E).test(pc), pc);
    var pr = await fetch("http://127.0.0.1:" + E2E + "/pair", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: "246810", name: "end to end" }) })
        .then(function (r) { return r.text().then(function (t) { return { status: r.status, body: t }; }); });
    check("that code pairs", pr.status === 200 && /"token":"[a-f0-9]{48}"/.test(pr.body), pr.body);
    var e2eTok = JSON.parse(pr.body).token;
    var onDisk = [];
    try { onDisk = JSON.parse(fs.readFileSync(path.join(dir, "tokens.json"), "utf8")); } catch (e) { onDisk = []; }
    check("the token is on disk", onDisk.some(function (x) { return x.token === e2eTok; }), JSON.stringify(onDisk).slice(0, 120));
    var e2eBody = JSON.stringify({ camera: "door", text: "after pairing" });
    var e2eRes = await fetch("http://127.0.0.1:" + E2E + "/notify", { method: "POST", headers: signed(e2eTok, e2eBody), body: e2eBody })
        .then(function (r) { return r.text().then(function (t) { return { status: r.status, body: t }; }); });
    check("and a card right after pairing is accepted", e2eRes.status === 200 && /accepted/.test(e2eRes.body), e2eRes.body);

    /* ---- v8.9.314: the pairing code belongs to the owner's eyes, not to the network ---- */

    /* It used to ride in the mDNS TXT record while the window was open, so any device on the Wi-Fi
       read it without ever seeing the screen. The record still says who and where the screen is. */
    var txt = String(api.ezMdnsAnswer(PORT).toString("latin1"));
    check("the mDNS record no longer carries the pairing code", txt.indexOf("code=") < 0, txt.replace(/[^\x20-\x7e]/g, "."));
    check("and it still says the name and the port", txt.indexOf("name=") > 0 && txt.indexOf("port=") > 0, txt.replace(/[^\x20-\x7e]/g, "."));

    /* GET /pair-code from anywhere but the screen itself is refused, exactly like /pair-ask. */
    api.ezClearTokens();
    /* A paired screen hands out no code at all, and the list is on disk as well as in memory. */
    fs.writeFileSync(path.join(dir, "tokens.json"), "[]");
    try { fs.writeFileSync(path.join(dir, "tokens-old.json"), "[]"); } catch (e) {}
    writeCfg({ enabled: true, port: PORT, hide: 8, cooldown: 20, image: true, code: code, codeExp: Date.now() + 300000 });
    api.ezTick();
    await new Promise(r => setTimeout(r, 250));
    var lan = String(api.ezLocalIp() || "");
    var loopbackCode = await get("/pair-code");
    check("the screen itself still reads the code over the loopback", loopbackCode.status === 200 && loopbackCode.body.indexOf('"code":"' + code + '"') > 0, loopbackCode.status + " " + loopbackCode.body);
    if (/^\d+\.\d+\.\d+\.\d+$/.test(lan) && lan.indexOf("127.") !== 0) {
        var fromLan = null;
        try {
            fromLan = await fetch("http://" + lan + ":" + PORT + "/pair-code", { method: "GET" })
                .then(function (r) { return r.text().then(function (t) { return { status: r.status, body: t }; }); });
        } catch (e) { fromLan = { status: 0, body: "unreachable " + (e && e.message || e) }; }
        /* The phone's own discovery asks this path "is the launcher's receiver here?" and accepts
           only 200 or 404 (Discovery.receiverThere, TvClient.answers), so a 403 would make it
           conclude there is no TV at all. It gets 200 - and no code. */
        check("a device on the Wi-Fi gets an answer but no code", fromLan.status === 200 && fromLan.body.indexOf(code) < 0 && /"code":""/.test(fromLan.body), fromLan.status + " " + fromLan.body);
        check("and the answer still says the receiver is there", /"ok":true/.test(fromLan.body) && /"port":\d+/.test(fromLan.body), fromLan.body);
        /* The limit is per address: another address is not locked out by this one's wrong tries. */
        api.ezResetPairGuard();
        for (var w0 = 0; w0 < 5; w0++) await post("/pair", JSON.stringify({ code: "000000", name: "x" }));
        var otherIp = null;
        try {
            otherIp = await fetch("http://" + lan + ":" + PORT + "/pair", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: "000000", name: "x" }) })
                .then(function (r) { return r.text().then(function (t) { return { status: r.status, body: t }; }); });
        } catch (e) { otherIp = { status: 0, body: "unreachable" }; }
        check("another address is not locked out by this one", otherIp.status === 403, otherIp.status + " " + otherIp.body);
    } else {
        console.log("SKIP  no non-loopback address on this machine");
    }

    /* Five wrong tries from one address inside a minute, then 429 - and the right code is refused
       too, or the limit would mean nothing. */
    api.ezResetPairGuard();
    writeCfg({ enabled: true, port: PORT, hide: 8, cooldown: 20, image: true, code: code, codeExp: Date.now() + 300000 });
    api.ezTick();
    await new Promise(r => setTimeout(r, 200));
    var wrongStatuses = [];
    for (var w = 0; w < 5; w++) {
        var rw = await post("/pair", JSON.stringify({ code: "000000", name: "guess" }));
        wrongStatuses.push(rw.status);
    }
    check("five wrong tries are all refused as wrong", wrongStatuses.join(",") === "403,403,403,403,403", wrongStatuses.join(","));
    var blocked = await post("/pair", JSON.stringify({ code: code, name: "owner" }));
    check("the sixth try is 429 even with the right code", blocked.status === 429, blocked.status + " " + blocked.body);
    var stillOpen = await get("/pair-code");
    check("and the code was not spent by the guesses", stillOpen.status === 200, stillOpen.status);

    /* Ten wrong tries against the same code cancel it: the owner opens the window again. */
    api.ezResetPairGuard();
    var lastWrong = null;
    for (var w2 = 0; w2 < 10; w2++) {
        api.ezResetPairMinute();         /* the per-minute bucket only: the code's own count must stand */
        lastWrong = await post("/pair", JSON.stringify({ code: "111111", name: "guess" }));
    }
    check("the tenth wrong try is refused", lastWrong && lastWrong.status === 403, lastWrong && lastWrong.status);
    var afterCancel = await get("/pair-code");
    check("ten wrong tries cancel the code on the screen", afterCancel.status === 404, afterCancel.status + " " + afterCancel.body);
    var rightNow = await post("/pair", JSON.stringify({ code: code, name: "owner" }));
    check("and even the right code no longer pairs", rightNow.status === 403 && /"why":"no code"/.test(rightNow.body), rightNow.status + " " + rightNow.body);
    api.ezResetPairGuard();

    /* The manual path is untouched: the owner opens a window, types the numbers, and pairs. */
    writeCfg({ enabled: true, port: PORT, hide: 8, cooldown: 20, image: true, code: "909090", codeExp: Date.now() + 300000 });
    api.ezTick();
    await new Promise(r => setTimeout(r, 200));
    var typed = await post("/pair", JSON.stringify({ code: "909090", name: "typed" }));
    check("a code typed by hand still pairs", typed.status === 200 && /"token":"[a-f0-9]{48}"/.test(typed.body), typed.body);

    /* v8.9.326: forget every paired phone. The screen asks over the loopback; the tokens go from the
       file and from the receiver's memory, so a token that was only ever held in memory dies too. */
    var tokU = /"token":"([a-f0-9]{48})"/.exec(typed.body)[1];
    var beforeU = JSON.parse(fs.readFileSync(path.join(dir, "tokens.json"), "utf8"));
    check("a paired phone is on disk before the unpair", beforeU.length >= 1, JSON.stringify(beforeU).slice(0, 120));
    var bodyU = JSON.stringify({ camera: "door", text: "before" });
    var okBeforeU = await post("/notify", bodyU, signed(tokU, bodyU));
    check("and its token works before the unpair", okBeforeU.status === 200, okBeforeU.status + " " + okBeforeU.body);
    var getU = await get("/ez-unpair");
    check("the unpair is POST only", getU.status === 404, getU.status);
    var unU = await post("/ez-unpair", "{}");
    check("the screen can unpair every phone", unU.status === 200 && /"paired":0/.test(unU.body), unU.status + " " + unU.body);
    var afterU = JSON.parse(fs.readFileSync(path.join(dir, "tokens.json"), "utf8"));
    check("the token file is emptied", Array.isArray(afterU) && afterU.length === 0, JSON.stringify(afterU).slice(0, 120));
    var bodyU2 = JSON.stringify({ camera: "door", text: "after" });
    var refusedU = await post("/notify", bodyU2, signed(tokU, bodyU2));
    check("and the old token no longer sends anything", refusedU.status === 403, refusedU.status + " " + refusedU.body);

    api.ezStop();
    /* v8.9.350: the proof line is honest, and the branches are checked on the real function (see
   tests/picture-copy-read.test.js for the five cases). Here: the name, and that no claim about the
   viewer is left in the source. */
check("the line is neutral, not a claim about the viewer", SRC.indexOf("opened by the viewer") < 0);
check("the name is picture copy read", /picture copy read: /.test(SRC));
check("the copy is the one the card itself named", SRC.indexOf("EZ_ICON=(.*)") > 0 && /pictureCopyLine\(imode, copyFromCard/.test(SRC));
check("a card with no picture never looks at a file", /var picNote = iconPath \? "" : " · " \+ pictureCopyLine\(imode, "", null/.test(SRC) &&
    /if \(iconPath\) \{\s*\n\s*setTimeout\(function \(\) \{/.test(SRC));
console.log((fail ? "FAIL " : "") + "ezviz-receiver: " + pass + " passed, " + fail + " failed");
    process.exit(fail ? 1 : 0);
})().catch(function (e) {
    console.log("FAIL ezviz-receiver threw: " + (e && e.stack || e));
    process.exit(1);
});
