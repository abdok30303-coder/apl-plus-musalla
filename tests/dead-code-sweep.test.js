/* node tests/dead-code-sweep.test.js - v8.9.378
   Inventory (main, 30 Dec): a function with no caller and no reference goes. Sixteen were found by sweeping every script
   for a name that appears exactly once (its own definition), and removed. What this test holds: none of them is back, and
   every script still parses.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var dir = path.join(__dirname, "..", "app", "js");
var files = fs.readdirSync(dir).filter(function (f) { return /\.js$/.test(f) && f !== "app.bundle.js" && f !== "bg-daemon.js" && !/^lang-/.test(f); });
var all = files.map(function (f) { return fs.readFileSync(path.join(dir, f), "utf8"); }).join("\n");
/* v8.9.378: hookRadio and clearDimmingWanted are IIFEs - they run at load, so they are not dead and they stay. */
files.forEach(function (f) { new vm.Script(fs.readFileSync(path.join(dir, f), "utf8")); });
["quranRecs", "lastRecord", "alertsStillThere", "toggleBgPlay", "hoOK", "snip", "drawHeirs",
 "pairAskOverLocal", "userChoseWeather", "weatherOptions", "userChoseCity", "bmHas", "timesStrip", "openTasbih",
 "storedGameError", "bootstrapDiagnostic"]
    .forEach(function (n) {
        assert.ok(!new RegExp("function\\s+" + n + "\\s*\\(").test(all), "still defined: " + n);
        assert.ok(!new RegExp("(^|[^.\\w$])" + n + "\\s*\\(").test(all), "still called: " + n);
    });
console.log("dead-code-sweep: ok");
