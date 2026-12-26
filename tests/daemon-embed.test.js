/* node tests/daemon-embed.test.js - v8.9.324: the daemon the TV runs is the text embedded in the launcher
   (js/bg-daemon.js, and the same text inside js/app.bundle.js), not app/background/daemon.sh. That copy
   drifted silently from 8.9.319 to 8.9.322: every daemon change in those builds stayed on disk and never
   reached the TV. This test fails when the embedded copy and daemon.sh disagree in bytes or in version. */
"use strict";
var fs = require("fs"), path = require("path"), crypto = require("crypto");
var root = path.join(__dirname, "..", "app");
var passed = 0, failed = 0;
function check(name, ok, detail) {
    if (ok) { passed++; console.log("PASS  " + name); }
    else { failed++; console.log("FAIL  " + name + (detail ? "  " + detail : "")); }
}
function sha(s) { return crypto.createHash("sha256").update(s, "utf8").digest("hex"); }
function version(s) {
    var m = /^DAEMON_VER="([^"]+)"/m.exec(s);
    return m ? m[1] : "";
}
function embedded(file) {
    var raw = fs.readFileSync(path.join(root, "js", file), "utf8");
    var pre = "window.APL_BG_DAEMON = ";
    var i = raw.indexOf(pre);
    if (i < 0) return null;
    var j = raw.indexOf(";\n", i + pre.length);
    if (j < 0) return null;
    return JSON.parse(raw.slice(i + pre.length, j));
}
/* the bundle is written by Python's json.dumps, which escapes non-ASCII; parse it the same way and
   compare the text, not the escaping */
function embeddedIn(text) {
    var pre = "window.APL_BG_DAEMON = ";
    var i = text.indexOf(pre);
    if (i < 0) return null;
    var j = text.indexOf(";\n", i + pre.length);
    if (j < 0) return null;
    try { return JSON.parse(text.slice(i + pre.length, j)); } catch (e) { return null; }
}

var sh = fs.readFileSync(path.join(root, "background", "daemon.sh"), "utf8");
var emb = embedded("bg-daemon.js");
var bundle = fs.readFileSync(path.join(root, "js", "app.bundle.js"), "utf8");
var eng = fs.readFileSync(path.join(root, "js", "background-engine.js"), "utf8");
var inBundle = embeddedIn(bundle);

check("js/bg-daemon.js holds the daemon text at all", emb !== null);
check("the embedded daemon is byte for byte app/background/daemon.sh",
    emb === sh, emb === null ? "no embedded text" : "daemon.sh sha256 " + sha(sh).slice(0, 12) + ", embedded " + sha(emb).slice(0, 12));
check("and it carries the daemon.sh fingerprint", emb !== null && sha(emb) === sha(sh));
check("js/app.bundle.js holds that same text", inBundle === sh,
    inBundle === null ? "the bundle carries no daemon text"
        : "daemon.sh sha256 " + sha(sh).slice(0, 12) + ", bundle " + sha(inBundle).slice(0, 12));
check("and the fingerprint in the bundle matches daemon.sh", inBundle !== null && sha(inBundle) === sha(sh));

var vSh = version(sh);
var mEng = /var DAEMON_VERSION = "([^"]+)"/.exec(eng);
var mBun = /var DAEMON_VERSION = "([^"]+)"/.exec(bundle);
check("daemon.sh states a version", !!vSh, JSON.stringify(vSh));
check("background-engine.js states the same daemon version", !!mEng && mEng[1] === vSh,
    "daemon.sh " + vSh + ", background-engine.js " + (mEng ? mEng[1] : "none"));
check("the bundle states the same daemon version", !!mBun && mBun[1] === vSh,
    "daemon.sh " + vSh + ", bundle " + (mBun ? mBun[1] : "none"));
check("and the embedded text in the bundle is the same version", emb !== null && version(emb) === vSh,
    "daemon.sh " + vSh + ", embedded " + (emb === null ? "none" : version(emb)));

