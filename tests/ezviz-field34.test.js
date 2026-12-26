/* Field 34 is the picture slot of the card. In "inline" mode it is a bundle whose value is
   "data:image/jpeg;base64,<the whole file>", base64( md5hex(raw) + raw ). This runs the real
   card script (app/background/ez-notify.awk) with a 76 KB JPEG and takes field 34 apart again:
   the value must start with the prefix, be exactly 23 + 4*ceil(n/3) characters, decode back
   byte for byte, and carry the right md5. His 25 Dec report: the card had a name and a time and
   no picture, so "it looks right" is not enough - the field itself has to be proven. */
"use strict";
var fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process"), crypto = require("crypto");

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}

var dir = fs.mkdtempSync(path.join(os.tmpdir(), "ezf34-"));
var AWK = path.join(__dirname, "..", "app", "background", "ez-notify.awk");
var IMG = path.join(dir, "frame.jpg");
var SIZE = 76 * 1024;                                  /* 77,824 bytes: a real 76 KB frame */
var buf = Buffer.alloc(SIZE, 0x5A);
buf[0] = 0xFF; buf[1] = 0xD8; buf[SIZE - 2] = 0xFF; buf[SIZE - 1] = 0xD9;
fs.writeFileSync(IMG, buf);

var b64 = function (s) { return Buffer.from(String(s), "utf8").toString("base64"); };
var env = Object.assign({}, process.env, {
    EZ_T: b64("Camera"), EZ_M: b64("Motion detected"), EZ_I: b64(IMG),
    EZ_H: "10", EZ_IMGMODE: "inline", EZ_DIR: dir, EZ_S: "0", EZ_VIB: "0", EZ_NOW: "1766000000"
});
/* The script deletes its temp files when it finishes, so the card file is copied the moment it
   appears. Nothing in the script is changed for the test: this is the shipped file, byte for
   byte, and the copy only reads what it wrote. */
var gvPath = "/tmp/apl-ez-noti.gv", copyPath = path.join(dir, "card.gv");
try { fs.unlinkSync(gvPath); } catch (e0) {}
try { fs.unlinkSync(copyPath); } catch (e1) {}
var watcher = cp.spawn("sh", ["-c", "for i in $(seq 1 600); do if [ -s " + gvPath + " ]; then cp " + gvPath + " " + copyPath + " 2>/dev/null && exit 0; fi; sleep 0.02; done; exit 1"], { stdio: "ignore" });
var out = cp.execFileSync("awk", ["-f", AWK], { env: env, encoding: "utf8" });
try { watcher.kill(); } catch (e2) {}
var gv = fs.existsSync(copyPath) ? fs.readFileSync(copyPath, "utf8") : "";
if (!gv) {                       /* the watcher missed the window once: one more run, not a fail */
    try { fs.unlinkSync(copyPath); } catch (e3) {}
    var w2 = cp.spawn("sh", ["-c", "for i in $(seq 1 600); do if [ -s " + gvPath + " ]; then cp " + gvPath + " " + copyPath + " 2>/dev/null && exit 0; fi; sleep 0.02; done; exit 1"], { stdio: "ignore" });
    out = cp.execFileSync("awk", ["-f", AWK], { env: env, encoding: "utf8" });
    try { w2.kill(); } catch (e4) {}
    gv = fs.existsSync(copyPath) ? fs.readFileSync(copyPath, "utf8") : "";
}

var m = /34: <'([^']*)'/.exec(gv);
check("field 34 is in the card", !!m, gv.slice(0, 120));
var field = m ? m[1] : "";
var dec = Buffer.from(field, "base64");
var md5hex = dec.slice(0, 32).toString("ascii");
var raw = dec.slice(32);
check("the bundle carries its md5", md5hex === crypto.createHash("md5").update(raw).digest("hex"), md5hex);

var p = 0;
var total = raw.readUInt32LE(p); p += 4;
p += 4;                                                /* kv() writes 1,4,0,0 here */
var kl = raw.readUInt32LE(p); p += 4;
var key = raw.slice(p, p + kl - 1).toString("utf8"); p += kl;
var vl = raw.readUInt32LE(p); p += 4;
var value = raw.slice(p, p + vl - 1).toString("utf8");
check("the key is the picture slot", key === "0", JSON.stringify(key));
check("the bundle length matches what it says", total === raw.length, total + " vs " + raw.length);

var PREFIX = "data:image/jpeg;base64,";
check("the value is a JPEG data URI", value.indexOf(PREFIX) === 0, value.slice(0, 40));
var body = value.slice(PREFIX.length);
var want = 4 * Math.ceil(SIZE / 3);
check("the base64 is the whole file, not a prefix", body.length === want, body.length + " vs " + want);
check("and the URI is exactly 23 + 4*ceil(n/3) characters", value.length === PREFIX.length + want,
    value.length + " vs " + (PREFIX.length + want));
var back = Buffer.from(body, "base64");
check("decoding gives the same size", back.length === SIZE, back.length + " vs " + SIZE);
check("byte for byte", back.equals(buf));
check("a JPEG at both ends", back[0] === 0xFF && back[1] === 0xD8 && back[SIZE - 2] === 0xFF && back[SIZE - 1] === 0xD9,
    [back[0], back[1], back[SIZE - 2], back[SIZE - 1]].join(","));
check("the script says which mode it used", /EZ_IMG_MODE=inline/.test(out), out.slice(0, 120));

/* Where the sound really sits in the card. The 8.9.308 patch treats field 46 as the sound slot
   and tries to put a silent WAV path in it; the shipped script puts the two timestamps in 46 and
   47 and the sound flag in 57, and 57 is formatted %d, so a path can never survive there. This
   records what the card actually carries, so nobody trusts the wrong field again. */
function cardWithSound(env2) {
    try { fs.unlinkSync(gvPath); } catch (e0) {}
    try { fs.unlinkSync(copyPath); } catch (e1) {}
    var w = cp.spawn("sh", ["-c", "for i in $(seq 1 600); do if [ -s " + gvPath + " ]; then cp " + gvPath + " " + copyPath + " 2>/dev/null && exit 0; fi; sleep 0.02; done; exit 1"], { stdio: "ignore" });
    cp.execFileSync("awk", ["-f", AWK], { env: Object.assign({}, env, env2), encoding: "utf8" });
    try { w.kill(); } catch (e2) {}
    return fs.existsSync(copyPath) ? fs.readFileSync(copyPath, "utf8") : "";
}
var cardSilent = cardWithSound({ EZ_S: "/tmp/apl-ez-silent.wav" });
var cardOn = cardWithSound({ EZ_S: "1" });
var f46 = /46: <([^>]*)>/.exec(cardSilent), f57 = /57: <([^>]*)>/.exec(cardSilent), f57on = /57: <([^>]*)>/.exec(cardOn);
check("field 46 carries a timestamp, not the sound", f46 && f46[1] === "1766000000", f46 ? f46[1] : "missing");
check("field 57 is the sound flag", f57 && f57[1] === "0" && f57on && f57on[1] === "1", (f57 && f57[1]) + " / " + (f57on && f57on[1]));
check("a silent-WAV path cannot survive field 57 (it is %d), so the card stays silent",
    f57 && f57[1] === "0", f57 ? f57[1] : "missing");

console.log((fail ? "FAIL " : "ok ") + "ezviz-field34: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
