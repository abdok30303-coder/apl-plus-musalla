/* The pairing row must show the TV's own address next to the code, readable from across the
   room, and must never show a blank where the address goes: an empty address is what made the
   phone fail with "Invalid host: http://:8931/pair". This loads the real js/ezviz.js with a
   stubbed APL and a stubbed tizen.systeminfo, and checks the dialog in both cases. */
var fs = require("fs"), path = require("path"), vm = require("vm");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "ezviz.js"), "utf8");

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}

function load(ip) {
    var alerts = [], toasts = [], store = {};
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
        setTimeout: function (fn) { return 1; },
        setInterval: function () { return 1; },
        clearInterval: function () {},
        APL: {
            lang: "en",
            t: function (s) { return s; },
            alert: function (o) { alerts.push(o); },
            toast: function (s) { toasts.push(s); },
            sys: {
                pref: function () { return null; },
                exec: function (cmd) {
                    /* the settings write succeeds; the interface question answers nothing */
                    return Promise.resolve({ output: /ip -4 addr|ifconfig/.test(String(cmd)) ? "" : "EZ_CFG_OK" });
                },
                bridge: function () { return Promise.resolve("{}"); },
                noVetro: function () { return false; }
            }
        },
        tizen: ip ? {
            systeminfo: {
                getPropertyValue: function (name, ok) { ok({ ipAddress: ip }); }
            }
        } : undefined
    };
    window.window = window;
    vm.runInNewContext(SRC, window);
    return { APL: window.APL, alerts: alerts, toasts: toasts };
}

function tick() { return new Promise(function (ok) { setTimeout(ok, 30); }); }

(async function () {
    var onNet = load("192.168.1.20");
    onNet.APL.ezviz.pair();
    await tick(); await tick();
    var msg = String((onNet.alerts[0] && onNet.alerts[0].message) || "");
    /* v8.9.355: the numbers are shown the moment they exist, and if saving fails the warning replaces that
       same dialog (APL.alert updates the open one). The stub counts calls, so one or two are both one dialog -
       what must never happen is the address disappearing from what he ends up reading. */
    check("the pairing dialog opens", onNet.alerts.length >= 1 && onNet.alerts.length <= 2, onNet.alerts.length);
    check("it shows the TV's address with the port", msg.indexOf("192.168.1.20:8931") >= 0, msg);
    check("it shows a six-digit code", /\d{6}/.test(msg), msg);
    check("the address is on its own line", msg.split("\n").some(function (l) { return l.indexOf("192.168.1.20") >= 0; }), msg);
    check("nothing about the address is left blank", msg.indexOf(": \n") < 0 && !/:\s*$/.test(msg.split("\n")[1] || ""), JSON.stringify(msg));

    var offNet = load("");
    offNet.APL.ezviz.pair();
    await tick(); await tick();
    var msg2 = String((offNet.alerts[0] && offNet.alerts[0].message) || "");
    check("with no address the dialog still opens", offNet.alerts.length >= 1 && offNet.alerts.length <= 2, offNet.alerts.length);
    check("an unknown address is said in words", /not connected to the network/.test(msg2), msg2);
    check("an unknown address leaves no empty host", !/http:\/\/:/.test(msg2) && !/:\s*$/m.test(msg2), JSON.stringify(msg2));

    /* developer mode: systeminfo answers 127.0.0.1, which no phone can reach */
    var loop = load("127.0.0.1");
    loop.APL.ezviz.pair();
    await tick(); await tick(); await tick(); await tick();
    var msg3 = String((loop.alerts[0] && loop.alerts[0].message) || "");
    check("a loopback address is never shown", msg3.indexOf("127.0.0.1") < 0, msg3);
    check("with only loopback the screen says it is not on the network", /not connected to the network/.test(msg3), msg3);

    console.log((fail ? "FAIL " : "") + "ezviz-address: " + pass + " passed, " + fail + " failed");
    process.exit(fail ? 1 : 0);
})();
