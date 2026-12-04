/* v8.9.108 (review 1): one label for one request meant that when the prayer times finished while the weather was
   still loading, the loading line kept naming the prayer times. The labels are a stack now and the line names the
   newest request still pending. */
var fs = require("fs"), vm = require("vm");
var src = fs.readFileSync(__dirname + "/../app/js/timers.js", "utf8");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("PASS: " + m); }
function noop() {}

function boot() {
    var made = [], timers = [];
    function el() { var e = { id: "", style: { cssText: "", display: "" }, textContent: "", parentNode: null,
        setAttribute: noop, appendChild: noop, classList: { add: noop, remove: noop, contains: function () { return false; } } };
        made.push(e); return e; }
    var APL = { lang: "ar", prayer: null, t: function (x) { return x; } };
    var doc = { createElement: function () { return el(); }, body: { appendChild: function (n) { n.parentNode = {}; } },
        addEventListener: noop, removeEventListener: noop, hidden: false, querySelector: function () { return null; },
        documentElement: { classList: { add: noop, remove: noop } } };
    var store = {};
    var g = { APL: APL, document: doc, localStorage: { getItem: function (k) { return k in store ? store[k] : null; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; } },
        setTimeout: function (f, ms) { timers.push({ f: f, ms: ms }); return timers.length; }, clearTimeout: function (id) { if (timers[id - 1]) timers[id - 1].f = null; },
        setInterval: function () { return 0; }, clearInterval: noop, fetch: null, console: console, Date: Date, Math: Math, JSON: JSON,
        String: String, Number: Number, Object: Object, Array: Array, parseInt: parseInt, isNaN: isNaN, Promise: Promise, Intl: Intl };
    g.window = g;
    vm.runInNewContext(src, { window: g, APL: APL, document: doc, localStorage: g.localStorage, setTimeout: g.setTimeout,
        clearTimeout: g.clearTimeout, setInterval: g.setInterval, clearInterval: g.clearInterval, Date: Date, Math: Math, JSON: JSON,
        String: String, Number: Number, Object: Object, Array: Array, parseInt: parseInt, isNaN: isNaN, console: console, Promise: Promise, Intl: Intl });
    function run(ms) {           /* fire the timers that are due, in order */
        timers.filter(function (t) { return t.f && t.ms <= ms; }).forEach(function (t) { var f = t.f; t.f = null; f(); });
    }
    return { APL: APL, made: made, run: run, line: function () { return made[0] || null; } };
}

/* two requests at once: the line names the newest, and it stays alive while either is pending */
var w = boot();
w.APL.netBusy(true, "المواقيت");
w.APL.netBusy(true, "الطقس");
w.run(400);
ok(w.line() && /الطقس/.test(w.line().textContent), "the line names the newest pending request (" + (w.line() && w.line().textContent) + ")");
ok(w.line().style.display === "block", "and it is on screen");
w.APL.netBusy(false);
ok(/المواقيت/.test(w.line().textContent), "when the newest finishes, the line names the one still pending (" + w.line().textContent + ")");
ok(w.line().style.display === "block", "and stays on screen while that one runs");
w.APL.netBusy(false);
ok(w.line().style.display === "none", "when everything has finished the line is hidden");

/* a request without a label never blanks a label that is already showing */
var w2 = boot();
w2.APL.netBusy(true, "المواقيت");
w2.APL.netBusy(true);
w2.run(400);
ok(/المواقيت/.test(w2.line().textContent), "a request with no label keeps the label in front (" + w2.line().textContent + ")");
w2.APL.netBusy(false);
w2.APL.netBusy(false);
ok(w2.line().style.display === "none", "and the line goes away when both finish");

/* the twenty-second guard empties the stack, not only the count */
var w3 = boot();
w3.APL.netBusy(true, "المواقيت");
w3.run(400);
w3.run(20000);
ok(w3.line().style.display === "none", "the twenty-second guard hides the line");
w3.APL.netBusy(true, "الطقس");
w3.run(400);
ok(/الطقس/.test(w3.line().textContent) && w3.line().style.display === "block", "and a new request after the guard shows its own label (" + w3.line().textContent + ")");
console.log(fails ? ("FAILED " + fails) : "PASS: the loading line names the newest pending request, and never sticks");
process.exit(fails ? 1 : 0);
