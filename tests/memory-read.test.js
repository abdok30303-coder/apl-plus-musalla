/* node tests/memory-read.test.js - v8.9.147: "3 apps closed, 0 MB freed" on a QA55QN85BAUXG (Tizen 6.5,
   firmware T-PTMUABC-1722.1). The read went through Vetro's root and a refused or unparsable answer became a made-up 0.
   Now: /proc/meminfo through root (the line Vetro's own diagnostics read), the public systeminfo MEMORY property as
   the second source with its unit taken from the total, a strict digits-only parse, and "could not be read" when
   neither answers (Claude review, 19 Dec 2026). */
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
function prop(available, total) {
    return { systeminfo: { getPropertyValue: function (p, ok) { assert.strictEqual(p, "MEMORY"); ok({ availableMemory: available, totalMemory: total }); } } };
}

/* 1. root answers with the MemAvailable line (kB) */
var w = mk({ exec: function () { return Promise.resolve({ ok: true, output: "  424576\n" }); } });
w.memAvailableKb().then(function (kb) {
    assert.strictEqual(kb, 424576, "the kB figure is read as it is");

    /* 2. a refused command is not a zero: the public MEMORY property is asked, in kB (total says so) */
    var w2 = mk({ exec: function () { return Promise.resolve({ ok: false, error: "not root" }); }, tizen: prop(424576, 1966080) });
    return w2.memAvailableKb().then(function (kb2) {
        assert.strictEqual(kb2, 424576, "the fallback answers when root refuses");

        /* 3. a body that is not a figure is not a figure: parseInt would have read "401 {..." as 401 */
        var w3 = mk({ exec: function () { return Promise.resolve({ ok: true, output: '401 {"error":"Pair this device first"}' }); }, tizen: prop(512000, 1966080) });
        return w3.memAvailableKb().then(function (kb3) {
            assert.strictEqual(kb3, 512000, "garbage in the answer falls through to the property, never becomes a number");
            assert.strictEqual(w3.parseKb("401 {\"error\":1}"), null, "parseKb takes digits only");
            assert.strictEqual(w3.parseKb(""), null, "an empty answer is no answer");
            assert.strictEqual(w3.parseKb("0"), null, "a zero reading is no reading");

            /* 4. bytes are recognised from the TOTAL, not from the figure being read: a tight TV (40 MB free) stays 40 MB */
            var w4 = mk({ exec: function () { return Promise.resolve({ ok: true, output: "" }); }, tizen: prop(40 * 1048576, 2000 * 1000000) });
            return w4.memAvailableKb().then(function (kb4) {
                assert.strictEqual(kb4, 40960, "40 MB of a 2 GB total in bytes reads as 40960 kB, not as tens of GB");

                /* 5. nothing answers: it says so, instead of reporting 0 MB */
                var w5 = mk({ exec: function () { return Promise.reject(new Error("Vetro is not responding")); }, tizen: { systeminfo: { getPropertyValue: function (p, ok, ko) { ko(new Error("unsupported")); } } } });
                return w5.memAvailableKb().then(function () { assert.fail("no reading must not resolve"); }, function (e) {
                    assert.ok(/Memory could not be read/.test(e.message), "the reason is clear: " + e.message);

                    /* 6. the message never shows a made-up zero, and waits for the figure to settle */
                    assert.ok(/\{mb\} MB freed/.test(src) && /no measurable change in available memory/.test(src),
                        "a real gain is reported, and no gain is said in words");
                    assert.ok(!/parseInt\(r\.output, 10\) \|\| 0/.test(src), "the old '|| 0' is gone");
                    assert.ok(/awk '\/\^MemAvailable:\/\{print \$2\}' \/proc\/meminfo/.test(src), "the same line Vetro's diagnostics read");
                    assert.ok(/function parseKb\(out\)/.test(src), "one strict parser");
                    assert.ok(/\+\ "; sleep 3"/.test(src), "the after-read waits for MemAvailable to settle");
                    console.log("ok   memory: root reading, refused, garbage, bytes vs kB, nothing at all, no made-up zero");
                });
            });
        });
    });
}).catch(function (e) { console.error("FAIL " + (e && e.stack || e)); process.exit(1); });
