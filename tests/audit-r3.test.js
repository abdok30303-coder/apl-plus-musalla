/* node tests/audit-r3.test.js - tasbih start item, applyRemap waits for every code, spelling */
"use strict";
var fs = require("fs"), assert = require("assert");
var tb = fs.readFileSync(__dirname + "/../app/js/tasbih.js", "utf8");
var fn = tb.slice(tb.indexOf("function pickStart(bl, stored, isDone) {"), tb.indexOf("function open(done, opts) {"));
var pickStart = new Function(fn + "; return pickStart;")();
function bl(n) { var items = [], i; for (i = 0; i < n; i++) items.push({ id: "am" + i }); items.push({ id: "subhan" }, { id: "hamd" }); return { items: items, adhkarN: n }; }
function done(set) { return function (it) { return set.indexOf(it.id) >= 0; }; }
var L = bl(4);
assert.equal(pickStart(L, "am1", done([])), 1);                         // unfinished stored adhkar item: resume it
assert.equal(pickStart(L, "am1", done(["am1"])), 0);                    // finished stored item: first unfinished
assert.equal(pickStart(L, "am1", done(["am0", "am1"])), 2);
assert.equal(pickStart(L, "am1", done(["am0", "am1", "am2", "am3"])), 4); // all done: first short dhikr
assert.equal(pickStart(L, "hamd", done([])), 0);                        // unfinished adhkar wins over a stored short dhikr
assert.equal(pickStart(L, "hamd", done(["am0", "am1", "am2", "am3"])), 5); // all done: the stored short dhikr stays
assert.equal(pickStart(L, "gone", done(["am0"])), 1);
assert.equal(pickStart(bl(0), "zzz", done([])), 0);
console.log("ok   tasbih opens on an unfinished item, never on a finished adhkar item");
assert.ok(tb.indexOf("if (!st) return;                       /* v8.9.103") > 0);
console.log("ok   onKey returns when the window is closed");

var stt = fs.readFileSync(__dirname + "/../app/js/settings-tree.js", "utf8");
var af = stt.slice(stt.indexOf("function applyRemap(primaryCode, altCodes, btnName) {"), stt.indexOf("function build() {"));
function run(failCodes, appId) {
  var toasts = [], calls = [];
  var sys = { setRemapRule: function (code) { calls.push(code); return failCodes.indexOf(code) >= 0 ? Promise.reject(new Error("x")) : new Promise(function (r) { setTimeout(function () { r({ ok: true }); }, 5); }); } };
  var APL = { t: function (s, v) { return s.replace(/\{(\w+)\}/g, function (m, k) { return v[k]; }); }, toast: function (m, ok) { toasts.push([m, !!ok]); } };
  var apply = new Function("sys", "APL", af + "; return applyRemap;")(sys, APL)(10, [11, 12], "Blue");
  apply(appId);
  return new Promise(function (r) { setTimeout(function () { r({ toasts: toasts, calls: calls }); }, 80); });
}
(async function () {
  var a = await run([], "app1");
  assert.deepEqual(a.calls, [10, 11, 12]); assert.deepEqual(a.toasts, [["Remapped Blue button successfully", true]]);
  var b = await run([12], "app1");
  assert.equal(b.toasts.length, 1); assert.equal(b.toasts[0][1], false); assert.ok(/Could not set 1 of the button codes for Blue/.test(b.toasts[0][0]));
  var c = await run([11], "default");
  assert.deepEqual(c.calls, [10, 11, 12]); assert.equal(c.toasts[0][1], false);
  var d = await run([10], "app1");
  assert.deepEqual(d.calls, [10]); assert.equal(d.toasts[0][1], false);
  console.log("ok   applyRemap waits for every code in order and reports a failed one");
  var pp = fs.readFileSync(__dirname + "/../app/js/prayer-page.js", "utf8");
  assert.equal(stt.indexOf("ذهبي الميحراب"), -1); assert.equal(pp.indexOf("ذهبي الميحراب"), -1);
  assert.equal(stt.indexOf("(الميحراب)"), -1); assert.equal(stt.split("ذهبي المحراب (#F1D394)").length - 1, 3);
  console.log("ok   spelling: ذهبي المحراب");
})().catch(function (e) { console.log("FAIL", e && e.stack || e); process.exit(1); });
