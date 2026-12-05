/* v8.9.126: switching to an HDMI input. Root first when root is there, the plain Tizen route at once when it is
   not, and no message on screen either way. */
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var s = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");
var i = s.indexOf("function sourceTarget(target)"), j = s.indexOf("function hdmiPictureFix(wanted)");
assert(i > 0 && j > i, "the source code is found");

function run(o) {
    o = o || {};
    var exec = [], toasts = [], timers = [], appControl = 0, tvwin = [], store = [];
    var tz = {
        systeminfo: { getPropertyValue: function (k, ok) { ok({ connected: [{ type: "HDMI", number: 1, name: "PC" }] }); } },
        ApplicationControlData: function (k, v) { this.k = k; this.v = v; },
        ApplicationControl: function () {},
        application: { launchAppControl: function (ctl, id, ok, err) { appControl++; if (o.webFails) err(new Error("app-control refused")); else ok(); } },
        tvwindow: {
            setSource: function (name, ok, err) { tvwin.push(name); if (o.tvwindowFails) err(new Error("tvwindow refused")); else ok(true); },
            getSource: function () { return "HDMI1"; },
            getVideoResolution: function () { return "1920x1080"; }
        }
    };
    var ctx = {
        PREVIEW: false, tz: tz, noVetro: !!o.noVetro, Promise: Promise, JSON: JSON, String: String, Number: Number,
        Date: Date, isFinite: isFinite, parseInt: parseInt,
        pref: function () { return undefined; },
        APL: { t: function (t) { return t; }, toast: function (m) { toasts.push(m); }, radio: {} },
        tvExec: function (cmd) {
            exec.push(cmd);
            if (/dotnet/.test(cmd)) return o.nativeFails ? Promise.reject(new Error("Vetro's root is not connected")) : Promise.resolve({ ok: true, exit_code: 0, output: "ok" });
            if (o.vetroFails) return Promise.reject(new Error("Vetro is not responding"));
            return Promise.resolve({ ok: true });
        },
        rootDown: function () { return !!o.rootDown; },
        setTimeout: function (f, ms) { timers.push(ms); f(); },
        releaseMediaForSource: function () { return Promise.resolve(); },
        hdmiPictureFix: function () {},
        game: { applyOnInput: function () { return Promise.resolve(); } },
        actx: null,
        vetroPost: function () { return Promise.resolve({ ok: true }); },
        global: { console: { log: function () {} }, localStorage: { setItem: function (k, v) { store.push({ k: k, v: JSON.parse(v) }); } } }
    };
    vm.runInNewContext(s.slice(i, j) + "; this.switchSource = switchSource;", ctx);
    return ctx.switchSource({ sourceType: 13, type: "HDMI", number: 1, label: "HDMI 1" }).then(function (r) {
        var rec = ctx.lastSourceSwitch || {};
        var handoff = (rec.selected && rec.selected.handoff) || null;
        return { r: r, exec: exec, toasts: toasts, timers: timers, appControl: appControl, tvwin: tvwin, route: handoff && handoff.route, handoff: handoff, store: store };
    });
}

function nativeCalls(a) { return a.exec.filter(function (c) { return /dotnet/.test(c); }).length; }
function launcherCalls(a) { return a.exec.filter(function (c) { return /app_launcher -s org\.tizen\.tv-viewer/.test(c); }).length; }

(async function () {
    /* 1. root there, the native helper works: the root route, no fallback, no waiting */
    var a = await run({});
    assert.strictEqual(a.r, true, "the switch reports success");
    assert.strictEqual(nativeCalls(a), 1, "one native hand-off");
    assert.strictEqual(a.appControl, 0, "app-control is not used");
    assert.strictEqual(a.tvwin.length, 0, "tvwindow is not used");
    assert.strictEqual(a.timers.length, 0, "no 700 ms retry when the first one worked");
    assert.strictEqual(a.route, "native-capi", "the root route is the one recorded");

    /* 2. root there, the native helper fails twice: the plain route takes over, silently */
    var b = await run({ nativeFails: true });
    assert.strictEqual(nativeCalls(b), 2, "one native attempt, then the single retry");
    assert.deepStrictEqual(b.timers, [700], "the retry waits 700 ms");
    assert.strictEqual(b.appControl, 1, "app-control opens the input");
    assert.strictEqual(b.route, "web-app-control", "the plain route is recorded");
    assert.strictEqual(b.toasts.length, 0, "nothing is said on screen");

    /* 3. root not available: the plain route at once, the helper is never tried */
    var c = await run({ rootDown: true });
    assert.strictEqual(nativeCalls(c), 0, "no native attempt without root");
    assert.strictEqual(c.appControl, 1, "app-control opens the input");
    assert.strictEqual(c.timers.length, 0, "no waiting at all");
    assert.strictEqual(c.route, "web-app-control");
    assert.strictEqual(c.toasts.length, 0, "silent");

    /* 3b. Vetro not installed at all: same as root not available */
    var d = await run({ noVetro: true });
    assert.strictEqual(nativeCalls(d), 0, "no native attempt without Vetro");
    assert.strictEqual(d.appControl, 1, "app-control opens the input");
    assert.strictEqual(d.route, "web-app-control");

    /* 4. no root, app-control refused: the Tizen window API is the next plain route */
    var e = await run({ rootDown: true, webFails: true });
    assert.deepStrictEqual(e.tvwin, ["HDMI1"], "tvwindow.setSource is called with the HDMI name");
    assert.strictEqual(e.route, "tvwindow", "the window route is recorded");
    assert.strictEqual(e.toasts.length, 0, "silent");

    /* 5. every plain route refused: the root app_launcher is the last resort */
    var f = await run({ rootDown: true, webFails: true, tvwindowFails: true });
    assert.strictEqual(launcherCalls(f), 1, "app_launcher is tried last");
    assert.strictEqual(f.route, "app-launcher-fallback");

    /* 6. every route refused: the caller still gets a rejection, and still no message from here */
    var g = await run({ rootDown: true, webFails: true, tvwindowFails: true, vetroFails: true }).then(function (x) { return x; }, function (err) { return { rejected: String(err && err.message) }; });
    assert(g.rejected, "the switch reports the failure to its caller");


    console.log("ok   source switch: root first, plain Tizen route when root is down, silent either way");
})().catch(function (e) { console.error(e); process.exit(1); });
