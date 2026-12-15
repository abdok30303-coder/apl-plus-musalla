/* node tests/adhan-repeat-mute.test.js — العيبان المشتركان: تكرار نفس الأذان عند الرجوع للتطبيق، والكتم اللي
   بيرجع بعد ٢٠ ثانية رغم إن المستخدم فكّه.

   بيشغّل app/js/prayer-alert.js الحقيقي على stubs للتلفزيون (alarm API، tvaudiocontrol، power) وعلى عنصر صوت
   بيطلّع حدث "playing" و"ended" زي التلفزيون، وبيغطي:
     1. منبه بيفتح التطبيق → الأذان بيتشغّل وبيتسجّل، فرجوع المستخدم خلال ٨ دقايق مابيعيدوش.
     2. الأذان اللي لسه شغال وقت الرجوع مابيتشغّلش تاني.
     3. لو الصوت فشل يبدأ، التسجيل مابيحصلش، فالرجوع لسه بيعيد الأذان (الاسترجاع محفوظ).
     4. الكتم: التلفزيون كان مكتوم → بيتفك، وبيرجع بعد نهاية الأذان مرة واحدة بس.
     5. مفيش كتم أعمى عند ٢٠ ثانية (ده كان العيب).
     6. لو المستخدم غيّر الكتم بنفسه خلال الأذان، التطبيق مابيرجّعش الكتم تاني.
     7. التنبيهات مقفولة: مفيش تشغيل ومفيش أي لمس للكتم.
   وبيتأكد إن مؤقت التنبيه داخل التطبيق (js/prayer.js) بيسأل playedRecently قبل ما يشغّل نفس الصلاة.
   PA_SRC=... node tests/adhan-repeat-mute.test.js  بيشغّل نسخة تانية من الملف (لإثبات إن الاختبار بيفشل قبل الإصلاح). */
"use strict";
var fs = require("fs"), vm = require("vm"), path = require("path");
var SRC = process.env.PA_SRC || path.join(__dirname, "..", "app", "js", "prayer-alert.js");
var src = fs.readFileSync(SRC, "utf8");
var PRAYER_SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "prayer.js"), "utf8");
var fails = 0;
function lastAlertOf(P) { return (P.lastAlert && P.lastAlert()) || null; }
function pendingOf(P) { return (P.launchPending && P.launchPending()) || ""; }
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("ok   " + m); }

