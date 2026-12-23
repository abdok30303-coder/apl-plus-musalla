/* node tests/lg-guards.test.js - every LG guard is still in the tree after a merge.
   The LG work lives on feat/lg-webos while the Samsung line moves on main, so the branch is merged with main regularly. A merge
   that quietly takes main's copy of a file would drop an LG fix without any test failing, because the LG tests each exercise one
   feature. This test names the marker of every LG guard and fails when one disappears. It is deliberately a static check: it is
   the last line, not a substitute for the per-feature tests next to it. */
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
var ROOT = path.join(__dirname, "..");

var GUARDS = {
    "app/js/webos-tizen.js": [
        "APL_WEBOS",                                  // the layer's own call surface (8.9.208+)
        "applicationManager/close",                   // closing an app on webOS
        "listRunningApps",                            // the running-apps list
        "tvpower/power/turnOffScreen",                // screen off (8.9.212)
        "com.webos.app.hdmi"                          // HDMI inputs are apps (8.9.205)
    ],
    "app/js/system.js": [
        "Not on this screen (LG)",                    // root features name the limit (8.9.207)
        "function closeApps",                         // closing apps through the manager (8.9.208)
        "com.webos.app.settings",                     // the screen's own settings (8.9.213)
        "var noVetro = !!global.IS_WEBOS",            // no root is known up front (8.9.209)
        "APL.dim.black(true)"                         // sleep blacks the picture out itself (8.9.267)
    ],
    "app/js/sources.js": ['global.IS_WEBOS && c.type === "HDMI"'],
    "app/js/switcher.js": ["sys.closeApps"],
    "app/js/search.js": ["canClose"],
    "app/js/settings.js": ["vetroMissingText"],
    "app/js/settings-tree.js": ["vetroUnlessLG", "lgPrune", "LG_GONE", "lgAlertNote"],        // 8.9.267: the rows that cannot work on webOS are not built
    "app/js/kid-limits.js": ["العدّاد بيمشي والتطبيق مفتوح بس"],
    "app/js/controlcenter.js": ["The screen's own settings are open.", "var DIM_MAX = 70", "function dimBlack"],   // 8.9.267: brightness is a real dim layer on LG
    "app/js/backup.js": ["function isLG()"],
    "app/js/updater.js": ["isLG()", "lg-repo", "staged-no-manifest"],
    "app/js/launcher.js": ["v8.9.208 (LG)"],
    "app/js/talawat.js": ["function majlisTracks(rec, done)"]            // 8.9.267: the majlis catalogue ships split, one file per reciter
};

var missing = [];
Object.keys(GUARDS).forEach(function (file) {
    var full = path.join(ROOT, file);
    assert.ok(fs.existsSync(full), file + " exists");
    var src = fs.readFileSync(full, "utf8");
    GUARDS[file].forEach(function (marker) {
        if (src.indexOf(marker) < 0) missing.push(file + " :: " + marker);
    });
});

assert.deepStrictEqual(missing, [], "LG guards missing after a merge:\n  " + missing.join("\n  "));

/* the bundle must be built from these sources: a guard in a file that never ships is not a guard */
var bundle = fs.readFileSync(path.join(ROOT, "app", "js", "app.bundle.js"), "utf8");
["Not on this screen (LG)", "closeApps", "vetroMissingText"].forEach(function (marker) {
    assert.ok(bundle.indexOf(marker) >= 0, "the shipped bundle carries " + marker);
});

console.log("lg-guards: ok (" + Object.keys(GUARDS).length + " files)");
