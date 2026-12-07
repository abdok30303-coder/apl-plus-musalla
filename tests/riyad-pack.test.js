/* رياض الصالحين: the shipped file is packed, and packing changed nothing.
   The book used to ship as plain JSON with long keys (3.7 MB). It now ships as one deflate stream
   ({"v":3,"enc":"dfl","d":"<base64>"}) holding rows instead of objects: 1.6 MB, 57% smaller. This test decodes the
   shipped file with the app's own inflater and unpacker and checks that every field of every hadith survived, that
   the English translations are there for the hadiths that have one, and that the Home card's short-hadith file
   agrees with the book. */
var fs = require("fs"), path = require("path"), assert = require("assert"), zlib = require("zlib");
var root = path.join(__dirname, "..", "app");
var raw = JSON.parse(fs.readFileSync(path.join(root, "data", "riyad", "riyad.json"), "utf8"));

/* 1) the shipped shape: one deflate stream, no readable hadiths at the top level */
assert.strictEqual(raw.v, 3, "the packed file carries its own version");
assert.strictEqual(raw.enc, "dfl", "the packed file says how it is packed");
assert.strictEqual(typeof raw.d, "string", "the payload is a base64 string");
assert.ok(!raw.hadiths, "the hadiths must not also sit in the clear beside the packed payload");
assert.ok(raw.d.length > 1000, "the payload is there");

/* 2) the app's own decoder (js/inflate.js + js/data-pack.js) reads it */
var lib = require("./lib-riyad.js");
var d = lib.riyad;
assert.ok(d && Array.isArray(d.hadiths) && d.hadiths.length === 1896, "1896 hadiths, got " + (d.hadiths && d.hadiths.length));
assert.strictEqual(d.doors.length, 20, "20 doors");

/* the same bytes come out of zlib directly: the payload is a real raw deflate stream, not our own invention */
var own = zlib.inflateRawSync(Buffer.from(raw.d, "base64"));
assert.ok(own.length > 3000000, "the plain JSON is " + own.length + " bytes");
assert.strictEqual(JSON.parse(own.toString("utf8")).hadiths.length, 1896, "the deflate payload holds all 1896 rows");

/* 3) every field of every hadith survived the repack - the exact counts the book had before it */
var ids = {}, glosses = 0, withGloss = 0, count = {};
d.hadiths.forEach(function (h) {
    assert.ok(typeof h.id === "number" && h.id >= 1 && h.id <= 1896, "bad id: " + h.id);
    assert.ok(!ids[h.id], "id used twice: " + h.id);
    ids[h.id] = 1;
    assert.ok(h.door >= 1 && h.door <= 20, "hadith " + h.id + " points at door " + h.door);
    assert.ok(typeof h.text === "string" && h.text.trim().length > 20, "hadith " + h.id + " lost its text");
    assert.ok(typeof h.bab === "string" && h.bab.trim(), "hadith " + h.id + " lost its باب");
    assert.ok(Array.isArray(h.gloss), "hadith " + h.id + ": gloss must be an array");
    if (h.gloss.length) withGloss++;
    h.gloss.forEach(function (g) {
        glosses++;
        assert.ok(Array.isArray(g) && g.length === 2 && g[0] && g[1], "hadith " + h.id + ": a gloss must be [word, meaning]");
    });
    ["meaningSrc", "meaning_full", "meaning", "meaningCut", "meaningShort", "meaningUrl"].forEach(function (k) {
        if (h[k]) count[k] = (count[k] || 0) + 1;
    });
});
assert.strictEqual(Object.keys(ids).length, 1896, "1896 distinct hadith ids");
assert.strictEqual(glosses, 6398, "the 6398 word meanings must all survive, found " + glosses);
assert.strictEqual(count.meaningSrc, 787, "787 commentary sources");
assert.strictEqual(count.meaning_full, 585, "585 full explanations");
assert.strictEqual(count.meaning, 202, "202 old explanations");
assert.strictEqual(count.meaningCut, 332, "332 excerpt marks");
assert.strictEqual(count.meaningShort, 171, "171 short meanings");
assert.strictEqual(count.meaningUrl, 585, "585 commentary links");

