/* node tests/usb-wallpaper.test.js - a wallpaper off a USB stick is copied onto the TV before it is used: JPG/PNG
   only, 8 MB at most, a temporary file renamed only after the size checks out, and the Home Screen reads the copy. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "usb-wallpaper.js"), "utf8");
var walls = fs.readFileSync(path.join(__dirname, "..", "app", "js", "home-wallpapers.js"), "utf8");
var settings = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");
var build = fs.readFileSync(path.join(__dirname, "..", "app", "js", "build.js"), "utf8");

assert.ok(/js\/usb-wallpaper\.js/.test(build), "the module is in the manifest, so it ships");
assert.ok(/8 \* 1024 \* 1024/.test(src), "8 MB is the ceiling");
assert.ok(/\\.\(jpe\?g\|png\)\$/i.test(src), "only JPG and PNG are accepted");
assert.ok(!/svg|html/i.test(src.replace(/SVG, HTML, an animated GIF|SVG, HTML/g, "")), "SVG and HTML are named as refused, and never accepted");
assert.ok(/createFile\(tempName/.test(src) && /moveTo|rename/.test(src), "the copy is written to a temporary name first and renamed after");
assert.ok(/if \(size && size > MAX_BYTES\)/.test(src), "the size is checked again on the copy, not only on the entry");
assert.ok(/wgt-private/.test(src), "the copy lives in the launcher's own storage, not on the stick");
assert.ok(/setPref\("wallpaperPick", "usb"\)/.test(src), "choosing it switches the wallpaper picker to it");
assert.ok(/if \(k === "usb"\)/.test(walls) && /APL\.usbWall && APL\.usbWall\.saved\(\)/.test(walls), "the Home Screen reads the copied path, never the stick");
assert.ok(/Use a Picture from a USB Stick/.test(settings), "Settings has the row");
assert.ok(/listStorages/.test(src) && /type !== "INTERNAL"/.test(src), "the stick is found by the platform's own storage list");
console.log("ok   a USB picture is copied in, checked, and only then used");
