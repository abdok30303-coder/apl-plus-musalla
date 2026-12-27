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
/* The script deletes its temp files when it finishes, so a small `rm` of our own sits in front of
   the real one for this run and keeps the card file. Nothing in the script is changed: it is the
   shipped file, byte for byte, and the shim only declines to delete one path. A copy taken by a
   watcher was tried first and missed the window when the run was short, which made the test flaky. */
var gvPath = "/tmp/apl-ez-noti.gv", binDir = path.join(dir, "bin");
fs.mkdirSync(binDir, { recursive: true });
fs.writeFileSync(path.join(binDir, "rm"), '#!/bin/sh\nkeep=""\nfor a in "$@"; do case "$a" in */apl-ez-noti.gv) ;; *) keep="$keep $a" ;; esac; done\n[ -n "$keep" ] && exec /bin/rm $keep\nexit 0\n', { mode: 0o755 });
function captureCard(env2) {
    for (var attempt = 0; attempt < 3; attempt++) {
        try { fs.unlinkSync(gvPath); } catch (e0) {}
        var out = cp.execFileSync("awk", ["-f", AWK], { env: Object.assign({}, env, env2, { LC_ALL: "C", LANG: "C", PATH: binDir + ":" + process.env.PATH }), encoding: "utf8" });
        if (fs.existsSync(gvPath) && fs.statSync(gvPath).size > 0) return { gv: fs.readFileSync(gvPath, "utf8"), out: out };
    }
    return { gv: "", out: "" };
}
var first = captureCard({});
var gv = first.gv, out = first.out;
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
function cardWithSound(env2) { return captureCard(env2).gv; }
var cardSilent = cardWithSound({ EZ_S: "/tmp/apl-ez-silent.wav" });
var cardOn = cardWithSound({ EZ_S: "1" });
var f46 = /46: <([^>]*)>/.exec(cardSilent), f57 = /57: <([^>]*)>/.exec(cardSilent), f57on = /57: <([^>]*)>/.exec(cardOn);
check("field 46 carries a timestamp, not the sound", f46 && f46[1] === "1766000000", f46 ? f46[1] : "missing");
/* v8.9.329: the owner's final decision - a camera card is silent always. Field 57 is still the
   sound flag, but nothing can set it to 1 any more: a phone asking for sound is written down and
   ignored. This check used to require 1 when the phone asked; that is now the wrong answer. */
check("field 57 is the sound flag and it is always 0", f57 && f57[1] === "0" && f57on && f57on[1] === "0", (f57 && f57[1]) + " / " + (f57on && f57on[1]));
check("a silent-WAV path cannot survive field 57 (it is %d), so the card stays silent",
    f57 && f57[1] === "0", f57 ? f57[1] : "missing");

console.log((fail ? "FAIL " : "ok ") + "ezviz-field34: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
