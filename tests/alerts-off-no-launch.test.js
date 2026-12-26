/* v8.9.142: the manager turned the prayer alerts off and the launcher still opened on the TV at every prayer time.
   Two holes: nothing cleared the alarms already registered at the moment the switch went off (the only clear was
   the next boot, the next return to the launcher or the six-hour tick), and clearAlarms() could drop an alarm's id
   while the alarm itself stayed in the system, so nothing could ever remove it. This runs the real
   app/js/prayer-alert.js against a stubbed Tizen alarm API and a stubbed app launch:
   - alerts off: the sync clears every alarm (removeAll, or the apl_alert payload through getAll) and adds none;
   - an id is only forgotten when the system really let the alarm go;
   - switching the pref off clears at that moment (the onPref wiring);
   - an alarm launch with the alerts off hides the app instead of leaving the launcher on the screen;
   - with the alerts on, everything is exactly as before (alarms registered, card shown, sound asked for). */
var fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer-alert.js"), "utf8");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("ok   " + m); }

function world(opts) {
    opts = opts || {};
    var store = {}, timers = [], prefs = opts.prefs || {};
    var added = [], onScreen = [], removed = [], removeAll = 0, hidden = 0, exited = 0, shown = [], audioEl = null, prefHooks = {};
    var list = opts.saved || [];
    if (list.length) store["apl.alarmIds"] = JSON.stringify(list);

    function noop() {}
    function makeEl(tag) {
        var el = { tag: tag, style: {}, handlers: {}, src: "", volume: 1, preload: "", className: "",
            setAttribute: noop, appendChild: noop,
            addEventListener: function (t, h) { el.handlers[t] = h; },
            removeEventListener: function (t, h) { if (el.handlers[t] === h) delete el.handlers[t]; },
            play: function () { return Promise.resolve(); }, pause: noop };
        if (tag === "audio") audioEl = el;
        return el;
    }
    var doc = {
        readyState: "complete", hidden: false,
        addEventListener: noop, removeEventListener: noop,
        createElement: makeEl,
        body: { appendChild: noop, classList: { add: noop, remove: noop } },
        head: { appendChild: noop },
        fonts: null
    };

    var app = {
        appInfo: { id: "APLMusalla.Home" },
        hide: function () { hidden++; },
        exit: function () { exited++; },
        getRequestedAppControl: function () {
            return opts.launch ? { appControl: { data: [{ key: "apl_alert", value: [opts.launch] }] } } : null;
        }
    };
    var tizen = {
        application: { getCurrentApplication: function () { return app; } },
        AlarmAbsolute: function (d) { this.date = d; },
        ApplicationControl: function (op, uri, cn, cc, data) { this.data = data; },
        ApplicationControlData: function (k, v) { this.key = k; this.value = v; }
    };
    if (!opts.noAlarmApi) {
        /* the alarms an earlier run registered are on the screen already, so the list shows them */
        (opts.saved || []).forEach(function (e) {
            onScreen.push({ id: e.id, ac: { data: [{ key: "apl_alert", value: [e.key || "dhuhr"] }] } });
        });
        tizen.alarm = {
            add: function (al, id, ac) { var aid = "al" + (added.length + 1); added.push({ id: aid, app: id, ac: ac }); onScreen.push({ id: aid, ac: ac }); return aid; },
            remove: function (id) { if (opts.removeThrows) throw new Error("remove refused"); removed.push(id); },
            removeAll: opts.noRemoveAll ? undefined : function () { removeAll++; },
            /* v8.9.321: the platform's list, as the real one behaves: what has not been removed yet is still
               there, with its own app control. */
            getAll: opts.getAll ? opts.getAll : function () {
                return onScreen.filter(function (a) { return removed.indexOf(a.id) === -1; }).map(function (a) {
                    return { id: a.id, getAppControl: function () { return a.ac; } };
                });
            }
        };
    }

    var APL = {
        lang: "ar",
        t: function (k) { return k; },
        tx: function (k) { return k; },
        digits: function (x) { return String(x); },
        toast: noop,
        adhanScreen: { show: function (o) { shown.push(o); }, done: noop, close: noop },
        sys: {
            pref: function (k) { return Object.prototype.hasOwnProperty.call(prefs, k) ? prefs[k] : undefined; },
            setPref: function (k, v) { prefs[k] = v; },
            onPref: function (k, fn) { (prefHooks[k] = prefHooks[k] || []).push(fn); },
            noVetro: function () { return true; }
        },
        prayer: {
            list: function () { return []; },
            upcoming: function (days) { return opts.upcoming || []; },
            todayKey: function () { return "2026-12-14"; }
        },
        bgAudio: null, radio: null, audioPack: null, quranAudio: null
    };

    var win = {
        APL: APL, document: doc, tizen: opts.noAlarmApi ? {} : tizen,
        localStorage: {
            getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
            setItem: function (k, v) { store[k] = String(v); },
            removeItem: function (k) { delete store[k]; }
        },
        setTimeout: function (fn, ms) { timers.push({ fn: fn, ms: ms || 0 }); return timers.length; },
        clearTimeout: function (id) { if (timers[id - 1]) timers[id - 1].fn = null; },
        setInterval: function () { return 0; }, clearInterval: noop,
        addEventListener: noop, removeEventListener: noop,
        Date: Date, Math: Math, JSON: JSON, String: String, Number: Number, Object: Object, Array: Array,
        parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN, RegExp: RegExp, Error: Error, Promise: Promise,
        console: console, Uint8Array: Uint8Array, Intl: Intl
    };
    win.window = win;
    vm.runInNewContext(src, win);
    function flush(n) { var p = Promise.resolve(); for (var i = 0; i < (n || 4); i++) p = p.then(function () {}); return p; }
    return {
        P: APL.prayerAlert, APL: APL, store: store,
        added: added, removed: removed, hidden: function () { return hidden; }, exited: function () { return exited; },
        removeAll: function () { return removeAll; }, shown: shown, prefHooks: prefHooks,
        audio: function () { return audioEl; }, flush: flush
    };
}

