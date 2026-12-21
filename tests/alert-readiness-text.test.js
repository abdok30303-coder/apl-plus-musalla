/* node tests/alert-readiness-text.test.js - v8.9.186
   The Alert Readiness screen, read by an older viewer, and the one marker that was answering the wrong question.
   What this test holds:
     1. The system-alarm line follows the route: not needed on the root-daemon route (no alarm is registered there by
        design, js/prayer-alert.js alarmSyncSystem), off when the alerts are off, ready with a count when alarms are
        registered, and a warning - never a tick - when the alarm route has none.
     2. A count inside an Arabic sentence is written in Arabic-Indic digits; English and French keep Latin ones.
     3. The Arabic of those lines carries no Latin digit and no untranslated English word inside the sentence.
     4. A technical value (the system's own error text, the reason) keeps a line of its own.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var tree = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");
var arRaw = fs.readFileSync(path.join(__dirname, "..", "app", "js", "lang-ar.js"), "utf8");
/* the table writes some keys with \u2022 / \u2713 escapes: decode them before looking a key up */
var ar = arRaw.replace(/\\u([0-9a-fA-F]{4})/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); });

/* 1. the marker's four branches, in the order that makes the last one the warning */
var a = tree.indexOf('var alarmLine = !al ? "" :');
assert(a > 0, "the alarm line is where the test expects it");
var block = tree.slice(a, tree.indexOf('var msg =', a));
var iApi = block.indexOf('✗ System Alarm API: not on this TV');
var iOff = block.indexOf('• System alarms: off with the alerts');
var iDaemon = block.indexOf('• System alarms: not needed');
var iReady = block.indexOf('✓ System alarms: ready ({n} registered)');
var iWarn = block.indexOf('⚠ System alarms: available, but none is registered');
assert(iApi > 0 && iOff > iApi && iDaemon > iOff && iReady > iDaemon && iWarn > iReady, "every state has its own line: " + [iApi, iOff, iDaemon, iReady, iWarn]);
assert.ok(/al\.route === "daemon"/.test(block), "the daemon route is decided by the route the check measured");
assert.ok(/al\.scheduled > 0/.test(block), "and the count decides between ready and warning");
assert.ok(/arN\(al\.scheduled\)/.test(block), "the count goes through the Arabic-digit helper");
assert.ok(!/✓ System Alarm API: available/.test(tree), "the old tick that ignored the route is gone");

/* 2. arN: Arabic-Indic only in Arabic */
var s0 = tree.indexOf("function arN(x) {");
var src = tree.slice(s0, tree.indexOf("\n    }", s0) + 6);
var w = { APL: { lang: "ar" }, String: String };
vm.runInNewContext(src + "\nthis.arN = arN;", w);
assert.strictEqual(w.arN(5), "٥", "five in Arabic: " + w.arN(5));
assert.strictEqual(w.arN(0), "٠", "zero in Arabic: " + w.arN(0));
assert.strictEqual(w.arN(24), "٢٤", "24 in Arabic");
w.APL.lang = "en";
assert.strictEqual(w.arN(5), "5", "English keeps the Latin digit");
w.APL.lang = "fr";
assert.strictEqual(w.arN(7), "7", "French keeps the Latin digit");

/* 3. the Arabic of the readiness lines: no Latin digits, no English left inside a sentence */
function value(key) {
    var re = new RegExp('"' + key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + '": "([^"]*)"');
    var m = re.exec(ar);
    return m ? m[1] : null;
}
[
    "• Alert route: root daemon — the alert plays in the background and the launcher stays closed",
    "• Alert route: system alarm — the launcher opens at the prayer time",
    "• Alert route: off. No alert, and the launcher does not open at the prayer time",
    "Last alert: {k} · was playing: {p} · resumed after: {r}",
    "• Alert Engine Status: Standby (Active 24/7)",
    "• HDMI Audio Route: Recovers automatically on switch",
    "✓ System alarms: ready ({n} registered)",
    "⚠ System alarms: available, but none is registered — no alert while another app is on the screen",
    "• System alarms: not needed — the root service plays the alert",
    "✗ System Alarm API: not on this TV",
    "✓ Root Alert Keeper: Running & Ready",
    "✓ Audio Supervisor: Connected",
    "✓ PulseAudio Sound Socket: Present",
    "✓ Alert Sound Files: Verified & Synced"
].forEach(function (k) {
    var v = value(k);
    assert.ok(v, "Arabic is there for: " + k);
    assert.ok(!/[0-9]/.test(v), "no Latin digit inside an Arabic sentence: " + k + " -> " + v);
    /* a connector or a product name stays as it is (HDMI, PulseAudio); a sentence is not built out of English words */
    assert.ok(!/[A-Za-z]{2,}/.test(v.replace(/\{[a-z]\}/g, "").replace(/HDMI|PulseAudio|USB|TV|IP/g, "")), "no English word left inside the sentence: " + k + " -> " + v);
});
assert.ok(/ديمون/.test(ar) === false || !/مسار التنبيه: ديمون/.test(ar), "the transliterated 'daemon' is gone from the route line");
assert.strictEqual(value("Quran"), "القرآن", "Quran is translated, not left as English inside an Arabic sentence");

/* 4. a technical value keeps its own line */
assert.ok(/APL\.t\("Why:"\) \+ "\\n" \+ String\(st\.why\)/.test(tree), "the reason sits on its own line");
assert.ok(/APL\.t\("Last alarm error:"\) \+ "\\n" \+ String\(al\.lastError\)/.test(tree), "and so does the system's own error text");
assert.ok(!/APL\.t\("Why: \{w\}"/.test(tree), "the old one-line mix is gone");
console.log("ok   alert readiness: the alarm marker follows the route, Arabic sentences carry Arabic digits, technical values keep their own line");
