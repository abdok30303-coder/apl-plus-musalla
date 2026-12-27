/* ============================================================
   timers.js — ONE shared timer for the launcher's periodic jobs (v1.2.100). Loaded second, after errlog.js.

   Before, about ten separate setInterval timers ran for ever (clock, theme, night dimming, Control Center,
   screen saver, weather, wallpapers, task and prayer ticks...). Now each of them registers here, and ONE
   setTimeout is armed for the nearest job. Jobs that fall due within 1 s of each other run in the same wake-up.

     APL.timers.every(name, ms, fn [, { hidden: true }])   register (or replace) a job; the first run is after ms
     APL.timers.cancel(name)                               stop it
     APL.timers.info()                                     [{ name, ms, inMs, hidden }] for diagnosis

   While the launcher is not in front (document.hidden) the jobs are skipped, exactly as the old
   "if (document.hidden) return" lines did, unless the job asks for { hidden: true }.
   An error in one job is thrown again on its own, so the Error Log sees it, and the other jobs still run.
   Not here, on purpose: the radio's own timers, Vetro watch (its period changes), the pages' own tick while
   they are open, the background daemon and the bridge service.
   ============================================================ */
(function (global) {
    "use strict";
    function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */
    var APL = global.APL = global.APL || {};
    var jobs = {}, timer = 0, WINDOW = 1000, MIN = 250;

    function hidden() { try { return !!global.document.hidden; } catch (e) { return false; } }
    function names() { return Object.keys(jobs); }

    function arm() {
        if (timer) { global.clearTimeout(timer); timer = 0; }
        var best = Infinity, h = hidden(), i, j, ks = names();
        for (i = 0; i < ks.length; i++) {
            j = jobs[ks[i]];
            if (h && !j.hidden) continue;
            if (j.next < best) best = j.next;
        }
        if (best === Infinity) return;
        timer = global.setTimeout(fire, Math.max(MIN, best - Date.now()));
    }

    /* ===================== v8.9.119 — GLITCH DIAGNOSIS (off unless the pref diagGlitch is true) =====================
       The owner sees a split-second tear every few minutes, at no fixed interval. This watches for the things that
       would make one: a long frame, a rising DOM, a rising JS heap, a listener that is never removed, a slow job.
       It writes to the Error Log (Settings > Performance), so one screen is enough to read the answer:
         · every 5 minutes: one summary line - frames missed, the worst gap, DOM nodes, heap, listeners, the slowest job;
         · straight away: any frame gap over 250 ms, naming the job that had just run;
         · APL.timers.mark() from Settings: the owner stamps the moment he saw the tear, with the numbers at that moment.
       Reading it: a tear with a gap and a rising heap is the launcher; a tear with flat numbers and no gap is not
       the launcher at all - it points at the output (HDMI handshake, CEC, the panel). */
    var lastJob = "", rafOn = false, rafLast = 0, sumAt = 0, snapDone = false;
    var gN = 0, gMax = 0, gLast = [], slowest = null, nFirst = 0, hFirst = 0, lFirst = 0, lNow = 0, lcOn = false;
    function diag() { try { return !!(global.APL && APL.sys && APL.sys.pref && APL.sys.pref("diagGlitch") === true); } catch (e) { return false; } }
    function two(n) { return (n < 10 ? "0" : "") + n; }
    function hms(t) { var d = new Date(t); return two(d.getHours()) + ":" + two(d.getMinutes()) + ":" + two(d.getSeconds()); }
    function note(kind, msg) { try { if (global.APL_ERRLOG && APL_ERRLOG.push) APL_ERRLOG.push(kind, msg, "diag"); } catch (e) {} }
    function nodes() { try { return global.document.getElementsByTagName("*").length; } catch (e) { return 0; } }
    function heapMB() {
        try {
            var pm = global.performance && global.performance.memory;
            return pm && pm.usedJSHeapSize ? Math.round(pm.usedJSHeapSize / 1048576) : -1;
        } catch (e) { return -1; }
    }
    /* every listener the launcher adds is counted, so a listener that is added on every rebuild and never removed
       shows up as a number that only goes up. The wrapper passes the call straight through: nothing changes. */
    function countListeners() {
        if (lcOn || !diag()) return;
        try {
            var pr = global.EventTarget && global.EventTarget.prototype, add = pr && pr.addEventListener, rem = pr && pr.removeEventListener;
            if (!add || !rem) return;
            pr.addEventListener = function () { lNow++; return add.apply(this, arguments); };
            pr.removeEventListener = function () { lNow--; return rem.apply(this, arguments); };
            lcOn = true;
        } catch (e) {}
    }
    function sample(t) {
        var n = nodes(), h = heapMB(), l = lNow;
        if (!nFirst) { nFirst = n; hFirst = h; lFirst = l; }
        return { n: n, h: h, l: l, at: t };
    }
    function summary(t) {
        var s = sample(t);
        note("diag5m", "gaps=" + gN + " max=" + gMax + "ms nodes=" + nFirst + ">" + s.n + " heap=" + hFirst + ">" + s.h + "MB lis=" + lFirst + ">" + s.l +
            " slow=" + (slowest ? slowest.name + " " + slowest.ms + "ms@" + slowest.at : "-"));
        gN = 0; gMax = 0; gLast = []; slowest = null;
    }
    function frameWatch() {
        var raf = global.requestAnimationFrame;
        if (!raf) return;
        if (!diag()) { rafOn = false; return; }
        if (!rafOn) { rafOn = true; rafLast = 0; countListeners(); }
        raf(function () {
            var t = Date.now();
            if (rafLast) {
                var gap = t - rafLast;
                if (gap > 100) {
                    gN++;
                    if (gap > gMax) gMax = gap;
                    gLast.push(hms(t) + "/" + gap + "/" + (lastJob || "-"));
                    if (gLast.length > 4) gLast.shift();
                    if (gap > 250) note("frame", "gap " + gap + "ms after " + (lastJob || "-") + " at " + hms(t));
                }
            }
            rafLast = t;
            frameWatch();
        });
    }
    function mark() {
        var t = Date.now(), s = sample(t);
        note("mark", "owner saw a tear at " + hms(t) + " nodes=" + s.n + " heap=" + s.h + "MB lis=" + s.l + " gaps=" + gN + " max=" + gMax + "ms last=" + (lastJob || "-"));
        return true;
    }
    function snapshot() {
        if (snapDone) return;
        snapDone = true;
        try {
            var ks = names().map(function (k) { return k + ":" + Math.round(jobs[k].ms / 1000) + "s"; });
            note("diag", "jobs=" + ks.length + " " + ks.slice(0, 12).join(" "));
        } catch (e) {}
    }

    function fire() {
        timer = 0;
        var now = Date.now(), h = hidden(), due = [], ks = names(), i, j;
        for (i = 0; i < ks.length; i++) {
            j = jobs[ks[i]];
            if (h && !j.hidden) continue;
            if (j.next - now <= WINDOW) due.push(j);
        }
        var diagOn = diag();
        if (diagOn) { snapshot(); frameWatch(); if (!sumAt) sumAt = Date.now() + 300000; }
        for (i = 0; i < due.length; i++) {
            j = due[i];
            if (jobs[j.name] !== j) continue;          // cancelled or replaced by an earlier job of this round
            j.next = Date.now() + j.ms;
            var t0 = Date.now();
            try { j.fn(); } catch (e) { (function (err) { global.setTimeout(function () { throw err; }, 0); })(e); }
            var took = Date.now() - t0;
            /* v8.9.356: "last=" in the tear line names the job that did work. A job that returned at
               once (under a sixteenth of a frame) is not what the owner saw, so it does not take the
               name - otherwise the line points at a job that did nothing. */
            if (took >= 8 || !lastJob) lastJob = j.name;
            if (diagOn && (!slowest || took > slowest.ms)) slowest = { name: j.name, ms: took, at: hms(t0) };
        }
        if (diagOn && Date.now() >= sumAt) { sumAt = Date.now() + 300000; summary(Date.now()); }
        arm();
    }

    function every(name, ms, fn, opts) {
        ms = Math.max(1000, parseInt(ms, 10) || 0);
        if (typeof fn !== "function") return;
        jobs[name] = { name: name, ms: ms, fn: fn, hidden: !!(opts && opts.hidden), next: Date.now() + ms };
        arm();
    }
    function cancel(name) {
        if (jobs[name]) { delete jobs[name]; arm(); }
    }

    /* coming back to the front: the jobs that were skipped wait a full period again (the code that needs an
       immediate refresh on return does it itself, with its own visibilitychange line) */
    try {
        global.document.addEventListener("visibilitychange", function () {
            if (!hidden()) {
                var ks = names(), now = Date.now();
                for (var i = 0; i < ks.length; i++) if (!jobs[ks[i]].hidden) jobs[ks[i]].next = now + jobs[ks[i]].ms;
            }
            arm();
        });
    } catch (e) {}

    /* v1.2.115: run one job now (its next run is a full period from now). The launcher uses it when it comes back
       to the front (APL.refreshHome): the prayer card and the task card show the right time at once instead of
       waiting for their next tick. Only the jobs named by the caller; the others keep waiting as before. */
    function runNow(name) {
        var j = jobs[name];
        if (!j) return false;
        j.next = Date.now() + j.ms;
        var t0 = Date.now();
        try { j.fn(); } catch (e) { (function (err) { global.setTimeout(function () { throw err; }, 0); })(e); }
        var took = Date.now() - t0;
        if (took >= 8 || !lastJob) lastJob = name;
        if (diag()) { if (!slowest || took > slowest.ms) slowest = { name: name + "(manual)", ms: took, at: hms(t0) }; }
        arm();
        return true;
    }

    /* v1.2.115: a JSON request that can never hang. The answer (headers AND body) must arrive within `ms`,
       otherwise the promise is rejected (and the request aborted where the browser can) so the callers' own
       error paths run: before, a stalled request left the weather "busy" for ever. */
    function fetchJSON(url, ms, opts) {
        if (APL.netBusy) APL.netBusy(true, (opts && opts.busyWord) || "");   /* v8.9.108 (audit B42): the line comes from the fetch layer */
        var pr = new Promise(function (resolve, reject) {
            var done = false, ctl = null, o = opts || {};
            try { ctl = global.AbortController ? new global.AbortController() : null; } catch (e) { ctl = null; }
            if (ctl) o.signal = ctl.signal;
            var to = global.setTimeout(function () {
                if (done) return;
                done = true;
                try { if (ctl) ctl.abort(); } catch (e) {}
                reject(new Error("timeout after " + Math.round(ms / 1000) + " s"));
            }, ms);
            function fail(e) { if (done) return; done = true; global.clearTimeout(to); reject(e); }
            var t0 = new Date().getTime();
            global.fetch(url, o).then(function (r) {
                try { if (APL.timeWatch) APL.timeWatch.noteResponse(r, t0, new Date().getTime()); } catch (eW) {}   /* v8.9.108 (audit 6): the server's Date header against this clock; read-only */
                if (!r.ok) throw new Error("HTTP " + r.status);
                return r.json();
            }).then(function (j) {
                if (done) return;
                done = true; global.clearTimeout(to); resolve(j);
            }, fail);
        });
        if (APL.netBusy) { var off = function () { APL.netBusy(false); }; pr.then(off, off); }
        return pr;
    }
    APL.fetchJSON = fetchJSON;

    /* v8.9.108 (audit B42): one loading line for the whole app, and one friendly empty state.
       busy(true, "الطقس") raises a count, busy(false) lowers it; the line appears only if the wait lasts 400 ms
       (a fast answer never flashes it), says the newest request still pending, and hides itself after 20 s whatever
       happens, so a stuck request can never leave a line on the screen for ever. It is text on the page only:
       it never blocks a key, a timer or a repaint. */
    var busyN = 0, busyEl = null, busyTimer = null, busyShow = null, busyStack = [], busyUp = false;
    /* v8.9.108 (review 1): one label for one request meant that when the prayer times finished while the weather
       was still loading, the line kept naming the prayer times. The labels are kept in a stack now and the line
       names the most recent request that is still pending. Requests that finish out of order can name each other
       for a moment; the line is information only and never blocks anything. */
    function busyWord() { return busyStack.length ? busyStack[busyStack.length - 1] : ""; }
    function busyLine() {
        if (busyEl && busyEl.parentNode) return busyEl;
        busyEl = global.document.createElement("div");
        busyEl.id = "apl-busy";
        busyEl.setAttribute("role", "status");
        busyEl.setAttribute("aria-live", "polite");
        busyEl.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:26px;z-index:9000;pointer-events:none;" +
            "padding:9px 20px;border-radius:14px;background:rgba(12,18,26,.86);color:#f2f5f8;font-size:21px;line-height:1.3;" +
            "border:1px solid rgba(255,255,255,.16);box-shadow:0 8px 22px rgba(0,0,0,.45);direction:" + (global.APL && global.APL.lang !== "ar" ? "ltr" : "rtl") + ";display:none";
        global.document.body.appendChild(busyEl);
        return busyEl;
    }
    function busyPaint() {
        if (busyN <= 0 && !busyEl) { busyUp = false; return; }   /* nothing drawn and nothing to hide: never touch the page */
        var ar = !!(global.APL && global.APL.lang === "ar");
        var base = ar ? "بيحمّل" : TX("Loading");
        var el = busyLine();
        var word = busyWord();
        el.textContent = base + (word ? " " + word : "") + "…";
        el.style.display = busyN > 0 ? "block" : "none";
        busyUp = busyN > 0;
    }
    function busy(on, word) {
        if (on) { busyN++; if (word) busyStack.push(String(word)); }
        else {
            busyN = Math.max(0, busyN - 1);
            if (busyN === 0) busyStack.length = 0;
            else while (busyStack.length > busyN) busyStack.pop();   /* one label per pending request */
        }
        if (busyN > 0) {
            /* v8.9.108 (review 1): the line was only painted when the 400 ms timer fired, so a request that ended
               while another was still running left the finished request's name on screen. If the line is already
               up, repaint it with the request that is pending now. */
            if (busyUp) busyPaint();   /* the line is already up: name the request that is pending now */
            else if (!busyShow) busyShow = global.setTimeout(function () { busyShow = null; if (busyN > 0) busyPaint(); }, 400);
            if (busyTimer) global.clearTimeout(busyTimer);
            busyTimer = global.setTimeout(function () { busyN = 0; busyStack.length = 0; busyPaint(); }, 20000);   /* the line can never stick */
        } else {
            if (busyShow) { global.clearTimeout(busyShow); busyShow = null; }
            if (busyTimer) { global.clearTimeout(busyTimer); busyTimer = null; }
            busyPaint();
        }
        return busyN;
    }
    /* v8.9.108 (review 1+2): one definition of "today" for the whole app. The prayer day is the chosen city's day
       (prayer.js todayKey builds it in the city's zone); the qada log, the prayer tracker, the adhkar store and the
       task reminders used the device's date instead, so a TV set to another time zone showed two different days at
       once. Everything asks here now; without prayer times it falls back to the device's own date. */
    APL.today = function () {
        try {
            if (APL.prayer && APL.prayer.todayKey) {
                var k = String(APL.prayer.todayKey() || "");
                if (/^\d{4}-\d{2}-\d{2}$/.test(k)) return k;
            }
        } catch (e) {}
        var d = new Date();
        return d.getFullYear() + "-" + (d.getMonth() + 1 < 10 ? "0" : "") + (d.getMonth() + 1) + "-" + (d.getDate() < 10 ? "0" : "") + d.getDate();
    };
    APL.netBusy = busy;
    /* a friendly empty state: a soft block with one sentence, never a blank area and never a raw error */
    APL.emptyState = function (host, arText, enText, icon) {
        if (!host) return null;
        var ar = !!(global.APL && global.APL.lang === "ar");
        var w = global.document.createElement("div");
        w.className = "apl-empty";
        w.style.cssText = "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:26px 18px;text-align:center;color:rgba(255,255,255,.72);font-size:22px;line-height:1.5";
        if (icon) { var i = global.document.createElement("div"); i.textContent = icon; i.style.cssText = "font-size:34px;opacity:.8"; w.appendChild(i); }
        var t = global.document.createElement("div"); t.textContent = ar ? arText : (enText || arText); w.appendChild(t);
        host.innerHTML = ""; host.appendChild(w);
        return w;
    };

    APL.timers = {
        every: every,
        cancel: cancel,
        runNow: runNow,
        mark: mark,
        info: function () {
            var now = Date.now();
            return names().map(function (k) { return { name: k, ms: jobs[k].ms, inMs: jobs[k].next - now, hidden: jobs[k].hidden }; });
        }
    };
})(window);