/* 4) the English: the sunnah.com translation, one per hadith where it was verified, empty where it was not */
var en = d.hadiths.filter(function (h) { return h.en; });
var none = d.hadiths.filter(function (h) { return !h.en; }).map(function (h) { return h.id; });
assert.strictEqual(en.length, 1894, "1894 hadiths carry a translation, got " + en.length);
assert.deepStrictEqual(none, [558, 1646], "only the two unverified hadiths stay empty, got " + none.join(","));
en.forEach(function (h) {
    assert.ok(h.en.length > 20, "hadith " + h.id + ": translation too short: " + h.en.slice(0, 40));
    assert.ok(!/[\u0600-\u06FF]/.test(h.en), "hadith " + h.id + ": the translation must not carry Arabic");
    assert.ok(/[A-Za-z]{3}/.test(h.en), "hadith " + h.id + ": the translation must be English");
});
var byId = {};
d.hadiths.forEach(function (h) { byId[h.id] = h; });
assert.ok(/deeds are considered by the intentions/.test(byId[1].en), "hadith 1 keeps its published translation");
assert.ok(/modesty is a part of Iman/.test(byId[680].en), "hadith 680 keeps its published translation");
assert.ok(/hoard/.test(byId[558].en || "") === false, "558 has no verified translation and must stay empty");
/* the two hadiths the book and sunnah.com number the other way round keep the right translation with the right text */
assert.ok(/dawn or dusk|goes to the mosque/.test(byId[123].en) && /غَدَا/.test(byId[123].text), "123 carries its own translation");
assert.ok(/Fajr/.test(byId[132].en) && /البَرْدَيْنِ/.test(byId[132].text), "132 carries its own translation");

/* 5) the Home card's file: only card-sized hadiths, each one exactly as the book has it */
var w = lib.widget;
assert.strictEqual(w.v, 3, "the widget file carries its version");
assert.ok(Array.isArray(w.w) && w.w.length >= 300, "the card pool is there: " + (w.w && w.w.length));
assert.ok(w.w.length < 1896, "the card does not need the whole book");
var seen = {};
w.w.forEach(function (row) {
    assert.ok(Array.isArray(row) && row.length === 3, "a card row is [id, text, English]");
    var h = byId[row[0]];
    assert.ok(h, "card row " + row[0] + " is not a hadith of the book");
    assert.strictEqual(h.text, row[1], "card row " + row[0] + " must be the book's own text");
    assert.ok(row[1].length > 20 && row[1].length <= 220, "card row " + row[0] + " is not card-sized: " + row[1].length);
    assert.strictEqual(h.en || "", row[2], "card row " + row[0] + " carries the book's own translation");
    assert.ok(!seen[row[0]], "card row " + row[0] + " appears twice");
    seen[row[0]] = 1;
});

/* 6) the wiring: the reader decodes the packed file, the card reads its own, both scripts ship in the bundle */
var ry = fs.readFileSync(path.join(root, "js", "riyad.js"), "utf8");
assert.ok(/APL\.packData\.riyad\(d\)/.test(ry), "riyad.js must decode the packed file");
assert.ok(/APL\.packData\.riyad\(d\)/.test(ry) && ry.indexOf("APL.packData.riyad(d)") < ry.indexOf("d.hadiths && d.doors"), "decode before the loader's check");
assert.ok(/inEnglish/.test(ry) && /Translation: sunnah\.com/.test(ry), "the reader shows the translation's source line");
var hs = fs.readFileSync(path.join(root, "js", "home-status.js"), "utf8");
assert.ok(/data\/riyad\/widget\.json/.test(hs), "the Home card reads widget.json");
var build = fs.readFileSync(path.join(root, "js", "build.js"), "utf8");
assert.ok(/js\/inflate\.js/.test(build) && /js\/data-pack\.js/.test(build), "both new scripts ship in the bundle");
assert.ok(build.indexOf("js/inflate.js") < build.indexOf("js/data-pack.js"), "inflate.js must come before data-pack.js");

/* 7) the inflater itself: all three block types, at every zlib level, on Arabic and on the book's own text */
global.window = global;
require("../app/js/inflate.js");
var plain = own.toString("utf8");
var samples = ["hello hello hello world", "ا".repeat(3000), plain.slice(0, 60000)];
[0, 1, 3, 6, 9].forEach(function (lvl) {
    samples.forEach(function (src) {
        var c = zlib.deflateRawSync(Buffer.from(src, "utf8"), { level: lvl });
        var out = global.APL.inflate.text(global.APL.inflate.raw(new Uint8Array(c)));
        assert.strictEqual(out, src, "inflate must reproduce the input exactly at level " + lvl + " (" + src.length + " chars)");
    });
});
/* the whole book, once, at the level the packer uses */
var whole = zlib.deflateRawSync(Buffer.from(plain, "utf8"), { level: 9 });
assert.strictEqual(global.APL.inflate.text(global.APL.inflate.raw(new Uint8Array(whole))), plain, "inflate must reproduce the whole book");
/* a truncated stream must fail loudly, not hand back half a book */
var bad = whole;
var threw = false;
try { global.APL.inflate.text(global.APL.inflate.raw(new Uint8Array(bad.subarray(0, bad.length >> 1)))); } catch (e) { threw = true; }
assert.ok(threw, "a cut-off stream must throw");

console.log("PASS: packed " + raw.d.length + " base64 chars -> " + own.length + " bytes of JSON, 1896 hadiths, " +
    glosses + " word meanings, " + en.length + " translations, card pool " + w.w.length);
