/* v8.9.357: the camera preference can be toggled while the launcher stays open, and the pairing ask
   loop has to follow it. Two reviewers raised it on d496767: with the camera off at boot nothing ever
   armed the loop again when the camera came on, and with the camera on at boot a tick that found it off
   returned without clearing `started`, so turning it back on stayed dead until a reload.

   This loads the real js/ezviz.js with a fake clock: the ten-second watch interval and the ask timer are
   captured, never run by the harness, so the test drives exactly one cycle at a time. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm");
var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "ezviz.js"), "utf8");

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}
process.on("unhandledRejection", function () {});

function load(camOnAtBoot) {
    var xhrs = [], intervals = [], timeouts = [], prefs = { ezvizOn: camOnAtBoot };
    var window = {
        APL_BUILD: { version: "test" },
        APL_ERRLOG: [],
        localStorage: { getItem: function () { return null; }, setItem: function () {} },
        btoa: function (s) { return Buffer.from(s, "binary").toString("base64"); },
        unescape: global.unescape,
        encodeURIComponent: encodeURIComponent,
        setTimeout: function (fn, ms) { timeouts.push({ fn: fn, ms: ms }); return timeouts.length; },
        clearTimeout: function () {},
        setInterval: function (fn, ms) { intervals.push({ fn: fn, ms: ms }); return intervals.length; },
        clearInterval: function () {},
        XMLHttpRequest: function () {
            var self = this;
            this.status = 0;
            this.open = function (m, u) { self.url = u; };
            this.send = function () {
                xhrs.push(self.url);
                self.status = 200;
                if (self.onload) { self.responseText = JSON.stringify({ ok: true, at: "" }); self.onload(); }
            };
        },
        APL: {
            lang: "en",
            t: function (s) { return s; },
            alert: function () {},
            toast: function () {},
            sys: {
                pref: function (k) { return (k === "ezvizOn") ? prefs[k] : null; },
                setPref: function (k, v) { prefs[k] = v; },
                exec: function () { return Promise.resolve({ output: "" }); },
                vetroPost: function () { return Promise.resolve({ status: 200 }); },
                noVetro: function () { return false; }
            }
        },
        tizen: { systeminfo: { getPropertyValue: function (n, ok) { ok({ ipAddress: "192.168.1.20" }); } } }
    };
    window.window = window;
    vm.runInNewContext(SRC, window);
    var before = intervals.length;
    return {
        APL: window.APL, xhrs: xhrs, prefs: prefs, before: before,
        /* the ten-second loop watch() installs, run once by hand */
        /* only the interval watch() itself installed: apply/ensureReceiver run inside it, and any other
           timer in the module must not be driven by this test */
        watchCycle: function () {
            intervals.slice(before).filter(function (i) { return i.ms === 10000; })
                .forEach(function (i) { try { i.fn(); } catch (e) {} });
        },
        asked: function () { return xhrs.some(function (u) { return /\/pair-ask$/.test(String(u)); }); }
    };
}
function tick(ms) { return new Promise(function (ok) { setTimeout(ok, ms || 60); }); }

(async function () {
    /* camera off at boot, then switched on with the page still open */
    var a = load(false);
    try { a.APL.ezviz.watch(); } catch (e) {}
    await tick();
    check("camera off at boot: no ask is read and none is armed", !a.asked(), JSON.stringify(a.xhrs));

    a.prefs.ezvizOn = true;
    a.watchCycle();
    await tick();
    check("camera switched on without a reload: the next watch cycle reads the ask", a.asked(), JSON.stringify(a.xhrs));

    /* camera on at boot, then off, then on again */
    var b = load(true);
    try { b.APL.ezviz.watch(); } catch (e) {}
    await tick();
    check("camera on at boot: the ask is read at once", b.asked(), JSON.stringify(b.xhrs));

    b.prefs.ezvizOn = false;
    var before = b.xhrs.length;
    b.watchCycle();                      /* the ask tick that finds the camera off must clear its state */
    await tick();
    check("camera off: the loop stops asking", b.xhrs.length === before, JSON.stringify(b.xhrs));

    b.prefs.ezvizOn = true;
    b.watchCycle();
    await tick();
    check("camera on again without a reload: the ask is read again", b.xhrs.length > before, JSON.stringify(b.xhrs));

    console.log((fail ? "FAILED  " : "") + "ezviz-pairwatch-toggle: " + pass + " passed, " + fail + " failed");
    if (fail) process.exit(1);
})();
