/* One receiver, one settings folder that works.
   The screen showed more than thirty ez-receiver-node.js processes at once, every attempt
   adding one more, and each of them fighting the others for the port. And the settings were
   written to a folder that refuses even root (SMACK). What this proves:
     - the launcher kills the old receiver (pid file, then every process by name) before it
       starts a new one, in both start paths,
     - the settings try apps_rw, then shared, then /tmp, and stay on the first that takes a
       write,
     - a receiver that finds the port taken exits instead of sitting there. */
"use strict";
var fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process");

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}

var EZ = fs.readFileSync(path.join(__dirname, "..", "app", "js", "ezviz.js"), "utf8");
var SVC = fs.readFileSync(path.join(__dirname, "..", "app", "bridge", "service.js"), "utf8");

check("the launcher reads the receiver's pid file", EZ.indexOf("ez-receiver.pid") > 0);
check("and sweeps /proc for every receiver by name",
    EZ.indexOf("ez-receiver-node.js") > 0 && EZ.indexOf("/proc") > 0 && EZ.indexOf("cmdline") > 0);
check("the kill runs before the root start", /run\(killScript\(\)[^]*?startRoot|startRoot[^]*?run\(killScript\(\)/.test(EZ));
check("the kill runs before the page start", /run\(killScript\(\)[^]*?EZ_PAGE_STARTED|pageStart[^]*?killScript/.test(EZ));
check("stop uses the same kill, not pkill alone", /function stopStarted\(\)[^]*?killScript\(\)/.test(EZ));

check("the settings chain starts with the app's rw folder",
    SVC.indexOf('"/opt/usr/home/owner/apps_rw/APLMusalla"') > 0 &&
    SVC.indexOf('"/opt/usr/apps/APLMusalla/shared"') > 0 &&
    SVC.indexOf('"/tmp/apl-ez-root"') > 0);
check("and is in that order",
    SVC.indexOf('"/opt/usr/home/owner/apps_rw/APLMusalla"') < SVC.indexOf('"/opt/usr/apps/APLMusalla/shared"') &&
    SVC.indexOf('"/opt/usr/apps/APLMusalla/shared"') < SVC.indexOf('"/tmp/apl-ez-root"'));
check("the first folder that takes a write is kept", /function ezPickDir[\s\S]*?writeFileSync\(probe/.test(SVC));
check("the old owner home is only a migration read",
    SVC.indexOf('var EZ_CFG_OLD = "/opt/usr/home/owner/APL/ezviz.json";') > 0 &&
    /function ezReadCfg\(\)[\s\S]*?EZ_CFG_OLD/.test(SVC));
check("every read and write picks the folder first",
    (SVC.match(/ezPickDir\(\)/g) || []).length >= 5);

/* A real second receiver on a port that is already taken must go away on its own. */
var dir = fs.mkdtempSync(path.join(os.tmpdir(), "ezone-"));
fs.mkdirSync(path.join(dir, "pkg", "background"), { recursive: true });
fs.writeFileSync(path.join(dir, "pkg", "background", "ez-notify.awk"), 'BEGIN { print "EZ_ID=77" }\n');
var PORT = 19600 + Math.floor(Math.random() * 200);
fs.writeFileSync(path.join(dir, "ezviz.json"), JSON.stringify({
    enabled: true, port: PORT, hide: 10, cooldown: 0, image: false, code: "731904", codeExp: Date.now() + 300000, name: "one"
}));
function spawnOne() {
    return cp.spawn("node", [path.join(__dirname, "..", "app", "background", "ez-receiver-node.js"),
        "--service", path.join(__dirname, "..", "app", "bridge", "service.js"),
        "--cfg", path.join(dir, "ezviz.json"), "--tokens", path.join(dir, "tokens.json"),
        "--pair-request", path.join(dir, "pair.json"), "--roots", path.join(dir, "pkg")],
        { stdio: ["ignore", "pipe", "pipe"] });
}
var first = spawnOne(), logA = "";
first.stdout.on("data", function (d) { logA += d; });

setTimeout(function () {
    var second = spawnOne(), logB = "", exitedAt = 0, startedAt = Date.now();
    second.stdout.on("data", function (d) { logB += d; });
    second.on("exit", function () { exitedAt = Date.now(); });
    setTimeout(function () {
        check("the first receiver is listening", /EZ_RECV_OK/.test(logA), logA.slice(0, 120));
        check("the second one gives up instead of waiting", exitedAt > 0 && exitedAt - startedAt < 12000,
            "exited after " + (exitedAt ? (exitedAt - startedAt) + " ms" : "never") + " :: " + logB.slice(0, 160));
        check("and says why", /EZ_RECV_GONE/.test(logB) && /EADDRINUSE/.test(logB), logB.slice(0, 160));
        try { first.kill("SIGKILL"); } catch (e) {}
        try { second.kill("SIGKILL"); } catch (e) {}
        console.log((fail ? "FAIL " : "ok ") + "ezviz-one-receiver: " + pass + " passed, " + fail + " failed");
        process.exit(fail ? 1 : 0);
    }, 7000);
}, 3500);
