/* node tests/dst-rules.test.js - the launcher's own summer-time rules (js/dst-rules.js) and their use in prayer.js.
   Acceptance: with a device whose time-zone database is OLD (no Egyptian summer time), prayer times do not move. */
"use strict";
var fs = require("fs"), assert = require("assert"), vm = require("vm");
var dir = __dirname + "/../app/js/";
var win = { APL: {}, Date: Date }; win.window = win;
vm.runInNewContext(fs.readFileSync(dir + "dst-rules.js", "utf8"), win);
var R = win.APL.dstRules;

/* 1. the dates the panel gave (noon local) */
function noonUtc(iso, off) { var p = iso.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2], 12, 0, 0) - off * 60000; }
assert.strictEqual(R.offsetMin("Africa/Cairo", noonUtc("2026-04-24", 180)), 180, "Egypt 2026-04-24 = +180");
assert.strictEqual(R.offsetMin("Africa/Cairo", noonUtc("2026-10-30", 120)), 120, "Egypt 2026-10-30 = +120");
assert.strictEqual(R.offsetMin("Africa/Cairo", noonUtc("2026-04-23", 120)), 120, "the day before the start is still +120");
assert.strictEqual(R.offsetMin("Africa/Cairo", noonUtc("2026-10-29", 180)), 180, "the last Thursday is still summer");
assert.strictEqual(R.offsetMin("Asia/Beirut", noonUtc("2026-03-28", 120)), 120, "Lebanon 2026-03-28 = +120");
assert.strictEqual(R.offsetMin("Asia/Beirut", noonUtc("2026-03-29", 180)), 180, "Lebanon 2026-03-29 = +180");
["Asia/Amman", "Asia/Damascus"].forEach(function (z) {
    assert.strictEqual(R.offsetMin(z, Date.UTC(2026, 0, 15, 9)), 180, z + " January +180"); assert.strictEqual(R.offsetMin(z, Date.UTC(2026, 6, 15, 9)), 180, z + " July +180");
});
assert.strictEqual(R.offsetMin("Europe/Paris", Date.UTC(2026, 6, 1)), null, "no rule: the device decides");
assert.strictEqual(R.offsetMin("Africa/Cairo", Date.UTC(2020, 6, 1)), null, "before 2023: the device decides");
assert.strictEqual(R.offsetMin("Africa/Cairo", NaN), null);
console.log("ok   the panel's dates (Egypt, Lebanon, Jordan, Syria)");

/* 2. the rules against this engine's own database: daily noon samples 2023-2030, and every half hour around each transition */
function icu(zone, ms) {
    var f = icu.f[zone] || (icu.f[zone] = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    var o = {}; f.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; });
    return Math.round((Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour % 24, +o.minute, +o.second) - Math.floor(ms / 1000) * 1000) / 60000);
}
icu.f = {};
var bad = [], n = 0, z;
R.zones().forEach(function (zone) {
    for (var t = Date.UTC(2023, 0, 1); t < Date.UTC(2031, 0, 1); t += 86400000) { n++; if (R.offsetMin(zone, t + 3600000 * 9) !== icu(zone, t + 3600000 * 9)) bad.push(zone + " " + new Date(t).toISOString()); }
});
["Africa/Cairo", "Asia/Beirut"].forEach(function (zone) {
    for (var y = 2023; y <= 2030; y++) [2, 3, 9].forEach(function (mo) {
        for (var t = Date.UTC(y, mo, 20); t < Date.UTC(y, mo, 31, 23); t += 1800000) { n++; if (R.offsetMin(zone, t) !== icu(zone, t)) bad.push(zone + " " + new Date(t).toISOString()); }
    });
});
assert.deepStrictEqual(bad.slice(0, 5), [], "rules differ from the engine's database at " + bad.length + " samples");
console.log("ok   rules equal the engine's database over 2023-2030 (" + n + " samples, incl. every half hour at the transitions)");

