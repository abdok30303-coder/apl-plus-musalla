/* Two things his 8.9.284 screen showed wrong:
   1. "Connection status" said "the bridge did not answer" whatever the bridge said, because the
      launcher's bridge answers {status, body} and ezviz.js read the wrapper instead of the body.
   2. The pairing and status rows had no value at all, so they read as blocked from across the room.
   This loads the real js/ezviz.js with a stubbed APL and checks both, then checks the settings
   source for the row helper that fills the value. */
var fs = require("fs"), path = require("path"), vm = require("vm");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "ezviz.js"), "utf8");
var TREE = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}

function load(bridge, opts) {
    opts = opts || {};
    var alerts = [], store = {};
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
        setTimeout: function () { return 1; },
        setInterval: function () { return 1; },
        clearInterval: function () {},
        APL: {
            lang: "en",
            t: function (s) { return s; },
            alert: function (o) { alerts.push(o); },
            toast: function () {},
            sys: {
                pref: function () { return null; },
                setPref: function () {},
                exec: function () {
                    if (opts.execThrows) return Promise.reject(new Error("exec refused"));
                    return Promise.resolve({ output: "EZ_CFG_OK" });
                },
                bridge: bridge,
                noVetro: function () { return false; }
            }
        },
        tizen: { systeminfo: { getPropertyValue: function (name, ok) { ok({ ipAddress: "192.168.1.20" }); } } }
    };
    window.window = window;
    vm.runInNewContext(SRC, window);
    return { APL: window.APL, alerts: alerts };
}

function tick() { return new Promise(function (ok) { setTimeout(ok, 30); }); }

function ok(info) {
    return function () { return Promise.resolve({ status: 200, body: JSON.stringify(info) }); };
}

(async function () {
    /* the real shape: {status, body}, with the receiver's own block inside the body */
    var live = load(ok({ bridge: true, ezviz: { running: true, port: 8931, enabled: true, paired: 1, count: 2, last: { ok: true, note: "shown" } } }));
    live.APL.ezviz.showStatus();
    await tick(); await tick();
    var msg = String((live.alerts[0] && live.alerts[0].message) || "");
    check("a live bridge is not reported as silent", msg.indexOf("did not answer") < 0, msg);
    check("the dialog says the receiver is listening", /Listening: yes, port 8931/.test(msg), msg);
    check("the dialog counts the paired phones", /Phones paired: 1/.test(msg), msg);
    check("the dialog shows the cards shown", /Cards shown: 2/.test(msg), msg);
    check("the row text carries the state", /8931/.test(live.APL.ezviz.stateText()), live.APL.ezviz.stateText());

    /* the bridge really is down: the old sentence is still the right one */
    var down = load(function () { return Promise.reject(new Error("bridge unavailable")); });
    down.APL.ezviz.showStatus();
    await tick(); await tick();
    var msg2 = String((down.alerts[0] && down.alerts[0].message) || "");
    check("a silent bridge still says so", msg2.indexOf("The bridge did not answer.") >= 0, msg2);
    check("the row text says so too", down.APL.ezviz.stateText() === "The bridge did not answer.", down.APL.ezviz.stateText());

    /* the bridge answers but has no receiver block (an older bridge): not "silent", just not listening */
    var old = load(ok({ bridge: true }));
    old.APL.ezviz.showStatus();
    await tick(); await tick();
    var msg3 = String((old.alerts[0] && old.alerts[0].message) || "");
    check("a bridge without the receiver block is not called silent", msg3.indexOf("did not answer") < 0, msg3);
    check("it reports the listener as off", /Listening: no/.test(msg3), msg3);

    /* a bridge that answers with the bare payload (the shape the tests used before) still parses */
    var bare = load(function () { return Promise.resolve(JSON.stringify({ ezviz: { running: true, port: 8931, enabled: true, paired: 0, count: 0 } })); });
    bare.APL.ezviz.showStatus();
    await tick(); await tick();
    check("a bare payload still reads", /Listening: yes, port 8931/.test(String((bare.alerts[0] && bare.alerts[0].message) || "")), String((bare.alerts[0] && bare.alerts[0].message) || ""));

    /* the settings rows: an action row that carries a value instead of an empty cell */
    check("the settings file has the row helper", /function ezAction\(/.test(TREE));
    check("the pairing row uses it", /ezAction\([^;]*?"pair"/.test(TREE));
    check("the status row uses it", /ezAction\([^;]*?"showStatus"/.test(TREE));
    check("the pairing row is no longer a bare action", !/action\([^;]*ezRow\("pair"\)/.test(TREE));
    check("the helper fills the value from get", /it\.get = function/.test(TREE));
    check("the helper has a default that says press", /اضغط/.test(TREE));

    /* The settings go to the bridge over its port, so turning the switch on needs no shell.
       With exec refusing everything, apply() must still succeed through the bridge. */
    var portOnly = load(function (method, path) {
        if (path === "/ez-config") return Promise.resolve({ status: 200, body: JSON.stringify({ ok: true }) });
        return Promise.resolve({ status: 200, body: "{}" });
    }, { execThrows: true });
    var applied = await portOnly.APL.ezviz.apply();
    check("the settings reach the bridge without a shell", applied === true, String(applied));

    /* and with no bridge at all it falls back to the shell route */
    var shellOnly = load(undefined, {});
    shellOnly.APL.sys.bridge = undefined;
    var applied2 = await shellOnly.APL.ezviz.apply();
    check("with no bridge the shell route still writes the settings", applied2 === true, String(applied2));

    console.log((fail ? "FAIL " : "") + "ezviz-rows: " + pass + " passed, " + fail + " failed");
    process.exit(fail ? 1 : 0);
})();
