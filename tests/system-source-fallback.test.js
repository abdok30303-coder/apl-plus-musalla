/* v8.9.128: switching to an HDMI input. Root first when root is there, the plain Tizen route at once when it is
   not, and no message on screen either way. A route that says it worked is not trusted on its word any more:
   the source the TV reports afterwards decides, and a route that changed nothing hands over to the next one. */
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var s = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");
var i = s.indexOf("function sourceTarget(target)"), j = s.indexOf("function hdmiPictureFix(wanted)");
assert(i > 0 && j > i, "the source code is found");

function flush() { return new Promise(function (r) { setImmediate(r); }).then(function () { return new Promise(function (r2) { setImmediate(r2); }); }); }

function run(o) {
    o = o || {};
    var exec = [], toasts = [], timers = [], appControl = 0, tvwin = [], store = [], ctlPairs = [];
    /* what the TV is showing; a route that really works moves it, one that only says so does not */
    var current = { type: "TV", number: 1 };
    function didSwitch() { if (!o.neverSwitches) current = { type: "HDMI", number: 1 }; }
    var tz = {
        systeminfo: {
            getPropertyValue: function (k, ok) {
                var list = { connected: [{ type: "HDMI", number: 1, name: "PC" }], disconnected: [] };
                if (!o.noCurrentSource) list.currentSource = current;
                ok(list);
            }
        },
        ApplicationControlData: function (k, v) { this.k = k; this.v = v; },
        ApplicationControl: function (op, a, b, c, data) { ctlPairs = []; for (var k = 0; k < (data || []).length; k++) ctlPairs.push([data[k].k, data[k].v[0]]); },
        application: {
            launchAppControl: function (ctl, id, ok, err) {
                appControl++;
                if (o.webFails) { err(new Error("app-control refused")); return; }
                didSwitch(); ok();
            }
        },
        tvwindow: {
            setSource: function (name, ok, err) {
                tvwin.push(name);
                if (o.tvwindowFails) { err(new Error("tvwindow refused")); return; }
                didSwitch(); ok(true);
            },
            getSource: function () { return "HDMI1"; },
            getVideoResolution: function () { return "1920x1080"; }
        }
    };
    var ctx = {
        PREVIEW: false, tz: tz, noVetro: !!o.noVetro, Promise: Promise, JSON: JSON, String: String, Number: Number,
        Object: Object,
        Date: Date, isFinite: isFinite, parseInt: parseInt,
        pref: function () { return undefined; },
        APL: { t: function (t) { return t; }, toast: function (m) { toasts.push(m); }, radio: {} },
        tvExec: function (cmd) {
            exec.push(cmd);
            if (/dotnet/.test(cmd)) {
                if (o.nativeFails) return Promise.reject(new Error("Vetro's root is not connected"));
                didSwitch();
                return Promise.resolve({ ok: true, exit_code: 0, output: "ok" });
            }
            if (o.vetroFails) return Promise.reject(new Error("Vetro is not responding"));
            didSwitch();
            return Promise.resolve({ ok: true });
        },
        rootDown: function () { return !!o.rootDown; },
        setTimeout: function (f, ms) { timers.push(ms); f(); },
        releaseMediaForSource: function () { return Promise.resolve(); },
        hdmiPictureFix: function () {},
        game: { applyOnInput: function () { return Promise.resolve(); } },
        actx: null,
        vetroPost: function () { return Promise.resolve({ ok: true }); },
        global: {
            console: { log: function () {} },
            document: { visibilityState: o.hidden ? "hidden" : "visible" },
            localStorage: { setItem: function (k, v) { store.push({ k: k, v: JSON.parse(v) }); } }
        }
    };
    vm.runInNewContext("var lastSourceSwitch = null;" + s.slice(i, j) + "; this.switchSource = switchSource; this.steps = function () { return sourceSteps; };", ctx);
    return ctx.switchSource({ sourceType: 13, type: "HDMI", number: 1, label: "HDMI 1" }).then(function (r) {
        return flush().then(function () {
            var rec = ctx.lastSourceSwitch || {};
            var handoff = (rec.selected && rec.selected.handoff) || null;
            return { r: r, exec: exec, toasts: toasts, timers: timers, appControl: appControl, tvwin: tvwin, route: handoff && handoff.route, handoff: handoff, store: store, ctlPairs: ctlPairs,
                     steps: (ctx.steps ? ctx.steps() : []).map(function (x) { return x.stage; }),
                     stepInfo: function (name) { var all = ctx.steps ? ctx.steps() : []; for (var k = all.length - 1; k >= 0; k--) if (all[k].stage === name) return all[k].info; return null; },
                     firstStepInfo: function (name) { var all = ctx.steps ? ctx.steps() : []; for (var k = 0; k < all.length; k++) if (all[k].stage === name) return all[k].info; return null; },
                     routeNextFrom: function () { var out = [], all = ctx.steps ? ctx.steps() : []; for (var k = 0; k < all.length; k++) if (all[k].stage === "route-next") out.push(all[k].info.from); return out; } };
        });
    });
}

