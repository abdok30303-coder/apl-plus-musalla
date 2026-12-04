/* TV Check: the calibration reads as prayer names with signed minutes (no JSON), the boot line does not claim "not recorded" on a normal
   start (separate files, or ready recorded before the bundle's load), and a nightly-refresh note is not counted as an error. */
"use strict";
var fs = require("fs"), assert = require("assert"), src = fs.readFileSync(__dirname + "/../app/js/tv-check.js", "utf8");
function load(o) {
    o = o || {};
    var errlog = o.errlog || [];
    var g = { APL_BOOT_MS: o.boot, APL_READY_MS: o.ready, APL_BUILD: { version: "8.9.108" }, APL_ERRLOG: { list: function () { return errlog; } },
        Intl: Intl, Date: Date, Math: Math, JSON: JSON, String: String, Object: Object, Array: Array, isFinite: isFinite, performance: { memory: null },
        localStorage: { length: 0, key: function () { return null; }, getItem: function () { return null; }, setItem: function () {} },
        document: { addEventListener: function () {}, createElement: function () { return { style: {}, appendChild: function () {}, setAttribute: function () {} }; } } };
    g.window = g;
    g.APL = { lang: o.lang || "ar", t: function (s) { return s; }, toast: function () {}, digits: function (s) { return s; },
        tx: o.tx || null,
        sys: { pref: function () { return undefined; }, onPref: function () {}, PREVIEW: true, noVetro: function () { return true; } },
        prayer: { tz: function () { return "Africa/Cairo"; }, next: function () { return null; }, calibration: function () { return o.cal || null; } } };
    new Function("window", "document", "setTimeout", "clearTimeout", src)(g, g.document, function () {}, function () {});
    return g.APL.tvCheck;
}
var cal = { v: { fajr: 0, sunrise: 0, dhuhr: 0, asr: -1, maghrib: 2, isha: 0 }, n: 30 };
var ar = load({ cal: cal, boot: 1200, ready: 2600 }).syncChecks().join("\n");
assert.ok(/العصر .*1.* المغرب .*\+2/.test(ar) && /من 30 يوم/.test(ar), "Arabic names and signed minutes:\n" + ar);
assert.ok(!/\{"fajr"/.test(ar), "no raw JSON");
var en = load({ lang: "en", cal: cal, boot: 1200, ready: 2600 }).syncChecks().join("\n");
assert.ok(/Asr .*1.*min/.test(en) && /Maghrib .*\+2/.test(en) && /over 30 days/.test(en), "English names:\n" + en);
var zero = load({ cal: { v: { fajr: 0 }, n: 12 }, boot: 1200, ready: 2600 }).syncChecks().join("\n");
assert.ok(/كل الصلوات بدون فرق/.test(zero), "all zero says so");
/* boot: normal, ready before the bundle load event, no bundle at all, never ready */
assert.ok(/✔ زمن الإقلاع — 1\.4 ثانية/.test(ar), "normal start unchanged");
var early = load({ boot: 3000, ready: 2400 }).syncChecks().join("\n");
assert.ok(/✔ زمن الإقلاع — 2\.4 ثانية من بداية الصفحة/.test(early), "ready before load shows time from the page start:\n" + early);
var nob = load({ boot: 0, ready: 2400 }).syncChecks().join("\n");
assert.ok(/✔ زمن الإقلاع — 2\.4 ثانية من بداية الصفحة/.test(nob), "separate files: " + nob);
var slow = load({ boot: 0, ready: 9000 }).syncChecks().join("\n");
assert.ok(/⚠ زمن الإقلاع — 9\.0 ثانية والحد مرتفع/.test(slow), "a slow start still warns");
var never = load({ boot: 1000, ready: 0 }).syncChecks().join("\n");
assert.ok(/⚠ زمن الإقلاع — الشاشة الرئيسية لسه مجهزتش/.test(never), "never ready warns: " + never);
/* the nightly-refresh note is information, not an error */
var now = Date.now(), note = { t: now, k: "soft-reload", m: "nightly refresh blocked: in use", w: "04:30", n: 1 }, real = { t: now, k: "error", m: "x", w: "a:1", n: 1 };
assert.ok(!/سجل الأخطاء/.test(load({ boot: 1, ready: 2, errlog: [note] }).syncChecks().join("\n")), "a note alone is not a warning");
assert.ok(/سجل الأخطاء — 1 خطأ/.test(load({ boot: 1, ready: 2, errlog: [note, real] }).syncChecks().join("\n")), "only real errors count");
var TC = load({ errlog: [note] });
assert.ok(/^ℹ /.test(TC.errorLines([note])[0]), "the note is marked as information in the list");
console.log("PASS: calibration words, boot line, info vs error");
