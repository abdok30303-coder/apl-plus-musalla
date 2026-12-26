/* The bridge diagnostics row: when the EZVIZ page says "the bridge did not answer", the owner
   (and we) need the reason, not a guess. This loads the real js/ezviz.js with a stubbed tizen
   and checks the three answers it reports: installed, launched, port opened - then the reply. */
var fs = require("fs"), path = require("path"), vm = require("vm");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "ezviz.js"), "utf8");

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}

function load(opts) {
    var alerts = [], store = {}, ids = [];
    var window = {
        APL_BUILD: { version: "test" },
        APL_EZ_PORT_STEP_MS: opts.portStep || 0,
        APL_ERRLOG: [],
        localStorage: {
            getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
            setItem: function (k, v) { store[k] = String(v); }
        },
        btoa: function (s) { return Buffer.from(s, "binary").toString("base64"); },
        unescape: global.unescape,
        encodeURIComponent: encodeURIComponent,
        setTimeout: function (fn, ms) { return setTimeout(fn, ms || 0); },   /* v8.9.328: the port wait needs real ticks */
        setInterval: function () { return 1; },
        clearInterval: function () {},
        APL: {
            lang: "en",
            t: function (s) { return s; },
            alert: function (o) { alerts.push(o); },
            toast: function () {},
            sys: {
                pref: function (k) {
                    /* v8.9.334: 0 is a real choice (no gap), so a stored 0 must not read as "unset" */
                    var pr = opts.prefs || {};
                    return Object.prototype.hasOwnProperty.call(pr, k) ? pr[k] : null;
                },
                setPref: function () {},
                exec: function () { return Promise.resolve({ output: "python3=/usr/bin/python3 httpd=- nc=/bin/nc busybox=/bin/busybox " }); },
                bridge: opts.bridge,
                noVetro: function () { return false; }
            }
        },
        tizen: {
            systeminfo: { getPropertyValue: function (name, ok) { ok({ ipAddress: "192.168.1.20" }); } },
            ApplicationControl: function (op) { this.operation = op; },
            application: {
                getAppsInfo: function (ok) { if (ok) ok(opts.apps || []); return opts.apps; },
                launchAppControl: function (ctl, id, ok, err) { ids.push(id); opts.launch(ok, err); }
            },
            messageport: {
                requestTrustedRemoteMessagePort: function () { return opts.trusted(); },
                requestRemoteMessagePort: function () { return opts.plain(); }
            }
        }
    };
    window.window = window;
    vm.runInNewContext(SRC, window);
    return { APL: window.APL, alerts: alerts, ids: ids };
}

function tick() { return new Promise(function (ok) { setTimeout(ok, 30); }); }

/* v8.9.341: with camera notifications on by default the diagnostics screen also starts the receiver,
   so its answer comes after the receiver's own waits (1.2 s and 2 s) instead of three ticks. The test
   waits for the dialog itself rather than counting ticks. */
function waitAlert(alerts, ms) {
    var until = Date.now() + (ms || 8000);
    return new Promise(function (ok) {
        (function step() {
            if (alerts.length || Date.now() > until) return ok();
            setTimeout(step, 50);
        }());
    });
}

function body(info) { return function () { return Promise.resolve({ status: 200, body: JSON.stringify(info) }); }; }

