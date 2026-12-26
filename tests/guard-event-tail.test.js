/* node tests/guard-event-tail.test.js - v8.9.316
   The guard writes why= with every event: why=hdmi-foreground when the screen is on an input, and
   why=foreground-busy fg=<app> when another app is in front. The screen dropped that tail and
   printed one sentence for both, so "the launcher was closed and left off" could not be told apart
   from "an input is open" - the one thing that decides whether the switch worked. This runs the
   real guardEventText out of js/settings-tree.js. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");
var a = SRC.indexOf("function guardEventText(line) {");
assert.ok(a > 0, "guardEventText is where the test expects it");
var b = SRC.indexOf("\n    function ", a + 10);
assert.ok(b > a, "and its end");
var fn = SRC.slice(a, b);

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail !== undefined ? "  ->  " + detail : "")); }
}

var ctx = { APL: { t: function (s) { return s; } } };
vm.runInNewContext(fn + "\n;this.guardEventText=guardEventText;", ctx);
var text = ctx.guardEventText;

var held = text("2026-12-25 10:30:30 launcher-held why=hdmi-foreground");
check("the event time is kept", /^2026-12-25 10:30:30: /.test(held), held);
check("the reason is still said in words", held.indexOf("the launcher was closed and left off (something else is on the screen)") > 0, held);
check("and the tail that says an input is open is shown", /why=hdmi-foreground/.test(held), held);

var busy = text("2026-12-25 11:57:50 launcher-held why=foreground-busy fg=org.tizen.youtube");
check("another app in front is told apart from an input", /why=foreground-busy fg=org\.tizen\.youtube/.test(busy), busy);
check("the two events no longer read the same", held !== busy, held + " | " + busy);

var relaunch = text("2026-12-25 10:30:31 launcher-relaunched fg=none");
check("a relaunch keeps its own words and its tail", /the launcher was closed and revived/.test(relaunch) && /fg=none/.test(relaunch), relaunch);

var unknown = text("2026-12-25 10:35:12 something-new why=x");
check("an unknown reason is shown as it is, with its tail", /something-new/.test(unknown) && /why=x/.test(unknown), unknown);

var plain = text("not a timestamped line");
check("a line that is not an event comes back untouched", plain === "not a timestamped line", plain);

var noTail = text("2026-12-25 10:30:30 guard-started");
check("an event with no tail gets no empty separator", noTail === "2026-12-25 10:30:30: guard started", noTail);

console.log((fail ? "FAIL " : "") + "guard-event-tail: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
