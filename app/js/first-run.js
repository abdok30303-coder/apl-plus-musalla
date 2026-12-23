/* first-run.js (v8.9.108, audit item 1; v8.9.193 the country/governorate picker)
   ONE question the first time the app opens: where you are. Two steps, the country and then its
   governorate, from the offline list in data/places.json (js/places.js).

   Rules:
     - Shown ONCE: the flag apl.firstrun.city is written the moment the screen closes, whatever the answer
       (a place, Skip, or Back). It never comes back by itself; the place stays changeable in Settings.
     - Never shown to a viewer who already has a city (prayerCity or customPlace saved), nor after the automatic
       location chose one (apl.autoloc record).
     - Remote: Up / Down move one row, OK chooses, Back goes from the governorate back to the country and from
       the country out of the screen (Skip). Touch: the same rows are clickable.
     - Search: the first row opens a text field (the screen's own keyboard); the list narrows as you type.
     - Egypt opens on Cairo; every other country has no default place - the viewer picks one.
     - A choice goes through the same call as a choice by hand (customPlace + prayerCity "custom"), so the times,
       the weather and the Hijri calendar follow it. Skip keeps the default (Cairo) and is remembered as answered.
     - If data/places.json cannot be read, the old flat city list is shown instead, so the question is still asked.
   Nothing here touches the alert, daemon or updater paths. */
