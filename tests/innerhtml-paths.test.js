/* node tests/innerhtml-paths.test.js - retire.js, tasbih.js, kids.js: esc() covers quotes, and no stored or typed value reaches innerHTML unescaped. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path"), vm = require("vm");
["retire", "tasbih", "kids"].forEach(function (n) {
    var s = fs.readFileSync(path.join(__dirname, "..", "app", "js", n + ".js"), "utf8");
    var line = s.split("\n").filter(function (l) { return /^\s*function esc\(/.test(l); })[0]; assert.ok(line, n + " has esc");
    var esc = vm.runInNewContext("(" + line.replace(/\/\*.*$/, "").trim().replace(/^function esc/, "function") + ")");
    assert.strictEqual(esc('<img src=x onerror="a()">&\''), "&lt;img src=x onerror=&quot;a()&quot;&gt;&amp;&#39;", n + " esc escapes markup and quotes");
    /* every innerHTML sink line: values that can come from storage or typing must go through esc() */
    s.split("\n").forEach(function (l, i) {
        if (!/innerHTML|\bel\(/.test(l)) return;
        assert.ok(!/localStorage|lsGet\(|\.value\b|prompt\(/.test(l), n + ":" + (i + 1) + " reads storage/input on an innerHTML line");
    });
    assert.ok(!/(insertAdjacentHTML|outerHTML|document\.write)/.test(s), n + " has no other HTML sink");
});
var k = fs.readFileSync(path.join(__dirname, "..", "app", "js", "kids.js"), "utf8");
assert.ok(/el\("span", "", esc\(lb\)\)/.test(k), "kids: the stored lesson label is escaped");
console.log("ok   innerHTML paths: esc covers quotes, no unescaped stored/typed value");
