/* node tests/native-helper-packaged.test.js - v8.9.379 (main, 31 Dec): the compiled helper ships on purpose, and the
   packager now says what it does.

   Before this release tools/build-wgt.py listed native/APLSourceHandoff.dll in EXCLUDE_NAMES, and _skip compared the
   whole path inside the package against a set of bare file names - so the name never matched, and the dll shipped in
   every .wgt (v8.9.378 carries it: 13,312 bytes, plus its runtime config, 224 bytes) while the comment above the list
   and the changelog both said it was out. One line, two faults: the list could not exclude a file in a subfolder at
   all, and the sentence describing it was false.

   The helper stays in the package because app/bridge/service.js runs it from res/wgt/native/ to send the source
   request in an EFL animator frame. A package without it answers "native-helper-missing" (exit 127) for ever, so
   dropping it would break the only caller. The two files below are held together: the bridge's path, and the packager
   that has to carry it. */
"use strict";
var fs = require("fs"), path = require("path"), cp = require("child_process");
var R = path.join(__dirname, "..");
var build = fs.readFileSync(path.join(R, "tools", "build-wgt.py"), "utf8");
var treeGate = fs.readFileSync(path.join(R, "tools", "check-package-tree.py"), "utf8");
var bridge = fs.readFileSync(path.join(R, "app", "bridge", "service.js"), "utf8");

var pass = 0, fail = 0;
function check(name, ok, detail) {
    if (ok) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  " + detail : "")); }
}

/* 1. what _skip really does, run against the real module - not a reading of its text */
function skipOf(rel) {
    var code = "import importlib.util as u,sys;" +
        "s=u.spec_from_file_location('bw','tools/build-wgt.py');m=u.module_from_spec(s);s.loader.exec_module(m);" +
        "print(m._skip(" + JSON.stringify(rel) + "))";
    return cp.execFileSync("python3", ["-c", code], { cwd: R, encoding: "utf8" }).trim();
}
check("the compiled helper is packaged", skipOf("native/APLSourceHandoff.dll") === "False", skipOf("native/APLSourceHandoff.dll"));
check("its runtime config is packaged", skipOf("native/APLSourceHandoff.runtimeconfig.json") === "False");
check("the C# source is not packaged", skipOf("native/APLSourceHandoff.cs") === "True");
check("the project file is not packaged", skipOf("native/APLSourceHandoff.csproj") === "True");
check("a dev file at the top of the tree is still excluded", skipOf("apl-diag.sh") === "True");
check("and so is one in a subfolder - the case the old list could never match", skipOf("js/apl-diag.sh") === "True");

/* 2. the bridge still looks for the helper inside the package, which is why the package must carry it */
check("the bridge runs the helper from res/wgt/native/",
    /"\/opt\/usr\/home\/owner\/apps_rw\/APLMusalla\/res\/wgt\/native\/" \+ dll/.test(bridge) && /var dll = "APLSourceHandoff.dll";/.test(bridge));

/* 3. both packagers agree, so the tree gate cannot pass a package the builder would not produce */
[["build-wgt.py", build], ["check-package-tree.py", treeGate]].forEach(function (pair) {
    var name = pair[0], src = pair[1];
    check(name + ": the helper is named as shipped on purpose",
        /SHIP_ON_PURPOSE = \{[\s\S]{0,200}native\/APLSourceHandoff\.dll/.test(src));
    check(name + ": it is no longer in the exclusion list",
        !/EXCLUDE_NAMES = \{[^}]*APLSourceHandoff\.dll/.test(src));
    check(name + ": a name in the list matches anywhere in the tree",
        /base in EXCLUDE_NAMES/.test(src) && !/[^_]rel in EXCLUDE_NAMES/.test(src));
    check(name + ": the C# source and project are still excluded by extension",
        /EXCLUDE_EXT = \{[^}]*"\.cs"[^}]*"\.csproj"/.test(src));
});

console.log((pass + fail) + " checks, " + pass + " pass, " + fail + " fail");
process.exit(fail ? 1 : 0);
