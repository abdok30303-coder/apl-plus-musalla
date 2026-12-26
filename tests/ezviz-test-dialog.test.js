/* The "Test Camera Card" row says one plain thing: the notification was sent, or the screen
   refused it and why. Nothing technical reaches the screen — the card is drawn by Samsung's
   own process, so a confirmation would be a lie, and a raw answer is not something the owner
   should have to read. The details go to the launcher's Error Log by themselves.
   This loads the real js/ezviz.js with a stubbed APL and checks each case:
     - the service returns an id          -> "تم إرسال الإشعار"
     - the shell refuses the command      -> "الشاشة رفضت الإشعار" + a plain reason
     - the shell answers with nothing     -> sent
     - the shell never answers            -> sent after a moment, no waiting
     - an exception inside the handler    -> refused, with a reason
   In every case: no EZ_ line on screen, and the details are in the error log. */
var fs = require("fs"), path = require("path"), vm = require("vm");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "ezviz.js"), "utf8");
var BUILD = /"version"\s*:\s*"([^"]+)"/.exec(fs.readFileSync(path.join(__dirname, "..", "app", "js", "build.js"), "utf8"))[1];

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}

function load(exec) {
    var alerts = [], timers = [], store = {}, log = [];
    var window = {
        APL_BUILD: { version: BUILD },
        APL_ERRLOG: log,
        localStorage: {
            getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
            setItem: function (k, v) { store[k] = String(v); }
        },
        btoa: function (s) { return Buffer.from(s, "binary").toString("base64"); },
        atob: function (s) { return Buffer.from(s, "base64").toString("binary"); },
        unescape: global.unescape,
        encodeURIComponent: encodeURIComponent,
        setTimeout: function (fn, ms) { timers.push({ fn: fn, ms: ms || 0 }); return timers.length; },
        setInterval: function () { return 0; },
        clearInterval: function () {},
        APL: {
            lang: "en",
            t: function (s) { return s; },
            alert: function (o) { alerts.push(o); },
            toast: function () {},
            sys: {
                pref: function () { return null; },
                exec: exec,
                bridge: function () { return new Promise(function () {}); },
                noVetro: function () { return false; }
            }
        }
    };
    window.window = window;
    vm.runInNewContext(SRC, window);
    return { APL: window.APL, alerts: alerts, timers: timers, store: store, log: log };
}

function tick() { return new Promise(function (ok) { setTimeout(ok, 20); }); }

async function fireTimer(env, ms) {
    await tick();
    var i = env.timers.findIndex(function (t) { return t.ms === ms; });
    if (i < 0) return false;
    var t = env.timers.splice(i, 1)[0];
    t.fn();
    await tick(); await tick();
    return true;
}

function message(env) { return String((env.alerts[0] && env.alerts[0].message) || ""); }
function click(env) { env.APL.ezviz.test(); }
function clean(env) {
    return env.alerts.length === 1 &&
        message(env).indexOf("EZ_") < 0 &&
        message(env).split("\n").length <= 2;
}

(async function () {
    // 1. the service returns an id
    var ok1 = load(function () {
        return Promise.resolve({ output: "EZ_TRY=User::Pkg::APLMusalla rc=0 proc=_ id=42\nEZ_SMACK=User::Pkg::APLMusalla\nEZ_ID=42\nEZ_VIEWER_RC=0" });
    });
    click(ok1); await tick();
    check("a working card shows one dialog", ok1.alerts.length === 1, ok1.alerts.length);
    check("it says the notification was sent", /Notification sent/.test(message(ok1)), message(ok1));
    check("one short line, no technical detail", clean(ok1), JSON.stringify(message(ok1)));
    check("the details went to the error log", ok1.log.length > 0 && ok1.log.join(" ").indexOf("EZ_ID=42") >= 0, ok1.log.slice(0, 3).join(" | "));
    check("the dialog has one button only", ok1.alerts[0].buttons.length === 1, ok1.alerts[0].buttons.length);
    check("the label that worked is kept for next time", ok1.store["apl.ezvLabel"] === "User::Pkg::APLMusalla", ok1.store["apl.ezvLabel"]);

    // 2. the shell refuses the command
    var ok2 = load(function () { return Promise.reject(new Error("Vetro's root is not connected")); });
    /* v8.9.337: a full root command now waits 90 s, so the refusal's timers are fired at that length */
    click(ok2); await fireTimer(ok2, 90000); await fireTimer(ok2, 90000);
    check("a refused command shows one dialog", ok2.alerts.length === 1, ok2.alerts.length);
    check("a refusal is named in plain words", /Notification not sent/.test(message(ok2)), message(ok2));
    check("the reason is one a person can act on", /Linking service not connected/.test(message(ok2)), message(ok2));
    check("a refusal is short and free of EZ_ lines", clean(ok2), JSON.stringify(message(ok2)));
    check("the refusal's real text is in the log", ok2.log.join(" ").indexOf("not connected") >= 0, ok2.log.slice(0, 3).join(" | "));

    // 3. the shell answers with nothing: sent, not a failure
    var ok3 = load(function () { return Promise.resolve({ output: "", code: 3, stderr: "sh: awk: not found" }); });
    click(ok3); await fireTimer(ok3, 8000); await fireTimer(ok3, 5000);
    check("an empty answer is reported as sent", /Notification sent/.test(message(ok3)), message(ok3));
    check("an empty answer is short and clean", clean(ok3), JSON.stringify(message(ok3)));

    // 4. the shell never answers: no waiting, no confirmation
    var ok4 = load(function () { return new Promise(function () {}); });
    click(ok4); await tick();
    check("nothing on screen while the command runs", ok4.alerts.length === 0, ok4.alerts.length);
    var settled = await fireTimer(ok4, 5000);
    check("a command that never answers still ends in a dialog", settled && ok4.alerts.length === 1, settled + "/" + ok4.alerts.length);
    check("it says the notification was sent", /Notification sent/.test(message(ok4)), message(ok4));
    check("it never mentions a confirmation or a wait", !/confirm|20 seconds|No answer|waiting/i.test(message(ok4)), message(ok4));

    // 5. the handler itself throws
    var ok5 = load(function () { throw new Error("boom"); });
    click(ok5); await tick();
    check("an exception still shows one dialog", ok5.alerts.length === 1, ok5.alerts.length);
    check("an exception is reported as a refusal with a reason", /Notification not sent/.test(message(ok5)) && /The TV didn't respond/.test(message(ok5)) && message(ok5).split("\n").length === 2, JSON.stringify(message(ok5)));
    check("the exception text is in the log", ok5.log.join(" ").indexOf("boom") >= 0, ok5.log.slice(0, 3).join(" | "));

    // 6. one dialog per press
    var ok6 = load(function () { return Promise.resolve({ output: "EZ_ID=7" }); });
    click(ok6); await tick(); await fireTimer(ok6, 5000); await fireTimer(ok6, 8000);
    check("a late timer does not open a second dialog", ok6.alerts.length === 1, ok6.alerts.length);

    console.log((fail ? "FAIL " : "") + "ezviz-test-dialog: " + pass + " passed, " + fail + " failed");
    process.exit(fail ? 1 : 0);
})();
