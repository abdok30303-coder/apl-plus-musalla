/* node tests/lg-build-assets.test.js - the LG build carries every file the pages read.
   v8.9.194 and earlier cut data/riyad, data/tafsir, data/tafsir-muyassar and data/hekam/sec_*.json out of the
   LG package for weight, and deleted every sound over 200 KB. The pages that read them opened empty on the TV:
   the Hadith page fetched data/riyad/riyad.json and got a 404, the wisdom page fetched data/hekam/sec_*.json and
   got a 404, and the adhan and the Ramadan cannon had no sound. This test builds the real LG preview with
   tools/make-webos.py and compares it with app/, so a missing file fails here instead of on the TV. */
"use strict";
var fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert"), cp = require("child_process");

var ROOT = path.join(__dirname, "..");
var APP = path.join(ROOT, "app");
var BUILD = path.join(__dirname, "..", "tools", "make-webos.py");
var src = fs.readFileSync(BUILD, "utf8");

/* ---- 0. the TV loads one file: app/js/app.bundle.js must hold the sources as they are now ---- */
var drift = cp.spawnSync("python3", [path.join(ROOT, "tools", "make-bundle.py"), "--check"], { cwd: ROOT, encoding: "utf8" });
assert.strictEqual(drift.status, 0,
    "app/js/app.bundle.js is in sync with js/build.js (run: python3 tools/make-bundle.py)\n" + (drift.stdout || "") + (drift.stderr || ""));

/* ---- 1. the build script must not drop or delete anything the app reads ---- */
var dropBlock = /DROP = \(([\s\S]*?)\)/.exec(src);
assert.ok(dropBlock, "DROP found in make-webos.py");
var dropped = (dropBlock[1].match(/"[^"]+"/g) || []).map(function (s) { return s.slice(1, -1); });
dropped.forEach(function (d) {
    assert.ok(!/^data\//.test(d), "make-webos.py must not drop " + d + " - the pages read it");
    assert.ok(!/^sounds\//.test(d), "make-webos.py must not drop " + d + " - the adhan and the alerts read it");
});

var pruneBody = /def prune\(dst\):([\s\S]*?)\n(?=#|def )/.exec(src);
assert.ok(pruneBody, "prune() found in make-webos.py");
["os.remove", "shutil.rmtree"].forEach(function (call) {
    assert.ok(pruneBody[1].indexOf(call) === -1, "prune() must not delete anything (found " + call + ")");
});

/* ---- 2. build the real preview and compare it with app/ ---- */
var out = fs.mkdtempSync(path.join(os.tmpdir(), "lg-assets-"));
try {
    cp.execFileSync("python3", [BUILD, "--preview", out], { cwd: ROOT, stdio: "pipe" });
    var built = path.join(out, "app");

    function walk(dir, base, acc) {
        fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
            var rel = base ? base + "/" + e.name : e.name;
            if (e.isDirectory()) walk(path.join(dir, e.name), rel, acc);
            else acc.push(rel);
        });
        return acc;
    }
    var appFiles = walk(APP, "", []).sort();
    var builtFiles = walk(built, "", []).sort();
    var builtSet = new Set(builtFiles);

    /* everything under data/ and sounds/ must be there, file for file */
    ["data", "sounds"].forEach(function (dir) {
        var want = appFiles.filter(function (f) { return f.indexOf(dir + "/") === 0; });
        assert.ok(want.length > 0, "app/" + dir + " has files");
        var missing = want.filter(function (f) { return !builtSet.has(f); });
        assert.deepStrictEqual(missing, [], "every app/" + dir + " file is in the LG build; missing: " + missing.slice(0, 5).join(", "));
    });

    /* the Tizen-only things stay out */
    ["config.xml", "background", "bridge", "native", "js/keys.local.js"].forEach(function (f) {
        assert.ok(!builtSet.has(f), "the LG build leaves out " + f);
    });

    /* the four collections the pages open by name */
    ["data/riyad/riyad.json", "data/riyad/widget.json", "data/hekam/sections.json",
     "data/hekam/excerpts.json", "data/tafsir/1.json", "data/tafsir-muyassar/1.json"].forEach(function (f) {
        assert.ok(builtSet.has(f), "the LG build has " + f);
    });

    /* every section listed in the wisdom index is in the package */
    var sections = JSON.parse(fs.readFileSync(path.join(built, "data", "hekam", "sections.json"), "utf8"));
    var list = sections.sections || sections.secs || sections;
    assert.ok(Array.isArray(list) && list.length > 0, "sections.json lists sections");
    list.forEach(function (s) {
        var file = typeof s === "string" ? s : (s.file || s.f);
        assert.ok(file, "a section has a file name");
        assert.ok(builtSet.has("data/hekam/" + file), "section file in the package: " + file);
    });

    /* ---- 3. every static asset path written in the code exists in the build ---- */
    var code = walk(path.join(APP, "js"), "", []).filter(function (f) { return /\.js$/.test(f) && f !== "app.bundle.js"; })
        .map(function (f) { return fs.readFileSync(path.join(APP, "js", f), "utf8"); }).join("\n");
    code += fs.readFileSync(path.join(APP, "index.html"), "utf8");
    var re = /["']((?:data|sounds|images|css|fonts)\/[A-Za-z0-9_.\-\/]+\.(?:json|wav|mp3|webp|png|jpg|jpeg|svg|css|woff2?))["']/g, m2, seen = {};
    while ((m2 = re.exec(code))) seen[m2[1]] = 1;
    var paths = Object.keys(seen);
    assert.ok(paths.length > 50, "the scan finds the asset paths the code writes (" + paths.length + ")");
    /* a path the code names but app/ does not hold is optional by design (the user's own sounds: the launcher
       plays sounds/navigate.wav only "if it is there"), so only a file the app really ships can be lost. */
    var appSet = new Set(appFiles);
    var absent = paths.filter(function (p) { return appSet.has(p) && !builtSet.has(p); });
    /* images/settings-icon.png and friends exist; anything the code names and the package lacks is a 404 on the TV */
    assert.deepStrictEqual(absent, [], "every static asset path in the code is in the LG build; absent: " + absent.slice(0, 8).join(", "));

    console.log("lg-build-assets: ok (" + builtFiles.length + " files, " + paths.length + " asset paths checked)");
} finally {
    fs.rmSync(out, { recursive: true, force: true });
}
