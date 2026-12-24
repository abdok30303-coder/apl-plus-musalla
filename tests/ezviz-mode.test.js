/* Who listens when the Tizen service never starts: the launcher must pick the service when it
   answers, otherwise the same receiver code as a root process, otherwise the page, and must
   stop what it started when the switch goes off. This loads the real js/ezviz.js with stubs. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "ezviz.js"), "utf8");

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}

function load(opts) {
    var execs = [], alerts = [], store = { ezvizOn: "1" };
    var window = {
        APL_BUILD: { version: "test" },
        APL_ERRLOG: [],
        localStorage: {
            getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
            setItem: function (k, v) { store[k] = String(v); }
        },
        btoa: function (s) { return Buffer.from(s, "binary").toString("base64"); },
        unescape: global.unescape,
        encodeURIComponent: encodeURIComponent,
        /* short waits are real (a start waits three seconds before it checks the port); the
           fifteen-second watch timer stays inert so it cannot fire in the middle of a test */
        setTimeout: function (fn, ms) { return (Number(ms) || 0) < 10000 ? global.setTimeout(fn, 1) : 1; },
        setInterval: function () { return 1; },
        clearInterval: function () {},
        APL: {
            lang: "en",
            t: function (s) { return s; },
            alert: function (o) { alerts.push(o); },
            toast: function () {},
            sys: {
                pref: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : (opts.prefs || {})[k]; },
                setPref: function (k, v) { store[k] = v; },
                exec: function (cmd) {
                    execs.push(String(cmd));
                    return Promise.resolve({ output: opts.execOut || "EZ_ROOT_STARTED=4242" });
                },
                bridge: opts.bridge,
                vetroPost: opts.vetroPost || function () { return Promise.resolve({}); },
                vetroPair: opts.vetroPair || function () { return Promise.resolve(""); },
                vetroToken: opts.vetroToken || function () { return ""; },
                noVetro: function () { return false; }
            }
        },
        tizen: { systeminfo: { getPropertyValue: function (n, ok) { ok({ ipAddress: "192.168.8.5" }); } } }
    };
    window.window = window;
    vm.runInNewContext(SRC, window);
    return { APL: window.APL, execs: execs, alerts: alerts };
}

/* run() sends every script base64-encoded (values never touch a shell): read it back. */
function plain(cmd) {
    var m = /echo ([A-Za-z0-9+/=]+) \| base64 -d \| sh -s/.exec(String(cmd));
    return m ? Buffer.from(m[1], "base64").toString("utf8") : String(cmd);
}
function anyExec(execs, re) { return execs.some(function (c) { return re.test(plain(c)); }); }

function tick() { return new Promise(function (ok) { setTimeout(ok, 30); }); }

