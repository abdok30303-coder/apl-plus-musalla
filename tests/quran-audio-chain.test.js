/* v8.9.108 (review 1): the TV closes the AudioContext when it sleeps. A chained ayah scheduled on the old context
   never fires onended, so the queue stayed full and the recitation went silent while the screen said "playing".
   These tests run the two pieces that notice and repair it: wakeCtx (a closed context is rebuilt) and
   chainWatchdog (a dead queue is dropped and the current ayah restarts from the element). */
var fs = require("fs");
var src = fs.readFileSync(__dirname + "/../app/js/quran-audio.js", "utf8");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }
var wakeSrc = src.match(/function wakeCtx\(\) \{[\s\S]*?\n    \}/)[0];
var dogSrc = src.match(/function chainWatchdog\(\) \{[\s\S]*?\n    \}/)[0];

/* --- a fake AudioContext world --- */
function world(state) {
    var w = { ctx: null, built: 0, halted: 0, resumed: 0, played: 0, chainQ: [], chainResume: false, isPlaying: true, chainGain: "gain" };
    function FakeCtx() { this.state = state; this.resume = function () { w.resumed++; if (this.state === "suspended") this.state = "running"; }; }
    w.getCtx = function () { if (w.ctx !== null) return w.ctx || null; w.built++; w.ctx = new FakeCtx(); return w.ctx; };
    w.haltChain = function () { w.halted++; w.chainQ = []; };
    w.playCurrentAyah = function () { w.played++; };
    var scope = new Function("getCtx", "haltChain", "playCurrentAyah",
        "var ctx = null, chainGain = null, chainQ = [], chainResume = false, isPlaying = true;" + wakeSrc + dogSrc +
        "; return {wake: wakeCtx, dog: chainWatchdog, set: function (k, v) { if (k === 'ctx') ctx = v; if (k === 'chainQ') chainQ = v; if (k === 'isPlaying') isPlaying = v; }," +
        " get: function (k) { return k === 'ctx' ? ctx : (k === 'chainQ' ? chainQ : (k === 'chainResume' ? chainResume : (k === 'isPlaying' ? isPlaying : chainGain))); }};"
    );
    var m = scope(w.getCtx, w.haltChain, w.playCurrentAyah);
    w.api = m;
    return w;
}

/* 1. a suspended context is resumed, exactly as before */
var w1 = world("suspended"); w1.ctx = new (function () { this.state = "suspended"; this.resume = function () { w1.resumed++; this.state = "running"; }; })();
w1.api.wake(); ok(w1.resumed === 1 && w1.ctx.state === "running", "a suspended context is resumed");
ok(w1.halted === 0, "and nothing is thrown away");

/* 2. a closed context is dropped, the dead chain is halted, and a new context is built */
var w2 = world("closed"); w2.api.set("ctx", { state: "closed", resume: function () {} }); w2.api.set("chainQ", [{ src: {} }]);
w2.api.wake();
ok(w2.ctx !== null && w2.ctx.state === "closed" && w2.built >= 1, "a closed context is replaced with a fresh one (" + w2.built + ")");
ok(w2.api.get("chainGain") === null, "the gain node of the dead context is dropped");
ok(w2.halted === 1, "the dead chain is halted on the spot");

/* 3. the watchdog leaves a healthy chain alone */
var w3 = world("running"); w3.api.set("ctx", { state: "running" }); w3.api.set("chainQ", [{ src: {} }]);
ok(w3.api.dog() === "" && w3.halted === 0 && w3.played === 0, "a running chain is left alone");

/* 4. a dead chain is dropped and the ayah restarts from the element */
var w4 = world("closed"); w4.api.set("ctx", { state: "closed" }); w4.api.set("chainQ", [{ src: {} }, { src: {} }]);
var why = w4.api.dog();
ok(why === "closed", "the watchdog reports the context state (" + why + ")");
ok(w4.halted === 1, "the dead queue is dropped (haltChain, which empties chainQ, is called once)");
ok(w4.played === 1, "the current ayah restarts from the element, so sound comes back");
ok(w4.api.get("chainResume") === true, "and resuming replays the ayah rather than skipping it");

/* 5. an empty queue is not touched (paused or finished playback) */
var w5 = world("closed"); w5.api.set("ctx", { state: "closed" }); w5.api.set("chainQ", []);
ok(w5.api.dog() === "" && w5.halted === 0 && w5.played === 0, "an empty queue is not touched");

/* 6. no context at all (Web Audio missing) is not treated as dead */
var w6 = world("running"); w6.api.set("ctx", false); w6.api.set("chainQ", []);
ok(w6.api.dog() === "", "no context and no queue is a quiet no-op");

/* 7. the watchdog is actually registered with the shared timer, and it runs while the page is hidden */
ok(/quran-audio-chain-watch", 5000, chainWatchdog, \{ hidden: true \}/.test(src), "the watchdog is on the shared timer every five seconds, hidden included");
console.log(fails ? ("FAILED " + fails) : "PASS: a closed AudioContext is rebuilt and a dead chain restarts the ayah");
process.exit(fails ? 1 : 0);
