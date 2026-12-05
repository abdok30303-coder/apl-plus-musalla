/* v8.9.130 acceptance condition, set by the owner: while Settings › HDMI Cover is off, an HDMI tile opens
   exactly the way it did in 8.9.129 - the same payload, the same call, the same message, nothing else. The
   cover only ever runs when the setting is on, and the setting is off until the owner turns it on. */
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var s = fs.readFileSync(path.join(__dirname, "..", "app", "js", "sources.js"), "utf8");
var i = s.indexOf("function switchTo(c)"), j = s.indexOf("function cardHtml(c)");
assert(i > 0 && j > i, "switchTo is found");

function run(o) {
    o = o || {};
    var calls = [], toasts = [], coverCalls = [], steps = [], prefs = o.prefs || {};
    var ctx = {
        sys: {
            PREVIEW: !!o.preview,
            pref: function (k) { return prefs[k]; },
            switchSource: function (p) { calls.push(p); return Promise.resolve(true); },
            noteSourceStep: function (st, info) { steps.push({ stage: st, info: info }); }
        },
        APL: {
            t: function (t, p) { if (!p) return t; return String(t).replace(/\{(\w+)\}/g, function (m, k) { return p[k] !== undefined ? p[k] : m; }); },
            toast: function (m, quiet) { toasts.push({ m: m, quiet: !!quiet }); },
            hdmiCover: o.noCoverModule ? undefined : {
                open: function (c, fallback) { coverCalls.push({ c: c, fallback: fallback }); }
            }
        },
        String: String, Promise: Promise, Number: Number
    };
    vm.runInNewContext(s.slice(i, j) + "; this.switchTo = switchTo;", ctx);
    return Promise.resolve(ctx.switchTo(o.tile)).then(function () {
        return { calls: calls, toasts: toasts, coverCalls: coverCalls, steps: steps };
    });
}

var HDMI = { id: "hdmi1", type: "HDMI", number: 1, port: "HDMI1", sourceType: 13, name: "PC" };
var TV = { id: "tv", type: "TV", number: 1, sourceType: 0, name: "TV" };

(async function () {
    /* 1. the default screen: the setting is off, so the route is 8.9.129's, field for field */
    var a = await run({ tile: HDMI });
    assert.strictEqual(a.calls.length, 1, "the input is opened the usual way, once");
    assert.strictEqual(a.coverCalls.length, 0, "the cover is not touched");
    /* the payload is made inside the module's own context, so it is compared as data, not by prototype */
    assert.strictEqual(JSON.stringify(a.calls[0]), JSON.stringify({ sourceType: 13, type: "HDMI", number: "1", port: "HDMI1", label: "PC" }),
        "the same payload the input route has always been given");
    assert.strictEqual(a.toasts.length, 1, "one message");
    assert.strictEqual(a.toasts[0].m, "Switching to PC…", "the same message as before");
    assert.strictEqual(a.toasts[0].quiet, true, "and it is the quiet one, as before");

    /* 1b. off is off even with the module loaded and the code set: only the setting decides */
    var b = await run({ tile: HDMI, prefs: { hdmiCover: false } });
    assert.strictEqual(b.coverCalls.length, 0, "a stored false is still off");
    assert.strictEqual(b.calls.length, 1, "and the usual route runs");

    /* 1c. a non-HDMI tile is never covered, whatever the setting says */
    var c = await run({ tile: TV, prefs: { hdmiCover: true } });
    assert.strictEqual(c.coverCalls.length, 0, "the TV tile is not an input to cover");
    assert.strictEqual(c.calls.length, 1, "it opens the usual way");

    /* 1d. no cover module on this build: the setting cannot do anything and the route is the old one */
    var d = await run({ tile: HDMI, prefs: { hdmiCover: true }, noCoverModule: true });
    assert.strictEqual(d.calls.length, 1, "without the module the input still opens");
    assert.strictEqual(d.toasts.length, 1, "with the usual message");

    /* 1e. Preview mode is untouched too: nothing switches, and nothing is covered */
    var e = await run({ tile: HDMI, prefs: { hdmiCover: true }, preview: true });
    assert.strictEqual(e.calls.length, 0, "preview does not switch");
    assert.strictEqual(e.coverCalls.length, 0, "preview does not cover");

    /* 2. and only with the setting on does the cover take over - the usual route is held back as the fallback */
    var f = await run({ tile: HDMI, prefs: { hdmiCover: true } });
    assert.strictEqual(f.coverCalls.length, 1, "the cover is asked to open the input");
    assert.strictEqual(f.calls.length, 0, "the usual route has not run yet");
    assert.strictEqual(JSON.stringify(f.coverCalls[0].c), JSON.stringify(HDMI), "the cover gets the tile itself");
    f.coverCalls[0].fallback();
    await new Promise(function (r) { setImmediate(r); });
    assert.strictEqual(f.calls.length, 1, "the fallback is the same usual route, run when the cover cannot be shown");
    assert.strictEqual(JSON.stringify(f.calls[0]), JSON.stringify({ sourceType: 13, type: "HDMI", number: "1", port: "HDMI1", label: "PC" }),
        "and it is the identical payload");

    /* 3. the tile press is written into the log either way, so a press that never reaches the switch is visible */
    assert(a.steps.some(function (x) { return x.stage === "tile-pressed"; }), "the press is recorded with the cover off");
    assert(f.steps.some(function (x) { return x.stage === "tile-pressed"; }), "and with it on");
})();

console.log("hdmi-cover-off-route: the input route is unchanged while the cover is off");
