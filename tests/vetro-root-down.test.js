/* v8.9.121: Vetro installed with "Root Not Connected": a root command must fail at once and quietly, not wait 25 s. */
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var sys = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");
var a = sys.indexOf("var rootOk = true, rootChecked = 0, rootProvedAt = 0;");
var b = sys.indexOf("    function vetroAlive() {");
assert(a > 0 && b > a, "rootDown block found");
var c = sys.indexOf("    function tvExec(cmd) {");
var d = sys.indexOf("/* v8.9.121: the TV's web engine leaves");
assert(c > 0 && d > c, "tvExec found");
var code = sys.slice(a, b) + "\n" + sys.slice(c, d) +
    "\nthis.setRoot = function (ok, at) { rootOk = ok; rootChecked = at; rootProvedAt = 0; }; this.tvExec = tvExec;";

var calls = 0, now = 1000000;
var ctx = {
    global: {},                       /* v8.9.267: system.js reads global.IS_WEBOS; without it the sandbox threw before any check ran */
    APL: { t: function (x) { return x; } },
    Date: { now: function () { return now; } },
    vetroPost: function () { calls++; return Promise.resolve({ output: "ok" }); }
};
vm.runInNewContext(code, ctx);

ctx.setRoot(true, 0);
ctx.tvExec("true").then(function () {
    assert.strictEqual(calls, 1, "with a working root the command goes out");

    /* root not connected, checked just now: refused at once, and nothing is sent */
    ctx.setRoot(false, now);
    var t0 = Date.now();
    return ctx.tvExec("app_launcher -k x").then(function () {
        throw new Error("should have been refused");
    }, function (e) {
        assert(/root is not connected/.test(e.message), "a clear reason, not a timeout");
        assert.strictEqual(calls, 1, "and the bridge is not even asked");
        assert(Date.now() - t0 < 200, "at once, not after 25 s");
    });
}).then(function () {
    /* the check expires by itself: a root that comes back works without a restart */
    now += 61000;
    return ctx.tvExec("true");
}).then(function () {
    assert.strictEqual(calls, 2, "after a minute it tries again");
    var l = fs.readFileSync(path.join(__dirname, "..", "app", "js", "launcher.js"), "utf8");
    assert(/if \(tries > 0 && !dead\)/.test(l), "the retry ladder stops when the root is down");
    assert(/rootDown: rootDown/.test(sys), "the state is readable from settings.js");
    var st = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings.js"), "utf8");
    assert(/var noRoot = !!sys\.noVetro\(\) \|\| \(sys\.rootDown && sys\.rootDown\(\)\);/.test(st), "rows say Needs Vetro at once");
    console.log("ok   Vetro root down: fails at once and quietly, recovers by itself, rows say Needs Vetro");
}).catch(function (e) { console.error(e); process.exit(1); });
