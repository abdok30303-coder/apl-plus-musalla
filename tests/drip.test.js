/* drip-engine unit tests - node tests/drip.test.js */
var E = require("../app/js/drip-engine.js");
var fails = 0;
function ok(v, n) { if (v) console.log("ok " + n); else { console.log("FAIL " + n); fails++; } }
var DAY = 86400000;
/* build a daily price history from a start timestamp: list of closes, weekends included (simpler: every day trades) */
function hist(closes, divs) {
    var t0 = Date.UTC(2020, 0, 1);
    return { prices: closes.map(function (c, i) { return { t: t0 + i * DAY, c: c }; }), dividends: (divs || []).map(function (d) { return { t: t0 + d[0] * DAY, a: d[1] }; }), currency: "USD", shortName: "TEST" };
}
var T0 = Date.UTC(2020, 0, 1);

/* 1. flat price, no dividends: nothing grows */
var r = E.simulate(hist([100, 100, 100, 100, 100]), T0, T0 + 4 * DAY, 10000);
ok(r.ok && r.endReinv === 10000 && r.endNoReinv === 10000, "flat price no dividends: ends at 10,000");
ok(r.trReinv === 0 && r.cagrReinv === 0 && r.divPerShare === 0, "flat: zero return, zero dividends/share");
ok(r.startShares === 100 && r.endShares === 100, "flat: shares unchanged at 100");

/* 2. price doubles, no dividends: both ways equal */
r = E.simulate(hist([100, 140, 200]), T0, T0 + 2 * DAY, 10000);
ok(r.endReinv === 20000 && r.endNoReinv === 20000, "doubling with no dividends: 20,000 both ways");
ok(Math.abs(r.trReinv - 100) < 1e-9, "doubling: total return 100%");

/* 3. one dividend mid-way: reinvested buys more shares at that day's close */
/* days: 100, 100, 150 ; dividend 10/share on day 1 */
r = E.simulate(hist([100, 100, 150], [[1, 10]]), T0, T0 + 2 * DAY, 10000);
ok(Math.abs(r.endReinv - 110 * 150) < 1e-9, "reinvested dividend buys 10 more shares -> 16,500");
ok(Math.abs(r.endNoReinv - (100 * 150 + 100 * 10)) < 1e-9, "cash dividend piles up -> 16,000");
ok(r.divPerShare === 10, "dividends per share = 10");
ok(Math.abs(r.endShares - 110) < 1e-9, "ending shares 110");

/* 4. dividend on a non-trading day lands on the next trading day's close */
var h = hist([100, 100, 150]); h.prices[2].t = T0 + 3 * DAY; /* trading days 0,1,3; div ex-day 2 */
h.dividends = [{ t: T0 + 2 * DAY, a: 10 }];
r = E.simulate(h, T0, T0 + 3 * DAY, 10000);
ok(Math.abs(r.endReinv - (100 + 100 * 10 / 150) * 150) < 1e-9, "dividend between trading days reinvests at the next close (16,000)");

/* 5. dividends on the start day itself are excluded (strictly after), like the reference */
r = E.simulate(hist([100, 100, 150], [[0, 10], [1, 10]]), T0, T0 + 2 * DAY, 10000);
ok(r.divPerShare === 10, "dividend on the first trading day not counted");

/* 6. the wanted day range clamps to the trading days inside it */
r = E.simulate(hist([100, 110, 120, 130]), T0 + DAY + 3600000, T0 + 2 * DAY + 3600000, 10000);
ok(r.startT === T0 + DAY && r.endT === T0 + 2 * DAY, "range clamps to available trading days");
ok(Math.abs(r.endReinv - (10000 / 110) * 120) < 1e-6, "clamped start price is the first trading day's close");

/* 7. errors */
ok(E.simulate(null, T0, T0 + DAY, 10000).reason === "nodata", "no history -> nodata");
ok(E.simulate(hist([100]), T0, T0 + DAY, 10000).reason === "nodata", "single price -> nodata");
ok(E.simulate(hist([100, 110]), T0 + DAY, T0, 10000).reason === "order", "end before start -> order");
ok(E.simulate(hist([100, 110]), T0, T0 + DAY, 0).reason === "amount", "zero amount -> amount");
ok(E.simulate(hist([100, 110]), T0 + 9 * DAY, T0 + 10 * DAY, 10000).reason === "range", "outside the history -> range");

/* 8. years + CAGR: quadrupling... doubling over exactly 4 x 365.25 days */
var h4 = hist([100, 200]); h4.prices[1].t = T0 + 1461 * DAY;
r = E.simulate(h4, T0, T0 + 1461 * DAY, 10000);
ok(Math.abs(r.years - 4) < 1e-9, "years counted as days/365.25");
ok(Math.abs(r.cagrReinv - (Math.pow(2, 0.25) - 1) * 100) < 1e-6, "doubling over 4 years -> 18.92% average annual return");

