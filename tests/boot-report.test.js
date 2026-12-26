/* node tests/boot-report.test.js - v8.9.323
   A start that shows nothing has two very different causes: the platform never started the app, or it
   started it and it stayed behind the input. The app now tells the bridge every time it starts, with the
   kind of launch it thinks it is; the bridge runs whether the app is on screen or not, so the record is
   there either way.
   What this test holds:
     1. a manual start is reported as "manual", an alarm launch as "alert:<prayer>",
     2. the report goes to /boot and nothing else,
     3. a bridge that is still coming up is tried again, twice, then let go,
     4. no bridge at all is not an error,
     5. the bridge records it and reports it in /bridge-info, keeping the last ten. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");

var root = path.join(__dirname, "..");
var alertJs = fs.readFileSync(path.join(root, "app", "js", "prayer-alert.js"), "utf8");
var bridge = fs.readFileSync(path.join(root, "app", "bridge", "service.js"), "utf8");

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail !== undefined ? "  ->  " + detail : "")); }
}

/* the three functions the report needs, lifted out of the module */
function lift(name) {
    var a = alertJs.indexOf("    function " + name + "(");
    assert.ok(a > 0, name + " is where the test expects it");
    var b = alertJs.indexOf("\n    }", a);
    return alertJs.slice(a, b + 6);
}
var code = ['var ALERT_PARAM = "apl_alert";', lift("hiddenNow"), lift("alertFromLaunch"), lift("reportBoot"), lift("bootKindText")].join("\n") +
    "\n;this.reportBoot=reportBoot;this.bootKindText=bootKindText;";

function world(opts) {
    opts = opts || {};
    var calls = [], timers = [];
    var ctx = {
        Promise: Promise, Date: Date, Number: Number, String: String, JSON: JSON,
        setTimeout: function (fn, ms) { timers.push({ fn: fn, ms: ms }); return timers.length; },
        APL_BUILD: { version: "8.9.323" },
        APL: { t: function (s, o) { return o ? String(s).replace(/\{(\w+)\}/g, function (_, k) { return o[k]; }) : String(s); } },
        document: { hidden: !!opts.hidden },
        sys: {
            bridge: function (m, p, body, ms) {
                calls.push({ method: m, path: p, body: body, ms: ms });
                if (opts.failTimes && calls.length <= opts.failTimes) return Promise.reject(new Error("bridge unavailable"));
                return Promise.resolve({ status: 200, body: "{\"ok\":true}" });
            }
        }
    };
    if (opts.launch !== undefined) {
        ctx.tizen = {
            application: {
                getCurrentApplication: function () {
                    return {
                        getRequestedAppControl: function () {
                            return opts.launch === null ? null : { appControl: { data: [{ key: "apl_alert", value: [opts.launch] }] } };
                        }
                    };
                }
            }
        };
    }
    ctx.global = ctx;
    if (opts.noBridge) delete ctx.sys.bridge;
    vm.runInNewContext(code, ctx);
    return { ctx: ctx, calls: calls, timers: timers };
}

(async function () {
    /* 1. a manual start */
    var w = world({ launch: null });
    w.ctx.reportBoot();
    await new Promise(function (r) { setTimeout(r, 20); });
    check("a manual start is reported", w.calls.length === 1 && w.calls[0].path === "/boot", JSON.stringify(w.calls));
    var sent = JSON.parse(w.calls[0].body);
    check("with the kind manual", sent.kind === "manual", JSON.stringify(sent));
    check("and the time and the version", sent.at > 0 && sent.v === "8.9.323", JSON.stringify(sent));
    check("and whether it started hidden", sent.hidden === false, JSON.stringify(sent));

    /* 2. an alarm launch says which prayer */
    var w2 = world({ launch: "dhuhr" });
    w2.ctx.reportBoot();
    await new Promise(function (r) { setTimeout(r, 20); });
    var sent2 = JSON.parse(w2.calls[0].body);
    check("an alarm launch is reported with its prayer", sent2.kind === "alert:dhuhr", JSON.stringify(sent2));

    /* 2b. the kind in words (v8.9.326): the screen printed the raw value, so an Arabic screen said "manual" */
    check("a manual start reads as a hand start", w.ctx.bootKindText("manual") === "Started by hand", w.ctx.bootKindText("manual"));
    check("an alarm start names the prayer", w.ctx.bootKindText("alert:fajr") === "Alert: Fajr", w.ctx.bootKindText("alert:fajr"));
    check("an unknown kind stays visible and is marked", w.ctx.bootKindText("weird") === "weird (unknown)", w.ctx.bootKindText("weird"));
    check("no kind at all is unknown, not blank", w.ctx.bootKindText("") === "(unknown)", JSON.stringify(w.ctx.bootKindText("")));

    /* 3. a bridge that is not up yet: two more tries */
    var w3 = world({ launch: null, failTimes: 2 });
    w3.ctx.reportBoot();
    await new Promise(function (r) { setTimeout(r, 20); });
    check("a failed report is retried", w3.timers.length === 1 && w3.timers[0].ms === 6000, JSON.stringify(w3.timers));
    w3.timers[0].fn();
    await new Promise(function (r) { setTimeout(r, 20); });
    check("and retried once more", w3.timers.length === 2, JSON.stringify(w3.timers.map(function (t) { return t.ms; })));
    w3.timers[1].fn();
    await new Promise(function (r) { setTimeout(r, 20); });
    check("and then it goes quiet", w3.timers.length === 2 && w3.calls.length === 3, w3.calls.length + " " + w3.timers.length);

    /* 4. no bridge: nothing thrown */
    var w4 = world({ launch: null, noBridge: true });
    var threw = null;
    try { w4.ctx.reportBoot(); } catch (e) { threw = e; }
    check("no bridge is not an error", threw === null, String(threw));

    /* 5. the bridge records and reports it */
    check("the bridge handles POST /boot", /basePath === "\/boot" && method === "POST"/.test(bridge), "handler");
    check("it keeps the last ten starts", /bootLog\.length > 10\) bootLog = bootLog\.slice\(-10\)/.test(bridge), "cap");
    check("and reports them in /bridge-info", /boots:\s*bootLog/.test(bridge), "bridge-info");
    check("the record carries the kind, the time and the version", /kind: String\(bB\.kind \|\| ""\)\.slice\(0, 40\)/.test(bridge) && /at: Number\(bB\.at\) \|\| Date\.now\(\)/.test(bridge), "fields");

    console.log((fail ? "FAIL " : "") + "boot-report: " + pass + " passed, " + fail + " failed");
    process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log("FAIL boot-report threw: " + (e && e.stack || e)); process.exit(1); });
