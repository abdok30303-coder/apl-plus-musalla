/* Desktop end-to-end test of the phone client against the launcher's real receiver.
   The receiver block is lifted out of app/bridge/service.js exactly as
   tests/ezviz-receiver.test.js does; the client is the real TvClient.java compiled
   for the desktop, and the gate is the real Filter.java. Nothing here is a stand-in
   for the code that ships. */
"use strict";
var assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm"), crypto = require("crypto");
var http = require("http"), cp = require("child_process");

var SRC = fs.readFileSync("/workspace/apl/app/bridge/service.js", "utf8");
var start = SRC.indexOf("/* ============================================================================\n   EZVIZ camera alerts");
var end = SRC.indexOf("module.exports.onStart = function () {");
assert.ok(start > 0 && end > start, "the EZVIZ block is where the test expects it");
var dir = fs.mkdtempSync(path.join(os.tmpdir(), "ezrecv-host-"));
var block = SRC.slice(start, end)
    .replace('var EZ_CFG = "/opt/usr/home/owner/APL/ezviz.json";', 'var EZ_CFG = "' + dir + '/ezviz.json";')
    .replace('var EZ_TOKENS = "/opt/usr/apps/APLMusalla/data/ezviz-tokens.json";', 'var EZ_TOKENS = "' + dir + '/tokens.json";')
    .replace('var EZ_IMG = "/tmp/apl-ez-cam.jpg";', 'var EZ_IMG = "' + dir + '/cam.jpg";');

var posted = [];
var ctx = {
    require: require, fs: fs, crypto: crypto, http: http, Buffer: Buffer, JSON: JSON, Date: Date,
    setInterval: setInterval, clearInterval: clearInterval, console: console,
    errorLog: [], noteBridgeError: function () {},
    packageRoots: function () { return ["/opt/usr/apps/APLMusalla"]; },
    forwardToVetro: function (m, p, body, timeout, cb) {
        posted.push(JSON.parse(body).cmd);
        cb(null, 200, "EZ_SMACK=_\nEZ_DBUS_RC=0\nEZ_ID=" + (70 + posted.length) + "\n");
    }
};
ctx.global = ctx;
vm.runInNewContext(block + "\n;this.ezTick=ezTick;this.ezStatus=ezStatus;", ctx);

var PORT = 19331 + Math.floor(Math.random() * 200);
var CODE = "482913";
fs.writeFileSync(path.join(dir, "ezviz.json"), JSON.stringify({
    enabled: true, port: PORT, hide: 8, cooldown: 0, image: true, code: CODE, codeExp: Date.now() + 120000
}));

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail !== undefined ? "  ->  " + detail : "")); }
}
function runJava(main, args) {
    return new Promise(function (resolve) {
        var child = cp.spawn("/tmp/jdk/jdk-17.0.21.1+2/bin/java",
            ["-cp", path.join(__dirname, "out"), main].concat(args || []));
        var buf = "";
        child.stdout.on("data", function (d) { buf += d; });
        child.stderr.on("data", function (d) { buf += d; });
        child.on("close", function () { resolve(buf); });
    });
}

ctx.ezTick();
setTimeout(async function () {
    // 1. the gate, off the phone
    var gate = await runJava("com.instinct.ezcam.FilterTest", []);
    gate.split("\n").forEach(function (l) {
        if (l.indexOf("PASS  ") === 0) { pass++; console.log(l); }
        else if (l.indexOf("FAIL  ") === 0) { fail++; console.log(l); }
    });

    // 2. the real client against the real receiver
    var jpeg = "/tmp/host-cam.jpg";
    var out = await runJava("com.instinct.ezcam.HostTest", ["127.0.0.1", String(PORT), CODE, jpeg]);
    console.log(out.trim());
    var f = {};
    out.split("\n").forEach(function (l) { var i = l.indexOf("="); if (i > 0) f[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });

    check("a wrong pairing code is refused by the receiver", f.WRONG_CODE_REFUSED === "true", out);
    check("no notification goes out before pairing", f.UNPAIRED_NOTIFY_REFUSED === "true", out);
    check("the 6-digit code from the TV issues a 48-hex token", f.PAIRED === "true", out);
    check("the token is kept on the phone", f.TOKEN_SAVED === "true", out);
    check("the receiver accepted the signed notification with a picture", /"ok":true/.test(f.NOTIFY_IMAGE || ""), f.NOTIFY_IMAGE);
    check("the receiver accepted the signed notification without a picture", /"ok":true/.test(f.NOTIFY_PLAIN || ""), f.NOTIFY_PLAIN);
    check("an unknown token is refused", f.UNKNOWN_TOKEN_REFUSED === "true", out);
    check("a timestamp 5 minutes old is refused by the 60 s window", f.STALE_STATUS === "403" && f.STALE_WHY_CLOCK === "true", out);
    check("bytes that are not a JPEG are refused without an error", /"ok":true/.test(f.NOTIFY_CORRUPT_IMAGE || ""), f.NOTIFY_CORRUPT_IMAGE);
    check("a 150 KB picture is refused without an error", /"ok":true/.test(f.NOTIFY_OVERSIZE_IMAGE || ""), f.NOTIFY_OVERSIZE_IMAGE);

    var c1 = posted[0] || "", c2 = posted[1] || "";
    var c3 = posted[2] || "", c4 = posted[3] || "";
    check("one card per notification, and a refused request draws none", posted.length === 4, posted.length);
    check("a corrupt picture is dropped but the card still goes out", c3.indexOf("EZ_M=") > 0 && c3.indexOf("EZ_I=") < 0, c3.slice(0, 200));
    check("an oversized picture is dropped but the card still goes out", c4.indexOf("EZ_M=") > 0 && c4.indexOf("EZ_I=") < 0, c4.slice(0, 200));
    check("the camera name travels as base64", c1.indexOf("EZ_T=" + Buffer.from("\u0627\u0644\u0628\u0627\u0628 \u0627\u0644\u0623\u0645\u0627\u0645\u064a", "utf8").toString("base64")) > 0, c1.slice(0, 160));
    check("the text travels as base64", c1.indexOf("EZ_M=" + Buffer.from("\u062d\u0631\u0643\u0629 \u0623\u0645\u0627\u0645 \u0627\u0644\u0643\u0627\u0645\u064a\u0631\u0627", "utf8").toString("base64")) > 0, c1.slice(0, 200));
    check("the picture is handed to the card", c1.indexOf("EZ_I=") > 0, c1.slice(0, 240));
    check("the hide time comes from the TV settings", c1.indexOf("EZ_H=8") > 0, c1.slice(0, 240));
    check("a notification without a picture carries no icon", c2.indexOf("EZ_I=") < 0, c2.slice(0, 240));
    var imgOk = false, imgLen = 0;
    try {
        var b = fs.readFileSync(path.join(dir, "cam.jpg"));
        imgLen = b.length;
        imgOk = b[0] === 0xFF && b[1] === 0xD8;
    } catch (e) {}
    check("the receiver wrote the picture as a JPEG", imgOk && imgLen > 120, imgLen);
    check("the receiver counts one paired phone", ctx.ezStatus().paired === 1, JSON.stringify(ctx.ezStatus()));
    check("a refused request is reported as refused, not as success",
        ctx.ezStatus().last.ok === false && /refused/.test(ctx.ezStatus().last.note), JSON.stringify(ctx.ezStatus().last));
    console.log("\n" + pass + " passed, " + fail + " failed");
    process.exit(fail ? 1 : 0);
}, 400);
