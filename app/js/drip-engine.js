/* drip-engine.js - the DRIP returns calculator's pure math (no DOM), ported from the Dividend Channel
   "DRIP Returns Calculator" (https://www.dividendchannel.com/drip-returns-calculator/) - his request,
   Telegram 43974735 "with ALL its features".
   The reference is a HISTORICAL calculator: a fixed $10,000 (here: a chosen amount, 10,000 the default)
   invested in one symbol between two dates, shown two ways - dividends reinvested (each dividend buys
   more shares at that day's close) versus dividends collected as cash (shares unchanged, cash piles up
   with no interest) - with start/end price per share, starting/ending shares, dividends per share,
   total return, average annual total return and years, plus a growth line, and an optional second
   symbol (S&P 500, Nasdaq 100, Dow 30 or any other) in a second column. Same model here.
   The reference site's data feed is proprietary; prices and dividends come from Yahoo Finance's public
   chart endpoint instead (split-adjusted closes + cash dividends per share), so figures can differ a
   little from the site - noted in the About screen. All formulas documented in the guide. */
(function (global) {
    "use strict";
    var DAY = 86400000;

    /* UTC day number for comparisons */
    function dayNum(t) { return Math.floor(t / DAY); }

    /* Parse the Yahoo Finance v8 chart JSON into { prices: [{t, c}], dividends: [{t, a}], currency, shortName }.
       prices use the split-adjusted raw close (not the dividend-adjusted close), matching the reference. */
    function parseYahoo(json) {
        var r = json && json.chart && json.chart.result && json.chart.result[0];
        if (!r || !r.timestamp || !r.timestamp.length) return null;
        var q = r.indicators && r.indicators.quote && r.indicators.quote[0];
        if (!q || !q.close) return null;
        var raw = [], i, prev = -1;
        for (i = 0; i < r.timestamp.length; i++) {
            var c = q.close[i];
            if (c == null || !isFinite(c) || c <= 0) continue;
            raw.push({ t: r.timestamp[i] * 1000, c: c });
        }
        raw.sort(function (a, b) { return a.t - b.t; });        /* defensive: the API is sorted, but do not rely on it */
        var prices = [];
        for (i = 0; i < raw.length; i++) {
            if (dayNum(raw[i].t) === prev) continue;          /* one row per day, defensive */
            prev = dayNum(raw[i].t);
            prices.push(raw[i]);
        }
        var dividends = [], ev = r.events && r.events.dividends;
        if (ev) for (var k in ev) {
            var d = ev[k];
            if (d && isFinite(d.amount) && d.amount > 0 && isFinite(d.date)) dividends.push({ t: d.date * 1000, a: d.amount });
        }
        dividends.sort(function (x, y) { return x.t - y.t; });
        var meta = r.meta || {};
        return { prices: prices, dividends: dividends, currency: meta.currency || "USD", shortName: meta.shortName || meta.longName || "" };
    }

    /* Response body -> the Yahoo chart object, or null. Accepts the raw API JSON and the public reader
       relay's envelope (a text preamble, then the JSON), which the fallback route returns. */
    function parsePayload(text) {
        if (typeof text !== "string" || !text) return null;
        var i = text.indexOf('{"chart"');
        if (i < 0) return null;
        var t = text.slice(i, text.lastIndexOf("}") + 1), j = null;
        try { j = JSON.parse(t); } catch (e) { return null; }
        return j && j.chart ? j : null;
    }

    /* sum of dividends per share with ex-day on/before day n (divs sorted by time) */
    function sumTo(divs, n) { var s = 0; for (var i = 0; i < divs.length; i++) { if (dayNum(divs[i].t) <= n) s += divs[i].a; else break; } return s; }

    /* Simulate one symbol.
       hist: parseYahoo output; startT/endT: ms timestamps of the wanted range; amount: starting investment.
       The range clamps to the available trading days (first trading day on/after the start,
       last trading day on/before the end), like the reference. */
    function simulate(hist, startT, endT, amount) {
        if (!hist || !hist.prices || hist.prices.length < 2) return { ok: false, reason: "nodata" };
        if (!(endT > startT)) return { ok: false, reason: "order" };
        if (!(amount > 0)) return { ok: false, reason: "amount" };
        var prices = hist.prices, sd = dayNum(startT), ed = dayNum(endT);
        var i0 = -1, i1 = -1, i;
        for (i = 0; i < prices.length; i++) { if (dayNum(prices[i].t) >= sd) { i0 = i; break; } }
        for (i = prices.length - 1; i >= 0; i--) { if (dayNum(prices[i].t) <= ed) { i1 = i; break; } }
        if (i0 < 0 || i1 <= i0) return { ok: false, reason: "range" };
        var p0 = prices[i0].c, p1 = prices[i1].c;
        /* dividends strictly after the first trading day, on/before the last */
        var divs = [], d0 = dayNum(prices[i0].t), d1 = dayNum(prices[i1].t);
        (hist.dividends || []).forEach(function (d) {
            var dn = dayNum(d.t);
            if (dn > d0 && dn <= d1) divs.push({ t: d.t, a: d.a });
        });
        var divPerShare = 0;
        divs.forEach(function (d) { divPerShare += d.a; });

        /* walk the days; reinvest each dividend at that day's close (nearest trading day on/after the ex-date) */
        var shares = amount / p0, shares0 = shares, cash, di = 0;
        var series = [{ t: prices[i0].t, v: amount }], seriesNo = [{ t: prices[i0].t, v: amount }];
        for (i = i0 + 1; i <= i1; i++) {
            var dn2 = dayNum(prices[i].t);
            while (di < divs.length && dayNum(divs[di].t) <= dn2) {
                cash = shares * divs[di].a;
                shares += cash / prices[i].c;      /* buy more shares at the close */
                di++;
            }
            series.push({ t: prices[i].t, v: shares * prices[i].c });
            seriesNo.push({ t: prices[i].t, v: shares0 * prices[i].c + shares0 * sumTo(divs, dn2) });
        }
        var endReinv = shares * p1;
        var endNo = shares0 * p1 + shares0 * divPerShare;
        var years = (prices[i1].t - prices[i0].t) / (DAY * 365.25);
        function tr(end) { return (end / amount - 1) * 100; }
        function cagr(end) { return years > 0 && end > 0 ? (Math.pow(end / amount, 1 / years) - 1) * 100 : 0; }
        return {
            ok: true,
            startT: prices[i0].t, endT: prices[i1].t,
            startPrice: p0, endPrice: p1,
            startShares: shares0, endShares: shares,
            divPerShare: divPerShare,
            amount: amount,
            endReinv: endReinv, endNoReinv: endNo,
            trReinv: tr(endReinv), trNoReinv: tr(endNo),
            cagrReinv: cagr(endReinv), cagrNoReinv: cagr(endNo),
            years: years,
            series: series, seriesNo: seriesNo,
            divCount: divs.length
        };
    }

    /* Downsample a {t, v} series to at most n points for the TV chart (keeps first and last). */
    function sample(series, n) {
        if (series.length <= n) return series.slice();
        var out = [], stride = (series.length - 1) / (n - 1), i;
        for (i = 0; i < n - 1; i++) out.push(series[Math.round(i * stride)]);
        out.push(series[series.length - 1]);
        return out;
    }

    var api = { parseYahoo: parseYahoo, parsePayload: parsePayload, simulate: simulate, sample: sample };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else (global.APL = global.APL || {}).dripEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
