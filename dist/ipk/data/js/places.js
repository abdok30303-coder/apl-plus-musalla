/* ============================================================
   places.js — the country / governorate list, offline.

   The launcher used to offer one flat list of about 180 cities, so a viewer in a country with no
   city in that list had no way to say where they are, and a viewer in Egypt could not pick their
   governorate. This file carries the whole world instead: every country and its first-level
   divisions (governorate, province, state, region), each with the name in Arabic and in English,
   its coordinates and its time zone, so the prayer times, the weather, the countdown and the Hijri
   calendar all follow the place that was picked.

   The data is data/places.json, in the package: choosing a place never needs the internet.
   Nothing here draws anything - js/first-run.js (the picker) and Settings use it.
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL;
    if (!APL) return;

    var DATA = null;        // { "EG": { ar, en, d: [[ar, en, lat, lon, tz, type], ...] }, ... }
    var waiting = null;     // callbacks waiting for the first load
    var bad = false;        // the file could not be read: the caller falls back to the city list

    /* ---------- reading data/places.json once ----------
       Local file, so this is a disk read, not a network call: still bounded (10 s) and it never
       throws out to the caller. */
    function load(cb) {
        cb = cb || function () {};
        if (DATA) { cb(null, DATA); return; }
        if (waiting) { waiting.push(cb); return; }
        waiting = [cb];
        function finish(err, d) {
            var list = waiting || [];
            waiting = null;
            if (!err && d && typeof d === "object" && d.EG) DATA = d;
            else bad = true;
            for (var i = 0; i < list.length; i++) { try { list[i](DATA ? null : new Error("places"), DATA); } catch (e) {} }
        }
        function xhr() {
            try {
                var r = new XMLHttpRequest();
                r.open("GET", "data/places.json", true);
                r.timeout = 10000;
                r.onload = function () {
                    var d = null, err = null;
                    try { d = JSON.parse(r.responseText); } catch (e) { err = e; }
                    finish(err, d);
                };
                r.onerror = function () { finish(new Error("xhr")); };
                r.ontimeout = function () { finish(new Error("timeout")); };
                r.send();
            } catch (e) { finish(e); }
        }
        try {
            if (APL.fetchJSON) APL.fetchJSON("data/places.json", 10000).then(function (d) { finish(null, d); }, xhr);
            else xhr();
        } catch (e) { xhr(); }
    }

    /* ---------- sorting and searching in Arabic ----------
       "أحمد" and "احمد" are the same name to a reader, and the alef forms must sort together.
       The Arabic block is in alphabetical order by code point once the forms are folded, so no
       locale table is needed (and none is available on every TV). */
    var FOLD = /[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g;
    function norm(s) {
        return String(s == null ? "" : s).replace(FOLD, "")
            .replace(/[\u0622\u0623\u0625\u0671\u0627]/g, "\u0627")   /* آ أ إ ٱ -> ا */
            .replace(/\u0649/g, "\u064a")                             /* ى -> ي */
            .replace(/\u0626/g, "\u064a")                             /* ئ -> ي */
            .replace(/\u0624/g, "\u0648")                             /* ؤ -> و */
            .replace(/\u0629/g, "\u0647")                             /* ة -> ه */
            .replace(/\s+/g, " ")
            .toLowerCase();
    }
    function cmp(a, b) {
        var x = norm(a), y = norm(b), i, n = Math.min(x.length, y.length);
        for (i = 0; i < n; i++) {
            if (x.charCodeAt(i) !== y.charCodeAt(i)) return x.charCodeAt(i) - y.charCodeAt(i);
        }
        return x.length - y.length;
    }
    function match(hay, needle) {
        var n = norm(needle);
        if (!n) return true;
        return norm(hay).indexOf(n) !== -1;
    }

    /* ---------- what the picker asks for ---------- */
    function name(o, ar) { return (ar && o.ar) ? o.ar : (o.en || o.ar || ""); }

    function countries(ar) {
        var out = [], cc;
        if (!DATA) return out;
        for (cc in DATA) {
            if (!Object.prototype.hasOwnProperty.call(DATA, cc)) continue;
            out.push({ cc: cc, ar: DATA[cc].ar || "", en: DATA[cc].en || cc, name: name(DATA[cc], ar) });
        }
        out.sort(function (a, b) { return cmp(a.name, b.name); });
        return out;
    }

    /* One country's divisions, sorted by the reader's alphabet. A row is
       { ar, en, name, lat, lon, tz, type }. */
    function divisions(cc, ar) {
        var c = DATA && DATA[cc], out = [], i, d;
        if (!c || !c.d) return out;
        for (i = 0; i < c.d.length; i++) {
            d = c.d[i];
            out.push({ ar: d[0] || "", en: d[1] || "", name: (ar && d[0]) ? d[0] : (d[1] || d[0] || ""),
                       lat: +d[2], lon: +d[3], tz: d[4] || "", type: d[5] || "" });
        }
        out.sort(function (a, b) { return cmp(a.name, b.name); });
        return out;
    }

    function countryName(cc, ar) {
        var c = DATA && DATA[cc];
        return c ? name(c, ar) : "";
    }

    global.APL.places = {
        load: load,
        countries: countries,
        divisions: divisions,
        countryName: countryName,
        norm: norm,
        cmp: cmp,
        match: match,
        ready: function () { return !!DATA; },
        failed: function () { return bad; }
    };
})(window);
