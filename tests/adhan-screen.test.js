/* v8.9.125: the small adhan card an alarm opens. It must appear with the prayer name, close the moment the adhan
   ends, answer the remote, and leave the app with hide() (or exit() when hide() is not there). */
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "adhan-screen.js"), "utf8");

function fakeEl(tag) {
    var e = {
        tagName: tag, className: "", innerHTML: "", children: [], parentNode: null, listeners: {},
        classList: { add: function (c) { e._on = c; }, remove: function () { e._on = ""; } },
        appendChild: function (c) { c.parentNode = e; e.children.push(c); return c; },
        removeChild: function (c) { e.children = e.children.filter(function (x) { return x !== c; }); return c; },
        addEventListener: function (t, fn) { e.listeners[t] = fn; },
        textContent: ""
    };
    return e;
}
function world(opts) {
    opts = opts || {};
    var timers = [], seq = 0, hidden = 0, exited = 0;
    var doc = { head: fakeEl("head"), body: fakeEl("body"),
                createElement: fakeEl, createTextNode: function (t) { return { text: t }; } };
    var ctx = {
        document: doc, JSON: JSON, Number: Number, String: String, Object: Object, Date: Date,
        setTimeout: function (fn, ms) { timers.push({ id: ++seq, fn: fn, ms: ms }); return seq; },
        clearTimeout: function (id) { timers = timers.filter(function (t) { return t.id !== id; }); },
        APL: {
            lang: opts.lang || "ar",
            KEY: { ENTER: 13, RETURN: 10009, ESC: 27 },
            t: function (x) { return (opts.ar && opts.ar[x]) || x; },
            prayerAlert: { alarmDiag: function (d) { (ctx.diag = ctx.diag || []).push(d); } }
        }
    };
    ctx.global = ctx;
    ctx.window = ctx;
    if (opts.tizen !== false) {
        ctx.tizen = { application: { getCurrentApplication: function () { return {
            hide: function () { if (opts.hideThrows) throw new Error("no hide"); hidden++; },
            exit: function () { exited++; } }; } } };
    }
    vm.runInNewContext(src, ctx);
    return { ctx: ctx, doc: doc, timers: timers,
             flush: function (ms) { timers.filter(function (t) { return t.ms === ms; }).forEach(function (t) { t.fn(); }); },
             hidden: function () { return hidden; }, exited: function () { return exited; } };
}
function byClass(root, cls) {
    var out = [];
    (function walk(n) { if (!n || !n.children) return; n.children.forEach(function (c) { if (c.className === cls) out.push(c); walk(c); }); })(root);
    return out;
}

var w = world({ ar: { "Dhuhr": "الظهر", "It is time for the adhan": "حان الآن موعد الأذان", "The adhan has ended": "خلص الأذان",
                      "Press OK or Return to close": "اضغط OK أو رجوع للإغلاق" } });
var doneReasons = [];

/* 1. the card appears with the prayer name and the playing line */
assert.strictEqual(w.ctx.APL.adhanScreen.isOpen(), false, "nothing is open before show");
w.ctx.APL.adhanScreen.show({ key: "dhuhr", holdMs: 22000, onDone: function (r) { doneReasons.push(r); return "test"; } });
assert.strictEqual(w.ctx.APL.adhanScreen.isOpen(), true, "the card is open");
var names = byClass(w.doc.body, "adh__name"), states = byClass(w.doc.body, "adh__state");
assert.strictEqual(names.length, 1, "one prayer name element");
assert.strictEqual(names[0].textContent, "الظهر", "the prayer name is the Arabic name");
assert.strictEqual(states[0].textContent, "حان الآن موعد الأذان", "the line under the name is the prayer-time line");
assert.strictEqual(byClass(w.doc.body, "adh__hint")[0].textContent, "اضغط OK أو رجوع للإغلاق", "the hint names the keys");

/* 2. the adhan ends: one short beat, then the card closes and the app is asked to leave */
assert.strictEqual(w.ctx.APL.adhanScreen.done("audio-end"), "done", "done answers");
assert.strictEqual(states[0].textContent, "خلص الأذان", "the state says the adhan ended");
assert.deepStrictEqual(doneReasons, [], "nothing leaves before the beat");
w.flush(320);
assert.deepStrictEqual(doneReasons, ["audio-end"], "the app leaves as soon as the sound ends");
assert.strictEqual(w.ctx.APL.adhanScreen.isOpen(), false, "the card is closed");

/* 3. the remote closes it too, and hide() is the way out (Samsung multitasking: back to the previous screen) */
var w2 = world({});
var left = [];
w2.ctx.APL.adhanScreen.show({ key: "fajr", onDone: function (r) { left.push(r); return w2.ctx.APL.adhanScreen.leave(); } });
var rootEl = w2.doc.body.children[0];
assert.ok(rootEl.listeners.keydown, "the card listens for keys");
rootEl.listeners.keydown({ keyCode: 13, preventDefault: function () {}, stopPropagation: function () {} });
assert.deepStrictEqual(left, ["key"], "OK closes the card");
assert.strictEqual(w2.hidden(), 1, "hide() puts the TV back on the previous screen");
assert.strictEqual(w2.exited(), 0, "the app is not killed while hide() works");

/* 4. a firmware without hide() falls back to exit(), so the next alarm can launch the app fresh */
var w3 = world({ hideThrows: true });
var how = w3.ctx.APL.adhanScreen.leave();
assert.strictEqual(how, "exit", "exit() is the fallback");
assert.strictEqual(w3.exited(), 1, "the app is terminated");
assert.strictEqual((w3.ctx.diag || []).pop().how, "exit", "the way out is recorded for the readiness check");

/* 5. the name map, and the guard timer for an audio element that never reports its end */
assert.strictEqual(w2.ctx.APL.adhanScreen.nameOf("maghrib_ramadan"), "Maghrib", "the Ramadan maghrib key maps to Maghrib");
assert.strictEqual(w2.ctx.APL.adhanScreen.nameOf("nonsense"), "Prayer", "an unknown key falls back to Prayer");
var w4 = world({});
w4.ctx.APL.adhanScreen.show({ key: "isha", holdMs: 22000 });
assert.ok(w4.timers.some(function (t) { return t.ms === 26000; }), "a guard timer is set past the adhan length");

console.log("adhan-screen: 5 groups ok");
console.log("adhan-screen.test.js passed");
