/* node tests/riyad-explanations.test.js - الشروح في رياض الصالحين.
   الشروح الجديدة (meaning_full) جاية من تلات مصادر: شرح النووي، شرح ابن عثيمين، دليل الفالحين (ابن علان).
   القاعدة: مفيش شرح بدون مصدر ورابط، والشروح القديمة (الدرر) متلمسة، والقارئ بيعرض الكامل أولاً ثم القديم. */
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
var DATA = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "app", "data", "riyad", "riyad.json"), "utf8"));
var READER = fs.readFileSync(path.join(__dirname, "..", "app", "js", "riyad.js"), "utf8");
var SETTINGS_SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");
var CSS_SRC = fs.readFileSync(path.join(__dirname, "..", "app", "css", "custom.css"), "utf8");
var h = DATA.hadiths;

var full = h.filter(function (x) { return x.meaning_full; });
var old = h.filter(function (x) { return x.meaning; });

/* 1) كل شرح كامل معاه مصدره ورابطه، والنص مش فاضي */
full.forEach(function (x) {
    assert.strictEqual(typeof x.meaning_full, "string", "hadith " + x.id + ": meaning_full must be a string");
    assert.ok(x.meaning_full.trim().length > 60, "hadith " + x.id + ": an explanation that short is not one: " + x.meaning_full.slice(0, 40));
    assert.ok(x.meaningSrc && String(x.meaningSrc).trim(), "hadith " + x.id + ": meaning_full with no meaningSrc");
    assert.ok(/^https?:\/\//.test(String(x.meaningUrl || "")), "hadith " + x.id + ": meaning_full with no http(s) meaningUrl");
});

/* 2) الشروح القديمة متلمسة: اللي عنده meaning مفيش عليه meaning_full، والعدد زي ما كان */
assert.strictEqual(old.length, 202, "the 202 old (Dorar) explanations must stay exactly 202, found " + old.length);
old.forEach(function (x) {
    assert.ok(!x.meaning_full, "hadith " + x.id + ": an old explanation must not be overwritten");
});

/* 3) الإجمالي، والباقي بيقول «لا شرح متاح» */
var withAny = h.filter(function (x) { return x.meaning_full || x.meaning; });
var none = h.length - withAny.length;
assert.strictEqual(full.length, 585, "the new full explanations must be 585, found " + full.length);
assert.strictEqual(withAny.length, 787, "hadiths with an explanation must be 787, found " + withAny.length);
assert.strictEqual(none, 1109, "hadiths with no explanation must be 1109, found " + none);

/* 4) «مقتطف» مرفوع بس على الشروح الكاملة */
h.forEach(function (x) {
    if (x.meaningCut) assert.ok(x.meaning_full, "hadith " + x.id + ": meaningCut without meaning_full");
});
var cut = h.filter(function (x) { return x.meaningCut; });
assert.strictEqual(cut.length, 332, "the excerpt flag must sit on 332 explanations, found " + cut.length);

/* 5) القارئ: الكامل أولاً، ثم سطر الرابط، ثم سطر «مقتطف» — والرابط بيبان مش بيتفتح (التلفزيون مفيهوش متصفح) */
assert.ok(/var m = it\.meaning_full \|\| it\.meaning;/.test(READER), "the reader must prefer meaning_full and fall back to meaning");
assert.ok(/rd-mean__u/.test(READER), "the source URL line is missing from the reader");
assert.ok(/rd-mean__cut/.test(READER), "the excerpt note is missing from the reader");
assert.ok(READER.indexOf("مقتطف\u060C والباقي في المصدر") !== -1, "the excerpt note must use the Arabic comma");
/* the Arabic comma has to draw: the UI font stack leads with a punctuation-only Amiri face, because the app's
   first font (UthmanicHafs) maps U+060C to a dotted-circle glyph */
var CSS = fs.readFileSync(path.join(__dirname, "..", "app", "css", "custom.css"), "utf8");
assert.ok(/@font-face \{ font-family: "APL Punct"[^}]*unicode-range: U\+060C/.test(CSS), "the punctuation face (APL Punct) is missing from custom.css");
assert.ok(/--apl-font-family: "APL Punct", "UthmanicHafs"/.test(CSS), "the app font stack must lead with APL Punct");
assert.ok(/html\.lang-ar body[\s\S]{0,200}"APL Punct", "SamsungOneArabic"/.test(CSS), "the Arabic UI stack must lead with APL Punct too");
assert.ok(/شرح الحديث/.test(READER), "the panel title must read «شرح الحديث»");

/* 6) حجم مقروء: مفيش نص في لوحة الشرح أصغر من 28px */
["rd-mean__h", "rd-mean__s", "rd-mean__u", "rd-mean__cut"].forEach(function (cls) {
    var m = READER.match(new RegExp("\\." + cls + "\\{[^}]*font-size:(\\d+)px"));
    assert.ok(m, "no font-size found for ." + cls);
    assert.ok(Number(m[1]) >= 28, "." + cls + " is " + m[1] + "px, under the 28px reading minimum");
});

/* 7) أزرار القنوات CH+ / CH- بتغيّر ثيم صفحة الحديث وبتتحفظ في نفس الـpref بتاع الحكمة والإعدادات */
assert.ok(/c === 427 \|\| c === 428/.test(READER), "CH+ / CH- are not handled in the hadith window");
assert.ok(/setPref\("readerTheme"/.test(READER), "CH+ / CH- must save the theme in readerTheme");
assert.ok(/\["classic", "emerald", "royal", "calm-blue", "calm-olive"\]/.test(READER), "the theme cycle must carry both approved designs after classic / emerald / royal");
/* the fourth theme, the type size and the ink colour: one saved choice, read by both windows */
var HIKAM = fs.readFileSync(path.join(__dirname, "..", "app", "js", "hikam.js"), "utf8");
[["riyad.js", READER], ["hikam.js", HIKAM]].forEach(function (pair) {
    var name = pair[0], src = pair[1];
    assert.ok(/t === "calm-blue"/.test(src) && /t === "calm-olive"/.test(src), name + " must accept both approved designs");
    assert.ok(/function themeBase/.test(src), name + " must give the two designs their own 58px reading scale");
    assert.ok(/readerFontSize/.test(src), name + " must read the type-size pref");
    assert.ok(/readerFontColor/.test(src), name + " must read the ink-colour pref");
});
["readerFontSize", "readerFontColor"].forEach(function (key) {
    assert.ok(new RegExp('"' + key + '"').test(SETTINGS_SRC), "the Settings row for " + key + " is missing");
});
/* the two designs: the approved palettes and the shared measurements, in both windows */
[["calm-blue", "#1B3050", "#12223A", "#0B1626", "#DCE4EE", "#93A6BD", "#E3C26E", "#C9A24D", "#6F7F95", "rgba(227, 194, 110, .45)"],
 ["calm-olive", "#2B3C2B", "#1B2A1E", "#111A13", "#E2E6D2", "#A3AE90", "#DDBF6C", "#C2A35A", "#76826A", "rgba(221, 191, 108, .45)"]
].forEach(function (t) {
    var id = t[0];
    assert.ok(new RegExp('data-rt="' + id + '"').test(CSS_SRC), id + " has no palette block");
    t.slice(1).forEach(function (hex) {
        assert.ok(CSS_SRC.indexOf(hex) >= 0, id + " is missing " + hex);
    });
});
["58px", "line-height: 1.9", "font-weight: 600", "font-size: 48px", "font-weight: 800", "font-size: 32px",
 "font-size: 30px", "width: 330px", "height: 88px", "border-radius: 22px", "font-size: 36px",
 "min-height: 64px", "border-radius: 32px", "padding: 60px 90px", "blur(14px)", "border: 3px solid var(--rt-edge)"
].forEach(function (v) {
    assert.ok(CSS_SRC.indexOf(v) >= 0, "the shared measurements are missing " + v);
});
assert.ok(!/data-rt="calm"\]/.test(CSS_SRC), "the rejected warm paper theme must be gone");
assert.ok(/readerTheme[\s\S]{0,400}calm-blue/.test(SETTINGS_SRC) && /calm-olive/.test(SETTINGS_SRC), "Settings must list both designs");
assert.ok(/أزرار القنوات: الثيم/.test(READER), "the footer hint for the channel keys is missing");

/* 8) a hadith with no commentary shows its own word glosses, and «لا شرح متاح» is a small line under them */
var glossPairs = 0, noneWithGloss = 0;
h.forEach(function (x) {
    var g = x.gloss || [];
    glossPairs += g.length;
    if (!x.meaning_full && !x.meaning && g.length) noneWithGloss++;
    g.forEach(function (pair) {
        assert.ok(Array.isArray(pair) && pair.length === 2 && pair[0] && pair[1], "hadith " + x.id + " has a malformed gloss pair");
    });
});
assert.strictEqual(glossPairs, 6398, "the file must carry all 6398 word glosses");
assert.strictEqual(noneWithGloss, none, "every hadith with no commentary must still have its word glosses");
["rd-mean__gl", "rd-mean__grow", "rd-mean__gk", "rd-mean__gv", "rd-mean__na"].forEach(function (cls) {
    assert.ok(READER.indexOf(cls) >= 0, "the gloss block is missing " + cls);
});
assert.ok(!/m \|\| T\("لا شرح متاح"/.test(READER), "«لا شرح متاح» must not be the panel's main line any more");
assert.ok(/st\.gl/.test(READER), "the gloss list must scroll with up/down while the panel is open");
var GLOSS_FS = (READER.match(/rd-mean__(?:grow|gk|gv|gl|na)\{[^}]*font-size:(\d+)px/g) || []).map(function (m) {
    return parseInt(m.replace(/[^0-9]/g, ""), 10);
});
GLOSS_FS.forEach(function (v) {
    assert.ok(v >= 28, "the gloss type must stay at 28px or more, found " + v);
});
console.log("PASS: " + full.length + " full explanations (an-Nawawi / Ibn Uthaymeen / Dalil al-Falihin) + " + old.length +
    " old = " + withAny.length + " explained, " + none + " with no explanation, " + cut.length + " marked as excerpts");