(async function () {
    /* everything in place */
    var good = load({
        apps: [{ id: "APLMusalla.Home" }, { id: "APLMusalla.Bridge" }],
        launch: function (ok) { ok(); },
        trusted: function () { return {}; },
        plain: function () { return {}; },
        bridge: body({ ezviz: { running: true, listening: true, port: 8931, enabled: true, paired: 0, count: 0 } })
    });
    good.APL.ezviz.diagnose();
    await waitAlert(good.alerts);
    var msg = String((good.alerts[0] && good.alerts[0].message) || "");
    check("the diagnostics dialog opens", good.alerts.length === 1, good.alerts.length);
    check("it says the service is installed", /Service installed: yes/.test(msg), msg);
    check("it says the launch worked", /Service launch: ok/.test(msg), msg);
    check("it says both ports opened", /Port: trusted: ok · plain: ok/.test(msg), msg);
    check("it says the receiver is on its port", /Answer: receiver listening on port 8931/.test(msg), msg);
    check("it lists what the screen can run", /Screen tools: python3=\/usr\/bin\/python3/.test(msg), msg);

    /* the service is not there at all */
    var missing = load({
        apps: [{ id: "APLMusalla.Home" }],
        launch: function (ok, err) { err(new Error("AbortError: launch failed")); },
        trusted: function () { throw new Error("NotFoundError: no such service"); },
        plain: function () { throw new Error("NotFoundError: no such service"); },
        bridge: function () { return Promise.reject(new Error("bridge unavailable")); }
    });
    missing.APL.ezviz.diagnose();
    await waitAlert(missing.alerts);
    var msg2 = String((missing.alerts[0] && missing.alerts[0].message) || "");
    check("a missing service is reported", /Service installed: no/.test(msg2), msg2);
    check("the launch error text is shown", /Service launch: AbortError: launch failed/.test(msg2), msg2);
    check("the port error text is shown", /trusted: NotFoundError/.test(msg2) && /plain: NotFoundError/.test(msg2), msg2);
    check("a silent bridge is reported", /Answer: no answer/.test(msg2), msg2);

    /* the bridge answers but has no receiver block */
    var old = load({
        apps: [{ id: "APLMusalla.Bridge" }],
        launch: function (ok) { ok(); },
        trusted: function () { return {}; },
        plain: function () { return {}; },
        bridge: body({ bridge: true })
    });
    old.APL.ezviz.diagnose();
    await waitAlert(old.alerts);
    var msg3 = String((old.alerts[0] && old.alerts[0].message) || "");
    check("a bridge without a receiver is said plainly", /Answer: answered, no receiver/.test(msg3), msg3);

    /* a tizen without the app APIs must not throw out of the row */
    var bare = load({
        apps: null,
        launch: function () { throw new Error("no application API"); },
        trusted: function () { throw new Error("no messageport API"); },
        plain: function () { throw new Error("no messageport API"); },
        bridge: function () { return Promise.reject(new Error("bridge unavailable")); }
    });
    bare.APL.ezviz.diagnose();
    await waitAlert(bare.alerts);
    check("the row still answers on a bare tizen", bare.alerts.length === 1, bare.alerts.length);

    /* His 8.9.299 report: after the old receiver was stopped there were zero processes and
       nothing started one. The diagnostics now starts it itself, over the platform API. */
    var launches = 0;
    var auto = load({
        apps: [{ id: "APLMusalla.Bridge" }],
        launch: function (ok) { launches++; ok(); },
        trusted: function () { return {}; },
        plain: function () { return {}; },
        bridge: function () { return Promise.reject(new Error("bridge unavailable")); },
        prefs: { ezvizOn: "1" }
    });
    auto.APL.ezviz.diagnose();
    await waitAlert(auto.alerts);
    var msg4 = String((auto.alerts[0] && auto.alerts[0].message) || "");
    /* The platform is asked to start the bridge service again, by its own id, and the dialog
       says it is starting instead of leaving him with "zero processes". */
    check("with nothing running the diagnostics asks the platform to start the bridge",
        auto.ids.length >= 2 && auto.ids[auto.ids.length - 1] === "APLMusalla.Bridge", JSON.stringify(auto.ids));
    check("and it does not ask more than a handful of times", launches >= 2 && launches <= 5, launches);

    /* v8.9.326: a platform error whose text is one useless word still names its code */
    var coded = load({
        apps: [{ id: "APLMusalla.Bridge" }],
        launch: function (ok) { ok(); },
        trusted: function () { var e = new Error("لم"); e.code = 404; throw e; },
        plain: function () { return {}; },
        bridge: function () { return Promise.reject(new Error("bridge unavailable")); }
    });
    coded.APL.ezviz.diagnose();
    await waitAlert(coded.alerts);
    var msg5 = String((coded.alerts[0] && coded.alerts[0].message) || "");
    check("the port error carries its code, not only the platform's word", /trusted: .*code 404/.test(msg5), msg5);

    /* v8.9.328 (رعد): a bridge two seconds into starting is not a failure. The port check waits
       with the bridge's own cadence, and says "still opening" instead of "no such service". */
    var waiting = load({
        apps: [{ id: "APLMusalla.Bridge" }],
        launch: function (ok) { ok(); },
        trusted: function () { throw new Error("NotFoundError: no such service"); },
        plain: function () { throw new Error("NotFoundError: no such service"); },
        bridge: function () { return Promise.reject(new Error("bridge unavailable")); },
        portStep: 5
    });
    waiting.APL.ezviz.diagnose();
    /* v8.9.341: the dialog now comes after the receiver's own start chain, so the test waits for it */
    await waitAlert(waiting.alerts);
    var msgW = String((waiting.alerts[0] && waiting.alerts[0].message) || "");
    check("a service that is still starting is not called a failure", /still opening its port/.test(msgW), msgW);
    check("and the port's own error is still shown", /trusted: NotFoundError/.test(msgW), msgW);

    /* running is not listening: three states, not two */
    var starting = load({
        apps: [{ id: "APLMusalla.Bridge" }],
        launch: function (ok) { ok(); },
        trusted: function () { return {}; },
        plain: function () { return {}; },
        bridge: body({ ezviz: { running: true, listening: false, port: 8931, enabled: true, paired: 1, count: 2 } })
    });
    starting.APL.ezviz.showStatus();
    await tick(); await tick();
    var msgS = String((starting.alerts[0] && starting.alerts[0].message) || "");
    check("a receiver that started but did not bind is not called listening", /starting \(the port is not open yet\)/.test(msgS), msgS);

    var failedBind = load({
        apps: [{ id: "APLMusalla.Bridge" }],
        launch: function (ok) { ok(); },
        trusted: function () { return {}; },
        plain: function () { return {}; },
        bridge: body({ ezviz: { running: false, listening: false, bindError: "EADDRINUSE", port: 8931, enabled: true, paired: 0, count: 0 } })
    });
    failedBind.APL.ezviz.showStatus();
    await tick(); await tick();
    var msgF = String((failedBind.alerts[0] && failedBind.alerts[0].message) || "");
    check("a failed bind says so, with its reason", /failed: EADDRINUSE/.test(msgF), msgF);

    /* v8.9.334: the gap is chosen in minutes and handed to the receiver in seconds */
    var base = { apps: [{ id: "APLMusalla.Bridge" }], launch: function (ok) { ok(); }, trusted: function () { return {}; }, plain: function () { return {}; }, bridge: body({}) };
    function withPrefs(pr) { var o = {}; for (var k in base) o[k] = base[k]; o.prefs = pr; return load(o); }
    check("ten minutes becomes a 600-second gap", withPrefs({ ezvizGap: "10" }).APL.ezviz.settings().gap === 600, String(withPrefs({ ezvizGap: "10" }).APL.ezviz.settings().gap));
    check("no gap is a real choice, not an unset one", withPrefs({ ezvizGap: 0 }).APL.ezviz.settings().gap === 0, String(withPrefs({ ezvizGap: 0 }).APL.ezviz.settings().gap));
    check("and with nothing chosen there is no gap, so nothing changes by itself", withPrefs({}).APL.ezviz.settings().gap === 0, String(withPrefs({}).APL.ezviz.settings().gap));
    check("the merge window keeps its own key and its own seconds", withPrefs({ ezvizCool: 60 }).APL.ezviz.settings().cooldown === 60, String(withPrefs({ ezvizCool: 60 }).APL.ezviz.settings().cooldown));
    check("and its default is still 30 seconds", withPrefs({}).APL.ezviz.settings().cooldown === 30, String(withPrefs({}).APL.ezviz.settings().cooldown));
    /* v8.9.335: 0 is a real answer for the windows. prefNum used to return the default for any
       value <= 0, so "no gap" from the settings screen never reached the receiver. */
    check("a merge window of 0 is kept, not replaced by the default", withPrefs({ ezvizCool: 0 }).APL.ezviz.settings().cooldown === 0, String(withPrefs({ ezvizCool: 0 }).APL.ezviz.settings().cooldown));
    check("and 0 written as a string is kept too", withPrefs({ ezvizCool: "0" }).APL.ezviz.settings().cooldown === 0, String(withPrefs({ ezvizCool: "0" }).APL.ezviz.settings().cooldown));
    check("an absent value still takes the default", withPrefs({}).APL.ezviz.settings().cooldown === 30, String(withPrefs({}).APL.ezviz.settings().cooldown));
    check("a port of 0 is not an answer and falls back", withPrefs({ ezvizPort: 0 }).APL.ezviz.settings().port === 8931, String(withPrefs({ ezvizPort: 0 }).APL.ezviz.settings().port));
    check("a real port still passes", withPrefs({ ezvizPort: 8944 }).APL.ezviz.settings().port === 8944, String(withPrefs({ ezvizPort: 8944 }).APL.ezviz.settings().port));
    check("the picture mode default is the documented path", withPrefs({}).APL.ezviz.settings().imageMode === "path", withPrefs({}).APL.ezviz.settings().imageMode);
    check("and it can still be switched to inline", withPrefs({ ezvizImgMode: "inline" }).APL.ezviz.settings().imageMode === "inline", withPrefs({ ezvizImgMode: "inline" }).APL.ezviz.settings().imageMode);

    console.log((fail ? "FAIL " : "") + "ezviz-diagnose: " + pass + " passed, " + fail + " failed");
    process.exit(fail ? 1 : 0);
})();
