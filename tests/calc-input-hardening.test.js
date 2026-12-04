/* node tests/calc-input-hardening.test.js - zakat number reader, gold/silver judged on the grams shown, inheritance counts cut loudly. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path");
var Z = require("../app/js/zakat-engine.js"), M = require("../app/js/mawareeth-engine.js");
/* 1. separators and Arabic-Indic digits */
assert.strictEqual(Z.norm("1,000,000"), 1000000); assert.strictEqual(Z.norm("١٠٠٠٠٠٠"), 1000000); assert.strictEqual(Z.norm("١٢٫٥"), 12.5);
assert.strictEqual(Z.norm("١٬٠٠٠"), 1000); assert.strictEqual(Z.norm(" 2 500 "), 2500); assert.strictEqual(Z.norm("12.5"), 12.5);
assert.ok(isNaN(Z.norm("abc")) && isNaN(Z.norm("1e3x")) && isNaN(Z.norm("")), "garbage is NaN");
var a = Z.money("1,000,000", "0", 3000), b = Z.money(1000000, 0, 3000);
assert.deepStrictEqual([a.net, a.due, a.zakat], [b.net, b.due, b.zakat], "text with separators = the plain number");
assert.strictEqual(Z.money("١٠٠٠٠٠٠", 0, 3000).net, 1000000);
assert.strictEqual(Z.money("abc", 0, 3000).invalid, true, "a non-number is flagged, not silently zero");
assert.strictEqual(Z.money(100, 0, 3000).invalid, false); assert.strictEqual(Z.money(100, undefined, undefined).invalid, false, "empty is not invalid");
var zk = fs.readFileSync(path.join(__dirname, "..", "app", "js", "zakat.js"), "utf8");
assert.ok(!/parseFloat\(st\.v/.test(zk) && /function pf\(/.test(zk), "zakat.js reads typed numbers through pf()");
/* 2. judged on the grams shown */
var g = Z.gold({ 24: 84.9996 }, 0); assert.strictEqual(g.pureGrams, 85); assert.strictEqual(g.due, true, "shown 85 at a nisab of 85 is due");
assert.strictEqual(Z.gold({ 24: 84.9994 }, 0).due, false, "84.999 shown, not due");
var sv = Z.silver(594.9996, 0); assert.strictEqual(sv.grams, 595); assert.strictEqual(sv.due, true);
assert.strictEqual(Z.silver(594.9994, 0).due, false);
/* 3. inheritance counts */
var r = M.calc({ son: 120, wife: 7, father: 1 }, true, "eg");
assert.ok(r.clamped.some(function (x) { return x.key === "son" && x.asked === 120 && x.used === 99; }), "son 120 -> 99 reported");
assert.ok(r.clamped.some(function (x) { return x.key === "wife" && x.asked === 7 && x.used === 4; }), "wife 7 -> 4 reported");
var r2 = M.calc({ son: "١٢", father: 1 }, true, "eg"); assert.deepStrictEqual(r2.clamped, []); assert.deepStrictEqual(r2.invalid, [], "Arabic digits read");
var r3 = M.calc({ son: "x", father: 1 }, true, "eg"); assert.deepStrictEqual(r3.invalid, ["son"], "a non-number is reported");
var r4 = M.calc({ son: 2, father: 1 }, true, "eg"); assert.deepStrictEqual(r4.clamped, []); assert.ok(r4.ok);
var ui = fs.readFileSync(path.join(__dirname, "..", "app", "js", "mawareeth.js"), "utf8");
assert.ok(/res\.clamped && res\.clamped\.length/.test(ui) && /clampNote/.test(ui), "the result screen warns when a count was cut");
console.log("ok   calc input: number reader, nisab on shown grams, cut counts reported");
/* 4. estate floors and too-large amounts */
var ne = M.netEstate(-100, 100, 50, 0, false);
assert.ok(ne.funeral >= 0 && ne.debts >= 0 && ne.net >= 0, "negative estate: no negative funeral/debt/net");
assert.strictEqual(M.netEstate(100000, 10000, 0, 0, false).net, 9000000, "normal estate unchanged");
assert.strictEqual(M.netEstate(100, 200, 0, 0, false).debtsExceeded, true, "debtsExceeded kept");
assert.strictEqual(M.centsOf(9e15, { n: 1, d: 2 }), null, "too large -> null");
assert.ok(/overflowSeen/.test(ui) && /bigNote/.test(ui), "null cents give a note, not NaN");
console.log("ok   estate floors + overflow note");
