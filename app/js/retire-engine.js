/* retire-engine.js - the retirement calculator's pure math (no DOM), ported from the Financial Mentor
   "Ultimate Retirement Calculator" model (his request, Telegram 43689464 + go at 43690667 "بشكل متقن"):
   year-by-year compound growth of current savings plus monthly contributions (with an annual raise),
   lump sums at chosen ages, then a withdrawal phase with inflation-adjusted income need, post-retirement
   income streams, a retirement tax gross-up, an optional spending step-down, and a desired estate.
   The original site's internals are proprietary; this is a transparent standard model with the same
   inputs and outputs, and every formula is documented in the About screen. All figures currency-neutral. */
(function (global) {
    "use strict";
    function pct(x) { return (isFinite(+x) ? +x : 0) / 100; }
    /* Simulate from retirement to expectancy with nest egg N; returns the balance at life expectancy. */
    function endBalance(d, N) {
        var b = N, infl = pct(d.inflPct), roiPost = pct(d.roiPost), tax = pct(d.taxPct), y, i;
        if (tax >= 0.99) tax = 0.99;
        for (y = d.retireAge; y < d.expectancy; y++) {
            var yrs = y - d.age;
            var want = d.annualIncome * Math.pow(1 + infl, yrs + 1);
            if (d.stepEvery > 0 && d.stepPct > 0) {
                var steps = Math.floor((y - d.retireAge) / d.stepEvery);
                want *= Math.pow(1 - pct(d.stepPct), steps);
            }
            var inc = 0;
            for (i = 0; i < (d.streams || []).length; i++) {
                var s = d.streams[i], to = s.toAge > 0 ? s.toAge : d.expectancy;
                if (y >= s.fromAge && y < to) inc += s.annual * Math.pow(1 + pct(s.raisePct), y - s.fromAge);
            }
            var net = Math.max(0, want - inc), gross = net / (1 - tax);
            b = b * (1 + roiPost) - gross;
            for (i = 0; i < (d.lumps || []).length; i++) if (d.lumps[i].age === y) b += d.lumps[i].amount;
        }
        return b;
    }
    /* Savings at retirement from current savings + contributions. */
    function projected(d) {
        var b = d.savings, roiPre = pct(d.roiPre), c = d.monthly * 12, y, i;
        for (y = d.age; y < d.retireAge; y++) {
            b = b * (1 + roiPre) + c;
            c *= 1 + pct(d.raisePct);
            for (i = 0; i < (d.lumps || []).length; i++) if (d.lumps[i].age === y) b += d.lumps[i].amount;
        }
        return b;
    }
    /* Nest egg needed at retirement so the plan ends exactly at the desired estate (bisection). */
    function needed(d) {
        if (endBalance(d, 0) >= d.estate) return 0;
        var lo = 0, hi = Math.max(1, d.annualIncome * (d.expectancy - d.retireAge) * 4 + d.savings + d.estate), k;
        while (endBalance(d, hi) < d.estate) { hi *= 2; if (hi > 1e12) break; }
        for (k = 0; k < 60; k++) { var mid = (lo + hi) / 2; if (endBalance(d, mid) >= d.estate) hi = mid; else lo = mid; }
        return (lo + hi) / 2;
    }
    /* Extra level monthly saving (growing at the same raise %) that closes the gap, solved exactly by bisection. */
    function extraMonthly(d, gap) {
        if (gap <= 0) return 0;
        var lo = 0, hi = Math.max(100, gap / Math.max(1, 12 * (d.retireAge - d.age))), k;
        var probe = JSON.parse(JSON.stringify(d));
        function withExtra(m) { probe.monthly = d.monthly + m; return projected(probe); }
        while (withExtra(hi) - projected(d) < gap) { hi *= 2; if (hi > 1e9) break; }
        for (k = 0; k < 60; k++) { var mid = (lo + hi) / 2; if (withExtra(mid) - projected(d) >= gap) hi = mid; else lo = mid; }
        return (lo + hi) / 2;
    }
    function compute(d) {
        if (!(d.expectancy > d.retireAge) || !(d.retireAge > d.age)) return { ok: false };
        var proj = projected(d), need = needed(d), surplus = proj - need;
        var extra = extraMonthly(d, -surplus);
        var ratio = need > 0 ? proj / need : 1;
        var score = ratio >= 1 ? 3 : ratio >= 0.75 ? 2 : ratio >= 0.5 ? 1 : 0; /* 3 On Track, 2 Really Close, 1 Getting Warm, 0 Nice Start */
        return { ok: true, projected: proj, needed: need, surplus: surplus, extra: extra, ratio: ratio, score: score };
    }
    /* The age the money runs out at, with nest egg N (null when it lasts to life expectancy). */
    function depletionAge(d, N) {
        var b = N, infl = pct(d.inflPct), roiPost = pct(d.roiPost), tax = Math.min(pct(d.taxPct), 0.99), y, i;
        for (y = d.retireAge; y < d.expectancy; y++) {
            var yrs = y - d.age, want = d.annualIncome * Math.pow(1 + infl, yrs + 1), inc = 0;
            if (d.stepEvery > 0 && d.stepPct > 0) want *= Math.pow(1 - pct(d.stepPct), Math.floor((y - d.retireAge) / d.stepEvery));
            for (i = 0; i < (d.streams || []).length; i++) { var s = d.streams[i], to = s.toAge > 0 ? s.toAge : d.expectancy; if (y >= s.fromAge && y < to) inc += s.annual * Math.pow(1 + pct(s.raisePct), y - s.fromAge); }
            b = b * (1 + roiPost) - Math.max(0, want - inc) / (1 - tax);
            for (i = 0; i < (d.lumps || []).length; i++) if (d.lumps[i].age === y) b += d.lumps[i].amount;
            if (b < 0) return y;
        }
        return null;
    }
    /* Year-by-year rows for the whole plan: {age, dep (paid in), wd (taken out), bal (year-end)}. */
    function table(d) {
        var rows = [], b = d.savings, c = d.monthly * 12, roiPre = pct(d.roiPre), roiPost = pct(d.roiPost), infl = pct(d.inflPct), tax = Math.min(pct(d.taxPct), 0.99), y, i;
        for (y = d.age; y < d.retireAge; y++) {
            b = b * (1 + roiPre) + c;
            for (i = 0; i < (d.lumps || []).length; i++) if (d.lumps[i].age === y) b += d.lumps[i].amount;
            rows.push({ age: y, dep: c, wd: 0, bal: b });
            c *= 1 + pct(d.raisePct);
        }
        for (y = d.retireAge; y < d.expectancy; y++) {
            var yrs = y - d.age, want = d.annualIncome * Math.pow(1 + infl, yrs + 1), inc = 0;
            if (d.stepEvery > 0 && d.stepPct > 0) want *= Math.pow(1 - pct(d.stepPct), Math.floor((y - d.retireAge) / d.stepEvery));
            for (i = 0; i < (d.streams || []).length; i++) { var s = d.streams[i], to = s.toAge > 0 ? s.toAge : d.expectancy; if (y >= s.fromAge && y < to) inc += s.annual * Math.pow(1 + pct(s.raisePct), y - s.fromAge); }
            var gross = Math.max(0, want - inc) / (1 - tax);
            b = b * (1 + roiPost) - gross;
            for (i = 0; i < (d.lumps || []).length; i++) if (d.lumps[i].age === y) b += d.lumps[i].amount;
            rows.push({ age: y, dep: 0, wd: gross, bal: b });
        }
        return rows;
    }
    /* The earliest retirement age at which the plan is fully funded (null when none before expectancy). */
    function earliestRetireAge(d) {
        for (var r = d.age + 1; r < d.expectancy; r++) {
            var probe = JSON.parse(JSON.stringify(d)); probe.retireAge = r;
            if (projected(probe) - needed(probe) >= 0) return r;
        }
        return null;
    }
    /* Monte Carlo: fraction of runs ending at or above the estate, with yearly returns fluctuating
       around the chosen means by volPct (normal). Seeded, so results are reproducible. */
    function rng(seed) { var a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    function randnFactory(seed) { var u = rng(seed); return function () { var x = u() || 1e-9, y2 = u(); return Math.sqrt(-2 * Math.log(x)) * Math.cos(2 * Math.PI * y2); }; }
    function simRun(d, randn) {
        var b = d.savings, roiPre = pct(d.roiPre), roiPost = pct(d.roiPost), vol = pct(d.volPct || 0), infl = pct(d.inflPct), tax = Math.min(pct(d.taxPct), 0.99), c = d.monthly * 12, y, i;
        for (y = d.age; y < d.retireAge; y++) {
            b = b * (1 + roiPre + vol * randn()) + c; c *= 1 + pct(d.raisePct);
            for (i = 0; i < (d.lumps || []).length; i++) if (d.lumps[i].age === y) b += d.lumps[i].amount;
        }
        for (y = d.retireAge; y < d.expectancy; y++) {
            var yrs = y - d.age, want = d.annualIncome * Math.pow(1 + infl, yrs + 1), inc = 0;
            if (d.stepEvery > 0 && d.stepPct > 0) want *= Math.pow(1 - pct(d.stepPct), Math.floor((y - d.retireAge) / d.stepEvery));
            for (i = 0; i < (d.streams || []).length; i++) { var s = d.streams[i], to = s.toAge > 0 ? s.toAge : d.expectancy; if (y >= s.fromAge && y < to) inc += s.annual * Math.pow(1 + pct(s.raisePct), y - s.fromAge); }
            b = b * (1 + roiPost + vol * randn()) - Math.max(0, want - inc) / (1 - tax);
            for (i = 0; i < (d.lumps || []).length; i++) if (d.lumps[i].age === y) b += d.lumps[i].amount;
        }
        return b;
    }
    function monteCarlo(d, runs, seed) { var rn = randnFactory(seed || 1), ok = 0, i; for (i = 0; i < runs; i++) if (simRun(d, rn) >= d.estate) ok++; return ok / runs; }
    var api = { compute: compute, projected: projected, needed: needed, endBalance: endBalance, extraMonthly: extraMonthly, depletionAge: depletionAge, table: table, earliestRetireAge: earliestRetireAge, monteCarlo: monteCarlo, simRun: simRun };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else (global.APL = global.APL || {}).retireEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
