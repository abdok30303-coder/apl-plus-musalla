/* hikam-home.test.js (v8.9.143): the Wisdom home grid in prayer-page.js, run for real.
   The grid puts the random-wisdom button in the middle cell and starts the remote on it. That only held while the
   group list was long enough to reach cell 7: with fewer groups the button was never inserted, the scroll line
   below threw on it, and the focus was left outside the tiles. The tests below drive the real functions (cut out of
   prayer-page.js by content, not retyped) with stubs, and check the button's cell, the focus, the failed-load
   reactions, and that the same success path is taken.
   The Back handler and render()'s focus paint are checked by reading them, not driven end to end (says so below). */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-page.js"), "utf8");
var BUNDLE = fs.readFileSync(path.join(__dirname, "..", "app", "js", "app.bundle.js"), "utf8");

/* ---- cut a function out of the source by matching braces, skipping anything inside a string ---- */
function grabFn(name) {
    var at = SRC.indexOf("function " + name + "(");
    assert.ok(at > 0, "function " + name + " is in prayer-page.js");
    var d = 0, q = "", k = SRC.indexOf("{", at);
    for (; k < SRC.length; k++) {
        var ch = SRC[k], prev = SRC[k - 1];
        if (q) { if (ch === q && prev !== "\\") q = ""; continue; }
        /* a comment can hold an apostrophe or a brace; neither belongs to the code */
        if (ch === "/" && SRC[k + 1] === "*") { k = SRC.indexOf("*/", k + 2); continue; }
        if (ch === "/" && SRC[k + 1] === "/") { k = SRC.indexOf("\n", k + 2); continue; }
        if (ch === '"' || ch === "'") { q = ch; continue; }
        if (ch === "{") d++;
        else if (ch === "}" && --d === 0) break;
    }
    assert.ok(k < SRC.length, "function " + name + " closes");
    return SRC.slice(at, k + 1);
}
var CODE = [
    (/var HK_BAR_AT = \d+;/.exec(SRC) || [""])[0],
    "var hkWantBarFocus = false;",
    grabFn("hkBarAt"), grabFn("loadFail"), grabFn("openHekam"), grabFn("openHikamFor"), grabFn("buildHikamHome")
].join("\n");
assert.ok(/var HK_BAR_AT = \d+;/.test(CODE) && CODE.indexOf("function buildHikamHome(") > 0, "every piece was found in the source");

/* ---- the smallest document these functions need ---- */
function node(cls) {
    var n = { className: cls || "", style: {}, children: [], attrs: {}, textContent: "", innerHTML: "", offsetTop: 0, offsetHeight: 10, clientHeight: 100, scrollTop: 0, _q: {} };
    n.appendChild = function (c) { n.children.push(c); c.parentNode = n; return c; };
    n.addEventListener = function () {};
    n.setAttribute = function (k, v) { n.attrs[k] = v; };
    n.querySelector = function (s) { if (!n._q[s]) n._q[s] = node(s); return n._q[s]; };
    Object.defineProperty(n, "lastChild", { get: function () { return n.children[n.children.length - 1] || null; } });
    Object.defineProperty(n, "innerHTML", { get: function () { return n._html || ""; }, set: function (v) { n._html = v; n.children.length = 0; } });
    return n;
}
function env(n, o) {
    o = o || {};
    var toasts = [], opened = [], renders = 0, groups = [], i;
    var APL = { lang: "ar", icon: function () { return ""; }, toast: o.noToast ? undefined : function (m) { toasts.push(m); } };
    if (n !== null) {
        for (i = 0; i < n; i++) groups.push({ id: "g" + i, icon: "x", ar: "ع" + i, en: "g" + i });
        APL.hikam = {
            groups: groups,
            open: function (gi) { opened.push(gi); },
            counts: function (cb) { var z = [], j; for (j = 0; j < n; j++) z.push(o.count ? 5 : 0); cb(z, !!o.countsFail); }
        };
    }
    if (o.lazyLoad) APL.lazyLoad = o.lazyLoad(APL, opened);
    var ctx = vm.createContext({
        APL: APL, document: {}, bodyEl: node(), titleEl: node(), subEl: node(), hintEl: node(),
        tiles: [], focusIndex: o.focus === undefined ? 3 : o.focus, mainReturn: 0, mode: o.mode || "main", root: {},
        el: function (t, c) { return node(c); }, L: function (a) { return a; }, TX: function (s) { return s; }, dg: String,
        fitAdhkarTiles: function () {}, buildDom: function () {},
        render: function () { renders++; if (ctx.mode === "hikam-home") ctx.buildHikamHome(); }
    });
    vm.runInContext(CODE, ctx);
    return { ctx: ctx, APL: APL, toasts: toasts, opened: opened, renders: function () { return renders; } };
}
function barIdx(tiles) { for (var i = 0; i < tiles.length; i++) if (tiles[i].el.className.indexOf("adhh-tile--rnd") >= 0) return i; return -1; }

