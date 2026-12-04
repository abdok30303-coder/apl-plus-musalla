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
assert.ok(/\["classic", "emerald", "royal"\]/.test(READER), "the theme cycle must be classic / emerald / royal (calm waits for its final colours)");
/* the fourth theme, the type size and the ink colour: one saved choice, read by both windows */
var HIKAM = fs.readFileSync(path.join(__dirname, "..", "app", "js", "hikam.js"), "utf8");
[["riyad.js", READER], ["hikam.js", HIKAM]].forEach(function (pair) {
    var name = pair[0], src = pair[1];
    assert.ok(/t === "calm"/.test(src), name + " must accept the calm theme");
    assert.ok(/readerFontSize/.test(src), name + " must read the type-size pref");
    assert.ok(/readerFontColor/.test(src), name + " must read the ink-colour pref");
});
["readerFontSize", "readerFontColor"].forEach(function (key) {
    assert.ok(new RegExp('"' + key + '"').test(SETTINGS_SRC), "the Settings row for " + key + " is missing");
});
assert.ok(/data-rt="calm"/.test(CSS_SRC), "the calm theme has no CSS");
assert.ok(/أزرار القنوات: الثيم/.test(READER), "the footer hint for the channel keys is missing");

console.log("PASS: " + full.length + " full explanations (an-Nawawi / Ibn Uthaymeen / Dalil al-Falihin) + " + old.length +
    " old = " + withAny.length + " explained, " + none + " with no explanation, " + cut.length + " marked as excerpts");
