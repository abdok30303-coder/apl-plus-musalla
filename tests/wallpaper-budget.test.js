/* node tests/wallpaper-budget.test.js - the Home-screen wallpaper budget: every picture 350 KB or less, except three
   kept at their original quality on purpose, and the rotation holds one picture in memory at a time. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
var dir = path.join(__dirname, "..", "app", "images", "wallpapers");
var files = fs.readdirSync(dir).filter(function (f) { return /\.webp$/i.test(f); });
assert.ok(files.length >= 40, "the wallpapers are all there (" + files.length + ")");
var LIMIT = 350 * 1024, KEEP = { "wp02.webp": 1, "wp09.webp": 1, "wp31-kaaba.webp": 1 };
var over = [];
var total = 0;
files.forEach(function (f) {
    var s = fs.statSync(path.join(dir, f)).size;
    total += s;
    if (s > LIMIT && !KEEP[f]) over.push(f + " " + s);
});
assert.deepStrictEqual(over, [], "every picture is inside the 350 KB budget: " + over.join(", "));
assert.ok(total < 10.5 * 1024 * 1024, "and the whole set stays under 10.5 MB (" + Math.round(total / 1024) + " KB)");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "home-wallpapers.js"), "utf8");
assert.ok(/layers = \[el\("div", "saver__img"\), el\("div", "saver__img"\)\]/.test(fs.readFileSync(path.join(__dirname, "..", "app", "js", "screensaver.js"), "utf8")), "the screen saver crossfades two layers, not a list of pictures");
assert.ok(!/new Image\(\)[\s\S]{0,200}LIST\.forEach/.test(src), "the Home Screen does not preload the whole rotation into memory");
console.log("ok   the wallpaper budget holds, and only one picture is held at a time");
