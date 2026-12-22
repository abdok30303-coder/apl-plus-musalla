/* ============================================================
   usage-count.js — how many people have the launcher on their TV.

   One request every three days at most, and nothing else ever leaves the TV:
     { id, v, lang }   a random 32-character id made on this TV (no device, account or person attached to it),
                       the launcher version, and the interface language (ar / en / fr).
   No name, no city, no country, no MAC, no serial, no IP: the counter hashes the id with the day before it
   stores anything, so the database cannot link two days of one TV, and the worker reads no address header.
   Offline, or with the server down, the request fails silently and the next run tries again three days later.
   It has no screen and no message anywhere in the launcher. Whether the launcher tells the user about it at all
   (a line in the README) is a separate decision that is not part of this branch: see the docs/usage-count-readme
   branch. `usageCount` in the prefs is an internal kill switch (absent = on); it has no row in Settings.

   The counter itself (a Cloudflare Worker over D1, free tier) is in server/usage-count/, deployed at the address
   in ENDPOINT below. Empty ENDPOINT = nothing is sent, which is what the tests use for the offline case.
   ============================================================ */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;

    var ID_KEY = "apl.uid", LAST_KEY = "apl.uid.last";
    var EVERY = 3;          /* days between two pings from one TV */
    var DELAY = 40000;      /* wait this long after start: never slow the launcher's first screen */
    var ENDPOINT = "https://apl-usage.elsiedabdulrahman.workers.dev/ping";   /* the deployed worker's /ping address */

    /* the kill switch, deliberately with no row in Settings: absent means on */
    function on() { try { return !!(APL.sys && APL.sys.pref("usageCount") !== false); } catch (e) { return false; } }
    function today() {
        try { var t = APL.today ? String(APL.today() || "") : ""; if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t; } catch (e) {}
        var d = new Date();
        return d.getFullYear() + "-" + (d.getMonth() + 1 < 10 ? "0" : "") + (d.getMonth() + 1) + "-" + (d.getDate() < 10 ? "0" : "") + d.getDate();
    }
    /* a random id, made here once and kept. crypto when the TV has it, Math.random only as the last resort */
    function newId() {
        var s = "", i, a = null, C = global.crypto || global.msCrypto;
        try { if (C && C.getRandomValues && global.Uint8Array) { a = new global.Uint8Array(16); C.getRandomValues(a); } } catch (e) { a = null; }
        if (a) { for (i = 0; i < 16; i++) s += (a[i] + 256).toString(16).slice(1); return s; }
        for (i = 0; i < 32; i++) s += "0123456789abcdef".charAt(Math.floor(Math.random() * 16));
        return s;
    }
    function id() {
        var v = null;
        try { v = global.localStorage.getItem(ID_KEY); } catch (e) {}
        if (v && /^[0-9a-f]{32}$/.test(v)) return v;
        v = newId();
        try { global.localStorage.setItem(ID_KEY, v); } catch (e) {}
        return v;
    }
    function dayNo(iso) { var p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "")); return p ? Date.UTC(+p[1], +p[2] - 1, +p[3]) / 86400000 : NaN; }
    function daysBetween(a, b) { var x = dayNo(a), y = dayNo(b); return (isFinite(x) && isFinite(y)) ? Math.round(y - x) : NaN; }
    function lastSent() { try { return global.localStorage.getItem(LAST_KEY) || ""; } catch (e) { return ""; } }
    function due() { var l = lastSent(), d = daysBetween(l, today()); return !(isFinite(d) && d >= 0 && d < EVERY); }
    function markSent() { try { global.localStorage.setItem(LAST_KEY, today()); } catch (e) {} }
    function version() { try { return String((global.APL_BUILD && global.APL_BUILD.version) || "").slice(0, 16); } catch (e) { return ""; } }
    function lang() { try { return String(APL.lang || "ar").slice(0, 5); } catch (e) { return "ar"; } }
    /* the whole message: three fields, nothing else, ever */
    function payload() { return { id: id(), v: version(), lang: lang() }; }

    function post() {
        var X = global.XMLHttpRequest;
        if (!X) return;
        var x = new X();
        x.open("POST", ENDPOINT, true);
        /* text/plain keeps it a simple request: no preflight on a TV browser that would fail it */
        try { x.setRequestHeader("Content-Type", "text/plain;charset=UTF-8"); } catch (e) {}
        try { x.timeout = 8000; } catch (e) {}
        x.onload = function () { if (x.status >= 200 && x.status < 300) markSent(); };
        x.onerror = function () {};        /* offline or server down: nothing, no retry today */
        x.ontimeout = function () {};
        try { x.send(JSON.stringify(payload())); } catch (e) {}
    }
    /* one attempt per run. force is for tests and for the settings row, never for the timer below */
    function send(force) {
        if (!ENDPOINT) return false;
        if (!force && (!on() || !due())) return false;
        post();
        return true;
    }

    try { global.setTimeout(function () { try { send(false); } catch (e) {} }, DELAY); } catch (e) {}

    APL.usageCount = {
        on: on, id: id, payload: payload, due: due, send: send, endpoint: function () { return ENDPOINT; },
        _every: EVERY, _daysBetween: daysBetween, _today: today, _newId: newId,
        _setEndpoint: function (u) { ENDPOINT = String(u || ""); }   /* for the tests: set or clear the address */
    };
})(typeof window !== "undefined" ? window : null);