function world(opts) {
    opts = opts || {};
    var store = {}, timers = [], seq = 0, audioEl = null, plays = 0, mutes = [], toasts = [];
    function noop() {}
    function fire(el, type) { (el.handlers[type] || []).slice().forEach(function (h) { h(); }); }
    function addEl(tag) {
        var el = { tag: tag, style: {}, handlers: {}, src: "", volume: 1, preload: "", className: "",
            setAttribute: noop, appendChild: noop,
            addEventListener: function (t, h) { (el.handlers[t] = el.handlers[t] || []).push(h); },
            removeEventListener: function (t, h) { var a = el.handlers[t] || []; var i = a.indexOf(h); if (i >= 0) a.splice(i, 1); },
            play: function () {
                plays++;
                if (opts.failPlay) return Promise.reject(new Error("no sound"));
                if (!opts.noPlaying) setTimeoutStub(function () { fire(el, "playing"); }, 0);   /* noPlaying = the sound never reports it started */
                return Promise.resolve();
            },
            pause: noop };
        if (tag === "audio") audioEl = el;
        return el;
    }
    function fireAll(el, type) { (el.handlers[type] || []).slice().forEach(function (h) { h(); }); }
    var doc = {
        readyState: "loading", hidden: !!opts.hidden,   /* boot's arm() waits for DOMContentLoaded, which this harness never fires: each case calls alarmPlay() itself */
        addEventListener: noop, removeEventListener: noop,
        createElement: addEl,
        body: { appendChild: noop, classList: { add: noop, remove: noop } },
        querySelector: function () { return null; }, querySelectorAll: function () { return []; },
        documentElement: { classList: { contains: function () { return false; }, add: noop, remove: noop } }
    };
    function setTimeoutStub(fn, ms) { timers.push({ fn: fn, ms: ms || 0, id: ++seq }); return seq; }
    var muteState = !!opts.tvMuted;
    var tizen = {
        application: {
            getCurrentApplication: function () {
                return {
                    appInfo: { id: "APLMusalla01.Salah" },
                    hide: function () { (tizen.__left = tizen.__left || []).push("hide"); },
                    exit: function () { (tizen.__left = tizen.__left || []).push("exit"); },
                    getRequestedAppControl: function () {
                        if (!opts.launchKey) return null;
                        return { appControl: { data: [{ key: "apl_alert", value: [opts.launchKey] }] } };
                    }
                };
            }
        },
        tvaudiocontrol: {
            getMute: function () { return muteState; },
            setMute: function (m) { muteState = !!m; mutes.push(!!m); },
            isMute: function () { return muteState; },
            setVolumeChangeListener: function (cb) { tizen.__vol = cb; },
            unsetVolumeChangeListener: function () { tizen.__vol = null; },
            getVolume: function () { return 12; }
        },
        power: { request: function () {} }
    };
    var APL = {
        lang: "ar",
        t: function (k) { return k; },
        digits: function (x) { return String(x); },
        toast: function (m) { toasts.push(m); },
        sys: {
            pref: function (k) { return (opts.prefs && Object.prototype.hasOwnProperty.call(opts.prefs, k)) ? opts.prefs[k] : undefined; },
            /* the app's own mute control: Settings > Sound and the kid lock both go through it */
            audio: {
                isMute: function () { return muteState; },
                setMute: function (m) { muteState = !!m; mutes.push(!!m); }
            }
        },
        prayer: { list: function () { return (opts.prayers || []); }, todayKey: function () { return "2026-12-15"; } },
        bgAudio: null, radio: null, audioPack: null, quranAudio: null,
        adhanScreen: { show: noop, done: noop }
    };
    var win = {
        APL: APL, document: doc, tizen: tizen,
        localStorage: {
            getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
            setItem: function (k, v) { if (opts.storeFail) throw new Error("quota"); store[k] = String(v); },
            removeItem: function (k) { delete store[k]; }
        },
        setTimeout: setTimeoutStub,
        clearTimeout: function (id) { timers.forEach(function (t) { if (t.id === id) t.fn = null; }); },
        setInterval: function () { return 0; }, clearInterval: noop,
        addEventListener: noop, removeEventListener: noop,
        Date: Date, Math: Math, JSON: JSON, String: String, Number: Number, Object: Object, Array: Array,
        parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN, RegExp: RegExp, Error: Error, Promise: Promise,
        console: console, Uint8Array: Uint8Array, Intl: Intl
    };
    win.window = win;
    vm.runInNewContext(src, win);
    function flush(n) { var p = Promise.resolve(); for (var i = 0; i < (n || 6); i++) p = p.then(function () {}); return p; }
    function run(ms) {                       /* fire the timers due within ms, in order */
        timers.filter(function (t) { return t.fn && t.ms <= ms; })
              .sort(function (a, b) { return a.ms - b.ms; })
              .forEach(function (t) { var f = t.fn; if (!f) return; t.fn = null; f(); });
    }
    return {
        P: APL.prayerAlert, APL: APL, store: store, mutes: mutes, toasts: toasts, tizen: tizen,
        get plays() { return plays; }, get mute() { return muteState; },
        flush: flush, run: run,
        startAudio: function () { if (audioEl) fireAll(audioEl, "playing"); },
        userVolume: function (v) { if (tizen.__vol) tizen.__vol(v); },
        externalMute: function (m) { muteState = !!m; },
        setHidden: function (v) { doc.hidden = !!v; },      /* the TV muted by something other than the app */
        endAudio: function () { if (audioEl) fireAll(audioEl, "ended"); }
    };
}

