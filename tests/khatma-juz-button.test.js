/* node tests/khatma-juz-button.test.js - "I read a whole juz" must add 20 pages (review 6/24).
   The button counted from the current page to the start of the next juz, which is 20 only on a juz's
   first page: from page 30 it added 12, from 41 it added 1, so the progress and the streak were
   under-counted, and a wrong press on a juz's first page added 20 pages nobody read. */
"use strict";
var fs = require("fs"), assert = require("assert"), src = fs.readFileSync(__dirname + "/../app/js/khatma.js", "utf8");
var PAGES = 604;
var JUZ = JSON.parse(/\n    var JUZ = (\[[^\]]+\])/.exec(src)[1]);
function juzOf(p) { var j = 1; for (var i = 0; i < JUZ.length; i++) if (p >= JUZ[i]) j = i + 1; return j; }
/* the button's own body, taken from the source so the test runs what ships */
var body = /\{ label: "قرأت جزء كامل", run: function \(\) \{([\s\S]*?)\n            \} \}/.exec(src);
assert.ok(body, "the juz button is in khatma.js");
function runAt(page) {
    var log = { added: 0, target: null, completed: false };
    var f = new Function("S", "juzOf", "JUZ", "PAGES", "addRead", "goTo", "readPage", "save", "panel",
        body[1].replace(/\/\*[\s\S]*?\*\//g, ""));
    /* readPage(skipCount): the button counts the pages itself, so the closing call adds nothing */
    f({ page: page }, juzOf, JUZ, PAGES,
        function (n) { log.added += n; },
        function (p) { log.target = p; },
        function (skip) { log.completed = true; if (!skip) log.added += 1; },
        function () {}, function () {});
    return log;
}
/* a complete juz is 20 pages from anywhere inside it, and the jump is to the next juz's first page */
[1, 22, 30, 41, 45, 100, 200, 500].forEach(function (page) {
    var r = runAt(page);
    assert.strictEqual(r.added, 20, "page " + page + " must add 20 pages, added " + r.added);
    assert.strictEqual(r.target, JUZ[juzOf(page)], "page " + page + " must move to the next juz's first page");
});
console.log("ok   20 pages from any page inside the juz, then the next juz starts");
/* the cases the review named, checked by hand */
assert.strictEqual(runAt(30).target, 42, "page 30 (juz 2) moves to 42");
assert.strictEqual(runAt(41).target, 42, "page 41 (still juz 2) moves to 42");
assert.strictEqual(runAt(45).target, 62, "page 45 (juz 3) moves to 62");
assert.strictEqual(runAt(30).added, 20, "and it is 20 pages, not the 12 the old count gave");
assert.strictEqual(runAt(41).added, 20, "and 20, not the 1 the old count gave");
console.log("ok   the three cases from the review");
/* the last juz closes the khatma and never counts past the last page */
var lastJuz = runAt(582);
assert.strictEqual(lastJuz.completed, true, "the last juz finishes the khatma");
assert.strictEqual(lastJuz.added, 23, "the last juz is 23 pages (582-604), got " + lastJuz.added);
var nearEnd = runAt(600);
assert.strictEqual(nearEnd.added, 5, "from page 600 it counts the 5 pages left, got " + nearEnd.added);
var veryEnd = runAt(604);
assert.strictEqual(veryEnd.added, 1, "the last page counts itself, got " + veryEnd.added);
assert.strictEqual(veryEnd.completed, true, "and closes the khatma");
console.log("ok   the last juz counts only what is left and closes the khatma");