(function (global) {
    "use strict";
    var APL = global.APL, sys = APL && APL.sys;
    if (!APL || !sys) return;

    var FLAG = "apl.firstrun.city";
    var box = null, card = null, listEl = null, rowsEl = null, chipEl = null;
    var titleEl = null, subEl = null, curEl = null;
    var items = [], f = 0, handler = null;
    var step = 1, cc = "", rows = [], q = "", input = null;

    function ar() { return APL.lang === "ar"; }
    function T(s, v) { return APL.t ? APL.t(s, v) : s; }
    function ls() { try { return global.localStorage; } catch (e) { return null; } }
    function P() { return APL.places; }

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
        return !!(P() || (global.APL_CITIES && global.APL_CITIES.length)) && !!(APL.prayer && APL.prayer.setCity);
    }
    function markDone() { try { ls().setItem(FLAG, "1"); } catch (e) {} }

    /* ---------- the place in use now, for the line at the top ---------- */
    function currentLine() {
        var cp = null;
        try { cp = sys.pref("customPlace"); } catch (e) { cp = null; }
        if (cp && typeof cp === "object" && cp.name) {
            var cn = P() ? P().countryName(String(cp.cc || "").toUpperCase(), ar()) : "";
            return T("Now: {place}", { place: (cn ? cn + " \u00b7 " : "") + cp.name });
        }
        var key = ""; try { key = sys.pref("prayerCity") || ""; } catch (e2) { key = ""; }
        var c = global.APL_CITY ? global.APL_CITY(key) : null;
        if (c && c.key !== "custom") {
            var cc2 = String(c.cc || "").toUpperCase();
            var cn2 = P() ? P().countryName(cc2, ar()) : (global.APL_COUNTRY_NAME ? global.APL_COUNTRY_NAME(cc2) : "");
            return T("Now: {place}", { place: (cn2 ? cn2 + " \u00b7 " : "") + (ar() ? c.ar : c.en) });
        }
        return T("Now: {place}", { place: T("Cairo (default)") });
    }

    /* ---------- rows ---------- */
    function buildRows() {
        var all, out = [], i, it;
        if (!P()) return rows.slice();                       /* legacy list: rows are already built */
        if (step === 1) {
            all = P().countries(ar());
            for (i = 0; i < all.length; i++) if (P().match(all[i].name, q)) out.push(all[i]);
            return out;
        }
        all = P().divisions(cc, ar());
        for (i = 0; i < all.length; i++) {
            it = all[i];
            if (P().match(it.name, q) || P().match(it.en, q)) out.push(it);
        }
        return out;
    }

    function paint() {
        var i, el, on;
        for (i = 0; i < items.length; i++) {
            el = items[i]; on = i === f;
            if (el === chipEl) {
                el.style.background = on ? "rgba(224,180,87,.22)" : "rgba(255,255,255,.06)";
                el.style.borderColor = on ? "#e0b457" : "#2a3550";
            } else {
                el.style.background = on ? "rgba(224,180,87,.20)" : "transparent";
                el.style.outline = on ? "3px solid #e0b457" : "none";
                el.style.color = on ? "#ffffff" : "#dbe4f6";
            }
        }
        var target = items[f];
        if (target && target.scrollIntoView) { try { target.scrollIntoView({ block: "nearest" }); } catch (e) {} }
    }

    function close() {
        markDone();
        if (handler) { global.document.removeEventListener("keydown", handler, true); handler = null; }
        if (box && box.parentNode) box.parentNode.removeChild(box);
        box = null; card = null; listEl = null; rowsEl = null; chipEl = null; input = null;
        items = []; rows = []; q = ""; step = 1; cc = "";
    }

    /* A place is chosen: written exactly as a manual choice in Settings writes it. */
    function choose(it) {
        var country = cc;                                      /* close() clears the picker's state */
        close();
        try {
            if (it.key) { APL.prayer.setCity(it.key); }        /* the legacy list: a city key from cities.js */
            else {
                var name = ar() ? (it.ar || it.en) : (it.en || it.ar);
                sys.setPref("customPlace", { name: name, lat: it.lat, lon: it.lon, cc: country, tz: it.tz });
                sys.setPref("weatherPlace", "same");
                sys.setPref("prayerCity", "custom");
                APL.prayer.setCity("custom");
                if (APL.weather && APL.weather.refresh) APL.weather.refresh();
            }
        } catch (e) {}
        try { if (APL.toast) APL.toast(T("Place set. You can change it in Settings.")); } catch (e2) {}
    }

    function pickRow(it) {
        if (!it) return;
        if (it.key) { choose(it); return; }                    /* legacy city row */
        if (step === 1) {
            cc = it.cc;
            step = 2;
            q = "";
            render();
            f = 1;
            /* Egypt opens on Cairo; any other country opens on its first row */
            if (cc === "EG") {
                var i;
                for (i = 0; i < rows.length; i++) {
                    if (P().norm(rows[i].ar).indexOf("\u0627\u0644\u0642\u0627\u0647\u0631\u0629") === 0 ||
                        P().norm(rows[i].en).indexOf("cairo") === 0) { f = i + 1; break; }
                }
            }
            paint();
            return;
        }
        choose(it);
    }

    /* ---------- the screen ---------- */
    function title() {
        if (!P()) return T("Your country / city?");
        if (step === 1) return T("Your country?");
        return (P().countryName(cc, ar()) || cc) + " \u00b7 " + T("Your governorate?");
    }
    function subtitle() {
        if (!P()) return T("So the prayer times and the weather are right. OK to choose, Back to skip.");
        if (step === 1) return T("So the prayer times and the weather are right. Pick your country, then your governorate.");
        return T("Pick the governorate or province you are in.");
    }

    function rowEl(text, idx) {
        var d = global.document, el = d.createElement("div");
        el.textContent = text;
        el.style.cssText = "font-size:32px;line-height:1.35;padding:13px 22px;border-radius:12px;margin:4px 0;cursor:pointer";
        el.setAttribute("data-i", String(idx));
        if (el.addEventListener) el.addEventListener("click", function (ev) {
            if (ev && ev.preventDefault) ev.preventDefault();
            if (ev && ev.stopPropagation) ev.stopPropagation();
            var k = +this.getAttribute("data-i");
            if (rows[k]) pickRow(rows[k]);
        });
        return el;
    }

    function render() {
        var i, el;
        if (P()) rows = buildRows();
        items = [];
        while (rowsEl.children.length) rowsEl.removeChild(rowsEl.children[0]);
        if (chipEl) {
            chipEl.textContent = q ? T("Search: {q}", { q: q }) : ("\uD83D\uDD0D  " + T("Search"));
            items.push(chipEl);
        }
        for (i = 0; i < rows.length; i++) {
            el = rowEl(rows[i].name || rows[i].ar || rows[i].en || "", i);
            rowsEl.appendChild(el);
            items.push(el);
        }
        if (!rows.length) {
            el = global.document.createElement("div");
            el.textContent = T("Nothing found. Try other letters.");
            el.style.cssText = "font-size:28px;opacity:.7;padding:16px 22px";
            rowsEl.appendChild(el);
        }
        if (titleEl) titleEl.textContent = title();
        if (subEl) subEl.textContent = subtitle();
        if (curEl) curEl.textContent = currentLine();
        if (f >= items.length) f = items.length - 1;
        if (f < 0) f = 0;
        paint();
    }

    /* ---------- the text field for the search ---------- */
    function openSearch() {
        if (input || !listEl) return;
        var d = global.document;
        var wrap = d.createElement("div");
        wrap.style.cssText = "display:flex;align-items:center;gap:12px;margin:0 0 10px";
        input = d.createElement("input");
        input.type = "text";
        input.maxLength = 40;
        input.value = q;
        if (input.setAttribute) input.setAttribute("placeholder", T("Type a place name"));
        input.style.cssText = "flex:1;font:inherit;font-size:30px;padding:14px 18px;border-radius:14px;" +
            "border:2px solid #e0b457;background:#131c31;color:#fff;outline:none;direction:" + (ar() ? "rtl" : "ltr");
        wrap.appendChild(input);
        listEl.insertBefore(wrap, chipEl);
        var field = input, done = false;
        function finish(ok) {
            if (done) return;
            done = true;
            q = ok ? String(field.value || "").trim() : q;
            if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
            input = null;
            f = 1;
            render();
        }
        if (field.addEventListener) {
            field.addEventListener("input", function () { q = field.value; rows = buildRows(); render(); });
            field.addEventListener("keydown", function (e) {
                if (e.keyCode === 13) { e.preventDefault(); e.stopPropagation(); finish(true); }
                else if (e.keyCode === 27 || e.keyCode === 10009) { e.preventDefault(); e.stopPropagation(); finish(false); }
            });
        }
        global.setTimeout(function () { try { field.focus(); } catch (e) {} }, 50);
    }

    /* ---------- keys ---------- */
    function onKey(e) {
        if (input) return;                                    /* typing: the field has the keys */
        var c = e.keyCode, K = APL.KEY || {};
        if (c === 447 || c === 448 || c === 449) return;       /* volume keys stay with the TV */
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        if (c === K.DOWN || c === 40) { f = Math.min(items.length - 1, f + 1); paint(); }
        else if (c === K.UP || c === 38) { f = Math.max(0, f - 1); paint(); }
        else if (c === K.ENTER || c === 13) {
            if (e.repeat) return;
            if (chipEl && f === 0) openSearch();
            else {
                var idx = chipEl ? f - 1 : f;              /* the search row sits above the places */
                if (rows[idx]) pickRow(rows[idx]);
            }
        } else if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE || c === 10009 || c === 27) {
            if (e.repeat) return;
            if (step === 2) { step = 1; cc = ""; q = ""; f = 1; render(); }   /* back to the country, screen stays */
            else close();                                                      /* Skip */
        }
    }

    function build() {
        var d = global.document;
        box = d.createElement("div");
        box.setAttribute("role", "dialog");
        box.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;z-index:99999;background:rgba(3,6,14,.90);" +
            "display:flex;align-items:center;justify-content:center;direction:" + (ar() ? "rtl" : "ltr") + ";" +
            "font-family:inherit;color:#eef3ff";
        card = d.createElement("div");
        card.style.cssText = "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);" +
            "width:1180px;max-width:92%;max-height:88%;display:flex;flex-direction:column;" +
            "background:#0d1424;border:2px solid #26324e;border-radius:28px;padding:34px 40px 26px;" +
            "box-shadow:0 30px 80px rgba(0,0,0,.65)";
        titleEl = d.createElement("h1");
        titleEl.style.cssText = "font-size:46px;font-weight:700;margin:0 0 10px;color:#fff";
        subEl = d.createElement("p");
        subEl.style.cssText = "font-size:26px;margin:0 0 12px;color:#a9b8d6";
        curEl = d.createElement("p");
        curEl.style.cssText = "font-size:24px;margin:0 0 16px;color:#e0b457";
        chipEl = d.createElement("div");
        chipEl.style.cssText = "font-size:28px;padding:12px 20px;border-radius:14px;border:1px solid #2a3550;" +
            "background:rgba(255,255,255,.06);margin:0 0 8px;cursor:pointer";
        if (chipEl.addEventListener) chipEl.addEventListener("click", function (ev) {
            if (ev && ev.preventDefault) ev.preventDefault();
            openSearch();
        });
        listEl = d.createElement("div");
        listEl.style.cssText = "flex:1;overflow:hidden auto;margin:0 -8px;padding:0 8px";
        rowsEl = d.createElement("div");
        listEl.appendChild(chipEl);
        listEl.appendChild(rowsEl);
        card.appendChild(titleEl); card.appendChild(subEl); card.appendChild(curEl); card.appendChild(listEl);
        box.appendChild(card);
        d.body.appendChild(box);
        render();
        f = 1;                                                /* the first place row, not the search row */
        paint();
        handler = onKey; d.addEventListener("keydown", handler, true);
    }

    /* The old flat city list: used when data/places.json cannot be read. */
    function legacy() {
        var d = global.document, all = global.APL_CITIES || [], i, r;
        rows = [];
        for (i = 0; i < all.length; i++) if (all[i] && all[i].key && all[i].key !== "custom") rows.push(all[i]);
        if (!rows.length) { close(); return; }
        box = d.createElement("div");
        box.setAttribute("role", "dialog");
        box.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;z-index:99999;background:rgba(3,6,14,.90);" +
            "display:flex;align-items:center;justify-content:center;direction:" + (ar() ? "rtl" : "ltr") + ";" +
            "font-family:inherit;color:#eef3ff";
        card = d.createElement("div");
        card.style.cssText = "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);" +
            "width:1000px;max-width:92%;max-height:88%;display:flex;flex-direction:column;" +
            "background:#0d1424;border:2px solid #26324e;border-radius:28px;padding:34px 40px 26px";
        titleEl = d.createElement("h1");
        titleEl.style.cssText = "font-size:44px;margin:0 0 10px;color:#fff";
        titleEl.textContent = T("Your country / city?");
        subEl = d.createElement("p");
        subEl.style.cssText = "font-size:26px;margin:0 0 16px;color:#a9b8d6";
        subEl.textContent = T("So the prayer times and the weather are right. OK to choose, Back to skip.");
        curEl = null; chipEl = null;
        listEl = d.createElement("div");
        listEl.style.cssText = "flex:1;overflow:hidden auto;margin:0 -8px;padding:0 8px";
        rowsEl = listEl;
        for (i = 0; i < rows.length; i++) {
            r = rowEl(ar() ? (rows[i].ar || rows[i].en) : (rows[i].en || rows[i].ar), i);
            listEl.appendChild(r);
        }
        card.appendChild(titleEl); card.appendChild(subEl); card.appendChild(listEl);
        box.appendChild(card);
        d.body.appendChild(box);
        items = [];
        for (i = 0; i < listEl.children.length; i++) items.push(listEl.children[i]);
        f = 0; paint();
        handler = onKey; d.addEventListener("keydown", handler, true);
    }

    function open() {
        if (box) return false;
        if (P()) {
            P().load(function (err) {
                if (box) return;
                if (err) { legacy(); return; }
                build();
            });
            return true;
        }
        legacy();
        return true;
    }

    /* Called once the Home Screen is up; never throws. */
    function maybeAsk() { try { if (shouldShow()) open(); } catch (e) {} }

    APL.firstRun = { shouldShow: shouldShow, open: open, close: close, maybeAsk: maybeAsk, _flag: FLAG };
    global.setTimeout(maybeAsk, 6000);
})(window);
