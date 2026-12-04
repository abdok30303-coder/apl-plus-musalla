/* رياض الصالحين: the shipped data file is sound - the book's 20 doors, each with its Arabic and English name,
   every hadith on a door that exists, every word gloss a [word, meaning] pair, no text empty. Also checks that the
   Prayer page carries the entry and that the doors screen is the Wisdom home's own grid, and that js/riyad.js holds
   one distinct inline icon for each door (no image files, nothing fetched). */
var fs = require("fs"), path = require("path"), assert = require("assert");
var root = path.join(__dirname, "..", "app");
var d = require("./lib-riyad.js").riyad;   /* the shipped file is packed: decode it the way the app does */

assert.ok(Array.isArray(d.doors) && d.doors.length === 20, "the book's 20 doors, got " + (d.doors || []).length);
assert.ok(Array.isArray(d.hadiths) && d.hadiths.length, "hadiths must be a non-empty array");

var ids = {}, names = {};
d.doors.forEach(function (dr, i) {
    assert.strictEqual(dr.id, i + 1, "door ids must run 1..20 in order");
    assert.ok(!ids[dr.id], "door id used twice: " + dr.id);
    ids[dr.id] = 1;
    assert.ok(typeof dr.name_ar === "string" && dr.name_ar.trim(), "door " + dr.id + " has no name_ar");
    assert.ok(typeof dr.name_en === "string" && dr.name_en.trim(), "door " + dr.id + " has no name_en");
    assert.ok(!/[\u0600-\u06FF]/.test(dr.name_en), "door " + dr.id + ": name_en must be English");
    assert.ok(!names[dr.name_ar], "two doors share the Arabic name: " + dr.name_ar);
    names[dr.name_ar] = 1;
});

var hids = {}, withGloss = 0, glosses = 0;
d.hadiths.forEach(function (h) {
    assert.ok(typeof h.id === "number", "hadith id must be a number");
    assert.ok(!hids[h.id], "hadith id used twice: " + h.id);
    hids[h.id] = 1;
    assert.ok(ids[h.door], "hadith " + h.id + " points at door " + h.door + " which is not in doors[]");
    assert.ok(typeof h.text === "string" && h.text.trim().length > 20, "hadith " + h.id + " has no text");
    assert.ok(typeof h.bab === "string" && h.bab.trim(), "hadith " + h.id + " has no bab");
    assert.ok(Array.isArray(h.gloss), "hadith " + h.id + ": gloss must be an array (may be empty)");
    if (h.gloss.length) withGloss++;
    h.gloss.forEach(function (g) {
        glosses++;
        assert.ok(Array.isArray(g) && g.length === 2, "hadith " + h.id + ": a gloss must be [word, meaning]");
        assert.ok(typeof g[0] === "string" && g[0].trim(), "hadith " + h.id + ": empty gloss word");
        assert.ok(typeof g[1] === "string" && g[1].trim(), "hadith " + h.id + ": empty gloss meaning");
    });
});

/* the reading window reads this file and nothing else */
var ry = fs.readFileSync(path.join(root, "js", "riyad.js"), "utf8");
assert.ok(/FILE = "data\/riyad\/riyad\.json"/.test(ry), "riyad.js must read data/riyad/riyad.json");
assert.ok(!/https?:\/\//.test(ry), "the reading window must not fetch anything from the network");
assert.ok(/APL\.riyad = \{/.test(ry) && /openDoor: openDoor/.test(ry), "APL.riyad must expose openDoor");

/* one inline icon per door, all different, all vector (no <image>, no file) */
var body = ry.slice(ry.indexOf("var DICON = {"), ry.indexOf("function iconSvg"));
var used = {}, n = 0;
for (var k = 1; k <= 20; k++) {
    var re = new RegExp("\\n\\s{8}" + k + ": '([^']+)'");
    var m = re.exec(body);
    assert.ok(m, "door " + k + " has no icon");
    assert.ok(!used[m[1]], "door " + k + " repeats another door's icon");
    used[m[1]] = 1;
    assert.ok(!/<image|<text|\.png|\.svg/i.test(m[1]), "door " + k + ": the icon must be drawn, not a file");
    n++;
}
assert.strictEqual(n, 20, "20 door icons");

/* the Prayer page: the entry button, its icon, and the doors screen on the Wisdom home's own grid */
var pp = fs.readFileSync(path.join(root, "js", "prayer-page.js"), "utf8");
assert.ok(/riyad: '<svg/.test(pp), "PW_ICO.riyad is missing");
assert.ok(/pwBtn\(APL\.lang === "ar" \? "حديث" : TX\("Hadith"\)/.test(pp), "the حديث button is missing from contentButtons()");
assert.ok(/pw-btn--riyad/.test(pp), "the button must carry pw-btn--riyad");
/* v8.9.119: the user asked for «حديث» BEFORE «حكم ومواعظ» in the reading order (right to left = DOM order) */
var cb = pp.slice(pp.indexOf("function contentButtons()"), pp.indexOf("function contentButtons()") + 4000);
assert.ok(cb.indexOf('"حديث" : TX("Hadith")') !== -1, "«حديث» is not inside contentButtons()");
assert.ok(cb.indexOf('"حديث" : TX("Hadith")') < cb.indexOf('"حكم ومواعظ" : TX("Wisdom & Sermons")'),
    "«حديث» must come before «حكم ومواعظ» in contentButtons()");
assert.ok(/mode = "riyad-home"/.test(pp) && /else if \(mode === "riyad-home"\) buildRiyadHome\(\)/.test(pp), "the riyad-home page mode is not wired");
assert.ok(/if \(mode === "riyad-home"\) \{ focusIndex = mainReturn; mode = "main";/.test(pp), "Back from the doors screen must return to the Prayer page");
assert.ok(/APL\.lazyLoad\("js\/riyad\.js"/.test(pp), "the page must lazy-load js/riyad.js");
assert.ok(/adhh-grid adhh-grid--hk/.test(pp.slice(pp.indexOf("function paintRiyadGrid"), pp.indexOf("function buildHikamHome"))), "the doors screen must use the Wisdom home's own tile grid");
var css = fs.readFileSync(path.join(root, "css", "custom.css"), "utf8");
assert.ok(/\.pw-btn--riyad \{/.test(css), "pw-btn--riyad style is missing");

console.log("PASS: " + d.doors.length + " doors with names, " + d.hadiths.length + " hadith(s) (" + withGloss + " with word meanings), " +
    glosses + " word meaning(s), 20 distinct door icons");
