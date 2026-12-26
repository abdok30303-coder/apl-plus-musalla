/* v8.9.350 — the pairing code is on the screen from the moment it exists.
 * His report: "the pairing code does not appear". The code used to be shown only after apply()
 * succeeded, and apply() talks to /cfg, the bridge and the shell - all three were down on his TV,
 * so he saw "the code was not saved" and never saw a code at all.
 * What this pins down:
 *   1. pair() shows the numbers immediately, before apply() has answered;
 *   2. when apply() fails the SAME numbers stay on the screen, with a warning and the reason;
 *   3. the retry button saves again with the same code - it never makes a new one.
 */
var fs = require("fs"), path = require("path"), vm = require("vm");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "ezviz.js"), "utf8");
var BUILD = /"version"\s*:\s*"([^"]+)"/.exec(fs.readFileSync(path.join(__dirname, "..", "app", "js", "build.js"), "utf8"))[1];

var pass = 0, fail = 0;
function check(name, cond, detail) {
    if (cond) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail !== undefined ? "  ->  " + detail : "")); }
}

function load(opts) {
    var alerts = [], store = {}, log = [], made = [];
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
        setTimeout: function (fn, ms) { return setTimeout(fn, Math.min(ms || 0, 5)); },
        setInterval: function () { return 0; },
        clearInterval: function () {},
        document: { createElement: function () {
            var el = { style: {}, textContent: "", kids: [], appendChild: function (k) { el.kids.push(k); } };
            made.push(el);
            return el;
        } },
        APL: {
            lang: "ar",
            t: function (s) { return s; },
            alert: function (o) { alerts.push(o); },
            toast: function () {},
            sys: {
                pref: function () { return null; },
                setPref: function () {},
                exec: opts.exec,
                bridge: opts.bridge || function () { return Promise.resolve({ status: 200, body: "{}" }); },
                noVetro: function () { return false; }
            }
        }
    };
    window.window = window;
    vm.runInNewContext(SRC, window);
    return { APL: window.APL, alerts: alerts, store: store, log: log, made: made };
}
function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms || 40); }); }
function shown(env) { var o = env.alerts[env.alerts.length - 1] || {}; return String(o.message || "") + " " + String((o.node && o.node.textContent) || ""); }
function codeOf(env) {
    var fromDom = (env.made || []).map(function (e) { return String(e.textContent || ""); }).join(" ");
    var m = /\b(\d{6})\b/.exec(fromDom + " " + shown(env));
    return m ? m[1] : "";
}

(async function () {
    /* 1. apply fails from the first try: the numbers must still be there */
    var bad = load({ exec: function () { return Promise.reject(new Error("no answer within 60 s")); } });
    bad.APL.ezviz.pair();
    await wait(30);
    var first = codeOf(bad);
    check("the numbers appear before anything is saved", /^\d{6}$/.test(first), JSON.stringify(shown(bad)).slice(0, 160));
    check("and the saved code is the one on the screen", bad.store["apl.ezvCode"] === first, bad.store["apl.ezvCode"] + " vs " + first);
    await wait(200);
    var after = codeOf(bad);
    check("when the save fails the SAME numbers stay", after === first && /^\d{6}$/.test(after), after);
    check("the warning says it was not saved", /مش محفوظ/.test(shown(bad)), shown(bad).slice(0, 200));
    var last = bad.alerts[bad.alerts.length - 1] || {};
    var retry = (last.buttons || []).filter(function (b) { return /Try saving again/.test(b.label || ""); })[0];
    check("and there is a retry button", !!retry, JSON.stringify((last.buttons || []).map(function (b) { return b.label; })));

    /* 2. the retry saves again with the same code */
    if (retry) { retry.run(); await wait(120); }
    check("the retry keeps the same numbers, never makes a new one", codeOf(bad) === first, codeOf(bad) + " vs " + first);

    /* 3. a successful save shows the numbers with no warning */
    var good = load({
        exec: function () { return Promise.resolve({ output: "EZ_CFG_OK" }); },
        bridge: function () { return Promise.resolve({ status: 200, body: '{"ok":true}' }); }
    });
    good.APL.ezviz.pair();
    await wait(200);
    var g = codeOf(good);
    check("a successful save still shows the numbers", /^\d{6}$/.test(g), g);
    check("and no warning is shown", !/مش محفوظ/.test(shown(good)), shown(good).slice(0, 160));

    console.log("ezviz-pair-code: " + pass + " passed, " + fail + " failed");
    process.exit(fail ? 1 : 0);
}());
