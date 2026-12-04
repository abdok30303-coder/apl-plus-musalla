/* v8.9.108 (review 1): the khatma keeps its pages on the city's day, the same day as the prayer times, the qada
   counter, the tracker and the adhkar store. On a TV set to another zone "pages today", the streak and the Friday
   reminder for Al-Kahf could all land a day off. */
var fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "khatma.js"), "utf8");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }
function p2(n) { return (n < 10 ? "0" : "") + n; }
function key(d) { return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }

function boot(rec, cityDay) {
    var store = {}; store["apl.khatma"] = JSON.stringify(rec);
    var win = { localStorage: { getItem: function (k) { return k in store ? store[k] : null; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; } },
        setTimeout: function () {}, setInterval: function () {}, document: { createElement: function () { return {}; }, body: { appendChild: function () {} } },
        APL: { Nav: function () {}, digits: function (x) { return String(x); }, enx: function (x) { return x; }, toast: function () {}, KEY: {},
            pushNav: function () {}, popNav: function () {}, today: cityDay === undefined ? undefined : function () { return cityDay; } } };
    win.window = win;
    vm.runInNewContext(src, { window: win, document: win.document, setTimeout: win.setTimeout, setInterval: win.setInterval,
        Date: Date, Math: Math, Object: Object, JSON: JSON, String: String, parseInt: parseInt, isFinite: isFinite, console: console });
    return win.APL.khatma;
}

/* the city is three days ahead of the device in this run: 2026-12-10 */
var city = "2026-12-10";
var log = {}; log[city] = 4; log["2026-12-09"] = 3; log["2026-12-08"] = 2;
var k = boot({ page: 20, plan: 4, log: log, start: "2026-12-01", done: 0, kahf: {} }, city);
ok(k.today() === 4, "today's pages are read on the city's day (got " + k.today() + ")");
ok(k.streak() === 3, "the streak walks back from the city's day (got " + k.streak() + ")");
ok(k.daysSinceStart() === 10, "days since the start count on the city's day (got " + k.daysSinceStart() + ")");

/* a new page is logged on the city's day, not on the device's */
k.addRead(2);
ok(k.state().log[city] === 6, "a page read now is filed under the city's day (" + JSON.stringify(k.state().log) + ")");

/* the device day would have been empty: the fallback still works when there is no city day */
var k2 = boot({ page: 20, plan: 4, log: {}, start: "2026-12-01", done: 0, kahf: {} }, undefined);
var dev = key(new Date());
k2.addRead(1);
ok(k2.state().log[dev] === 1, "without a city day it falls back to the device's day (" + dev + ")");

/* Friday (Al-Kahf) follows the city's day too */
function fridayIn(dayIso) { return new Date(dayIso + "T12:00:00").getDay() === 5; }
var friday = "2026-12-11";   /* a Friday */
ok(fridayIn(friday), "the test picked a real Friday");
var kf = boot({ page: 20, plan: 4, log: {}, start: "2026-12-01", done: 0, kahf: {} }, friday);
ok(kf.isFriday() === true, "isFriday() answers for the city's day");
var kt = boot({ page: 20, plan: 4, log: {}, start: "2026-12-01", done: 0, kahf: {} }, "2026-12-10");
ok(kt.isFriday() === false, "and a Thursday is not a Friday");
/* v8.9.108 (review 1): the panel explains a plan change instead of letting the number jump unexplained */
var kp = boot({ page: 60, plan: 2, log: {}, start: "2026-11-20", done: 0, kahf: {}, planAt: "2026-12-10", dueAt: 40 }, city);
kp.setPlan(21);
var txt = kp._panelText();
ok(/المعدّل الحالي/.test(txt), "the panel says the rate has been changed (" + JSON.stringify(txt.split("\n").slice(0, 4)) + ")");
ok(/ساري من النهاردة/.test(txt), "and that the new rate counts from today");
var kq = boot({ page: 60, plan: 21, log: {}, start: "2026-11-20", done: 0, kahf: {}, planAt: "2026-12-07", dueAt: 40 }, city);
ok(/ساري من 7\/12/.test(kq._panelText()), "an older change names its day (" + kq._panelText().split("\n")[3] + ")");
ok(!/المعدّل الحالي/.test(boot({ page: 60, plan: 4, log: {}, start: "2026-11-20", done: 0, kahf: {} }, city)._panelText()), "a khatma that never changed its plan says nothing about it");
/* v8.9.108 (review 1): a new khatma starts clean - the due figure frozen by an old plan change is not carried over */
var kr = boot({ page: 600, plan: 4, log: {}, start: "2026-11-20", done: 2, kahf: {}, planAt: "2026-12-01", dueAt: 300 }, city);
ok(kr.behind() > 0, "an old khatma with a frozen due is behind (" + kr.behind() + ")");
kr._restart();
ok(kr.state().page === 1 && kr.state().start === city, "a new khatma starts on page one today");
ok(!kr.state().planAt && kr.state().dueAt === null, "and the old frozen due is gone (" + JSON.stringify([kr.state().planAt, kr.state().dueAt]) + ")");
/* on day one "behind" is just today's own quota, never a debt carried from the old khatma */
ok(kr.behind() === 4, "a fresh khatma is behind by today's quota only, not by the old one (" + kr.behind() + ")");
ok(kr._panelText().indexOf("المعدّل الحالي") < 0, "and the panel does not mention a rate change that no longer applies");
console.log(fails ? ("FAILED " + fails) : "PASS: the khatma counts its pages, its streak and its Friday on the city\'s day");
process.exit(fails ? 1 : 0);
