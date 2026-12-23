/* node tests/talawat-page.test.js - "تلاوات مختارة" (js/talawat.js): the page opens on a stub document, its five tabs
   are built, the remote's keys do not throw, and closing takes the page and its key handler away. Then the source
   checks: it reads only Tilawah's own API, it keeps the reciter snapshot whole (346, no duplicates), the prayer page
   opens it lazily, the media keys work, and the audio is stopped when the page closes. */
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
var app = path.join(__dirname, "..", "app");
function read(f) { return fs.readFileSync(path.join(app, "js", f), "utf8"); }
function readData(f) { return fs.readFileSync(path.join(app, "data", f), "utf8"); }

/* ---------- a small document: enough for the page, nothing more ---------- */
function mkEl(tag) {
    var e = {
        tagName: String(tag || "div").toUpperCase(), className: "", _html: "", textContent: "", style: {}, children: [], parentNode: null,
        _on: {}, __run: null
    };
    e.classList = {
        add: function (c) { if (!e.classList.contains(c)) e.className = (e.className ? e.className + " " : "") + c; },
        remove: function (c) { e.className = e.className.split(/\s+/).filter(function (x) { return x && x !== c; }).join(" "); },
        contains: function (c) { return e.className.split(/\s+/).indexOf(c) >= 0; },
        toggle: function (c, on) { if (on === undefined) on = !e.classList.contains(c); if (on) e.classList.add(c); else e.classList.remove(c); }
    };
    Object.defineProperty(e, "innerHTML", {
        get: function () { return e._html; },
        set: function (v) { e._html = String(v); e.textContent = String(v); e.children = []; }
    });
    e.appendChild = function (c) { c.parentNode = e; e.children.push(c); return c; };
    e.removeChild = function (c) { e.children = e.children.filter(function (x) { return x !== c; }); c.parentNode = null; return c; };
    e.addEventListener = function (k, fn) { (e._on[k] = e._on[k] || []).push(fn); };
    e.removeEventListener = function (k, fn) { e._on[k] = (e._on[k] || []).filter(function (x) { return x !== fn; }); };
    e.setAttribute = function () {};
    e.getAttribute = function () { return null; };
    e.getBoundingClientRect = function () { return { left: 0, right: 10, top: 0, bottom: 10, width: 10, height: 10 }; };
    e.querySelector = function () { return null; };
    e.closest = function () { return null; };
    return e;
}
var doc = {
    head: mkEl("head"), body: mkEl("body"), _on: {}, _byId: {},
    createElement: function (t) { return mkEl(t); },
    createTextNode: function (t) { var e = mkEl("#text"); e.textContent = String(t); return e; },
    getElementById: function (id) { return doc._byId[id] || null; },
    addEventListener: function (k, fn) { (doc._on[k] = doc._on[k] || []).push(fn); },
    removeEventListener: function (k, fn) { doc._on[k] = (doc._on[k] || []).filter(function (x) { return x !== fn; }); }
};
/* the style node the page injects is found by id next time */
doc.head.appendChild = function (c) { c.parentNode = doc.head; doc.head.children.push(c); if (c.id) doc._byId[c.id] = c; return c; };

function XHR() { this.open = function (m, url) { this._u = String(url || ""); }; this.setRequestHeader = function () {}; }
/* the real snapshot, served the way the page asks for it: the letter strip is only right on real names */
var SNAP = fs.readFileSync(path.join(app, "data", "talawat-authors.json"), "utf8");
/* the feed's own answer, and the reciter pages it reads for the curated list, so the tab can be counted */
var HOME = { stats: { authors_count: 346, audios_count: 42826 },
    featured_audios: [1, 2, 3].map(function (i) { return { id: i, title: "مختارة " + i, original_url: "https://x/f" + i + ".mp3", duration: 400, plays_count: 50, surahs: [], author: { name: "قارئ مختارة" } }; }),
    latest_audios: [4, 5].map(function (i) { return { id: i, title: "حديثة " + i, original_url: "https://x/l" + i + ".mp3", duration: 400, plays_count: 10, surahs: [], author: { name: "قارئ حديث" } }; }) };
