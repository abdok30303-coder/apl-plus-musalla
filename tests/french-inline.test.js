/* node tests/french-inline.test.js - screens that carry Arabic/English pairs inline: every English side has a French entry
   (in lang-fr.js) and the code reads the English side through TX()/LT(), never straight (a straight read would show English in French). */
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
var dir = path.join(__dirname, "..", "app", "js");
global.window = global; require(path.join(dir, "lang-fr.js"));
var FR = global.APL_LANG_FR;
var FILES = ["mawareeth.js", "zakat.js", "qada.js", "retire.js", "drip.js", "finhealth.js", "kids.js", "tasbih.js", "hikam.js", "quran.js", "quran-audio.js", "kid-limits.js", "hijri-convert.js", "hijrical.js", "first-run.js", "weather.js", "prayer-flow.js", "prayer.js", "prayer-page.js", "settings-tree.js", "ramadan.js", "data-usage.js", "tv-check.js", "updater.js", "ambient.js", "time-watch.js", "prayer-alert.js", "listen-time.js", "backup.js", "timers.js", "search.js", "home-wallpapers.js"];   /* grows file by file; a lowercase one-word token is an id (icon or pref name), not text */
var problems = [];
FILES.forEach(function (f) {
    var s = fs.readFileSync(path.join(dir, f), "utf8"), re = /"(?:[^"\\\n]|\\.)*"/g, m, toks = [];
    while ((m = re.exec(s))) toks.push({ t: m[0], i: m.index, e: m.index + m[0].length });
    for (var i = 0; i + 1 < toks.length; i++) {
        var gap = s.slice(toks[i].e, toks[i + 1].i);
        if (!/^\s*[,:]\s*$/.test(gap) && !/^\s*\)\s*:\s*TX\(\s*$/.test(gap)) continue;
        var a, b; try { a = JSON.parse(toks[i].t); b = JSON.parse(toks[i + 1].t); } catch (e) { continue; }
        if (/[\u0600-\u06FF]/.test(a) && !/[\u0600-\u06FF]/.test(b) && /[A-Za-z]{3}/.test(b) && !/^[a-z][A-Za-z0-9_]*$/.test(b) && !FR.hasOwnProperty(b)) problems.push(f + ": no French for " + b.slice(0, 60));
    }
    if (/\[ar\(\)\s*\?\s*\d+\s*:\s*\d+\]/.test(s)) problems.push(f + ": a table is still read with [ar() ? n : m]");
    if (/ar\(\)\s*\?\s*"[^"\n]*[\u0600-\u06FF][^"\n]*"\s*:\s*"[^"\n]*[A-Za-z]{3}/.test(s)) problems.push(f + ": an English branch is not routed through TX()");
});
assert.deepStrictEqual(problems, [], problems.slice(0, 5).join(" | "));
console.log("ok   French inline: " + FILES.join(", "));