/* v8.9.324: --fix used to report success and leave a stale bundle whenever bg-daemon.js already
   matched daemon.sh. It must repair all three and prove it, or exit non-zero. These run the real tool
   against a throwaway copy of the four files it reads. */
var cp = require("child_process"), os = require("os");
var TOOL = path.join(__dirname, "..", "tools", "check-daemon-embed.py");
var PRE = "window.APL_BG_DAEMON = ";

function copyTree() {
    var t = fs.mkdtempSync(path.join(os.tmpdir(), "apl-embed-"));
    fs.mkdirSync(path.join(t, "app", "background"), { recursive: true });
    fs.mkdirSync(path.join(t, "app", "js"), { recursive: true });
    ["background/daemon.sh", "js/bg-daemon.js", "js/app.bundle.js", "js/background-engine.js"]
        .forEach(function (f) { fs.copyFileSync(path.join(root, f), path.join(t, "app", f)); });
    return path.join(t, "app");
}
function run(app, fix) {
    var a = [TOOL, "--app", app]; if (fix) a.push("--fix");
    return cp.spawnSync("python3", a, { encoding: "utf8" });
}
function makeBundleStale(app) {
    var f = path.join(app, "js", "app.bundle.js"), bun = fs.readFileSync(f, "utf8");
    var i = bun.indexOf(PRE), j = bun.indexOf(";\n", i);
    var old = JSON.parse(bun.slice(i + PRE.length, j));
    var stale = PRE + JSON.stringify(old + "\n# stale line\n") + ";\n";
    fs.writeFileSync(f, bun.slice(0, i) + stale + bun.slice(j + 2));
}
/* compare the text, not the escaping: the files are written by Python's json.dumps */
function agrees(app) {
    var sh = fs.readFileSync(path.join(app, "background", "daemon.sh"), "utf8");
    var emb = embeddedIn(fs.readFileSync(path.join(app, "js", "bg-daemon.js"), "utf8"));
    var bun = embeddedIn(fs.readFileSync(path.join(app, "js", "app.bundle.js"), "utf8"));
    return emb === sh && bun === sh;
}

/* A. bg-daemon.js matches daemon.sh, the bundle is stale: not accepted, and --fix repairs it. */
var a = copyTree();
makeBundleStale(a);
check("a stale bundle is not accepted just because bg-daemon.js matches", run(a, false).status !== 0);
var af = run(a, true);
check("--fix repairs a stale bundle instead of reporting success", af.status === 0, (af.stdout || "") + (af.stderr || ""));
check("and afterwards all three agree", agrees(a));
check("and the tool then passes with no --fix", run(a, false).status === 0);

/* B. both copies stale: --fix repairs both. */
var b = copyTree();
makeBundleStale(b);
fs.writeFileSync(path.join(b, "js", "bg-daemon.js"),
    fs.readFileSync(path.join(b, "js", "bg-daemon.js"), "utf8").replace(PRE + '"', PRE + '"x'));
check("a stale bg-daemon.js is not accepted", run(b, false).status !== 0);
check("--fix repairs both copies", run(b, true).status === 0);
check("and afterwards all three agree", agrees(b));

/* C. the bundle carries no daemon text at all: --fix cannot invent it, so it must fail loudly. */
var c = copyTree();
var cf = path.join(c, "js", "app.bundle.js"), cb = fs.readFileSync(cf, "utf8");
var ci = cb.indexOf(PRE), cj = cb.indexOf(";\n", ci) + 2;
fs.writeFileSync(cf, cb.slice(0, ci) + cb.slice(cj));
var cr = run(c, true);
check("--fix exits non-zero when it cannot repair the bundle", cr.status !== 0);
check("and says what to run instead", /make-bundle/.test((cr.stdout || "") + (cr.stderr || "")));

console.log("daemon-embed: " + passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
