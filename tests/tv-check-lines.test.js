/* node tests/tv-check-lines.test.js - the three read-only lines TV Check was missing (review 6/30):
   boot time, the city zone against the device clock, and the storage the app is using. Also pins
   Egypt's summer rule used to spot old tzdata on the TV (review 4/16). */
"use strict";
var fs = require("fs"), assert = require("assert"), src = fs.readFileSync(__dirname + "/../app/js/tv-check.js", "utf8");

function load(opt) {
    opt = opt || {};
    var store = opt.store || { "apl.tasks.list": "[]", "apl.weather": '{"t":1}' };
    var g = {
        APL_BOOT_MS: opt.boot || 1200, APL_READY_MS: opt.ready || 2600, APL_BUILD: { version: "8.9.108" },
        Intl: Intl, Date: Date, Math: Math, JSON: JSON, String: String, Object: Object, performance: { memory: null },
        localStorage: {
            get length() { return Object.keys(store).length; },
            key: function (i) { return Object.keys(store)[i]; },
            getItem: function (k) { return store[k] === undefined ? null : store[k]; },
            setItem: function (k, v) { store[k] = String(v); }
        },
        document: { addEventListener: function () {}, createElement: function () { return { style: {}, appendChild: function () {}, setAttribute: function () {} }; } },
        setTimeout: function () {}, clearTimeout: function () {}
    };
    g.window = g;
    g.APL = {
        lang: "ar", t: function (s) { return s; }, toast: function () {},
        sys: { pref: function () { return undefined; }, onPref: function () {}, PREVIEW: true, noVetro: function () { return true; } },
        prayer: { tz: function () { return opt.zone || "Africa/Cairo"; }, next: function () { return null; } },
        digits: function (s) { return s; }
    };
    new Function("window", "document", "setTimeout", "clearTimeout", src)(g, g.document, function () {}, function () {});
    return g.APL.tvCheck;
}

var TC = load();
assert.ok(TC && TC.syncChecks, "tvCheck loaded");
var L = TC.syncChecks().join("\n");
assert.ok(/زمن الإقلاع/.test(L), "boot time line present:\n" + L);
assert.ok(/1\.4 ثانية/.test(L), "boot time is ready-load (1.4 s):\n" + L);
assert.ok(/المنطقة الزمنية/.test(L), "time zone line present");
assert.ok(/Africa\/Cairo/.test(L), "the city zone is named");
assert.ok(/توقيت مصر الصيفي/.test(L), "Egypt summer rule line present");
assert.ok(/التخزين/.test(L), "storage line present");
assert.ok(/كيلوبايت في 2 مفتاح/.test(L), "storage counts the keys:\n" + L);
console.log("ok   the three new lines appear with the current numbers");

/* a slow boot is a warning, not OK */
var slow = load({ boot: 100, ready: 4300 }).syncChecks().join("\n");
assert.ok(/\u26A0 زمن الإقلاع/.test(slow), "a 4.2 s boot is a warning:\n" + slow);
console.log("ok   a slow boot warns");

/* Egypt's summer rule: last Friday of April 00:00 to last Thursday of October 24:00 */
[[2024, 3, 26, true], [2024, 3, 25, false], [2024, 9, 31, true], [2024, 10, 1, false],
 [2025, 3, 25, true], [2025, 3, 24, false], [2025, 9, 30, true], [2025, 10, 1, false],
 [2026, 3, 24, true], [2026, 3, 23, false], [2026, 9, 29, true], [2026, 9, 30, false],
 [2027, 3, 30, true], [2027, 3, 29, false], [2027, 9, 28, true], [2027, 9, 29, false]].forEach(function (r) {
    var d = new Date(r[0], r[1], r[2], 12, 0, 0);
    assert.strictEqual(TC.egDst(d), r[3], "egDst(" + r[0] + "-" + (r[1] + 1) + "-" + r[2] + ") should be " + r[3]);
});
assert.strictEqual(TC.egDst(new Date(2026, 3, 24, 0, 0, 0)), true, "starts at 00:00 on the last Friday");
assert.strictEqual(TC.egDst(new Date(2026, 3, 23, 23, 59, 0)), false, "not a minute before");
assert.strictEqual(TC.egDst(new Date(2026, 9, 29, 23, 59, 0)), true, "still summer at 23:59 on the last Thursday");
assert.strictEqual(TC.egDst(new Date(2026, 9, 30, 0, 0, 0)), false, "over at midnight");
console.log("ok   Egypt's summer rule matches 2024-2027");

/* the offset reader agrees with the engine on a summer date */
var july = TC.zoneOffset("Africa/Cairo", new Date(2026, 6, 15, 12, 0, 0));
assert.strictEqual(july, 3, "Cairo in July is UTC+3, got " + july);
var jan = TC.zoneOffset("Africa/Cairo", new Date(2026, 0, 15, 12, 0, 0));
assert.strictEqual(jan, 2, "Cairo in January is UTC+2, got " + jan);
console.log("ok   zoneOffset reads the tzdata offset");