(async function () {
    /* ---- 1. alerts off: the sync clears the alarms and registers none ---- */
    var saved = [{ id: "a1", at: Date.now() + 3600000, key: "dhuhr" }, { id: "a2", at: Date.now() + 7200000, key: "asr" }];
    var w = world({ prefs: { prayerAlerts: false }, saved: saved, upcoming: [{ key: "dhuhr", at: new Date(Date.now() + 3600000) }] });
    var n = await w.P.alarmSync();
    ok(n === 0, "with the alerts off the sync registers nothing (got " + n + ")");
    ok(w.removed.length === 2, "the two alarms it had registered were removed by id (got " + w.removed.length + ": " + JSON.stringify(w.removed) + ")");
    ok(w.removeAll() === 1, "and every alarm this app registered was swept (removeAll)");
    ok(w.added.length === 0, "no alarm was added while the alerts are off (got " + w.added.length + ")");
    ok(!w.store["apl.alarmIds"], "the record is empty, so nothing is left to fire");
    var d = w.P.alarmDiag();
    ok(d && d.route === "off", "the readiness line says the route is off (got " + (d && d.route) + ")");

    /* ---- 2. an id is only forgotten when the system let the alarm go ---- */
    var w2 = world({ prefs: { prayerAlerts: false }, saved: saved, removeThrows: true, noRemoveAll: true, noAlarmApi: false });
    w2.APL.sys.pref = function (k) { return k === "prayerAlerts" ? false : undefined; };
    await w2.P.alarmSync();
    var kept = JSON.parse(w2.store["apl.alarmIds"] || "[]");
    ok(kept.length === 2, "when remove() throws the ids are kept for the next attempt (got " + kept.length + ")");

    /* ---- 3. v8.9.321: a refusal is not a removal. removeAll() returning proves nothing while the screen
       still lists the alarm, so the record keeps it, marked as a failed attempt ---- */
    var w3 = world({ prefs: { prayerAlerts: false }, saved: saved, removeThrows: true });
    await w3.P.alarmSync();
    var kept3 = JSON.parse(w3.store["apl.alarmIds"] || "[]");
    ok(w3.removeAll() === 1 && kept3.length === 2 && kept3.every(function (e) { return e.failed === true; }),
       "a refused removal keeps the ids, marked as failed, for the next attempt");

    /* ---- 4. switching the pref off clears at that moment (the onPref wiring) ---- */
    var w4 = world({ prefs: { prayerAlerts: true }, saved: saved });
    ok(Array.isArray(w4.prefHooks.prayerAlerts) && w4.prefHooks.prayerAlerts.length === 1, "prayer-alert.js listens to the prayerAlerts pref itself");
    w4.APL.sys.setPref("prayerAlerts", false);
    w4.prefHooks.prayerAlerts.forEach(function (fn) { fn(false); });
    await w4.flush(6);
    ok(w4.removeAll() === 1 && !w4.store["apl.alarmIds"], "the moment the switch goes off, the registered alarms are cleared");

    /* ---- 5. an alarm launch with the alerts off leaves the screen instead of sitting on the launcher ---- */
    var w5 = world({ prefs: { prayerAlerts: false }, launch: "isha" });
    await w5.flush(4);
    ok(w5.hidden() === 1, "the alarm launch with the alerts off hides the app (hide called " + w5.hidden() + " time(s))");
    ok(w5.exited() === 0, "hide() was enough, so the app was not exited");
    ok(w5.shown.length === 0, "no adhan card is shown (got " + w5.shown.length + ")");
    ok(!w5.audio() || !w5.audio().src, "and no alert sound is asked for (got " + (w5.audio() && w5.audio().src) + ")");
    var d5 = w5.P.alarmDiag();
    ok(d5 && d5.launchOff === "isha" && d5.launchOffLeft === "hide", "the readiness line records the launch that was turned away (got " + JSON.stringify({ k: d5 && d5.launchOff, how: d5 && d5.launchOffLeft }) + ")");

    /* ---- 6. with the alerts on, the alarm path is exactly as before ---- */
    var w6 = world({ prefs: { prayerAlerts: true }, launch: "fajr" });
    await w6.flush(6);
    ok(w6.hidden() === 0 && w6.exited() === 0, "an alarm launch with the alerts on stays on the screen");
    ok(w6.shown.length === 1 && w6.shown[0].key === "fajr", "the adhan card is shown for that prayer (got " + JSON.stringify(w6.shown) + ")");
    ok(w6.audio() && /fajr\.wav$/.test(w6.audio().src || ""), "and the alert sound is the one that starts (got " + (w6.audio() && w6.audio().src) + ")");

    /* ---- 7. a normal launch (no alarm) never hides anything ---- */
    var w7 = world({ prefs: { prayerAlerts: false } });
    await w7.flush(4);
    ok(w7.hidden() === 0 && w7.exited() === 0, "opening the launcher by hand is not touched by any of this");

    /* ---- 8. the readiness answer says the alerts are off ---- */
    var st = w.P.alarmState();
    ok(st.off === true && st.scheduled === 0, "Alert Readiness reads off with nothing scheduled (got off=" + st.off + ", scheduled=" + st.scheduled + ")");

    console.log(fails ? ("FAILED " + fails) : "PASS: with the prayer alerts off the launcher registers no alarm, clears the ones it had (and the orphans), and an alarm launch leaves the screen; with them on nothing changed");
    process.exit(fails ? 1 : 0);
})();
