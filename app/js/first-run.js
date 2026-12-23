/* first-run.js (v8.9.108, audit item 1) - ONE question the first time the app opens: "your country / city".
   Until now the city was silently Cairo (prayer.js cityKey() falls back to "cairo"), so a viewer anywhere else got
   Cairo's prayer times and Cairo's weather without being told. Now one remote-driven screen asks once.

   Rules:
     - Shown ONCE: the flag apl.firstrun.city is written the moment the screen closes, whatever the answer
       (a city, Skip, or Back). It never comes back by itself; the city stays changeable in Settings > Prayer.
     - Never shown to a viewer who already has a city (prayerCity or customPlace saved), nor after the automatic
       location chose one (apl.autoloc record).
     - One question, one screen, Arabic or English by APL.lang. Remote only: Up / Down, OK = choose, Back = Skip.
     - A choice goes through the same call as a choice by hand (APL.prayer.setCity), so the times, the weather and
       the Hijri calendar follow it. Skip keeps the default (Cairo) and is remembered as answered.
   Nothing here touches the alert, daemon or updater paths. */
(function (global) {
    "use strict";
    var APL = global.APL, sys = APL && APL.sys;
    if (!APL || !sys) return;

    var FLAG = "apl.firstrun.city";
    var box = null, items = [], f = 0, handler = null, listEl = null;
    function ar() { return APL.lang === "ar"; }
    function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */
    function ls() { try { return global.localStorage; } catch (e) { return null; } }

    /* Is this the first run, with no city chosen yet? Pure reads. */
    function shouldShow() {
        var s = ls();
        if (!s) return false;                                                    /* no storage: could not remember the answer, so never ask */
        try {
            if (s.getItem(FLAG)) return false;                                   /* already answered or skipped */
            var p = JSON.parse(s.getItem("apl.prefs") || "{}");
            if (p && typeof p === "object" && (Object.prototype.hasOwnProperty.call(p, "prayerCity") || Object.prototype.hasOwnProperty.call(p, "customPlace"))) return false;
            var a = JSON.parse(s.getItem("apl.autoloc") || "null");
            if (a && typeof a === "object" && Object.keys(a).length) return false; /* the automatic mode already found a place */
        } catch (e) { return false; }
        return !!(global.APL_CITIES && global.APL_CITIES.length && APL.prayer && APL.prayer.setCity);
    }
    function markDone() { try { ls().setItem(FLAG, "1"); } catch (e) {} }

    function cityList() {
        var out = [], L = global.APL_CITIES || [], i;
        for (i = 0; i < L.length; i++) if (L[i] && L[i].key && L[i].key !== "custom") out.push(L[i]);
        return out;
    }

    function paint() {
        var i;
        for (i = 0; i < items.length; i++) {
            var on = i === f;
            items[i].style.background = on ? "rgba(255,255,255,.22)" : "transparent";
            items[i].style.outline = on ? "3px solid #fff" : "none";
        }
        if (items[f] && items[f].scrollIntoView) { try { items[f].scrollIntoView({ block: "nearest" }); } catch (e) {} }
    }
    function close() {
        markDone();
        if (handler) { global.document.removeEventListener("keydown", handler, true); handler = null; }
        if (box && box.parentNode) box.parentNode.removeChild(box);
        box = null; items = []; listEl = null;
    }
    function choose(key) {
        close();                                          /* the flag is written first: a failure below can never bring the question back */
        try { APL.prayer.setCity(key); } catch (e) {}
        try { if (APL.toast) APL.toast(ar() ? "تم اختيار المدينة. تقدر تغيّرها من الإعدادات." : TX("City set. You can change it in Settings.")); } catch (e2) {}
    }
    function onKey(e) {
        var c = e.keyCode, K = APL.KEY || {};
        if (c === 447 || c === 448 || c === 449) return;                           /* volume keys stay with the TV */
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        if (c === K.DOWN || c === 40) { f = Math.min(items.length - 1, f + 1); paint(); }
        else if (c === K.UP || c === 38) { f = Math.max(0, f - 1); paint(); }
        else if (c === K.ENTER || c === 13) { if (!e.repeat && items[f]) choose(items[f].getAttribute("data-k")); }
        else if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE || c === 10009 || c === 27) { if (!e.repeat) close(); }
    }
    function open() {
        if (box) return false;
        var d = global.document, L = cityList(), i;
        if (!L.length) return false;
        box = d.createElement("div");
        box.setAttribute("role", "dialog");
        box.style.cssText = "position:fixed;left:0;top:0;right:0;bottom:0;z-index:99999;background:rgba(8,12,24,.94);color:#fff;display:flex;flex-direction:column;align-items:center;padding:48px 0;font-family:inherit;direction:" + (ar() ? "rtl" : "ltr");
        var h = d.createElement("h1"); h.style.cssText = "font-size:44px;margin:0 0 8px"; h.textContent = ar() ? "بلدك / مدينتك؟" : TX("Your country / city?");
        var p = d.createElement("p"); p.style.cssText = "font-size:26px;margin:0 0 20px;opacity:.8";
        p.textContent = ar() ? "علشان مواقيت الصلاة والطقس تطلع صح. اضغط OK للاختيار، أو رجوع للتخطي." : TX("So the prayer times and the weather are right. OK to choose, Back to skip.");
        listEl = d.createElement("div"); listEl.style.cssText = "width:820px;max-width:90%;flex:1;overflow:hidden auto";
        for (i = 0; i < L.length; i++) {
            var r = d.createElement("div"); r.setAttribute("data-k", L[i].key);
            r.style.cssText = "font-size:30px;padding:12px 20px;border-radius:12px;margin:4px 0";
            r.textContent = ar() ? (L[i].ar || L[i].en) : (L[i].en || L[i].ar);
            listEl.appendChild(r); items.push(r);
        }
        box.appendChild(h); box.appendChild(p); box.appendChild(listEl);
        d.body.appendChild(box);
        f = 0; paint();
        handler = onKey; d.addEventListener("keydown", handler, true);
        return true;
    }
    /* Called once the Home Screen is up; never throws. */
    function maybeAsk() { try { if (shouldShow()) open(); } catch (e) {} }

    APL.firstRun = { shouldShow: shouldShow, open: open, close: close, maybeAsk: maybeAsk, _flag: FLAG };
    global.setTimeout(maybeAsk, 6000);
})(window);
