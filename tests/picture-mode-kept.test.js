/* v8.9.121: Keep Picture Mode: put the viewer's mode back once after a power cut, never in Game Mode, never twice. */
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var A = path.join(__dirname, "..", "app");
var sys = fs.readFileSync(path.join(A, "js", "system.js"), "utf8");
var i = sys.indexOf("/* v8.9.121: a power cut at the wall"), j = sys.indexOf("if (!PREVIEW && global.document) setTimeout(restorePicture, 25000);");
assert(i > 0 && j > i, "the block is there");
var code = sys.slice(i, j + 66);
assert(/pictureKept: false,/.test(sys), "off by default");

var GAME = 458769, DYN = 65536, STD = 65537, MOVIE = 65538;
function run(o) {
    var calls = [], reads = 0;
    var ctx = {
        PREVIEW: !!o.preview, tz: o.tz === false ? null : {}, noVetro: !!o.noVetro,
        pref: function (k) { return (o.prefs || {})[k]; }, prefs: o.prefs || {},
        global: { document: o.doc === false ? null : {}, APL_START_GAP: o.gap },
        GAME_PICTURE: GAME, save: function () {},
        setTimeout: function (f) { if (o.runNow) f(); },
        tvSettings: function () { reads++; return Promise.resolve([{ id: "backlight", value: 20 }, { id: "pictureMode", value: o.cur }]); },
        setPictureMode: function (v) { calls.push(v); return Promise.resolve(v); }
    };
    vm.runInNewContext(code + "; this.restorePicture = restorePicture; this.rememberPicture = rememberPicture;", ctx);
    return { ctx: ctx, calls: calls, reads: function () { return reads; } };
}
function tick() { return new Promise(function (r) { setTimeout(r, 10); }); }

(async function () {
    /* a power cut: gap 15 min, the screen came back on Dynamic, the viewer had Movie */
    var a = run({ prefs: { pictureKept: true, pictureWanted: MOVIE }, gap: 900, cur: DYN });
    a.ctx.restorePicture(); await tick();
    assert.deepStrictEqual(a.calls, [MOVIE], "the mode comes back once");

    /* a reload or a short trip to an app: nothing */
    var b = run({ prefs: { pictureKept: true, pictureWanted: MOVIE }, gap: 60, cur: DYN });
    b.ctx.restorePicture(); await tick();
    assert.deepStrictEqual(b.calls, [], "no power cut, no change");
    assert.strictEqual(b.reads(), 0, "and the screen is not even asked");

    /* already the wanted mode: nothing */
    var c = run({ prefs: { pictureKept: true, pictureWanted: MOVIE }, gap: 900, cur: MOVIE });
    c.ctx.restorePicture(); await tick();
    assert.deepStrictEqual(c.calls, [], "already right");

    /* Game Mode is running: the input's own mode is left alone */
    var d = run({ prefs: { pictureKept: true, pictureWanted: MOVIE }, gap: 900, cur: GAME });
    d.ctx.restorePicture(); await tick();
    assert.deepStrictEqual(d.calls, [], "never over Game Mode");

    /* the feature is off (the default), or nothing was remembered, or no Vetro, or the PC preview */
    var e = run({ prefs: { pictureWanted: MOVIE }, gap: 900, cur: DYN });
    e.ctx.restorePicture(); await tick();
    assert.deepStrictEqual(e.calls, [], "off by default");
    assert.strictEqual(e.reads(), 0, "and it costs nothing");
    var f = run({ prefs: { pictureKept: true }, gap: 900, cur: DYN });
    f.ctx.restorePicture(); await tick();
    assert.deepStrictEqual(f.calls, [], "nothing remembered yet");
    var g = run({ prefs: { pictureKept: true, pictureWanted: MOVIE }, gap: 900, cur: DYN, noVetro: true });
    g.ctx.restorePicture(); await tick();
    assert.deepStrictEqual(g.calls, [], "no Vetro, no screen settings");
    var h = run({ prefs: { pictureKept: true, pictureWanted: MOVIE }, gap: 900, cur: DYN, preview: true });
    h.ctx.restorePicture(); await tick();
    assert.deepStrictEqual(h.calls, [], "not in the PC preview");

    /* one attempt per start, however many times it is called */
    var k = run({ prefs: { pictureKept: true, pictureWanted: MOVIE }, gap: 900, cur: DYN });
    k.ctx.restorePicture(); k.ctx.restorePicture(); k.ctx.restorePicture(); await tick();
    assert.deepStrictEqual(k.calls, [MOVIE], "one attempt per start");

    /* the timer at start-up is the only caller, 25 s in */
    var m = run({ prefs: { pictureKept: true, pictureWanted: MOVIE }, gap: 900, cur: DYN, runNow: true });
    await tick();
    assert.deepStrictEqual(m.calls, [MOVIE], "it runs by itself at start-up");

    /* what is remembered: a real mode, never Game Mode */
    var n = run({ prefs: {} });
    n.ctx.rememberPicture(MOVIE);
    assert.strictEqual(n.ctx.prefs.pictureWanted, MOVIE, "the mode is remembered");
    var q = run({ prefs: { pictureWanted: MOVIE } });
    q.ctx.rememberPicture(GAME);
    assert.strictEqual(q.ctx.prefs.pictureWanted, MOVIE, "Game Mode is not remembered as the viewer's choice");

    /* the Settings row is there, in the Picture menu, next to Picture Mode */
    var tree = fs.readFileSync(path.join(A, "js", "settings-tree.js"), "utf8");
    assert(/toggle\(APL\.t\("Keep Picture Mode"\), "pictureKept",/.test(tree), "the row exists");
    assert(tree.indexOf("Keep Picture Mode") > tree.indexOf('type: "tvmode"'), "right under Picture Mode");
    console.log("ok   Keep Picture Mode: once after a power cut, never over Game Mode, off by default");
})().catch(function (e) { console.error(e); process.exit(1); });
