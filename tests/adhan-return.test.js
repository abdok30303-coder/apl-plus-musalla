/* v8.9.138: after the adhan the TV must go back to the input it was on (user, 10 Dec 2026: it stayed on the
   launcher). hide() alone does not do it on this screen, so the input the screen is left on is remembered and asked
   for again when the card closes - through the app-control request only, because this TV has no root and no Vetro.
   Nothing was playing at that moment, so the way back must not touch the launcher's sound and must not apply Game
   Mode. */
var assert = require("assert"), fs = require("fs"), path = require("path");
function read(p) { return fs.readFileSync(path.join(__dirname, "..", "app", "js", p), "utf8"); }
var sys = read("system.js"), card = read("adhan-screen.js");

/* ---- 1. the card asks for the screen back before it leaves the old way ---- */
assert(card.indexOf("function hideOrExit()") > 0, "hide()/exit() are kept as the fallback");
assert(card.indexOf("var S = APL.sys;") > 0 && card.indexOf("S.backToScreen()") > 0, "the card asks the system (APL.sys) for the screen it came from");
assert(card.indexOf('how = "source"') > 0, "the card records that it left by the source, not by hide");
assert(card.indexOf("APL.sys.captureBackSource()") > 0, "what the screen is on is read once, when the card opens");
assert(/if \(APL\.sys && APL\.sys\.refreshScreenBack\) APL\.sys\.refreshScreenBack\(\);/.test(card),
    "and the older read is still there as a fallback");
assert(/var num = String\(hd\.input\), got = null;/.test(sys) && /\/\^\(1\[3-6\]\)\$\//.test(sys),
    "the switch record is range-checked before it is used");

/* ---- 2. the way back is the HDMI tile's request, quiet ---- */
assert(sys.indexOf("function backToScreen()") > 0, "the system can take the screen back");
assert(/switchSource\(rec\.input, rec\.name, \{ quiet: true \}\)/.test(sys), "it uses the same request as the HDMI tile");
assert(sys.indexOf("function switchSource(type, label, opts)") > 0, "switchSource takes the quiet option");
assert(/return \(quiet \? Promise\.resolve\(""\) : releaseMediaForSource\(\)\)\.then/.test(sys),
    "the launcher's own sound is left alone on the way back");
/* v8.9.341: the fallback route waits 90 s, like every other root route - his own root test measured
   25,095 ms, so the old 6 s threw away a working route. */
assert(sys.indexOf('(quiet ? null : attempt("app-launcher", viaVetro, 90000))') > 0,
    "no Vetro on the way back: this screen has no root");
assert(sys.indexOf("if (!quiet && pref(\"gameWanted\"))") > 0, "Game Mode is not applied on the way back");
assert(sys.indexOf("if (!quiet) restoreMedia()") > 0, "a failed way back does not restart the radio");
assert(sys.indexOf('var ADHAN_BACK_KEY = "apl.adhanBack";') > 0, "the way back keeps a record of its own");
assert(sys.indexOf('hdmiNote("back-') < 0, "and never writes into the HDMI tile's record");
assert(sys.indexOf('backNote("back-start"') > 0 && sys.indexOf('backNote("back-opened"') > 0, "the steps are written into it");
assert(/function readCurrentSource\(ms\)/.test(sys) && /no answer in " \+ deadline \+ " ms/.test(sys),
    "the screen's answer has a deadline of its own, and every caller can set it");
assert(/var started = Date\.now\(\), BUDGET = 9000;/.test(sys) && /Math\.min\(tries === 1 \? 3000 : 1200, left\)/.test(sys),
    "the read-back keeps one budget: 3 s for the first question, 1.2 s after a timeout, 9 s in all");
