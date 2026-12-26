/* node tests/launch-timeout.test.js - v8.9.346: launchApp must never leave its caller waiting forever.
   The Tizen launch callbacks, runningApps and resumeApp can all stay silent for good (the same firmware
   that never called back from getAppsInfo). Before this, a silent launch held the caller for ever: on the
   Samsung tile the "opening" line stayed up and no other route was ever tried. The wait lives inside
   launchApp, so every caller gets it - this test proves it by never answering. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "apps.js"), "utf8");

function load(opts) {
    opts = opts || {};
    var timers = [], errs = [];
    var w = {
        localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} },
        setTimeout: function (fn, ms) { timers.push({ fn: fn, ms: ms }); return timers.length; },
        clearTimeout: function () {},
        Promise: Promise, Intl: Intl, JSON: JSON, Math: Math, Date: Date, console: console,
        APL_CATALOG: [],
        tizen: {
            application: {
                /* the answer that never comes */
                launch: function () {},
                getAppsInfo: function () {}
            }
        },
        APL: {
            locale: "en", lang: "en",
            t: function (s, v) { return v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k]; }) : s; },
            toast: function () {},
            sys: { runningApps: function () { return opts.runningApps ? opts.runningApps() : Promise.resolve([]); } }
        },
        APL_ERRLOG: { push: function () { [].slice.call(arguments).length; errs.push([].slice.call(arguments)); } }
    };
    w.window = w; w.global = w;
    vm.runInNewContext(src, w);
    return { w: w, APL: w.APL, timers: timers, errs: errs };
}

var pass = 0, fail = 0;
function check(name, ok, detail) {
    if (ok) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  " + detail : "")); }
}

/* 1. a launch that is never answered: the promise rejects after the wait, with a reason naming the app */
var a = load();
var settled = false, rejected = null;
a.APL.launchApp("IkWsFHtOY9.Stremio").then(function () { settled = true; }, function (e) { rejected = e; });
var waited = a.timers.filter(function (t) { return t.ms === 40000; });
check("a launch that is never answered waits 40 s, not for ever", waited.length === 1, JSON.stringify(a.timers.map(function (t) { return t.ms; })));
check("and nothing else in this path sets a wait of its own", a.timers.length === 1);
waited[0].fn();
setTimeout(function () {
    check("the caller is released, with a failure rather than a hang", settled === false && !!rejected);
    check("the words he reads carry no package id",
        !!rejected && !/IkWsFHtOY9\.Stremio/.test(String(rejected.message)) && /launching/.test(String(rejected.message)), rejected && rejected.message);
    check("the id is kept in the technical log instead",
        a.errs.length === 1 && /IkWsFHtOY9\.Stremio/.test(JSON.stringify(a.errs[0])), JSON.stringify(a.errs));

    /* 2. runningApps itself stays silent - the same wait covers it */
    var b = load({ runningApps: function () { return new Promise(function () {}); } });
    var rejB = null;
    b.APL.launchApp("AquaPlay02.AquaPlay").then(null, function (e) { rejB = e; });
    var wB = b.timers.filter(function (t) { return t.ms === 40000; });
    check("a runningApps question that is never answered is covered by the same wait", wB.length === 1);
    wB[0].fn();
    setTimeout(function () {
        check("and it also ends in a failure, not a hang, with no id in the words",
            !!rejB && !/AquaPlay02\.AquaPlay/.test(String(rejB.message)) && /launching/.test(String(rejB.message)));
        check("and that id is in the log too", /AquaPlay02\.AquaPlay/.test(JSON.stringify(b.errs)));

        /* 3. the answer that does come: no failure, and the wait is cleared */
        var c = load();
        c.w.tizen.application.launch = function (id, ok) { setTimeout(function () { ok(); }, 0); };
        var okC = false, rejC = null;
        c.APL.launchApp("org.tizen.browser").then(function () { okC = true; }, function (e) { rejC = e; });
        setTimeout(function () {
            check("a launch that answers still succeeds", okC === true && rejC === null);
            console.log((fail ? "FAIL " : "ok ") + "launch-timeout: " + pass + " passed, " + fail + " failed");
            process.exit(fail ? 1 : 0);
        }, 20);
    }, 10);
}, 10);
