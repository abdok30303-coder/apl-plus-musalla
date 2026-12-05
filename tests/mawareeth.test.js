/* Node unit tests for app/js/mawareeth-engine.js. Run: node tests/mawareeth.test.js
   Expected values are per person. "SITE" = result obtained on almwareeth.com (Egypt option, 2026-11-30) and
   "LAW" = recomputed from Law 77/1943. Rows tagged UNVERIFIED follow almwareeth, not independently verified. */
"use strict";
var E = require("../app/js/mawareeth-engine.js");
var fails = 0, n = 0;
function fr(r) { return r.each.n + "/" + r.each.d; }
function t(id, male, input, exp, tag) {
    n++;
    var r = E.calc(input, male), got = {};
    if (!r.ok) { console.log("FAIL " + id + ": not ok " + (r.error || r.unsupported)); fails++; return; }
    r.rows.forEach(function (x) { if (!x.blocked && x.share.n) got[x.key] = fr(x); });
    var a = JSON.stringify(Object.keys(got).sort().map(function (k) { return k + "=" + got[k]; }));
    var b = JSON.stringify(Object.keys(exp).sort().map(function (k) { return k + "=" + exp[k]; }));
    if (a !== b) { console.log("FAIL " + id + "\n  got " + a + "\n  exp " + b); fails++; } else console.log("ok   " + id + (tag ? "  [" + tag + "]" : ""));
}

/* the akdariyya must add up to exactly one, and the grandfather must be exactly twice the sister */
(function () {
    var r = E.calc({ husband: 1, mother: 1, grandfather: 1, sis_f: 1 }, false, "eg");
    var sum = { n: 0, d: 1 }, got = {};
    r.rows.forEach(function (x) { if (!x.blocked && x.share.n) { got[x.key] = x.share; sum = E.add ? E.add(sum, x.share) : sum; } });
    n++;
    var g = got.grandfather, si = got.sis_f;
    var twice = g && si && (g.n * si.d === 2 * si.n * g.d);
    var whole = r.rows.reduce(function (acc, x) { return x.blocked || !x.share.n ? acc : acc; }, 0) === 0;
    var tot = r.rows.filter(function (x) { return !x.blocked && x.share.n; });
    var acc = tot.reduce(function (a, x) { return { n: a.n * x.share.d + x.share.n * a.d, d: a.d * x.share.d }; }, { n: 0, d: 1 });
    if (twice && acc.n === acc.d) console.log("ok   11g akdariyya: shares sum to 1 and the grandfather is twice the sister");
    else { console.log("FAIL 11g akdariyya: twice=" + twice + " sum=" + acc.n + "/" + acc.d); fails++; }
})();

