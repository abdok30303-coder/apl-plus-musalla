/* time-watch.js (v8.9.108, audit item 6) - one shared view of "what time is it", plus a watch on it changing.

   Three jobs, all of them only READ the clock or ask the existing screens to refresh. Nothing here schedules, moves
   or fires an adhan / alert (prayer-alert.js, the daemon and the updater are not touched; changing them needs a TV).

   1. snapshot(): the one time object. The incoming time (Date.now), the device zone (Intl), the chosen city's zone,
      the offset of each at that instant, and the final UTC instant. TV Check shows it; nothing else computes its own.
   2. Server-date drift: every JSON answer fetched through APL.fetchJSON (the prayer API included) may carry a "Date"
      header. It is compared with the device clock at the middle of the request. A gap over 1 minute is WARNED
      (one toast per hour, and a TV Check line), never silently corrected: a wrong TV clock is the viewer's to fix,
      and the prayer times are computed in the city's zone from the clock, so a hidden "fix" could hide the real fault.
      The header is only readable when the server exposes it to the page (CORS); when it does not, drift is "unknown".
   3. Tizen listeners: tizen.time.setDateTimeChangeListener / setTimezoneChangeListener. When the viewer changes the TV's
      date, time or zone, the drift record is dropped and the prayer times and the clock are asked to refresh through
      the calls that already exist (APL.prayer.refresh, APL.homeClock.update). One refresh per burst (1.5 s debounce). */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;

    var LIMIT_MS = 60000, TOAST_EVERY = 3600000, DEBOUNCE = 1500;
    var drift = null, lastToast = 0, changeTimer = null, changes = 0, lastChange = null, listening = false;

    function ar() { return APL.lang === "ar"; }
    function nowMs() { return new global.Date().getTime(); }

    /* Offset (minutes east of UTC) of an IANA zone at an instant, or null when this engine cannot tell. */
    function zoneOffsetMin(zone, ms) {
        if (!zone) return null;
        try {
            var f = new global.Intl.DateTimeFormat("en-GB", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
            var o = {}, parts = f.formatToParts(new global.Date(ms)), i;
            for (i = 0; i < parts.length; i++) o[parts[i].type] = parts[i].value;
            var asUtc = global.Date.UTC(+o.year, +o.month - 1, +o.day, (+o.hour) % 24, +o.minute, +o.second);
            return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
        } catch (e) { return null; }
    }
    function cityZone() { try { return (APL.prayer && APL.prayer.tz) ? String(APL.prayer.tz() || "") : ""; } catch (e) { return ""; } }
    function deviceZone() { try { return String(new global.Intl.DateTimeFormat().resolvedOptions().timeZone || ""); } catch (e) { return ""; } }

    /* The one time object. `at` (ms) is for tests; normal calls use the clock. */
    function snapshot(at) {
        var ms = (typeof at === "number") ? at : nowMs(), cz = cityZone(), dz = deviceZone();
        return {
            nowMs: ms,
            utc: new global.Date(ms).toISOString(),
            deviceZone: dz,
            deviceOffsetMin: -new global.Date(ms).getTimezoneOffset(),
            deviceIntlOffsetMin: zoneOffsetMin(dz, ms),
            cityZone: cz,
            cityOffsetMin: zoneOffsetMin(cz, ms),          /* the offset the prayer times use */
            driftMs: drift ? drift.ms : null,
            driftAt: drift ? drift.at : null
        };
    }

    /* A response arrived. t0 = when the request left, t1 = when the answer arrived (device clock). */
    function noteResponse(resp, t0, t1) {
        var h = null, s;
        try { h = resp && resp.headers && resp.headers.get ? resp.headers.get("Date") : null; } catch (e) { h = null; }
        if (!h) return null;                                 /* header not exposed to the page: unknown, not an error */
        s = global.Date.parse(h);
        if (!(s > 0)) return null;
        t1 = (typeof t1 === "number") ? t1 : nowMs(); t0 = (typeof t0 === "number") ? t0 : t1;
        if (t1 - t0 > 20000) return null;                    /* a slow answer says nothing about the clock */
        var mid = (t0 + t1) / 2;
        /* the header counts whole seconds (floor): the server's true time is up to 1 s later */
        drift = { ms: Math.round(s + 500 - mid), at: t1 };
        if (Math.abs(drift.ms) > LIMIT_MS) warn(t1);
        return drift.ms;
    }
    function warn(now) {
        if (now - lastToast < TOAST_EVERY && lastToast) return;
        lastToast = now;
        var min = Math.round(Math.abs(drift.ms) / 60000);
        try {
            if (APL.toast) APL.toast(ar() ? "ساعة التلفزيون " + (drift.ms < 0 ? "متقدمة" : "متأخرة") + " حوالي " + min + " دقيقة عن الإنترنت. اضبط التاريخ والوقت من إعدادات التلفزيون." :
                "The TV clock is about " + min + " min " + (drift.ms < 0 ? "ahead of" : "behind") + " the Internet. Set the date and time in the TV settings.");
        } catch (e) {}
    }

    /* The TV's date / time / zone changed: refresh through the existing paths, once per burst. */
    function changed(kind) {
        changes++; lastChange = { kind: kind, at: nowMs() };
        drift = null;
        if (changeTimer) global.clearTimeout(changeTimer);
        changeTimer = global.setTimeout(function () {
            changeTimer = null;
            try { if (APL.prayer && APL.prayer.refresh) APL.prayer.refresh(); } catch (e) {}
            try { if (APL.homeClock && APL.homeClock.update) APL.homeClock.update(); } catch (e2) {}
        }, DEBOUNCE);
    }
    function listen() {
        if (listening) return true;
        var t = global.tizen && global.tizen.time;
        if (!t) return false;
        try { if (t.setDateTimeChangeListener) t.setDateTimeChangeListener(function () { changed("datetime"); }); } catch (e) {}
        try { if (t.setTimezoneChangeListener) t.setTimezoneChangeListener(function () { changed("timezone"); }); } catch (e2) {}
        listening = true;
        return true;
    }

    APL.timeWatch = { snapshot: snapshot, noteResponse: noteResponse, changed: changed, listen: listen, zoneOffsetMin: zoneOffsetMin,
        stats: function () { return { changes: changes, last: lastChange, listening: listening }; }, _limit: LIMIT_MS };
    try { listen(); } catch (e) {}
})(window);