(async function main() {
    /* ---------- 1) منبه بيفتح التطبيق: بيتشغّل وبيتسجّل ---------- */
    var w = world({ launchKey: "isha" });
    var started = w.P.alarmPlay();
    await w.flush();
    w.startAudio();
    await w.flush();
    ok(started === "isha", "the alarm launch names the prayer (got " + JSON.stringify(started) + ")");
    ok(w.plays === 1, "the alarm plays the adhan once (plays " + w.plays + ")");
    var la = lastAlertOf(w.P);
    ok(la && la.key === "isha", "the launch is recorded as the prayer that just played (got " + JSON.stringify(la) + ")");
    ok(!!(w.P.playedRecently && w.P.playedRecently("isha")), "playedRecently() answers yes for it");

    /* ---------- 2) الرجوع خلال ٨ دقايق مابيعيدش الأذان ---------- */
    var prayers = [{ key: "isha", at: new Date(Date.now() - 2 * 60000) }];
    var w2 = world({ launchKey: "isha", prayers: prayers });
    w2.P.alarmPlay();
    await w2.flush();
    w2.startAudio();
    await w2.flush();
    ok(w2.plays === 1, "the alarm played it (plays " + w2.plays + ")");
    w2.endAudio();                            /* the adhan finished and the card closed */
    await w2.flush();
    var back = await w2.P.catchUp(8);         /* the user comes back to the launcher two minutes later */
    await w2.flush();
    ok(back === "", "coming back does not fire the catch-up (got " + JSON.stringify(back) + ")");
    ok(w2.plays === 1, "the same adhan is not played a second time (plays " + w2.plays + ")");

    /* ---------- 3) لسه شغال وقت الرجوع: مابيتشغّلش تاني ---------- */
    var w3 = world({ launchKey: "isha", prayers: prayers });
    w3.P.alarmPlay();
    await w3.flush();
    w3.startAudio();
    await w3.flush();
    var mid = await w3.P.catchUp(8);          /* the adhan is still on the speakers */
    await w3.flush();
    ok(w3.plays === 1, "an adhan that is still playing is not restarted (plays " + w3.plays + ")");
    ok(mid === "", "catch-up stays quiet while the same adhan plays");

    /* ---------- 4) لو الصوت فشل يبدأ، الرجوع لسه بيصلّح ---------- */
    var w4 = world({ launchKey: "isha", prayers: prayers, failPlay: true });
    w4.P.alarmPlay();
    await w4.flush();
    await w4.flush();
    var la4 = lastAlertOf(w4.P);
    ok(!la4 || la4.key !== "isha", "a sound that never started is not recorded (got " + JSON.stringify(la4) + ")");
    var rec = await w4.P.catchUp(8);
    await w4.flush();
    ok(rec === "isha", "coming back still plays it when the alarm's sound failed (got " + JSON.stringify(rec) + ")");

    /* ---------- 5) الكتم: التلفزيون كان مكتوم ---------- */
    var w5 = world({ launchKey: "isha", tvMuted: true });
    w5.P.alarmPlay();
    await w5.flush();
    ok(w5.mute === false, "the TV is unmuted for the adhan");
    ok(w5.mutes.length === 1 && w5.mutes[0] === false, "exactly one unmute, nothing else (got " + JSON.stringify(w5.mutes) + ")");

    /* ---------- 6) مفيش كتم أعمى أثناء الأذان (العيب القديم كان عند ٢٠ ثانية) ---------- */
    w5.run(19000);                            /* the alert's own 20 s end fallback has not run yet */
    await w5.flush();
    ok(w5.mute === false, "while the adhan plays the TV stays audible (mutes " + JSON.stringify(w5.mutes) + ")");
    ok(w5.mutes.length === 1, "nothing was re-muted on a timer");

    /* ---------- 7) الكتم بيرجع بعد نهاية الأذان، مرة واحدة ---------- */
    w5.startAudio();
    await w5.flush();
    w5.endAudio();
    await w5.flush();
    ok(w5.mute === true, "when the adhan ends the mute goes back (mutes " + JSON.stringify(w5.mutes) + ")");
    ok(w5.mutes.filter(function (m) { return m === true; }).length === 1, "and it goes back exactly once");
    w5.run(90000);
    await w5.flush();
    ok(w5.mutes.filter(function (m) { return m === true; }).length === 1, "the safety timer does not mute a second time");

    /* ---------- 8) المستخدم فكّ الكتم بنفسه: التطبيق مابيرجّعوش ---------- */
    var w6 = world({ launchKey: "isha", tvMuted: true });
    w6.P.alarmPlay();
    await w6.flush();
    w6.startAudio();
    await w6.flush();
    w6.APL.sys.audio.setMute(false);          /* the user chooses "sound on" from the app while the adhan plays */
    w6.endAudio();
    await w6.flush();
    ok(w6.mute === false, "the user's unmute is not undone when the adhan ends (mutes " + JSON.stringify(w6.mutes) + ")");
    ok(w6.mutes.filter(function (m) { return m === true; }).length === 0, "the app never muted the TV again");
    w6.run(90000);
    await w6.flush();
    ok(w6.mute === false, "nor after the safety window");

    /* ---------- 9) التنبيهات مقفولة: مفيش تشغيل ومفيش لمس للكتم ---------- */
    var w7 = world({ launchKey: "isha", tvMuted: true, prefs: { prayerAlerts: false } });
    var off = w7.P.alarmPlay();
    await w7.flush();
    ok(off === "", "alerts off: the alarm plays nothing (got " + JSON.stringify(off) + ")");
    ok(w7.plays === 0, "alerts off: no sound at all");
    ok(w7.mutes.length === 0, "alerts off: the mute is never touched (got " + JSON.stringify(w7.mutes) + ")");
    ok(w7.tizen.__left && w7.tizen.__left.length === 1, "alerts off: the app still leaves the screen (got " + JSON.stringify(w7.tizen.__left) + ")");

    /* ---------- 10) المؤقت الاحتياطي: الأذان ما بلّغش عن نهايته ---------- */
    var w8 = world({ launchKey: "isha", tvMuted: true });
    w8.P.alarmPlay();
    await w8.flush();
    w8.startAudio();
    await w8.flush();
    ok(w8.mute === false, "the adhan is playing, TV audible");
    w8.run(20000);                            /* the alert's own end fallback (resumeTimer) - no 'ended' ever came */
    await w8.flush();
    ok(w8.mute === true, "if the audio never reports its end, the alert's own fallback still puts the mute back (mutes " + JSON.stringify(w8.mutes) + ")");
    ok(w8.mutes.filter(function (m) { return m === true; }).length === 1, "and only once");
    w8.run(90000);
    await w8.flush();
    ok(w8.mutes.filter(function (m) { return m === true; }).length === 1, "the mute safety timer does not add a second one");

    /* ---------- 11) المنبه والمؤقت قبل وصول playing ---------- */
    var w9 = world({ launchKey: "isha", prayers: prayers });
    w9.P.alarmPlay();
    await w9.flush();
    ok(w9.plays === 1, "the alarm asked for the sound (plays " + w9.plays + ")");
    ok(pendingOf(w9.P) === "isha", "the launch is pending until the sound starts (got " + JSON.stringify(pendingOf(w9.P)) + ")");
    var early = await w9.P.catchUp(8);        /* a return lands in that window */
    await w9.flush();
    ok(early === "" && w9.plays === 1, "catch-up does not start the same prayer on top while the launch is pending (plays " + w9.plays + ")");
    w9.startAudio();
    await w9.flush();
    ok(pendingOf(w9.P) === "", "once the sound starts the launch is no longer pending");
    ok(w9.P.playedRecently("isha") === true, "and it is recorded as played");

    /* ---------- 12) لو الـpending ما اتحلّش (صوت معلّق) بيتشال بعد ١٠ ثواني ---------- */
    var w10 = world({ launchKey: "isha", prayers: prayers, noPlaying: true });
    w10.P.alarmPlay();
    await w10.flush();
    ok(pendingOf(w10.P) === "isha", "pending again for the new launch");
    w10.run(10000);
    await w10.flush();
    ok(pendingOf(w10.P) === "isha", "at 10 s the launch is STILL pending: a second request must not start the same prayer");
    w10.run(20000);                           /* the alert's own end fallback closes the alert that never sounded */
    await w10.flush();
    ok(pendingOf(w10.P) === "", "the alert's own end releases it (no false success: nothing was recorded as played)");
    var late = await w10.P.catchUp(8);
    await w10.flush();
    ok(late === "isha", "and once that alert has closed, a return still plays the prayer (got " + JSON.stringify(late) + ")");
    ok(lastAlertOf(w10.P) && lastAlertOf(w10.P).key === "isha", "the recovery play is what gets recorded");

    /* ---------- 13) المستخدم غيّر الصوت من التلفزيون: اختياره محفوظ ---------- */
    var w11 = world({ launchKey: "isha", tvMuted: true });
    w11.P.alarmPlay();
    await w11.flush();
    w11.startAudio();
    await w11.flush();
    w11.userVolume(18);                       /* the user raises the TV volume during the adhan */
    w11.endAudio();
    await w11.flush();
    ok(w11.mute === false, "a volume the user set during the adhan is not undone by a re-mute (mutes " + JSON.stringify(w11.mutes) + ")");
    ok(w11.mutes.filter(function (m) { return m === true; }).length === 0, "the app never muted the TV again");

    /* ---------- 14) فشل مؤكد: الحالة بتتحرر فورًا من غير تسجيل نجاح ---------- */
    var w12 = world({ launchKey: "isha", prayers: prayers, failPlay: true });
    w12.P.alarmPlay();
    await w12.flush();
    await w12.flush();
    ok(pendingOf(w12.P) === "", "a confirmed failure releases the pending mark at once");
    ok(lastAlertOf(w12.P) === null, "and records nothing as played");

    /* ---------- 15) مغرب رمضان: المدفع مش بداية الأذان، والصلاة اسمها واحد ---------- */
    var w13 = world({ launchKey: "maghrib_ramadan" });
    w13.P.alarmPlay();                        /* the alarm carries the Ramadan maghrib variant */
    await w13.flush();
    w13.run(1000);                            /* the cannon starts */
    w13.startAudio();
    await w13.flush();
    ok(lastAlertOf(w13.P) === null, "the cannon playing is not the adhan: nothing is recorded yet");
    w13.endAudio();                           /* the cannon ends, the adhan part starts */
    await w13.flush();
    w13.startAudio();
    await w13.flush();
    var la13 = lastAlertOf(w13.P);
    ok(la13 && la13.key === "maghrib", "the Ramadan maghrib is recorded under the prayer's own key (got " + JSON.stringify(la13) + ")");
    ok(w13.P.playedRecently("maghrib") === true, "playedRecently('maghrib') answers yes");
    ok(w13.P.playedRecently("maghrib_ramadan") === true, "and so does the audio variant: one prayer, one name");

    /* ---------- 16) تخزين دائم فاشل: التسجيل بيفضل في الذاكرة ---------- */
    var w14 = world({ launchKey: "isha", prayers: prayers, storeFail: true });
    w14.P.alarmPlay();
    await w14.flush();
    w14.startAudio();
    await w14.flush();
    var la14 = lastAlertOf(w14.P);
    ok(la14 && la14.key === "isha", "with localStorage refusing writes the mark is still kept (got " + JSON.stringify(la14) + ")");
    var back14 = await w14.P.catchUp(8);
    await w14.flush();
    ok(back14 === "", "so a return still does not repeat the adhan");
    ok(w14.plays === 1, "and nothing played twice (plays " + w14.plays + ")");

    /* ---------- 17) التلفزيون اتكتم من مكان تاني: مفيش setMute زايد ---------- */
    var w15 = world({ launchKey: "isha", tvMuted: true });
    w15.P.alarmPlay();
    await w15.flush();
    w15.startAudio();
    await w15.flush();
    w15.externalMute(true);                   /* muted again by something that is not the app */
    w15.endAudio();
    await w15.flush();
    ok(w15.mutes.length === 1, "no second setMute when the TV is already muted (got " + JSON.stringify(w15.mutes) + ")");

    /* ---------- 18) مستمع الصوت الموجود مش بيتبدل ---------- */
    var w16 = world({ launchKey: "isha", tvMuted: true });
    var prevCalls = 0;
    w16.tizen.tvaudiocontrol.setVolumeChangeListener(function () { prevCalls++; });
    var prevRef = w16.tizen.__vol;
    w16.P.alarmPlay();
    await w16.flush();
    w16.startAudio();
    await w16.flush();
    w16.userVolume(20);
    ok(prevCalls === 1, "the listener that was already there still gets the volume event (got " + prevCalls + ")");
    w16.endAudio();
    await w16.flush();
    ok(w16.tizen.__vol === prevRef, "and it is the one in place again after the alert");
    ok(w16.mute === false, "the volume change still stopped the re-mute (mutes " + JSON.stringify(w16.mutes) + ")");

    /* ---------- 19) فشل مخفي من غير paused: لازم يحرر الـpending فورًا ---------- */
    var w17 = world({ launchKey: "isha", prayers: prayers, hidden: true });
    w17.P.alarmPlay();
    await w17.flush();
    ok(pendingOf(w17.P) === "", "a hidden launch that cannot reach background audio releases the launch at once");
    ok(w17.plays === 0, "and nothing was played");
    w17.setHidden(false);
    var r17 = await w17.P.catchUp(8);
    await w17.flush();
    ok(r17 === "isha", "so coming back to the launcher can still play the prayer (got " + JSON.stringify(r17) + ")");

    /* ---------- 20) مغرب رمضان: نهاية الأذان بتحرر الـpending رغم اختلاف اسم المفتاح ---------- */
    var w18 = world({ launchKey: "maghrib_ramadan", noPlaying: true });
    w18.P.alarmPlay();
    await w18.flush();
    ok(pendingOf(w18.P) === "maghrib", "the Ramadan maghrib is pending under the prayer's key (got " + JSON.stringify(pendingOf(w18.P)) + ")");
    w18.run(1000);                            /* the cannon starts (it announces no 'playing' in this world) */
    await w18.flush();
    w18.endAudio();                           /* the cannon ends, the adhan phase starts */
    await w18.flush();
    ok(pendingOf(w18.P) === "maghrib", "still pending while the adhan has not announced its start");
    w18.endAudio();                           /* the adhan ends: finish() must clear it */
    await w18.flush();
    ok(pendingOf(w18.P) === "", "the adhan's end releases the mark even though it ends as maghrib_ramadan (got " + JSON.stringify(pendingOf(w18.P)) + ")");
    ok(lastAlertOf(w18.P) === null, "and nothing was recorded as played, because no start was ever announced");

    /* ---------- 21) مؤقت التنبيه داخل التطبيق بيسأل قبل ما يشغّل نفس الصلاة ---------- */
    ok(/APL\.prayerAlert\.playedRecently\(alertKey\)/.test(PRAYER_SRC),
        "js/prayer.js asks playedRecently() before it plays a prayer");
    ok(/APL\.prayerAlert\.launchPending\(\) === alertKey/.test(PRAYER_SRC),
        "js/prayer.js also stands back while an alarm launch is pending");
    ok(PRAYER_SRC.indexOf("launchPending() === alertKey") < PRAYER_SRC.indexOf("APL.prayerAlert.play(alertKey)"),
        "and it asks that before playing too");
    ok(PRAYER_SRC.indexOf("playedRecently(alertKey)") < PRAYER_SRC.indexOf("APL.prayerAlert.play(alertKey)"),
        "and it asks before playing, not after");

    if (fails) { console.log("\n" + fails + " FAILED"); process.exit(1); }
    console.log("\nPASS: the alarm's adhan is recorded once, a return to the app does not repeat it, " +
        "and the mute it lifted goes back only after the adhan ends and only if the user left it alone");
})().catch(function (e) { console.log("FAIL: threw " + (e && e.stack || e)); process.exit(1); });
