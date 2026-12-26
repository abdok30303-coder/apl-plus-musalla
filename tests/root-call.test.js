/* v8.9.337 — the bridge's one root call.
 *
 * His TV answers a root command in ~25,000 ms (two measurements: 25,095 and 25,035). Every wait in the
 * bridge used to be 8 or 20 seconds, so a working root was reported dead: the bridge gave up, the keeper
 * looked gone and the service stayed off. His decision, which this test pins down:
 *   - a full root command waits 90 s, the light periodic question 60 s;
 *   - a TOTAL silence is retried exactly once, and never chained;
 *   - a slow answer is not a failure and is never sent twice;
 *   - the first success is stored (rootUp), with the time and length of the last answer;
 *   - the call is asynchronous: it returns before the answer arrives.
 */
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "bridge", "service.js"), "utf8");
var a = SRC.indexOf("/* #root-call-begin"), b = SRC.indexOf("/* #root-call-end */");
assert.ok(a > 0 && b > a, "the root-call block is where the test expects it");
var BLOCK = SRC.slice(a, b);

var passed = 0, failed = 0;
function check(name, fn) {
    try { fn(); passed++; console.log("PASS  " + name); }
    catch (e) { failed++; console.log("FAIL  " + name + "  ->  " + (e && e.message)); }
}

/* Build a fresh copy of the block with a stubbed Vetro. `answers` is a list of what each call does:
   {silent:true} = a timeout with nothing back, {ms:200} = an answer after ms, {status:500} = a refusal. */
function make(answers) {
    var calls = [];
    var ctx = {
        setTimeout: setTimeout, clearTimeout: clearTimeout, Date: Date, JSON: JSON, console: console,
        forwardToVetro: function (method, p, body, timeout, cb) {
            var plan = answers[Math.min(calls.length, answers.length - 1)];
            calls.push({ method: method, path: p, cmd: JSON.parse(body).cmd, timeout: timeout });
            if (plan.silent) { setTimeout(function () { cb(new Error("timeout"), 0, ""); }, 5); return; }
            if (plan.status) { setTimeout(function () { cb(null, plan.status, "no"); }, 5); return; }
            setTimeout(function () { cb(null, 200, plan.text || "{}"); }, plan.ms || 5);
        }
    };
    ctx.global = ctx;
    vm.runInNewContext(BLOCK + "\n;this.rootExec=rootExec;this.setSlow=function(v){SLOW_ANSWER_MS=v;};this.state=function(){return {rootUp:rootUp,rootUpAt:rootUpAt,lastRootAnswerAt:lastRootAnswerAt,lastRootAnswerMs:lastRootAnswerMs,rootRetries:rootRetries,rootNoAnswer:rootNoAnswer,heartbeatSlow:heartbeatSlow,lastExecOkAt:lastExecOkAt,lastExecMs:lastExecMs,full:ROOT_TIMEOUT_MS,light:LIGHT_PROBE_MS};};", ctx);
    return { calls: calls, rootExec: ctx.rootExec, state: ctx.state, setSlow: ctx.setSlow };
}

/* 1. the two waits, from the source of truth */
var m0 = make([{ ms: 5 }]);
check("a full root command waits 90 s", function () { assert.strictEqual(m0.state().full, 90000); });
check("the light periodic question waits 60 s", function () { assert.strictEqual(m0.state().light, 60000); });

/* 2. total silence on a FULL command: one call only, no repeat (a full command may have run) */
var got2 = null, m2 = make([{ silent: true }]);
m2.rootExec("echo hi", 90000, function (err, status, text, meta) { got2 = { err: err, status: status, meta: meta }; });
check("a root call returns before the answer arrives", function () { assert.strictEqual(got2, null); });

setTimeout(function () {
    check("a full command is not repeated (one call)", function () { assert.strictEqual(m2.calls.length, 1); });
    check("it waits the full 90 s", function () { assert.strictEqual(m2.calls[0].timeout, 90000); });
    check("the caller is told this was no answer at all", function () {
        assert.ok(got2 && got2.meta && got2.meta.noAnswer === true, "noAnswer flag");
    });
    check("silence is counted, not hidden", function () {
        var st = m2.state();
        assert.strictEqual(st.rootNoAnswer, 1);
        assert.strictEqual(st.rootUp, false);
    });
    part2b();
}, 80);

