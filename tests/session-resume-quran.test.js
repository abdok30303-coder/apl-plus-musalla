/* v8.9.108 (review 1): the Quran reader is remembered like the other pages, and the mark follows the reader's
   real state (diagnostics().opened), not a flag the module keeps privately. */
var fs = require("fs"), vm = require("vm");
var src = fs.readFileSync(__dirname + "/../app/js/session-resume.js", "utf8");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }

function world(opened) {
    var store = {}, timers = [];
    var quran = { opened: false, open: function () { this.opened = true; opened.push("quran"); }, close: function () { this.opened = false; },
        diagnostics: function () { return { opened: this.opened }; } };
    var APL = { quran: quran, prayerPage: { isOpen: function () { return false; }, open: function () {}, close: function () {}, toggle: function () {} } };
    var doc = { readyState: "complete", addEventListener: function () {} };
    var g = { APL: APL, localStorage: { getItem: function (k) { return k in store ? store[k] : null; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; } },
        document: doc, setTimeout: function (f) { timers.push(f); } };
    g.window = g;
    vm.runInNewContext(src, { window: g, document: doc, setTimeout: g.setTimeout, Date: Date, JSON: JSON, Object: Object, Array: Array, String: String, console: console });
    return { store: store, quran: quran, APL: APL, flush: function () { for (var i = 0; i < 10 && timers.length; i++) { var b = timers.splice(0); b.forEach(function (f) { try { f(); } catch (e) {} }); } } };
}

/* 1. opening the reader leaves a mark, closing it clears the mark */
var w = world([]); w.flush();
w.quran.open();
var m = JSON.parse(w.store["apl.session.resume"] || "null");
ok(m && m.id === "quran", "opening the reader marks it (" + JSON.stringify(m) + ")");
w.quran.close();
ok(!w.store["apl.session.resume"], "closing the reader clears the mark");

/* 2. another page open while the reader is closed does not inherit the reader's mark */
var w2 = world([]); w2.flush();
w2.APL.prayerPage.isOpen = function () { return true; };
w2.APL.prayerPage.open();
var m2 = JSON.parse(w2.store["apl.session.resume"] || "null");
ok(m2 && m2.id === "prayer", "the prayer page keeps its own mark (" + JSON.stringify(m2) + ")");

/* 3. a reader mark reopens the reader, not the Home screen */
var opened = [];
var w3 = world(opened);
w3.store["apl.session.resume"] = JSON.stringify({ id: "quran", t: Date.now() - 60 * 1000 });
w3.flush();
ok(opened.length === 1 && opened[0] === "quran", "a fresh reader mark reopens the reader (" + JSON.stringify(opened) + ")");

/* 4. a stale reader mark is still ignored */
var opened4 = [];
var w4 = world(opened4);
w4.store["apl.session.resume"] = JSON.stringify({ id: "quran", t: Date.now() - 8 * 3600 * 1000 });
w4.flush();
ok(opened4.length === 0, "a reader mark from eight hours ago is ignored");

/* 5. the reader mark is cleared before the opener runs, so a crash in the reader cannot loop the boot */
var opened5 = [];
var w5 = world(opened5);
w5.store["apl.session.resume"] = JSON.stringify({ id: "quran", t: Date.now() - 1000 });
w5.flush();
ok(!w5.store["apl.session.resume"], "the mark is removed before the reader opens");
console.log(fails ? ("FAILED " + fails) : "PASS: the Quran reader resumes like the other pages, on its own page");
process.exit(fails ? 1 : 0);
