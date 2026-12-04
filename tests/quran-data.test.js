/* v8.9.108 (review 1): the Quran text is the one asset that must never drift. This test pins the shipped data:
   thirty juz files that chain without a gap, 6236 verses, the surah counts adding up to the same number, the
   Simple Clean search text aligned verse for verse, and a sha256 over the whole Uthmani text so any edit to a
   single letter fails the build. */
var fs = require("fs"), path = require("path"), crypto = require("crypto");
var DIR = path.join(__dirname, "..", "app", "data", "quran");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } }
function read(p) { return JSON.parse(fs.readFileSync(path.join(DIR, p), "utf8")); }
var meta = read("meta.json"), juz = meta.juz, surahs = meta.surahs;

/* 1. the thirty files chain exactly the way meta.json says */
var verses = [], j;
for (j = 1; j <= 30; j++) {
    var f = "juz/" + ("0" + j).slice(-2) + ".json", d = read(f);
    ok(d.juz === j, f + " carries juz " + j + " (got " + d.juz + ")");
    ok(d.start === juz[j - 1], f + " starts at verse " + juz[j - 1] + " (got " + d.start + ")");
    ok(d.verses.length === juz[j] - juz[j - 1], f + " holds " + (juz[j] - juz[j - 1]) + " verses (got " + d.verses.length + ")");
    verses = verses.concat(d.verses);
}
ok(juz.length === 31 && juz[0] === 0 && juz[30] === 6236, "meta.juz runs 0..6236 with 31 marks");

/* 2. the surah table adds up to the same 6236, with no gap and no overlap */
var sum = 0, cursor = 0, surahOk = true;
surahs.forEach(function (s) {
    if (s[1] !== cursor) surahOk = false;
    cursor += s[2]; sum += s[2];
});
ok(surahs.length === 114, "114 surahs (got " + surahs.length + ")");
ok(surahOk, "every surah starts where the one before it ended");
ok(sum === 6236 && verses.length === 6236, "the surah counts and the juz files agree on 6236 (got " + sum + " and " + verses.length + ")");
[[0, 7], [1, 286], [2, 200], [17, 110], [35, 83], [54, 78], [111, 4], [113, 6]].forEach(function (c) {
    ok(surahs[c[0]][2] === c[1], "surah " + (c[0] + 1) + " has " + c[1] + " verses (got " + surahs[c[0]][2] + ")");
});

/* 3. the text itself: nothing empty, nothing Latin, nothing numbered */
var latin = 0, digit = 0, blank = 0, untrimmed = 0;
verses.forEach(function (v) {
    if (typeof v !== "string" || !v.trim()) { blank++; return; }
    if (v !== v.trim()) untrimmed++;
    if (/[A-Za-z]/.test(v)) latin++;
    if (/[0-9]/.test(v)) digit++;
});
ok(blank === 0, "no empty verse (got " + blank + ")");
ok(untrimmed === 0, "no verse with a stray space at either end (got " + untrimmed + ")");
ok(latin === 0, "no Latin letters in the Uthmani text (got " + latin + ")");
ok(digit === 0, "no Arabic-Indic or Latin digits inside the text (got " + digit + ")");

/* 4. a known verse sits at its known index: 2:255 is index 261 and carries the two words that make it itself */
function plain(t) {
    return String(t).replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
        .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627").replace(/\u0649/g, "\u064A");
}
ok(/القيوم/.test(plain(verses[261])) && /سنة/.test(plain(verses[261])), "2:255 is at index 261 and reads as Ayat al-Kursi");

/* 5. the search text is the same book, verse for verse. It is a different orthography on purpose (Simple Clean
   spells الصراط where the Uthmani writes الصرط), so the check is the count plus known verses at known indexes,
   not a word-for-word comparison. */
var search = read("search.json").search;
ok(Array.isArray(search) && search.length === 6236, "search.json holds 6236 verses (got " + (search && search.length) + ")");
var emptySearch = 0, latinSearch = 0;
search.forEach(function (v) {
    if (typeof v !== "string" || !v.trim()) emptySearch++;
    else if (/[A-Za-z]/.test(v)) latinSearch++;
});
ok(emptySearch === 0, "no empty search verse (got " + emptySearch + ")");
ok(latinSearch === 0, "no Latin letters in the search text (got " + latinSearch + ")");
/* the same verse must sit at the same index in both texts */
[[0, "بسم الله الرحمن الرحيم"], [261, "القيوم"], [6221, "قل هو الله أحد"], [6225, "قل أعوذ برب الفلق"], [6230, "قل أعوذ برب الناس"], [6235, "الجنة والناس"]].forEach(function (c) {
    var want = plain(c[1]), u = plain(verses[c[0]]), q = plain(search[c[0]]);
    ok(u.indexOf(want) >= 0, "index " + c[0] + " reads \"" + c[1] + "\" in the Uthmani text");
    ok(q.indexOf(want) >= 0, "index " + c[0] + " reads \"" + c[1] + "\" in the search text");
});

/* 4b. the basmala is written into the first verse of every surah but the ninth (this edition merges it with the
   first word, so two of them carry a shadda on the ب - both spellings count) */
var noBasmala = [];
surahs.forEach(function (s, i) {
    var first = plain(verses[s[1]]);
    if (first.indexOf("بسم الله الرحمن الرحيم") !== 0) noBasmala.push(i + 1);
});
ok(noBasmala.length === 1 && noBasmala[0] === 9, "every surah but the ninth opens with the basmala (got " + JSON.stringify(noBasmala) + ")");

/* 6. the pinned fingerprint of the whole text, and the provenance records behind it */
var sha = crypto.createHash("sha256").update(verses.join("\n"), "utf8").digest("hex");
ok(sha === "32cc746d817cad9fd4366c7597bfceb177e7649233616c0a80309074b2eb99ee", "the Uthmani text hashes to its pinned sha256 (got " + sha + ")");
ok(/^[0-9a-f]{64}$/.test(String(meta.hafsJsonSha256)), "meta.json carries a sha256 for the Hafs data");
var prov = read("PROVENANCE.json"), shas = prov.sourceSha256 || {};
ok(Object.keys(shas).length >= 3, "PROVENANCE names the three Tanzil source files");
Object.keys(shas).forEach(function (k) {
    ok(/^[0-9a-f]{64}$/.test(String(shas[k])), "PROVENANCE sha256 for " + k + " is well formed");
});
ok(/Tanzil/.test(String(prov.edition)) && /CC|Creative Commons/i.test(fs.readFileSync(path.join(DIR, "LICENSE-TANZIL.txt"), "utf8")), "the Tanzil licence file is shipped beside the text");

console.log(fails ? ("FAILED " + fails) : "PASS: Quran data - 30 chained juz, 6236 verses, surah counts, search alignment, pinned sha256");
process.exit(fails ? 1 : 0);
