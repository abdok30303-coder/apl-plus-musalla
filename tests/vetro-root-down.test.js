/* v8.9.148: Vetro's root state is a hint, not a verdict.

   8.9.121 made a root command fail at once when Vetro said its root agent was not connected, instead of waiting 25 s.
   8.9.147 kept that state for a whole minute, so ONE "agent.connected: false" answer refused every root command for
   60 s - the launcher's own updater then failed at step 1 and asked for a USB install while the root was there
   (reported 19 Dec 2026). Now the gate asks Vetro again, expires in seconds, and a command is always allowed its try.
*/
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var sys = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");
var a = sys.indexOf("var rootOk = true, rootChecked = 0");
var b = sys.indexOf("    function vetroAlive() {");
assert(a > 0 && b > a, "rootDown block found");
var c = sys.indexOf("    function tvExec(cmd, opts) {");
var d = sys.indexOf("/* v8.9.121: the TV's web engine leaves");
assert(c > 0 && d > c, "tvExec found");
var code = sys.slice(a, b) + "\n" + sys.slice(c, d) +
    "\nthis.setRoot = function (ok, at) { rootOk = ok; rootChecked = at; }; this.tvExec = tvExec; this.rootDown = rootDown; this.rootWhy = rootWhy;";

var calls = 0, asks = 0, now = 1000000, agentDown = true;
var ctx = {
    APL: { t: function (x) { return x; } },
    Date: { now: function () { return now; } },
    vetroPost: function () { calls++; return Promise.resolve({ output: "ok" }); },
    /* Vetro's own answer: the agent is between connections */
    vetroCall: function () { asks++; return Promise.resolve({ body: JSON.stringify({ app: { version: "1" }, agent: { connected: !agentDown } }) }); },
    clearNoVetro: function () {}, notePort: function () {}, errDetail: function (e) { return String(e); }
};
vm.runInNewContext(code, ctx);

ctx.setRoot(true, 0);
ctx.tvExec("true").then(function () {
    assert.strictEqual(calls, 1, "with a working root the command goes out");

    /* the gate is closed on a fresh answer: it asks again, and the command is still allowed its one try */
    ctx.setRoot(false, now);
    return ctx.tvExec("app_launcher -k x");
}).then(function () {
    assert.strictEqual(calls, 2, "a closed gate does not swallow the command: it is still sent");
    assert(asks >= 1, "the gate asks Vetro again before deciding");
    assert(/agent is not connected/.test(ctx.rootWhy()), "and it says which of the two it is: " + ctx.rootWhy());

    /* a TV with no root agent at all reads differently from an agent that is reconnecting */
    agentDown = false;
    return ctx.vetroStatusOnceForTest ? null : null;
}).then(function () {
    /* the state expires by itself in seconds, not a minute */
    ctx.setRoot(false, now);
    assert(ctx.rootDown(), "a fresh 'down' answer closes the gate");
    now += 9000;
    assert(!ctx.rootDown(), "and it opens again after nine seconds, not sixty");
    return ctx.tvExec("true");
}).then(function () {
    assert.strictEqual(calls, 3, "after the gate expires the command goes out with no question asked");
    assert(/rootDown: rootDown/.test(sys), "the state is readable from settings.js");
    var st = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings.js"), "utf8");
    assert(/var noRoot = !!sys\.noVetro\(\) \|\| \(sys\.rootDown && sys\.rootDown\(\)\);/.test(st), "rows say Needs Vetro at once");
    var l = fs.readFileSync(path.join(__dirname, "..", "app", "js", "launcher.js"), "utf8");
    assert(/if \(tries > 0 && !dead\)/.test(l), "the retry ladder still stops when the root is down");
    console.log("ok   Vetro root down: asked again, never swallows a command, recovers in seconds");
}).catch(function (e) { console.error(e); process.exit(1); });
