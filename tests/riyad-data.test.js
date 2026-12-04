/* رياض الصالحين: the shipped data file is sound - every hadith points at a door that exists, every door id is unique,
   every word gloss is a [word, meaning] pair, no text is empty, and the window shows the file as it is (no rewriting).
   Also checks that the Prayer page carries the entry: the button, its icon and the lazy load of js/riyad.js. */
var fs = require("fs"), path = require("path"), assert = require("assert");
var root = path.join(__dirname, "..", "app");
var file = path.join(root, "data", "riyad", "riyad.json");
var d = JSON.parse(fs.readFileSync(file, "utf8"));

assert.ok(Array.isArray(d.doors) && d.doors.length, "doors must be a non-empty array");
assert.ok(Array.isArray(d.hadiths) && d.hadiths.length, "hadiths must be a non-empty array");

var ids = {}, names = {};
d.doors.forEach(function (dr) {
    assert.ok(typeof dr.id === "number", "door id must be a number");
    assert.ok(!ids[dr.id], "door id used twice: " + dr.id);
    ids[dr.id] = 1;
    assert.ok(typeof dr.name === "string" && dr.name.trim(), "door " + dr.id + " has no name");
    assert.ok(!names[dr.name], "two doors share the name: " + dr.name);
    names[dr.name] = 1;
});

var hids = {};
d.hadiths.forEach(function (h) {
    assert.ok(typeof h.id === "number", "hadith id must be a number");
    assert.ok(!hids[h.id], "hadith id used twice: " + h.id);
    hids[h.id] = 1;
    assert.ok(ids[h.door], "hadith " + h.id + " points at door " + h.door + " which is not in doors[]");
    assert.ok(typeof h.text === "string" && h.text.trim().length > 20, "hadith " + h.id + " has no text");
    assert.ok(typeof h.bab === "string" && h.bab.trim(), "hadith " + h.id + " has no bab");
    assert.ok(Array.isArray(h.gloss), "hadith " + h.id + ": gloss must be an array (may be empty)");
    h.gloss.forEach(function (g) {
        assert.ok(Array.isArray(g) && g.length === 2, "hadith " + h.id + ": a gloss must be [word, meaning]");
        assert.ok(typeof g[0] === "string" && g[0].trim(), "hadith " + h.id + ": empty gloss word");
        assert.ok(typeof g[1] === "string" && g[1].trim(), "hadith " + h.id + ": empty gloss meaning");
    });
});

/* every door that the file lists but has no hadiths yet is allowed (the book arrives in batches): the window says so */
var empty = d.doors.filter(function (dr) { return !d.hadiths.some(function (h) { return h.door === dr.id; }); });

/* the reading window reads this file and nothing else */
var ry = fs.readFileSync(path.join(root, "js", "riyad.js"), "utf8");
assert.ok(/FILE = "data\/riyad\/riyad\.json"/.test(ry), "riyad.js must read data/riyad/riyad.json");
assert.ok(!/https?:\/\//.test(ry), "the reading window must not fetch anything from the network");
assert.ok(/APL\.riyad = \{ open: open, close: close \}/.test(ry), "APL.riyad.open must exist");

/* the Prayer page: the entry button, its icon, and the lazy load */
var pp = fs.readFileSync(path.join(root, "js", "prayer-page.js"), "utf8");
assert.ok(/riyad: '<svg/.test(pp), "PW_ICO.riyad is missing");
assert.ok(/pwBtn\(APL\.lang === "ar" \? "رياض الصالحين"/.test(pp), "the رياض الصالحين button is missing from contentButtons()");
assert.ok(/APL\.lazyLoad\("js\/riyad\.js"/.test(pp), "the button must lazy-load js/riyad.js");
assert.ok(/pw-btn--riyad/.test(pp), "the button must carry pw-btn--riyad");
var css = fs.readFileSync(path.join(root, "css", "custom.css"), "utf8");
assert.ok(/\.pw-btn--riyad \{/.test(css), "pw-btn--riyad style is missing");

console.log("PASS: " + d.doors.length + " door(s), " + d.hadiths.length + " hadith(s), " +
    d.hadiths.reduce(function (n, h) { return n + h.gloss.length; }, 0) + " word meaning(s)" +
    (empty.length ? ", " + empty.length + " door(s) still waiting for their hadiths" : ""));
