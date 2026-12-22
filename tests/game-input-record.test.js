/* node tests/game-input-record.test.js - v8.9.190
   Game Mode kept per input. What this test holds:
     1. The key is built from VIDEOSOURCE as the screen names it: type "HDMI" (text) and the port in number. The 8.9.189
        code read Number(source.type), which is NaN on every real answer, so nothing was ever remembered.
     2. Only HDMI 1 to 4 keep a Game Mode; the tuner and anything else do not.
     3. rememberKey writes a COPY of the map - pref() may hand back the DEFAULTS object itself.
     4. inputKey answers null instead of throwing when the screen does not say, and never hangs past its bound.
     5. The switch applies Game Mode only inside the "Game Mode on HDMI" master switch, and an input recorded as off is
        the only thing that turns it off. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var sys = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");

var a = sys.indexOf("    /* v8.9.190: the input that is open, as a key of its own.");
var b = sys.indexOf("    /* The screen's other settings:");
assert(a > 0 && b > a, "the game block is where the test expects it");
var code = sys.slice(a, b) + "\nthis.gameKeyOf = gameKeyOf; this.game = game;";

function world(opts) {
    opts = opts || {};
    var w = {
        PREVIEW: false, Promise: Promise, JSON: JSON, Error: Error, Object: Object,
        setTimeout: setTimeout, clearTimeout: clearTimeout,
        APL: { t: function (s) { return s; } },
        DEFAULTS: { gameWanted: false, gameInputs: {}, gameOnHdmi: true },
        pref: function (k) { return w.store[k]; },
        setPref: function (k, v) { w.writes.push([k, v]); w.store[k] = v; },
        readCurrentSource: function () { return opts.source ? opts.source() : Promise.resolve({ known: false }); },
        tvExec: function () { return Promise.resolve({ output: "1\n0" }); },
        AVOC: "avoc", answerValue: function (s) { return parseInt(s, 10); }, tvCache: null,
        store: Object.assign({}, w0), writes: []
    };
    w.window = w; w.global = w;
    vm.runInNewContext(code, w);
    return w;
}
var w0 = { gameWanted: false, gameInputs: {}, gameOnHdmi: true };

async function main() {
    /* 1. the real shape of a VIDEOSOURCE answer */
    var w1 = world();
    assert.strictEqual(w1.gameKeyOf({ type: "HDMI", number: 1 }), "IN13", "HDMI 1 is Samsung's input 13");
    assert.strictEqual(w1.gameKeyOf({ type: "HDMI", number: 4 }), "IN16", "HDMI 4 is input 16");
    assert.strictEqual(w1.gameKeyOf({ type: "hdmi", number: 2 }), "IN14", "the type is compared without case");
    /* 2. what keeps no Game Mode */
    assert.strictEqual(w1.gameKeyOf({ type: "TV", number: 1 }), null, "the tuner keeps none");
    assert.strictEqual(w1.gameKeyOf({ type: "HDMI", number: 5 }), null, "there is no HDMI 5");
    assert.strictEqual(w1.gameKeyOf({ type: "HDMI" }), "IN13", "a missing number means the first port, as inputOf does");
    assert.strictEqual(w1.gameKeyOf(null), null, "nothing said, nothing kept");

    /* 3. inputKey reads the source and names the input */
    var w3 = world({ source: function () { return Promise.resolve({ known: true, source: { type: "HDMI", number: 3 } }); } });
    assert.strictEqual(await w3.game.inputKey(), "IN15", "HDMI 3");
    var w3b = world({ source: function () { return Promise.reject(new Error("no answer")); } });
    assert.strictEqual(await w3b.game.inputKey(), null, "a refusal is null, not a throw");
    var w3c = world({ source: function () { return Promise.resolve({ known: false, why: "no answer" }); } });
    assert.strictEqual(await w3c.game.inputKey(), null, "an answer that names no source is null");

    /* 4. rememberKey writes a copy, never the DEFAULTS object */
    var defaults = w0.gameInputs;
    var w4 = world();
    w4.store.gameInputs = defaults;
    assert.strictEqual(w4.game.rememberKey("IN14", true), true, "the choice is kept");
    assert.strictEqual(w4.writes.length, 1, "one write");
    assert.strictEqual(w4.writes[0][0], "gameInputs");
    assert.strictEqual(JSON.stringify(w4.writes[0][1]), '{"IN14":true}', "the map holds this input");
    assert.strictEqual(JSON.stringify(defaults), "{}", "the DEFAULTS object is untouched");
    assert.notStrictEqual(w4.writes[0][1], defaults, "and what was written is a different object");
    /* an existing record for another input survives */
    var w4b = world();
    w4b.store.gameInputs = { IN13: false };
    w4b.game.rememberKey("IN16", true);
    assert.strictEqual(JSON.stringify(w4b.writes[0][1]), '{"IN13":false,"IN16":true}', "the other input keeps its own");
    assert.strictEqual(w4b.game.rememberKey(null, true), false, "no input, nothing written");
    assert.strictEqual(w4b.writes.length, 1, "and no second write");

    /* 5. the switch: master switch first, then the input's own record */
    assert.ok(/if \(!quiet && isHdmi && pref\("gameOnHdmi"\) !== false\) \{/.test(sys),
        "Game Mode on HDMI is the master switch");
    assert.ok(/var gRec = \(pref\("gameInputs"\) \|\| \{\}\)\["IN" \+ n\];/.test(sys), "the input's own record is read");
    assert.ok(/var gWant = \(gRec !== false\);/.test(sys), "a record of off is the only thing that turns it off");
    assert.ok(sys.indexOf('gRec === true || (gRec === undefined') < 0,
        "a record of on no longer beats the master switch being off");
    var m = sys.match(/if \(!quiet && isHdmi && pref\("gameOnHdmi"\) !== false\) \{\n\s+var gWant = \(gRec !== false\);\n\s+try \{ game\.set\(gWant\)\.catch\(function \(\) \{\}\); \} catch \(e\) \{\}\n\s+\}/);
    assert.ok(m, "the whole Game Mode call sits inside the master switch, unawaited, in a try");

    /* 6. v8.9.191: the save waits for the input read. The read starts before the command, but a 200 ms AVOC round trip
       beats a 1.5 s VIDEOSOURCE read, and reading a captured variable at save time told the owner "not on an input"
       while he was on one. Both callers must hang the save off the read promise, not off a variable. */
    var sets = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings.js"), "utf8");
    var cc = fs.readFileSync(path.join(__dirname, "..", "app", "js", "controlcenter.js"), "utf8");
    assert.ok(/gKeyP = sys\.game\.inputKey \(/.test(sets) || /gKeyP = sys\.game\.inputKey \?/.test(sets), "the settings row starts the read before the command");
    assert.ok(/gKeyP\.then\(save/.test(sets), "and saves only when the read answers");
    assert.ok(sets.indexOf("var gKey = null") < 0, "no captured variable is read at save time any more");
    assert.ok(/gKeyP\.then\(saveC/.test(cc), "the Control Center tile waits the same way");
    assert.ok(/readCurrentSource\(1500\)/.test(sys), "the read is bounded at 1.5 s, so the wait is short");

    console.log("PASS: Game Mode per input - key from VIDEOSOURCE, copy of the map, master switch first");
}
main().catch(function (e) { console.error("FAIL", e && e.message); process.exit(1); });
