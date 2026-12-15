/* hikam-robust.test.js (v8.9.143): the Wisdom reader must not be left dead by data it cannot trust.
   Four things are checked here, three of them run for real against fake TV objects (document, localStorage, XHR):
   1. a stored position or section index is clamped to what the section really holds (a stale or fractional value
      used to reach undefined and throw / show "could not read this section");
   2. a section file that is missing, empty, not an array, or too slow ends in a message or the next section,
      never in a reader stuck on "جارٍ القراءة…";
   3. counts() always calls back, and a failed section list answers with zeros - the tiles already show a number
      only when it is above zero, so zero keeps meaning "no count", never "0 texts";
   4. the reader still reports back to its caller when it closes (that is how the page gets its focus back). */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
var hk = fs.readFileSync(path.join(__dirname, "..", "app", "js", "hikam.js"), "utf8");
var pp = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-page.js"), "utf8");

/* ---- a fake document good enough for this window: nodes, text, classList, style, innerHTML, insertBefore ---- */
function node(tag) {
    var n = {
        tagName: tag, children: [], parentNode: null, _text: "", _html: "", attrs: {}, style: {},
        className: "", offsetWidth: 10, scrollHeight: 0, clientHeight: 100
    };
    n.classList = {
        add: function (c) { if ((" " + n.className + " ").indexOf(" " + c + " ") < 0) n.className = (n.className ? n.className + " " : "") + c; },
        remove: function (c) { n.className = n.className.split(" ").filter(function (x) { return x && x !== c; }).join(" "); }
    };
    n.style.setProperty = function (k, v) { n.style[k] = v; };
    n.appendChild = function (c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = n; n.children.push(c); return c; };
    n.insertBefore = function (c, ref) {
        if (c.parentNode) c.parentNode.removeChild(c);
        c.parentNode = n;
        var i = n.children.indexOf(ref);
        if (i < 0) n.children.push(c); else n.children.splice(i, 0, c);
        return c;
    };
    n.removeChild = function (c) { var i = n.children.indexOf(c); if (i >= 0) n.children.splice(i, 1); c.parentNode = null; return c; };
    n.setAttribute = function (k, v) { n.attrs[k] = String(v); };
    n.removeAttribute = function (k) { delete n.attrs[k]; };
    n.getAttribute = function (k) { return k in n.attrs ? n.attrs[k] : null; };
    n.addEventListener = function () {};
    n.removeEventListener = function () {};
    Object.defineProperty(n, "firstChild", { get: function () { return n.children[0] || null; } });
    Object.defineProperty(n, "textContent", {
        get: function () { return n._text + n.children.map(function (c) { return c.textContent; }).join(""); },
        set: function (v) { n.children.length = 0; n._text = String(v); }
    });
    Object.defineProperty(n, "innerHTML", {
        get: function () { return n._html; },
        set: function (v) { n._html = String(v); n.children.length = 0; n._text = ""; n.appendChild(node("#frag")); }
    });
    return n;
}

/* ---- the world the window runs in ---- */
var requests = [], serve = function () { return { error: true }; }, doc, mem, APL, ctx;
function fresh() {
    requests = [];
    serve = function () { return { error: true }; };
    doc = { head: node("head"), body: node("body"), createElement: node, addEventListener: function () {}, removeEventListener: function () {} };
    doc.createTextNode = function (t) { var n = node("#text"); n.textContent = t; return n; };
    mem = {};
    var ls = {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
        setItem: function (k, v) { mem[k] = String(v); },
        removeItem: function (k) { delete mem[k]; }
    };
    function XHR() {}
    XHR.prototype.open = function (m, p) { this._path = p; };
    XHR.prototype.send = function () {
        requests.push({ path: this._path, timeout: this.timeout });
        var r = serve(this._path) || {};
        if (r.timeout) { if (this.ontimeout) this.ontimeout(); return; }
        if (r.error) { if (this.onerror) this.onerror(); return; }
        this.responseText = JSON.stringify(r.data);
        if (this.onload) this.onload();
    };
    APL = {
        lang: "ar", tx: function (s) { return s; }, digits: function (s) { return s; },
        today: function () { return "2026-12-15"; }, icon: function () { return "<svg/>"; },
        KEY: { RETURN: 13, ESC: 27, BACKSPACE: 8, ENTER: 13, RIGHT: 39, LEFT: 37, DOWN: 40, UP: 38 }
    };
    ctx = {
        window: { APL: APL, localStorage: ls }, document: doc, localStorage: ls, XMLHttpRequest: XHR,
        Math: Math, JSON: JSON, Date: Date, Number: Number, String: String, Array: Array, Object: Object,
        Error: Error, isFinite: isFinite, parseInt: parseInt, console: console
    };
    vm.runInNewContext(hk, ctx);
    return ctx.window.APL.hikam;
}
function sections(list) { serve = function (p) { return p === "data/hekam/sections.json" ? { data: list } : { error: true }; }; }
function texts(n, pre) { var a = [], i; for (i = 0; i < n; i++) a.push({ id: "w" + i, text: (pre || "wisdom ") + (i + 1) }); return a; }

