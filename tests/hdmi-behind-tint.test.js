/* v8.9.174: behind an input the launcher's translucent layers are switched off, and only on a real signal.

   The owner, 20 Dec 2026: «النسخة المستقرة فيها مشكلة hdmi الي كنا حليناها قبل» - the faded HDMI picture. 8.9.148 fixed it
   with a rule on body (`body.apl-behind { background: #000 }`) driven by document.hidden alone, and 8.9.172/173 painted the
   whole launcher black because of it. This build keeps the tint fix but:
     1. the class is added only when the page is hidden AND has no focus AND the screen itself names an input (sourceNow);
     2. a visible page, a key press or a focused window takes it off at once;
     3. the CSS never touches the wallpaper or the body's background - only .sky and .bgblur.
*/
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
var APP = path.join(__dirname, "..", "app");
var src = fs.readFileSync(path.join(APP, "js", "system.js"), "utf8");
var css = fs.readFileSync(path.join(APP, "css", "custom.css"), "utf8");

/* ---------- the CSS: two translucent layers, nothing else ---------- */
assert.ok(/body\.apl-over-input \.sky,\s*\nbody\.apl-over-input \.bgblur \{ opacity: 0 !important; \}/.test(css),
    "the sky and the blurred layer are not switched off while behind an input");
assert.ok(css.indexOf("body.apl-behind") < 0, "the apl-behind rules of 8.9.148 are back");
assert.ok(!/body\.apl-over-input\s*\{[^}]*background/.test(css), "the class paints the body itself");
assert.ok(!/body\.apl-over-input[^{]*#bgA/.test(css) && !/body\.apl-over-input[^{]*#bgB/.test(css),
    "the wallpaper layers are hidden too: a wrong answer would blank the launcher");
assert.ok(!/^body[^{]*\{[^}]*background:\s*#000/m.test(css), "a black background rule on body is back in the stylesheet");

/* ---------- the code: three signals, and it can always be taken off ---------- */
var a = src.indexOf("    function inFrontNow()");
var b = src.indexOf("    /* v8.9.141 (review D3)");
assert(a > 0 && b > a, "the v8.9.174 block is in js/system.js");
var code = src.slice(a, b);

var cls = {}, handlers = [], keyHandlers = [];
function fakeClassList() {
    return {
        add: function (c) { cls[c] = true; },
        remove: function (c) { cls[c] = false; },
        toggle: function (c, on) { cls[c] = !!on; }
    };
}
var doc = { hidden: false, body: { classList: fakeClassList() },
            addEventListener: function (n, f) { if (n === "visibilitychange") handlers.push(f); } };
doc.hasFocus = function () { return !doc.hidden; };
var g = { document: doc, localStorage: { setItem: function () {} },
          addEventListener: function (n, f) { keyHandlers.push({ n: n, f: f }); } };

var back = [], input = { input: "13", name: "HDMI 1", type: "HDMI", number: 1 };
var timers = [];
var ctx = { global: g, sourceNow: function () { return Promise.resolve(input); },
            screenBackSet: function (v) { back.push(v); },
            setTimeout: function (f) { timers.push(f); return timers.length; } };
vm.runInNewContext(code + "\nthis.watchScreenBack = watchScreenBack;", ctx);
ctx.watchScreenBack();

function fire(hidden, hasFocus, got) {
    doc.hidden = hidden;
    doc.hasFocus = function () { return hasFocus; };
    ctx.sourceNow = function () { return Promise.resolve(got); };
    handlers.forEach(function (f) { f(); });
}

/* a page that says it is hidden, has no focus, and the screen answers HDMI: the tint goes */
fire(true, false, input);
Promise.resolve().then(function () {
    assert.strictEqual(cls["apl-over-input"], true, "hidden behind HDMI: the translucent layers stay on");
    assert.strictEqual(back.length, 1, "the input is still recorded for the way back");

    /* the page reports itself visible again: off at once, before anything is asked */
    fire(false, true, input);
    assert.strictEqual(cls["apl-over-input"], false, "a visible page keeps the tint off");

    /* hidden, but the window still holds the focus: not behind anything, so nothing is hidden */
    fire(true, true, input);
    return Promise.resolve();
}).then(function () {
    assert.strictEqual(cls["apl-over-input"], false, "a focused window is not behind an input");

    /* hidden and unfocused, but the screen names no input (an app in front): nothing to hide either */
    fire(true, false, null);
    return Promise.resolve();
}).then(function () {
    assert.strictEqual(cls["apl-over-input"], false, "no input named: the class stays off");

    /* hidden behind HDMI, then a key press proves the launcher is in front again */
    fire(true, false, input);
    return Promise.resolve();
}).then(function () {
    assert.strictEqual(cls["apl-over-input"], true, "hidden behind HDMI again");
    keyHandlers.filter(function (h) { return h.n === "keydown"; }).forEach(function (h) { h.f(); });
    assert.strictEqual(cls["apl-over-input"], false, "a key press takes the class off at once");

    /* document.hidden alone is never enough */
    /* the 3 s self-check takes it off again if the window got the focus back while it stayed hidden */
    fire(true, false, input);
    return Promise.resolve();
}).then(function () {
    assert.strictEqual(cls["apl-over-input"], true, "hidden behind HDMI once more");
    doc.hasFocus = function () { return true; };
    timers.forEach(function (f) { f(); });
    assert.strictEqual(cls["apl-over-input"], false, "the self-check takes the class off when the window has the focus");

    assert.ok(code.indexOf("classList.toggle(\"apl-behind\"") < 0, "the 8.9.148 toggle is back");
    assert.ok(/if \(got && !inFrontNow\(\)\) \{ overInputClass\(true\);/.test(code),
        "the class is not gated on the screen's own answer and the window's focus");

    console.log("ok   behind an input: only the two translucent layers go, and only on three agreeing signals");
});
