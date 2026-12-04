/* v8.9.108 (audit A13): a day that passed without reading must show as "behind", and the panel must
   say what today needs to be back on the plan. */
var fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "khatma.js"), "utf8");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }
function p2(n) { return (n < 10 ? "0" : "") + n; }
function key(d) { return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
function daysAgo(n) { var d = new Date(); d.setDate(d.getDate() - n); return key(d); }

function boot(rec) {
    var store = {};
    store["apl.khatma"] = JSON.stringify(rec);
    var win = {
        localStorage: { getItem: function (k) { return k in store ? store[k] : null; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; } },
        setTimeout: function () {}, setInterval: function () {}, document: { createElement: function () { return {}; }, body: { appendChild: function () {} } },
        APL: { Nav: function () {}, digits: function (x) { return String(x); }, enx: function (x) { return x; }, toast: function () {}, KEY: {}, pushNav: function () {}, popNav: function () {} }
    };
    win.window = win;
    vm.runInNewContext(src, { window: win, document: win.document, setTimeout: win.setTimeout, setInterval: win.setInterval, Date: Date, Math: Math, Object: Object, JSON: JSON, String: String, parseInt: parseInt, isFinite: isFinite, console: console });
    return win.APL.khatma;
}

/* ten days in, plan 21 a day, only 30 pages logged: the plan wanted 210 */
var log = {};
log[daysAgo(9)] = 20; log[daysAgo(5)] = 10;
var k = boot({ page: 31, plan: 21, log: log, start: daysAgo(9), done: 0, kahf: {} });
ok(k.daysSinceStart() === 10, "ten days since the khatma started (got " + k.daysSinceStart() + ")");
ok(k.readSinceStart() === 30, "thirty pages are in the log (got " + k.readSinceStart() + ")");
ok(k.behind() === 180, "so the reader is 180 pages behind (got " + k.behind() + ")");
ok(k.catchUpNeed() === 201, "and today would have to be 201 pages to be back on the plan (got " + k.catchUpNeed() + ")");

/* on time: every day logged exactly the plan */
var onTime = {}; for (var i = 0; i < 10; i++) onTime[daysAgo(i)] = 21;
var k2 = boot({ page: 211, plan: 21, log: onTime, start: daysAgo(9), done: 0, kahf: {} });
ok(k2.behind() === 0, "a reader who kept the plan is not behind (got " + k2.behind() + ")");
ok(k2.catchUpNeed() === 21, "and today is just the plan (got " + k2.catchUpNeed() + ")");

/* ahead of the plan never reads as negative */
var ahead = {}; ahead[daysAgo(9)] = 300;   /* more than the ten days asked for */
var k3 = boot({ page: 301, plan: 21, log: ahead, start: daysAgo(9), done: 0, kahf: {} });
ok(k3.behind() === 0, "reading ahead is never a negative debt (got " + k3.behind() + ")");

/* near the end the catch-up need never passes the pages that are left */
var k4 = boot({ page: 600, plan: 21, log: {}, start: daysAgo(30), done: 0, kahf: {} });
ok(k4.catchUpNeed() === 5, "with five pages left it never asks for more than five (got " + k4.catchUpNeed() + ")");

/* a damaged start date must not crash or invent a huge number */
var k5 = boot({ page: 10, plan: 21, log: {}, start: "غريب", done: 0, kahf: {} });
ok(k5.daysSinceStart() >= 1 && isFinite(k5.daysSinceStart()), "a damaged start date still gives a sane day count (got " + k5.daysSinceStart() + ")");
ok(k5.behind() >= 0 && isFinite(k5.behind()), "and a finite behind (got " + k5.behind() + ")");

/* v8.9.108 (review 1): changing the plan must not re-count the days that already passed at the old rate */
var logA = {}; for (var j = 0; j < 10; j++) logA[daysAgo(j)] = 1;   /* ten days at one page a day */
var k6 = boot({ page: 11, plan: 2, log: logA, start: daysAgo(9), done: 0, kahf: {} });
var before = k6.behind();
ok(before === 10, "ten days at 2 a day minus 10 read = 10 behind (got " + before + ")");
k6.setPlan(21);   /* the reader jumps to the 21-a-day plan today */
var after = k6.behind();
ok(after === 10, "raising the plan today does not invent a debt for the past days (got " + after + ")");
ok(k6.state().dueAt === 20 && !!k6.state().planAt, "the due figure is frozen at the change (got " + k6.state().dueAt + ")");
ok(k6.catchUpNeed() === 31, "today just carries the plan plus the 10 owed (got " + k6.catchUpNeed() + ")");
k6.setPlan(21);
ok(k6.state().dueAt === 20, "setting the same plan again does not re-freeze (got " + k6.state().dueAt + ")");
var k7 = boot({ page: 11, plan: 21, log: logA, start: daysAgo(9), done: 0, kahf: {} });
ok(k7.behind() === 200, "a plan set before the khatma started still counts from day one (got " + k7.behind() + ")");

console.log(fails ? ("FAILED " + fails) : "PASS: khatma behind/catch-up");
process.exit(fails ? 1 : 0);
