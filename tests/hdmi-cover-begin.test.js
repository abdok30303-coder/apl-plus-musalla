/* v8.9.130 (review): the cover's opening sequence, on its own.
   - the window is asked for in pixels, and the log records the rectangle it was asked for
   - no signal is not a failure: the cover stays up and says so
   - a signal with no readable picture (protected or black) is not a failure either: the cover stays up
   - only the window API refusing is a failure, and then the flag never says "covered" after the caller was
     told it failed */
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var s = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");
var i = s.indexOf("    var COVER_COLOURS"), j = s.indexOf("    function switchSource(target) {");
assert(i > 0 && j > i, "the cover block is found");

function run(o) {
    o = o || {};
    var steps = [], shown = [], hidden = 0, rects = [];
    var tv = {
        setSource: function (src, ok, err) { if (o.setFails) err(new Error("refused")); else ok(); },
        show: function (ok, err, rect, type, z) {
            rects.push({ rect: rect, type: type, z: z });
            if (o.showFails) err(new Error("show refused")); else ok();
        },
        hide: function (ok) { hidden++; ok(); },
        getSource: function () {
            if (o.noGetSource) throw new Error("no getSource");
            return typeof o.signal === "undefined" ? { type: "HDMI", number: 1 } : { type: "HDMI", number: 1, signal: o.signal };
        },
        getVideoResolution: function () { return o.resolution || { width: 0, height: 0 }; }
    };
    var ctx = {
        PREVIEW: false, Promise: Promise, Number: Number, String: String, Date: Date, JSON: JSON,
        setTimeout: function (f) { f(); },
        global: { innerWidth: 1920, innerHeight: 1080, screen: { width: 1920, height: 1080 } },
        tz: o.noApi ? {} : { tvwindow: tv },
        pref: function (k) { return { hdmiCoverDim: 40, hdmiCoverColor: "black" }[k]; },
        noteSourceStep: function (stage, info) { steps.push({ stage: stage, info: info }); },
        APL: { t: function (t) { return t; } },
        sourceTarget: function () { return { type: "HDMI", number: 1, code: 13 }; },
        resolveVideoSource: function (w) { return Promise.resolve({ type: w.type, number: w.number }); },
        releaseMediaForSource: function () { return Promise.resolve(); },
        sourceLabel: function () { return "HDMI1"; },
        errText: function (e) { return String((e && e.message) || e); }
    };
    vm.runInNewContext(s.slice(i, j) + "; this.coverBegin = coverBegin; this.coverShown = coverShown; this.coverEnd = coverEnd;", ctx);
    return { ctx: ctx, steps: steps, rects: rects, hidden: function () { return hidden; } };
}

(async function () {
    /* 1. pixels, MAIN, BEHIND, and a signal with a picture */
    var a = run({ signal: true, resolution: { width: 1920, height: 1080 } });
    var r = await a.ctx.coverBegin({ type: "HDMI", number: 1, sourceType: 13 });
    assert.strictEqual(r.picture, true, "a picture was read");
    assert.strictEqual(a.ctx.coverShown(), true, "the cover is up");
    assert.strictEqual(JSON.stringify(a.rects[0].rect), JSON.stringify(["0px", "0px", "1920px", "1080px"]), "the rectangle is in pixels");
    assert.strictEqual(a.rects[0].type, "MAIN", "the main window");
    assert.strictEqual(a.rects[0].z, "BEHIND", "behind the page");
    var check = a.steps.filter(function (x) { return x.stage === "overlay-check"; })[0];
    assert(check, "the check is logged");
    assert.strictEqual(check.info.signal, "yes", "the log says the signal");
    assert.strictEqual(check.info.rect, "0px,0px,1920px,1080px", "the log says the rectangle used");
    assert(check.info.resolution, "and the resolution it found");
    assert(a.steps.some(function (x) { return x.stage === "overlay-shown"; }), "and the result of the check");

    /* 2. v8.9.132 (owner's TV): nothing coming in means nothing is drawn at all, and the launcher stays.
       8.9.131 showed the window first and left the TV on Samsung's "no signal" with the launcher gone. */
    var b = run({ signal: false });
    var r2 = await b.ctx.coverBegin({ type: "HDMI", number: 1, sourceType: 13 });
    assert.strictEqual(r2.signal, false, "no signal is reported");
    assert.strictEqual(r2.kept, "launcher", "the launcher is what stays on screen");
    assert.strictEqual(b.ctx.coverShown(), false, "no window is left flagged as covering the screen");
    assert.strictEqual(b.rects.length, 0, "and no window was ever shown");
    assert(b.steps.some(function (x) { return x.stage === "overlay-nosignal-launcher"; }), "it is logged as the launcher being kept");

    /* 3. a signal with no readable picture: protected or black, which is the case the cover exists for */
    var c = run({ signal: true, resolution: { width: 0, height: 0 } });
    var r3 = await c.ctx.coverBegin({ type: "HDMI", number: 1, sourceType: 13 });
    assert.strictEqual(r3.picture, false, "no picture is reported");
    assert.strictEqual(c.ctx.coverShown(), true, "the cover STAYS UP: a protected picture is not a failure");
    assert(c.steps.some(function (x) { return x.stage === "overlay-signal-blocked"; }), "and it is logged as a blocked picture");

    /* 3b. the firmware will not say: same answer, stay covered */
    var d = run({ noGetSource: true, resolution: { width: 0, height: 0 } });
    var r4 = await d.ctx.coverBegin({ type: "HDMI", number: 1, sourceType: 13 });
    assert.strictEqual(r4.signal, null, "an unreadable signal is null, not false");
    assert.strictEqual(d.ctx.coverShown(), true, "and the cover still stays up");
    var chk = d.steps.filter(function (x) { return x.stage === "overlay-check"; })[0];
    assert.strictEqual(chk.info.signal, "unreadable", "the log says it could not be read");

    /* 4. the window API refuses: that IS a failure, and the flag must not say covered afterwards */
    var e = run({ showFails: true });
    var failed = false;
    await e.ctx.coverBegin({ type: "HDMI", number: 1, sourceType: 13 }).catch(function () { failed = true; });
    assert.strictEqual(failed, true, "a refused window rejects");
    assert.strictEqual(e.ctx.coverShown(), false, "and the flag is not left saying covered");

    /* 4b. no tvwindow at all: the same */
    var f = run({ noApi: true });
    var failed2 = false;
    await f.ctx.coverBegin({ type: "HDMI", number: 1, sourceType: 13 }).catch(function () { failed2 = true; });
    assert.strictEqual(failed2, true, "no window API rejects");
    assert.strictEqual(f.ctx.coverShown(), false, "and nothing is left flagged as covered");

    /* 5. a refused window leaves nothing on the TV either */
    assert.strictEqual(a.ctx.coverShown(), true, "a good open is flagged");
    await a.ctx.coverEnd();
    assert.strictEqual(a.ctx.coverShown(), false, "and coverEnd clears it");
})();

console.log("hdmi-cover-begin: signal, rectangle and the failure path");
