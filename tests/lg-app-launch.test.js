/* node tests/lg-app-launch.test.js - launching an app, and an app with a payload, on an LG screen.
   apps.js builds `new tizen.ApplicationControl(...)` (the Tizen shape, top level) and hands it to
   tizen.application.launchAppControl. The webOS layer only had the two classes nested inside `application`, so the
   constructor threw, every launch fell through to its browser fallback and no app could be started with a payload.
   This runs the real layer with a fake webOSSystem.call and checks what reaches luna. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "webos-tizen.js"), "utf8");
var APPS_JS = fs.readFileSync(path.join(__dirname, "..", "app", "js", "apps.js"), "utf8");

function env(webos) {
    var calls = [];
    var g = {
        IS_WEBOS: !!webos,
        setTimeout: function (fn) { fn && fn(); },
        console: console,
        webOSSystem: webos ? {
            call: function (uri, params, cb) {
                calls.push({ uri: uri, params: JSON.parse(params || "{}") });
                cb({ returnValue: true, payload: "{}" });
            }
        } : null
    };
    g.window = g;
    vm.createContext(g);
    vm.runInContext(SRC, g);
    return { t: g.tizen, calls: calls };
}

/* ---- 1. the classes exist where apps.js looks for them ---- */
var e1 = env(true);
assert.strictEqual(typeof e1.t.ApplicationControl, "function", "tizen.ApplicationControl is top level (the Tizen shape)");
assert.strictEqual(typeof e1.t.ApplicationControlData, "function", "tizen.ApplicationControlData is top level");
assert.strictEqual(typeof e1.t.application.ApplicationControl, "function", "the nested copy stays, for code that uses it");

/* apps.js really builds one this way - if that changes, this test should be revisited */
assert.ok(/new T\.ApplicationControl\(/.test(APPS_JS), "apps.js builds new T.ApplicationControl(...)");

var ctl = new e1.t.ApplicationControl("http://tizen.org/appcontrol/operation/default", null, null, null,
    [new e1.t.ApplicationControlData("PAYLOAD", ["v=abc123"])]);
assert.strictEqual(ctl.operation, "http://tizen.org/appcontrol/operation/default", "the control keeps its operation");
assert.strictEqual(ctl.data.length, 1, "the control keeps its data");

/* ---- 2. launching with a payload reaches luna with the payload ---- */
var answered = null;
e1.t.application.launchAppControl(ctl, "youtube.leanback.v4", function (d) { answered = d; }, function () { answered = "error"; });
var launch = e1.calls.filter(function (c) { return /applicationManager\/launch$/.test(c.uri); })[0];
assert.ok(launch, "launchAppControl asks the application manager to launch");
assert.strictEqual(launch.params.id, "youtube.leanback.v4", "the app id is passed");
assert.strictEqual(launch.params.params.PAYLOAD, "v=abc123", "a one-value data pair becomes a launch parameter");
assert.notStrictEqual(answered, "error", "the success path is the one that ran");

/* ---- 2b. opening an address carries it to the screen's browser ---- */
var e2b = env(true);
var urlCtl = new e2b.t.ApplicationControl("http://tizen.org/appcontrol/operation/view", "https://example.invalid/page", null, null, null);
e2b.t.application.launchAppControl(urlCtl, null, function () {}, function () {});
var urlLaunch = e2b.calls.filter(function (c) { return /applicationManager\/launch$/.test(c.uri); })[0];
assert.ok(urlLaunch, "the browser launch reaches luna");
assert.strictEqual(urlLaunch.params.id, "com.webos.app.browser", "no id means the screen's browser");
assert.strictEqual(urlLaunch.params.params.target, "https://example.invalid/page", "the address is carried as the browser's target");

/* ---- 3. a plain launch passes the id ---- */
var e2 = env(true);
e2.t.application.launch("netflix", function () {}, function () {});
var plain = e2.calls.filter(function (c) { return /applicationManager\/launch$/.test(c.uri); })[0];
assert.ok(plain, "launch asks the application manager to launch");
assert.strictEqual(plain.params.id, "netflix", "the id is passed");
assert.deepStrictEqual(Object.keys(plain.params.params || {}), [], "a plain launch carries no parameters");

/* ---- 4. the browser preview answers the same calls without touching luna ---- */
var e3 = env(false);
var okFake = false;
var ctl3 = new e3.t.ApplicationControl("op", null, null, null, []);
e3.t.application.launchAppControl(ctl3, "x", function () { okFake = true; }, function () { okFake = "error"; });
assert.strictEqual(okFake, true, "the preview answers the launch");
assert.strictEqual(e3.calls.length, 0, "the preview never calls luna");

console.log("lg-app-launch: ok");
