/* node tests/time-watch.test.js - audit item 6 (safe part): one time object, server-date drift warning, Tizen change listeners.
   Summer dates (2026-07-01) on purpose: the winter offset hides a missing summer rule. */
"use strict";
var fs = require("fs"), assert = require("assert"), vm = require("vm");
var code = fs.readFileSync(__dirname + "/../app/js/time-watch.js", "utf8");
function mk(opts) {
    opts = opts || {};
    var toasts = [], logs = [], timers = [], refreshed = 0, clocks = 0, regs = {};
    var w = { Intl: Intl, Date: Date, clearTimeout: function (t) { timers = timers.filter(function (x) { return x !== t; }); },
        setTimeout: function (fn) { var t = { fn: fn }; timers.push(t); return t; },
        APL: { lang: opts.lang || "ar", toast: function (m) { toasts.push(m); }, errorLog: { add: function (m) { logs.push(m); } }, prayer: { tz: function () { return opts.zone !== undefined ? opts.zone : "Africa/Cairo"; }, refresh: function () { refreshed++; } }, homeClock: { update: function () { clocks++; } } } };
    if (opts.tizen !== false) w.tizen = { time: { setDateTimeChangeListener: function (f) { regs.dt = f; }, setTimezoneChangeListener: function (f) { regs.tz = f; } } };
    w.window = w; vm.runInNewContext(code, w);
    return { w: w, T: w.APL.timeWatch, toasts: toasts, logs: logs, regs: regs, fire: function () { timers.splice(0).forEach(function (t) { t.fn(); }); }, n: function () { return { refreshed: refreshed, clocks: clocks }; } };
}
var JUL1 = Date.UTC(2026, 6, 1, 12, 0, 0), JAN1 = Date.UTC(2026, 0, 15, 12, 0, 0);

/* 1. the snapshot: Cairo is +180 on 2026-07-01 and +120 in January; New York shows the other direction */
var a = mk(); var s = a.T.snapshot(JUL1);
assert.strictEqual(s.cityOffsetMin, 180, "Cairo summer is UTC+3"); assert.strictEqual(s.utc, "2026-07-01T12:00:00.000Z"); assert.strictEqual(s.cityZone, "Africa/Cairo");
assert.strictEqual(a.T.snapshot(JAN1).cityOffsetMin, 120, "Cairo winter is UTC+2");
assert.strictEqual(mk({ zone: "America/New_York" }).T.snapshot(JUL1).cityOffsetMin, -240, "New York summer is UTC-4");
assert.strictEqual(mk({ zone: "Not/AZone" }).T.snapshot(JUL1).cityOffsetMin, null, "an unknown zone says null, not 0");
assert.strictEqual(mk({ zone: "" }).T.snapshot(JUL1).cityOffsetMin, null);
console.log("ok   one time object: summer/winter offsets, unknown zone = null");

/* 2. drift: header against the device clock at mid-request */
function resp(h) { return { headers: { get: function (k) { return k === "Date" ? h : null; } } }; }
var d = mk(), t = Date.UTC(2026, 6, 1, 12, 0, 0);
assert.strictEqual(d.T.noteResponse(resp("Wed, 01 Jul 2026 12:00:00 GMT"), t - 400, t + 400), 500 - 0, "the header floors to the second: +0.5 s is added, drift is about 0.5 s");
assert.strictEqual(d.toasts.length, 0, "a small drift stays quiet");
assert.strictEqual(d.T.noteResponse(resp("Wed, 01 Jul 2026 12:00:00 GMT"), t + 149000, t + 151000), -149500, "a clock 2.5 minutes ahead gives a big negative drift");
assert.strictEqual(d.toasts.length, 0, "8.9.298: no clock toast on screen, ever");
assert.strictEqual(d.logs.length, 1, "over 1 minute goes to the error log once"); assert.ok(/off the internet/.test(d.logs[0]), "the log line says how far off");
d.T.noteResponse(resp("Wed, 01 Jul 2026 12:00:00 GMT"), t + 149000, t + 151000); assert.strictEqual(d.logs.length, 1, "not again within the hour");
var b = mk({ lang: "en" }); b.T.noteResponse(resp("Wed, 01 Jul 2026 12:05:00 GMT"), t, t + 200); assert.strictEqual(b.toasts.length, 0, "English: still no toast"); assert.ok(/off the internet/.test(b.logs[0]));
assert.strictEqual(b.T.snapshot(JUL1).driftMs > 0, true);
var c = mk(); assert.strictEqual(c.T.noteResponse(resp(null), t, t), null, "no header = unknown, nothing stored"); assert.strictEqual(c.T.snapshot(JUL1).driftMs, null);
assert.strictEqual(c.T.noteResponse(resp("garbage"), t, t), null); assert.strictEqual(c.T.noteResponse({}, t, t), null);
assert.strictEqual(c.T.noteResponse(resp("Wed, 01 Jul 2026 12:00:00 GMT"), t, t + 30000), null, "a 30 s round trip proves nothing");
assert.strictEqual(c.toasts.length, 0); assert.strictEqual(c.logs.length, 0);
console.log("ok   drift: logged over 1 min (once an hour), quiet under, unknown without header, never corrects, never on screen");

/* 3. Tizen listeners: both registered; a burst makes one refresh; the drift record is dropped */
var e = mk(); assert.ok(e.regs.dt && e.regs.tz, "both listeners registered"); assert.ok(e.T.stats().listening);
e.T.noteResponse(resp("Wed, 01 Jul 2026 12:00:00 GMT"), t, t + 100); assert.notStrictEqual(e.T.snapshot(JUL1).driftMs, null);
e.regs.dt(); e.regs.tz(); e.regs.dt();
assert.strictEqual(e.n().refreshed, 0, "debounced: nothing yet"); e.fire();
assert.deepStrictEqual(e.n(), { refreshed: 1, clocks: 1 }, "one refresh per burst"); assert.strictEqual(e.T.snapshot(JUL1).driftMs, null, "old drift dropped");
assert.strictEqual(e.T.stats().changes, 3); assert.strictEqual(e.T.stats().last.kind, "datetime");
var n = mk({ tizen: false }); assert.strictEqual(n.T.stats().listening, false, "no tizen: no listeners, no crash"); n.T.changed("timezone"); n.fire(); assert.strictEqual(n.n().refreshed, 1);
console.log("ok   Tizen listeners: registered, debounced, one refresh through the existing calls");
