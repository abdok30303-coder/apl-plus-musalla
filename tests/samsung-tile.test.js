/* node tests/samsung-tile.test.js - v8.9.342: the tile he asked for - one tile in the apps row that
   opens Samsung's own main screen, on a TV where THIS launcher is the default one.
   What is checked here: the tile is built like every other tile, the press goes through a route chain
   instead of a plain launch, every route's failure is written down, and the answer survives a reload.
   The route that really works on his firmware cannot be proved here - that is a TV check. */
"use strict";
var fs = require("fs"), path = require("path");
var A = path.join(__dirname, "..", "app", "js");
var apps = fs.readFileSync(path.join(A, "apps.js"), "utf8");
var st = fs.readFileSync(path.join(A, "settings-tree.js"), "utf8");

var pass = 0, fail = 0;
function check(name, ok, detail) {
    if (ok) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  " + detail : "")); }
}

check("the tile has an id and a name of its own", /var SAMSUNG_TILE = "apl\.samsunghome";/.test(apps));
check("it is built with the same decorate() as every other tile, and put first in the row",
    /apps\.unshift\(decorate\(\{ id: SAMSUNG_TILE, name: "Samsung", icon: null, tile: "images\/apps\/samsung-home-tile\.png" \}\)\)/.test(apps));
check("its artwork is a real file of the row's own size",
    fs.existsSync(path.join(__dirname, "..", "app", "images", "apps", "samsung-home-tile.png")) &&
    (function () { var d = fs.readFileSync(path.join(__dirname, "..", "app", "images", "apps", "samsung-home-tile.png")); return d.readUInt32BE(16) === 500 && d.readUInt32BE(20) === 300; })());
check("a press on it takes the route chain, not a plain launch",
    /if \(id === SAMSUNG_TILE\) return openSamsungHome\(\);/.test(apps));
check("the first route is the Tizen application manager, which works while this launcher is default",
    /name: "tizen-launch", run: function \(\) \{ return launchApp\(SAMSUNG_HOME\); \}/.test(apps));
check("the second is the root app_launcher", /name: "root-app_launcher"/.test(apps));
check("the third is the alternative Samsung id", /name: "alt-id"/.test(apps) && /SAMSUNG_HOME_ALT = "org\.tizen\.samsung\.applauncher"/.test(apps));
check("each failure is kept and the next route is tried", /return attempt\(i \+ 1\);/.test(apps));
check("when every route fails the promise rejects with the reasons, so the screen says why",
    /Samsung's main screen did not open: \{why\}/.test(apps) && /samsungNote\(false, "", reason\)/.test(apps));
check("the outcome is written where it survives a reload", /localStorage\.setItem\("apl\.samsungHome"/.test(apps));
check("and the Settings row reads it back", /Samsung screen: last attempt/.test(st) && /apl\.samsungHome/.test(st));

console.log((fail ? "FAIL " : "ok ") + "samsung-tile: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
