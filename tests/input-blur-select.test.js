/* node tests/input-blur-select.test.js - a text box closes on blur only if focus really left it for 250 ms; the picture-link box selects its old value. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path");
function rd(f) { return fs.readFileSync(path.join(__dirname, "..", "app", "js", f), "utf8"); }
var GUARD = /addEventListener\("blur", function \(\) \{ setTimeout\(function \(\) \{ if \(document\.activeElement !== input\) finish\(true\); \}, 250\); \}\)/g;
assert.strictEqual((rd("settings-tree.js").match(GUARD) || []).length, 2, "city search + picture link");
assert.strictEqual((rd("folders.js").match(GUARD) || []).length, 1);
assert.strictEqual((rd("profiles.js").match(GUARD) || []).length, 1);
["settings-tree.js", "folders.js", "profiles.js"].forEach(function (f) { assert.ok(!/addEventListener\("blur", function \(\) \{ setTimeout\(function \(\) \{ finish\(true\); \}, 0\)/.test(rd(f)), f + " has no instant blur-save"); });
var st = rd("settings-tree.js"), w = st.slice(st.indexOf("function askWallpaperUrl")); assert.ok(/input\.select\(\)/.test(w.slice(0, 2500)), "picture link selects");
console.log("ok   text boxes: blur guarded, picture link selects");
