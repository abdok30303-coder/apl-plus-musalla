/* node tests/error-log-wired.test.js - Settings > Performance > Error Log / Clear Error Log called APL.errorLog.show/clear, which
   nothing defined (so the rows did nothing). tv-check.js now defines them; the dead liveShelf row is gone from the Performance menu. */
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "tv-check.js"), "utf8");
var alerts = [], toasts = [], cleared = 0, log = [];
for (var i = 1; i <= 60; i++) log.push({ t: new Date(2026, 11, 4, 9, i % 60).getTime(), k: "error", m: "boom " + i, w: "x.js:" + i, n: 1 });
var win = { Date: Date, APL_ERRLOG: { list: function () { return log.slice(); }, clear: function () { cleared++; log = []; } }, document: {}, addEventListener: function () {} };
win.window = win;
var APL = { t: function (s) { return s; }, lang: "en", alert: function (o) { alerts.push(o); }, toast: function (m) { toasts.push(m); }, sys: {} };
win.APL = APL;
var ctx = vm.createContext(win); ctx.window = win;
vm.runInContext("(function(window, APL){ var global = window;\n" + src.replace(/^[\s\S]*?\(function \(global\) \{/, "(function () {").replace(/\}\)\(window\);\s*$/, "})();") + "\n})", ctx)(win, APL);
assert.ok(APL.errorLog && typeof APL.errorLog.show === "function" && typeof APL.errorLog.clear === "function", "APL.errorLog.show/clear exist");
APL.errorLog.show();
assert.strictEqual(alerts.length, 1, "show opens one alert");
var lines = alerts[0].message.split("\n");
assert.strictEqual(lines.length, 50, "the last 50, got " + lines.length);
assert.ok(/boom 60/.test(lines[0]) && /^\d\d\/\d\d \d\d:\d\d · /.test(lines[0]), "newest first, with its time: " + lines[0]);
APL.errorLog.clear();
assert.strictEqual(cleared, 1, "clear empties the log"); assert.strictEqual(toasts.length, 1);
APL.errorLog.show();
assert.ok(/No errors recorded|مفيش أخطاء/.test(alerts[1].message), "empty log says so");
var tree = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");
assert.ok(!/toggle\([^\n]*"liveShelf"/.test(tree), "the dead Live Shelf row is hidden (liveshelf.js is neutralised in this build)");
console.log("ok   Error Log shows the last 50 with time, clear works, the dead liveShelf row is gone");
["Error Report", "Export Report to USB", "Alert Keeper Health"].forEach(function (k) { assert.ok(tree.indexOf('APL.t("' + k + '")') < 0, "dead row hidden: " + k); });
assert.ok(tree.indexOf('APL.t("Error Log")') > 0 && tree.indexOf('APL.t("Clear Error Log")') > 0, "Error Log and Clear stay");
console.log("ok   the three dead report rows are hidden; Error Log and Clear stay");