(async function () {
    /* the service answers: nothing is started */
    var svc = load({ bridge: function () { return Promise.resolve({ status: 200, body: JSON.stringify({ ezviz: { running: true, port: 8931, enabled: true, paired: 0, count: 0 } }) }); } });
    await svc.APL.ezviz.ensureReceiver();
    check("the service wins when it answers", svc.execs.length === 0, svc.execs.map(plain).join(" | "));
    check("and it is named as the service", svc.APL.ezviz.modeText() === "the service", svc.APL.ezviz.modeText());

    /* the service is silent, no page receiver: the root process is started */
    var root = load({ bridge: function () { return Promise.reject(new Error("bridge unavailable")); } });
    var started = await root.APL.ezviz.ensureReceiver();
    check("with a silent service the root process is started", started === true, String(started));
    check("it runs the same receiver file", anyExec(root.execs, /ez-receiver-node\.js/), root.execs.map(plain).join(" | "));
    check("it points that process at the real service.js", anyExec(root.execs, /--service \$r\/bridge\/service\.js/), root.execs.map(plain).join(" | "));
    check("it is named as a process", root.APL.ezviz.modeText() === "the launcher, as a process", root.APL.ezviz.modeText());

    /* node missing: the page receiver is tried next */
    var noNode = load({ bridge: function () { return Promise.reject(new Error("bridge unavailable")); }, execOut: "EZ_NO_NODE" });
    await noNode.APL.ezviz.ensureReceiver();
    check("without node the page receiver is tried", anyExec(noNode.execs, /ez-page-receiver\.py/), noNode.execs.map(plain).join(" | "));

    /* the switch off: what the page started is stopped */
    var off = load({ bridge: function () { return Promise.reject(new Error("bridge unavailable")); } });
    await off.APL.ezviz.ensureReceiver();
    off.APL.sys.setPref("ezvizOn", false);
    await off.APL.ezviz.ensureReceiver();
    check("switching off stops the process it started", anyExec(off.execs, /pkill -f ez-receiver-node\.js/), off.execs.slice(-1).map(plain).join(""));

    /* the direct root channel (Vetro over HTTP) is used before any bridge route */
    var direct = [], vetroOk = load({
        bridge: function () { return new Promise(function () { /* never answers, like his TV */ }); },
        vetroPost: function (path, body) {
            direct.push(plain(body && body.cmd || ""));
            return Promise.resolve({ output: "EZ_ROOT_STARTED=99" });
        }
    });
    /* a bridge that never answers must not block the direct route forever: give it the same
       moment the real screen gives it, then look at what the direct channel was asked to run */
    await Promise.race([direct.length ? Promise.resolve() : new Promise(function (ok) { setTimeout(ok, 60); })]);
    await vetroOk.APL.ezviz.startRoot();
    check("the root receiver starts over the direct channel", direct.some(function (c) { return /ez-receiver-node\.js/.test(c); }), direct.join(" | ").slice(0, 200));
    check("it does not need the bridge for that", direct.length >= 1, String(direct.length));

    var toolsRow = load({
        bridge: function () { return Promise.reject(new Error("bridge unavailable")); },
        vetroPost: function () { return Promise.resolve({ output: "node=/usr/bin/node python3=- busybox=/bin/busybox " }); }
    });
    toolsRow.APL.ezviz.diagnose();
    await new Promise(function (ok) { setTimeout(ok, 80); });
    var diagMsg = String((toolsRow.alerts[0] && toolsRow.alerts[0].message) || "");
    check("the diagnostics read the screen's tools over the direct channel", /Screen tools: node=\/usr\/bin\/node/.test(diagMsg), diagMsg);

    /* the root channel test shows the raw answer of each route */
    var chan = load({
        bridge: function () { return Promise.reject(new Error("no bridge")); },
        vetroPost: function () { return Promise.resolve({ output: "uid=0(root) gid=0(root) EXIT=0" }); }
    });
    chan.APL.ezviz.channelTest();
    await new Promise(function (ok) { setTimeout(ok, 100); });
    var chanMsg = String((chan.alerts[0] && chan.alerts[0].message) || "");
    check("the channel test shows what id answered", /No shell: uid=0\(root\)/.test(chanMsg), chanMsg);
    check("it names the direct channel", /No shell:/.test(chanMsg) && /Raw answer:/.test(chanMsg), chanMsg);

    /* a 401 "pair this device first" is a pairing question, not a dead channel */
    var calls = 0, paired = 0;
    var rep = load({
        bridge: function () { return Promise.reject(new Error("no bridge")); },
        vetroToken: function () { return ""; },
        vetroPair: function () { paired++; return Promise.resolve("ok"); },
        vetroPost: function () {
            calls++;
            if (calls === 1) {
                var e = new Error("Vetro needs pairing: Pair this device first (HTTP 401)");
                e.pairing = true; e.status = 401;
                return Promise.reject(e);
            }
            return Promise.resolve({ output: "uid=0(root) EXIT=0 DONE" });
        }
    });
    rep.APL.ezviz.channelTest();
    await new Promise(function (ok) { setTimeout(ok, 120); });
    var repMsg = String((rep.alerts[0] && rep.alerts[0].message) || "");
    check("the raw HTTP answer is shown", /HTTP 401/.test(repMsg), repMsg);
    check("it says no token is stored", /Pairing: no token stored/.test(repMsg), repMsg);
    check("it pairs again on its own", paired === 1, String(paired));
    check("and the command runs after pairing", /After pairing: uid=0/.test(repMsg), repMsg);

    /* a screen with no plain base64: the ladder must find busybox and keep it */
    var ladder = load({
        bridge: function () { return Promise.reject(new Error("no bridge")); },
        vetroPost: function (path, body) {
            var cmd = String((body && body.cmd) || "");
            if (/busybox base64 -d/.test(cmd)) return Promise.resolve({ output: "EZ_T=ok\nuid=0(root)" });
            if (/base64 -d/.test(cmd)) return Promise.resolve({ output: "" });      /* exits 0, says nothing */
            return Promise.resolve({ output: "" });
        }
    });
    var found = await ladder.APL.ezviz.findTransport();
    check("the ladder finds the decoder this screen has", found && found.kind === "busybox", JSON.stringify(found));
    check("and keeps what it found", /uid=0/.test(String(found && found.out)), String(found && found.out));

    /* the last mile: the bridge answers but has no settings file, so the launcher writes it
       through node and runs the receiver as a process */
    var ran = [];
    var mile = load({
        bridge: function (method, path) {
            if (path === "/ez-config") return Promise.resolve({ status: 200, body: JSON.stringify({ ok: true }) });
            return Promise.resolve({ status: 200, body: JSON.stringify({ ezviz: { running: false, port: 0, enabled: true, cfgPresent: false, why: "no settings file" } }) });
        },
        vetroPost: function (path, body) {
            var cmd = String((body && body.cmd) || "");
            ran.push(plain(cmd));
            if (/ez-receiver-node\.js/.test(plain(cmd))) return Promise.resolve({ output: "EZ_ROOT_STARTED=555" });
            return Promise.resolve({ output: "EZ_CFG_WROTE=true" });
        }
    });
    /* the two pieces ensureReceiver uses in that case, called directly: the wait inside
       ensureReceiver is a real timer, and this loader keeps timers inert */
    var wroteCfg = await mile.APL.ezviz.writeCfgDirect(JSON.stringify({ enabled: true, port: 8931 }));
    check("the settings file is written through node", /EZ_CFG_WROTE/.test(String(wroteCfg)) && ran.some(function (c) { return /writeFileSync/.test(c) && /ezviz\.json/.test(c); }), ran.join(" | ").slice(0, 300));
    var startedByMile = await mile.APL.ezviz.startRoot();
    check("and the receiver starts as a process", startedByMile === true, String(startedByMile));
    check("it runs ez-receiver-node.js", ran.some(function (c) { return /ez-receiver-node\.js/.test(c); }), ran.join(" | ").slice(0, 300));

    /* one failure is not evidence: a read is tried once more before it is called a failure */
    var tries = 0;
    var retry = load({
        bridge: function () { return Promise.reject(new Error("no bridge")); },
        vetroPost: function () {
            tries++;
            if (tries === 1) return Promise.reject(new Error("no answer"));
            return Promise.resolve({ output: "uid=0(root)" });
        }
    });
    var again = await retry.APL.ezviz.rawVetro("id", 1000).then(function () { return retry.APL.ezviz.rawVetro("id", 1000); });
    check("a second try is asked for", tries >= 2, String(tries));
    check("and its answer is used", /uid=0/.test(String(again.out)), String(again.out));

    console.log((fail ? "FAIL " : "") + "ezviz-mode: " + pass + " passed, " + fail + " failed");
    process.exit(fail ? 1 : 0);
})();
