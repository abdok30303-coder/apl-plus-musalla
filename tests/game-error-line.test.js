/* node tests/game-error-line.test.js - v8.9.378
   Main, 30 Dec: the game-mode error record was written on every failure and read by no screen - a record nobody reads is
   the same fault as a button that does nothing. It is one line on the diagnostic screen now. What this test holds:
     1. The line reads the same record the writer writes.
     2. An error written shows up on the line, with its time and its reason.
     3. With nothing written, the line says there are no errors.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var sys = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");
var tree = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");

/* the reader is the one exported on the API, and it is the function that reads GAME_ERR_KEY */
assert.ok(/gameError: storedGameError/.test(sys), "the record's reader is on the API");
var a = sys.indexOf("    function storedGameError() {");
var nextFn = sys.indexOf("\n    function ", a + 10);
var fn = sys.slice(a, nextFn > 0 ? nextFn : a + 400);

/* the screen line, taken as it is written */
var m = /info\(APL\.t\("Last game mode error"\), function \(\) \{([\s\S]*?)\}, APL\.t\(/.exec(tree);
assert.ok(m, "the line is on the diagnostic screen");
var lineBody = m[1];

function run(store) {
    var ctx = {
        JSON: JSON, String: String, Number: Number, Date: Date,
        global: { localStorage: { getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; } } },
        GAME_ERR_KEY: "apl.gameErr",
        APL: { t: function (s, v) { return v ? s.replace(/\{(\w+)\}/g, function (x, k) { return v[k]; }) : s; },
               sys: { gameError: null } }
    };
    vm.runInNewContext(fn + "\nthis.read = storedGameError;", ctx);
    ctx.APL.sys.gameError = ctx.read;
    vm.runInNewContext("this.line = function () {" + lineBody + "};", ctx);
    return ctx.line();
}

/* 3. nothing written */
assert.strictEqual(run({}), "No errors recorded", "with nothing written the line says so");

/* 2. an error written shows up, with its time and its reason */
var when = Date.now();
var shown = run({ "apl.gameErr": JSON.stringify({ at: when, why: "HDMI lock refused the call" }) });
assert.ok(/HDMI lock refused the call/.test(shown), "the reason is on the line: " + shown);
assert.ok(/^\d\d:\d\d:\d\d · /.test(shown), "and the time: " + shown);

/* 4. the reason is safe: a record carrying a path or a token is shown as its kind, never raw */
var dirty = run({ "apl.gameErr": JSON.stringify({ at: Date.now(), why: "/opt/usr/home/owner/share/token=SECRET-123 refused" }) });
assert.ok(dirty.indexOf("SECRET-123") === -1, "the token value is not on the line: " + dirty);
assert.ok(dirty.indexOf("/opt/usr") === -1, "nor the path: " + dirty);
assert.ok(/an access error \(details hidden\)/.test(dirty), "it is shown as its kind: " + dirty);
var pathy = run({ "apl.gameErr": JSON.stringify({ at: Date.now(), why: "cannot open /opt/usr/home/owner/APL/bg/x.sh" }) });
assert.ok(pathy.indexOf("/opt/usr") === -1, "a plain path is not shown either: " + pathy);
assert.ok(/a file or path error \(details hidden\)/.test(pathy), "it is shown as a path error: " + pathy);

console.log("game-error-line: ok");
