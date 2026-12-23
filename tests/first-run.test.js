/* node tests/first-run.test.js - audit item 1: the one first-run question, now country then governorate. */
"use strict";
var fs = require("fs"), assert = require("assert"), vm = require("vm");
var code = fs.readFileSync(__dirname + "/../app/js/first-run.js", "utf8");

var COUNTRIES = [
    { cc: "EG", ar: "مصر", en: "Egypt", name: "مصر" },
    { cc: "SA", ar: "السعودية", en: "Saudi Arabia", name: "السعودية" }
];
var DIVISIONS = {
    EG: [{ ar: "الجيزة", en: "Giza", name: "الجيزة", lat: 30.01, lon: 31.2, tz: "Africa/Cairo" },
         { ar: "القاهرة", en: "Cairo", name: "القاهرة", lat: 30.04, lon: 31.23, tz: "Africa/Cairo" }],
    SA: [{ ar: "الرياض", en: "Riyadh", name: "الرياض", lat: 24.71, lon: 46.67, tz: "Asia/Riyadh" }]
};

function mk(prefs, extra, opts) {
    opts = opts || {};
    var store = {}; if (prefs) store["apl.prefs"] = JSON.stringify(prefs);
    Object.keys(extra || {}).forEach(function (k) { store[k] = extra[k]; });
    var listeners = [], set = [], toasts = [], prefsWritten = {};
    function el() {
        var e = {
            style: {}, children: [], attrs: {}, textContent: "", value: "",
            setAttribute: function (k, v) { this.attrs[k] = v; },
            getAttribute: function (k) { return this.attrs[k]; },
            appendChild: function (c) { c.parentNode = this; this.children.push(c); return c; },
            insertBefore: function (c, before) { var i = this.children.indexOf(before); c.parentNode = this; if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; },
            removeChild: function (c) { var i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; },
            addEventListener: function () {}, focus: function () {}, scrollIntoView: function () {}
        };
        return e;
    }
    var body = el();
    var w = {
        APL: {
            sys: { pref: function (k) { return prefsWritten[k] !== undefined ? prefsWritten[k] : (store[k] !== undefined ? store[k] : null); },
                   setPref: function (k, v) { prefsWritten[k] = v; store[k] = v; } },
            lang: "ar",
            KEY: { UP: 38, DOWN: 40, ENTER: 13, RETURN: 10009, ESC: 27, BACKSPACE: 8 },
            prayer: { setCity: function (k) { set.push(k); } },
            weather: { refresh: function () {} },
            toast: function (m) { toasts.push(m); },
            t: function (s, vars) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? vars[k] : m; }); }
        },
        APL_CITIES: [{ key: "cairo", ar: "القاهرة", en: "Cairo" }, { key: "riyadh", ar: "الرياض", en: "Riyadh" }, { key: "custom", ar: "", en: "" }],
        localStorage: { getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; }, setItem: function (k, v) { store[k] = String(v); } },
        document: { createElement: el, body: body,
                    addEventListener: function (t, fn) { listeners.push(fn); },
                    removeEventListener: function (t, fn) { listeners = listeners.filter(function (x) { return x !== fn; }); } },
        setTimeout: function () {}
    };
    if (!opts.noPlaces) {
        w.APL.places = {
            load: function (cb) { cb(null, {}); },
            countries: function () { return COUNTRIES.slice(); },
            divisions: function (cc) { return (DIVISIONS[cc] || []).slice(); },
            countryName: function (cc) { var c = COUNTRIES.filter(function (x) { return x.cc === cc; })[0]; return c ? c.name : ""; },
            norm: function (s) { return String(s == null ? "" : s); },
            match: function (h, n) { return !n || String(h || "").indexOf(n) >= 0; }
        };
    }
    w.window = w; vm.runInNewContext(code, w);
    return {
        w: w, store: store, set: set, toasts: toasts, body: body, prefs: prefsWritten,
        key: function (kc, rep) { var ev = { keyCode: kc, repeat: !!rep, preventDefault: function () {}, stopPropagation: function () {} }; listeners.slice().forEach(function (fn) { fn(ev); }); },
        n: function () { return listeners.length; },
        /* the dialog's card: body > box > card > [title, subtitle, current, list] */
        card: function () { return this.body.children[0].children[0]; },
        title: function () { return this.card().children[0].textContent; },
        rows: function () {
            var c = this.card(), list = c.children[c.children.length - 1];
            /* two-step screen: the list holds the search row and then the rows container;
               fallback screen: the list is the rows container itself */
            return c.children.length === 4 ? list.children[list.children.length - 1].children : list.children;
        }
    };
}

