/* v8.9.108 (review 1): a resume mark older than six hours must not reopen a page by itself. */
var fs = require("fs"), vm = require("vm");
var src = fs.readFileSync(__dirname + "/../app/js/session-resume.js", "utf8");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }

function boot(mark, opened) {
    var store = {};
    if (mark) store["apl.session.resume"] = JSON.stringify(mark);
    var timers = [];
    var APL = { prayerPage: { isOpen: function () { return false; }, open: function () { opened.push("prayer"); }, close: function () {}, toggle: function () {} } };
    var doc = { readyState: "complete", addEventListener: function () {} };
    var g = { APL: APL, localStorage: { getItem: function (k) { return k in store ? store[k] : null; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; } },
        document: doc, setTimeout: function (f, ms) { timers.push(f); } };
    g.window = g;
    vm.runInNewContext(src, { window: g, document: doc, setTimeout: g.setTimeout, Date: Date, JSON: JSON, Object: Object, Array: Array, String: String, console: console });
    for (var guard = 0; guard < 10 && timers.length; guard++) { var batch = timers.splice(0); batch.forEach(function (f) { try { f(); } catch (e) {} }); }
    return { store: store, timers: timers };
}
var opened = [];
boot({ id: "prayer", t: Date.now() - 7 * 24 * 3600 * 1000 }, opened);
ok(opened.length === 0, "a mark from last week does not reopen the page");
var o2 = [];
boot({ id: "prayer", t: Date.now() - 60 * 1000 }, o2);
ok(o2.length === 1, "a mark from a minute ago still reopens the page");
var o3 = [];
boot({ id: "prayer", t: Date.now() + 3600 * 1000 }, o3);
ok(o3.length === 0, "a mark stamped in the future (clock changed) is ignored, not trusted");
var o4 = [];
boot({ id: "prayer" }, o4);
ok(o4.length === 0, "a mark with no time at all is ignored");
ok(/MAX_AGE = 6 \* 3600 \* 1000/.test(src), "the window is six hours");
console.log(fails ? ("FAILED " + fails) : "PASS: a stale session mark never reopens a page");
process.exit(fails ? 1 : 0);
