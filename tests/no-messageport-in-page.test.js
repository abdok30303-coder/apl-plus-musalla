/* v8.9.170 (owner, 19 Dec 2026): «مفيش sendMessage في الصفحة خالص».

   On this firmware a message sent to a service that is not reading is a synchronous call that does not return: the
   main thread stops and the screen keeps its last frame. The launcher page therefore opens no service port at all -
   this checks the shipped page, every script in app/js (the bundle included) and index.html.

   It also checks the other direction, so the test cannot pass for a wrong reason: app/bridge/service.js is a service
   and still has to use the message-port API.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path");
var APP = path.join(__dirname, "..", "app");

var FORBIDDEN = [
    [/sendMessage/, "a message on a service port"],
    [/addMessagePortListener/, "a listener on a service port"],
    [/request[A-Za-z]*MessagePort/, "a request for a service port"],
    [/tizen\.messageport/, "the message-port API"]
];

var files = [];
if (fs.existsSync(path.join(APP, "index.html"))) files.push(path.join(APP, "index.html"));
fs.readdirSync(path.join(APP, "js")).filter(function (n) { return /\.js$/.test(n); })
  .forEach(function (n) { files.push(path.join(APP, "js", n)); });
assert.ok(files.length > 10, "the page files were not found (" + files.length + ")");

var bad = [];
files.forEach(function (f) {
    fs.readFileSync(f, "utf8").split("\n").forEach(function (line, i) {
        FORBIDDEN.forEach(function (pair) {
            if (pair[0].test(line)) bad.push(path.relative(APP, f) + ":" + (i + 1) + " " + pair[1] + " -> " + line.trim().slice(0, 110));
        });
    });
});
assert.deepStrictEqual(bad.slice(0, 8), [], "the page still uses the service port:\n  " + bad.join("\n  "));

/* the bundle is the shipped code: it must be the one the sources produce */
var bundle = fs.readFileSync(path.join(APP, "js", "app.bundle.js"), "utf8");
assert.ok(bundle.length > 1000000, "the bundle is missing or too small");
assert.ok(!/sendMessage|addMessagePortListener|request[A-Za-z]*MessagePort|tizen\.messageport/.test(bundle),
    "the bundle still carries the service-port code (a stale bundle)");

/* and the service itself keeps its port API, or this test would pass on a page with nothing to check */
var service = fs.readFileSync(path.join(APP, "bridge", "service.js"), "utf8");
assert.ok(/addMessagePortListener/.test(service), "app/bridge/service.js no longer has addMessagePortListener");

/* no launch of a service from the boot path: every launchAppControl is a user action and says so */
var launches = [];
files.forEach(function (f) {
    fs.readFileSync(f, "utf8").split("\n").forEach(function (line, i) {
        if (/launchAppControl\s*\(/.test(line) && !/gate-allow: user action/.test(line)) {
            launches.push(path.relative(APP, f) + ":" + (i + 1) + " -> " + line.trim().slice(0, 110));
        }
    });
});
assert.deepStrictEqual(launches, [], "an unmarked launchAppControl is in the page:\n  " + launches.join("\n  "));

console.log("ok   page: no service-port API in " + files.length + " files or in the bundle; the service keeps its own; every launch is a user action");
