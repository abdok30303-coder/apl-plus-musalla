/* node tests/lg-talawat-sources.test.js - every recitation link the launcher ships is a plain mp3, no HLS.
   js/talawat.js keeps two playback paths: an <audio> element for a file and a <video> element for an HLS playlist
   (.m3u8). On a Samsung screen the second one is fine; on webOS nobody has confirmed HLS inside a <video> yet, so the
   honest position is: the branch stays, but nothing shipped uses it. This test is what keeps that statement true - it
   reads the two data files the launcher really loads and fails the day a link that is not an mp3 appears in them. */
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");

function read(name) {
    return fs.readFileSync(path.join(__dirname, "..", "app", "js", name), "utf8");
}

function urls(text) {
    return (text.match(/https?:\/\/[^"\\\s]+/g) || []);
}

var MAJLIS = read("majlis-data.js");
var IBTIHALAT = read("ibtihalat-data.js");
var TALAWAT = read("talawat.js");

/* ---- 1. both data files are there and carry the counts the launcher promises ---- */
assert.ok(/window\.APL_MAJLIS/.test(MAJLIS), "majlis-data.js defines APL_MAJLIS");
assert.ok(/window\.APL_IBTIHALAT/.test(IBTIHALAT), "ibtihalat-data.js defines APL_IBTIHALAT");

var majlis = JSON.parse(MAJLIS.slice(MAJLIS.indexOf("window.APL_MAJLIS = ") + "window.APL_MAJLIS = ".length).replace(/;\s*$/, ""));
var ibt = JSON.parse(IBTIHALAT.slice(IBTIHALAT.indexOf("window.APL_IBTIHALAT = ") + "window.APL_IBTIHALAT = ".length).replace(/;\s*$/, ""));

assert.strictEqual(majlis.reciters.length, 44, "44 reciters in the Majlis source");
var majlisTracks = 0;
majlis.reciters.forEach(function (r) { majlisTracks += (r.tracks || []).length; });
assert.strictEqual(majlisTracks, 14708, "14708 Majlis recordings");

assert.strictEqual(ibt.reciters.length, 28, "28 munshids");
var ibtTracks = 0;
ibt.reciters.forEach(function (r) { ibtTracks += (r.tracks || []).length; });
assert.strictEqual(ibtTracks, 210, "210 munshid recordings");

/* ---- 2. every playable link is an mp3 ---- */
var all = urls(MAJLIS).concat(urls(IBTIHALAT));
var media = all.filter(function (u) { return /^https?:\/\/media\.|^https?:\/\/archive\.org\/download\//.test(u); });
assert.ok(media.length >= 14918, "every recording has a link (" + media.length + ")");
var notMp3 = media.filter(function (u) { return !/\.mp3(\?|$)/i.test(u); });
assert.deepStrictEqual(notMp3.slice(0, 5), [], "every recording link ends in .mp3");

/* ---- 3. no HLS anywhere in the shipped data ---- */
assert.strictEqual((MAJLIS.match(/m3u8/gi) || []).length, 0, "no .m3u8 in majlis-data.js");
assert.strictEqual((IBTIHALAT.match(/m3u8/gi) || []).length, 0, "no .m3u8 in ibtihalat-data.js");

/* ---- 4. the HLS branch in talawat.js is still there, untouched, for the day a source needs it ---- */
assert.ok(/hls/.test(TALAWAT), "talawat.js still knows the HLS path");
assert.ok(/createElement\("video"\)/.test(TALAWAT), "an HLS playlist still goes into a <video>");
assert.ok(/new Audio\(\)/.test(TALAWAT), "a file still goes into an <audio>");

console.log("lg-talawat-sources: ok (" + majlis.reciters.length + " reciters / " + majlisTracks + " + " +
            ibt.reciters.length + " munshids / " + ibtTracks + " links, all mp3, no HLS)");
