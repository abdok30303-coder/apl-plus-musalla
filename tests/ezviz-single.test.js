/* His 8.9.296 report: dozens of receivers alive at once on the TV, all children of the launcher,
   one holding port 8931 and the rest half-dead. The phone kept landing on a process that never
   answered, which it reports as "unexpected end of stream". This test proves the rule that
   stops it: every start stops the receiver already running, one process holds the port, and a
   receiver that cannot take the port exits instead of sitting there. */
"use strict";
var fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), net = require("net");
var cp = require("child_process");

var dir = fs.mkdtempSync(path.join(os.tmpdir(), "ezsingle-"));
var REPO = path.join(__dirname, "..");
var PORT = 19400 + Math.floor(Math.random() * 200);
var CODE = "424242";
fs.writeFileSync(path.join(dir, "ezviz.json"), JSON.stringify({
    enabled: true, port: PORT, hide: 8, cooldown: 0, image: false, code: CODE, codeExp: Date.now() + 600000
}));

var children = [];
function spawnReceiver() {
    var args = [path.join(REPO, "app", "background", "ez-receiver-node.js"),
        "--service", path.join(REPO, "app", "bridge", "service.js"),
        "--cfg", path.join(dir, "ezviz.json"),
        "--tokens", path.join(dir, "tokens.json"),
        "--pair-request", path.join(dir, "pair-request"),
        "--pid", path.join(dir, "ez.pid"),
        "--roots", REPO];
    /* Its own process group, and no pipes: the receiver outlives a pipe and must not be tied
       to this test's stdio. What it says goes to a log file the test reads. */
    var log = fs.openSync(path.join(dir, "recv-" + children.length + ".log"), "a");
    var child = cp.spawn(process.execPath, args, { stdio: ["ignore", log, log] });
    child.out = "";
    child.logPath = path.join(dir, "recv-" + (children.length) + ".log");
    child.on("exit", function () {
        try { child.out = fs.readFileSync(child.logPath, "utf8"); } catch (e) {}
    });
    child.exited = false;
    child.on("exit", function () { child.exited = true; });
    children.push(child);
    return child;
}
function alive(child) { return !child.exited && child.exitCode === null; }
function answers(port) {
    return new Promise(function (resolve) {
        var req = http.request({ host: "127.0.0.1", port: port, path: "/pair-code", method: "GET", timeout: 1500 }, function (res) {
            res.resume(); res.on("end", function () { resolve(true); });
        });
        req.on("error", function () { resolve(false); });
        req.on("timeout", function () { req.destroy(); resolve(false); });
        req.end();
    });
}
async function waitFor(fn, ms) {
    var until = Date.now() + (ms || 6000);
    while (Date.now() < until) { if (await fn()) return true; await new Promise(r => setTimeout(r, 120)); }
    return false;
}

let pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail !== undefined ? "  ->  " + detail : "")); }
}

(async function () {
    var a = spawnReceiver();
    check("the first receiver takes the port", await waitFor(function () { return answers(PORT); }, 8000), a.out.slice(-200));
    check("and it writes its pid where the launcher reads it", await waitFor(function () {
        try { return String(fs.readFileSync(path.join(dir, "ez.pid"), "utf8")).trim() === String(a.pid); } catch (e) { return false; }
    }, 4000), String(a.pid));

    /* A second start must not leave two receivers behind. */
    var b = spawnReceiver();
    await new Promise(r => setTimeout(r, 2500));
    check("a second start does not leave a second receiver", alive(a) !== alive(b), "a=" + alive(a) + " b=" + alive(b));
    check("the port still answers after the second start", await answers(PORT), "");

    /* And a third, the way the launcher did it every ten seconds. */
    var c = spawnReceiver();
    await new Promise(r => setTimeout(r, 2500));
    var aliveCount = [a, b, c].filter(alive).length;
    check("three starts still leave exactly one receiver", aliveCount === 1, "alive=" + aliveCount);
    check("the port still answers after three starts", await answers(PORT), "");

    /* His 8.9.300 report: a dead process left a LISTEN on the port, so every start died on it. A
       busy port must not stop the receiver - it takes the next free one and says so. */
    var blocker = net.createServer(function (s) { s.end(); });
    var port2 = PORT + 200;
    /* v8.9.340: the listener only opens with a paired phone or an open pairing window, so the window
       is kept here - the point of this step is the busy port, not the pairing gate. */
    fs.writeFileSync(path.join(dir, "ezviz.json"), JSON.stringify({ enabled: true, port: port2, hide: 8, cooldown: 0, image: false, code: CODE, codeExp: Date.now() + 600000 }));
    await new Promise(r => blocker.listen(port2, "0.0.0.0", r));
    var d = spawnReceiver();
    var movedUp = await waitFor(function () { return answers(port2 + 1); }, 10000);
    check("a busy port does not stop the receiver: it takes the next one", movedUp, String(d.out || "").slice(-200));
    var cfgMoved = {};
    try { cfgMoved = JSON.parse(fs.readFileSync(path.join(dir, "ezviz.json"), "utf8")); } catch (e) { cfgMoved = {}; }
    check("and the settings now say the port it took", cfgMoved.port === port2 + 1, JSON.stringify(cfgMoved).slice(0, 120));
    try { if (alive(d)) d.kill("SIGKILL"); } catch (e2) {}
    await new Promise(r => blocker.close(r));

    /* His 8.9.296 log: the abort ("uv_close: Assertion !uv__is_closing(handle) failed") came
       right after the old receivers were stopped. A stop must close each handle once, and must
       not exit() while they are still closing. */
    await new Promise(r => blocker.close(r)).catch(function () {});
    var port3 = PORT + 300;
    /* same reason as above: the pairing window keeps the listener allowed under v8.9.340 */
    fs.writeFileSync(path.join(dir, "ezviz.json"), JSON.stringify({ enabled: true, port: port3, hide: 8, cooldown: 0, image: false, code: CODE, codeExp: Date.now() + 600000 }));
    var e = spawnReceiver();
    var up = await waitFor(function () { return answers(port3); }, 8000);
    check("a receiver starts on the third port", up, e.out.slice(-200));
    try { process.kill(e.pid, "SIGTERM"); } catch (err) {}
    try { process.kill(e.pid, "SIGTERM"); } catch (err2) {}
    var ended = await waitFor(function () { return e.exited; }, 8000);
    var elog = "";
    try { elog = fs.readFileSync(e.logPath, "utf8"); } catch (err3) {}
    check("stopping it ends the process cleanly", ended && e.exitCode === 0, "exit=" + e.exitCode);
    check("and the stop does not abort on a handle closed twice", !/Assertion|uv_close|abort/i.test(elog), elog.slice(-200));

    children.forEach(function (ch) { try { if (alive(ch)) ch.kill("SIGKILL"); } catch (e) {} });
    console.log((fail ? "FAIL " : "") + "ezviz-single: " + pass + " passed, " + fail + " failed");
    process.exit(fail ? 1 : 0);
})().catch(function (e) {
    children.forEach(function (ch) { try { ch.kill("SIGKILL"); } catch (e2) {} });
    console.log("FAIL ezviz-single threw: " + (e && e.stack || e));
    process.exit(1);
});