assert(!/hdmiNote\(/.test(sys.slice(sys.indexOf("function switchSource(type, label, opts) {"),
                                    sys.indexOf('/* Apps running right now (ids)') )),
    "switchSource writes only into the record it is pointed at, never straight into the HDMI tile's");
assert(card.indexOf("clearTimeout(guard)") > 0 && card.indexOf("20000") > 0,
    "and the card leaves even if the way back never settles, with a guard longer than the whole read-back");
assert(/\} catch \(e\) \{[\s\S]{0,400}if \(guard\) \{ clearTimeout\(guard\); guard = 0; \}/.test(card),
    "a throw on the way in disarms the 12 s guard, so hideOrExit() cannot run again after the user is back");

/* ---- 3. and it behaves, run for real against fake Tizen objects ---- */
var vm = require("vm");
var start = sys.indexOf('    var HDMI_RECORD_KEY = "apl.hdmiSwitch";');
var stop = sys.indexOf('    /* Apps running right now (ids), without going through Vetro. */');
assert(start > 0 && stop > start, "the switch block is where the test expects it");
var block = sys.slice(start, stop);
var build = new Function("APL", "tz", "tvExec", "pref", "game", "actx", "global", "PREVIEW",
    "setTimeout", "clearTimeout", "Date", "Promise", "JSON", "String", "Number", "Error",
    block + "\nreturn { switchSource: switchSource, hdmiRecord: hdmiRecord, backToScreen: backToScreen," +
            " backTarget: backTarget, screenBack: screenBack, watchScreenBack: watchScreenBack," +
            " refreshScreenBack: refreshScreenBack, captureBackSource: captureBackSource, sourceNow: sourceNow, adhanBack: adhanBack };");

function rig(opts) {
    opts = opts || {};
    var store = {}, timers = [], now = 1000, log = [], reads = 0, handlers = [];
    if (opts.store) for (var k in opts.store) store[k] = opts.store[k];
    var tvSource = opts.tvSource || { type: "HDMI", number: 1 };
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
    var doc = {
        hidden: false,
        visibilityState: "visible",
        addEventListener: function (name, fn) { if (name === "visibilitychange") handlers.push(fn); }
    };
    var g = {
        localStorage: {
            getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
            setItem: function (k, v) { store[k] = String(v); },
            removeItem: function (k) { delete store[k]; }
        },
        document: doc
    };
    var APL = { t: function (k) { return k; }, radio: { releaseForVideo: function () { log.push("release"); return true; } } };
    var tz = {
        ApplicationControlData: function (k, v) { this.k = k; this.v = v; },
        ApplicationControl: function () {},
        application: {
            launchAppControl: function (ctl, id, ok, fail) {
                log.push("app-control:" + id);
                if (opts.appControl === "error") fail(new Error("refused"));
                else ok();
            }
        },
        systeminfo: {
            getPropertyValue: function (name, cb) {
                reads++;
                log.push("read");
                if (opts.silentSource) return;   /* the screen takes the question and never answers it */
                cb({ currentSource: typeof opts.tvSource === "function" ? opts.tvSource(reads) : tvSource });
            }
        }
    };
    var tvExec = function (cmd) { log.push("app-launcher"); return Promise.resolve({ ok: true }); };
    var applied = [];
    var game = { applyOnInput: function () { applied.push("game"); return Promise.resolve(); } };
    var api = build(APL, tz, tvExec, function () { return false; }, game,
                    { state: "suspended", suspend: function () { log.push("suspend"); }, resume: function () { log.push("resume"); } },
                    g, false, later, cancel, { now: function () { return now; } }, Promise, JSON, String, Number, Error);
    return {
        api: api, log: log, applied: applied, nextTimer: nextTimer, doc: doc,
        elapsed: function () { return now - 1000; },
        hide: function (on) { doc.hidden = !!on; doc.visibilityState = on ? "hidden" : "visible"; handlers.forEach(function (f) { f(); }); },
        store: function (k) { return store[k] ? JSON.parse(store[k]) : null; }
    };
}
async function drive(promise, r) {
    var done = false, value, error;
    promise.then(function (v) { done = true; value = v; }, function (e) { done = true; error = e; });
    for (var i = 0; i < 200 && !done; i++) {
        for (var k = 0; k < 60; k++) await null;
        if (done) break;
        r.nextTimer();
    }
    for (var j = 0; j < 6; j++) await null;
    if (!done) throw new Error("the way back never settled");
    if (error) throw error;
    return value;
}

process.on("unhandledRejection", function (e) { console.log("FAIL(unhandled): " + (e && e.message)); process.exit(1); });
(async function () {
    /* 1. leaving the launcher for HDMI 1 remembers HDMI 1 */
    var r1 = rig({ tvSource: { type: "HDMI", number: 1 } });
    r1.api.watchScreenBack();
    r1.hide(true);
    await drive(r1.api.sourceNow(), r1);
    var rec1 = r1.store("apl.screenBack");
    assert(rec1 && rec1.input === "13" && rec1.name === "HDMI 1", "the input the screen is left on is remembered");
    assert.strictEqual(r1.api.backTarget().input, "13", "and that is what the card goes back to");

    /* 2. the way back: app-control only, no sound, no Game Mode, and the screen's answer confirms it */
    var r2 = rig({ tvSource: { type: "HDMI", number: 1 } });
    r2.api.watchScreenBack();
    r2.hide(true);
    await drive(r2.api.sourceNow(), r2);
    r2.hide(false);
    var route = await drive(r2.api.backToScreen(), r2);
    assert.strictEqual(route, "app-control", "the input opens again through app-control");
    assert(r2.log.indexOf("app-control:org.tizen.tv-viewer") > 0, "the request goes to tv-viewer");
    assert(r2.log.indexOf("app-launcher") < 0, "no Vetro, no root");
    assert(r2.log.indexOf("release") < 0 && r2.log.indexOf("suspend") < 0, "the launcher's sound is not let go");
    assert.strictEqual(r2.applied.length, 0, "Game Mode is not applied on the way back");
    var rec2 = r2.api.adhanBack();
    assert.strictEqual(rec2.stage, "back-opened", "the adhan own record says the way back opened");
    assert.strictEqual(rec2.input, "13", "and which input it opened");
    assert.strictEqual(r2.api.hdmiRecord(), null, "the way back writes nothing at all into the HDMI tile's record");

    /* 3. nothing remembered, nothing opened by this app: no request is sent at all */
    var r3 = rig({});
    assert.strictEqual(r3.api.backTarget(), null, "nothing to go back to");
    var none = await drive(r3.api.backToScreen(), r3);
    assert.strictEqual(none, "", "and it says so");
    assert(r3.log.indexOf("app-control:org.tizen.tv-viewer") < 0, "nothing is sent to the screen");
    assert.strictEqual(r3.api.adhanBack().stage, "back-none", "the adhan own record says why nothing was tried");

    /* 4. the screen refuses: the card falls back to hide() and the radio is not restarted */
    var r4 = rig({ appControl: "error", tvSource: { type: "HDMI", number: 1 } });
    r4.api.watchScreenBack();
    r4.hide(true);
    await drive(r4.api.sourceNow(), r4);
    r4.hide(false);
    var failed = await drive(r4.api.backToScreen(), r4);
    assert.strictEqual(failed, "", "a refused way back resolves empty, it does not throw");
    assert.strictEqual(r4.api.adhanBack().stage, "back-failed", "and it is written down");
    assert(r4.log.indexOf("resume") < 0 && r4.log.indexOf("release") < 0, "no sound is touched");

    /* 5. a screen that publishes no current input: the last input this app opened is used */
    var r5 = rig({ store: { "apl.hdmiSwitch": JSON.stringify({ at: 900, stage: "opened", input: "15", route: "app-control" }) } });
    var t5 = r5.api.backTarget();
    assert(t5 && t5.input === "15" && t5.how === "switch-record", "the HDMI tile's own record is the fallback");

    /* 5a. v8.9.350: an assumed switch opened the input too - it is a place to come back to */
    var r5a = rig({ store: { "apl.hdmiSwitch": JSON.stringify({ at: 900, stage: "assumed-open", input: "14", route: "app-launcher" }) } });
    var t5a = r5a.api.backTarget();
    assert(t5a && t5a.input === "14" && t5a.how === "switch-record", "an assumed switch is used as the way back");

    /* 5b. a record is good for a day, and no longer */
    var r5b = rig({ store: { "apl.screenBack": JSON.stringify({ input: "13", name: "HDMI 1", type: "HDMI", number: 1, at: 1000 - 20 * 3600 * 1000, how: "hidden" }) } });
    assert.strictEqual(r5b.api.backTarget().input, "13", "a record from 20 hours ago still says where the TV was left");
    var r5c = rig({ store: { "apl.screenBack": JSON.stringify({ input: "13", name: "HDMI 1", type: "HDMI", number: 1, at: 1000 - 25 * 3600 * 1000, how: "hidden" }) } });
    assert.strictEqual(r5c.api.backTarget(), null, "a record older than a day is not returned to");

    /* 6. an alarm read: an HDMI answer is taken fresh, a TV answer is not */
    var r6 = rig({ tvSource: { type: "TV", number: 1 }, store: { "apl.screenBack": JSON.stringify({ input: "14", name: "HDMI 2", type: "HDMI", number: 2, at: 5, how: "hidden" }) } });
    await drive(r6.api.refreshScreenBack(), r6);
    assert.strictEqual(r6.store("apl.screenBack").input, "14", "a TV answer does not overwrite a real input");
    var r7 = rig({ tvSource: { type: "HDMI", number: 3 } });
    await drive(r7.api.refreshScreenBack(), r7);
    assert.strictEqual(r7.store("apl.screenBack").input, "15", "an HDMI answer is taken as the freshest truth");

    /* 7. the record is its own: the HDMI tile's last switch is left alone. The fixture names an input the way back
       does NOT use (15, while the screen is on HDMI 1 = 13), so a write into it could not hide behind equal values. */
    var HDMI_LAST = JSON.stringify({ at: 900, stage: "opened", input: "15", route: "app-control",
                                     steps: [{ at: 900, stage: "opened", info: { input: "15", route: "app-control" } }] });
    var r8 = rig({ tvSource: { type: "HDMI", number: 1 }, store: { "apl.hdmiSwitch": HDMI_LAST } });
    r8.api.watchScreenBack();
    r8.hide(true);
    await drive(r8.api.sourceNow(), r8);
    r8.hide(false);
    var route8 = await drive(r8.api.backToScreen(), r8);
    assert.strictEqual(route8, "app-control", "the way back opened HDMI 1");
    assert.strictEqual(JSON.stringify(r8.api.hdmiRecord()), HDMI_LAST,
        "the HDMI tile's record is byte for byte what it was: the way back wrote nothing into it");
    var ab = r8.api.adhanBack();
    assert(ab && ab.stage === "back-opened" && ab.input === "13", "the way back is written into its own record");
    assert((ab.steps || []).length >= 3, "and its steps are all there, from start to opened");
    var wroteHdmi = (ab.steps || []).some(function (st) { return /^opened$|^failed$/.test(st.stage) && st.info && st.info.input === "15"; });
    assert.strictEqual(wroteHdmi, false, "nothing from the way back leaked into the tile's record");

    /* 8. a screen that takes the question and never answers: the read settles anyway */
    var r9 = rig({ silentSource: true });
    var got = await drive(r9.api.sourceNow(), r9);
    assert.strictEqual(got, null, "no answer is treated as no answer, not as a promise that never settles");
    /* 9. a screen that never answers: the whole way back still settles well inside the card's 20 s guard */
    var r10 = rig({ silentSource: true, store: { "apl.screenBack": JSON.stringify({ input: "13", name: "HDMI 1", type: "HDMI", number: 1, at: 900, how: "hidden" }) } });
    var route10 = await drive(r10.api.backToScreen(), r10);
    assert.strictEqual(route10, "", "a screen that never answers resolves empty");
    assert.strictEqual(r10.api.adhanBack().stage, "back-failed", "and the way back is written down as failed");
    assert(r10.elapsed() < 20000, "the whole switch took " + r10.elapsed() + " ms of screen time, inside the card's 20 s guard");
    /* 10. review D3: the first adhan after hours of idleness - both records have aged out, so the card reads the
       screen once when it opens and that reading is what the way back uses. */
    var OLD = 1000 - 30 * 3600 * 1000;
    var r11 = rig({ tvSource: { type: "HDMI", number: 2 },
                    store: { "apl.screenBack": JSON.stringify({ input: "13", name: "HDMI 1", type: "HDMI", number: 1, at: OLD, how: "hidden" }),
                             "apl.hdmiSwitch": JSON.stringify({ at: OLD, stage: "opened", input: "13", route: "app-control" }) } });
    assert.strictEqual(r11.api.backTarget(), null, "with every record aged out there is nothing to go back to");
    await drive(r11.api.captureBackSource(), r11);
    var cap = r11.store("apl.screenBack");
    assert(cap && cap.input === "14" && cap.how === "card-open", "the card's own reading of the screen is stored fresh");
    assert.strictEqual(r11.api.backTarget().input, "14", "and it is what the way back goes to, not the stale record");
    assert.strictEqual(r11.api.backTarget().how, "card-open", "named as the card's reading");
    var route11 = await drive(r11.api.backToScreen(), r11);
    assert.strictEqual(route11, "app-control", "so the first adhan after a long idle still opens the input");

    /* 10b. a tuner answer at card open is the last resort only: an HDMI reading stays in front of it */
    var r12 = rig({ tvSource: { type: "TV", number: 1 },
                    store: { "apl.screenBack": JSON.stringify({ input: "15", name: "HDMI 3", type: "HDMI", number: 3, at: 900, how: "hidden" }) } });
    await drive(r12.api.captureBackSource(), r12);
    assert.strictEqual(r12.api.backTarget().input, "15", "a fresh HDMI record is not overruled by a tuner answer");
    assert.strictEqual(r12.store("apl.screenBack").input, "15", "and the tuner answer did not overwrite the HDMI record");
    var r12b = rig({ tvSource: { type: "TV", number: 1 } });
    await drive(r12b.api.captureBackSource(), r12b);
    assert.strictEqual(r12b.store("apl.screenWeak").input, "0", "with nothing else, the tuner answer is kept aside");
    assert.strictEqual(r12b.api.backTarget().input, "0", "and used rather than leaving the launcher");

    /* 11. review D3: an input number outside 13-16 and "0" is never turned into a silent jump to the tuner */
    var r13 = rig({ store: { "apl.hdmiSwitch": JSON.stringify({ at: 900, stage: "opened", input: "7", route: "app-control" }) } });
    assert.strictEqual(r13.api.backTarget(), null, "a stored input of 7 is not an input this app can return to");
    assert.strictEqual(r13.api.adhanBack().stage, "switch-record-ignored", "and it says so in the way back's record");
    var r13b = rig({ store: { "apl.hdmiSwitch": JSON.stringify({ at: 900, stage: "opened", input: "0", route: "app-control" }) } });
    assert.strictEqual(r13b.api.backTarget().input, "0", "0 is the tuner, and it is still honoured");
    var r13c = rig({ store: { "apl.hdmiSwitch": JSON.stringify({ at: 900, stage: "opened", input: "16", route: "app-control" }) } });
    assert.strictEqual(r13c.api.backTarget().input, "16", "16 is HDMI 4, the top of the range");

    console.log("ok   the adhan card goes back to the input the TV was on, without root and without Vetro");
})().catch(function (e) { console.log("FAILED: " + (e && e.message)); process.exit(1); });
