/* The pairing request read: the phone asks the screen for its numbers, and the launcher has to
   see that ask. It used to be read only through the shell, which this screen sometimes refuses,
   so the window opened late or never. The loopback answers in milliseconds and cannot be
   refused; the file stays as the fallback. This loads the real js/ezviz.js and checks the order. */
var fs = require("fs"), path = require("path"), vm = require("vm");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "ezviz.js"), "utf8");

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}

process.on("unhandledRejection", function () {});

var timerRuns = 0;
function load(opts) {
    var xhrs = [], execs = [], delays = [];
    var window = {
        APL_BUILD: { version: "test" },
        APL_ERRLOG: [],
        localStorage: {
            getItem: function () { return null; },
            setItem: function () {}
        },
        btoa: function (s) { return Buffer.from(s, "binary").toString("base64"); },
        unescape: global.unescape,
        encodeURIComponent: encodeURIComponent,
        /* v8.9.355: a bounded number of synchronous timer runs. With runTimers the boot path runs its own
           timers inline, and pair() (which now runs on that path) starts another one - unbounded, that
           recursion never ends and the runner reads it as a hang. */
        setTimeout: function (fn, ms) { delays.push(ms); if (opts.runTimers && timerRuns++ < 200) { try { fn(); } catch (e) {} } return 1; },
        setInterval: function () { return 1; },
        clearInterval: function () {},
        clearTimeout: function () {},
        XMLHttpRequest: function () {
            var self = this;
            this.status = 0;
            this.open = function (m, u) { self.url = u; self.method = m; };
            this.send = function () {
                xhrs.push(self.url);
                if (opts.loopbackDown) { if (self.onerror) self.onerror(); return; }
                self.status = opts.loopbackStatus || 200;
                if (self.onload) {
                    self.responseText = self.status === 200 ? JSON.stringify({ ok: true, at: opts.loopbackAt || "" }) : "<html>busy</html>";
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
                pref: function (k) { return (opts.camOff && k === "ezvizOn") ? false : null; },
                setPref: function () {},
                exec: function (cmd) { execs.push(cmd); return Promise.resolve({ output: "" }); },
                vetroPost: function () { execs.push("vetro"); return Promise.resolve({ status: 200 }); },
                noVetro: function () { return false; }
            }
        },
        tizen: { systeminfo: { getPropertyValue: function (n, ok) { ok({ ipAddress: "192.168.1.20" }); } } }
    };
    window.window = window;
    vm.runInNewContext(SRC, window);
    return { APL: window.APL, xhrs: xhrs, execs: execs, delays: delays };
}

function tick(ms) { return new Promise(function (ok) { setTimeout(ok, ms || 60); }); }

/* the script travels base64-encoded, so it is decoded before it is looked at */
function decoded(list) {
    return list.map(function (c) {
        var m = String(c).match(/[A-Za-z0-9+\/=]{40,}/);
        if (!m) return String(c);
        try { return Buffer.from(m[0], "base64").toString("utf8"); } catch (e) { return String(c); }
    }).join("\n");
}

(async function () {
    /* the loopback has the request: it is used, and no shell is asked */
    var asked = load({ loopbackAt: "1735123456789" });
    try { asked.APL.ezviz.watch(); } catch (e) {}
    await tick();
    check("the pairing request is read over the loopback",
        asked.xhrs.some(function (u) { return /\/pair-ask$/.test(String(u)); }), JSON.stringify(asked.xhrs));
    check("and the shell is not asked for it",
        asked.execs.filter(function (c) { return /pair-request|PAIR|cat /.test(String(c)); }).length === 0,
        JSON.stringify(asked.execs));

    /* v8.9.356: the bridge answered and there is no ask. That is an answer, not a silence, so the
       screen does not reach for a shell at all - the shell is the owner's press and nothing else. */
    var quiet = load({ loopbackAt: "" });
    try { quiet.APL.ezviz.watch(); } catch (e) {}
    await tick();
    check("the loopback is tried first even when it is empty",
        quiet.xhrs.some(function (u) { return /\/pair-ask$/.test(String(u)); }), JSON.stringify(quiet.xhrs));
    check("an answered loopback with no ask runs no shell",
        !/cat [^\n]*pair-request/.test(decoded(quiet.execs)), decoded(quiet.execs).slice(0, 200));

    /* the bridge does not answer at all: still no shell, not once and not on a timer. The failure is
       counted for the diagnosis instead of written to the Error Log every cycle. */
    var down = load({ loopbackDown: true });
    try { down.APL.ezviz.watch(); } catch (e) {}
    await tick();
    check("a loopback that does not answer runs no shell on a timer",
        !/cat [^\n]*pair-request/.test(decoded(down.execs)), decoded(down.execs).slice(0, 200));

    /* the owner's press: one shell read of the ask file, exactly as before */
    var press = load({ loopbackDown: true });
    try { press.APL.ezviz.pair(true); } catch (e) {}
    await tick();
    /* the command is counted, not the two cat lines inside it */
    var pressCmds = press.execs.filter(function (c) { return /pair-request/.test(decoded([c])); });
    check("the owner's press reads the file exactly once",
        pressCmds.length === 1, String(pressCmds.length) + " -> " + decoded(press.execs).slice(0, 200));

    /* an error answer is not "answered with no ask": no shell, and nothing opens on it */
    var bad = load({ loopbackStatus: 500 });
    try { bad.APL.ezviz.watch(); } catch (e) {}
    await tick();
    check("an error answer runs no shell and opens nothing",
        !/cat [^\n]*pair-request/.test(decoded(bad.execs)), decoded(bad.execs).slice(0, 200));

    /* v8.9.356: the cadence follows the camera and the window. Camera off and no pairing window: no
       timer at all, so the loop that used to ask the shell every two seconds cannot run. */
    timerRuns = 0;
    var off = load({ loopbackAt: "", camOff: true, runTimers: true });
    try { off.APL.ezviz.watch(); } catch (e) {}
    await tick();
    check("with the camera off and no window nothing is armed and nothing is asked",
        !off.delays.some(function (d) { return d === 2000 || d === 10000; }) &&
        !off.xhrs.some(function (u) { return /\/pair-ask$/.test(String(u)); }),
        JSON.stringify(off.delays) + " " + JSON.stringify(off.xhrs));

    /* camera on, no window: one light read every ten seconds, not every two */
    var slow = load({ loopbackAt: "" });
    try { slow.APL.ezviz.watch(); } catch (e) {}
    await tick();
    check("with the camera on and no window the next read is ten seconds away",
        slow.delays.filter(function (d) { return d === 10000; }).length === 1 &&
        !slow.delays.some(function (d) { return d === 2000; }), JSON.stringify(slow.delays));

    /* the launcher starts answering at load, without the settings page ever being opened */
    var boot = load({ loopbackAt: "1735123456790", runTimers: true });
    await tick();
    check("the screen answers the phone from the moment the launcher starts",
        boot.xhrs.some(function (u) { return /\/pair-ask$/.test(String(u)); }), JSON.stringify(boot.xhrs));

    /* v8.9.356: the pairing loop is a chained timeout with the camera and the window in front of it, so
       with the window closed it stays a ten-second light read, and stopPairWatch really cancels it. */
console.log((fail > 0 ? "FAIL " : "") + "ezviz-pairask: " + pass + " passed, " + fail + " failed");
    process.exit(fail > 0 ? 1 : 0);
})();
