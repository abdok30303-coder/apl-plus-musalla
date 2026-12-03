// Comparison currency display in drip.js:
//  - comparison column amounts must carry the COMPARISON symbol's currency sign (cur2), not the base one
//  - a cross-currency comparison must chart growth-per-unit of each currency, not absolute values on one axis
// Old source pinned to f5d96db (history is append-only; git show HEAD: would follow the fix).
const fs = require("fs"), cp = require("child_process");
const NEW = fs.readFileSync("app/js/drip.js", "utf8");
const OLD = cp.execSync("git show f5d96db:app/js/drip.js", { encoding: "utf8" });

let pass = 0, fail = 0;
function ok(name, cond) { if (cond) { pass++; console.log("  ok  " + name); } else { fail++; console.log("FAIL  " + name); } }

// pull the currency helpers out of the IIFE and run them with stubbed deps
function helpers(src) {
  const a = src.indexOf("    function cur() {");
  const b = src.indexOf("    function pctv(");
  if (a < 0 || b < 0) throw new Error("helper block not found");
  return new Function("dg", "grp", "st",
    src.slice(a, b) + "; return { cur: cur, cur2: (typeof cur2 === 'function' ? cur2 : null), money: money, money2: (typeof money2 === 'function' ? money2 : null), currenciesDiffer: (typeof currenciesDiffer === 'function' ? currenciesDiffer : null) };");
}
// pull chartSvg out and run it with stubbed deps
function chartFn(src) {
  const a = src.indexOf("    function chartSvg(");
  const b = src.indexOf("    function row(");
  if (a < 0 || b < 0) throw new Error("chartSvg not found");
  return new Function("APL", "st", "dg", "grp", "esc", "cur", "dateStr", "currenciesDiffer",
    src.slice(a, b) + "; return chartSvg;");
}
const dg = x => String(x), grp = t => t, esc = s => String(s), dateStr = t => "01/01/2020";
function pt(t, v) { return { t: t, v: v }; }
function series(base) { return [pt(1, base), pt(2, base * 1.5), pt(3, base * 2)]; }
const APL = { dripEngine: { sample: s => s } };
const mkRes = base => ({ series: series(base), seriesNo: series(base) });

// ---- new code ----
const hN = helpers(NEW)(dg, grp, null); // st is resolved via closure arg below
function withSt(src, st) {
  return helpers(src)(dg, grp, st);
}

// same currency: USD vs USD
let h = withSt(NEW, { cur: "USD", cur2: "USD", res2: mkRes(100) });
ok("new: cur() is $ for USD", h.cur() === "$");
ok("new: cur2() is $ for USD", h.cur2() === "$");
ok("new: money2 marks comparison amounts with $ when currencies match", h.money2(12.5) === "$12.50");
ok("new: currenciesDiffer false when both USD", h.currenciesDiffer() === false);

// different currencies: base USD, comparison EGP
h = withSt(NEW, { cur: "USD", cur2: "EGP", res2: mkRes(100) });
ok("new: money keeps the base sign", h.money(12.5) === "$12.50");
ok("new: money2 marks comparison amounts with EGP", h.money2(12.5) === "EGP 12.50");
ok("new: currenciesDiffer true across currencies", h.currenciesDiffer() === true);

// non-USD base
h = withSt(NEW, { cur: "EUR", cur2: null, res2: null });
ok("new: cur() prefixes EUR for a EUR base", h.cur() === "EUR ");

// chart: same currency keeps absolute values with currency axis
let st = { cur: "USD", cur2: "USD", res2: mkRes(100) };
let chart = chartFn(NEW)(APL, st, dg, grp, esc, h.cur.bind ? null : null, dateStr, h.currenciesDiffer);
// cur is read from module scope: rebuild with cur bound to st
function runChart(src, st) {
  const hh = withSt(src, st);
  const curB = () => hh.cur();
  return chartFn(src)(APL, st, dg, grp, esc, curB, dateStr, hh.currenciesDiffer);
}
st = { cur: "USD", cur2: "USD", res2: mkRes(100) };
chart = runChart(NEW, st)(mkRes(200), mkRes(100), "reinv", ["AAA", "BBB"]);
ok("new: same-currency chart axis carries the currency sign", chart.indexOf("$") >= 0);
ok("new: same-currency chart has no growth-per-unit marks", chart.indexOf("\u00d7") < 0);

st = { cur: "USD", cur2: "EGP", res2: mkRes(100) };
chart = runChart(NEW, st)(mkRes(200), mkRes(100), "reinv", ["AAA", "BBB"]);
ok("new: cross-currency chart axis shows growth multipliers", /[0-9]\.[0-9]{2}\u00d7/.test(chart));
ok("new: cross-currency chart axis drops the currency sign", chart.indexOf("$") < 0);

// ---- old pinned code must show the defect ----
const hO = withSt(OLD, { cur: "USD", cur2: "EGP", res2: mkRes(100) });
ok("old: had no money2 (comparison amounts wore the base sign)", hO.money2 === null);
st = { cur: "USD", cur2: "EGP", res2: mkRes(100) };
const chartO = runChart(OLD, st)(mkRes(200), mkRes(100), "reinv", ["AAA", "BBB"]);
ok("old: cross-currency chart axis used the base currency", chartO.indexOf("$") >= 0 && chartO.indexOf("\u00d7") < 0);

console.log(fail ? "FAIL (" + fail + " failed, " + pass + " ok)" : "PASS (" + pass + " checks)");
process.exit(fail ? 1 : 0);
