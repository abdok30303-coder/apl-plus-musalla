/* v8.9.119: the glitch diagnosis in js/timers.js. The owner sees a split-second tear every few minutes, at no fixed
   interval. The diagnosis must be silent unless the pref diagGlitch is on, and when it is on it must write one summary
   line every five minutes plus a stamp for the moment he saw the tear - the numbers a cumulative cause would move:
   missed frames, DOM nodes, the heap, the listener count, and the slowest job. */
var fs = require("fs"), vm = require("vm"), assert = require("assert"), path = require("path");
var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "timers.js"), "utf8");
var SYSTEM = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");
var SETTINGS = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");

assert.ok(/diagGlitch: false/.test(SYSTEM), "diagGlitch must default to off in system.js");
assert.ok(/diagGlitch/.test(SETTINGS) && /سجّل الجليتش الآن/.test(SETTINGS), "Settings must carry the diagnosis toggle and the stamp action");
assert.ok(/APL\.timers\.mark/.test(SETTINGS), "the stamp action must call APL.timers.mark");

function run(diagOn) {
    var clock = 1700000000000, logs = [], timers = [], fired = 0;
    var doc = {
        hidden: false, addEventListener: function () {},
        getElementsByTagName: function () { return { length: diagOn ? 900 : 0 }; },
        body: { classList: { contains: function () { return false; } } }
    };
    var win = {
        document: doc, localStorage: { getItem: function () { return null; }, setItem: function () {} },
        performance: { memory: { usedJSHeapSize: 80 * 1048576 } },
        setTimeout: function (fn) { timers.push(fn); return timers.length; },
        clearTimeout: function () {},
        requestAnimationFrame: null,
        EventTarget: function () {}
    };
    win.window = win;
    win.APL_ERRLOG = { push: function (kind, msg, where) { logs.push({ k: kind, m: msg, w: where }); } };
    win.APL = { sys: { pref: function (k) { return k === "diagGlitch" ? diagOn : null; } }, ERRLOG: win.APL_ERRLOG };
    var D = function () { return new Date(clock); };
    D.now = function () { return clock; };
    vm.runInNewContext(SRC, { window: win, document: doc, APL: win.APL, APL_ERRLOG: win.APL_ERRLOG,
        setTimeout: win.setTimeout, clearTimeout: win.clearTimeout, Date: D, Math: Math, JSON: JSON,
        String: String, Number: Number, Object: Object, Array: Array, parseInt: parseInt, isNaN: isNaN, console: console });
    var APL = win.APL;
    APL.timers.every("slow-job", 1000, function () { for (var i = 0; i < 50000; i++) { fired += i; } });
    function tick() { var t = timers.pop(); assert.ok(t, "the shared timer was never armed"); t(); }
    clock += 1000; tick();                                  /* the job runs once */
    /* v8.9.356: a job that returns at once must not take the "last=" name from the job that did work */
    APL.timers.every("quick-job", 1000, function () {});
    clock += 1000; tick();
    clock += 300001; tick();                                /* five minutes later: the summary */
    return { logs: logs, APL: APL };
}

var off = run(false);
assert.strictEqual(off.logs.length, 0, "with diagGlitch off nothing may be written to the Error Log");

var on = run(true);
var sum = on.logs.filter(function (l) { return l.k === "diag5m"; });
assert.ok(sum.length >= 1, "with diagGlitch on a summary line must be written every five minutes");
var m = sum[0].m;
["gaps=", "max=", "nodes=", "heap=", "lis=", "slow="].forEach(function (part) {
    assert.ok(m.indexOf(part) >= 0, "the summary must carry " + part + " (got: " + m + ")");
});
assert.ok(/nodes=900/.test(m), "the summary must carry the live DOM node count (got: " + m + ")");

assert.ok(m.length <= 160, "the summary must fit the Error Log's 160-character line");
assert.strictEqual(on.logs[0].w, "diag", "the diagnosis lines are tagged diag");
on.APL.timers.mark();
var mk = on.logs.filter(function (l) { return l.k === "mark"; });
assert.strictEqual(mk.length, 1, "mark() must write one line");
assert.ok(/owner saw a tear at \d\d:\d\d:\d\d/.test(mk[0].m), "the stamp must carry the wall-clock time");
assert.ok(/nodes=900/.test(mk[0].m), "the stamp must carry the numbers at that moment");
/* v8.9.356: the tear line names the job that did work. quick-job returned at once, so it must not be the
   name the owner reads - otherwise the line points at a job that did nothing. */
assert.ok(/last=slow-job/.test(mk[0].m), "the tear line must name the job that did work, not one that returned at once (got: " + mk[0].m + ")");
console.log("timers-diag: ok (silent when off, summary + stamp when on)");
