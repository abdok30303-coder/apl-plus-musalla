/* v8.9.142: the ayah highlight is a transparent gold wash, and the verse stays readable on it.
   Owner, 14 Dec 2026: "نفس الشئ بصلاة لانشر يبقى هاي لايت اصفر" - the green band on the ayah the remote stands on / the
   reciter is reading becomes the launcher's gold, drawn the way Abrar draws it: a wash over the paper, the verse text
   unchanged on top of it.

   The number that decides whether the ayah can be read is the VERSE TEXT on the band, not the band against the page:
     - verse text on the band >= 4.5:1   (the words stay as easy to read as before, or easier)
     - the band is still noticeable: dE (CIE76) against the page >= 5 - a tint has to be seen without becoming a block.
   Both are computed here from the real --hlc value in app/css/custom.css, composited over the page colour it is drawn on. */
"use strict";
var fs = require("fs"), assert = require("assert");
var css = fs.readFileSync(__dirname + "/../app/css/custom.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }

/* --- WCAG relative luminance / contrast, and CIE76 dE --- */
function lin(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
function lum(c) { return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]); }
function ratio(a, b) { var x = lum(a), y = lum(b); if (x < y) { var t = x; x = y; y = t; } return (x + 0.05) / (y + 0.05); }
function lab(c) {
    var r = lin(c[0]), g = lin(c[1]), b = lin(c[2]);
    var X = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
    var Y = r * 0.2126 + g * 0.7152 + b * 0.0722;
    var Z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
    function f(t) { return t > 0.008856 ? Math.pow(t, 1 / 3) : 7.787 * t + 16 / 116; }
    var fx = f(X), fy = f(Y), fz = f(Z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
function dE(a, b) { var x = lab(a), y = lab(b); return Math.sqrt(Math.pow(x[0] - y[0], 2) + Math.pow(x[1] - y[1], 2) + Math.pow(x[2] - y[2], 2)); }
function parse(s) {
    s = String(s).trim();
    if (s[0] === "#") {
        var h = s.slice(1);
        if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
        return { rgb: [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)], a: 1 };
    }
    var m = /rgba?\(([^)]+)\)/.exec(s);
    if (!m) return null;
    var p = m[1].split(",").map(function (x) { return parseFloat(x); });
    return { rgb: [p[0], p[1], p[2]], a: p.length > 3 ? p[3] : 1 };
}
function over(fg, bg) { return [0, 1, 2].map(function (i) { return fg.rgb[i] * fg.a + bg[i] * (1 - fg.a); }); }

/* --- the real --hlc value for a selector (the last rule that carries it wins) --- */
function hlcFor(selector) {
    var re = /([^{}]+)\{([^}]*)\}/g, m, last = null;
    while ((m = re.exec(css))) {
        var sels = m[1].split(",");
        for (var i = 0; i < sels.length; i++) {
            if (sels[i].trim() !== selector) continue;
            var v = /--hlc\s*:\s*([^;]+)/.exec(m[2]);
            if (v) last = v[1].trim();
        }
    }
    return last;
}

/* page background and verse colour of each look, as the launcher paints them:
   .mq__paper.is-paper #f3ead3 / .is-paper.is-sepia #e6d2a8 / .is-paper.is-soft #dde6dc / .is-night #0a0b0e,
   the green look is the .mq gradient itself (measured pixel 11,20,22 at 1280x720),
   .hi-contrast .mq__paper #030c08 and .hi-contrast .mq__paper.is-paper #fff,
   .theme-light lightens the green look's page to #f1f6f2. */
var CASES = [
    { name: "green page (dark)",   page: [11, 20, 22],    text: [244, 247, 242] },
    { name: "paper page",          page: [243, 234, 211], text: [42, 34, 22] },
    { name: "sepia page",          page: [230, 210, 168], text: [58, 40, 19] },
    { name: "soft page",           page: [221, 230, 220], text: [36, 50, 40] },
    { name: "night page",          page: [10, 11, 14],    text: [210, 200, 176] },
    { name: "light theme, green",  page: [241, 246, 242], text: [16, 41, 28] },
    { name: "high contrast, dark", page: [3, 12, 8],      text: [255, 255, 255] },
    { name: "high contrast, paper", page: [255, 255, 255], text: [0, 0, 0] }
];

var v = hlcFor(".mq__paper");
assert.ok(v, "--hlc declared on .mq__paper");
var col = parse(v);
assert.ok(col, "--hlc parses (" + v + ")");
ok(col.a > 0 && col.a < 1, "the highlight is a wash, not a block (alpha " + col.a + ")");
ok(col.rgb[0] >= col.rgb[1] && col.rgb[1] > col.rgb[2], "the wash is gold (r >= g > b): " + v);
ok(/#f5c842|245,\s*200,\s*66/i.test(v), "the wash is Abrar's gold #F5C842: " + v);

CASES.forEach(function (c) {
    var band = over(col, c.page);
    var onBand = ratio(c.text, band);
    var seen = dE(band, c.page);
    ok(onBand >= 4.5, c.name + ": verse text on the band " + onBand.toFixed(2) + ":1 (>= 4.5)");
    ok(seen >= 5, c.name + ": the band is noticeable, dE " + seen.toFixed(1) + " against the page (>= 5)");
});

/* --- no green left in the ayah highlight, and the v8.7.28 fills under it are gold too --- */
var GREEN = [/rgba?\(\s*(70|110|120|130|141|170)\s*,\s*(130|190|210|214|220|222|255)\s*,/, /#(8dff7a|2dd4bf|d6ff85|4cf58f|c6ff5c|5cff6a)/i];
var declAt = css.indexOf("--hlc: rgba(245,200,66,.35)"), gradAt = css.indexOf(".mq__paper.hl-on .mq__ayah.is-active-ayah,");
ok(declAt > 0 && gradAt > declAt, "the gold --hlc is declared before the band rule that paints it");
var block = css.slice(declAt, gradAt);
GREEN.forEach(function (re) { ok(!re.test(block), "no green value left in the ayah highlight (" + re.source + ")"); });
var legacy = css.slice(css.indexOf(".mq__paper.hl-on .mq__ayah.is-active-ayah {"), css.indexOf(".mq__tafsir-modal"));
ok(/rgba\(245, 200, 66, 0\.11\)/.test(legacy) && /rgba\(245, 200, 66, 0\.12\)/.test(legacy),
    "the v8.7.28 fallback fills are the same gold");

if (fails) { console.log("\n" + fails + " FAILED"); process.exit(1); }
console.log("\nok   the ayah highlight is a gold wash and the verse stays readable on it (>= 4.5:1)");