/* 9. parseYahoo reads closes + dividends and skips nulls */
var yj = { chart: { result: [{ timestamp: [1577836800, 1577923200, 1578009600], indicators: { quote: [{ close: [100, null, 110] }] }, events: { dividends: { x: { amount: 1.5, date: 1577923200 } } }, meta: { currency: "USD", shortName: "Test Co" } }] } };
var p = E.parseYahoo(yj);
ok(p && p.prices.length === 2 && p.prices[1].c === 110, "parseYahoo drops null closes");
ok(p.dividends.length === 1 && p.dividends[0].a === 1.5, "parseYahoo reads dividends");
ok(p.currency === "USD" && p.shortName === "Test Co", "parseYahoo reads meta");
ok(E.parseYahoo({}) === null && E.parseYahoo(null) === null, "parseYahoo rejects junk");

/* 9b. parseYahoo sorts an unsorted feed and keeps one row per day */
var yu = { chart: { result: [{ timestamp: [1578009600, 1577836800, 1578009600, 1577923200], indicators: { quote: [{ close: [110, 100, 111, 105] }] }, meta: {} }] } };
var pu = E.parseYahoo(yu);
ok(pu && pu.prices.length === 3 && pu.prices[0].c === 100 && pu.prices[1].c === 105 && pu.prices[2].c === 110, "parseYahoo sorts unsorted rows and dedupes the day");
ok(pu.currency === "USD", "parseYahoo defaults the currency to USD when meta lacks it");

/* 10. sample keeps the ends and caps the length */
var s = []; for (var i = 0; i < 1000; i++) s.push({ t: i, v: i });
var smp = E.sample(s, 100);
ok(smp.length === 100 && smp[0].v === 0 && smp[99].v === 999, "sample caps to 100 points keeping the ends");
ok(E.sample([{ t: 1, v: 1 }], 100).length === 1, "sample passes short series through");

/* 11. series lengths match the trading days */
r = E.simulate(hist([100, 101, 102, 103, 104]), T0, T0 + 4 * DAY, 10000);
ok(r.series.length === 5 && r.seriesNo.length === 5 && r.series[0].v === 10000, "series cover every trading day from the initial amount");

/* 12. tiny and huge amounts scale linearly */
r = E.simulate(hist([100, 100, 150], [[1, 10]]), T0, T0 + 2 * DAY, 0.01);
ok(Math.abs(r.endReinv - 0.0165) < 1e-12, "tiny amount 0.01 scales exactly");
r = E.simulate(hist([100, 100, 150], [[1, 10]]), T0, T0 + 2 * DAY, 999999999);
ok(Math.abs(r.endReinv / 999999999 - 1.65) < 1e-9, "huge amount 999,999,999 scales exactly");

/* 13. a 40-year daily history stays fast and complete */
var big = { prices: [], dividends: [], currency: "USD" }, t9 = Date.UTC(1985, 0, 1), bi;
for (bi = 0; bi < 10400; bi++) big.prices.push({ t: t9 + bi * DAY, c: 10 + bi * 0.01 });
for (bi = 1; bi <= 160; bi++) big.dividends.push({ t: t9 + bi * 60 * DAY, a: 0.25 });
var tS = Date.now(); var rB = E.simulate(big, t9, t9 + 10400 * DAY, 10000); var elMs = Date.now() - tS;
ok(rB.ok && rB.series.length === 10400 && rB.divCount === 160, "40-year history: all 10,400 days and 160 dividends in");
ok(elMs < 2000, "40-year history computed in " + elMs + "ms (TV-safe)");
ok(rB.endReinv > rB.endNoReinv, "40-year: reinvestment wins over cash");

/* 14. parsePayload: raw API JSON and the reader-relay envelope both yield the chart object */
var raw = '{"chart":{"result":[{"meta":{"currency":"USD"},"timestamp":[1],"indicators":{"quote":[{"close":[100]}]}}],"error":null}}';
ok(E.parsePayload(raw) && E.parsePayload(raw).chart.result.length === 1, "parsePayload reads raw API JSON");
var relay = "Title: \n\nURL Source: https://query1.finance.yahoo.com/v8/finance/chart/SPY?x=1\n\nMarkdown Content:\n" + raw;
ok(E.parsePayload(relay) && E.parsePayload(relay).chart.result.length === 1, "parsePayload unwraps the relay envelope");
ok(E.parsePayload("Too Many Requests") === null && E.parsePayload("") === null && E.parsePayload(null) === null, "parsePayload rejects error pages and junk");
ok(E.parsePayload('{"chart":{"result":[') === null, "parsePayload rejects truncated JSON");
ok(E.parsePayload('{"other":1}') === null, "parsePayload rejects non-chart JSON");

console.log(fails ? "FAILURES: " + fails : "ALL DRIP ENGINE TESTS PASSED");
process.exit(fails ? 1 : 0);
