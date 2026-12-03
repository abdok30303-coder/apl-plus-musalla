/* node tests/audit-r2.test.js - certificate date read-back, Saadi index order, mawareeth wording */
"use strict";
var fs = require("fs"), vm = require("vm"), assert = require("assert");
function mk() { var d = {}, ls = { getItem: function (k) { return d[k] === undefined ? null : d[k]; }, setItem: function (k, v) { d[k] = v; } }, w = { APL: {}, localStorage: ls };
  vm.runInNewContext(fs.readFileSync("app/js/track-store.js", "utf8"), { window: w, localStorage: ls, console: console, Date: Date, JSON: JSON }); return w.APL.trackStore; }
/* the exact read-back loop from qada.js drawCert */
function readBack(T, s) { var saved = T.load().certificates || []; for (var ci = saved.length - 1; ci >= 0; ci--) { if (saved[ci].start === s.start) { s.finished = saved[ci].end; break; } } return s.finished; }
var T = mk(), start = "2026-10-01", i, p;
for (i = 0; i < 40; i++) for (p = 0; p < 5; p++) T.record(T.plus(start, i), p, true);
var done = "2026-11-09", v = T.view(done);
assert.equal(v.count, 200); assert.equal(v.start, start);
assert.strictEqual(T.certificate(done), true);
var v2 = T.view("2026-11-12");
assert.equal(readBack(T, { start: v2.start }), "2026-11-09");   /* opened three days later: still the earning day */
assert.strictEqual(T.certificate("2026-11-12"), true);
assert.equal(readBack(T, { start: v2.start }), "2026-11-09");   /* a second call must not move it */
console.log("ok   certificate date is the earning day");
var q = fs.readFileSync("app/js/qada.js", "utf8"), qr = fs.readFileSync("app/js/quran.js", "utf8"), mw = fs.readFileSync("app/js/mawareeth.js", "utf8");
assert.ok(q.indexOf("s.finished = saved[ci].end") > 0);
assert.ok(qr.indexOf("records.sort(function (a, b) { return (a.surah - b.surah) || (a.ayah - b.ayah); });") > 0);
var recs = [{ surah: 3, ayah: 2 }, { surah: 1, ayah: 7 }, { surah: 3, ayah: 1 }, { surah: 2, ayah: 9 }];
recs.sort(function (a, b) { return (a.surah - b.surah) || (a.ayah - b.ayah); });
assert.deepEqual(recs.map(function (r) { return r.surah + ":" + r.ayah; }), ["1:7", "2:9", "3:1", "3:2"]);
console.log("ok   saadi index sorted by surah then ayah");
assert.equal(mw.indexOf("Each one person"), -1); assert.equal(mw.split('"Per person: "').length - 1, 2);
console.log("ok   Per person wording");

/* round 2b: date check in autoGet, waking label, dTuakh English */
(function () {
  var q2 = fs.readFileSync("app/js/qada.js", "utf8");
  var m = q2.match(/function autoGet\(\) \{[^\n]*\}\n/); assert.ok(m);
  function ymd(d) { function p2(n) { return (n < 10 ? "0" : "") + n; } return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
  function parseYmd(s) { var p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  var store = {}; function lsGet(k) { return store[k]; }
  var autoGet = new Function("lsGet", "ymd", "parseYmd", "AKEY", m[0] + "return autoGet;")(lsGet, ymd, parseYmd, "k");
  store.k = { on: true, upto: "2026-13-45" }; assert.equal(autoGet().on, false);
  store.k = { on: true, upto: "2026-02-30" }; assert.equal(autoGet().on, false);
  store.k = { on: true, upto: "2026-12-03" }; assert.equal(autoGet().on, true);
  var ah = fs.readFileSync("app/js/adhkar.js", "utf8"), ln = ah.split("\n").filter(function (l) { return l.indexOf("عند الاستيقاظ: الحمد لله الذي أحيانا") > 0; })[0];
  assert.ok(ln.indexOf('wa: "يُقال عند الاستيقاظ", we: "Said upon waking"') > 0 && ln.indexOf("عند النوم") < 0);
  var inf = fs.readFileSync("app/js/adhkar-info.js", "utf8");
  assert.ok(inf.indexOf("the Prophet (peace be upon him) said: Say, we hear, we obey and we submit. Then Allah revealed this supplication, and Allah said: I have done so.") > 0);
  console.log("ok   autoGet date check, waking label, dTuakh English");
})();
