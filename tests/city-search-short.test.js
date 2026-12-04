/* node tests/city-search-short.test.js - a city search under 2 letters keeps the box open and says so. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path");
var st = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");
var f = st.slice(st.indexOf("function searchCity"), st.indexOf("function askWallpaperUrl"));
assert.ok(/ok && q\.length < 2\) \{ APL\.toast\(APL\.t\("Type at least 2 letters"\)/.test(f), "toast on short text");
assert.ok(f.indexOf("q.length < 2") < f.indexOf("done = true"), "checked before the box is closed");
assert.ok(/if \(ok\) lookupCity\(q\)/.test(f), "same search for 2+ letters");
assert.ok(/Type at least 2 letters": "/.test(fs.readFileSync(path.join(__dirname, "..", "app", "js", "lang-ar.js"), "utf8")), "Arabic text");
console.log("ok   city search: short text is told, box stays");
