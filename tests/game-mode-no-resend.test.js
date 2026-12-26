/* node tests/game-mode-no-resend.test.js - v8.9.315
   Game Mode already on, and an HDMI input is opened from the launcher: the launcher used to send
   AVOC SetGameMode again on every single HDMI switch, because set() never compared the screen's
   answer with what was asked for. On this screen each of those is a shell call through Vetro
   (12-30 s, sometimes refused) that lands right after the input hand-off - the only thing the
   launcher still writes to the TV in that moment. His report: the input does not open while Game
   Mode is on. This test runs the real game object out of js/system.js against a stubbed tvExec and
   holds both halves: nothing is sent when the screen already agrees, and the real call is still
   made when it does not. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");

function between(from, to) {
    var a = SRC.indexOf(from);
    assert.ok(a > 0, "found: " + from);
    var b = SRC.indexOf(to, a);
    assert.ok(b > a, "end of: " + from);
    return SRC.slice(a, b);
}

/* the three real pieces the game object needs: the AVOC command, the answer reader, and itself */
var block = [
    between('var AVOC = "busctl', "\n    var PICTURE = ["),
    between("function answerValue(", "\n    var MOCK_TV = ["),
    between("var game = {", "\n    };\n    /* The screen's other settings") + "\n};"
].join("\n");

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail !== undefined ? "  ->  " + detail : "")); }
}

/* One sandbox per scenario: pref store, and a tvExec that records every command it is given. */
function load(opts) {
    var o = opts || {};
    var prefs = Object.assign({}, o.prefs || {});
    var sent = [];
    var ctx = {
        PREVIEW: false,
        Promise: Promise,
        console: console,
        APL: { t: function (s) { return s; } },
        pref: function (k) { return prefs[k]; },
        setPref: function (k, v) { prefs[k] = v; },
        tvExec: function (cmd) {
            sent.push(cmd);
            if (cmd.indexOf("SetGameMode") !== -1) return Promise.resolve({ output: "ii 1 0\nii " + (o.after === undefined ? 1 : o.after) + " 0\n" });
            return Promise.resolve({ output: "ii " + (o.available === false ? 0 : 1) + " 0\nii " + (o.on ? 1 : 0) + " 0\n" });
        }
    };
    ctx.global = ctx;
    vm.runInNewContext(block + "\n;this.game=game;", ctx);
    return { game: ctx.game, sent: sent, prefs: prefs };
}

(async function () {
    /* 1. Already on, asked for on: nothing at all goes to the TV. */
    var a = load({ on: true });
    var r1 = await a.game.set(true);
    check("game mode already on, asked for on: nothing is sent", a.sent.length === 1 && a.sent[0].indexOf("SetGameMode") < 0, a.sent.length + " " + JSON.stringify(a.sent));
    check("and the answer says it is on", r1 && r1.on === true && r1.available === true, JSON.stringify(r1));
    check("only the read went out (CheckGameMode + GetGameMode)", /CheckGameMode/.test(a.sent[0] || "") && /GetGameMode/.test(a.sent[0] || ""), a.sent[0]);

    /* 2. Already off, asked for off: nothing either. */
    var b = load({ on: false });
    var r2 = await b.game.set(false);
    check("game mode already off, asked for off: nothing is sent", b.sent.length === 1 && b.sent[0].indexOf("SetGameMode") < 0, JSON.stringify(b.sent));
    check("and the answer says it is off", r2 && r2.on === false, JSON.stringify(r2));

    /* 3. Off, asked for on: the real call still goes out, once. */
    var c = load({ on: false, after: 1 });
    var r3 = await c.game.set(true);
    var sets = c.sent.filter(function (x) { return x.indexOf("SetGameMode") !== -1; });
    check("game mode off, asked for on: SetGameMode is sent once", sets.length === 1, JSON.stringify(c.sent));
    check("and it asks for on", /SetGameMode ii 1 1/.test(sets[0] || ""), sets[0]);
    check("and the answer says it is on", r3 && r3.on === true, JSON.stringify(r3));

    /* 4. On, asked for off: sent once, asking for off. */
    var d = load({ on: true, after: 0 });
    var r4 = await d.game.set(false);
    var sets2 = d.sent.filter(function (x) { return x.indexOf("SetGameMode") !== -1; });
    check("game mode on, asked for off: SetGameMode is sent once, asking for off", sets2.length === 1 && /SetGameMode ii 1 0/.test(sets2[0] || ""), sets2[0]);
    check("and the answer says it is off", r4 && r4.on === false, JSON.stringify(r4));

    /* 5. The screen says Game Mode is not available (no input shown yet): the request is held, not sent. */
    var e = load({ available: false });
    var r5 = await e.game.set(true);
    check("not available: nothing is sent", e.sent.filter(function (x) { return x.indexOf("SetGameMode") !== -1; }).length === 0, JSON.stringify(e.sent));
    check("the request is held for the next input", e.prefs.gameWanted === true && r5.pending === true, JSON.stringify(e.prefs) + " " + JSON.stringify(r5));

    /* 6. The switch still applies it after the input really opened, and still never waits for it. */
    var sw = between("function switchSource", "/* Apps running right now");
    var i = sw.indexOf('pref("gameOnHdmi") !== false');
    check("an HDMI switch still asks for Game Mode after the input opened", i > 0 && /game\.set\(gWant\)\.catch/.test(sw), i);
    check("and still does not wait for it", /game\.set\(gWant\)\.catch\(function \(\) \{\}\);/.test(sw), sw.slice(i, i + 260).replace(/\s+/g, " "));

    console.log((fail ? "FAIL " : "") + "game-mode-no-resend: " + pass + " passed, " + fail + " failed");
    process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log("FAIL game-mode-no-resend threw: " + (e && e.stack || e)); process.exit(1); });
