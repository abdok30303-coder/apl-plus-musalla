/* node tests/memory-read.test.js - v8.9.147: "3 apps closed, 0 MB freed" on a QA55QN85BAUXG (Tizen 6.5,
   firmware T-PTMUABC-1722.1). The read went through Vetro's root and a refused or empty answer became a made-up 0.
   Now: /proc/meminfo through root (the line Vetro's own diagnostics read), the public systeminfo MEMORY property as
   the second source, and "could not be read" when neither answers. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "launcher.js"), "utf8");
var a = src.indexOf("    /* v8.9.147: the memory figure needs an answer");
var b = src.indexOf("    /* Once per full power-on:");
assert.ok(a > 0 && b > a, "the memory block is where the test expects it");
var code = src.slice(a, b);

function t(s, v) { return v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k]; }) : s; }
function mk(ctx) {
    var w = {
        Promise: Promise, Math: Math, parseInt: parseInt, String: String, Date: Date,
        APL: { t: t, sys: { exec: ctx.exec } },
        tizen: ctx.tizen, toast: ctx.toast || function () {}
    };
    w.window = w; w.global = w;
    vm.runInNewContext(code, w);
    return w;
}

/* 1. root answers with the MemAvailable line (kB) */
var w = mk({ exec: function () { return Promise.resolve({ ok: true, output: "  424576\n" }); } });
w.memAvailableKb().then(function (kb) {
    assert.strictEqual(kb, 424576, "the kB figure is read as it is");

    /* 2. a refused command (ok:false) is not a zero: the public MEMORY property is asked */
    var w2 = mk({
        exec: function () { return Promise.resolve({ ok: false, error: "not root" }); },
        tizen: { systeminfo: { getPropertyValue: function (p, ok) { assert.strictEqual(p, "MEMORY"); ok({ totalMemory: 1966080, availableMemory: 424576 }); } } }
    });
    return w2.memAvailableKb().then(function (kb2) {
        assert.strictEqual(kb2, 424576, "the fallback answers when root refuses");

        /* 3. an empty answer is not a zero either */
        var w3 = mk({ exec: function () { return Promise.resolve({ ok: true, output: "" }); }, tizen: { systeminfo: { getPropertyValue: function (p, ok) { ok({ availableMemory: 512000 }); } } } });
        return w3.memAvailableKb().then(function (kb3) {
            assert.strictEqual(kb3, 512000, "an empty line falls through to the property");

            /* 4. nothing answers: it says so, instead of reporting 0 MB */
            var w4 = mk({ exec: function () { return Promise.reject(new Error("Vetro is not responding")); }, tizen: { systeminfo: { getPropertyValue: function (p, ok, ko) { ko(new Error("unsupported")); } } } });
            return w4.memAvailableKb().then(function () { assert.fail("no reading must not resolve"); }, function (e) {
                assert.ok(/Memory could not be read/.test(e.message), "the reason is clear: " + e.message);

                /* 5. the message never shows a made-up zero */
                assert.ok(/\{mb\} MB freed/.test(src) && /no measurable change in available memory/.test(src),
                    "a real gain is reported, and no gain is said in words");
                assert.ok(!/parseInt\(r\.output, 10\) \|\| 0/.test(src), "the old '|| 0' is gone");
                assert.ok(/awk '\/\^MemAvailable:\/\{print \$2\}' \/proc\/meminfo/.test(src), "the same line Vetro's diagnostics read");
                console.log("ok   memory: root reading, refused, empty, nothing at all, and no made-up zero");
            });
        });
    });
}).catch(function (e) { console.error("FAIL " + (e && e.stack || e)); process.exit(1); });
