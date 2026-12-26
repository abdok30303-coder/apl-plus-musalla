/* v8.9.137: the HDMI input request is the original launcher's, field for field (v8.9.133), and it must never again
   end at "the call said it worked and the screen did nothing". The manager's screen stopped opening an input from
   the launcher after v8.9.133 removed everything around the request, so this pins the request itself AND the four
   things that make it land on a real screen: the launcher's sound let go first, a timeout on the app-control call,
   the root app_launcher call after it, and the screen's own answer deciding whether the input opened. */
var assert = require("assert"), fs = require("fs"), path = require("path");
function read(p) { return fs.readFileSync(path.join(__dirname, "..", "app", "js", p), "utf8"); }
var sys = read("system.js"), src = read("sources.js"), tree = read("settings-tree.js");

/* ---- 1. the request is still the original's ---- */
assert(sys.indexOf("function switchSource(type, label, opts) {") > 0, "switchSource keeps the original request and gains one options argument");
assert.strictEqual(sys.split('["change_source", n]').length - 1, 1, "the request is built once");
assert(sys.indexOf('["sourceName", String(label || "HDMI " + (type - 12)).replace(/[^A-Za-z0-9 +-]/g, "")]') > 0,
    "the source name is the original's (sanitised, tile label first)");
assert.strictEqual(sys.split('"sourceIcon"').length - 1, 1, "the icon field is sent once");
assert(sys.indexOf('+ ".webp";') > 0, "the icon is the theme asset with the original extension");
assert.strictEqual(sys.split('["mbrIndex", "-2"]').length - 1, 1, "mbrIndex belongs to the app-control call only");
assert.strictEqual(sys.split('__K_EX_LAUNCH_REQUESTOR').length - 1, 1, "the requestor belongs to the app_launcher call only");
assert(sys.indexOf('app_launcher -s org.tizen.tv-viewer " + args') > 0, "the root route is the original app_launcher call");
assert(src.indexOf('sys.switchSource(c.sourceType, c.type === "TV" ? "TV" : c.port)') > 0, "the Sources screen still sends the same call");

