/* node tests/hekam-list-font.test.js - v8.9.148 (user, 19 Dec 2026): the wisdoms on the Hekam page were set at 24px,
   a phone size on a television, and asked to follow the window instead. The size is now a share of the window (with a
   floor and a ceiling), set per render on the list, with a CSS clamp() as the fallback for engines that have it and a
   plain 30px for engines that do not. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
function read(p) { return fs.readFileSync(path.join(__dirname, "..", "app", p), "utf8"); }
var css = read("css/custom.css");
var page = read("js/prayer-page.js");

/* ---- the stylesheet ---- */
assert.ok(!/\.hekam__text \{ font-size: 24px;/.test(css), "the old 24px is gone");
assert.ok(/\.hekam__text \{ font-size: 30px; font-size: clamp\(30px, 2\.4vh \+ 0\.9vw, 62px\);/.test(css),
    "a 30px fallback, then a window-relative clamp()");
assert.ok(/font-size: var\(--hk-fs, clamp\(30px, 2\.4vh \+ 0\.9vw, 62px\)\)/.test(css), "and the value the page sets wins");
assert.ok(/\.hekam__badge \{ font-size: 19px; font-size: clamp\(19px, 1\.1vh \+ 0\.45vw, 30px\);/.test(css),
    "the badge follows the window too");

/* ---- the page: the size it sets, on the windows a TV really has ---- */
var a = page.indexOf("var winW = global.innerWidth || 1920");
var b = page.indexOf("pageItems.forEach(function (it) {", a);
assert.ok(a > 0 && b > a, "the size is set where the list is built");
var start = page.lastIndexOf("try {", a);
assert.ok(start > 0, "the block starts with its try");
var code = page.slice(start, b);
function sizeAt(w, h) {
    var ctx = { global: { innerWidth: w, innerHeight: h }, Math: Math };
    vm.runInNewContext(code.replace(/list\.style\.setProperty\("--hk-fs", fs \+ "px"\);/, "RESULT = fs;"), ctx);
    return ctx.RESULT;
}
assert.strictEqual(sizeAt(1920, 1080), 43, "1080p: 43px (was 24)");
assert.strictEqual(sizeAt(1280, 720), 30, "720p: the 30px floor, never smaller");
assert.strictEqual(sizeAt(3840, 2160), 62, "4K: the 62px ceiling");
var mid = sizeAt(2560, 1440);
assert.ok(mid > 43 && mid < 62, "1440p sits between: " + mid + "px");
/* it grows with the window, never the other way round */
assert.ok(sizeAt(3840, 2160) > sizeAt(1920, 1080) && sizeAt(1920, 1080) >= sizeAt(1280, 720), "bigger window, bigger type");
console.log("ok   hekam list: 43px at 1080p, 30px floor at 720p, 62px ceiling at 4K, from the window");
