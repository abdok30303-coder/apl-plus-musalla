/* SSDP discovery, end to end on this machine: the phone's real Ssdp code compiled for the
   desktop, driven against a real responder socket. The responder answers every M-SEARCH the
   way a printer does first and the way a Samsung screen does second, so the test also proves
   which answer wins. Nothing here stands in for the code that ships. */
"use strict";
var cp = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");

var ROOT = path.join(__dirname, "..");
var JAVAC = "/tmp/jdk/jdk-17.0.21.1+2/bin/javac", JAVA = "/tmp/jdk/jdk-17.0.21.1+2/bin/java";

var pass = 0, fail = 0;
function check(n, c, d) { if (c) { pass++; console.log("PASS  " + n); } else { fail++; console.log("FAIL  " + n + (d ? "  ->  " + d : "")); } }

var out = path.join(os.tmpdir(), "ssdp-out-" + Date.now());
fs.mkdirSync(out, { recursive: true });
try {
    cp.execFileSync(JAVAC, ["-encoding", "UTF-8", "-d", out,
        path.join(ROOT, "src", "com", "instinct", "ezcam", "Ssdp.java"),
        path.join(ROOT, "src", "com", "instinct", "ezcam", "Discovery.java"),
        path.join(ROOT, "src", "com", "instinct", "ezcam", "Mdns.java"),
        path.join(__dirname, "com", "instinct", "ezcam", "SsdpTest.java")], { stdio: "pipe" });
} catch (e) {
    console.log("FAIL  the phone's SSDP code does not compile  ->  " + (e.stderr ? e.stderr.toString().slice(0, 500) : e.message));
    process.exit(1);
}

var res = cp.spawnSync(JAVA, ["-cp", out, "com.instinct.ezcam.SsdpTest"], { encoding: "utf8" });
var text = (res.stdout || "") + (res.stderr || "");
console.log(text.trim());
var f = {};
text.split("\n").forEach(function (l) { var i = l.indexOf("="); if (i > 0) f[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });

check("the search is sent", Number(f.SEARCHES) >= 1, f.SEARCHES);
check("all three targets go out", f.SEARCHES === "3", f.SEARCHES);
check("one address answers twice and is listed once", f.REPLY_COUNT === "1", f.REPLY_COUNT);
check("the address is read from the packet", f.REPLY_IP === "127.0.0.1", f.REPLY_IP);
check("the Samsung answer wins over the printer one", f.REPLY_SAMSUNG === "true", f.REPLY_SAMSUNG + " / " + f.REPLY_SERVER);
check("the SERVER header is kept", /Samsung UPnP SDK/.test(f.REPLY_SERVER || ""), f.REPLY_SERVER);
check("a real header block parses", /Samsung UPnP SDK/.test(f.HDR_SERVER || ""), f.HDR_SERVER);
check("its LOCATION is kept", /192\.168\.8\.5:9197/.test(f.HDR_LOCATION || ""), f.HDR_LOCATION);
check("that block is recognised as a Samsung screen", f.HDR_SAMSUNG === "true", f.HDR_SAMSUNG);

console.log((fail ? "FAIL " : "") + "ssdp: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