var AUTHOR_HITS = 0;
function authorPage(slug, i) {
    var audios = [];
    for (var k = 0; k < 30; k++) audios.push({ id: 1000 + i * 100 + k, title: "سورة " + k, original_url: "https://x/" + slug + "/" + k + ".mp3",
        duration: 300, plays_count: 5000 - k, surahs: [], author: { name: "القارئ " + i } });
    return JSON.stringify({ author: { name: "القارئ " + i, slug: slug }, audios: audios });
}
XHR.prototype.send = function () {
    var self = this, u = self._u || "", m;
    if (/\/home$/.test(u)) { self.status = 200; self.responseText = JSON.stringify(HOME); if (self.onload) self.onload(); return; }
    if ((m = u.match(/\/authors\/([^\/?#]+)/))) {
        AUTHOR_HITS++;
        var slug = decodeURIComponent(m[1]), idx = ["mhmd-sdyk-almnshaoy", "mhmod-khlyl-alhsry", "aabdalbast-aabdalsmd", "mstf-asmaaayl", "alshhat-mhmd-anor", "mhmod-aaly-albna", "mhmd-mhmod-altblaoy", "abo-alaaynyn-shaayshaa", "mhmd-rfaat", "ahmd-bn-aaly-alaagmy", "alsyd-mtoly-aabdalaaal"].indexOf(slug);
        self.status = 200; self.responseText = authorPage(slug, idx < 0 ? 99 : idx);
        if (self.onload) self.onload();
        return;
    }
    if (!/talawat-authors\.json/.test(u)) { if (self.onerror) self.onerror(); return; }
    self.status = 200; self.responseText = SNAP;
    if (self.onload) self.onload();
};
var win = {
    document: doc, localStorage: { _d: {}, getItem: function (k) { return this._d[k] === undefined ? null : this._d[k]; },
        setItem: function (k, v) { this._d[k] = String(v); }, removeItem: function (k) { delete this._d[k]; } },
    XMLHttpRequest: XHR, setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: function () { return 0; }, clearInterval: function () {},
    addEventListener: function () {}, getComputedStyle: function () { return {}; }
};
win.window = win;
win.APL = {
    lang: "ar",
    KEY: { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, RETURN: 10009, ESC: 27, BACKSPACE: 8 },
    digits: function (s) { return String(s); }, toast: function () {}, t: function (s) { return s; }, tx: function (s) { return s; },
    qr: { canvas: function () { return null; } }
};
new Function("window", "document", "XMLHttpRequest", "localStorage", "setTimeout", "clearTimeout", "setInterval", "clearInterval",
    read("talawat.js"))(win, doc, XHR, win.localStorage, setTimeout, clearTimeout, win.setTimeout, win.clearInterval);

var P = win.APL.talawat;
assert.ok(P, "APL.talawat exists");
assert.strictEqual(typeof P.open, "function", "open()");
assert.strictEqual(typeof P.close, "function", "close()");

/* ---------- it opens: five tabs, a loading line, and a key handler on the document ---------- */
P.open();
assert.ok(P.isOpen(), "the page is open");
assert.strictEqual(doc.body.children.length, 1, "one page node on the body");
var box = doc.body.children[0];
assert.ok(box.className.split(/\s+/).indexOf("tlw-box") >= 0, "the page node is the box");
assert.ok(box.className.split(/\s+/).indexOf("aplpage--glass") >= 0, "the pane is the launcher's own glass page (custom.css)");
assert.ok(box.className.split(/\s+/).indexOf("is-open") >= 0, "and it is open, so the pane shows");
assert.ok(doc._byId["tlw-css"], "its stylesheet is injected once");
var tabs = box.children.filter(function (c) { return c.className === "tlw-tabs"; })[0];
assert.ok(tabs, "a tab strip");
assert.strictEqual(tabs.children.length, 9, "nine tabs: the feed, reciters, the supplications, surahs, stations, live, mushafs, my list, about");
assert.deepStrictEqual(tabs.children.map(function (t) { return t.textContent; }), ["مختارة", "القراء", "ابتهالات وتواشح", "السور", "الإذاعات", "البث المباشر", "المصاحف", "مفضلتي", "عن الصفحة"], "the app's own order: its feed first, and no reels tab - the reels are a way of playing a recitation");
/* the page opens on the app's feed; the reciters tab brings the letter strip */
doc._on.keydown[0]({ keyCode: 50, repeat: false, preventDefault: function () {}, stopPropagation: function () {}, stopImmediatePropagation: function () {} });
var letters = box.children.filter(function (c) { return c.className === "tlw-letters"; })[0];
/* the strip is built from the real snapshot, not from the alphabet */
assert.ok(letters, "the letter strip exists");
assert.ok(letters.children.length > 20, "the strip holds All and the letters the 346 reciters really sort under, got " + letters.children.length);
assert.strictEqual(doc._on.keydown.length, 1, "one key handler while the page is open");
assert.ok(/el\("div", "aplx-row tlw-row"/.test(read("talawat.js")), "the rows are the launcher's .aplx-row cards");
assert.ok(!/backdrop-filter:\s*blur/.test(read("talawat.js")), "no blur of its own: the pane's one blur is custom.css's");
assert.ok(/\.tlw-noblur\{-webkit-backdrop-filter:none/.test(read("talawat.js")), "and it is switched off while the reels are open");
/* every list has an order of its own, never the API's answer order */
assert.ok(/function surahNo/.test(read("talawat.js")) && /function sortAudios/.test(read("talawat.js")), "recordings are ordered by the mushaf");
assert.strictEqual((read("talawat.js").match(/sortAudios\(/g) || []).length, 5, "the feed, a reciter and a surah all sort before they draw, and the feed's reels follow the same order");
assert.ok(/\.sort\(function \(a, b\) \{ return \(a\.id \|\| 0\) - \(b\.id \|\| 0\); \}\)/.test(read("talawat.js")), "surahs and stations by their own numbers");
assert.ok(/sortKey\(a\.name\)/.test(read("talawat.js")), "reciters alphabetically");

/* ---------- the remote: every key the page uses, none of them throws ---------- */
var keys = [40, 40, 38, 39, 37, 13, 40, 40, 40, 38, 38, 13, 50, 40, 38, 37, 51, 52, 53, 54, 55, 56, 57, 49, 40, 38, 10252, 415];
keys.forEach(function (c) {
    doc._on.keydown[0]({ keyCode: c, repeat: false, preventDefault: function () {}, stopPropagation: function () {}, stopImmediatePropagation: function () {} });
});
assert.ok(P.isOpen(), "still open after the keys");

/* ---------- closing takes the page and the handler away ---------- */
P.close();
assert.strictEqual(P.isOpen(), false, "closed");
assert.strictEqual(doc.body.children.length, 0, "the node is gone");
assert.strictEqual(doc._on.keydown.length, 0, "the key handler is removed");
P.open(); P.close();
assert.strictEqual(doc.body.children.length, 0, "a second open/close is clean too");

/* ---------- the source: one content source, the site's own API ---------- */
var s = read("talawat.js");
assert.ok(s.indexOf('https://tilawah.net/api/v1') >= 0, "reads the public API");
var hosts = (s.match(/https?:\/\/[a-z0-9.-]+/gi) || []).map(function (h) { return h.replace(/^https?:\/\//, "").toLowerCase(); });
var allowed = { "tilawah.net": 1, "play.google.com": 1, "everyayah.com": 1, "minshawihighcouncil.com": 1, "archive.org": 1 };   /* the API, the store pages, the ayah files, and the two sources named on About */
hosts.forEach(function (h) { assert.ok(allowed[h], "no other host than the site and the store: " + h); });
assert.ok(/\.m3u8/.test(s), "an HLS playlist is recognised");
assert.ok(s.indexOf("stopAudio()") >= 0 && /function close\(\)[\s\S]{0,200}leaveAudio\(\)/.test(s), "closing hands the sound over: stopped when it was not playing, kept when it was");
assert.ok(/audio = hls \? document\.createElement\("video"\) : new Audio\(\)/.test(s), "the element is the Quran page own: new Audio(), not attached to the page");
assert.ok(/audio\.src = url;/.test(s) && /audio\.load\(\)/.test(s), "the element is given the url and told to load it before play()");
assert.ok(s.indexOf("10252") >= 0 && s.indexOf("415") >= 0, "the remote's play/pause keys are handled");
assert.ok(/setAttribute\("dir", ar\(\) \? "rtl"/.test(s), "right to left for Arabic");
assert.ok(/CK \+ k/.test(s) && /TTL/.test(s), "the catalogs are cached with a lifetime");
assert.ok(/addEventListener\("keydown", handler, true\)/.test(s) && /removeEventListener\("keydown", handler, true\)/.test(s), "one capture handler, added and removed");

/* ---------- the reciter snapshot: all of them, once each ---------- */
var snap = JSON.parse(readData("talawat-authors.json"));
assert.strictEqual(snap.authors.length, 346, "346 reciters in the snapshot");
var seen = {}, dupes = 0;
snap.authors.forEach(function (a) {
    assert.ok(a.s && /^[a-z0-9-]+$/.test(a.s), "a slug: " + a.s);
    assert.ok(a.n && a.n.length > 1, "a name for " + a.s);
    if (seen[a.s]) dupes++;
    seen[a.s] = 1;
});
assert.strictEqual(dupes, 0, "no slug twice");
assert.ok(snap.authors.filter(function (a) { return a.c === 114; }).length >= 40, "the complete-mushaf reciters are in it");

/* ---------- the prayer page opens it lazily, from its own button ---------- */
var pp = read("prayer-page.js");
assert.ok(/function openTalawat\(\) \{ openLazyWin\("talawat", "js\/talawat\.js"\); \}/.test(pp), "openLazyWin('talawat', 'js/talawat.js')");
assert.ok(/actBtn\("talawat",/.test(pp), "a button in the Listen row");
assert.ok(/talawat: ic\(/.test(pp), "its own icon");
assert.ok(!/scripts\.push\("js\/talawat\.js"\)/.test(pp), "not added to the eager bundle");

/* ---------- the reciter's page: a header, then the sections, and nothing outside them ---------- */
var src = read("talawat.js");
assert.ok(/sectionLabel\(T\("الأقسام", "Sections"\)\)/.test(src), "the sections have their own heading");
assert.ok(/n: uniq\.length, key: "all", list: uniq/.test(src), "a section carries every unique recording, so the counts add up to his total");
assert.ok(/function secOf\(a\)/.test(src) && /function buildSections\(list\)/.test(src), "the sections are read from his own list: what each recording is, not a filter the API ignores");
assert.ok(/function scanAuthor\(v\)/.test(src) && /got = got\.concat\(d\.audios\)/.test(src), "his pages are read a few at a time so the counts are exact");
/* zero loss: the parts add up to the whole, and every recording lands in exactly one */
var sample = [
    { title: "الفتح والحجرات", duration: 2622 },
    { title: "003- آل عمران", duration: 900, surahs: [{ label: "آل عمران" }] },
    { title: "محفل بمسجد الحسين", duration: 1800 },
    { title: "حفلة ليلة القدر", duration: 5400 },
    { title: "تسجيل إذاعي - الأنفال", duration: 1200 },
    { title: "ابتهال يا رب", duration: 300 },
    { title: "المصحف المجوّد - الكهف", duration: 1500 },
    { title: "مقطع قصير", duration: 60 },
    { title: "تسجيل بدون وصف", duration: 700 }
];
var secs = P.__sections(sample);
var sum = secs.reduce(function (t, x) { return t + x.n; }, 0);
assert.strictEqual(sum, sample.length, "the section counts add up to every recording (" + sum + " of " + sample.length + ")");
assert.ok(secs.every(function (x) { return x.n > 0 && x.list && x.list.length === x.n; }), "no empty section, and each carries its own recordings");
var labels = secs.map(function (x) { return x.key; });
assert.ok(labels.indexOf("mujawad") >= 0 && labels.indexOf("murattal") >= 0 && labels.indexOf("mahafil") >= 0 &&
    labels.indexOf("radio") >= 0 && labels.indexOf("ibtihal") >= 0 && labels.indexOf("mutafarriqa") >= 0,
    "the app's own sections: mujawwad, murattal, assemblies, radio, supplications, scattered - got " + labels.join(","));
assert.strictEqual(P.__secOf({ title: "حفلة ليلة القدر", duration: 100 }), "mahafil", "a concert by its name");
assert.strictEqual(P.__secOf({ title: "سورة البقرة", duration: 3600 }), "mahafil", "and a very long recording even without the word");
assert.strictEqual(P.__secOf({ title: "تسجيل إذاعي", duration: 600 }), "radio", "a radio recording");
assert.strictEqual(P.__secOf({ title: "ابتهال", duration: 300 }), "ibtihal", "a supplication");
assert.strictEqual(P.__secOf({ title: "018- الكهف", duration: 900 }), "murattal", "a whole surah");
assert.strictEqual(P.__secOf({ title: "مقطع", duration: 60 }), "mutafarriqa", "anything else, so nothing is lost");
assert.ok(/grid-template-columns:1fr 1fr/.test(src), "two section cards a row, as the app shows them");
assert.ok(/VIEW && VIEW.kind === "author"\).*focusItem\(st\.f \+ 2\)/s.test(src), "down moves a row of two cards, sideways one card");
assert.ok(/VIEW\.kind === "section" && VIEW\.back/.test(src), "back from a section returns to the reciter");

/* the letter strip keys off the same name the list is sorted by, and holds only the letters that have a reciter */
assert.ok(/function lettersPresent\(\)/.test(src) && /LETTERS\.forEach\(function \(L\) \{ if \(has\[L\]\) out\.push\(L\); \}\)/.test(src), "a letter with no reciter is not in the strip");
assert.ok(/function sortKey\(name\) \{ return rankKey\(sortName\(name\)\)/.test(src), "the order keys on the name as shown, the same key as the letter");
assert.ok(/function letterOf\(name\) \{\s*var n = sortName\(name\)/.test(src), "the letter comes from the sort name, not the first name");

/* ---------- the reels: on the feed, exact where everyayah has it, timed where it does not ---------- */
assert.ok(/function ayahUrl\(rec, surah, ayah\) \{ return "https:\/\/everyayah\.com\/data\/"/.test(src), "one file per ayah from everyayah");
assert.ok(/getLocal\("data\/quran\/juz\/"/.test(src) && /function surahVerses\(surah, done\)/.test(src), "the ayah text comes from the Uthmani text in the package, a whole surah at a time");
assert.ok(/function reelExact\(n\)/.test(src) && /reelAudio\(ayahUrl\(r\.rec, r\.surah, n\)/.test(src), "the exact way plays the ayah's own file");
assert.ok(/function reelEst\(\)/.test(src) && /addEventListener\("loadedmetadata"/.test(src), "the other way plays the recording itself, timed once its length is known");
/* the timing: letters, the audio's own clock, and a new plan at every ayah */
assert.ok(/function lettersOf\(s\)/.test(src) && /verses\.map\(lettersOf\)/.test(src), "each ayah weighs its letters, not its words");
assert.ok(/planTimes\(r\.weights, r\.dur \|\| 0, from, audio\.currentTime \|\| 0\)/.test(src), "the time comes from the audio element, never a timer of its own");
/* the timeline itself: ends in order, nothing before the start, and it moves with the clock */
var w = [10, 20, 30], tl = P.__planTimes(w, 60, 0, 0);
assert.strictEqual(tl.length, 3, "one end time per ayah");
assert.ok(tl[0] > 0 && tl[1] > tl[0] && tl[2] > tl[1], "the ayah ends come in order: " + JSON.stringify(tl));
assert.ok(Math.abs(tl[2] - 60) < 0.001, "the last ayah ends with the recording, got " + tl[2]);
assert.strictEqual(P.__planTimes(w, 60, 0, 60).length, 0, "nothing is planned past the end of the recording");
var half = P.__planTimes(w, 60, 0, 30);
assert.ok(half[2] > 30 && Math.abs(half[2] - 60) < 0.001, "from the middle the rest is spread over the time left");
/* the reciter is matched to everyayah by name, so the exact path is used wherever it exists */
var RECS = JSON.parse(fs.readFileSync(path.join(app, "data", "quran", "reciters.json"), "utf8"));
var named = ["محمد صديق المنشاوي", "محمود خليل الحصري", "عبدالباسط عبدالصمد", "محمود علي البنا", "محمد محمود الطبلاوي", "أحمد بن علي العجمي"];
var matched = named.filter(function (n) { return !!P.__reelRec(n, RECS); });
assert.ok(matched.length >= 5, "the well-known reciters are found in everyayah (" + matched.length + " of " + named.length + ")");
assert.ok(!P.__reelRec("محمد رفعت", RECS), "a reciter everyayah does not carry is not forced onto someone else");
assert.ok(/function estPlan\(from\)/.test(src) && /estPlan\(cur\)/.test(src) && /estPlan\(n - 1\)/.test(src), "the plan is remade at every ayah, so a wrong guess does not carry forward");
assert.ok(/function reelTick\(\)/.test(src) && /setInterval\(reelTick, REEL_TICK\)/.test(src), "a small tick reads the clock");
/* the screen: words that light as they are said, an ayah marker, and no label about the sync */
assert.ok(/function paintWords\(t, t0, t1\)/.test(src) && /className = i <= idx \? "w on" : "w"/.test(src), "the words light one by one");
assert.ok(/tlw-reel__m/.test(src) && src.indexOf("FD3F") >= 0 && src.indexOf("FD3E") >= 0, "the ayah's own marker closes the line");
assert.ok(!/تقديري/.test(src) && !/estimated/i.test(src), "no label on the screen about how the ayah was timed");
/* the way in: the feed's plate, and a long press on any recitation */
assert.ok(!/شغّل المختارة ريلز/.test(src) && !/function openReelsFromFeed\(\)/.test(src), "no plate and no extra word: the feed's own recitations are the reels");
assert.ok(/var reels = !!url/.test(src) && /function surahFromTitle\(t\)/.test(src) && /\? function \(\) \{ openReelFor\(a, who \|\| null\); \}/.test(src), "OK on a featured recitation opens it on the whole screen by itself");
assert.ok(/row\.__reel = function \(\) \{ openReelFor\(a, who \|\| null\); \}/.test(src), "a long press on a recitation plays it as reels");
assert.ok(/if \(itr && itr\.__reel\) \{ itr\.__run\(\); return; \}/.test(src), "OK on a recitation opens the whole screen at once, with nothing to wait for");
assert.ok(!/id: "reels"/.test(src), "no tab of its own: the reels belong to the feed");
assert.ok(/reelAudio\(ayahUrl\(r\.rec, r\.surah, n\), function \(\) \{ if \(REEL\) reelExact\(REEL\.ayah \+ 1\); \}\)/.test(src), "the next ayah follows by itself");
assert.ok(!/backdrop-filter:\s*blur/.test(src) && /repeating-linear-gradient/.test(src), "the old-film look is a still picture, a vignette and a fixed grain - no shader, no moving blur");
/* the licences the sources ask for, on the About page */
assert.ok(/Tanzil Quran Text/.test(src) && /CC BY 3\.0/.test(src) && /everyayah\.com،/.test(src), "Tanzil's attribution and everyayah's terms are on the page");

/* ---------- the background: the recitation outlives the page, and stops when the screen does ---------- */
assert.ok(/function leaveAudio\(\)/.test(src) && /function close\(\) \{\n        closeReel\(\);\n        leaveAudio\(\);/.test(src), "closing the page leaves the sound running, the way the listening page does");
assert.ok(/if \(!leftPlaying && audio && !audio.paused\) stopAudio\(\)/.test(src) || /if \(!\(leftPlaying && audio && !audio\.paused\)\) stopAudio\(\)/.test(src), "reopening takes the sound back instead of starting it again");
assert.ok(/document\.addEventListener\("visibilitychange"/.test(src) && /hiddenTimer = setTimeout\(function \(\)/.test(src), "the screen locks or the app goes away: it stops after three real seconds hidden");
assert.ok(/Date\.now\(\) - lastMove > 20000 && audio\.readyState >= 3/.test(src), "a stream that stops moving is stopped only when it is not buffering");
assert.ok(/isPlaying: isPlaying/.test(src) && /pauseForAlert: function/.test(src) && /nowTitle: nowTitle/.test(src), "the rest of the launcher can ask what plays and stop it");
var ln = fs.readFileSync(path.join(app, "js", "launcher.js"), "utf8");
assert.ok(/APL\.talawat\.isPlaying/.test(ln), "the Home Screen's own line names the recitation that was left playing");
var pa = fs.readFileSync(path.join(app, "js", "prayer-alert.js"), "utf8");
assert.ok(/pauseTalawat/.test(pa) && /out\.push\("talawat"\)/.test(pa), "the adhan pauses it, like the Quran page");

/* ---------- the reels screen: it must cover the TV on an older Chromium ---------- */
var srcT = read("talawat.js");
assert.ok(!/inset\s*:/.test(srcT.replace(/box-shadow[^"]*/g, "")), "no `inset` shorthand anywhere: Tizen's Chromium ignores it and the overlay would be zero-sized");
assert.ok(/b\.style\.position = "fixed"/.test(srcT) && /b\.style\.zIndex = "2147483000"/.test(srcT), "the overlay carries its own geometry and its own z-index inline");
assert.ok(/\(box \|\| document\.body\)\.appendChild\(b\)/.test(srcT) && !/document\.body\.appendChild\(b\)/.test(srcT), "the overlay is a child of the page, so it can never outlive it");
assert.ok(!/REELS ok/.test(srcT) && /function reelDiag/.test(srcT), "no diagnostic line on a healthy screen");
assert.ok(/if \(itr && itr\.__reel\) \{ itr\.__run\(\); return; \}/.test(srcT), "OK opens the reels on the keydown itself, with no keyup to wait for");
assert.ok(/REELS error/.test(srcT) && /catch \(e\)/.test(srcT), "an error inside still leaves a screen with the title and a way out, and the error line is the only diagnostic shown");

/* ---------- one recording once, and the sections add up to the unique count ---------- */
var dupes = [
    { id: 1, title: "018- الكهف", duration: 900, surahs: [{ label: "الكهف" }] },
    { id: 1, title: "018- الكهف", duration: 900, surahs: [{ label: "الكهف" }] },
    { id: 2, title: "حفلة ليلة القدر", duration: 3000 },
    { id: 2, title: "حفلة ليلة القدر", duration: 3000 },
    { url: "https://x/9.mp3", title: "ابتهال", duration: 200 },
    { url: "https://x/9.mp3", title: "ابتهال", duration: 200 }
];
var uniq = P.__uniq(dupes);
assert.strictEqual(uniq.length, 3, "three recordings from six rows: duplicates by id and by url are dropped, got " + uniq.length);
var secsD = P.__sections(uniq);
assert.strictEqual(secsD.reduce(function (t, x) { return t + x.n; }, 0), uniq.length, "the sections add up to the unique recordings, with none counted twice");
assert.ok(/function uniqAudios\(list\)/.test(read("talawat.js")) && /v\.scan = uniqAudios\(got\)/.test(read("talawat.js")), "the reciter's own pages are de-duplicated before anything is counted");

/* ---------- the surah a recording names: checked on the real mushaf order ---------- */
var QMETA = JSON.parse(fs.readFileSync(path.join(app, "data", "quran", "meta.json"), "utf8"));
var surahsNamed = [
    ["الفتح والحجرات", 49], ["الزخرف 68- للاخر", 43], [" سورة البقرة 275 وآل عمران 28 - الفقرة", 2],
    ["آل عمران 169-185 ", 3], ["073- المزمل ", 73], ["018- الكهف", 18], ["سورة ق", 50], ["ص 1 - 44", 38],
    ["الضحى والشرح والتين والعلق والقارعة والفاتحة", 1], ["يوسف 21-30", 12], ["019- مريم ", 19], ["الرحمن", 55],
    ["الأحقاف والذاريات", 51], ["نون والقلم", 68], ["النمل 15-26", 27], ["هود 25-40", 11],
    ["لقمان 12-19", 31], ["فاطر 1-8", 35], ["غافر 44-55", 40], ["الشورى 1-19", 42]
];
var seenN = {};
surahsNamed.forEach(function (pair) {
    var n = P.__surahFromTitle(pair[0], QMETA);
    seenN[n] = (seenN[n] || 0) + 1;
    assert.strictEqual(n, pair[1], "\"" + pair[0].trim() + "\" is surah " + pair[1] + ", got " + n + " (" + ((QMETA.surahs[n - 1] || [])[0] || "-") + ")");
});
assert.ok((seenN[50] || 0) <= 1, "surah 50 is not the answer to everything: it appeared " + (seenN[50] || 0) + " times in 20 recordings");
assert.ok(Object.keys(seenN).length >= 18, "twenty recordings give twenty different surahs, got " + Object.keys(seenN).length);

/* ---------- a supplication is a name on the screen, never a verse ---------- */
assert.strictEqual(P.__workName({ title: "ابتهال يا رب", duration: 300 }), "ابتهال يا رب", "a supplication shows its own name");
assert.strictEqual(P.__workName({ title: "نشيد الفجر", duration: 200 }), "نشيد الفجر", "so does an anthem");
assert.strictEqual(P.__workName({ title: "دعاء ختم القرآن", duration: 400 }), "دعاء ختم القرآن", "and a prayer");
assert.strictEqual(P.__workName({ title: "018- الكهف", duration: 900 }), "", "a numbered surah is Quran, whatever else the name says");
assert.strictEqual(P.__workName({ title: "سورة الرحمن", duration: 900 }), "", "and a named surah too");
assert.strictEqual(P.__workName({ title: "تسجيل عادي", duration: 900 }), "", "an ordinary recording is Quran");
assert.ok(/function reelPaintWork\(name\)/.test(read("talawat.js")) && /reelPaintWork\(REEL\.work\)/.test(read("talawat.js")), "the work's name is painted on its own, with no ayah marker");
assert.ok(/if \(REEL && REEL\.work\) return;/.test(read("talawat.js")), "no verse and no seeking over a work");

/* ---------- one player under the stage, in both modes, and one state on the stage ---------- */
assert.ok(/tlw-reel__player/.test(read("talawat.js")) && /function reelNudge\(sec\)/.test(read("talawat.js")) && /function reelToggle\(\)/.test(read("talawat.js")), "a player with ten seconds either way, play/pause and a seek bar");
assert.ok(/if \(r\.mode === "vinyl"\) return;/.test(read("talawat.js")) && /function renderReelContent/.test(read("talawat.js")), "a verse is never drawn over the record: one renderer, one state");
assert.ok(read("talawat.js").indexOf("function reelPaint(txt, n) {") === read("talawat.js").lastIndexOf("function reelPaint(txt, n) {"), "only one painter exists: a second definition would silently win");
assert.ok(read("talawat.js").indexOf('querySelectorAll("[data-reel]")') >= 0, "a stale reels screen is removed before a new one is added");
assert.ok(/if \(c === K\.LEFT\) \{ reelNudge\(-10\); return; \}/.test(read("talawat.js")), "the remote's sideways keys move ten seconds in the reels, never flipped");
assert.ok(!/tlw-reel__scr--c/.test(read("talawat.js")) && !/tlw-reel__scr--d/.test(read("talawat.js")), "no four fixed columns: only two faint scratches");
assert.ok(/r\.pfill\.style\.width/.test(read("talawat.js")), "the bar follows the sound in both modes");

/* ---------- a section is never added twice ---------- */
assert.strictEqual(P.__majlisKind("المصحف المجوّد"), "mujawad", "the mujawwad section is recognised");
assert.strictEqual(P.__majlisKind("المصحف المرتل نسخة البكر الأصلية"), "", "the first recordings have no Tilawah twin: their own section");
assert.strictEqual(P.__majlisKind("المرتل الثاني للإذاعة السعودية"), "", "the Saudi radio murattal keeps its own section too");
assert.strictEqual(P.__majlisKind("محافل خارجية وحفلات"), "mahafil", "assemblies are recognised");
assert.strictEqual(P.__majlisKind("التلاوات الإذاعية المتفرقة"), "radio", "radio recitations are recognised");
assert.strictEqual(P.__majlisKind("ابتهالات الاستوديو"), "ibtihal", "studio supplications are recognised");
assert.strictEqual(P.__majlisKind("تلاوات المصحف المجوّد الرياعي"), "", "the four-part recitation has no Tilawah twin, so it stays a section of its own");
assert.ok(/function addMajlisSections\(v, m\)/.test(read("talawat.js")) && /host\.list = \(host\.list \|\| \[\]\)\.concat\(list\)/.test(read("talawat.js")), "the extra recordings go into the section he already has, and nothing is counted twice");
assert.strictEqual(P.__majlisSecs("28:57"), 1737, "the second source's mm:ss length becomes seconds");
assert.strictEqual(P.__majlisSecs("01:02:03"), 3723, "and hh:mm:ss too");

/* the merge itself, on a made-up reciter: two sections in, still two sections out */
var fv = { sections: [
    { key: "mujawad", label: "المصحف المجوّد", n: 2, list: [{ id: "t1", title: "سورة الفاتحة", surahs: [{ id: 1 }] }, { id: "t2", title: "سورة البقرة", surahs: [{ id: 2 }] }] },
    { key: "radio", label: "التلاوات الإذاعية المتفرقة", n: 1, list: [{ id: "t3", title: "برنامج نور", surahs: [] }] }
] };
var fm = { name: "قارئ تجريبي", sections: [
    { id: "mujawwad", name: "المصحف المجوّد", n: 3 },
    { id: "bakr", name: "المصحف المرتل نسخة البكر الأصلية", n: 1 },
    { id: "radio", name: "التلاوات الإذاعية المتفرقة", n: 2 }
], tracks: [
    { s: "mujawwad", n: 1, t: "سورة الفاتحة", u: "https://media.example/a.mp3", d: "00:30" },
    { s: "mujawwad", n: 3, t: "سورة آل عمران", u: "https://media.example/b.mp3", d: "28:57" },
    { s: "bakr", n: 1, t: "الفاتحة - نسخة البكر", u: "https://media.example/c.mp3", d: "01:02:03" },
    { s: "radio", n: 0, t: "برنامج نور", u: "https://media.example/d.mp3", d: "10:00" },
    { s: "radio", n: 0, t: "حديث الإذاعة", u: "https://media.example/e.mp3", d: "05:00" }
] };
P.__addMajlisSections(fv, fm);
assert.strictEqual(fv.sections.length, 3, "the two sources' two matching sections stay one each, and only the first recordings is new (" + fv.sections.length + ")");
assert.strictEqual(fv.sections[0].key, "mujawad", "the mujawwad recordings land in the section Tilawah already made");
assert.strictEqual(fv.sections[0].n, 3, "his two plus the one that is really new - the repeated surah 1 is not counted again (" + fv.sections[0].n + ")");
assert.strictEqual(fv.sections[1].n, 2, "the radio section keeps its own and takes only the new one, not the programme it already had (" + fv.sections[1].n + ")");
assert.strictEqual(fv.sections[2].label, "المصحف المرتل نسخة البكر الأصلية", "the first recordings gets its own section");
assert.strictEqual(fv.sections[2].list[0].duration, 3723, "and its length is in seconds like every other recording");
var inSections = fv.sections.reduce(function (n, s) { return n + s.list.length; }, 0);
var uniqUrls = {}, uniqTitles = {};
fv.sections.forEach(function (s) { s.list.forEach(function (a) {
    var lk = a.original_url || a.id;
    assert.ok(!uniqUrls[lk], "a link appears once: " + lk);
    uniqUrls[lk] = 1;
    var k = a.title + "|" + ((a.surahs[0] || {}).id || "");
    assert.ok(!uniqTitles[k], "a recording appears once by name and surah: " + k);
    uniqTitles[k] = 1;
}); });
assert.strictEqual(inSections, Object.keys(uniqUrls).length, "every recording sits in exactly one section, and the sections are the whole");

/* ---------- the second source: Majlis al-Qurra's own sections, shipped and credited ---------- */
var srcM = read("talawat.js");
assert.ok(/function loadMajlis\(done\)/.test(srcM) && /data\/majlis\/index\.json/.test(srcM) && /data\/majlis\/"/.test(srcM), "the catalogue is an index and one file per reciter, read from the package, not the network");
assert.ok(/function majlisFor\(name\)/.test(srcM) && /function majlisAudios\(rec, sectionId\)/.test(srcM), "a reciter is matched by name and his sections become real lists");
assert.ok(/minshawihighcouncil\.com/.test(srcM), "the source is credited on the page");
/* the split catalogue: a small index, then one file per reciter */
var MIDX = JSON.parse(fs.readFileSync(path.join(app, "data", "majlis", "index.json"), "utf8"));
var MJ = { reciters: MIDX.reciters.map(function (r) {
    var f = JSON.parse(fs.readFileSync(path.join(app, "data", "majlis", r.slug + ".json"), "utf8"));
    return { slug: r.slug, name: r.name, sections: f.sections, tracks: f.tracks };
}) };
assert.ok(MIDX.reciters.length === 44, "the index names all 44 reciters (" + MIDX.reciters.length + ")");
assert.ok(MIDX.reciters.every(function (r) { return r.sections.length > 0 && r.n > 0; }), "and each one's sections and count");
var midxBytes = fs.statSync(path.join(app, "data", "majlis", "index.json")).size;
assert.ok(midxBytes < 20000, "the index is small enough to read at once (" + midxBytes + " bytes)");
assert.ok(MJ.reciters.length >= 10, "the catalogue carries the well-known reciters (" + MJ.reciters.length + ")");
MJ.reciters.forEach(function (r) {
    var sum = (r.sections || []).reduce(function (t, x) { return t + x.n; }, 0);
    assert.ok(r.sections.length > 0 && sum > 0, r.name + " has sections with counts");
    assert.ok((r.tracks || []).every(function (t) { return /^https:\/\/media\./.test(t.u); }), r.name + " every track has a media link");
    assert.strictEqual(sum, (r.tracks || []).length, r.name + ": the section counts add up to his tracks (" + sum + " of " + (r.tracks || []).length + ")");
});
var taha = MJ.reciters.filter(function (r) { return /الفشني/.test(r.name); })[0];
assert.ok(taha && taha.sections.some(function (s) { return /ابتهال/.test(s.name); }), "Taha al-Fashni finally has a supplication section, from the second source");

/* the real catalogue carries the whole source, and nothing repeats inside a reciter */
assert.strictEqual(MJ.reciters.length, 44, "all 44 reciters of the second source are in the package (" + MJ.reciters.length + ")");
var dupUrls = 0, dupTitles = 0, trackTotal = 0, secTotal = 0;
MJ.reciters.forEach(function (r) {
    var u = {};
    trackTotal += (r.tracks || []).length;
    secTotal += (r.sections || []).length;
    (r.tracks || []).forEach(function (t) {
        if (u[t.u]) dupUrls++;
        u[t.u] = 1;
    });
    (r.sections || []).forEach(function (sec) {
        var tt = {};
        (r.tracks || []).forEach(function (t) {
            if (t.s !== sec.id) return;
            var k = t.t + "|" + t.n;
            if (tt[k]) dupTitles++;
            tt[k] = 1;
        });
    });
});
assert.strictEqual(dupUrls, 0, "no reciter carries the same link twice");
assert.strictEqual(dupTitles, 0, "no section carries the same recording twice by name and surah");
assert.strictEqual(secTotal, 130, "his sections are all there (" + secTotal + ")");
assert.ok(trackTotal > 14000, "the whole catalogue is there (" + trackTotal + " recordings)");


/* ---------- no function is defined twice: the last definition silently wins ---------- */
var names = (read("talawat.js").match(/function [A-Za-z_][A-Za-z0-9_]*/g) || []).map(function (x) { return x.slice(9); });
var counts = {};
names.forEach(function (n) { counts[n] = (counts[n] || 0) + 1; });
var twice = Object.keys(counts).filter(function (n) { return counts[n] > 1 && n !== "fin" && n !== "finish"; });
assert.deepStrictEqual(twice, [], "no top-level function is defined twice, got " + twice.join(", "));

/* ---------- leaving the reels leaves the sound playing ---------- */
var srcClose = read("talawat.js");
var closeBody = srcClose.slice(srcClose.indexOf("function closeReel()"), srcClose.indexOf("function closeReel()") + 700);
assert.ok(closeBody.indexOf("stopAudio()") < 0, "closing the reels does not stop the sound");
assert.ok(/leftPlaying = !!\(audio && !audio\.paused\)/.test(closeBody), "the page remembers that the recitation was left playing");

/* ---------- the reels take their own keys, and ten seconds means ten seconds ---------- */
assert.ok(!/reelKey/.test(read("talawat.js")) && !/b\.addEventListener\("keydown"/.test(read("talawat.js")), "one keyboard handler only: the page's own, so a press is one step and not two");
assert.strictEqual((read("talawat.js").match(/addEventListener\("keydown"/g) || []).length, 1, "exactly one keydown listener is registered in the whole page");
assert.ok(/reelNudge\(-10\)/.test(read("talawat.js")) && /reelNudge\(10\)/.test(read("talawat.js")), "left and right move ten seconds on the page's handler");
assert.ok(/reelToggle\(\)/.test(read("talawat.js")) && /audio\.paused/.test(read("talawat.js")), "OK really toggles play and pause");
assert.ok(/audio\.currentTime = t/.test(read("talawat.js")), "the nudge writes the audio element's own clock");
assert.ok(/el2\.addEventListener\("play", reelPaintState\)/.test(read("talawat.js")), "the play state follows the sound's own events");

/* ---------- one container, one renderer ---------- */
var srcOne = read("talawat.js");
assert.ok(/function renderReelContent\(mode, data\)/.test(srcOne) && /box\.innerHTML = ""/.test(srcOne), "one renderer wipes the one container and builds the mode it is given");
assert.ok(/data-reel-layer/.test(srcOne), "the content container is marked, so a test can count it");
assert.ok(/if \(REEL && REEL\.opening\) return;/.test(srcOne), "a second open in the same moment is refused");
assert.ok(/function reelPaint\(txt, n\) \{[\s\S]{0,400}?renderReelContent\("ayah"/.test(srcOne), "reelPaint is a thin wrapper over the renderer, not a second painter");

/* ---------- one reels screen at a time ---------- */
assert.ok(/if \(REEL\) \{ closeReel\(\); \}/.test(read("talawat.js")), "a second press closes the first screen instead of stacking a new one over it");

/* ---------- an unsynced recitation is a record and a bar, never a guessed verse ---------- */
assert.ok(/function reelVinyl\(a, who\)/.test(read("talawat.js")) && /if \(!verses \|\| !verses\.length \|\| !rec\) \{ reelVinyl\(a, who\); return; \}/.test(read("talawat.js")), "a reciter without a file per ayah gets the record screen, and no verse is ever estimated");
assert.ok(/tlw-reel__pfill/.test(read("talawat.js")) && /tlw-reel__disc/.test(read("talawat.js")) && /tlwSpin/.test(read("talawat.js")), "a progress bar and a turning record, both cheap CSS");
assert.ok(/r\.pfill\.style\.width/.test(read("talawat.js")), "the bar follows the sound's own clock");
assert.ok(!/r\.mode = "est"/.test(read("talawat.js")), "no estimated verses at all: the verse needs the file itself");

/* ---------- the estimate can be put back on the clock by hand ---------- */
assert.ok(/estPlan\(REEL\.ayah - 1\)/.test(read("talawat.js")) && /Timing re-synced/.test(read("talawat.js")), "the media key re-syncs the estimate to the audio clock");
assert.ok(/if \(r\.mode === "exact"\) \{ reelExact\(n\); return; \}/.test(read("talawat.js")), "a reciter with a file per ayah plays that file: nothing to drift");

/* ---------- the reels are opaque, focused, and one Back leaves them ---------- */
var srcR = read("talawat.js");
assert.ok(/tlw-reel__base/.test(srcR) && /base\.style\.background = "#0a0a0c"/.test(srcR), "a solid base layer first: the page never shows through the reels");
assert.ok(/b\.setAttribute\("tabindex", "-1"\)/.test(srcR) && /b\.focus\(\)/.test(srcR), "the overlay takes the focus the moment it is up");
assert.ok(/if \(box\) box\.focus\(\)/.test(srcR), "one Back closes it and the page takes the keys back");
assert.ok(/bg\.style\.opacity = "1"/.test(srcR) && /mixBlendMode = "normal"/.test(srcR), "the picture is opaque and carries no blend mode");

/* ---------- the remote's sideways keys: tabs change, a list never scrolls ---------- */
function key(code) { doc._on.keydown[0]({ keyCode: code, repeat: false, preventDefault: function () {}, stopPropagation: function () {}, stopImmediatePropagation: function () {} }); }
P.close(); P.open();
var tabsEl = doc.body.children[0].children.filter(function (c) { return c.className === "tlw-tabs"; })[0];
function focusedTab() { for (var i = 0; i < tabsEl.children.length; i++) if ((tabsEl.children[i].className || "").indexOf("is-focused") >= 0) return i; return -1; }
key(38); key(38);                       /* up from the list, up again: the tab strip */
var before = focusedTab();
assert.ok(before >= 0, "the tab strip holds the focus");
key(39);                                /* right */
var after = focusedTab();
assert.notStrictEqual(after, before, "the right arrow moves to another tab (" + before + " -> " + after + ")");
var mid = focusedTab();
key(37);                                /* left */
assert.notStrictEqual(focusedTab(), mid, "and the left arrow moves it again (" + mid + " -> " + focusedTab() + ")");
key(40);                                /* down */
assert.ok(/st\.zone = 2/.test(read("talawat.js")), "down from the tabs goes to the list");
assert.ok(!/focusItem\(st\.f \+ dir \* 8\)/.test(read("talawat.js")), "a sideways key never jumps rows: the eight-row leap is gone");
assert.ok(/inside a tab, sideways moves to the tab beside it, from a row as well as from the strip/.test(read("talawat.js")), "a sideways key on a row moves to the tab beside it, never down the list");
assert.ok(/keepInView\(l\[at\], listEl, 84\)/.test(read("talawat.js")), "the focused row is scrolled fully into view, with a row of air above and below");

/* ---------- the feed: the source's picks, a curated few, then the hundred most listened ---------- */
var rowsF = box.children.filter(function (c) { return (c.className || "").indexOf("tlw-list") >= 0; })[0]
    .children.filter(function (c) { return (c.className || "").indexOf("aplx-row") >= 0; });
assert.strictEqual(AUTHOR_HITS, 11, "the curated list reads the eleven well-known reciters, once each, got " + AUTHOR_HITS);
assert.strictEqual(rowsF.length, 3 + 18 + 100 + 2,
    "the feed is the featured 3, the curated 18, the hundred most listened and the latest 2, got " + rowsF.length);
var idsF = rowsF.map(function (r) { return r.__audio && r.__audio.id; });
assert.strictEqual(idsF.filter(function (v, i) { return idsF.indexOf(v) === i; }).length, idsF.length,
    "no recording appears twice in the feed");
assert.ok(/curated|top100/.test(read("talawat.js")) && /extra\.length < 100/.test(read("talawat.js")), "the hundred are counted to 100 and skip what is already listed");

/* ---------- the screen opens even when the text never arrives ---------- */
assert.ok(/REEL = \{[\s\S]{0,600}buildReel\(\);/.test(src), "the reel screen is built before the text is asked for");
assert.ok(/reelEst\(\);\s*\/\* the sound starts now, not after the text \*\//.test(src), "the sound starts at once, not after the text");
assert.ok(/function quranText\(done\)/.test(src) && /js\/quran-text\.js/.test(src), "the Quran text comes from the package as a script, not from an XHR");

/* ---------- typing: the Arabic keyboard and the site's search ---------- */
assert.ok(/var KB_ROWS = \["ابتثجحخد"/.test(src), "an Arabic keyboard, four rows");
assert.ok(/get\("\/search\?q=" \+ encodeURIComponent\(q\)/.test(src), "the search is the site's own");
assert.ok(/c === 404/.test(src), "the green key opens the search from anywhere in the page");

/* ---------- the mushafs tab: the site's own catalogue, by rewaya ---------- */
assert.ok(/get\("\/rewayat\/" \+ v\.r\.id \+ "\/mushafs"/.test(src), "each rewaya's mushafs come from the site's own list");
assert.ok(/T\("مصحفاً كاملاً", "complete mushafs"\)/.test(src), "the rewaya shows how many mushafs it has");

/* ---------- favourites and history live on the TV, no account ---------- */
assert.ok(/var RF_KEY = "apl\.talawat\.v1\.rfav"/.test(src) && /HIST_KEY = "apl\.talawat\.v1\.hist"/.test(src), "favourite reciters and the history are kept in the launcher's own storage");
assert.ok(/st\.pend = \{ el: itr, t: setTimeout/.test(src) && /function onKeyUp/.test(src), "a long press on a reciter's name adds him, a short press opens him");
assert.ok(/function buildFavStrip/.test(src) && /box\.appendChild\(favStripEl\)/.test(src), "the favourites sit in a strip of their own, above the letters");
assert.ok(!/c === 403/.test(src), "the recording star and the red key are gone: the radio's way is the reciter");
assert.ok(/function drawFav\(\)/.test(src) && /T\("آخر ما سمعت", "Recently played"\)/.test(src), "the my-list tab shows the favourites and what was played");

/* ---------- its own tile on the Home Screen, like the other virtual apps ---------- */
var launcher = read("launcher.js");
assert.ok(/\{ id: "apl\.talawat", name: APL\.lang === "ar" \? "تلاوات مختارة"/.test(launcher), "a tile of its own, named in Arabic and English");
assert.ok(/id: "apl\.talawat"[\s\S]{0,600}APL\.icon\("mushaf", 92, 1\.6\)/.test(launcher), "the launcher's own gold icon, the same tile size as the others");
assert.ok(/id: "apl\.talawat"[\s\S]{0,900}APL\.lazyLoad\("js\/talawat\.js"/.test(launcher), "the tile loads the page lazily, like the other lazy windows");

/* ---------- French: the two new labels are translated ---------- */
var fr = fs.readFileSync(path.join(app, "js", "lang-fr.js"), "utf8");
assert.ok(fr.indexOf('"Recitations":') >= 0, "French for the button");
assert.ok(fr.indexOf("OK: the reciters, recordings, surahs and stations of Tilawah") >= 0, "French for its hint");

/* ---------- the letter strip on the real 346 names, not on made-up ones ---------- */
function norm(s) {
    return String(s || "").replace(/[\u064B-\u0652\u0670\u0640]/g, "").replace(/\s+/g, " ")
        .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627").replace(/[\u0649\u0626]/g, "\u064A")
        .replace(/\u0624/g, "\u0648").replace(/\u0629/g, "\u0647").trim();
}
function letterOfTest(name) { return norm(name).charAt(0); }
var snapList = JSON.parse(SNAP).authors.map(function (a) { return a.n; });
var have = {};
snapList.forEach(function (n) { var L = letterOfTest(n); if (L) have[L] = (have[L] || 0) + 1; });
var expected = Object.keys(have);

P.open();
doc._on.keydown[0]({ keyCode: 50, repeat: false, preventDefault: function () {}, stopPropagation: function () {}, stopImmediatePropagation: function () {} });
var box2 = doc.body.children[0];
var strip = box2.children.filter(function (c) { return c.className === "tlw-letters"; })[0];
var got = strip.children.map(function (c) { return c.textContent; });
assert.ok(got.length > 20, "the strip holds the letters the 346 reciters really sort under, got " + got.length + ": " + got.join(""));
assert.strictEqual(got[0], "الكل", "the first chip is All");
got.slice(1).forEach(function (L) { assert.ok(have[L] > 0, "no empty letter in the strip: " + L); });
assert.ok(got.length - 1 >= expected.length - 2, "every letter that has a reciter is in the strip (" + (got.length - 1) + " of " + expected.length + ")");
/* the window: the DOM holds a screenful, not the 346, and it stays that size while the focus moves */
var listEl2 = box2.children.filter(function (c) { return (c.className || "").indexOf("tlw-list") >= 0; })[0];
var rowsNow = listEl2.children.length;
assert.ok(rowsNow > 5 && rowsNow <= 40, "a screenful of reciters, not 346: " + rowsNow + " rows for " + snapList.length + " reciters");
for (var mv = 0; mv < 40; mv++) doc._on.keydown[0]({ keyCode: 40, repeat: false, preventDefault: function () {}, stopPropagation: function () {}, stopImmediatePropagation: function () {} });
var rowsAfter = listEl2.children.length;
assert.ok(rowsAfter <= 40, "still a screenful after 40 moves down: " + rowsAfter + " rows");
assert.ok(/function paintReciterWindow\(f\)/.test(src) && /var WIN = 19/.test(src), "the list is a window around the focus");
P.close();

console.log("ok   talawat page: opens, nine tabs, keys, closes, keeps playing; 346 reciters; letters from the real names; lazy-loaded");

/* ---------- the mihrab: no recitation screen ever stands over it ---------- */
var srcMih = read("talawat.js");
assert.ok(!/document\.body\.appendChild\(b\)/.test(srcMih) && /\(box \|\| document\.body\)\.appendChild\(b\)/.test(srcMih), "the reels go inside the page, never on the body: closing the page takes them with it");
assert.ok(/\(box \|\| document\.body\)\.appendChild\(d\)/.test(srcMih), "the error screen goes inside the page too");
assert.ok(/function closeReels\(\)/.test(srcMih) && /closeReels: closeReels/.test(srcMih), "the screen saver can close the reels from outside");
assert.ok(/function reelsOpen\(\) \{[\s\S]{0,420}?document\.documentElement\.contains\(REEL\.box\)/.test(srcMih), "a reel screen that is no longer in the document is not \"open\": the screen saver is never blocked by a stale flag");
var srcSav = read("screensaver.js");
var startBody = srcSav.slice(srcSav.indexOf("function start(opts)"), srcSav.indexOf("function stop()"));
assert.ok(/APL\.talawat\.closeReels/.test(startBody), "any screen saver, the mihrab included, closes the reels the moment it starts");
var cssSaver = read("../css/launcher.css");
var zSaver = parseInt((cssSaver.match(/\.saver \{[\s\S]{0,600}?z-index:\s*(\d+)/) || [])[1], 10);
assert.ok(zSaver > 9000, "the screen saver stands over every page (z-index " + zSaver + ", a page is 9000)");
assert.ok(zSaver < 2147483000, "and under the adhan screen, which must still show over it");
var cssCustom = read("../css/custom.css");
assert.ok(/body\.screensaver-active \.tlw-reel/.test(cssCustom) && /body\.mihrab-active \.tlw-reel/.test(cssCustom) && /display: none !important/.test(cssCustom), "a reel layer left anywhere is hidden while the screen saver or the mihrab is up");

/* ---------- a Majlis track has no timing, so it never shows a verse ---------- */
var srcM2 = read("talawat.js");
var runBody = srcM2.slice(srcM2.indexOf("function reelRun(a, who)"), srcM2.indexOf("function reelPaintWork"));
assert.ok(/if \(a\.majlis[\s\S]{0,60}?REEL\.mode = "vinyl"/.test(runBody), "a Majlis recording goes to the record screen, never to a verse");
assert.ok(/if \(a\.majlis[\s\S]{0,600}?reelVinyl\(a, who\)[\s\S]{0,120}?return;/.test(runBody), "and it returns before the text path can run");
assert.ok(runBody.indexOf("if (a.majlis") < runBody.indexOf("reelPaint(T("), "the guard comes before the first verse is painted");
var MJ2 = MJ.reciters;
var noTiming = 0, withTiming = 0;
MJ2.forEach(function (r) { (r.tracks || []).forEach(function (t) {
    if (t.timings || t.segments || t.ayahTimes || t.times) withTiming++; else noTiming++;
}); });
assert.strictEqual(withTiming, 0, "no track in the package carries ayah timings, so none may show a verse");
assert.ok(noTiming > 14000, "every one of the " + noTiming + " Majlis recordings is in the record mode");

/* ---------- the Majlis guard sits on the one road every reel takes ---------- */
var srcPaths = read("talawat.js");
var callers = (srcPaths.match(/openReelFor\(/g) || []).length;
assert.ok(callers <= 4 && callers >= 2, "every reel is opened through openReelFor, from the list row and the long press (" + callers + ")");
assert.strictEqual((srcPaths.match(/reelRun\(/g) || []).length, 2, "reelRun is reached from openReelFor only");
assert.ok(/if \(a\.majlis \|\| \/\^majlis-\//.test(srcPaths), "the guard also recognises a Majlis recording by its id, so a copy that lost the flag still never shows a verse");
assert.ok(/row\.__reel = function \(\) \{ openReelFor\(a, who \|\| null\); \}/.test(srcPaths), "the list row, the search result and the author list all go through the same opener");
assert.ok(!/reelExact\(1\);[\s\S]{0,40}?function reelRun/.test(srcPaths), "no path reaches a verse before the guard");

/* ---------- the controls: thin circles, a drawn shape, and they leave ---------- */
var srcCtl = read("talawat.js");
assert.ok(/border-radius:50%/.test(srcCtl) && /border:2px solid rgba\(255,211,107,\.40\)/.test(srcCtl), "the buttons are thin gold circles, not boxes");
assert.ok(/<svg viewBox="0 0 24 24"/.test(srcCtl) && /<rect x="7\.2"/.test(srcCtl) && /M9 5\.6 18\.4 12 9 18\.4Z/.test(srcCtl), "the state is drawn: two bars while it plays, one triangle while it is stopped");
assert.ok(!/tlw-reel__p10/.test(srcCtl) && !/u21BA|u21BB/.test(srcCtl), "no digit and no arrow character on the buttons any more");
assert.ok(/r\.pstate\.innerHTML = \(audio && !audio\.paused\) \? SVG_PAUSE : SVG_PLAY/.test(srcCtl), "the shape follows the sound itself");
assert.ok(/\}, 3000\);/.test(srcCtl) && /q\.playerEl\.style\.opacity = "0"/.test(srcCtl), "the controls leave the picture three seconds after the last press");
assert.ok(/function reelCtlShow\(\)/.test(srcCtl) && /reelCtlShow\(\);\s*\n\s*if \(c === K\.LEFT\)/.test(srcCtl), "any key brings them back");
assert.ok(/transition:opacity \.35s ease/.test(srcCtl), "they fade rather than blink");

/* ---------- ابتهالات وتواشح: a section of its own, with no verse on any of it ---------- */
var IBT = JSON.parse(fs.readFileSync(path.join(app, "js", "ibtihalat-data.js"), "utf8").replace(/^[\s\S]*?window\.APL_IBTIHALAT = /, "").replace(/;\s*$/, ""));
var ibtTracks = 0, badUrl = 0;
IBT.reciters.forEach(function (r) {
    ibtTracks += r.tracks.length;
    r.tracks.forEach(function (t) { if (!/^https:\/\/archive\.org\/download\//.test(t.u)) badUrl++; });
});
assert.strictEqual(badUrl, 0, "every supplication link streams from archive.org");
assert.strictEqual(IBT.reciters.length, 28, "the munshids are all there (" + IBT.reciters.length + ")");
assert.strictEqual(ibtTracks, 210, "the recordings left after the exclusions (" + ibtTracks + ")");
var names = IBT.reciters.map(function (r) { return r.name; });
assert.deepStrictEqual(names.slice().sort(function (a, b) { return a.localeCompare(b, "ar"); }), names, "the munshids are in alphabetical order");
IBT.reciters.forEach(function (r) {
    var ds = r.tracks.map(function (t) { return t.d; });
    assert.deepStrictEqual(ds.slice().sort(function (a, b) { return b - a; }), ds, r.name + ": his recordings are ordered longest first, always the same way");
    r.tracks.forEach(function (t) {
        assert.ok(t.t && t.t === t.t.replace(/\s+/g, " ").trim(), r.name + ": no doubled spaces and no stray ends in a title");
        assert.ok(!/\.mp3$/i.test(t.t), r.name + ": no file extension left in a title");
        assert.ok(t.t.trim().slice(-r.name.length) !== r.name, r.name + ": his own name is not repeated at the end of a title");
    });
});
var srcIbt = read("talawat.js");
assert.ok(/\{ id: "munshids", ar: "ابتهالات وتواشح"/.test(srcIbt), "the section has its own tab, so its kind is clear at a glance");
assert.ok(/function openMunshid\(r\) \{[\s\S]{0,400}?majlis: 1/.test(srcIbt), "every supplication opens with the Majlis flag, so it can never take the verse path");
assert.ok(!/drawReciters[\s\S]{0,200}ibtList/.test(srcIbt), "the munshids are not mixed into the reciters' grid");
assert.ok(/archive\.org/.test(srcIbt) && /minshawihighcouncil\.com/.test(srcIbt) && /tilawah\.net/.test(srcIbt), "one source line names all three sources");

/* a munshid who already has a supplication section keeps one list, not two */
var srcMerge = read("talawat.js");
assert.ok(/function ibtWithMajlis\(name, list\)/.test(srcMerge) && /majlisKind\(sec\.name\) !== "ibtihal"/.test(srcMerge), "his Majlis supplications join his archive.org recordings in one list");
assert.ok(/if \(\(k && seen\[k\]\) \|\| \(kt && seenT\[kt\]\)\) return;/.test(srcMerge), "and the same recording is not listed twice");
assert.ok(!/sections\.push/.test(srcMerge.slice(srcMerge.indexOf("function ibtWithMajlis"), srcMerge.indexOf("function openMunshid"))), "no new section is made for a munshid who already has one");

/* the sources are named in About, one row each, and OK opens them */
var srcAbout = read("talawat.js");
var aboutBody = srcAbout.slice(srcAbout.indexOf("function drawAbout()"), srcAbout.indexOf("function qrCell("));
["https://tilawah.net", "https://minshawihighcouncil.com", "https://archive.org"].forEach(function (u) {
    assert.ok(aboutBody.indexOf(u) >= 0, "About names " + u);
});
assert.ok(/srcBox\.appendChild\(el\("div", "tlw-src__h"/.test(aboutBody), "the three sit under one heading, المصادر");
assert.ok(/APL\.openUrl\(x\[1\]\)/.test(aboutBody) && /row\.__run = run/.test(aboutBody), "each row opens its link from the remote");
assert.strictEqual((aboutBody.match(/المصادر:/g) || []).length, 1, "one source line covers all three, never two");
assert.ok((aboutBody.match(/tlw-src__h/g) || []).length === 1, "one sources block, not two");

/* ---------- ten seconds means ten seconds, in Arabic and in English ---------- */
assert.strictEqual(P.__nudge(10, 100, 300, "vinyl"), 110, "forward adds ten");
assert.strictEqual(P.__nudge(-10, 100, 300, "vinyl"), 90, "back takes ten away");
assert.strictEqual(P.__nudge(-10, 4, 300, "vinyl"), 0, "back at the start stops at zero, it does not go under");
assert.strictEqual(P.__nudge(10, 299, 300, "vinyl"), 299.7, "forward at the end stops just before the end");
assert.strictEqual(P.__nudge(10, 100, 300, "exact"), 110, "the same on a synced recitation");
assert.strictEqual(P.__nudge(-10, 100, 300, "exact"), 90, "the same the other way on a synced recitation");
var srcKey = read("talawat.js");
var pageKey = srcKey.slice(srcKey.indexOf("function onKey(e)"), srcKey.indexOf("function onKeyUp"));
assert.ok(/if \(c === K\.LEFT\) \{ reelNudge\(-10\); return; \}/.test(pageKey) && /if \(c === K\.RIGHT\) \{ reelNudge\(10\); return; \}/.test(pageKey), "the page's own handler keeps left as back and right as forward, with no RTL flip");
assert.ok(!/reelNudge\(step \* 10\)/.test(srcKey), "the flipped step is gone from the reel path");
assert.ok(/tlw-reel__prow\{[^}]*direction:ltr/.test(srcKey), "the three buttons are laid out left to right in both languages: back on the left, forward on the right");
assert.ok(/<span class="tlw-reel__pbtn">'.replace/.test("") || /var back = el\("span", "tlw-reel__pbtn", SVG_BACK\)/.test(srcKey), "the left button is the one that goes back");

/* ---------- one of each: no duplicated function, and no duplicated listener ---------- */
var srcDup = read("talawat.js");
/* a global listener is the dangerous kind: the same handler on the document twice answers one press twice */
var listeners = (srcDup.match(/document\.addEventListener\("([a-z]+)",\s*([A-Za-z_$][\w$]*)/g) || []);
var seenL = {};
listeners.forEach(function (l) {
    var key = l.replace(/\s+/g, "");
    assert.ok(!seenL[key], "the same listener is registered on the document twice: " + key);
    seenL[key] = 1;
});
var keydowns = (srcDup.match(/document\.addEventListener\("keydown"/g) || []).length;
assert.strictEqual(keydowns, 1, "one keydown listener on the document, not two (" + keydowns + ")");
var defs = (srcDup.match(/function ([A-Za-z_$][\w$]*)\s*\(/g) || []).map(function (x) { return x.slice(9).replace(/\s*\($/, ""); });
var seenD = {};
defs.forEach(function (n) { if (n === "fin" || n === "finish") return;   /* the little settle() helpers inside two loaders */
    assert.ok(!seenD[n], "the same function is defined twice: " + n); seenD[n] = 1; });

/* nothing is lost in the split: every recording is there, all mp3, none a playlist */
var allTracks = 0, notMp3 = 0, playlist = 0;
MJ.reciters.forEach(function (r) { (r.tracks || []).forEach(function (t) {
    allTracks++;
    if (!/^https:\/\/media\.minshawihighcouncil\.com\/.*\.mp3$/i.test(t.u)) notMp3++;
    if (/\.m3u8/i.test(t.u)) playlist++;
}); });
assert.strictEqual(allTracks, 14708, "every recording of the source is in the split files (" + allTracks + ")");
assert.strictEqual(notMp3, 0, "and every one of them is a plain mp3");
assert.strictEqual(playlist, 0, "no playlist among them");
MJ.reciters.forEach(function (r) {
    var sum = r.sections.reduce(function (a, x) { return a + x.n; }, 0);
    assert.strictEqual(sum, r.tracks.length, r.name + ": his sections still add up to his recordings");
});
