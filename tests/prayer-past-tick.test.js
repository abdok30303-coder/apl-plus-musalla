/* v8.9.108 (A7/B1): the ✓ on a prayer that has passed must be in the row that is really on screen.
   Claude-2 was right: prayer-page.js:95 timesStrip() has no caller anywhere (the old mark was dead code,
   and the harness screenshot that "proved" it called the function directly). The live row is the widget
   built by prayer.js widgetHtmlIn(), so the mark now comes from there. This test boots the real prayer.js
   in a vm, seeds today's times into its own storage key, and reads the HTML it actually returns. */
var fs = require("fs"), vm = require("vm");
var src = fs.readFileSync(__dirname + "/../app/js/prayer.js", "utf8");
var page = fs.readFileSync(__dirname + "/../app/js/prayer-page.js", "utf8");
var css = fs.readFileSync(__dirname + "/../app/css/custom.css", "utf8");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }

var now = new Date(), y = now.getFullYear(), mm = ("0" + (now.getMonth() + 1)).slice(-2), dd = ("0" + now.getDate()).slice(-2);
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
    document: doc, Date: Date, console: console, Intl: Intl, addEventListener: function () {}, removeEventListener: function () {} };
win.window = win;
vm.runInNewContext(src, { window: win, document: doc, setTimeout: win.setTimeout, setInterval: win.setInterval,
    clearTimeout: win.clearTimeout, clearInterval: win.clearInterval, Date: Date, Math: Math, JSON: JSON, String: String,
    Number: Number, Object: Object, Array: Array, parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN, console: console,
    RegExp: RegExp, Error: Error, Intl: Intl });
try { APL.prayer.start(); } catch (e) { /* the vm has no DOM; the month is read before the first DOM touch */ }

var list = APL.prayer.list();
ok(list.length === 6, "the seeded day gives six prayer rows (got " + list.length + ")");
ok(list.filter(function (t) { return t.past; }).length === 6, "every seeded time is in the past today");
var html = APL.prayer.widgetHtml({ variant: "page" });
ok(html.length > 500, "the widget builds real HTML (got " + html.length + " chars)");

/* split the row into columns and check each column against its own past flag */
var parts = html.split('<div class="pw__col pw__col--');
var nxt = (APL.prayer.next() || {}).key || "";
var checked = 0, wrong = [];
parts.slice(1).forEach(function (p) {
    var key = (p.match(/^([a-z]+)/) || [])[1];
    var has = p.indexOf("pw__ok") >= 0;
    var should = key !== nxt;                 /* every seeded row has passed; the upcoming one is not marked */
    checked++;
    if (has !== should) wrong.push(key + ": tick=" + has + " expected=" + should);
});
ok(checked === 6, "six columns were checked in the real widget (got " + checked + ")");
ok(wrong.length === 0, "each past column carries the tick and the upcoming one does not " + (wrong.length ? "(" + wrong.join(", ") + ")" : ""));
ok(html.indexOf("pw__ok") > 0 && /pw__time"><span class="pw__t">[^<]*<\/span>(<span class="pw__s">[^<]*<\/span>)?<span class="pw__ok"/.test(html), "the tick sits inside the time cell, so the row keeps its height");

/* the dead path is documented: timesStrip is still defined once and never called */
ok((page.match(/timesStrip\s*\(/g) || []).length === 1, "timesStrip() still has no caller in prayer-page.js (definition only)");
ok(/\.pw__ok\s*\{/.test(css), "custom.css styles the tick");
ok(!/\.pw__col\.is-past \.pw__name, \.pw__col\.is-past \.pw__time \{ opacity: 0\.6; \}/.test(css), "the past rule no longer dims the whole time cell (that would dim the tick too)");
console.log(fails ? ("FAILED " + fails) : "PASS: the tick on a passed prayer comes from the live widget");
process.exit(fails ? 1 : 0);