var U = "UNVERIFIED: follows almwareeth, not independently verified";
t("01 wife + 2 sons", true, { wife: 1, son: 2 }, { wife: "1/8", son: "7/16" }, "SITE+LAW");
t("02 husband + daughter (radd)", false, { husband: 1, daughter: 1 }, { husband: "1/4", daughter: "3/4" }, "SITE+LAW art30");
t("03 wife + son + daughter", true, { wife: 1, son: 1, daughter: 1 }, { wife: "1/8", son: "7/12", daughter: "7/24" }, "SITE");
t("04 2 wives + son", true, { wife: 2, son: 1 }, { wife: "1/16", son: "7/8" }, "SITE");
t("05 daughter + father", true, { daughter: 1, father: 1 }, { daughter: "1/2", father: "1/2" }, "SITE");
t("06 husband + mother + father (Umariyya)", false, { husband: 1, mother: 1, father: 1 }, { husband: "1/2", mother: "1/6", father: "1/3" }, "SITE+LAW art14");
t("07 wife + mother + father (Umariyya)", true, { wife: 1, mother: 1, father: 1 }, { wife: "1/4", mother: "1/4", father: "1/2" }, "SITE+LAW art14");
t("08 husband + 2 full sisters (awl)", false, { husband: 1, sis_f: 2 }, { husband: "3/7", sis_f: "2/7" }, "SITE");
t("09 wife + 2 daughters + father + mother (Minbariyya)", true, { wife: 1, daughter: 2, father: 1, mother: 1 }, { wife: "1/9", daughter: "8/27", father: "4/27", mother: "4/27" }, "SITE");
t("10 Mushtaraka art 10", false, { husband: 1, mother: 1, bro_m: 1, sis_m: 1, bro_f: 1 }, { husband: "1/2", mother: "1/6", bro_m: "1/9", sis_m: "1/9", bro_f: "1/9" }, "SITE+LAW art10");
t("10b Mushtaraka, 2 maternal sisters + full brother", false, { husband: 1, mother: 1, sis_m: 2, bro_f: 1 }, { husband: "1/2", mother: "1/6", sis_m: "1/9", bro_f: "1/9" }, "SITE+LAW art10");
t("11 Akdariyya (husband, mother, grandfather, full sister) - Zaid, as IslamWeb 204760", false, { husband: 1, mother: 1, grandfather: 1, sis_f: 1 }, { husband: "1/3", mother: "2/9", grandfather: "8/27", sis_f: "4/27" }, "ISLAMWEB 204760");
/* the owner's decision: the akdariyya follows Zaid for Egypt too. 6 awls to 9 (3+2+1+3), then the grandfather and the
   sister divide 4/9 as residuaries, the male twice the female: 27ths 9, 6, 8, 4. */
