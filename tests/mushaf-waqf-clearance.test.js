/* node tests/mushaf-waqf-clearance.test.js - v8.9.379 (main, 31 Dec): a waqf mark must not sit on the kasra of the
   line above it. Needs Python 3 with fonttools and brotli (pip install fonttools brotli) - it reads the numbers out
   of the font that ships, and fails with that install line when the reader is missing.

   Amiri Quran draws the waqf and madd marks high over the letters on purpose: the tallest of them, U+06D7, reaches
   1.814 em above the baseline, where the Latin-era default font puts its marks at about 0.87 em. A kasra hangs
   0.489 em below the baseline. So two lines need at least 1.814 + 0.489 = 2.303 em of pitch before the mark of one
   line can reach the kasra of the line above - and any Quran text set below that pitch has the marks over the kasras,
   which is exactly what the owner reported from his screen.

   The numbers are measured from the font that ships (app/fonts/AmiriQuran.woff2), not remembered: this test reads the
   file, checks the two figures it was written against, and then checks every rule in custom.css that sets Quran text in
   that font against them. A font swap or a smaller line pitch fails here instead of passing quietly. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), cp = require("child_process");
var R = path.join(__dirname, "..");

/* 1. the font's own numbers */
var probe = [
    "from fontTools.ttLib import TTFont",
    "from fontTools.pens.boundsPen import BoundsPen",
    "f=TTFont('app/fonts/AmiriQuran.woff2')",
    "upm=f['head'].unitsPerEm",
    "cmap=f.getBestCmap(); gs=f.getGlyphSet()",
    "def box(cp):",
    "    g=cmap.get(cp)",
    "    if not g: return None",
    "    p=BoundsPen(gs); gs[g].draw(p); return p.bounds",
    "top=None",
    "for cp in range(0x06D6,0x06EE):",
    "    b=box(cp)",
    "    if b and (top is None or b[3]>top[0]): top=(b[3],cp)",
    "k=box(0x0650)",
    "print(upm, top[0], top[1], k[1])"
].join("\n");
var out;
try {
    out = cp.execFileSync("python3", ["-c", probe], { cwd: R, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
} catch (e) {
    /* This test reads the numbers out of the shipped font instead of trusting a copy of them, so it needs the reader.
       Missing tooling fails loudly and names the fix: a suite that skips this check passes a font change in silence. */
    var why = String((e && (e.stderr || e.message)) || "").trim().split("\n")[0];
    console.error("FAIL  this test reads the shipped font, which needs Python with fonttools and brotli.");
    console.error("      Install them: pip install fonttools brotli");
    console.error("      (" + (e && e.code === "ENOENT" ? "python3 is not on PATH" : why) + ")");
    process.exit(1);
}
out = out.split(/\s+/).map(Number);
var upm = out[0], markTop = out[1], markCp = out[2], kasraBottom = out[3];

assert.strictEqual(upm, 1000, "the shipped font's units per em: " + upm);
assert.ok(Math.abs(markTop - 1813.8) < 0.5, "the tallest waqf mark (U+06D7) rises " + markTop + " units");
assert.ok(Math.abs(kasraBottom + 489.1) < 0.5, "the kasra hangs " + kasraBottom + " units below the baseline");
var need = (markTop - kasraBottom) / upm;
assert.ok(Math.abs(need - 2.303) < 0.001, "pitch needed: " + need.toFixed(3) + " em");

/* 2. every rule that sets Quran text in that font */
var css = fs.readFileSync(path.join(R, "app", "css", "custom.css"), "utf8");
function rules(selector) {
    var re = new RegExp("(^|\\n)" + selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " \\{([^}]*)\\}", "g"), m, out = [];
    while ((m = re.exec(css))) out.push({ at: css.slice(0, m.index).split("\n").length, body: m[2] });
    return out;
}
var checked = 0, thin = [];
[".mq__paper", ".mq__edition", ".mq__result-text", ".mq__tf-verse-text", ".adhkar__quran"].forEach(function (sel) {
    rules(sel).forEach(function (r) {
        /* only the rule that actually sets the Quran face */
        if (!/APL Hafs/.test(r.body)) return;
        var lh = /line-height:\s*([0-9.]+)\s*;/.exec(r.body);
        var fs_ = /font-size:\s*([0-9.]+)px\s*;/.exec(r.body);
        if (!lh) return;                       /* inherits the paper's pitch */
        var pitch = parseFloat(lh[1]);
        checked++;
        var clearance = pitch - need;
        console.log("  " + sel + " (custom.css:" + r.at + ") pitch " + pitch.toFixed(2) + " em, clearance " +
                    clearance.toFixed(3) + " em" + (fs_ ? " at " + fs_[1] + "px" : ""));
        if (clearance < 0) thin.push(sel + "@" + r.at + " (" + pitch.toFixed(2) + " em)");
    });
});
assert.ok(checked >= 4, "the rules that set Quran text were found (" + checked + ")");
assert.deepStrictEqual(thin, [], "these set Quran text below the pitch the marks need: " + thin.join(", "));

/* 3. the reading page itself, the one the owner reads: 2.42 em is 0.117 em clear, about 4.9 px at 42 px */
var paper = rules(".mq__paper").filter(function (r) { return /APL Hafs/.test(r.body); })[0];
var paperPitch = parseFloat(/line-height:\s*([0-9.]+)\s*;/.exec(paper.body)[1]);
assert.ok(paperPitch >= 2.42, "the reading page keeps at least 2.42 em (" + paperPitch + ")");

console.log("ok   waqf marks clear the kasra: " + need.toFixed(3) + " em needed, every Quran rule meets it");