/* 3. prayer.js with a device whose database is OLD: Egypt has no summer time there. Times must not move. */
var src = fs.readFileSync(dir + "prayer.js", "utf8");
function grab(re, n) { var m = re.exec(src); assert.ok(m, n + " found"); return m[0]; }
var parts = grab(/    function ruleOffset\(d\) \{[\s\S]*?\n    \}\n/, "ruleOffset") + grab(/    function cairoParts\(when\) \{[\s\S]*?\n    \}\n/, "cairoParts") +
    grab(/    function cairoOffset\(when\) \{[\s\S]*?\n    \}\n/, "cairoOffset") + grab(/\n    function at\(dayIso, hhmm\) \{[\s\S]*?\n    \}\n/, "at");
function build(zone, withRules, oldFmt) {
    var A = { dstRules: withRules ? R : undefined };
    /* an old device: the zone is a fixed +2 (Egypt) / +2 (Lebanon) with no summer time */
    var fmt = { formatToParts: function (d) { var x = new Date(d.getTime() + oldFmt * 60000); var v = { year: x.getUTCFullYear(), month: x.getUTCMonth() + 1, day: x.getUTCDate(), hour: x.getUTCHours(), minute: x.getUTCMinutes(), second: x.getUTCSeconds() };
        return Object.keys(v).map(function (k) { return { type: k, value: String(v[k]) }; }); } };
    return new Function("global", "APL", "tz", "fmtFor", parts + "\nreturn { at: at, offset: cairoOffset, parts: cairoParts };")({ Date: Date }, A, function () { return zone; }, function () { return fmt; });
}
var oldEg = build("Africa/Cairo", false, 120), newEg = build("Africa/Cairo", true, 120);
assert.strictEqual(oldEg.at("2026-07-01", "12:00").toISOString(), "2026-07-01T10:00:00.000Z", "control: an old device alone puts Egypt's noon an hour late (+2)");
assert.strictEqual(newEg.at("2026-07-01", "12:00").toISOString(), "2026-07-01T09:00:00.000Z", "with the launcher's rules: noon Cairo in July = 09:00Z (+3), whatever the device says");
assert.strictEqual(newEg.at("2026-04-24", "12:00").toISOString(), "2026-04-24T09:00:00.000Z"); assert.strictEqual(newEg.at("2026-10-30", "12:00").toISOString(), "2026-10-30T10:00:00.000Z");
assert.strictEqual(newEg.at("2026-12-04", "12:00").toISOString(), "2026-12-04T10:00:00.000Z", "winter unchanged");
var p = newEg.parts(new Date(Date.UTC(2026, 6, 1, 21, 30)));
assert.strictEqual(p.d + "/" + p.H + ":" + p.M, "2/0:30", "the city's own clock: 21:30Z in July is 00:30 of the NEXT day in Cairo (+3)");
var oldLb = build("Asia/Beirut", false, 120), newLb = build("Asia/Beirut", true, 120);
assert.strictEqual(newLb.at("2026-03-28", "12:00").toISOString(), "2026-03-28T10:00:00.000Z"); assert.strictEqual(newLb.at("2026-03-29", "12:00").toISOString(), "2026-03-29T09:00:00.000Z");
assert.strictEqual(oldLb.at("2026-07-01", "12:00").toISOString(), "2026-07-01T10:00:00.000Z", "control: old device, Lebanon summer wrong");
assert.strictEqual(newLb.at("2026-07-01", "12:00").toISOString(), "2026-07-01T09:00:00.000Z");
/* a zone with no rule keeps using the device */
var oth = build("Asia/Riyadh", true, 180); assert.strictEqual(oth.at("2026-07-01", "12:00").toISOString(), "2026-07-01T09:00:00.000Z", "no rule: the device's +3 stands");
/* a device that is RIGHT gives the same answers as the rules (nothing moves where the device is already correct) */
var goodDev = build("Africa/Cairo", false, 180); assert.strictEqual(goodDev.at("2026-07-01", "12:00").toISOString(), newEg.at("2026-07-01", "12:00").toISOString(), "a correct device and the rules agree");
console.log("ok   prayer.js: an old device's database no longer moves the times; a correct device is unchanged");
