/* node tests/qada-kaf-clock-price.test.js - kaffara day recorder: clock set back, past-midnight same day; price field takes a decimal point. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "qada.js"), "utf8");
var kaf = src.slice(src.indexOf('var KAFKEY'), src.indexOf("function kafReset"));
var store = {}, toasts = [], NOW = 0;
function FakeDate(a, b, c) { if (arguments.length === 0) return new Date(NOW); if (arguments.length === 1) return new Date(a); return new Date(a, b, c); }
FakeDate.now = function () { return NOW; };
var mk = new Function("lsGet", "lsSet", "ymd", "parseYmd", "toast", "dg", "Date", kaf + "; return { kafRecord: kafRecord, kafGet: kafGet, kafGap: kafGap, kafBack: kafBack };");
function p2(n) { return (n < 10 ? "0" : "") + n; }
function ymd(d) { return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
function parseYmd(s) { var p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
var K = mk(function (k, d) { return k in store ? store[k] : d; }, function (k, v) { store[k] = v; return true; }, ymd, parseYmd, function (a, e) { toasts.push(e); }, function (x) { return x; }, FakeDate);
function at(y, m, d, h, mi) { NOW = new Date(y, m - 1, d, h, mi).getTime(); }
/* normal: day 1 then next calendar day 24h later -> day 2 */
at(2026, 12, 1, 18, 0); assert.strictEqual(K.kafRecord(), true); assert.strictEqual(store["apl.qada.kaf"].day, 1);
at(2026, 12, 2, 18, 0); assert.strictEqual(K.kafRecord(), true); assert.strictEqual(store["apl.qada.kaf"].day, 2, "a next-day record counts");
/* the same fasting day recorded again after midnight (4 hours later) is not a new day */
at(2026, 12, 3, 0, 5); assert.strictEqual(K.kafRecord(), false); assert.strictEqual(store["apl.qada.kaf"].day, 2, "past midnight, same day, not counted twice");
/* the clock set back: nothing recorded, and it is said */
toasts.length = 0; at(2026, 11, 20, 12, 0); assert.strictEqual(K.kafRecord(), false); assert.strictEqual(store["apl.qada.kaf"].day, 2); assert.ok(/clock is earlier/.test(toasts[0]), "clock warning");
assert.strictEqual(K.kafBack(K.kafGet()), true);
/* a real gap still breaks the run */
at(2026, 12, 6, 12, 0); toasts.length = 0; assert.strictEqual(K.kafRecord(), false); assert.ok(/gap/.test(toasts[0]));
/* old records without a time stamp behave as before */
store["apl.qada.kaf"] = { day: 3, at: "2026-12-05" }; at(2026, 12, 6, 0, 10); assert.strictEqual(K.kafRecord(), true, "no ts: calendar rule as before"); assert.strictEqual(store["apl.qada.kaf"].day, 4);
/* price decimal */
var pr = ["function padKeys", "function refreshNum", "function press"].map(function (n) { return src.split("\n").filter(function (l) { return l.indexOf("    " + n) === 0; })[0]; }).join("\n");
var cur = "price", stv = { v: {}, disp: {} };
var run = new Function("curId", "st", "dg", "grp", "PAD", pr + "; return { press: press, refreshNum: refreshNum, padKeys: padKeys };");
function grp(t) { var a = String(t), o = "", i; for (i = 0; i < a.length; i++) { if (i && (a.length - i) % 3 === 0) o += ","; o += a.charAt(i); } return o; }
var PADK = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "<"];
var P = run(function () { return cur; }, stv, function (x) { return x; }, grp, PADK);
assert.strictEqual(P.padKeys().length, 12, "price pad has a dot"); P.press("1"); P.press("2"); P.press("."); P.press("5"); P.press("."); assert.strictEqual(stv.v.price, "12.5", "one dot only"); assert.strictEqual(stv.disp.textContent, "12.5");
P.press("<"); P.press("<"); assert.strictEqual(stv.v.price, "12");
stv.v.price = ""; P.press("."); assert.strictEqual(stv.v.price, "0.");
cur = "n"; stv.v.n = "1"; assert.strictEqual(P.padKeys().length, 11, "other fields: no dot"); P.press("."); assert.strictEqual(stv.v.n, "1", "no dot in whole-number fields");
console.log("ok   qada: kaffara clock/midnight, price decimal");
