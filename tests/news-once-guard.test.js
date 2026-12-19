/* v8.9.166: the What's New dialog can never hide the screen again.

   The only code difference between 8.9.159 (which came up) and 8.9.162 (which hung) was this dialog: every build from
   8.9.148 to 8.9.161 carried build version "8.9.147", so apl.newsSeen matched and it never opened; 8.9.162 was the
   first build with a new number, so it opened with twenty long entries - and an alert sets aria-hidden on every other
   child of <body>, which hides the Home Screen and the background behind it.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var sm = fs.readFileSync(path.join(__dirname, "..", "app", "js", "safe-mode.js"), "utf8");

/* 1. one entry, capped, and it can never stay on the screen */
assert.ok(/var one = list\.length \? String\(list\[0\]\) : "";/.test(sm), "the dialog still shows the whole history");
assert.ok(/if \(one\.length > 700\) one = one\.slice\(0, 700\)/.test(sm), "the message is not capped");
assert.ok(/if \(NEWS_STATE\.keys === NEWS_STATE\.keysAtOpen && APL\.alert\.isOpen && APL\.alert\.isOpen\(\)\) \{/.test(sm),
    "the dialog does not close itself when nothing is pressed");
assert.ok(/if \(\+\+tries < 3\)/.test(sm), "the dialog still comes back a hundred times");
assert.ok(/try \{\s*APL\.alert\(\{ title: APL\.t\("What's New"\), message: text/.test(sm), "the dialog is not wrapped in a try");

/* 2. run the real news text builder: one entry, under the cap */
var a = sm.indexOf("var NEWS_AR = ["), b = sm.indexOf("function newsOnce() {");
assert.ok(a > 0 && b > a, "the news block is found");
var code = sm.slice(a, b) + "\nthis.newsText = newsText; this.count = function () { return newsList().length; };";
var w = { APL: { lang: "ar", t: function (x) { return x; } }, document: { addEventListener: function () {} } };
w.window = w; w.global = w;
vm.runInNewContext(code, w);
var text = w.newsText();
assert.ok(typeof text === "string" && text.length > 0, "no text was produced");
assert.ok(text.length <= 701, "the text is " + text.length + " characters, over the cap");
assert.ok(text.indexOf("\n") < 0, "the text still carries several entries: " + JSON.stringify(text.slice(0, 80)));
var buildVersion = /"version"\s*:\s*"([^"]+)"/.exec(fs.readFileSync(path.join(__dirname, "..", "app", "js", "build.js"), "utf8"))[1];
assert.ok(text.indexOf(buildVersion) > 0, "the first entry is not the current version (" + buildVersion + "): " + JSON.stringify(text.slice(0, 60)));
assert.ok(w.count() > 5, "the list lost its history");

/* 3. and the state is readable from the banner */
assert.ok(/global\.APL_NEWS_STATE = NEWS_STATE;/.test(sm), "the banner cannot read the news state");
var banner = fs.readFileSync(path.join(__dirname, "..", "app", "js", "boot-banner.js"), "utf8");
assert.ok(/line6\.textContent = "news: " \+ news;/.test(banner), "the banner has no news line");

console.log("ok   news: one entry of " + text.length + " chars, capped, self-closing, and the banner can say which");