/* ---- 1. the two helpers, straight up ---- */
var hikam = fresh();
assert.strictEqual(typeof hikam._clampPos, "function", "the position clamp is reachable from a test");
assert.strictEqual(typeof hikam._wholeIn, "function", "the section-index check is reachable from a test");
assert.strictEqual(hikam._clampPos(999, 5), 4, "a position past the end stops at the last wisdom");
assert.strictEqual(hikam._clampPos(-3, 5), 0, "a negative position stops at the first wisdom");
assert.strictEqual(hikam._clampPos(2.7, 5), 2, "a fractional position is floored, not used as an array key");
assert.strictEqual(hikam._clampPos("3", 5), 3, "a numeric string from storage is read as a number");
assert.strictEqual(hikam._clampPos("junk", 5), 0, "junk in storage lands on the first wisdom");
assert.strictEqual(hikam._clampPos(null, 5), 0, "a missing position lands on the first wisdom");
assert.strictEqual(hikam._clampPos(0, 1), 0, "a one-wisdom section always answers 0");
assert.strictEqual(hikam._wholeIn(1, 3, -1), 1, "a whole index inside the list is kept");
assert.strictEqual(hikam._wholeIn(1.5, 3, -1), -1, "a fractional index is rejected (it used to reach secs[1.5])");
assert.strictEqual(hikam._wholeIn(3, 3, -1), -1, "a stale index past the end is rejected");
assert.strictEqual(hikam._wholeIn(-1, 3, -1), -1, "a negative index is rejected");
assert.strictEqual(hikam._wholeIn("1", 3, -1), -1, "a string is rejected, so the day's own section is used");
assert.strictEqual(hikam._wholeIn(NaN, 3, -1), -1, "NaN is rejected");

/* ---- 2. counts(): the callback always comes, and a failed list answers with zeros ---- */
var list = [{ id: 70, count: 5, file: "s70.json" }, { id: 20, count: 2, file: "s20.json" }];
hikam = fresh(); sections(list);
var got = null, flag = "unset";
hikam.counts(function (c, f) { got = c; flag = f; });
assert.ok(got && got.length === hikam.groups.length, "one count per group, in group order");
assert.strictEqual(got[1], 5, "the second group adds up its own sections only");
assert.strictEqual(got[2], 2, "and so does the third");
assert.strictEqual(flag, undefined, "a good list passes no failure flag");
assert.strictEqual(got.reduce(function (a, b) { return a + b; }, 0), 7, "the counts are the record counts, nothing invented");

