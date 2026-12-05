/* mawareeth-engine.js - inheritance (fara'id) engine, Egyptian Law 77/1943 (v1). Pure ES5, integer fractions, no DOM.
   Lazy-loaded with js/mawareeth.js. Rules from Law 77/1943 arts 9-30 (text checked: 10, 14, 22, 30).
   Cases marked "almwareeth" follow the reference site almwareeth.com (Egypt option), NOT independently verified:
   see UNVERIFIED below. Scholar review is required before release.
   Heir keys (counts): husband, wife, father, mother, grandfather, gmother_m (mother's mother), gmother_p (father's mother),
   son, daughter, sonson, sondau, bro_f, sis_f, bro_p, sis_p, bro_m, sis_m, nephew_f, nephew_p, uncle_f, uncle_p. */
(function (root) {
    "use strict";

    /* ---------- integer fractions ---------- */
    function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = a % b; a = b; b = t; } return a || 1; }
    function F(n, d) { d = d === undefined ? 1 : d; if (d < 0) { n = -n; d = -d; } var g = gcd(n, d); return { n: n / g, d: d / g }; }
    function add(a, b) { return F(a.n * b.d + b.n * a.d, a.d * b.d); }
    function sub(a, b) { return F(a.n * b.d - b.n * a.d, a.d * b.d); }
    function mul(a, b) { return F(a.n * b.n, a.d * b.d); }
    function div(a, b) { return F(a.n * b.d, a.d * b.n); }
    function cmp(a, b) { var x = a.n * b.d, y = b.n * a.d; return x < y ? -1 : (x > y ? 1 : 0); }
    function isZero(a) { return a.n === 0; }
    var ZERO = F(0), ONE = F(1);
    function lcm(a, b) { return a / gcd(a, b) * b; }

    var KEYS = ["husband", "wife", "father", "mother", "grandfather", "gmother_m", "gmother_p", "son", "daughter", "sonson", "sondau",
        "bro_f", "sis_f", "bro_p", "sis_p", "bro_m", "sis_m", "nephew_f", "nephew_p", "uncle_f", "uncle_p"];
    var MAXC = { husband: 1, wife: 4, father: 1, mother: 1, grandfather: 1, gmother_m: 1, gmother_p: 1 };
    /* cases that follow almwareeth.com and are not independently verified (reported by the engine) */
    var UNVERIFIED = ["akdariyya", "grandfather_sisters", "grandfather_female_descendant", "mudadda"];

    function calc(input, deceasedMale, school) {
        school = school || "eg";
        if (["eg", "gm", "nf", "mk", "sh", "bl", "sa", "dz", "ma", "jo", "ae", "om", "kw", "tn"].indexOf(school) < 0) return { ok: false, error: null, unsupported: "school", noHeirs: false, rows: [], cases: [], unverified: [], notes: [], base: 1 };
        var c = {}, i, k, notes = [], cases = [], unverified = [], clamped = [], invalid = [];
        /* v8.9.108 (audit): a count may arrive as text with separators or Arabic-Indic digits ("١٢٠", "1,200"); one that is not a number is
           reported in `invalid` (counted as 0), and a count cut to its limit (99, or the fixed limit of a single heir) is reported in `clamped`. */
        function nn(x) {
            if (typeof x === "number") return x;
            if (x === null || x === undefined || x === "") return 0;
            var t = String(x).trim().replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x660); }).replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x6F0); }).replace(/[\u066C,\s\u00A0']/g, "");
            return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
        }
        for (i = 0; i < KEYS.length; i++) {
            k = KEYS[i];
            var raw = nn(input && input[k]), asked;
            if (!isFinite(raw)) { invalid.push(k); raw = 0; }
            asked = Math.max(0, Math.floor(raw)); c[k] = asked;
            if (MAXC[k] !== undefined && c[k] > MAXC[k]) c[k] = MAXC[k];
            if (c[k] > 99) c[k] = 99;
            if (c[k] !== asked) clamped.push({ key: k, asked: asked, used: c[k] });
        }
        var out = { clamped: clamped, invalid: invalid, ok: true, error: null, unsupported: null, noHeirs: false, rows: [], cases: cases, unverified: unverified, notes: notes, base: 1 };
        /* ---- validation ---- */
        if (deceasedMale && c.husband) { out.ok = false; out.error = "male_with_husband"; return out; }
        if (!deceasedMale && c.wife) { out.ok = false; out.error = "female_with_wife"; return out; }
        var any = false; for (i = 0; i < KEYS.length; i++) if (c[KEYS[i]]) any = true;
        if (!any) { out.ok = false; out.error = "no_heirs"; out.noHeirs = true; return out; }

        var blocked = {}, why = {};
        function block(key, by) { if (c[key] && !blocked[key]) { blocked[key] = true; why[key] = by; } }
        var hasSon = c.son > 0, hasDau = c.daughter > 0, hasSonson = c.sonson > 0, hasSondau = c.sondau > 0;
        var maleDesc = hasSon || hasSonson;                    /* son or son's son */
        var anyDesc = hasSon || hasDau || hasSonson || hasSondau;
        var femDescOnly = !maleDesc && (hasDau || hasSondau);  /* female descendants, no male descendant */

        /* ---- hajb (exclusion), arts 23-29 ---- */
        if (hasSon) { block("sonson", "son"); block("sondau", "son"); }
        if (c.daughter >= 2 && !hasSon && !hasSonson) block("sondau", "two_daughters");
        if (c.father) { block("grandfather", "father"); block("gmother_p", "father"); }
        if (c.mother) { block("gmother_m", "mother"); block("gmother_p", "mother"); }
        /* maternal siblings */
        if (anyDesc) { block("bro_m", "descendant"); block("sis_m", "descendant"); }
        if (c.father) { block("bro_m", "father"); block("sis_m", "father"); }
        if (c.grandfather && !blocked.grandfather) { block("bro_m", "grandfather"); block("sis_m", "grandfather"); }
        /* full siblings */
        if (maleDesc) { block("bro_f", "male_descendant"); block("sis_f", "male_descendant"); }
        if (c.father) { block("bro_f", "father"); block("sis_f", "father"); }
        var abuHanifa = ["nf", "sa", "om"].indexOf(school) >= 0, zayd = ["eg", "jo", "kw", "nf", "sa", "om"].indexOf(school) < 0;
        if (abuHanifa && c.grandfather && !blocked.grandfather) { block("bro_f", "grandfather"); block("sis_f", "grandfather"); block("bro_p", "grandfather"); block("sis_p", "grandfather"); }
        var gfActive = c.grandfather && !blocked.grandfather;
        /* sisters as residuaries with female descendants rank as brothers */
        var sisFAsaba = !!(c.sis_f && !c.bro_f && femDescOnly && !blocked.sis_f);
        /* paternal siblings */
        if (maleDesc) { block("bro_p", "male_descendant"); block("sis_p", "male_descendant"); }
        if (c.father) { block("bro_p", "father"); block("sis_p", "father"); }
        if (c.bro_f && !blocked.bro_f) { block("bro_p", "full_brother"); block("sis_p", "full_brother"); }
        if (sisFAsaba) { block("bro_p", "full_sister"); block("sis_p", "full_sister"); }
        if (c.sis_f >= 2 && !blocked.sis_f && !c.bro_p && !sisFAsaba) block("sis_p", "two_full_sisters");
        /* nephews and uncles */
        var sibAsaba = (c.bro_f && !blocked.bro_f) || (c.bro_p && !blocked.bro_p) || sisFAsaba ||
            (c.sis_p && !blocked.sis_p && femDescOnly && !c.sis_f && !c.bro_p);
        var upper = maleDesc || c.father || gfActive;
        ["nephew_f", "nephew_p", "uncle_f", "uncle_p"].forEach(function (x) {
            if (upper) block(x, maleDesc ? "male_descendant" : (c.father ? "father" : "grandfather"));
            else if (sibAsaba) block(x, "brother");
        });
        /* maternal siblings never block nephews/uncles */
        if (c.nephew_f && !blocked.nephew_f) block("nephew_p", "full_nephew");
        if (c.nephew_f || c.nephew_p) { if ((c.nephew_f && !blocked.nephew_f) || (c.nephew_p && !blocked.nephew_p)) { block("uncle_f", "nephew"); block("uncle_p", "nephew"); } }
        if (c.uncle_f && !blocked.uncle_f) block("uncle_p", "full_uncle");

        function active(k) { return c[k] > 0 && !blocked[k]; }
        /* grandfather with BOTH full and paternal siblings (mu'adda) is outside v1 */
        if (gfActive) {
            var fSib = active("bro_f") || active("sis_f"), pSib = active("bro_p") || active("sis_p");
            if (fSib && pSib) {
                /* ONLY the exact case checked on almwareeth.com (Egypt option): grandfather + 1 full sister + 1 paternal brother.
                   Result there: sister 1/2, grandfather 1/4, paternal brother 1/4. Follows almwareeth, not independently verified. */
                var only = true, kk2;
                for (kk2 = 0; kk2 < KEYS.length; kk2++) if (c[KEYS[kk2]] && ["grandfather", "sis_f", "bro_p"].indexOf(KEYS[kk2]) < 0) only = false;
                if (only && c.grandfather === 1 && c.sis_f === 1 && c.bro_p === 1) {
                    var mf = zayd ? { grandfather: F(2, 5), sis_f: F(1, 2), bro_p: F(1, 10) } : { grandfather: F(1, 4), sis_f: F(1, 2), bro_p: F(1, 4) };
                    for (i = 0; i < KEYS.length; i++) { k = KEYS[i]; if (c[k]) out.rows.push({ key: k, count: 1, blocked: false, by: null, share: mf[k], each: mf[k], kind: null }); }
                    out.base = zayd ? 10 : 4; cases.push("mudadda"); unverified.push("mudadda");
                    out.awl = false; out.radd = false; out.mushtaraka = false; out.umariyya = false;
                    return out;
                }
                out.ok = false; out.unsupported = "grandfather_full_and_paternal_siblings"; return out; }
        }

        /* ---- shares ---- */
        var fixed = {};      /* key -> fraction (group total) */
        var asabaKey = {};   /* keys that take from the remainder */
        function setFixed(k, fr) { fixed[k] = fr; }

        /* spouse */
        if (active("husband")) setFixed("husband", anyDesc ? F(1, 4) : F(1, 2));
        if (active("wife")) setFixed("wife", anyDesc ? F(1, 8) : F(1, 4));

        /* mother */
        var sibCount = c.bro_f + c.sis_f + c.bro_p + c.sis_p + c.bro_m + c.sis_m;   /* art 14 counts blocked brothers/sisters too */
        var umariyya = false;
        if (active("mother")) {
            if (anyDesc || sibCount >= 2) setFixed("mother", F(1, 6));
            else if (c.father && !anyDesc && (c.husband || c.wife) && sibCount === 0) {
                umariyya = true;
                setFixed("mother", div(sub(ONE, c.husband ? F(1, 2) : F(1, 4)), F(3)));
                cases.push("umariyya");
            } else setFixed("mother", F(1, 3));
        }
        /* grandmothers: 1/6 shared */
        var gms = (active("gmother_m") ? 1 : 0) + (active("gmother_p") ? 1 : 0);
        if (gms) { var gshare = F(1, 6); if (active("gmother_m")) setFixed("gmother_m", div(gshare, F(gms))); if (active("gmother_p")) setFixed("gmother_p", div(gshare, F(gms))); }

        /* descendants */
        if (active("daughter") && !hasSon) setFixed("daughter", c.daughter === 1 ? F(1, 2) : F(2, 3));
        else if (active("daughter")) asabaKey.daughter = true;
        if (active("sondau") && !hasSonson) {
            if (!hasDau) setFixed("sondau", c.sondau === 1 ? F(1, 2) : F(2, 3));
            else if (c.daughter === 1) setFixed("sondau", F(1, 6));
        } else if (active("sondau")) { /* with son's son: residuary 2:1 */ }

        /* father / grandfather as parent */
        var parent = c.father ? "father" : (gfActive ? "grandfather" : null);
        var gfSiblings = !!(gfActive && (active("bro_f") || active("sis_f") || active("bro_p") || active("sis_p")));
        if (parent && !(parent === "grandfather" && gfSiblings)) {
            if (maleDesc || femDescOnly) setFixed(parent, F(1, 6));
            if (!maleDesc) asabaKey[parent] = true;      /* takes the remainder (also with female descendants, after 1/6) */
        }

        /* sisters / brothers (when no grandfather-with-siblings) */
        function sibFixedShares() {
            if (!sisFAsaba && active("sis_f") && !active("bro_f") && !femDescOnly) setFixed("sis_f", c.sis_f === 1 ? F(1, 2) : F(2, 3));
            if (active("sis_p") && !active("bro_p") && !femDescOnly) {
                if (!active("sis_f")) setFixed("sis_p", c.sis_p === 1 ? F(1, 2) : F(2, 3));
                else if (c.sis_f === 1 && !sisFAsaba) setFixed("sis_p", F(1, 6));
            }
        }
        if (active("bro_m") || active("sis_m")) {
            var mc = (active("bro_m") ? c.bro_m : 0) + (active("sis_m") ? c.sis_m : 0);
            var mshare = mc === 1 ? F(1, 6) : F(1, 3);
            if (active("bro_m")) setFixed("bro_m", mul(mshare, F(c.bro_m, mc)));
            if (active("sis_m")) setFixed("sis_m", mul(mshare, F(c.sis_m, mc)));
        }

        function total() { var s = ZERO, kk; for (kk in fixed) if (fixed.hasOwnProperty(kk)) s = add(s, fixed[kk]); return s; }

        if (gfSiblings) {
            /* ---- art 22: grandfather with brothers and sisters ---- */
            sibFixedShares();               /* sisters' fixed shares (used when no brother and no female descendant) */
            var sibs = active("bro_f") || active("sis_f") ? "f" : "p";
            var nb = sibs === "f" ? (active("bro_f") ? c.bro_f : 0) : (active("bro_p") ? c.bro_p : 0);
            var ns = sibs === "f" ? (active("sis_f") ? c.sis_f : 0) : (active("sis_p") ? c.sis_p : 0);
            var kb = sibs === "f" ? "bro_f" : "bro_p", ks = sibs === "f" ? "sis_f" : "sis_p";
            var others = total();           /* fixed shares of everyone except grandfather and the siblings */
            var sixth = F(1, 6);
            /* The akdariyya (الغرّاء): husband, mother, grandfather, one full sister. Zaid's answer, and the one the
               project follows for Egypt too (IslamWeb fatwa 204760: the mother takes a third, the case awls 6 -> 9,
               then the grandfather and the sister share 4/9 as residuaries, the male twice the female: 9/27, 6/27, 8/27, 4/27). */
            var akdZ = (zayd || school === "eg") && sibs === "f" && nb === 0 && c.husband === 1 && c.mother === 1 && c.grandfather === 1 && c.sis_f === 1 && !anyDesc && !c.wife && Object.keys(fixed).length === 3 && fixed.sis_f;
            if (akdZ) {
                setFixed("husband", F(9, 27)); setFixed("mother", F(6, 27)); setFixed("grandfather", F(8, 27)); setFixed("sis_f", F(4, 27));
                cases.push("akdariyya"); unverified.push("akdariyya");
            } else if (nb === 0 && !femDescOnly && !zayd) {
                /* sisters only, no female descendant: sisters keep their fixed share, grandfather takes the remainder, never less than 1/6 */
                var rem = sub(ONE, total());
                setFixed("grandfather", cmp(rem, sixth) < 0 ? sixth : rem);
                asabaKey.grandfather = false;
                if (cmp(rem, sixth) < 0 && cmp(total(), ONE) > 0) cases.push("awl");
                if (!(unverified.indexOf("grandfather_sisters") >= 0)) unverified.push("grandfather_sisters");
                if (c.husband && c.mother && !c.father && c.sis_f === 1 && sibs === "f" && Object.keys(fixed).length === 4 && !anyDesc && !c.wife) { cases.push("akdariyya"); unverified.push("akdariyya"); }
            } else {
                /* muqasama as a brother: units grandfather 2, brother 2, sister 1; female descendants take their fixed shares first */
                if (zayd) { delete fixed[ks]; delete fixed[kb]; }
                var remainder = sub(ONE, total());
                var units = 2 + 2 * nb + ns, gfShare = mul(remainder, F(2, units));
                if (zayd) { var th = mul(remainder, F(1, 3)); if (cmp(th, gfShare) > 0) gfShare = th; }
                if (cmp(gfShare, sixth) < 0) gfShare = sixth;
                /* the 1/6 floor wins even when the remainder is smaller (awl handles any excess) */
                setFixed("grandfather", gfShare);
                var left = sub(ONE, total());
                if (cmp(left, ZERO) < 0) left = ZERO;
                var sunits = 2 * nb + ns;
                if (sunits) {
                    if (nb) setFixed(kb, mul(left, F(2 * nb, sunits)));
                    if (ns) setFixed(ks, mul(left, F(ns, sunits)));
                }
                if (femDescOnly && !nb && unverified.indexOf("grandfather_female_descendant") < 0) unverified.push("grandfather_female_descendant");
                if (femDescOnly && !nb) cases.push("grandfather_female_descendant");
            }
            asabaKey = {};
        } else {
            sibFixedShares();
        }

        /* ---- mushtaraka (art 10): husband + mother/grandmother + 2+ maternal siblings + full brother(s), fixed shares exhaust the estate ---- */
        var mushtaraka = false;
        if (active("husband") && (active("mother") || gms) && (c.bro_m + c.sis_m) >= 2 && !blocked.bro_m && (active("bro_f")) && !gfSiblings && ["nf", "bl", "sa"].indexOf(school) < 0) {
            var tf = total();
            if (cmp(tf, ONE) === 0) {
                mushtaraka = true;
                var third = F(1, 3), people = c.bro_m + c.sis_m + c.bro_f + (active("sis_f") ? c.sis_f : 0);
                delete fixed.bro_m; delete fixed.sis_m;
                fixed.bro_m = c.bro_m ? mul(third, F(c.bro_m, people)) : undefined; if (!c.bro_m) delete fixed.bro_m;
                if (c.sis_m) fixed.sis_m = mul(third, F(c.sis_m, people));
                fixed.bro_f = mul(third, F(c.bro_f, people));
                if (active("sis_f")) fixed.sis_f = mul(third, F(c.sis_f, people));
                cases.push("mushtaraka");
                delete asabaKey.bro_f;
            }
        }

        /* ---- residuaries ('asaba) from what is left ---- */
        var remain = sub(ONE, total());
        function residuaryClass() {
            /* returns the first class that can take the remainder: [ {male: key, female: key|null} ] */
            if (active("son")) return { m: "son", f: "daughter" };
            if (active("sonson")) return { m: "sonson", f: "sondau" };
            if (asabaKey.father) return { m: "father", f: null };
            if (asabaKey.grandfather) return { m: "grandfather", f: null };
            if (active("bro_f")) return { m: "bro_f", f: "sis_f" };
            if (sisFAsaba) return { m: null, f: "sis_f" };
            if (active("bro_p")) return { m: "bro_p", f: "sis_p" };
            if (active("sis_p") && !active("sis_f") && femDescOnly && !active("bro_p") && !fixed.sis_p) return { m: null, f: "sis_p" };
            if (active("nephew_f")) return { m: "nephew_f", f: null };
            if (active("nephew_p")) return { m: "nephew_p", f: null };
            if (active("uncle_f")) return { m: "uncle_f", f: null };
            if (active("uncle_p")) return { m: "uncle_p", f: null };
            return null;
        }
        var res = residuaryClass();
        if (res && cmp(remain, ZERO) > 0) {
            var mk = res.m, fk = res.f, mc2 = mk ? c[mk] : 0, fc2 = (fk && active(fk)) ? c[fk] : 0;
            if (!mk) mc2 = 0;
            /* a father/grandfather takes the whole remainder; a female companion exists only for son-type, brother-type */
            var u = 2 * mc2 + fc2;
            if (u > 0) {
                if (mk && mc2) fixed[mk] = add(fixed[mk] || ZERO, mul(remain, F(2 * mc2, u)));
                if (fk && fc2) fixed[fk] = add(fixed[fk] || ZERO, mul(remain, F(fc2, u)));
            }
        }

        /* ---- awl / radd ---- */
        var sum = total(), awl = false, radd = false, kk;
        if (cmp(sum, ONE) > 0) {
            awl = true; cases.push("awl");
            for (kk in fixed) if (fixed.hasOwnProperty(kk)) fixed[kk] = div(fixed[kk], sum);
        } else if (cmp(sum, ONE) < 0) {
            /* nobody took the remainder: radd to fixed-share heirs other than the spouses (art 30) */
            var nonSp = ZERO, spouse = ZERO;
            for (kk in fixed) if (fixed.hasOwnProperty(kk)) { if (kk === "husband" || kk === "wife") spouse = add(spouse, fixed[kk]); else nonSp = add(nonSp, fixed[kk]); }
            var rest = sub(ONE, sum);
            if (!isZero(nonSp)) {
                radd = true; cases.push("radd");
                for (kk in fixed) if (fixed.hasOwnProperty(kk) && kk !== "husband" && kk !== "wife") fixed[kk] = add(fixed[kk], mul(rest, div(fixed[kk], nonSp)));
            } else if (!isZero(spouse)) {
                if (school === "mk" || school === "sh") {
                    cases.push("bayt_almal"); notes.push("bayt_almal"); out.bayt = rest;
                } else {
                    radd = true; cases.push("radd_spouse"); notes.push("radd_spouse");
                    fixed[active("husband") ? "husband" : "wife"] = ONE;
                }
            }
        }

        /* ---- special names ---- */
        if (c.wife && c.daughter === 2 && c.father && c.mother && !hasSon && Object.keys(fixed).length === 4 && awl) cases.push("minbariyya");

        /* ---- build rows ---- */
        var base = 1;
        for (i = 0; i < KEYS.length; i++) {
            k = KEYS[i]; if (!c[k]) continue;
            var row = { key: k, count: c[k], blocked: !!blocked[k], by: why[k] || null, share: ZERO, each: ZERO, kind: null };
            if (!blocked[k] && fixed[k] && !isZero(fixed[k])) {
                row.share = fixed[k]; row.each = div(fixed[k], F(c[k]));
                row.kind = awl ? "awl" : (radd && k !== "husband" && k !== "wife" ? "radd" : null);
            }
            out.rows.push(row);
        }
        for (i = 0; i < out.rows.length; i++) { var rr = out.rows[i]; if (!rr.blocked && !isZero(rr.each)) base = lcm(base, rr.each.d); }
        out.base = base;
        out.awl = awl; out.radd = radd; out.mushtaraka = mushtaraka; out.umariyya = umariyya;
        for (i = 0; i < unverified.length; ) { if (unverified.indexOf(unverified[i]) !== i) unverified.splice(i, 1); else i++; }
        for (i = 0; i < cases.length; ) { if (cases.indexOf(cases[i]) !== i) cases.splice(i, 1); else i++; }
        /* sanity: shares must add up to exactly 1 */
        var chk = out.bayt || ZERO; out.rows.forEach(function (r) { if (!r.blocked) chk = add(chk, r.share); });
        if (cmp(chk, ONE) !== 0) { out.ok = false; out.error = "sum_mismatch"; }
        return out;
    }
    /* amount in whole units (max 10 digits) times share n/d, rounded to the nearest 0.01, integers only. Returns cents. */
    function cents(a, f) { return Math.floor((a * 200 * f.n + f.d) / (2 * f.d)); }
    /* share n/d of an amount given in cents, rounded to the nearest cent, integers only; null when too large for exact arithmetic */
    function centsOf(ac, f) { var v = ac * 2 * f.n + f.d; if (v > 9007199254740991) return null; return Math.floor(v / (2 * f.d)); }
    /* estate settlement order: funeral costs, then debts, then the will (max 1/3 of what is left unless the heirs approve), then the heirs.
       All inputs are whole units; the result is in cents. */
    function netEstate(total, funeral, debts, will, approved) {
        function c100(x) { return Math.round((+x || 0) * 100); }   /* whole cents, no float drift */
        var t = Math.max(0, c100(total)), fu = Math.max(0, Math.min(c100(funeral), t)), afterF = t - fu;   /* floors: a negative estate never shows a negative funeral or debt */
        var de = Math.max(0, Math.min(c100(debts), afterF)), afterD = afterF - de;
        var third = Math.floor(afterD / 3), w = Math.min(c100(will), afterD), capped = false;
        if (w > third && !approved) { w = third; capped = true; }
        return { total: t, funeral: fu, debts: de, afterDebts: afterD, will: w, willCapped: capped, willInput: c100(will), net: afterD - w, debtsExceeded: c100(debts) > afterF || c100(funeral) > t };
    }
    /* pregnancy: the fetus may be a child etc. Paid now = each existing heir's smallest share over the possible outcomes
       (fetus not born, one boy, one girl); held = what is kept back for the fetus. extra = most the heir could still receive.
       Checked on almwareeth.com for fetus = child (3 cases) and fetus = paternal sibling blocked by the father; follows almwareeth, not independently verified. */
    var FETUS = { ibn: ["son", "daughter"], ibnibn: ["sonson", "sondau"], akhab: ["bro_p", "sis_p"], akhshaq: ["bro_f", "sis_f"], akhum: ["bro_m", "sis_m"],
        ibnakhshaq: ["nephew_f", null], ibnakhab: ["nephew_p", null], amshaq: ["uncle_f", null], amab: ["uncle_p", null] };
    function calcPregnancy(input, deceasedMale, school, relation) {
        var fk = FETUS[relation];
        if (!fk) return { ok: false, unsupported: "fetus_relation" };
        var base = calc(input, deceasedMale, school);
        if (!base.ok) return { ok: false, error: base.error, unsupported: base.unsupported };
        var scen = [], i, k;
        function withFetus(key, n) { var o = {}; for (k in input) if (input.hasOwnProperty(k)) o[k] = input[k]; o[key] = (+o[key] || 0) + n; return calc(o, deceasedMale, school); }
        scen.push(base);
        if (fk[0]) scen.push(withFetus(fk[0], 1));
        if (fk[1]) { scen.push(withFetus(fk[1], 1)); }
        for (i = 0; i < scen.length; i++) if (!scen[i].ok) return { ok: false, unsupported: scen[i].unsupported || "pregnancy_case", error: scen[i].error };
        var rows = [], paidSum = ZERO_F();
        base.rows.forEach(function (r) {
            var mn = null, mx = null;
            scen.forEach(function (sc) {
                var rr = null; sc.rows.forEach(function (x) { if (x.key === r.key) rr = x; });
                var sh = (rr && !rr.blocked) ? mul(div(rr.share, F(rr.count)), F(r.count)) : ZERO_F();   /* compare per person: the fetus can be the same kind as an existing heir */
                if (mn === null || cmp(sh, mn) < 0) mn = sh; if (mx === null || cmp(sh, mx) > 0) mx = sh;
            });
            rows.push({ key: r.key, count: r.count, blocked: r.blocked, by: r.by, paid: mn, extra: sub(mx, mn), each: div(mn, F(r.count)) });
            paidSum = add(paidSum, mn);
        });
        return { ok: true, rows: rows, held: sub(ONE, paidSum), base: base };
    }
    /* missing person: one heir of type `key` is missing. Same rule as pregnancy over two outcomes: the missing heir is alive, or is dead
       (and so not counted). Paid now = smallest share; extra = most the heir could still get; held = what stays for the missing heir.
       Checked on almwareeth.com (wife + mother + father, each of the three missing); follows almwareeth, not independently verified. */
    function calcMissing(input, deceasedMale, school, key) {
        if (!input || !(+input[key] > 0)) return { ok: false, unsupported: "missing_key" };
        var alive = calc(input, deceasedMale, school), o = {}, k;
        for (k in input) if (input.hasOwnProperty(k)) o[k] = input[k];
        o[key] = (+o[key]) - 1;
        var dead = calc(o, deceasedMale, school);
        if (!alive.ok) return { ok: false, error: alive.error, unsupported: alive.unsupported };
        if (!dead.ok && dead.error !== "no_heirs") return { ok: false, error: dead.error, unsupported: dead.unsupported || "missing_case" };
        function sh(res, kk) { var r = null; if (res.ok) res.rows.forEach(function (x) { if (x.key === kk && !x.blocked) r = x; }); return r ? r.share : ZERO_F(); }
        var rows = [], paidSum = ZERO_F();
        alive.rows.forEach(function (r) {
            if (r.key === key && r.count === 1) return;
            if (r.key === key && r.count > 1) {   /* the missing one is one of several of the same kind: the others hold the smaller per-person share */
                var aE = div(sh(alive, r.key), F(r.count)), dE = div(sh(dead, r.key), F(r.count - 1)), lo = cmp(aE, dE) < 0 ? aE : dE, hi = cmp(aE, dE) > 0 ? aE : dE, m1 = F(r.count - 1);
                rows.push({ key: r.key, count: r.count - 1, paid: mul(lo, m1), extra: mul(sub(hi, lo), m1), each: lo });
                paidSum = add(paidSum, mul(lo, m1));
                return;
            }
            var a1 = sh(alive, r.key), d1 = sh(dead, r.key), mn = cmp(a1, d1) < 0 ? a1 : d1, mx = cmp(a1, d1) > 0 ? a1 : d1;
            rows.push({ key: r.key, count: r.count, blocked: r.blocked, by: r.by, paid: mn, extra: sub(mx, mn), each: div(mn, F(r.count)) });
            paidSum = add(paidSum, mn);
        });
        return { ok: true, rows: rows, held: sub(ONE, paidSum), base: alive };
    }
    /* Egyptian obligatory bequest (Law 71 of 1946): grandchildren of a child who died before the deceased.
       Due = what the dead parent would have inherited if alive, at most 1/3 of the estate (all lines together), minus what the grandchildren
       already inherit. Son's children inherit as son's children when nothing blocks them; daughter's children never inherit (so they get the bequest).
       The bequest is taken first, split 2:1 male:female; the heirs share the rest by the normal rules. Checked on almwareeth.com (4 cases),
       follows almwareeth, not independently verified. lines: [{ kind: "son"|"daughter", boys, girls }]. */
    function calcBequest(input, deceasedMale, school, lines) {
        var k, withG = {}, plain = {}, third = F(1, 3), dues = [], totalDue = ZERO_F(), i;
        for (k in input) if (input.hasOwnProperty(k)) { withG[k] = input[k]; plain[k] = input[k]; }
        lines = (lines || []).filter(function (l) { return (+l.boys || 0) + (+l.girls || 0) > 0; });
        if (!lines.length) return { ok: false, unsupported: "bequest_none" };
        for (i = 0; i < lines.length; i++) if (lines[i].kind === "son") { withG.sonson = (+withG.sonson || 0) + (+lines[i].boys || 0); withG.sondau = (+withG.sondau || 0) + (+lines[i].girls || 0); }
        var base = calc(withG, deceasedMale, school);
        if (!base.ok) return { ok: false, error: base.error, unsupported: base.unsupported };
        for (i = 0; i < lines.length; i++) {
            var l = lines[i], hyp = {}, X = ZERO_F(), sp = ZERO_F();
            for (k in plain) if (plain.hasOwnProperty(k)) hyp[k] = plain[k];
            var key = l.kind === "son" ? "son" : "daughter";
            hyp[key] = (+hyp[key] || 0) + 1;
            var hr = calc(hyp, deceasedMale, school);
            if (!hr.ok) return { ok: false, error: hr.error, unsupported: hr.unsupported || "bequest_case" };
            hr.rows.forEach(function (x) { if (x.key === key && !x.blocked) sp = x.each; });
            if (l.kind === "son") base.rows.forEach(function (x) { if ((x.key === "sonson" || x.key === "sondau") && !x.blocked) X = add(X, x.share); });
            var due = sub(cmp(sp, third) < 0 ? sp : third, X);
            if (cmp(due, ZERO_F()) < 0) due = ZERO_F();
            if (cmp(due, ZERO_F()) > 0 && cmp(X, ZERO_F()) > 0) return { ok: false, unsupported: "bequest_topup" };
            dues.push(due); totalDue = add(totalDue, due);
        }
        if (cmp(totalDue, third) > 0) { var sc = div(third, totalDue); dues = dues.map(function (d) { return mul(d, sc); }); totalDue = third; }
        var rest = sub(ONE, totalDue), rows = [];
        var heirsInput = {};
        for (k in plain) if (plain.hasOwnProperty(k)) heirsInput[k] = plain[k];
        for (i = 0; i < lines.length; i++) if (lines[i].kind === "son" && cmp(dues[i], ZERO_F()) === 0) { heirsInput.sonson = (+heirsInput.sonson || 0) + (+lines[i].boys || 0); heirsInput.sondau = (+heirsInput.sondau || 0) + (+lines[i].girls || 0); }
        var hres = calc(heirsInput, deceasedMale, school);
        if (!hres.ok) return { ok: false, error: hres.error, unsupported: hres.unsupported };
        hres.rows.forEach(function (r) {
            var sh = r.blocked ? ZERO_F() : mul(r.share, rest);
            rows.push({ key: r.key, count: r.count, blocked: r.blocked, by: r.by, share: sh, each: r.blocked ? ZERO_F() : div(sh, F(r.count)) });
        });
        var bq = [];
        for (i = 0; i < lines.length; i++) if (cmp(dues[i], ZERO_F()) > 0) {
            var b = +lines[i].boys || 0, g = +lines[i].girls || 0, u = 2 * b + g;
            bq.push({ kind: lines[i].kind, boys: b, girls: g, share: dues[i], eachBoy: b ? mul(dues[i], F(2, u)) : null, eachGirl: g ? mul(dues[i], F(1, u)) : null });
        }
        return { ok: true, rows: rows, bequests: bq, total: totalDue, base: base };
    }
    function ZERO_F() { return F(0, 1); }
    var api = { centsOf: centsOf, netEstate: netEstate, cents: cents, calc: calc, calcPregnancy: calcPregnancy, calcMissing: calcMissing, calcBequest: calcBequest, KEYS: KEYS, UNVERIFIED: UNVERIFIED, F: F, add: add, sub: sub, mul: mul, div: div, cmp: cmp, gcd: gcd, lcm: lcm };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    if (root) { root.APL = root.APL || {}; root.APL.mawEngine = api; }
})(typeof window !== "undefined" ? window : null);
