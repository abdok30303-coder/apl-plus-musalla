/* v8.9.357: two counters in the diagnosis were not evidence of what they claimed.
   1. "No reply/min" stayed at zero when the bridge answered 500 every time, because the non-200 branch of
      the ask probe returned without counting - and the same for a probe that threw.
   2. "Shell commands/min" counted only the owner's ask-file read, so a zero said nothing about whether
      something was reaching for a shell on a timer.
   This loads the real js/ezviz.js and reads the counters it now exposes. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm");
var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "ezviz.js"), "utf8");

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}
process.on("unhandledRejection", function () {});

function load(opts) {
    var execs = [];
    var window = {
        APL_BUILD: { version: "test" },
        APL_ERRLOG: [],
        localStorage: { getItem: function () { return null; }, setItem: function () {} },
        btoa: function (s) { return Buffer.from(s, "binary").toString("base64"); },
        unescape: global.unescape,
        encodeURIComponent: encodeURIComponent,
        setTimeout: function (fn) { return 1; },
        clearTimeout: function () {},
        setInterval: function () { return 1; },
        clearInterval: function () {},
        XMLHttpRequest: function () {
            var self = this;
            this.status = 0;
            this.open = function (m, u) { self.url = u; };
            this.send = function () {
                if (opts.throwOnSend) throw new Error("no transport");
                self.status = opts.status || 200;
                if (self.onload) {
                    self.responseText = opts.body !== undefined ? opts.body
                        : (self.status === 200 ? JSON.stringify({ ok: true, at: "" }) : "<html>busy</html>");
                    self.onload();
                }
            };
        },
        APL: {
            lang: "en",
            t: function (s) { return s; },
            alert: function () {},
            toast: function () {},
            sys: {
                pref: function (k) { return k === "ezvizOn" ? true : null; },
                setPref: function () {},
                exec: function (cmd) { execs.push(cmd); return Promise.resolve({ output: "" }); },
                vetroPost: function () { return Promise.resolve({ status: 200, output: "" }); },
                bridge: opts.bridge ? function () { return Promise.resolve({ body: JSON.stringify({ output: "" }) }); } : undefined,
                noVetro: function () { return false; }
            }
        },
        tizen: { systeminfo: { getPropertyValue: function (n, ok) { ok({ ipAddress: "192.168.1.20" }); } } }
    };
    window.window = window;
    vm.runInNewContext(SRC, window);
    return { APL: window.APL, execs: execs };
}
function tick(ms) { return new Promise(function (ok) { setTimeout(ok, ms || 60); }); }

(async function () {
   try {
    var probe = load({ status: 200 });
    if (typeof probe.APL.ezviz.counters !== "function" || typeof probe.APL.ezviz.run !== "function") {
        console.log("FAIL  the counters and run must both be exported for this test to mean anything");
        console.log("FAILED  ezviz-counters: 0 passed, 1 failed");
        process.exit(1);
    }
    var e500 = load({ status: 500 });
    try { e500.APL.ezviz.watch(); } catch (e) {}
    await tick();
    var c1 = e500.APL.ezviz.counters();
    check("a bridge that answers 500 every time counts as no reply", c1.askDownTotal >= 1, JSON.stringify(c1));

    var ethrow = load({ throwOnSend: true });
    try { ethrow.APL.ezviz.watch(); } catch (e) {}
    await tick();
    var c2 = ethrow.APL.ezviz.counters();
    check("a probe that throws counts as no reply too", c2.askDownTotal >= 1, JSON.stringify(c2));

    var ok200 = load({ status: 200 });
    try { ok200.APL.ezviz.watch(); } catch (e) {}
    await tick();
    var c3 = ok200.APL.ezviz.counters();
    check("a bridge that answers with no request is not a no-reply", c3.askDownTotal === 0, JSON.stringify(c3));

    /* v8.9.359: a 200 whose body is not our JSON is "answered, no request", not a no-reply and not a
       silent "answered" either - it carries its own reason. */
    var unreadable = load({ status: 200, body: "<html>login</html>" });
    try { unreadable.APL.ezviz.watch(); } catch (e) {}
    await tick();
    var c6 = unreadable.APL.ezviz.counters();
    check("a 200 with an unreadable body is not counted as a no-reply", c6.askDownTotal === 0, JSON.stringify(c6));
    check("and it says the body was unreadable, not that nothing was asked",
        c6.askLastReason === "unreadable-body", String(c6.askLastReason));

    /* v8.9.359: the bridge path and the direct channel are shell commands too */
    var br = load({ status: 200, bridge: true });
    try { br.APL.ezviz.diagnose(); } catch (e) {}
    await tick(120);
    var c7 = br.APL.ezviz.counters();
    check("a bridge command is counted as a shell command",
        (c7.shellByWhy || {})["bridge-run"] >= 1 || (c7.shellByWhy || {})["vetro-direct"] >= 1, JSON.stringify(c7.shellByWhy));

    /* v8.9.359: the direct Vetro channel runs commands too, and it is counted */
    var vd = load({ status: 200 });
    try { vd.APL.ezviz.rootExec("echo hi", 500); } catch (e) {}
    await tick(80);
    var c10 = vd.APL.ezviz.counters();
    check("a direct-channel command is counted as a shell command",
        (c10.shellByWhy || {})["vetro-direct"] >= 1, JSON.stringify(c10.shellByWhy));

    /* v8.9.359: the tally a reader gets is a copy */
    var copy = load({ status: 200 });
    try { copy.APL.ezviz.run("echo hi", 500); } catch (e) {}
    await tick();
    var c8 = copy.APL.ezviz.counters();
    c8.shellByWhy["injected"] = 99;
    var c9 = copy.APL.ezviz.counters();
    check("a reader cannot change the tally it was given", (c9.shellByWhy || {}).injected === undefined, JSON.stringify(c9.shellByWhy));

    /* every shell command ezviz runs is counted, not only the ask-file read */
    var shell = load({ status: 200 });
    var before = shell.APL.ezviz.counters().shellTotal;
    try { shell.APL.ezviz.run("echo hi", 1000); } catch (e) {}
    await tick();
    var c4 = shell.APL.ezviz.counters();
    check("a shell command of any kind moves the shell counter", c4.shellTotal > before, JSON.stringify(c4));
    check("and it names what reached for the shell", !!c4.shellWhy, c4.shellWhy);

    /* v8.9.357: one press is counted once per real command, and the ask-file command keeps its own
       reason - it used to be counted twice and then relabelled by the second command. */
    var press = load({ status: 200 });
    try { press.APL.ezviz.pair(true); } catch (e) {}
    await tick();
    var c5 = press.APL.ezviz.counters();
    check("one press counts exactly as many shell commands as it really runs",
        c5.shellTotal === press.execs.length, JSON.stringify({ counted: c5.shellTotal, real: press.execs.length }));
    check("and the ask-file read keeps its own reason",
        (c5.shellByWhy || {})["pair-ask-file"] === 1, JSON.stringify(c5.shellByWhy));

   } catch (e) { fail++; console.log("FAIL  the test threw: " + (e && e.message)); }
    console.log((fail ? "FAILED  " : "") + "ezviz-counters: " + pass + " passed, " + fail + " failed");
    if (fail) process.exit(1);
})();