hikam = fresh();                                  /* every read fails */
var called = 0; got = null; flag = "unset";
hikam.counts(function (c, f) { called++; got = c; flag = f; });
assert.strictEqual(called, 1, "a failed section list still calls back exactly once (the tiles used to get nothing)");
assert.ok(got && got.length === hikam.groups.length && got.every(function (x) { return x === 0; }), "it answers zeros for every group");
assert.strictEqual(flag, true, "and says the list failed, so a caller may explain it");
assert.ok(/if \(c\[i\] > 0\) cntEls\[i\]\.textContent/.test(pp), "the tiles already print a number only above zero - zero still means no count, not \"0 texts\"");
assert.ok(!/APL\.hikam\.counts\(function \(c, f\)/.test(pp), "the page ignores the flag today, so the tile is unchanged");

/* ---- 3. a stalled request ends in an error, and the request carries a deadline ---- */
hikam = fresh();                                  /* nothing answers */
var out = "unset";
hikam._loadJSON("data/hekam/s70.json", function (e) { out = e; });
assert.strictEqual(requests.length, 1, "the read went out once");
assert.strictEqual(requests[0].timeout, 10000, "the request has a 10 s deadline of its own");
assert.ok(out instanceof Error || (out && out.message), "a request with no answer reports an error instead of hanging");

hikam = fresh(); serve = function () { return { timeout: true }; };
out = "unset";
hikam._loadJSON("data/hekam/s70.json", function (e) { out = e; });
assert.ok(out && /timeout/i.test(String(out.message || out)), "a timed-out request reports a timeout");

/* ---- 4. a missing section file: the group steps on to the next section ---- */
/* group 4 (ابن الجوزي) has two sections, 68 and 78: the first file is missing, the second is fine */
hikam = fresh();
sections([{ id: 68, count: 1, file: "s68.json" }, { id: 78, count: 1, file: "s78.json" }]);
serve = function (p) {
    if (p === "data/hekam/sections.json") return { data: [{ id: 68, count: 1, file: "s68.json" }, { id: 78, count: 1, file: "s78.json" }] };
    if (p === "data/hekam/s78.json") return { data: { v: 1, items: texts(2, "second section ") } };
    return { error: true };
};
hikam.open(4);
assert.ok(/second section/.test(doc.body.textContent), "the reader shows the next section when the saved one cannot be read");
assert.ok(doc.body.textContent.indexOf("تعذّر تحميل القسم") < 0, "and does not fall back to the failure line while a section is readable");
assert.ok(doc.body.textContent.indexOf("جارٍ القراءة") < 0, "nothing is left reading forever");
hikam.close();

/* ---- 5. every section of the group unreadable: a message, not a dead reader ---- */
hikam = fresh();
serve = function (p) { return p === "data/hekam/sections.json" ? { data: [{ id: 66, count: 4, file: "s66.json" }] } : { error: true }; };
hikam.open(3);
assert.ok(doc.body.textContent.indexOf("تعذّر تحميل القسم") >= 0, "one unreadable section shows the failure line");
assert.ok(doc.body.textContent.indexOf("جارٍ القراءة") < 0, "and the reading line is gone");
hikam.close();

/* an "items" that is an object, not an array, is a broken file, not a section of one item */
hikam = fresh();
serve = function (p) { return p === "data/hekam/sections.json" ? { data: [{ id: 66, count: 4, file: "s66.json" }] } : { data: { v: 1, items: { a: { text: "x" } } } }; };
hikam.open(3);
assert.ok(doc.body.textContent.indexOf("تعذّر تحميل القسم") >= 0, "a section whose items is not an array is refused, not read as a list");
hikam.close();

/* ---- 6. a stale or fractional saved position is clamped, and the page still opens ---- */
function openWithSaved(saved) {
    var h = fresh();
    sections([{ id: 20, count: 5, file: "s20.json" }]);
    serve = function (p) { return p === "data/hekam/sections.json" ? { data: [{ id: 20, count: 5, file: "s20.json" }] } : { data: { v: 1, items: texts(5) } }; };
    mem["apl.hikam.v1"] = JSON.stringify({ day: "2026-12-15", maathur: saved });
    h.open(2);
    return h;
}
var h = openWithSaved({ s: 0, p: 999 });
assert.ok(/5 \/ 5/.test(doc.body.textContent), "a position past the end is clamped to the last wisdom");
assert.ok(/wisdom \d/.test(doc.body.textContent), "and a real wisdom is shown");
h.close();
h = openWithSaved({ s: 0, p: -4 });
assert.ok(/1 \/ 5/.test(doc.body.textContent), "a negative position is clamped to the first wisdom");
h.close();
h = openWithSaved({ s: 0, p: 2.7 });
assert.ok(/3 \/ 5/.test(doc.body.textContent), "a fractional position shows a whole one");
h.close();
/* a fractional section index inside a two-section group: it used to reach secs[1.5] and show "could not read this section" */
hikam = fresh();
serve = function (p) {
    if (p === "data/hekam/sections.json") return { data: [{ id: 68, count: 1, file: "s68.json" }, { id: 78, count: 1, file: "s78.json" }] };
    return { data: { v: 1, items: texts(4, "two-section group ") } };
};
mem["apl.hikam.v1"] = JSON.stringify({ day: "2026-12-15", jawzi: { s: 1.5, p: 0 } });
hikam.open(4);
assert.ok(/two-section group \d/.test(doc.body.textContent), "a fractional saved section index still opens a readable section");
assert.ok(doc.body.textContent.indexOf("تعذّر تحميل القسم") < 0, "and never shows the failure line for it");
hikam.close();
h = openWithSaved({ s: 99, p: 0 });
assert.ok(/wisdom \d/.test(doc.body.textContent), "a saved section index past the list falls back to the day's section, not a dead reader");
h.close();
h = openWithSaved({ s: "junk", p: "junk" });
assert.ok(/1 \/ 5/.test(doc.body.textContent), "junk in both fields opens the first wisdom");
h.close();

/* ---- 7. a null row in the section list cannot throw later ---- */
hikam = fresh();
serve = function (p) {
    if (p === "data/hekam/sections.json") return { data: [null, { id: 70, count: 5, file: "s70.json" }] };
    return { data: { v: 1, items: texts(3) } };
};
assert.doesNotThrow(function () { hikam.open(1); }, "a null row in the list does not break opening");
assert.ok(/wisdom \d/.test(doc.body.textContent), "the readable group still opens");
hikam.close();

/* ---- 8. closing still reports back, which is how the page gets its focus back ---- */
hikam = fresh();
sections([{ id: 20, count: 5, file: "s20.json" }]);
serve = function (p) { return p === "data/hekam/sections.json" ? { data: [{ id: 20, count: 5, file: "s20.json" }] } : { data: { v: 1, items: texts(5) } }; };
var done = 0;
hikam.open(2, function () { done++; });
hikam.close();
assert.strictEqual(done, 1, "the caller's callback runs once on close, so the page can put the focus back");
assert.strictEqual(doc.body.children.length, 0, "the window is off the screen");
assert.ok(/openHikamFor\(gi\)[\s\S]{0,120}APL\.hikam\.open\(gi\)/.test(pp), "the page still opens the reader the same way");

/* ---- 9. the shape of the fix itself ---- */
assert.ok(/function clampPos\(p, n\)/.test(hk) && /function wholeIn\(v, n, dflt\)/.test(hk), "both helpers are in the window's own file");
assert.ok(/st\.pos = clampPos\(pos, good\.length\);/.test(hk), "useSection clamps every position it is given");
assert.ok(/!Array\.isArray\(d\.items\)/.test(hk), "useSection refuses a section whose items is not an array");
assert.ok(/if \(!st\.items \|\| !st\.ord \|\| !st\.items\[st\.ord\[st\.pos\]\]\) return;/.test(hk), "paint() never dereferences a wisdom that is not there");
assert.ok(/var g = GROUPS\[\(gi \+ GROUPS\.length\) % GROUPS\.length\], idx = secIndex \|\| \[\]/.test(hk), "openGroup reads an empty list instead of throwing on null");
assert.ok(/if \(idx\[i\] && idx\[i\]\.id\) byId\[idx\[i\]\.id\] = idx\[i\];/.test(hk), "and skips a null row");
assert.ok(/var sv = saved \? wholeIn\(saved\.s, secs\.length, -1\) : -1;/.test(hk), "a saved section index is checked before it is used");
assert.ok(/if \(tried < Math\.min\(secs\.length, 3\)\)/.test(hk), "openGroup tries up to three sections, like the random button");
assert.ok(/cb\(GROUPS\.map\(function \(\) \{ return 0; \}\), true\);/.test(hk), "counts() answers zeros and a flag when the list fails");
assert.ok(/r\.timeout = 10000;/.test(hk) && /r\.ontimeout = function \(\) \{ cb\(new Error\("XHR timeout"\)\); \};/.test(hk), "the XHR fallback has a deadline");
assert.ok(hk.indexOf("APL.fetchJSON(path, 10000)") > 0, "and the shared fetch keeps its own");

console.log("PASS: hikam reader survives stale positions, missing sections and a failed count list");
