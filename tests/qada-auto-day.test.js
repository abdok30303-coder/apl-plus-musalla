/* v8.9.108 (review 1): the tracker keeps its days on the city's day (APL.today); the automatic adding of missed
   prayers counted with the device's date. On a TV whose zone is not the chosen city's that adds prayers for a day
   that has not ended, or skips one. Both now count on the same day. */
var fs = require("fs"), vm = require("vm");
var src = fs.readFileSync(__dirname + "/../app/js/qada.js", "utf8");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }
function noop() {}

function boot(cityDay, trackDays) {
    var store = {};
    function node() { return { style: {}, className: "", innerHTML: "", setAttribute: noop, appendChild: noop, removeChild: noop,
        querySelector: function () { return null; }, querySelectorAll: function () { return []; }, addEventListener: noop,
        classList: { add: noop, remove: noop, contains: function () { return false; } }, getBoundingClientRect: function () { return { left: 0, top: 0, width: 0, height: 0 }; } }; }
    var APL = { lang: "ar", today: function () { return cityDay; }, toast: noop, digits: function (x) { return String(x); },
        t: function (x) { return x; }, lazyLoad: noop, pushNav: noop, popNav: noop, addHotkey: noop, topNav: function () { return null; },
        trackStore: { load: function () { return { days: trackDays }; } },
        prayer: { list: function () { return []; } }, sys: { pref: function () { return null; }, setPref: noop } };
    var doc = { createElement: function () { return node(); }, body: { appendChild: noop }, addEventListener: noop, removeEventListener: noop,
        querySelector: function () { return null; }, querySelectorAll: function () { return []; }, documentElement: { classList: { add: noop, remove: noop } } };
    var win = { APL: APL, localStorage: { getItem: function (k) { return k in store ? store[k] : null; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; } },
        document: doc, setTimeout: noop, setInterval: noop, clearTimeout: noop, clearInterval: noop, Date: Date, Math: Math, JSON: JSON,
        String: String, Number: Number, Object: Object, Array: Array, parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN,
        console: console, RegExp: RegExp, Error: Error, Intl: Intl };
    win.window = win;
    vm.runInNewContext(src, { window: win, document: doc, setTimeout: noop, setInterval: noop, clearTimeout: noop, clearInterval: noop,
        Date: Date, Math: Math, JSON: JSON, String: String, Number: Number, Object: Object, Array: Array, parseInt: parseInt,
        parseFloat: parseFloat, isNaN: isNaN, console: console, RegExp: RegExp, Error: Error, Intl: Intl });
    return { store: store, q: APL.qada };
}

/* the city is three days ahead of the device clock in this run */
var city = "2026-12-10";
var w = boot(city, {});
ok(typeof w.q._autoRun === "function", "the automatic adding is exposed for testing");
ok(w.q._autoGet().on === false, "automatic adding starts off");
ok(w.q._todayIso() === city, "the counter counts on the city's day (" + w.q._todayIso() + ")");

/* turning it on starts from the city's yesterday, not the device's */
w.q._autoToggle();
var a = w.q._autoGet();
ok(a.on === true && a.upto === "2026-12-09", "switching it on starts from the city's yesterday (got " + a.upto + ")");

/* the run adds only the days that have really ended, and takes them from the tracker's own keys */
var days = {};
days["2026-12-08"] = {}; days["2026-12-09"] = {}; days["2026-12-10"] = {}; days["2026-12-11"] = {};
var w2 = boot(city, days);
w2.store["apl.qada.auto"] = JSON.stringify({ on: true, upto: "2026-12-07" });
w2.store["apl.qada.state"] = JSON.stringify({ rem: [0, 0, 0, 0, 0], tot: 0, per: 5, start: "2026-11-01", hist: [] });
var added = w2.q._autoRun();
ok(added === 10, "two finished days, five prayers each (got " + added + ")");
var q = JSON.parse(w2.store["apl.qada.state"]);
ok(q.rem.join(",") === "2,2,2,2,2", "each prayer's count went up by two (got " + q.rem.join(",") + ")");
ok(w2.q._autoGet().upto === "2026-12-09", "and the mark stops at the city's yesterday (" + w2.q._autoGet().upto + ")");

/* a ticked prayer is not added, and nothing is added twice */
var days2 = { "2026-12-08": { 0: { done: true }, 1: { done: true } }, "2026-12-09": {} };
var w3 = boot(city, days2);
w3.store["apl.qada.auto"] = JSON.stringify({ on: true, upto: "2026-12-07" });
w3.store["apl.qada.state"] = JSON.stringify({ rem: [0, 0, 0, 0, 0], tot: 0, per: 5, start: "2026-11-01", hist: [] });
var first = w3.q._autoRun();
ok(first === 8, "a ticked prayer is not counted as missed (got " + first + ")");
ok(w3.q._autoRun() === 0, "a second run adds nothing");

console.log(fails ? ("FAILED " + fails) : "PASS: qada automatic adding counts on the city's day, once");
process.exit(fails ? 1 : 0);