/* the case is corrected from 27, and every share is a whole number of 27ths */
(function () {
    var r = E.calc({ husband: 1, mother: 1, grandfather: 1, sis_f: 1 }, false, "eg"), ok27 = r.ok && r.base === 27, got = {};
    r.rows.forEach(function (x) {
        if (x.blocked || !x.share.n) return;
        got[x.key] = x.share.n * 27 / x.share.d;
        if (got[x.key] !== Math.round(got[x.key])) ok27 = false;
    });
    n++;
    if (ok27 && got.husband === 9 && got.mother === 6 && got.grandfather === 8 && got.sis_f === 4)
        console.log("ok   11b Akdariyya: corrected from 27, shares 9 / 6 / 8 / 4  [ISLAMWEB 204760]");
    else { console.log("FAIL 11b Akdariyya 27ths: base=" + r.base + " got " + JSON.stringify(got)); fails++; }
})();
t("11c Akdariyya with two full sisters: the mother is cut to a sixth, the case awls to 9", false, { husband: 1, mother: 1, grandfather: 1, sis_f: 2 }, { husband: "1/3", mother: "1/9", grandfather: "1/9", sis_f: "2/9" }, "LAW art22 (awl 6->9, per sister)");
t("11d Akdariyya with a full brother: the siblings take the residue 2:1 after the sixth", false, { husband: 1, mother: 1, grandfather: 1, sis_f: 1, bro_f: 1 }, { husband: "1/2", mother: "1/6", grandfather: "1/6", bro_f: "1/9", sis_f: "1/18" }, "LAW art22");
t("11e Akdariyya stays Zaid's answer on the non-Egypt schools", false, { husband: 1, mother: 1, grandfather: 1, sis_f: 1 }, { husband: "1/3", mother: "2/9", grandfather: "8/27", sis_f: "4/27" }, "ISLAMWEB 204760");
/* the decision is Zaid's answer for Egypt and for the Zaid schools; Abu Hanifa's own answer stays on "nf" */
(function () {
    var r = E.calc({ husband: 1, mother: 1, grandfather: 1, sis_f: 1 }, false, "nf"), m = {};
    r.rows.forEach(function (x) { if (!x.blocked && x.share.n) m[x.key] = x.share.n + "/" + x.share.d; });
    n++;
    if (JSON.stringify(m) === '{"husband":"1/2","mother":"1/3","grandfather":"1/6"}')
        console.log("ok   11f Hanafi (nf) keeps Abu Hanifa's answer: the sister is excluded by the grandfather");
    else { console.log("FAIL 11f nf akdariyya changed: " + JSON.stringify(m)); fails++; }
})();
t("12 mother + grandfather + 2 full brothers", true, { mother: 1, grandfather: 1, bro_f: 2 }, { mother: "1/6", grandfather: "5/18", bro_f: "5/18" }, "SITE+LAW art22");
t("13 2 wives + 2 daughters + grandfather + full sister (1/6 floor)", true, { wife: 2, daughter: 2, grandfather: 1, sis_f: 1 }, { wife: "1/16", daughter: "1/3", grandfather: "1/6", sis_f: "1/24" }, U);
t("14 mother + daughter (radd)", true, { mother: 1, daughter: 1 }, { mother: "1/4", daughter: "3/4" }, "SITE");
t("15 father + mother + 2 full brothers (blocked, still cut mother)", true, { father: 1, mother: 1, bro_f: 2 }, { mother: "1/6", father: "5/6" }, "SITE+LAW art14");
t("16 wife + 2 daughters (radd, not to wife)", true, { wife: 1, daughter: 2 }, { wife: "1/8", daughter: "7/16" }, "SITE");
t("17 grandfather + 1 full sister", true, { grandfather: 1, sis_f: 1 }, { grandfather: "1/2", sis_f: "1/2" }, U);
t("18 grandfather + 2 full sisters", true, { grandfather: 1, sis_f: 2 }, { grandfather: "1/3", sis_f: "1/3" }, U);
t("20 wife only (radd to spouse, art 30)", true, { wife: 1 }, { wife: "1/1" }, "SITE+LAW art30");
t("21 husband only", false, { husband: 1 }, { husband: "1/1" }, "SITE+LAW art30");
t("22 grandfather + 1 full brother + 1 full sister", true, { grandfather: 1, bro_f: 1, sis_f: 1 }, { grandfather: "2/5", bro_f: "2/5", sis_f: "1/5" }, "SITE+LAW art22");
t("23 husband + grandfather + 2 full sisters (awl 6 to 8)", false, { husband: 1, grandfather: 1, sis_f: 2 }, { husband: "3/8", grandfather: "1/8", sis_f: "1/4" }, U);
t("24 mother + grandfather + 1 full sister", true, { mother: 1, grandfather: 1, sis_f: 1 }, { mother: "1/3", grandfather: "1/6", sis_f: "1/2" }, U);
t("25 daughter + son's daughter + paternal sister", true, { daughter: 1, sondau: 1, sis_p: 1 }, { daughter: "1/2", sondau: "1/6", sis_p: "1/3" }, "SITE");
t("26 2 daughters + son's daughter (blocked)", true, { daughter: 2, sondau: 1 }, { daughter: "1/2" }, "SITE");
t("28 mother + 2 maternal brothers (radd)", true, { mother: 1, bro_m: 2 }, { mother: "1/3", bro_m: "1/3" }, "SITE");
t("29 maternal grandmother + maternal sister", true, { gmother_m: 1, sis_m: 1 }, { gmother_m: "1/2", sis_m: "1/2" }, "SITE");
t("45b Umariyya with a blocked maternal grandmother (art. 14, 25)", false, { husband: 1, mother: 1, father: 1, gmother_m: 1 }, { husband: "1/2", mother: "1/6", father: "1/3" }, "LAW");
/* mu'adda: only the exact case checked on the site is supported */
t("27 grandfather + full sister + paternal brother (mu'adda)", true, { grandfather: 1, sis_f: 1, bro_p: 1 }, { grandfather: "1/4", sis_f: "1/2", bro_p: "1/4" }, U);
n++; var mu = E.calc({ grandfather: 1, sis_f: 2, bro_p: 1 }, true);
if (mu.ok || !mu.unsupported) { console.log("FAIL 27b other mu'adda combos must stay unsupported"); fails++; } else console.log("ok   27b grandfather + 2 full sisters + paternal brother -> unsupported (not checked on the site)");
/* amounts: exact integer arithmetic */
n++; (function () {
    var r = E.calc({ wife: 1, son: 2 }, true), tot = 0, ok = true;
    r.rows.forEach(function (x) { tot += E.cents(100000, x.each) * x.count; });
    if (E.cents(100000, { n: 1, d: 8 }) !== 1250000 || E.cents(100000, { n: 7, d: 16 }) !== 4375000 || tot !== 10000000) ok = false;
    if (E.cents(1, { n: 1, d: 3 }) !== 33 || E.cents(9999999999, { n: 1, d: 1 }) !== 999999999900) ok = false;
    /* max 10 digit amount stays below 2^53 for the biggest base (property check) */
    if (E.cents(9999999999, { n: 3999, d: 4000 }) > 9007199254740991) ok = false;
    if (ok) console.log("ok   amounts: 100000 wife+2 sons = 12500.00 + 2 x 43750.00, rounding, 10 digit max"); else { console.log("FAIL amounts"); fails++; }
})();
/* settlement order: funeral, debts, will (cap 1/3 unless approved), then heirs */
n++; (function () {
    var a = E.netEstate(100000, 5000, 15000, 50000, false), b = E.netEstate(100000, 5000, 15000, 50000, true), c2 = E.netEstate(1000, 0, 5000, 0, false), d = E.netEstate(90000, 0, 0, 10000, false);
    var ok = a.afterDebts === 8000000 && a.will === 2666666 && a.willCapped && a.net === 5333334 && b.will === 5000000 && !b.willCapped && b.net === 3000000 &&
        c2.net === 0 && c2.debtsExceeded && d.will === 1000000 && !d.willCapped && d.net === 8000000;
    var r = E.calc({ wife: 1, son: 2 }, true), sum = 0; r.rows.forEach(function (x) { sum += E.centsOf(a.net, x.each) * x.count; });
    if (Math.abs(sum - a.net) > 3) ok = false;   /* rounding to a cent may differ by a few cents in total */
    if (ok) console.log("ok   settlement: funeral, debts, will cap 1/3 / approved, debts above estate"); else { console.log("FAIL settlement", JSON.stringify([a, b, c2, d, sum])); fails++; }
})();
/* validation */
n++; if (E.calc({ husband: 1 }, true).error !== "male_with_husband") { console.log("FAIL husband with male deceased"); fails++; } else console.log("ok   validation: husband with male deceased");
n++; if (E.calc({}, true).error !== "no_heirs") { console.log("FAIL no heirs"); fails++; } else console.log("ok   validation: no heirs");
/* property test: every supported random combination sums to exactly 1 and has no negative share */
var seed = 12345; function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
var total = 0, bad = 0, unsup = 0;
for (var it = 0; it < 20000; it++) {
    var male = rnd() < 0.5, inp = {};
    E.KEYS.forEach(function (k) { if (rnd() < 0.22) inp[k] = k === "wife" ? 1 + Math.floor(rnd() * 4) : 1 + Math.floor(rnd() * 3); });
    if (male) delete inp.husband; else delete inp.wife;
    var r = E.calc(inp, male); total++;
    if (r.unsupported) { unsup++; continue; }
    if (!r.ok) { if (r.error === "no_heirs") continue; bad++; if (bad < 5) console.log("PROP FAIL", JSON.stringify(inp), male, r.error); continue; }
    var s = E.F(0);
    r.rows.forEach(function (x) { if (!x.blocked) { if (x.share.n < 0) bad++; s = E.add(s, x.share); } });
    if (s.n !== 1 || s.d !== 1) { bad++; if (bad < 5) console.log("PROP SUM", JSON.stringify(inp), male); }
}
n++; if (bad) { console.log("FAIL property: " + bad + " bad of " + total); fails++; } else console.log("ok   property: " + total + " random cases (" + unsup + " unsupported) all sum to exactly 1");
(function () {
    var inp = { husband: 1, mother: 1, sis_m: 2, bro_f: 1 }, okAll = true;
    ["nf", "bl", "sa"].forEach(function (sc) {
        var r = E.calc(inp, false, sc), m = {};
        r.rows.forEach(function (x) { if (!x.blocked) m[x.key] = x.share.n + "/" + x.share.d; });
        if (r.mushtaraka || m.husband !== "1/2" || m.mother !== "1/6" || m.sis_m !== "1/3" || m.bro_f !== "0/1") okAll = false;
    });
    n++; if (okAll) console.log("ok   school: no Mushtaraka for Hanafi/Hanbali/Saudi (almwareeth)"); else { console.log("FAIL school mushtaraka"); fails++; }
})();
(function () {
    function sh(inp, male, sc) { var r = E.calc(inp, male, sc), m = {}; r.rows.forEach(function (x) { if (!x.blocked) m[x.key] = x.share.n + "/" + x.share.d; }); return { r: r, m: JSON.stringify(m), j: JSON.stringify };}
    var checks = [
        [sh({ grandfather: 1, sis_f: 1 }, true, "gm").m, '{"grandfather":"2/3","sis_f":"1/3"}'],
        [sh({ grandfather: 1, sis_f: 1 }, true, "nf").m, '{"grandfather":"1/1"}'],
        [sh({ grandfather: 1, sis_f: 1 }, true, "jo").m, '{"grandfather":"1/2","sis_f":"1/2"}'],
        [sh({ husband: 1, mother: 1, grandfather: 1, sis_f: 1 }, false, "gm").m, '{"husband":"1/3","mother":"2/9","grandfather":"8/27","sis_f":"4/27"}'],
        [sh({ husband: 1, mother: 1, grandfather: 1, sis_f: 1 }, false, "nf").m, '{"husband":"1/2","mother":"1/3","grandfather":"1/6"}'],
        [sh({ husband: 1, mother: 1, grandfather: 1, sis_f: 1 }, false, "eg").m, '{"husband":"1/3","mother":"2/9","grandfather":"8/27","sis_f":"4/27"}'],
        [sh({ grandfather: 1, sis_f: 1, bro_p: 1 }, true, "sh").m, '{"grandfather":"2/5","sis_f":"1/2","bro_p":"1/10"}'],
        [sh({ grandfather: 1, sis_f: 1, bro_p: 1 }, true, "sa").m, '{"grandfather":"1/1"}'],
        [sh({ wife: 1 }, true, "mk").m, '{"wife":"1/4"}'],
        [sh({ wife: 1 }, true, "eg").m, '{"wife":"1/1"}'],
        [sh({ husband: 1 }, false, "sh").m, '{"husband":"1/2"}'],
        [sh({ husband: 1 }, false, "eg").m, '{"husband":"1/1"}']
    ], bad = 0;
    checks.forEach(function (c, i) { if (c[0] !== c[1]) { bad++; console.log("school check " + i + " got " + c[0] + " want " + c[1]); } });
    var b = E.calc({ wife: 1 }, true, "sh").bayt;
    if (!b || b.n !== 3 || b.d !== 4) bad++;
    n++; if (bad) { console.log("FAIL school battery"); fails++; } else console.log("ok   school battery (site results: Zayd, Abu Hanifa, Akdariyya, mu'adda, bayt al-mal)");
})();
(function () {
    function pr(inp, rel) { var o = E.calcPregnancy(inp, true, "eg", rel); if (!o.ok) return "ERR"; return o.rows.map(function (x) { return x.key + ":" + x.paid.n + "/" + x.paid.d + ":" + x.extra.n + "/" + x.extra.d; }).join(",") + "|" + o.held.n + "/" + o.held.d; }
    var checks = [
        [pr({ wife: 1, mother: 1, father: 1 }, "ibn"), "wife:1/8:1/8,father:1/6:1/3,mother:1/6:1/12|13/24"],
        [pr({ wife: 1 }, "ibn"), "wife:1/8:7/8|7/8"],
        [pr({ wife: 1, father: 1 }, "akhab"), "wife:1/4:0/1,father:3/4:0/1|0/1"],
        [pr({ wife: 1, mother: 1 }, "ibn"), "wife:1/8:1/8,mother:1/6:7/12|17/24"]
    ], bad = 0;
    checks.forEach(function (c, i) { if (c[0] !== c[1]) { bad++; console.log("pregnancy check " + i + " got " + c[0] + " want " + c[1]); } });
    n++; if (bad) { console.log("FAIL pregnancy"); fails++; } else console.log("ok   pregnancy (4 site cases: paid now, extra, held)");
})();
(function () {
    function ms(key) { var o = E.calcMissing({ wife: 1, mother: 1, father: 1 }, true, "eg", key); if (!o.ok) return "ERR"; return o.rows.map(function (x) { return x.key + ":" + x.paid.n + "/" + x.paid.d + ":" + x.extra.n + "/" + x.extra.d; }).join(",") + "|" + o.held.n + "/" + o.held.d; }
    var checks = [[ms("father"), "wife:1/4:0/1,mother:1/4:1/2|1/2"], [ms("mother"), "wife:1/4:0/1,father:1/2:1/4|1/4"], [ms("wife"), "father:1/2:1/6,mother:1/4:1/12|1/4"]], bad = 0;
    checks.forEach(function (c, i) { if (c[0] !== c[1]) { bad++; console.log("missing check " + i + " got " + c[0] + " want " + c[1]); } });
    n++; if (bad) { console.log("FAIL missing"); fails++; } else console.log("ok   missing person (3 site cases)");
})();
(function () {
    function bqs(i, l) { var o = E.calcBequest(i, true, "eg", l); if (!o.ok) return "ERR"; return o.rows.filter(function (r) { return !r.blocked; }).map(function (r) { return r.key + ":" + r.share.n + "/" + r.share.d; }).join(",") + "|" + o.bequests.map(function (b) { return b.kind + ":" + b.share.n + "/" + b.share.d; }).join(","); }
    var checks = [
        [bqs({ wife: 1, daughter: 1 }, [{ kind: "son", boys: 2, girls: 1 }]), "wife:1/8,daughter:1/2,sonson:3/10,sondau:3/40|"],
        [bqs({ daughter: 1 }, [{ kind: "son", boys: 1, girls: 0 }]), "daughter:1/2,sonson:1/2|"],
        [bqs({ son: 1 }, [{ kind: "son", boys: 1, girls: 0 }]), "son:2/3|son:1/3"],
        [bqs({ wife: 1, daughter: 2 }, [{ kind: "daughter", boys: 1, girls: 0 }]), "wife:17/192,daughter:119/192|daughter:7/24"]
    ], bad = 0;
    checks.forEach(function (c, i) { if (c[0] !== c[1]) { bad++; console.log("bequest check " + i + " got " + c[0] + " want " + c[1]); } });
    n++; if (bad) { console.log("FAIL obligatory bequest"); fails++; } else console.log("ok   obligatory bequest, Egypt (4 site cases)");
})();
(function(){var o=E.calcMissing({son:2},true,"eg","son");var r=o.rows[0];n++;if(!o.ok||r.count!==1||r.each.n+"/"+r.each.d!=="1/2"||o.held.n+"/"+o.held.d!=="1/2"){console.log("FAIL missing one of two sons");fails++;}else console.log("ok   missing one of two sons: the other holds 1/2, 1/2 is held");})();
(function(){var o=E.calcPregnancy({wife:1,son:1},true,"eg","ibn"),r=o.rows[1];n++;if(!o.ok||r.key!=="son"||r.paid.n+"/"+r.paid.d!=="7/16"||o.held.n+"/"+o.held.d!=="7/16"){console.log("FAIL pregnancy with an existing son");fails++;}else console.log("ok   pregnancy with an existing son: son 7/16, held 7/16");})();
console.log(fails ? (fails + " FAILED of " + n) : ("ALL " + n + " PASSED"));
process.exit(fails ? 1 : 0);