/* ---- 1. the button's cell and the focus, for a long list and for a short one ---- */
/* [groups, the button's tile index, tiles in the grid] - 19 groups is what ships today, so the first row is "nothing changed" */
[[19, 7, 20], [8, 7, 9], [7, 6, 8], [3, 2, 4], [1, 0, 2]].forEach(function (c) {
    var e = env(c[0]);
    e.ctx.openHekam();
    assert.strictEqual(barIdx(e.ctx.tiles), c[1], "groups=" + c[0] + ": the button is in cell " + c[1]);
    assert.strictEqual(e.ctx.tiles.length, c[2], "groups=" + c[0] + ": the grid holds " + c[2] + " tiles");
    assert.strictEqual(e.ctx.focusIndex, c[1], "groups=" + c[0] + ": the remote starts on the button");
    assert.strictEqual(e.ctx.mainReturn, 3, "groups=" + c[0] + ": the page's own place is saved and untouched");
    assert.strictEqual(e.toasts.length, 0, "groups=" + c[0] + ": nothing failed, so nothing is said");
});
/* the shipped list keeps the exact cell v8.9.142 used */
assert.strictEqual(env(19).ctx.hkBarAt(19), 7, "a full list still puts the button in cell 7");
assert.strictEqual(env(19).ctx.hkBarAt(8), 7, "eight groups: cell 7, the last of the second row");
assert.strictEqual(env(19).ctx.hkBarAt(7), 6, "seven groups: the last cell it has");
assert.strictEqual(env(19).ctx.hkBarAt(1), 0, "one group: the first cell");
assert.strictEqual(env(19).ctx.hkBarAt(0), 0, "an empty list answers 0 instead of -1");

/* an empty list: no button, no throw on the scroll line, focus stays inside the (empty) tile list */
var e0 = env(0);
e0.ctx.openHekam();
assert.strictEqual(barIdx(e0.ctx.tiles), -1, "an empty list has no button");
assert.strictEqual(e0.ctx.focusIndex, 0, "and the focus is 0, not 7");
assert.strictEqual(e0.ctx.tiles.length, 0, "and no tiles");

/* ---- 2. the focus asked for on open lands on the button once the list is known ---- */
var late = env(null);                                  /* the module is not loaded yet */
late.ctx.openHekam();
assert.strictEqual(late.ctx.bodyEl.children.length, 1, "the page shows one row while the module loads");
assert.ok(/aplx-row/.test(late.ctx.bodyEl.children[0].className), "and that row is the loading row");
assert.strictEqual(late.ctx.focusIndex, 7, "the focus waits on the button's usual cell");
var gs = [], gi;
for (gi = 0; gi < 3; gi++) gs.push({ id: "g" + gi, icon: "x", ar: "ع" + gi, en: "g" + gi });
late.APL.hikam = { groups: gs, open: function () {}, counts: function (cb) { cb([0, 0, 0], false); } };
late.ctx.render();                                     /* the module arrived, the page is drawn for real */
assert.strictEqual(barIdx(late.ctx.tiles), 2, "three groups: the button is in the last cell");
assert.strictEqual(late.ctx.focusIndex, 2, "and the focus that was waiting lands on it, not on a cell that is not there");
/* the ask is one-shot: a later rebuild keeps the focus where the reader left it */
late.ctx.focusIndex = 0;
late.ctx.buildHikamHome();
assert.strictEqual(late.ctx.focusIndex, 0, "a rebuild does not pull the focus back to the button");

/* ---- 3. a failed lazy load: a reaction, and the same success path ---- */
var t1 = env(null);
t1.ctx.openHikamFor(2);
assert.strictEqual(t1.toasts.length, 1, "no lazyLoad: the tap says it could not load (it used to be silent)");
assert.strictEqual(t1.opened.length, 0, "and nothing opens");

var t2 = env(null, { noToast: true });
t2.ctx.openHikamFor(2);
assert.strictEqual(t2.toasts.length, 0, "without a toast there is nothing to show, and nothing throws");

var t3 = env(null, { lazyLoad: function (A, opened) { return function (p, cb) { A.hikam = { groups: [], open: function (g) { opened.push(g); } }; cb(true); }; } });
t3.ctx.openHikamFor(2);
assert.deepStrictEqual(t3.opened, [2], "a successful load opens the section it was asked for");
assert.strictEqual(t3.toasts.length, 0, "and says nothing");

