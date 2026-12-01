/* retire-engine unit tests - node tests/retire.test.js */
var E = require("../app/js/retire-engine.js");
var fails = 0;
function ok(v, n) { if (v) console.log("ok " + n); else { console.log("FAIL " + n); fails++; } }
var base = { age: 40, retireAge: 60, expectancy: 80, savings: 100000, annualIncome: 30000, monthly: 1000, raisePct: 0, roiPre: 0, roiPost: 0, inflPct: 0, taxPct: 0, estate: 0, lumps: [], streams: [], stepEvery: 0, stepPct: 0 };
function clone(o) { return JSON.parse(JSON.stringify(o)); }

var r = E.compute(clone(base));
ok(r.projected === 340000, "no growth: 100k + 12k x 20 = 340,000");
ok(Math.round(r.needed) === 600000, "no growth: 30k x 20 = 600,000 needed");
ok(Math.round(r.surplus) === -260000, "shortfall 260,000");
ok(Math.abs(r.extra - 1083.3333) < 0.01, "extra monthly 1083.33");
ok(r.score === 1, "ratio 0.567 = Getting Warm");

var d2 = clone(base); d2.streams = [{ annual: 40000, raisePct: 0, fromAge: 60, toAge: 0 }];
ok(E.compute(d2).needed === 0, "income stream covering the need -> 0 needed");
ok(E.compute(d2).score === 3, "fully funded -> On Track");

var d3 = clone(base); d3.taxPct = 25;
ok(Math.round(E.compute(d3).needed) === 800000, "25% tax gross-up -> 800,000");

var d4 = clone(base); d4.lumps = [{ amount: 50000, age: 55 }];
ok(E.compute(d4).projected === 390000, "lump in at 55 -> 390,000");
d4.lumps = [{ amount: -30000, age: 50 }];
ok(E.compute(d4).projected === 310000, "lump out at 50 -> 310,000");

var f = Math.pow(1.1, 20), expect = 100000 * f + 12000 * (f - 1) / 0.1;
var d5 = clone(base); d5.roiPre = 10;
ok(Math.abs(E.compute(d5).projected - expect) < 0.01, "10% pre-retirement growth matches the annuity formula");

var d6 = clone(base); d6.stepEvery = 5; d6.stepPct = 50;
ok(Math.round(E.compute(d6).needed) === 281250, "step-down halves the need every 5 years");

var d7 = clone(base); d7.estate = 100000;
ok(Math.round(E.compute(d7).needed) === 700000, "estate adds to the need");

var d8 = clone(base); d8.inflPct = 100; d8.roiPost = 100; /* 2x inflation vs 2x post-retirement growth */
ok(Math.abs(E.compute(d8).needed - 600000 * Math.pow(2, 20)) < 1, "doubling inflation and growth scales the need by 2^20 exactly");
ok(Math.abs(E.endBalance(d8, E.compute(d8).needed)) < 1, "the computed need ends exactly at the estate");

ok(!E.compute(clone(base)).ok === false, "valid ages accepted");
var d9 = clone(base); d9.expectancy = 55;
ok(E.compute(d9).ok === false, "expectancy before retirement rejected");

/* feature-parity extensions */
ok(E.depletionAge(clone(base), 340000) === 71, "depletion age 71 on the standard shortfall");
var tb = E.table(clone(base));
ok(tb.length === 40, "year table spans 40 rows (age 40..79)");
ok(tb[0].age === 40 && tb[0].dep === 12000 && tb[0].bal === 112000, "first row: save 12k, balance 112,000");
ok(tb[20].age === 60 && tb[20].wd === 30000 && tb[20].dep === 0, "retirement year: withdraw 30k, no deposit");
ok(Math.round(tb[39].bal) === -260000, "final balance equals the shortfall");
ok(E.earliestRetireAge(clone(base)) === 67, "earliest fully funded retirement at 67");
base.volPct = 0;
ok(E.monteCarlo(clone(base), 500, 42) === 0, "shortfall plan: 0% success");
var fd = clone(base); fd.monthly = 3000; fd.volPct = 10;
ok(Math.abs(E.monteCarlo(fd, 500, 42) - 0.7) < 1e-9, "funded plan with 10% volatility: 70% success (seeded)");
ok(E.monteCarlo(fd, 500, 42) === E.monteCarlo(fd, 500, 42), "Monte Carlo is deterministic for the same seed");
fd.volPct = 0;
ok(E.monteCarlo(fd, 500, 42) === 1, "funded plan without volatility: 100% success");

console.log(fails ? "FAILED " + fails : "ALL PASS");
process.exit(fails ? 1 : 0);
