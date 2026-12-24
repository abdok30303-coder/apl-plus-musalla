/* The bug that stopped everything on his phone: Android 9+ refuses plain HTTP by default
   ("Cleartext HTTP traffic to 192.168.8.6 not permitted"), and the launcher's receiver on the
   TV speaks plain HTTP. Nothing could ever be sent and Find the TV found nothing.
   This checks the two places that decide it - the manifest and the network security config -
   in the sources, and in the built APK itself when one is there. */
"use strict";
var fs = require("fs"), path = require("path"), cp = require("child_process");

var ROOT = path.join(__dirname, "..");
var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}

var manifest = fs.readFileSync(path.join(ROOT, "AndroidManifest.xml"), "utf8");
check("the manifest allows cleartext", /android:usesCleartextTraffic="true"/.test(manifest), "no usesCleartextTraffic=\"true\"");
check("the manifest points at the security config", /android:networkSecurityConfig="@xml\/network_security_config"/.test(manifest), "no networkSecurityConfig");

var cfgPath = path.join(ROOT, "res", "xml", "network_security_config.xml");
var cfg = fs.existsSync(cfgPath) ? fs.readFileSync(cfgPath, "utf8") : "";
check("the security config file exists", cfg.length > 0, cfgPath);
check("the security config permits cleartext", /<base-config[^>]*cleartextTrafficPermitted="true"/.test(cfg), cfg.slice(0, 200));

/* Every request the app makes is plain http to the TV's address: no https, no TLS handshake. */
var srcDir = path.join(ROOT, "src", "com", "instinct", "ezcam");
var files = fs.readdirSync(srcDir).filter(function (f) { return /\.java$/.test(f); });
var httpsUse = [];
files.forEach(function (f) {
    var s = fs.readFileSync(path.join(srcDir, f), "utf8");
    /* the one allowed mention is stripping a typed scheme in MainActivity.normalizeHost */
    s.split("\n").forEach(function (line, i) {
        if (line.indexOf("https://") < 0) return;
        if (/startsWith\("https:\/\/"\)/.test(line)) return;
        httpsUse.push(f + ":" + (i + 1) + " " + line.trim());
    });
});
check("no request goes over https", httpsUse.length === 0, httpsUse.join(" | "));
check("the TV is reached over plain http", /new URL\("http:\/\//.test(fs.readFileSync(path.join(srcDir, "Discovery.java"), "utf8")));

/* The built APK is the thing that ships: read its own manifest and its own config. */
var apk = path.join(ROOT, "EzCamToTV.apk");
var aapt2 = ["/tmp/sdk/android-sdk/build-tools/34.0.0/aapt2",
             process.env.AAPT2 || ""].filter(function (p) { return p && fs.existsSync(p); })[0];
if (fs.existsSync(apk) && aapt2) {
    var tree = cp.execFileSync(aapt2, ["dump", "xmltree", "--file", "AndroidManifest.xml", apk], { encoding: "utf8" });
    check("the APK's own manifest allows cleartext", /usesCleartextTraffic\(0x010104ec\)=true/.test(tree), "not found in the built manifest");
    check("the APK's own manifest names the config", /networkSecurityConfig\(0x01010527\)=/.test(tree), "not found in the built manifest");
    var nsc = cp.execFileSync(aapt2, ["dump", "xmltree", "--file", "res/xml/network_security_config.xml", apk], { encoding: "utf8" });
    check("the APK's own config permits cleartext", /cleartextTrafficPermitted=true/.test(nsc), nsc.slice(0, 200));
    var badging = cp.execFileSync(aapt2, ["dump", "badging", apk], { encoding: "utf8" });
    var want = (manifest.match(/android:versionName="([^"]+)"/) || [])[1] || "?";
    check("the APK carries the manifest's own version (" + want + ")", badging.indexOf("versionName='" + want + "'") >= 0, badging.split("\n")[0]);
} else {
    console.log("SKIP  the built APK (no EzCamToTV.apk or no aapt2 here) - sources were checked");
}

console.log((fail ? "FAIL " : "") + "cleartext: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