var t4 = env(null, { lazyLoad: function () { return function (p, cb) { cb(false); }; } });
t4.ctx.openHikamFor(2);
assert.strictEqual(t4.toasts.length, 1, "a failed load says so");
assert.strictEqual(t4.opened.length, 0, "and opens nothing");

/* the home grid: a module that never arrives replaces the loading row and says so */
var t5 = env(null);
t5.ctx.mode = "hikam-home";
t5.ctx.buildHikamHome();
assert.strictEqual(t5.toasts.length, 1, "no lazyLoad on the home grid: it says so");
assert.strictEqual(t5.ctx.bodyEl.children[0]._q[".aplx-row__label"].textContent, "تعذّر التحميل", "and the loading row becomes a failure row");

/* the loader says ok but the module did not define itself: also a failure, not a permanent "Loading…" */
var t6 = env(null, { lazyLoad: function () { return function (p, cb) { cb(true); }; } });
t6.ctx.mode = "hikam-home";
t6.ctx.buildHikamHome();
assert.strictEqual(t6.toasts.length, 1, "ok with no APL.hikam is still a failure");
assert.strictEqual(t6.ctx.bodyEl.children[0]._q[".aplx-row__label"].textContent, "تعذّر التحميل", "and the row says it");

/* the success path on the home grid draws the grid, once, with no message */
var t7 = env(null, { lazyLoad: function (A) { return function (p, cb) { A.hikam = { groups: [{ id: "a", icon: "x", ar: "أ", en: "a" }], open: function () {}, counts: function (c) { c([0], false); } }; cb(true); }; } });
t7.ctx.mode = "hikam-home";
t7.ctx.buildHikamHome();
assert.strictEqual(t7.renders(), 1, "a successful load draws the page");
assert.strictEqual(t7.ctx.tiles.length, 2, "one group plus the button");
assert.strictEqual(t7.toasts.length, 0, "and says nothing");

/* ---- 4. what was checked by reading, not by driving ---- */
/* loadFail already exists in this file: one definition, at the top of the same module, so it is in scope everywhere */
assert.strictEqual((SRC.match(/function loadFail\(\)/g) || []).length, 1, "loadFail is defined exactly once in prayer-page.js");
assert.strictEqual((BUNDLE.match(/function loadFail\(\)/g) || []).length, 1, "and exactly once in the generated bundle");
assert.ok(/function loadFail\(\) \{ if \(APL\.toast\)/.test(SRC), "it is the v8.9.97 definition, with a toast and a hint-line fallback of its own");
/* the Back handler and the focus paint: read, not driven */
assert.ok(/if \(mode === "hikam-home"\) \{ focusIndex = mainReturn; mode = "main"; render\(\); return; \}/.test(SRC),
    "Back from the Wisdom home puts the page's saved place back (mainReturn, set in openHekam) and redraws");
assert.ok(/nav\.focus\(tiles\.length \? Math\.min\(keep, tiles\.length - 1\) : 0\)/.test(SRC),
    "render() paints that place on the tiles, clamped to the list it just built");
assert.ok(/if \(mode === "hekam"\) \{ mode = "hikam-home"; focusIndex = hkBarAt\(/.test(SRC),
    "the other way back into this page (from the older library list) uses the same cell, not a fixed 7");
assert.ok(/if \(bar\) gw\.scrollTop/.test(SRC), "the centring line only runs when there is a button to centre");
assert.ok(/if \(gi === barAt\) \{/.test(SRC), "the button is inserted at the cell the list can hold");
assert.ok(SRC.indexOf("hkWantBarFocus = true;") > 0 && SRC.indexOf("if (hkWantBarFocus) { focusIndex = barAt; hkWantBarFocus = false; }") > 0,
    "the focus asked for on open is placed once, on the button's real cell");
/* render() reads the focus at its own start, so a focus set inside the build is too late for the paint it is building for */
assert.ok(/if \(hkWantBarFocus\) \{ focusIndex = hkBarAt\(APL\.hikam\.groups\.length\); hkWantBarFocus = false; \}\s*render\(\);/.test(SRC),
    "the load callback places the focus before render(), not inside the build it renders");
assert.ok(/focusIndex = hkBarAt\(APL\.hikam \? APL\.hikam\.groups\.length : HK_BAR_AT \+ 1\)/.test(SRC),
    "openHekam asks for the button's real cell when the list is already loaded, and the old cell while it is not");

console.log("PASS: hikam home grid - button cell and focus for any list length, load failures say so, success path unchanged");
