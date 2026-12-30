/* v8.9.108 (A7/B1): how a prayer that has passed is marked on the row that is really on screen.
   Claude-2 was right that prayer-page.js:95 timesStrip() has no caller anywhere, so the old mark was dead
   code. The live row is the widget built by prayer.js widgetHtmlIn(). The account owner then decided the
   widget needs no tick at all: the column already dims and the icon already carries the state, so this
   test pins that shape: past columns get is-past, no tick glyph is emitted, and the dim rule stays. */
var fs = require("fs"), vm = require("vm");
var src = fs.readFileSync(__dirname + "/../app/js/prayer.js", "utf8");
var page = fs.readFileSync(__dirname + "/../app/js/prayer-page.js", "utf8");
var css = fs.readFileSync(__dirname + "/../app/css/custom.css", "utf8");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }

/* The launcher works in Cairo time (prayer.js todayKey() = iso(cairoParts())), not in the runner's time zone,
   so the seeded day and the fixed clock are both Cairo's. Under a UTC runner the old version seeded the local
   day while the app asked for Cairo's next day, and the test failed on every CI run. */
var cairoParts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
var cp = cairoParts.split("-"), y = cp[0], mm = cp[1], dd = cp[2];
/* the Cairo offset on that day, read back from the same formatter at noon */
var noonUtc = Date.UTC(+y, +mm - 1, +dd, 12, 0, 0);
var cairoNoonHour = +new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", hour12: false }).format(new Date(noonUtc));
var cairoOffsetMs = (cairoNoonHour - 12) * 3600000;   /* Cairo is UTC+that many hours */
var FIXED = Date.UTC(+y, +mm - 1, +dd, 23, 59, 0, 0) - cairoOffsetMs;   /* 23:59 in Cairo, same Cairo day */
var RealDate = Date;
function FixedDate() {
    if (!arguments.length) return new RealDate(FIXED);
    var a = Array.prototype.slice.call(arguments);
    return new (Function.prototype.bind.apply(RealDate, [null].concat(a)))();
}
FixedDate.prototype = RealDate.prototype;
FixedDate.now = function () { return FIXED; };
FixedDate.parse = RealDate.parse; FixedDate.UTC = RealDate.UTC;
var iso = y + "-" + mm + "-" + dd;
var times = { fajr: "00:01", sunrise: "00:02", dhuhr: "00:03", asr: "00:04", maghrib: "00:05", isha: "00:06" };  /* all in the past today */
var store = {};
var days = {}; days[iso] = times;
store["apl.prayer." + y + "-" + mm] = JSON.stringify({ days: days });

var APL = {
    lang: "ar", t: function (x) { return x; }, digits: function (x) { return String(x); }, enx: function (x) { return x; },
    toast: function () {}, timers: { every: function () {}, clear: function () {} }, homeStatus: { set: function () {} },
    sys: { pref: function () { return null; }, onPref: function () {}, setPref: function () {} },
    prayerAlert: { play: function () {} }, bgAudio: null, islamic: null, ramadan: null, pushNav: function () {}, popNav: function () {}
};
var doc = { createElement: function () { return { style: {}, setAttribute: function () {}, appendChild: function () {}, classList: { contains: function () { return false; }, add: function () {}, remove: function () {} } }; },
    body: { appendChild: function () {}, classList: { add: function () {}, remove: function () {} } },
    addEventListener: function () {}, removeEventListener: function () {}, querySelector: function () { return null; },
    querySelectorAll: function () { return []; }, documentElement: { classList: { contains: function () { return false; } } } };
var win = { APL: APL,
    localStorage: { getItem: function (k) { return k in store ? store[k] : null; }, setItem: function (k, v) { store[k] = String(v); },
        removeItem: function (k) { delete store[k]; }, key: function () { return null; }, get length() { return 0; } },
    setTimeout: function () {}, setInterval: function () {}, clearTimeout: function () {}, clearInterval: function () {},
    document: doc, Date: FixedDate, console: console, Intl: Intl, addEventListener: function () {}, removeEventListener: function () {} };
win.window = win;
vm.runInNewContext(src, { window: win, document: doc, setTimeout: win.setTimeout, setInterval: win.setInterval,
    clearTimeout: win.clearTimeout, clearInterval: win.clearInterval, Date: FixedDate, Math: Math, JSON: JSON, String: String,
    Number: Number, Object: Object, Array: Array, parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN, console: console,
    RegExp: RegExp, Error: Error, Intl: Intl });
try { APL.prayer.start(); } catch (e) { /* the vm has no DOM; the month is read before the first DOM touch */ }

var list = APL.prayer.list();
ok(list.length === 6, "the seeded day gives six prayer rows (got " + list.length + ")");
ok(list.filter(function (t) { return t.past; }).length === 6, "every seeded time is in the past today");
var html = APL.prayer.widgetHtml({ variant: "page" });
ok(html.length > 500, "the widget builds real HTML (got " + html.length + " chars)");

/* the passed prayers are marked by the is-past class on their column, and by nothing else */
var parts = html.split('<div class="pw__col pw__col--');
var pastCols = 0, missing = [];
parts.slice(1).forEach(function (p) {
    var key = (p.match(/^([a-z]+)/) || [])[1];
    var cls = (p.match(/^[a-z]+([^"]*)"/) || [])[1] || "";
    if (/ is-past/.test(cls)) pastCols++;
    else if (key !== (APL.prayer.next() || {}).key) missing.push(key);
});
ok(pastCols >= 5, "the passed columns carry is-past (got " + pastCols + ")" + (missing.length ? " missing: " + missing.join(",") : ""));
ok(html.indexOf("pw__ok") < 0, "no tick glyph is emitted in the widget");
ok(!/[\u2713\u2714]/.test(html), "no check-mark character anywhere in the widget markup");

/* the dim rule is the one the owner kept */
ok(/\.pw__col\.is-past \.pw__name, \.pw__col\.is-past \.pw__time \{ opacity: 0\.6; \}/.test(css), "the is-past rule still dims the name and the time");
ok(css.indexOf(".pw__ok") < 0, "custom.css carries no rule for a tick that is not drawn");
/* v8.9.378 (inventory): timesStrip had no caller, so it was removed with the other dead functions */
ok((page.match(/timesStrip\s*\(/g) || []).length === 0, "timesStrip() is gone: it had no caller");
console.log(fails ? ("FAILED " + fails) : "PASS: a passed prayer is marked by the column state alone, with no tick");
process.exit(fails ? 1 : 0);