function nativeCalls(a) { return a.exec.filter(function (c) { return /dotnet/.test(c); }).length; }
function launcherCalls(a) { return a.exec.filter(function (c) { return /app_launcher -s org\.tizen\.tv-viewer/.test(c); }).length; }

(async function () {
    /* 1. root there, the native helper works and the TV really switches: the root route, no fallback, no retry */
    var a = await run({});
    assert.strictEqual(a.r, true, "the switch reports success");
    assert.strictEqual(nativeCalls(a), 1, "one native hand-off");
    assert.strictEqual(a.appControl, 0, "app-control is not used");
    assert.strictEqual(a.tvwin.length, 0, "tvwindow is not used");
    assert.strictEqual(a.timers.indexOf(700), -1, "no 700 ms retry when the first one worked");
    assert.strictEqual(a.route, "native-capi", "the root route is the one recorded");
    assert(a.steps.indexOf("source-verified") >= 0, "the TV itself confirmed the new input");
    assert.strictEqual(a.steps.indexOf("native-route-rejected"), -1, "a route that did switch is not questioned");

    /* 1b. the owner's TV: exit 0, transport confirmed, and the input does not change. The window API is tried
       first, then app-control, then the root launcher, and the record names the route that really ran. */
    var b0 = await run({ neverSwitches: true });
    assert.strictEqual(nativeCalls(b0), 1, "the native hand-off ran once");
    assert(b0.steps.indexOf("native-route-rejected") >= 0, "exit 0 alone is not success: the route is rejected");
    assert.strictEqual(b0.tvwin.length, 1, "the window API is tried after the native route changed nothing");
    assert.strictEqual(typeof b0.tvwin[0], "object", "tvwindow.setSource gets the source object, not a name string");
    assert(b0.steps.indexOf("route-next") >= 0, "a route that reported success and changed nothing hands over");
    assert.strictEqual(b0.firstStepInfo("route-next").from, "web-app-control", "app-control is the first route tried after a false success");
    assert.strictEqual(b0.appControl, 1, "app-control is tried");
    assert.strictEqual(launcherCalls(b0), 1, "the root launcher is tried next");
    assert.deepStrictEqual(b0.routeNextFrom(), ["web-app-control", "app-launcher-fallback", "tvwindow"], "the routes run in the original launcher's order, the window API last");
    assert.strictEqual(b0.route, "no-route-opened-the-input", "the record never keeps a route that changed nothing");
    assert(b0.steps.indexOf("all-routes-failed") >= 0, "the log ends by saying no route opened the input");
    assert.strictEqual(b0.toasts.length, 0, "nothing is said on screen");

    /* 1c. the TV publishes no current source at all and the app is still in front: the switch cannot be read
       back, so the next route is tried rather than the first one being trusted */
    var b1 = await run({ rootDown: true, noCurrentSource: true });
    assert(b1.steps.indexOf("source-unreadable") >= 0, "an unreadable answer is written down as such");
    assert.strictEqual(b1.tvwin.length, 1, "with nothing to read back, the window API is still tried");
    assert.strictEqual(b1.route, "tvwindow", "the window route is the one recorded");
    assert(b1.steps.indexOf("unverified-final") >= 0, "the log says the last route could not be confirmed");
    assert.strictEqual(launcherCalls(b1), 0, "no other app is started on a TV whose input cannot be read back");

    /* 1d. nothing to read back, but the TV did drop this app to the background: that is the one sign available */
    var b2 = await run({ rootDown: true, noCurrentSource: true, hidden: true });
    assert(b2.steps.indexOf("page-hidden") >= 0, "the background sign is written down");
    assert.strictEqual(b2.tvwin.length, 0, "no further route after the TV left this app");

    /* 2. root there, the native helper fails twice: the plain route takes over, silently */
    var b = await run({ nativeFails: true });
    assert.strictEqual(nativeCalls(b), 2, "one native attempt, then the single retry");
    assert(b.timers.indexOf(700) >= 0, "the retry waits 700 ms");
    assert.strictEqual(b.appControl, 1, "app-control opens the input");
    assert.strictEqual(b.route, "web-app-control", "the plain route is recorded");
    assert.strictEqual(b.toasts.length, 0, "nothing is said on screen");

    /* 3. root not available: the plain route at once, the helper is never tried */
    var c = await run({ rootDown: true });
    assert.strictEqual(nativeCalls(c), 0, "no native attempt without root");
    assert.strictEqual(c.appControl, 1, "app-control opens the input");
    assert.strictEqual(c.timers.indexOf(700), -1, "no retry waiting at all");
    assert.strictEqual(c.route, "web-app-control");
    assert.strictEqual(c.toasts.length, 0, "silent");

    /* 3b. Vetro not installed at all: same as root not available */
    var d = await run({ noVetro: true });
    assert.strictEqual(nativeCalls(d), 0, "no native attempt without Vetro");
    assert.strictEqual(d.appControl, 1, "app-control opens the input");
    assert.strictEqual(d.route, "web-app-control");

    /* 4. no root, app-control refused and the root launcher refused: the Tizen window API is the route left */
    var e = await run({ rootDown: true, webFails: true, vetroFails: true });
    assert.strictEqual(e.tvwin.length, 1, "tvwindow.setSource is called once");
    assert.strictEqual(e.tvwin[0] && e.tvwin[0].type, "HDMI", "tvwindow.setSource gets the HDMI source object");
    assert.strictEqual(e.route, "tvwindow", "the window route is recorded");
    assert.strictEqual(e.toasts.length, 0, "silent");

    /* 5. every plain route refused: the root app_launcher is the last resort */
    var f = await run({ rootDown: true, webFails: true, tvwindowFails: true });
    assert.strictEqual(launcherCalls(f), 1, "app_launcher is tried last");
    assert.strictEqual(f.route, "app-launcher-fallback");

    /* 6. every route refused: the caller still gets a rejection, and still no message from here */
    var g = await run({ rootDown: true, webFails: true, tvwindowFails: true, vetroFails: true }).then(function (x) { return x; }, function (err) { return { rejected: String(err && err.message) }; });
    assert(g.rejected, "the switch reports the failure to its caller");


    /* 7. every step is written down, oldest first, and the input is read before anything is asked for */
    assert(a.steps.indexOf("requested") >= 0 && a.steps.indexOf("source-found") >= 0, "the request and the found source are recorded");
    assert.strictEqual(a.steps[0], "current-source", "the input the TV is on is read first");
    assert(c.steps.indexOf("plain-route-first") >= 0, "the reason the plain route went first is recorded");
    assert(e.steps.indexOf("app-control-error") >= 0 && e.steps.indexOf("tvwindow-start") >= 0 && e.steps.indexOf("tvwindow-ok") >= 0, "the failed route and the working one are both recorded");

    /* 8. the app-control call is the original launcher's, field for field */
    assert.deepStrictEqual(c.ctlPairs.map(function (kv) { return kv[0]; }),
        ["change_source", "sourceType", "sourceName", "sourceIcon", "mbrIndex"],
        "app-control sends the four source fields and mbrIndex, and no requestor field");
    assert.strictEqual(c.ctlPairs[0][1], "13", "change_source is the HDMI 1 code");
    assert.strictEqual(c.ctlPairs[1][1], "13", "sourceType is the same code");
    assert(/\.webp$/.test(c.ctlPairs[3][1]), "the source icon is the theme .webp asset");
    assert.strictEqual(c.ctlPairs[4][1], "-2", "mbrIndex is -2");
    var vetro = f.exec.filter(function (x) { return /app_launcher -s org\.tizen\.tv-viewer/.test(x); })[0] || "";
    assert(vetro.indexOf("__K_EX_LAUNCH_REQUESTOR") >= 0, "app_launcher carries the requestor field");
    assert(vetro.indexOf("mbrIndex") < 0, "app_launcher does not carry mbrIndex");
    assert(vetro.indexOf(".webp") >= 0, "app_launcher carries the same .webp icon");

    console.log("ok   source switch: the TV's own answer decides, a route that changed nothing hands over, silent either way");
})().catch(function (e) { console.error(e); process.exit(1); });