/* ---- 2. nothing may be sent while the launcher's own sound is still open ---- */
assert(sys.indexOf("function releaseMediaForSource()") > 0, "the media release is back");
assert(sys.indexOf("APL.radio.releaseForVideo") > 0, "the radio's AVPlay session is released");
assert(/return \(quiet \? Promise\.resolve\(""\) : releaseMediaForSource\(\)\)\.then\(function \(\) \{/.test(sys),
    "the release comes before any route is asked (and is skipped on the quiet way back)");

/* ---- 3. a route that never calls back cannot leave the tile dead ---- */
assert(sys.indexOf("function within(ms, run)") > 0, "every route is given a deadline");
assert(/attempt\("app-control", viaAppControl, 2500\)/.test(sys), "app-control is given 2.5 s, then it is over");
/* v8.9.341: 90 s, like every other root route - his own root test measured 25,095 ms, so 6 s
   threw away a route that was working. */
assert(/return used \? used : \(quiet \? null : attempt\("app-launcher", viaVetro, 90000\)\)/.test(sys),
    "the root app_launcher call follows when app-control failed or timed out (never on the quiet way back)");
/* v8.9.139: the switch writes through one note function, so the quiet way back keeps its own record */
assert(sys.indexOf('var note = quiet ? backNote : hdmiNote;') > 0, "the switch picks the record it writes into");
assert(sys.indexOf('note(route + "-error"') > 0, "a failed route is written down");

/* ---- 4. the screen's own answer decides, not the call's return value ---- */
assert(sys.indexOf('getPropertyValue("VIDEOSOURCE"') > 0, "the current input is read back from the screen");
assert(sys.indexOf('note("tv-on-input"') > 0 && sys.indexOf('note("tv-still-on-other"') > 0,
    "an input the screen did not leave is not counted as switched");
assert(/var tries = 0, MAX = 4, GAP = 700;/.test(sys) && /return wait\(GAP\)\.then\(check\);/.test(sys),
    "the screen is asked again over a short window instead of once after a fixed wait");
assert(sys.indexOf("readback-late") < 0, "elapsed time alone is no longer accepted as proof that the input opened");
assert(sys.indexOf("tv-other-source-page-hidden") > 0, "an input the screen names differently counts once the app is behind it");
assert(sys.indexOf("tv-source-unreadable") > 0, "a screen that publishes no current input falls back to the page going hidden");

/* ---- 5. Game Mode can no longer hold up or cancel the switch ---- */
assert(sys.indexOf("game.applyOnInput().then(function () {") < 0, "Game Mode is not awaited in front of the request any more");
/* v8.9.189: Game Mode is kept per input - an explicit record for this input wins over the gameOnHdmi default */
assert(/var gRec = \(pref\("gameInputs"\) \|\| \{\}\)\["IN" \+ n\]/.test(sys),
    "the input's own Game Mode record is read for the input that opened");
assert(/if \(!quiet && isHdmi && pref\("gameOnHdmi"\) !== false\) \{\n\s+var gWant = \(gRec !== false\);/.test(sys),
    "the master switch gates the whole thing, and an input recorded as off is the only thing that turns it off");
assert(sys.indexOf("gRec === true ||") < 0, "a record of on no longer beats the master switch being off");
assert(/else if \(!quiet && pref\("gameWanted"\)\) \{ try \{ game\.applyOnInput\(\)\.catch\(function \(\) \{\}\); \} catch \(e\) \{\} \}/.test(sys),
    "and the held request still applies on the other inputs");
assert(/if \(!used\) \{ if \(!quiet\) restoreMedia\(\); throw new Error/.test(sys), "Game Mode runs only when an input really opened");
assert(sys.indexOf("function restoreMedia()") > 0 && /function \(e\) \{ if \(!quiet\) restoreMedia\(\); throw e; \}/.test(sys),
    "a switch that opened nothing gives the launcher's own sound back");

/* ---- 6. the screen tells us which route worked ---- */
assert(sys.indexOf('var HDMI_RECORD_KEY = "apl.hdmiSwitch"') > 0, "the last switch is recorded on the TV");
assert(sys.indexOf("hdmiRecord: hdmiRecord") > 0, "the record is readable from the settings");
assert(tree.indexOf('APL.t("HDMI Switch Record")') > 0, "Settings > About This Screen shows the record");
assert(tree.indexOf("sys.hdmiRecord()") > 0, "the settings row reads the record, it does not re-run a switch");

console.log("ok");

/* ---- 7. and it behaves: the ladder, run for real against fake Tizen objects ---- */
var vm = require("vm");
var start = sys.indexOf('    var HDMI_RECORD_KEY = "apl.hdmiSwitch";');
var stop = sys.indexOf('    /* Apps running right now (ids), without going through Vetro. */');
assert(start > 0 && stop > start, "the switch block is where the test expects it");
var block = sys.slice(start, stop);
var build = new Function("APL", "tz", "tvExec", "pref", "game", "actx", "global", "PREVIEW",
    "setTimeout", "clearTimeout", "Date", "Promise", "JSON", "String", "Number", "Error",
    block + "\nreturn { switchSource: switchSource, hdmiRecord: hdmiRecord };");

function rig(opts) {
    opts = opts || {};
    var store = {}, timers = [], now = 1000, log = [], reads = 0, tvSource = opts.tvSource || { type: "TV", number: 1 };
    function later(fn, ms) { timers.push({ at: now + (ms || 0), fn: fn }); return timers.length; }
    function cancel(id) { if (timers[id - 1]) timers[id - 1].fn = null; }
    function nextTimer() {
        var t = null;
        for (var i = 0; i < timers.length; i++) if (timers[i].fn && (!t || timers[i].at < t.at)) t = timers[i];
        if (!t) return false;
        var f = t.fn;
        t.fn = null;
        if (t.at > now) now = t.at;
        f();
        return true;
    }
    var g = {
        localStorage: {
            getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
            setItem: function (k, v) { store[k] = String(v); }
        },
        document: { visibilityState: opts.hidden ? "hidden" : "visible" }
    };
    var APL = {
        t: function (k) { return k; },
        radio: { releaseForVideo: function () { log.push("release"); return true; } }
    };
    var tz = {
        ApplicationControlData: function (k, v) { this.k = k; this.v = v; },
        ApplicationControl: function () {},
        application: {
            launchAppControl: function (ctl, id, ok, fail) {
                log.push("app-control");
                if (opts.appControl === "ok") ok();
                else if (opts.appControl === "error") fail(new Error("refused"));
                /* "silent": never calls back, which is the case that used to leave the tile dead */
            }
        },
        systeminfo: {
            getPropertyValue: function (name, cb) {
                reads++;
                log.push("read");
                cb({ currentSource: typeof opts.tvSource === "function" ? opts.tvSource(reads) : tvSource });
            }
        }
    };
    var tvExec = function (cmd) { log.push("app-launcher"); return Promise.resolve({ ok: opts.vetroOk !== false }); };
    var applied = [];
    var game = { applyOnInput: function () { applied.push("game"); return opts.gameRejects ? Promise.reject(new Error("no")) : Promise.resolve(); },
                 /* v8.9.188: an HDMI input applies Game Mode directly (the AVOC call), so the rig records that too */
                 set: function (on) { applied.push("set:" + on); return opts.gameRejects ? Promise.reject(new Error("no")) : Promise.resolve({ available: true, on: !!on }); } };
    var api = build(APL, tz, tvExec, function (k) {
                        if (k === "gameWanted") return !!opts.gameWanted;
                        if (k === "gameOnHdmi") return opts.gameOnHdmi;   /* undefined = the default, on */
                        return undefined;
                    },
                    game, { state: "running", suspend: function () { log.push("suspend"); } }, g, false,
                    later, cancel, { now: function () { return now; } }, Promise, JSON, String, Number, Error);
    return { api: api, log: log, applied: applied, nextTimer: nextTimer, record: function () { return api.hdmiRecord(); } };
}
async function drive(promise, r) {
    var done = false, value, error;
    promise.then(function (v) { done = true; value = v; }, function (e) { done = true; error = e; });
    for (var i = 0; i < 200 && !done; i++) {
        for (var k = 0; k < 60; k++) await null;     /* let the promise chain run before the next timer */
        if (done) break;
        r.nextTimer();
    }
    for (var j = 0; j < 6; j++) await null;
    if (!done) throw new Error("the switch never settled");
    if (error) throw error;
    return value;
}

process.on("unhandledRejection", function (e) { console.log("FAIL(unhandled): " + (e && e.message)); process.exit(1); });
(async function () {
    /* a route that never answers: the root call opens the input, and the record says so */
    var r1 = rig({ appControl: "silent", tvSource: { type: "HDMI", number: 1 } });
    var ok1 = await drive(r1.api.switchSource(13, "PC"), r1);
    assert.strictEqual(ok1, true, "the switch reports success once a later route opened the input");
    assert(r1.log.indexOf("app-control") > 0 && r1.log.indexOf("app-launcher") > r1.log.indexOf("app-control"),
        "app-control was tried first, then the root app_launcher call: " + r1.log.join(","));
    assert(r1.log.indexOf("release") < r1.log.indexOf("app-control"), "the launcher's sound was let go before the request");
    assert.strictEqual(r1.record().route, "app-launcher", "the record names the route that really opened the input (got " + r1.record().route + ")");

    /* app-control answers and the screen is already on the input: nothing else is asked */
    var r2 = rig({ appControl: "ok", tvSource: { type: "HDMI", number: 1 } });
    var ok2 = await drive(r2.api.switchSource(13, "PC"), r2);
    assert.strictEqual(ok2, true, "a switch the screen confirms is done");
    assert(r2.log.indexOf("app-launcher") < 0, "no second route is asked when the screen says it is on the input");
    assert.strictEqual(r2.record().route, "app-control", "the record says app-control");

    /* app-control answers, the screen stays where it was: the root call takes over */
    var r3 = rig({ appControl: "ok", tvSource: function (n) { return n <= 4 ? { type: "TV", number: 1 } : { type: "HDMI", number: 1 }; } });
    var ok3 = await drive(r3.api.switchSource(13, "PC"), r3);
    assert.strictEqual(ok3, true, "a call that reported success but changed nothing does not end the switch");
    assert(r3.log.indexOf("app-launcher") > 0, "the root call was tried after the screen said it had not moved");
    assert(r3.record().steps.some(function (x) { return x.stage === "tv-still-on-other"; }), "the record keeps the screen's answer");

    /* nothing opens it: the launcher says so instead of going quiet */
    var r4 = rig({ appControl: "error", vetroOk: false, tvSource: { type: "TV", number: 1 } });
    var failed = null;
    try { await drive(r4.api.switchSource(13, "PC"), r4); } catch (e) { failed = e; }
    assert(failed && /refused the input change/.test(failed.message), "a switch no route opened rejects with the screen's own words");
    assert.strictEqual(r4.record().stage, "failed", "the record says the switch failed");

    /* Game Mode can no longer stop it: it runs after, and its refusal is swallowed */
    var r5 = rig({ appControl: "ok", tvSource: { type: "HDMI", number: 1 }, gameWanted: true, gameRejects: true });
    var ok5 = await drive(r5.api.switchSource(13, "PC"), r5);
    assert.strictEqual(ok5, true, "a refusing Game Mode does not undo an input that opened");
    assert(r5.applied.length === 1 && r5.applied[0] === "set:true" && r5.log.indexOf("read") > 0,
        "Game Mode is applied after the hand-off, not in front of it (v8.9.188: the HDMI call): " + r5.applied.join(","));

    /* v8.9.188: the option switched off puts the old held request back in charge, and a TV input never takes the HDMI path */
    var r5b = rig({ appControl: "ok", tvSource: { type: "HDMI", number: 1 }, gameWanted: true, gameOnHdmi: false });
    await drive(r5b.api.switchSource(13, "PC"), r5b);
    assert.deepStrictEqual(r5b.applied, ["game"], "option off: the held request applies, exactly as before");
    var r5c = rig({ appControl: "ok", tvSource: { type: "TV", number: 1 }, gameOnHdmi: true });
    await drive(r5c.api.switchSource(0, "TV"), r5c);
    assert.deepStrictEqual(r5c.applied, [], "a TV input never turns Game Mode on");

    /* an input the screen names differently from the number it was asked for (USB-C is asked for as 14): a page that
       went hidden while the screen answers with another input is a switch that happened */
    var r6 = rig({ appControl: "ok", tvSource: { type: "DP", number: 1 }, hidden: true });
    var ok6 = await drive(r6.api.switchSource(14, "USB-C"), r6);
    assert.strictEqual(ok6, true, "an input the screen names differently is not reported as refused while the page is hidden");
    assert(r6.log.indexOf("app-launcher") < 0, "and no second route is fired for it");
    /* v8.9.349: the page going away is not proof the input opened - the old picture can still be on the
       screen. It counts as an assumed switch: no second route, but no tint and no Game Mode call either. */
    assert.strictEqual(r6.record().stage, "assumed-open", "the record says the switch is assumed, not confirmed");
    assert.deepStrictEqual(r6.applied, [], "and Game Mode is never written to an input that was not confirmed");

    /* the same answer with the page still in front is a switch that did not happen */
    var r7 = rig({ appControl: "ok", tvSource: { type: "DP", number: 1 }, hidden: false });
    var failed7 = null;
    try { await drive(r7.api.switchSource(14, "USB-C"), r7); } catch (e) { failed7 = e; }
    assert(failed7 && /refused the input change/.test(failed7.message), "with the page still in front the same answer is a failed switch");

    console.log("ok   the switch behaves: timeout, fallback, read-back, record, Game Mode after");
})().catch(function (e) { console.log("FAILED: " + (e && e.message)); process.exit(1); });