/* 2b. the harmless light probe IS repeated once - that is the only place a repeat is allowed */
function part2b() {
    var m = make([{ silent: true }]);
    m.rootExec("true", 60000, function () {}, true);
    setTimeout(function () {
        check("the light probe is retried exactly once", function () { assert.strictEqual(m.calls.length, 2); });
        check("and it keeps the light 60 s wait", function () { assert.strictEqual(m.calls[0].timeout, 60000); });
        part2c();
    }, 80);
}

/* 2c. one root command at a time: a second call while one is in flight waits, it does not go out beside it */
function part2c() {
    var m = make([{ ms: 120, text: '{"output":"ok"}' }]);
    var done1 = 0, done2 = 0;
    m.rootExec("echo one", 90000, function () { done1++; });
    m.rootExec("echo two", 90000, function () { done2++; });
    check("the second command did not go out while the first was in flight", function () { assert.strictEqual(m.calls.length, 1); });
    setTimeout(function () {
        check("both commands were answered", function () { assert.strictEqual(done1, 1); assert.strictEqual(done2, 1); });
        check("and they went out one after the other, never together", function () { assert.strictEqual(m.calls.length, 2); });
        part3();
    }, 400);
}

/* 3. a slow but real answer: one call only, counted as slow, and the root is stored as up */
function part3() {
    var m = make([{ ms: 300, text: '{"output":"ok"}' }]);
    m.setSlow(100);      /* a 300 ms answer counts as slow for this test, so nothing waits 20 s */
    m.rootExec("echo hi", 90000, function (err, status, text, meta) {
        check("a slow answer is not retried (one call)", function () { assert.strictEqual(m.calls.length, 1); });
        check("a slow answer is not a failure", function () { assert.strictEqual(!!err, false); assert.strictEqual(status, 200); });
        check("a slow answer is counted as slow", function () {
            var st = m.state();
            assert.strictEqual(st.heartbeatSlow, 1);
            assert.strictEqual(st.rootNoAnswer, 0);
        });
        check("the first success is stored, with its time and length", function () {
            var st = m.state();
            assert.strictEqual(st.rootUp, true);
            assert.ok(st.rootUpAt > 0, "rootUpAt");
            assert.ok(st.lastRootAnswerAt > 0, "lastRootAnswerAt");
            assert.ok(st.lastRootAnswerMs >= 250, "lastRootAnswerMs " + st.lastRootAnswerMs);
            assert.ok(st.lastExecOkAt > 0, "lastExecOkAt");
        });
        part4();
    });
}

/* 4. a refusal (500) is a failure, and a failure is not retried */
function part4() {
    var m = make([{ status: 500 }]);
    m.rootExec("echo hi", 90000, function (err, status) {
        check("a refused command is not retried", function () { assert.strictEqual(m.calls.length, 1); });
        check("a refusal leaves the root marked not up", function () { assert.strictEqual(m.state().rootUp, false); });
        check("a refusal is not counted as silence", function () { assert.strictEqual(m.state().rootNoAnswer, 0); });
        finish();
    });
}

function finish() {
    /* v8.9.349: a forwardToVetro that never answers must not hold the one channel for ever */
    check("a watchdog releases a stuck root call", function () {
        assert.ok(/var guardMs = \(Number\(job\.timeout\) \|\| 90000\) \+ 15000;/.test(BLOCK), "the guard is the job's own timeout plus 15 s");
        assert.ok(/if \(settled\) return;\s*\n\s*settled = true;\s*\n\s*rootInFlight = false;/.test(BLOCK), "the guard clears the channel");
        assert.ok(/if \(job\.cb\) job\.cb\(new Error\("no answer at all"\), 0, "", \{ ms: msW, noAnswer: true/.test(BLOCK), "and answers the caller as silence");
    });
    check("a late answer from the stuck call is ignored, not counted twice", function () {
        assert.ok(/if \(settled\) return;          \/\* v8\.9\.349: the watchdog has already answered this job \*\//.test(BLOCK));
        assert.ok(/try \{ clearTimeout\(guard\); \} catch \(eCG\) \{\}/.test(BLOCK));
    });
    check("the watchdog is counted where the queue is reported", function () {
        assert.ok(/rootWatchdog\+\+/.test(BLOCK));
        assert.ok(/watchdog: rootWatchdog/.test(BLOCK));
    });
console.log("root-call: " + passed + " passed, " + failed + " failed");
    process.exit(failed ? 1 : 0);
}
