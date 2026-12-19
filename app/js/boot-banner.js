/* v8.9.165 (owner, 19 Dec 2026): a diagnostic build and nothing else.

   His words: «برضه بيعلق وخلفية اللانشر مبتحملش حتى» - the screen comes up partly and the background never loads.
   This file is the whole of 8.9.165: one fixed banner that says, on the screen, where the boot stopped. No bridge,
   no Vetro, no network of ours. It only watches:
     - the version, and how long from onload to the first paint,
     - the worst lag of the main thread and how many spikes,
     - the page state (visible / hidden),
     - the last three resources that were asked for and whether each one loaded,
     - what the background layer is holding, and a fallback if it is empty,
     - any exception thrown while booting, written on the screen instead of the console.
*/
(function (global) {
    "use strict";
    var doc = global.document;
    if (!doc) return;

    var startedAt = Date.now();
    var navStart = 0;
    try { navStart = (global.performance && global.performance.timing && global.performance.timing.navigationStart) || startedAt; } catch (e) {}
    var firstPaint = 0, lagWorst = 0, lagSpikes = 0, lagLast = 0, keys = 0;
    var res = [], errs = [], bgState = "not checked", bgFallback = "";
    var box = null, line1 = null, line2 = null, line3 = null, line4 = null, line5 = null, line6 = null, line7 = null;

    function now() { try { return Math.round(global.performance.now()); } catch (e) { return Date.now() - startedAt; } }
    function short(u, n) { return String(u || "").replace(/^.*\//, "").replace(/\?.*$/, "").slice(0, n || 34); }
    function pushRes(one) {
        res.push(one);
        if (res.length > 3) res.shift();
        paint();
    }
    function pushErr(what) {
        errs.push(String(what || "?").replace(/\s+/g, " ").slice(0, 90));
        if (errs.length > 2) errs.shift();
        paint();
    }

    /* every resource the page asks for: XHR, images (including a CSS background), and the error event for both */
    try {
        var XO = global.XMLHttpRequest && global.XMLHttpRequest.prototype;
        if (XO && XO.open && XO.send) {
            var oldOpen = XO.open, oldSend = XO.send;
            XO.open = function (m, u) { this.__aplUrl = u; return oldOpen.apply(this, arguments); };
            XO.send = function () {
                var self = this, u = self.__aplUrl, t0 = Date.now();
                try {
                    self.addEventListener("loadend", function () {
                        pushRes({ what: "xhr " + short(u), ok: self.status >= 200 && self.status < 400, ms: Date.now() - t0, code: self.status });
                    });
                } catch (e) {}
                return oldSend.apply(this, arguments);
            };
        }
    } catch (e1) {}
    try {
        doc.addEventListener("error", function (ev) {
            var t = ev && ev.target;
            if (t && (t.tagName === "IMG" || t.tagName === "VIDEO" || t.tagName === "LINK" || t.tagName === "SCRIPT")) {
                pushRes({ what: t.tagName.toLowerCase() + " " + short(t.src || t.href), ok: false, ms: 0, code: 0 });
            }
        }, true);
    } catch (e2) {}
    try {
        global.addEventListener("error", function (e) {
            if (e && e.message) pushErr("error: " + e.message + " @" + short(e.filename) + ":" + (e.lineno || 0));
        });
        global.addEventListener("unhandledrejection", function (e) {
            pushErr("promise: " + ((e && e.reason && (e.reason.message || e.reason)) || "?"));
        });
    } catch (e3) {}

    /* the background layer: what is it holding, and if nothing, a local wallpaper instead */
    function checkBackground() {
        var a = doc.getElementById("bgA"), b = doc.getElementById("bgB");
        var styleA = "", styleB = "";
        try { styleA = a ? (global.getComputedStyle(a).backgroundImage || "") : ""; } catch (e) {}
        try { styleB = b ? (global.getComputedStyle(b).backgroundImage || "") : ""; } catch (e) {}
        var has = function (s) { return !!s && s !== "none" && s.indexOf("url(") >= 0; };
        if (has(styleA) || has(styleB)) { bgState = "loaded"; paint(); return; }
        /* nothing there: put one local wallpaper in and say so, so the screen is not left black */
        try {
            var layers = [a, b];
            var file = "images/wallpapers/wp02.webp";
            for (var i = 0; i < layers.length; i++) {
                if (layers[i]) {
                    layers[i].style.backgroundImage = "url(" + file + ")";
                    layers[i].style.backgroundSize = "cover";
                    layers[i].style.backgroundPosition = "center";
                    bgFallback = file;
                    bgState = "EMPTY - fallback " + short(file);
                    paint();
                    return;
                }
            }
            bgState = "EMPTY - no layer";
        } catch (e) { bgState = "EMPTY - " + String((e && e.message) || e).slice(0, 40); }
        paint();
    }

    function paint() {
        if (!box) return;
        var ver = "?";
        try { ver = (global.APL_UPDATE && global.APL_UPDATE.running) || (global.APL && global.APL.sys && global.APL.sys.version) || "?"; } catch (e) {}
        var vis = "?";
        try { vis = doc.visibilityState || "?"; } catch (e2) {}
        line1.textContent = "v" + ver + " · load→paint " + (firstPaint ? firstPaint + " ms" : "…") + " · up " + Math.round((Date.now() - startedAt) / 1000) + "s";
        line2.textContent = "lag " + lagWorst + "ms · spikes " + lagSpikes + " · page " + vis + " · keys " + keys;
        line3.textContent = "bg: " + bgState + (bgFallback ? " · " + short(bgFallback) : "");
        line4.textContent = "res: " + (res.length ? res.map(function (r) {
            return short(r.what, 22) + (r.ok ? " ok" : " FAIL") + (r.code ? " " + r.code : "") + (r.ms ? " " + r.ms + "ms" : "");
        }).join(" · ") : "none yet");
        var news = "?";
        try {
            var n = global.APL_NEWS_STATE;
            if (n) news = "seen=" + (n.seen || "none") + " · " + n.state;
        } catch (e3) {}
        line5.textContent = errs.length ? "boot: " + errs.join(" | ") : "boot: no exception";
        line6.textContent = "news: " + news;
        /* v8.9.167: "keys 0" alone does not say who holds the focus, so say it */
        var focus = "?", tiles = 0, overlay = "none";
        try {
            var ae = doc.activeElement;
            if (!ae || ae === doc.body) focus = "BODY (nothing focused)";
            else focus = (ae.tagName || "?").toLowerCase() + (ae.id ? "#" + ae.id : "") + (ae.className && typeof ae.className === "string" ? "." + ae.className.split(/\s+/)[0] : "");
        } catch (eF) {}
        try { tiles = doc.querySelectorAll(".tile").length; } catch (eT) {}
        try {
            var open = doc.querySelector(".aplalert.is-open, .appmenu.is-open, .veil.is-on, .khr.is-open, .pflow.is-open, .settings.is-open");
            if (open) overlay = open.className.split(/\s+/)[0] + " open";
        } catch (eO) {}
        line7.textContent = "focus: " + focus + " · tiles " + tiles + " · layer " + overlay;
    }

    function build() {
        if (box || !doc.body) return;
        box = doc.createElement("div");
        box.id = "aplBootBanner";
        box.style.cssText = "position:fixed;left:0;right:0;top:0;z-index:2147483647;padding:10px 14px;background:rgba(0,0,0,.82);" +
                            "color:#d8ffe9;font:600 19px/1.35 monospace;text-align:left;pointer-events:none;direction:ltr;white-space:pre;overflow:hidden;";
        line1 = doc.createElement("div"); line2 = doc.createElement("div");
        line3 = doc.createElement("div"); line4 = doc.createElement("div"); line5 = doc.createElement("div"); line6 = doc.createElement("div"); line7 = doc.createElement("div");
        box.appendChild(line1); box.appendChild(line2); box.appendChild(line3); box.appendChild(line4); box.appendChild(line5); box.appendChild(line6); box.appendChild(line7);
        doc.body.appendChild(box);
        paint();
    }

    /* the main thread's lag: a timer every 250 ms; the delay beyond that is what a freeze looks like */
    function tick() {
        var t = Date.now();
        if (lagLast) {
            var d = t - lagLast - 250;
            if (d > 60) { lagSpikes++; if (d > lagWorst) lagWorst = d; }
        }
        lagLast = t;
        paint();
        global.setTimeout(tick, 250);
    }

    function onReady() {
        build();
        try {
            global.requestAnimationFrame(function () {
                firstPaint = Math.round(now());
                paint();
            });
        } catch (e) { firstPaint = Math.round(now()); }
        global.setTimeout(checkBackground, 1500);
        global.setTimeout(checkBackground, 3000);
        global.setTimeout(checkBackground, 9000);
        tick();
    }

    try {
        doc.addEventListener("keydown", function () { keys++; paint(); }, true);
    } catch (e4) {}

    if (doc.readyState === "complete" || doc.readyState === "interactive") global.setTimeout(onReady, 0);
    else doc.addEventListener("DOMContentLoaded", function () { global.setTimeout(onReady, 0); });
})(window);
