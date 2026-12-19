/* node tests/apps-list-retry.test.js - v8.9.147: the installed-app list is asked for three times, and a screen that
   never answers is reported instead of leaving the Home Screen waiting (QA55QN85BAUXG, Tizen 6.5, firmware
   T-PTMUABC-1722.1: getAppsInfo took the question and never called back). */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "apps.js"), "utf8");

function load(opts) {
    opts = opts || {};
    var store = {}, toasts = [], errs = [];
    var apps = [{ id: "com.samsung.tv.store", name: "Apps", show: true }, { id: "IkWsFHtOY9.Stremio", name: "Stremio", show: true }];
    var calls = 0;
    var tizen = { application: { getAppsInfo: function (ok, ko) { calls++; if (opts.answer) opts.answer(calls, ok, ko); } } };
    var w = {
        tizen: tizen,
        localStorage: { getItem: function (k) { return store[k] === undefined ? null : store[k]; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; } },
        setTimeout: setTimeout, clearTimeout: clearTimeout, Promise: Promise, Intl: Intl, JSON: JSON, Math: Math, Date: Date, console: console,
        APL_CATALOG: [],
        APL: {
            locale: "en", lang: "en",
            t: function (s, v) { return v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k]; }) : s; },
            toast: function (m) { toasts.push(m); }
        },
        APL_ERRLOG: { push: function () { errs.push([].slice.call(arguments)); } }
    };
    w.window = w; w.global = w;
    vm.runInNewContext(src, w);
    return { w: w, APL: w.APL, store: store, toasts: toasts, errs: errs, calls: function () { return calls; }, apps: apps };
}

/* 1. an answer on the first try: one call, status ok */
var a = load({ answer: function (n, ok) { ok(a.apps); } });
a.APL.appsInfo(3, 40, [10, 10]).then(function (list) {
    assert.strictEqual(list.length, 2, "the list comes back as it was");
    assert.strictEqual(a.calls(), 1, "one question is enough when the screen answers");
    var st = a.APL.appsStatus();
    assert.strictEqual(st.ok, true); assert.strictEqual(st.tries, 1);

    /* 2. answers on the third try */
    var b = load({ answer: function (n, ok) { if (n === 3) ok(b.apps); } });
    return b.APL.appsInfo(3, 40, [10, 10]).then(function (list) {
        assert.strictEqual(list.length, 2);
        assert.strictEqual(b.calls(), 3, "asked three times");
        assert.deepStrictEqual([b.APL.appsStatus().ok, b.APL.appsStatus().tries], [true, 3], "reported as the third try");

        /* 3. never answers: three tries, then a clear reason instead of a wait with no end */
        var c = load({ answer: function () {} });
        return c.APL.appsInfo(3, 40, [10, 10]).then(function () {
            assert.fail("an unanswered list must not resolve as a success");
        }, function (e) {
            assert.ok(/no answer after 3 tries/.test(e.message), "the reason names the tries: " + e.message);
            assert.strictEqual(c.calls(), 3);
            assert.strictEqual(c.APL.appsStatus().ok, false);

            /* 4. a late answer still counts: the first question answers after its own deadline, while the second is out */
            var d = load({ answer: function (n, ok) { if (n === 1) setTimeout(function () { ok(d.apps); }, 70); } });
            return d.APL.appsInfo(3, 40, [20, 20]).then(function (list) {
                assert.strictEqual(list.length, 2, "a slow screen is not wasted");

                /* 5. a refusal is reported as the platform named it, not as "unknown" */
                var e = load({ answer: function (n, ok, ko) { ko({ name: "NotFoundError", code: 3, message: "Not found" }); } });
                return e.APL.appsInfo(3, 40, [10, 10]).then(function () { assert.fail("a refusal is not a success"); }, function (err) {
                    assert.ok(/the screen refused: NotFoundError · code 3/.test(err.message), "the refusal keeps its name and code: " + err.message);
                    assert.strictEqual(e.calls(), 1, "a refusal is not retried");

                    /* 6. loadApps on a failed list keeps the last saved list and says what happened */
                    var f = load({ answer: function () {} });
                    f.store["apl.appsCache.v1"] = JSON.stringify({ t: Date.now(), apps: [{ id: "IkWsFHtOY9.Stremio", name: "Stremio" }], sys: [] });
                    return f.APL.loadApps({ tries: 3, ms: 40, gaps: [10, 10] }).then(function (list) {
                        assert.strictEqual(list.length, 1, "the saved list is what the Home Screen keeps");
                        assert.strictEqual(list[0].id, "IkWsFHtOY9.Stremio");
                        assert.ok(/did not answer the app list/.test(f.toasts[0] || ""), "the toast says the list was not answered: " + f.toasts[0]);
                        assert.ok(/last list the screen gave/.test(f.toasts[0] || ""), "and that the saved list is what is shown");
                        assert.strictEqual(f.errs.length, 1, "the failure reaches the error log");

                        /* 7. no saved list either: an empty Home Screen is never silent */
                        var g = load({ answer: function () {} });
                        return g.APL.loadApps({ tries: 3, ms: 40, gaps: [10, 10] }).then(function (list) {
                            assert.strictEqual(list.length, 0, "nothing is invented");
                            assert.ok(/no saved list/.test(g.toasts[0] || ""), "and the screen says why it is empty: " + g.toasts[0]);
                            console.log("ok   app list: 1st try, 3rd try, never, late answer, refusal, cache and empty");
                        });
                    });
                });
            });
        });
    });
}).catch(function (e) { console.error("FAIL " + (e && e.stack || e)); process.exit(1); });

/* ---- the settings of the retry, and the surfaces that keep the screen alive ---- */
var launcher = fs.readFileSync(path.join(__dirname, "..", "app", "js", "launcher.js"), "utf8");
assert.ok(/var APPS_TRIES = 3, APPS_TRY_MS = 5000, APPS_GAPS = \[1000, 2000\];/.test(src), "3 tries x 5 s, 1 s and 2 s apart");
assert.ok(/APL\.appsStatus = lastAppsStatus/.test(src), "the last outcome is readable");
assert.ok(/dom\.boot\.querySelector\("\.boot__name"\)/.test(launcher) && /}, 9000\);/.test(launcher),
    "the splash says what it is waiting for after 9 s");
assert.ok(/dom\.boot\.classList\.add\("is-hidden"\); \} catch \(eS2\) \{\}\n        \}, 20000\);/.test(launcher),
    "and goes away at 20 s so the remote is never left on a dead screen");
assert.ok(launcher.indexOf("clearSplashTimers();") > 0, "both timers are cleared when a list arrives");