/* ---- the two steps ---- */
var a = mk(null);
assert.ok(a.w.APL.firstRun.shouldShow(), "fresh install is asked");
assert.ok(a.w.APL.firstRun.open());
assert.strictEqual(a.body.children.length, 1, "one dialog on the screen");
assert.strictEqual(a.title(), "Your country?", "step 1 asks for the country");
assert.strictEqual(a.rows().length, 2, "both countries listed");
a.key(40); a.key(13);                                  /* down to the second country, OK */
assert.strictEqual(a.title(), "السعودية · Your governorate?", "step 2 names the country");
assert.strictEqual(a.rows().length, 1, "that country's divisions");
a.key(10009);                                          /* Back */
assert.strictEqual(a.title(), "Your country?", "Back returns to the country, the screen stays");
assert.strictEqual(a.body.children.length, 1, "the screen did not close on Back from step 2");
assert.strictEqual(a.set.length, 0, "nothing chosen yet");
console.log("ok   country -> governorate, Back returns without closing");

/* ---- Egypt opens on Cairo, and the choice is written like a manual one ---- */
var b = mk(null);
b.w.APL.firstRun.open();
b.key(13);                                             /* OK on the first country: Egypt */
assert.strictEqual(b.title(), "مصر · Your governorate?", "Egypt's divisions");
b.key(13);                                             /* OK on the row the screen opened on */
assert.deepStrictEqual(b.set, ["custom"], "a division is saved as the custom place");
assert.strictEqual(b.prefs.customPlace.cc, "EG");
assert.strictEqual(b.prefs.customPlace.name, "القاهرة", "Egypt opens on Cairo");
assert.strictEqual(b.prefs.customPlace.tz, "Africa/Cairo");
assert.strictEqual(b.prefs.prayerCity, "custom");
assert.strictEqual(b.body.children.length, 0, "screen closed");
assert.strictEqual(b.n(), 0, "key handler removed");
assert.ok(b.store[b.w.APL.firstRun._flag], "answered flag saved");
assert.ok(!b.w.APL.firstRun.shouldShow(), "never shown again");
console.log("ok   Cairo first for Egypt, place written as a manual choice, flag saved");

/* ---- Skip ---- */
var c = mk(null); c.w.APL.firstRun.open(); c.key(10009);
assert.strictEqual(c.set.length, 0, "Back from the country = Skip, keeps the default");
assert.ok(!c.w.APL.firstRun.shouldShow(), "skip is remembered");
console.log("ok   Back skips and is remembered");

/* ---- a held OK does not choose ---- */
var d = mk(null); d.w.APL.firstRun.open(); d.key(13, true); assert.strictEqual(d.set.length, 0, "a held OK from the launcher does not choose");
d.key(13); assert.strictEqual(d.set.length, 0, "the first OK only opened the country"); d.key(13); assert.strictEqual(d.set.length, 1);
console.log("ok   OK key repeat ignored");

/* ---- who is never asked ---- */
assert.ok(!mk({ prayerCity: "cairo" }).w.APL.firstRun.shouldShow(), "a saved city (even Cairo) is never asked");
assert.ok(!mk({ customPlace: { name: "x" } }).w.APL.firstRun.shouldShow(), "a custom place is never asked");
assert.ok(!mk(null, { "apl.autoloc": JSON.stringify({ city: "x" }) }).w.APL.firstRun.shouldShow(), "auto-location result is never asked");
assert.ok(mk({ theme: "dark" }).w.APL.firstRun.shouldShow(), "other prefs alone do not count as a city");
var g = mk(null); g.w.localStorage = null; vm.runInNewContext(code, g.w); assert.ok(!g.w.APL.firstRun.shouldShow(), "no storage: never asks");
console.log("ok   existing city / autoloc never asked; no storage never asks");

/* ---- no places.json: the old flat city list still asks the question ---- */
var f = mk(null, null, { noPlaces: true });
assert.ok(f.w.APL.firstRun.open());
assert.strictEqual(f.title(), "Your country / city?", "the old question when the list cannot be read");
assert.strictEqual(f.rows().length, 2, "the custom entry is not listed");
f.key(40); f.key(13);
assert.deepStrictEqual(f.set, ["riyadh"], "OK chooses the focused city");
assert.strictEqual(f.body.children.length, 0, "screen closed");
console.log("ok   fallback to the flat city list");
