/* ============================================================
   prayer-page.js — the "Prayer and Quran" page.

   One full-screen page, opened from its own tile on the Home
   Screen (the tile is added by launcher.js):

     - the next prayer and the time left, with the Hijri date;
     - today's six times, the next one lit, the past ones dimmed;
     - the Islamic occasions (v1.2.50): Ramadan, the last ten nights, Eid al-Fitr and Eid al-Adha,
       with the days left; OK on one opens the list of all the occasions;
     - the radio: play / stop, background audio, pause during the alert;
     - the alerts: on / off, and the Isha one to try;
     - the city, in a list of Egyptian places;
     - the black screen.

   The black screen is a black LAYER inside the launcher, not the
   television's own backlight going off: pressing any button brings
   the picture back. It is made for listening to the radio at night.
   ============================================================ */
(function (global) {
    "use strict";

    var APL = global.APL, sys = APL && APL.sys;
    if (!APL || !sys) return;

    var root, titleEl, subEl, qiblaEl, bodyEl, hintEl, netEl, netL, netR, nightRow = null, nav, tiles = [];
    var mode = "main", openFlag = false, blackout = null, blackoutArmed = false, blackoutHint = null, tickTimer = null;
    var cityCC = null;   // v8.7.28: the country whose cities are listed (null = the list of countries)
    var focusIndex = 0, mainReturn = 0;      // v1.2.108: the tile to come back to from the City and Auto Off lists
    var wxDay = 0, wxReturn = 0;      // v1.2.99: the day opened in the hour-by-hour page, and the row to come back to

    function el(tag, cls, html) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (html !== undefined) e.innerHTML = html;
        return e;
    }
    function p() { return APL.prayer; }
    function dg(x) { return APL.digits ? APL.digits(x) : String(x); }     // v1.2.97: Settings > Digits

    /* ---------- the black layer ---------- */
    function ensureBlackout() {
        if (blackout) return blackout;
        blackout = el("div", "blackout");
        blackoutHint = el("div", "blackout__hint", APL.t("Any button brings the picture back"));
        blackout.appendChild(blackoutHint);
        blackout.addEventListener("click", function () { leaveBlackout(); });
        document.body.appendChild(blackout);
        // Any key of the remote: the black layer goes, the key is used up
        APL.addHotkey(function () {
            if (!blackoutArmed) return false;
            leaveBlackout();
            return true;
        });
        return blackout;
    }
    function enterBlackout() {
        ensureBlackout();
        blackoutArmed = true;
        blackout.classList.add("is-on");
        blackout.classList.remove("is-armed");
        document.body.classList.add("has-blackout");
        // The hint fades out after a few seconds: the screen is black, not decorated
        setTimeout(function () { if (blackoutArmed) blackout.classList.add("is-armed"); }, 4000);
        if (APL.toast) APL.toast(APL.t("Black Screen") + " — " + APL.t("Any button brings the picture back"), true);
    }
    function leaveBlackout() {
        if (!blackoutArmed) return;
        blackoutArmed = false;
        if (blackout) { blackout.classList.remove("is-on", "is-armed"); }
        document.body.classList.remove("has-blackout");
        if (nav && openFlag) APL.pushNav(nav);      // the page keeps the keys
    }

    /* ---------- rows ---------- */
    function timeText(hhmm) { return p().hhmm(hhmm); }
    function nextCard() {
        var n = p().next();
        if (!n) {
            return el("div", "praynext",
                '<div><div class="praynext__label">' + APL.t("Prayer Times") + "</div>" +
                '<div class="praynext__name">' + (p().state().error ? APL.t("Times unavailable: connect the screen to the internet once.")
                    : APL.t("Loading…")) + "</div></div>");
        }
        var hijri = p().hijri();
        var card = el("div", "praynext",
            '<div><div class="praynext__label">' + APL.t("Next Prayer") + "</div>" +
            '<div class="praynext__name">' + n.name + '</div>' +
            '<div class="praynext__date">' + hijri + "</div></div>" +
            '<div class="praynext__time num">' + timeText(n.time) + "</div>" +
            '<div class="praynext__left">' + p().left(n.ms) + "</div>");
        return card;
    }

    function timesStrip() {
        var strip = el("div", "ptimes");
        var list = p().list();
        var nx = p().next();
        list.forEach(function (t) {
            var cls = "ptime" + (t.past ? " is-past" : "") + (nx && nx.key === t.key && nx.today ? " is-next" : "");
            var card = el("div", cls,
                '<span class="ptime__name">' + t.name + (t.past ? '<span class="ptime__past" aria-hidden="true">\u2713</span>' : "") + '</span><span class="ptime__time num">' + timeText(t.time) + "</span>");
            strip.appendChild(card);
        });
        return strip;
    }

    function card(label, value, note, onClick, badge) {
        var c = el("div", "aplx-card",
            '<div class="aplx-card__label">' + label + "</div>" +
            '<div class="aplx-card__value">' + value + (badge ? ' <span class="aplx-badge ' + badge.cls + '">' + badge.text + "</span>" : "") + "</div>" +
            (note ? '<div class="aplx-card__note">' + note + "</div>" : ""));
        c.addEventListener("click", function () { if (onClick) onClick(); });
        tiles.push({ el: c, run: onClick || function () {} });
        return c;
    }

    function radioState() {
        var s = APL.radio.state();
        var text = s.starting ? APL.t("Preparing…") : (s.playing ? (s.mode === "background" || s.solid === "background" ? (APL.lang === "ar" ? "يعمل في الخلفية · مباشر" : TX("Playing in background · LIVE")) : (APL.lang === "ar" ? "يعمل · مباشر" : TX("Playing · LIVE"))) : APL.t("Stopped"));
        var note = s.playing ? (s.mode === "background" || s.solid === "background" ? (APL.lang === "ar" ? "إذاعة القرآن الكريم من القاهرة تعمل في الخلفية بدون انقطاع عبر التطبيقات والمداخل" : TX("Playing continuously in background across apps & inputs")) : APL.t("Playing in the launcher only")) :
            (s.why || (APL.lang === "ar" ? "إذاعة القرآن الكريم من القاهرة — تشغيل مستمر في الخلفية" : TX("Cairo Quran Radio — Continuous background playback")));
        var failed = !!(s.why && !s.playing && !s.starting);
        if (failed) note = radioWhyAr(s.why);
        return { text: text, note: note, failed: failed, playing: s.playing, starting: s.starting };
    }
    /* v8.9.x: a station that cannot play now says so in Arabic. radio.js keeps retrying with back-off (2s..15s) but it
       only ever wrote English diagnostics into state().why, and nothing on the prayer page read them, so a dead stream
       looked exactly like a stopped one. The English text stays in the state object for the error log. */
    function radioWhyAr(why) {
        var m = /Reconnecting in (\d+)s/.exec(why || "");
        if (APL.lang !== "ar") return why || "";
        if (m) return "\u062a\u0639\u0630\u0651\u0631 \u0627\u0644\u062a\u0634\u063a\u064a\u0644 \u2014 \u0628\u064a\u062d\u0627\u0648\u0644 \u062a\u0644\u0642\u0627\u0626\u064a\u064b\u0627 \u0628\u0639\u062f " + (APL.digits ? APL.digits(m[1]) : m[1]) + " \u062b\u0648\u0627\u0646\u064a";
        return "\u062a\u0639\u0630\u0651\u0631 \u0627\u0644\u062a\u0634\u063a\u064a\u0644 \u2014 \u0628\u064a\u062d\u0627\u0648\u0644 \u062a\u0644\u0642\u0627\u0626\u064a\u064b\u0627";
    }


    /* ---------- the Islamic occasions (v1.2.50, js/islamic.js) ---------- */
    function openOccasions() {
        mainReturn = focusIndex;
        mode = "events";
        focusIndex = 0;
        render();
    }

    /* ---------- Morning & Evening Adhkar (v1.2.121, js/adhkar.js) ---------- */
    var adhkarTab = "";
    var adhkarCounts = { date: "" };
    /* v8.7.70: today's counts and the Tasbih position survive leaving the page and restarting the launcher; a new day starts clean.
       Stored under apl.tasbih.v1 as { date, counts, tab, pos: { tab: index } }. */
    var TS_KEY = "apl.tasbih.v1", tsRec = { date: "", counts: {}, tab: "", pos: {} };
    (function () {
        try {
            /* v8.9.108 (review 1): the loader used the device date while tsStore() writes the city date, so on a TV
               whose zone is not the chosen city's the day's counts were dropped at every start. One key now. */
            var raw = JSON.parse(window.localStorage.getItem(TS_KEY) || "null");
            var k = adhkarKey();
            if (raw && raw.date === k && typeof raw === "object") {
                tsRec = { date: k, counts: raw.counts || {}, tab: raw.tab || "", pos: raw.pos || {},
                    days: (raw.days && typeof raw.days === "object") ? raw.days : {} };
                var c = { date: k }, t;
                for (t in tsRec.counts) { if (Object.prototype.hasOwnProperty.call(tsRec.counts, t)) c[t] = tsRec.counts[t]; }
                adhkarCounts = c;
            }
        } catch (e) {}
    })();
    function tsStore() {
        try {
            var k = adhkarKey(), t, c = {};
            if (tsRec.date !== k) tsRec = { date: k, counts: {}, tab: "", pos: {} };
            for (t in adhkarCounts) { if (t !== "date" && Object.prototype.hasOwnProperty.call(adhkarCounts, t) && adhkarCounts.date === k) c[t] = adhkarCounts[t]; }
            tsRec.counts = c;
            /* v8.9.108 (review 1): the page keeps a short per-day total too, so the seven-day strip can show the
               days counted here and not only the ones counted on the sibha screen (the two stores stay apart). */
            var tot = 0, x;
            for (x in c) { if (Object.prototype.hasOwnProperty.call(c, x)) { var v = +c[x]; if (isFinite(v) && v > 0) tot += Math.floor(v); } }
            if (!tsRec.days || typeof tsRec.days !== "object") tsRec.days = {};
            if (tot > 0) tsRec.days[k] = tot; else delete tsRec.days[k];
            var ks = Object.keys(tsRec.days).sort();
            while (ks.length > 14) { delete tsRec.days[ks.shift()]; }
            window.localStorage.setItem(TS_KEY, JSON.stringify(tsRec));
        } catch (e) {}
    }
    var ADH_TABS = ["morning", "evening", "afterprayer", "sleep", "dua"], NT = ADH_TABS.length + 2;   /* v8.7.70: five lists; the tab row also holds the reset button */
    function adhkarTabName(tab, ar) {
        var names = { morning: ["أذكار الصباح", "Morning adhkar"], evening: ["أذكار المساء", "Evening adhkar"], afterprayer: ["أذكار بعد الصلاة", "After prayer"], sleep: ["أذكار النوم والاستيقاظ", "Sleep and waking"], dua: ["أدعية من القرآن والسنة", "Du'as from the Qur'an and Sunnah"] };
        var cm = /^c(\d+)$/.exec(tab);
        if (cm && APL.adhkarLib && APL.adhkarLib[Number(cm[1])]) return APL.adhkarLib[Number(cm[1])][ar ? 0 : 1];
        var nm = names[tab] || names.morning; return ar ? nm[0] : TX(nm[1]);
    }
    function isCatTab(tab) { return /^c\d+$/.test(String(tab)); }

    function adhkarKey() {
        /* v8.9.108 (review 1+2): the adhkar day is the city's day, the same one the prayer times and the tracker use */
        if (typeof APL !== "undefined" && APL.today) { var k = APL.today(); if (/^\d{4}-\d{2}-\d{2}$/.test(k)) return k; }
        var d = new Date();
        return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
    }

    function getAdhkarRemaining(tab, idx, target) {
        var k = adhkarKey();
        if (adhkarCounts.date !== k) {
            adhkarCounts = { date: k };
        }
        var m = adhkarCounts[tab];
        if (!m) { m = adhkarCounts[tab] = {}; }
        if (m[idx] === undefined) {
            m[idx] = target;
        }
        return m[idx];
    }

    function decrementAdhkar(tab, idx, target) {
        var rem = getAdhkarRemaining(tab, idx, target);
        if (rem > 0) {
            rem--;
        } else {
            rem = target;
        }
        adhkarCounts[tab][idx] = rem;
        tsStore();
        return rem;
    }

    function resetAdhkar(tab) {
        var k = adhkarKey();
        adhkarCounts.date = k;
        adhkarCounts[tab] = {};
        if (tsRec.pos) tsRec.pos[tab] = 0;
        tsStore();
    }

    /* v8.9.98 (his 52120389 + 52121412): the page is "Du'as & Adhkar" and opens on a grid of the
       categories (the same sections, unchanged); picking one opens the beaded tasbih on its content */
    function openAdhkar(tab) {
        if (!root) buildDom();
        mainReturn = focusIndex;
        mode = "adhkar-home";
        focusIndex = 0;
        render();
    }
    /* v8.9.99: one pictogram per section, matching what the section is for (thin gold line, no text, no cross or other faith's marks).
       Order follows APL.adhkarLib: waking, toilet, wudu, clothing, home, mosque, adhan, prayer, Eid, night recitation, sleep,
       situations, illness, death, fasting, hajj, travel, jihad, eating, sneezing, marriage, weather, miscellaneous, general duas. */
    var ADHH_CAT_ICONS = ["sunBed", "toilet", "drop", "shirt", "door", "mosque", "minaret", "mihrab", "eid", "moonStar", "bed", "shield", "pulse", "leaf", "lantern", "kaaba", "plane", "flag", "bowl", "wind", "ring", "cloud", "dots", "handsDua"];
    /* v8.9.108 (audit B15): how much of today's list is already said, so a category shows its progress
       instead of a bare count, and a finished one is ticked. Reads the same store the rows count into;
       a missing or reset store simply means nothing is done yet. */
    function adhkarTabProgress(tab) {
        var list = (APL.adhkar && APL.adhkar[tab]) || [], m = null, done = 0, i;
        if (adhkarCounts.date === adhkarKey() && adhkarCounts[tab]) m = adhkarCounts[tab];
        if (m) for (i = 0; i < list.length; i++) { if (m[i] === 0) done++; }
        return { done: done, total: list.length };
    }
    function adhkarCatTile(grid, tab, name, icon, n) {
        var pr = adhkarTabProgress(tab);
        var total = pr.total || n;
        /* "4 / 22" flips to "22 / 4" in an RTL line; a word cannot be misread. */
        var label = pr.done ? dg(pr.done) + (APL.lang === "ar" ? " من " : " / ") + dg(total) : dg(total);
        var t = el("div", "adhh-tile" + (total && pr.done >= total ? " is-done" : ""),
            '<div class="adhh-ico">' + APL.icon(icon, 46, 1.5) + '</div>' +
            '<div class="adhh-name">' + name + '</div>' +
            '<div class="adhh-n">' + label + '</div>');
        var run = function () { openSibhaFor(tab); };
        t.addEventListener("click", run);
        tiles.push({ el: t, run: run });
        grid.appendChild(t);
    }
    /* v8.9.99: a label that needs a third line (a longer UI font, a longer translation) drops one step in CSS
       (.adhh-tile.is-3l) so the pictogram, the name and the count never spill out of the 150px tile. */
    function fitAdhkarTiles() {
        for (var i = 0; i < tiles.length; i++) {
            var t = tiles[i].el, n = t.querySelector(".adhh-name");
            if (!n) continue;
            if (n.offsetHeight > 52) t.classList.add("is-3l");
            else t.classList.remove("is-3l");
        }
    }
    /* v8.9.108 (audit B50): the seven-day strip on the adhkar page. It reads the tasbih's own store (apl.sibha.v1),
       which keeps each day's totals, so the strip shows what was actually counted and today is live. A missing or
       damaged record draws an empty week rather than failing: the strip is information, never a gate. */
    function adhkarWeek() {
        var rec = null, out = [], i, d, k;
        try { var raw = window.localStorage.getItem("apl.sibha.v1"); rec = raw ? JSON.parse(raw) : null; } catch (e) { rec = null; }
        if (!rec || typeof rec !== "object") rec = null;
        function tot(o) { var t = 0, x; if (!o || typeof o !== "object") return 0; for (x in o) if (Object.prototype.hasOwnProperty.call(o, x)) { var n = +o[x]; if (isFinite(n) && n > 0) t += Math.floor(n); } return t; }
        var per = (rec && rec.per) || {}, hist = (rec && rec.days) || {}, tk = (rec && typeof rec.day === "string") ? rec.day : "";
        /* v8.9.108 (review 1): the adhkar page counts dhikr in its own store (apl.tasbih.v1) while the sibha screen
           counts in apl.sibha.v1, so a reader who counted here saw an empty week. The strip adds the two stores:
           today's live page counts, and the short per-day totals the page now keeps. */
        var tsHist = {}, tsDay = "", tsCounts = {};
        try {
            var tRaw = window.localStorage.getItem("apl.tasbih.v1"), tRec = tRaw ? JSON.parse(tRaw) : null;
            if (tRec && typeof tRec === "object") {
                tsCounts = (tRec.counts && typeof tRec.counts === "object") ? tRec.counts : {};
                tsHist = (tRec.days && typeof tRec.days === "object") ? tRec.days : {};
                if (typeof tRec.date === "string") {
                    var tp = tRec.date.split("-");
                    if (tp.length === 3) tsDay = tp[0] + "-" + ("0" + tp[1]).slice(-2) + "-" + ("0" + tp[2]).slice(-2);
                }
            }
        } catch (e) { tsHist = {}; tsDay = ""; tsCounts = {}; }
        function pageTotal(k) {
            if (k === tsDay) return tot(tsCounts);   /* today is the live per-dhikr counts */
            var v = +tsHist[k];                       /* a past day is one number */
            return (isFinite(v) && v > 0) ? Math.floor(v) : 0;
        }
        /* v8.9.108 (review 1): the chips are anchored on the city's day (APL.today), the day both stores write.
           Walking from the device date put today's counts on yesterday's chip whenever the two zones differ. */
        var anchor = null;
        try {
            var t = String((window.APL && window.APL.today) ? window.APL.today() : ""), tp = t.split("-");
            if (tp.length === 3 && /^\d{4}$/.test(tp[0])) anchor = Date.UTC(+tp[0], +tp[1] - 1, +tp[2]);
        } catch (e) { anchor = null; }
        if (anchor === null) { var nn = new Date(); anchor = Date.UTC(nn.getFullYear(), nn.getMonth(), nn.getDate()); }
        for (i = 6; i >= 0; i--) {
            var u = new Date(anchor - i * 86400000);
            d = new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), 12, 0, 0);
            k = u.getUTCFullYear() + "-" + ("0" + (u.getUTCMonth() + 1)).slice(-2) + "-" + ("0" + u.getUTCDate()).slice(-2);
            out.push({ date: k, d: d, total: ((rec && k === tk) ? tot(per) : tot(hist[k])) + pageTotal(k), isToday: i === 0 });
        }
        return out;
    }
    function buildAdhkarWeek() {
        var ar = APL.lang === "ar", days = adhkarWeek();
        var WK = ar ? ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
        var wrap = el("div", "adhh-week");
        wrap.setAttribute("dir", ar ? "rtl" : "ltr");
        days.forEach(function (x) {
            var on = x.isToday;
            var c = el("div", "adhh-day" + (on ? " on" : "") + (x.total ? "" : " off"));
            var a1 = el("div", "adhh-dw"); a1.textContent = on ? (ar ? "النهاردة" : TX("Today")) : WK[x.d.getDay()];
            var a2 = el("div", "adhh-dn"); a2.textContent = dg(x.d.getDate());
            var a3 = el("div", "adhh-dt"); a3.textContent = x.total ? dg(x.total) : "—";
            c.appendChild(a1); c.appendChild(a2); c.appendChild(a3);
            c.title = x.date;
            wrap.appendChild(c);
        });
        return wrap;
    }
    function buildAdhkarHome() {
        bodyEl.innerHTML = "";
        tiles = [];
        var ar = APL.lang === "ar";
        titleEl.textContent = ar ? "الأدعية والأذكار" : TX("Du'as & Adhkar");
        subEl.textContent = "";
        bodyEl.appendChild(buildAdhkarWeek());
        var grid = el("div", "adhh-grid");
        var QI = { morning: "sunrise", evening: "moon", afterprayer: "prayerRug", sleep: "zzz", dua: "mushaf" };
        ADH_TABS.forEach(function (tb) {
            adhkarCatTile(grid, tb, adhkarTabName(tb, ar), QI[tb] || "book", ((APL.adhkar && APL.adhkar[tb]) || []).length);
        });
        (APL.adhkarLib || []).forEach(function (c, k) {
            adhkarCatTile(grid, "c" + k, LT(c, 0, 1), ADHH_CAT_ICONS[k] || "book", ((APL.adhkar && APL.adhkar["c" + k]) || []).length);
        });
        /* the strip takes its 76px and the grid scrolls inside what is left, so adding the strip can never cut
           the last row off the screen (the A8 lesson: a banner that eats height pushes a row out of view) */
        var gw = el("div", "adhh-scroll");
        gw.style.cssText = "flex:1 1 auto; min-height:0; overflow-y:auto; overflow-x:hidden; scrollbar-width:none; -ms-overflow-style:none;";
        gw.appendChild(grid);
        bodyEl.appendChild(gw);
        fitAdhkarTiles();
        /* the bundled UI font can land after the first layout; measure again once it is in */
        if (document.fonts && document.fonts.ready && document.fonts.ready.then) document.fonts.ready.then(fitAdhkarTiles);
        hintEl.textContent = ar ? "موافق: فتح القسم في السبحة · رجوع" : TX("OK: open the section in the tasbih · Back");
    }
    function openSibhaFor(tab) {
        var go = function () { if (APL.tasbih) APL.tasbih.open(null, { tab: tab }); };
        if (APL.tasbih) { go(); return; }
        if (!APL.lazyLoad) return;
        APL.lazyLoad("js/tasbih-engine.js", function (ok) {
            if (!ok) { loadFail(); return; }
            APL.lazyLoad("js/tasbih.js", function (ok2) { if (ok2 && APL.tasbih) go(); else loadFail(); });
        });
    }


    /* ---------- v8.7.69: Tasbih, one dhikr at a time from the morning or evening adhkar ---------- */
    var tsIdx = 0;
    function openTasbih() {
        if (!root) buildDom();
        mainReturn = focusIndex;
        var h = new Date().getHours();
        if (adhkarTab !== "afterprayer" && adhkarTab !== "sleep" && adhkarTab !== "dua") adhkarTab = (h >= 4 && h < 15) ? "morning" : "evening";
        /* v8.7.70: come back the same day and it resumes in the list you left, at the dhikr you left (count included) */
        tsIdx = 0;
        if (tsRec.date === adhkarKey() && tsRec.tab && ADH_TABS.indexOf(tsRec.tab) >= 0) {
            adhkarTab = tsRec.tab;
            tsIdx = Math.max(0, Number(tsRec.pos && tsRec.pos[tsRec.tab]) || 0);
        }
        mode = "tasbih";
        focusIndex = 0;
        render();
    }
    /* v8.7.70: big print for the Tasbih screen. The Arabic and English texts start large and step down only as far as needed to fit the window (never below 24px) */
    function tsFit(box) {
        var side = box.querySelector(".ts__side"), ta = box.querySelector(".ts__text"), te = box.querySelector(".ts__en");
        if (!side || !ta) return;
        var limit = Math.max(300, bodyEl.clientHeight - 24), a = 50, e = 34;
        function apply() {
            ta.style.fontSize = a + "px"; ta.style.lineHeight = "1.55";
            if (te) { te.style.fontSize = e + "px"; te.style.lineHeight = "1.4"; }
        }
        apply();
        while ((box.scrollHeight > limit || side.scrollHeight > limit - 40) && a > 24) {
            a -= 2; e = Math.max(22, e - 1.5); apply();
        }
    }
    function tsList() { return (APL.adhkar && APL.adhkar[adhkarTab]) || []; }
    function tsMove(d) {
        var n = tsList().length;
        if (!n) return;
        tsIdx = (tsIdx + d + n) % n;
        if (APL.sound) APL.sound.tick();
        render();
    }
    function tsCount() {
        var list = tsList(), it = list[tsIdx];
        if (!it) return;
        var tgt = it.count || 1;
        var before = getAdhkarRemaining(adhkarTab, tsIdx, tgt);
        if (before <= 0) { tsMove(1); return; }
        var after = decrementAdhkar(adhkarTab, tsIdx, tgt);
        if (APL.sound) APL.sound.tick();
        if (after === 0) {
            if (tsIdx < list.length - 1) { tsIdx++; }
            else if (APL.toast) APL.toast(APL.lang === "ar" ? "تم الانتهاء من الأذكار" : TX("All adhkar completed"), true);
        }
        render();
    }
    function buildTasbih() {
        bodyEl.innerHTML = "";
        tiles = [];
        var ar = APL.lang === "ar";
        var list = tsList(), n = list.length;
        if (tsIdx >= n) tsIdx = 0;
        if (n) { if (tsRec.date !== adhkarKey()) tsRec = { date: adhkarKey(), counts: {}, tab: "", pos: {} }; tsRec.tab = adhkarTab; tsRec.pos[adhkarTab] = tsIdx; tsStore(); }
        var it = list[tsIdx] || { text: "", count: 1 };
        var tgt = it.count || 1;
        var rem = n ? getAdhkarRemaining(adhkarTab, tsIdx, tgt) : 0;
        var doneN = tgt - rem;
        titleEl.textContent = ar ? "السبحة" : TX("Tasbih");
        subEl.textContent = adhkarTabName(adhkarTab, ar) +
            " · " + dg(tsIdx + 1) + " / " + dg(n);
        /* the misbaha (design by Muse): 33 amber beads with a 40 degree gap at the bottom, a teardrop imam bead, a tassel, and the counter and a progress arc in the ring */
        var act = doneN > 0 ? (doneN - 1) % 33 : -1;                 /* one bead per OK press, wrapping around the 33 beads */
        var round = doneN > 0 ? Math.floor((doneN - 1) / 33) + 1 : 0;
        var arc = (tgt > 0 ? doneN / tgt : 0) * 804.3;
        var bi, ang, bx, by, bsv = "";
        for (bi = 0; bi < 33; bi++) {
            ang = (110 + bi * 10) * Math.PI / 180;
            bx = 280 + 185 * Math.cos(ang); by = 245 + 185 * Math.sin(ang);
            bsv += '<circle cx="' + bx.toFixed(1) + '" cy="' + by.toFixed(1) + '" r="14.5" fill="url(#' + (bi === act ? "tsBA" : "tsBG") + ')"' + (bi === act ? ' stroke="#FFD97A" stroke-width="2"' : "") + '/>' +
                '<ellipse cx="' + (bx - 5).toFixed(1) + '" cy="' + (by - 6).toFixed(1) + '" rx="4.5" ry="3" fill="#FFF6DB" opacity="0.8" transform="rotate(-30 ' + (bx - 5).toFixed(1) + ' ' + (by - 6).toFixed(1) + ')"/>';
        }
        var actRing = "";
        if (act >= 0) {
            ang = (110 + act * 10) * Math.PI / 180;
            actRing = '<circle cx="' + (280 + 185 * Math.cos(ang)).toFixed(1) + '" cy="' + (245 + 185 * Math.sin(ang)).toFixed(1) + '" r="18" fill="none" stroke="#E9B949" stroke-width="1.5" opacity="0.6"/>';
        }
        var rg = function (id, a1, a2, a3, a4, a5) {
            return '<radialGradient id="' + id + '" cx="35%" cy="30%" r="78%"><stop offset="0" stop-color="' + a1 + '"/><stop offset=".3" stop-color="' + a2 + '"/><stop offset=".6" stop-color="' + a3 + '"/><stop offset=".85" stop-color="' + a4 + '"/><stop offset="1" stop-color="' + a5 + '"/></radialGradient>';
        };
        var lg = function (id, a1, a2, a3) {
            return '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + a1 + '"/><stop offset=".5" stop-color="' + a2 + '"/><stop offset="1" stop-color="' + a3 + '"/></linearGradient>';
        };
        var svg = '<svg class="ts__svg" viewBox="0 0 560 620" width="361" height="400" direction="ltr"><defs>' +
            rg("tsBG", "#F7D78E", "#DDA14E", "#A96F2E", "#77471C", "#54320F") + rg("tsBA", "#FFE9A8", "#F2C25E", "#C98A2E", "#8A5A1A", "#8A5A1A") +
            lg("tsIm", "#E0A950", "#B07A2E", "#6E4218") + lg("tsTs", "#D9A94F", "#B07F2E", "#8A5E1C") +
            '<radialGradient id="tsGd" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#F6DC8A"/><stop offset=".55" stop-color="#D9A441"/><stop offset="1" stop-color="#9A741E"/></radialGradient></defs>' +
            '<circle cx="280" cy="245" r="128" fill="none" stroke="#2E3138" stroke-width="5"/>' +
            '<circle cx="280" cy="245" r="128" fill="none" stroke="#D9A441" stroke-width="5" stroke-linecap="round" stroke-dasharray="' + arc.toFixed(1) + ' 804.3" transform="rotate(-90 280 245)"/>' +
            '<circle cx="280" cy="245" r="185" fill="none" stroke="#3A2210" stroke-width="4.5"/>' +
            '<path d="M216.7,418.8 Q250,444 280,446" fill="none" stroke="#3A2210" stroke-width="5" stroke-linecap="round"/>' +
            '<path d="M343.3,418.8 Q310,444 280,446" fill="none" stroke="#3A2210" stroke-width="5" stroke-linecap="round"/>' +
            '<path d="M280,505 L280,520" fill="none" stroke="#3A2210" stroke-width="5" stroke-linecap="round"/>' +
            bsv + actRing +
            '<path d="M280,444 C297,460 305,476 297,491 C289,505 271,505 263,491 C255,476 263,460 280,444 Z" fill="url(#tsIm)"/>' +
            '<ellipse cx="272" cy="462" rx="6" ry="10" fill="#F7D78E" opacity="0.55" transform="rotate(-20 272 462)"/>' +
            '<ellipse cx="280" cy="447" rx="11" ry="4.5" fill="url(#tsGd)"/>' +
            '<circle cx="280" cy="518" r="7" fill="url(#tsGd)"/>' +
            '<path d="M273,524 C270,552 266,575 262,596 Q280,606 298,596 C294,575 290,552 287,524 Z" fill="url(#tsTs)"/>' +
            '<path d="M274,526 C273,552 268,574 270,594 M278,526 C277,552 274,574 276,594 M282,526 C281,552 282,574 284,594 M286,526 C285,552 288,574 290,594" fill="none" stroke="#6E4218" stroke-width="1.6" opacity="0.55"/>' +
            '<path d="M264,594 Q280,603 296,594" fill="none" stroke="#E9C46A" stroke-width="1.5" opacity="0.6"/>' +
            '<text x="288" y="288" text-anchor="end" font-family="Roboto, Arial, sans-serif" font-size="96" font-weight="700" fill="#F2C14E">' + dg(doneN) + '</text>' +
            '<text x="296" y="288" text-anchor="start" font-family="Roboto, Arial, sans-serif" font-size="54" font-weight="700" fill="#C9A24B">/ ' + dg(tgt) + '</text>' +
            (tgt > 33 && round > 0 ? '<text x="280" y="345" text-anchor="middle" font-family="Roboto, Arial, sans-serif" font-size="40" font-weight="600" fill="#B9B3A4">' + (ar ? "الدورة " : TX("Round ")) + dg(round) + '</text>' : '') +
            '</svg>';
        var box = el("div", "ts",
            '<div class="ts__ring">' + svg + '</div>' +
            '<div class="ts__side">' + dhikrHtml(adhkarTab, tsIdx, "ts") +
            '<div class="ts__lbl">' + (rem === 0 ? (ar ? "تم" : TX("Done")) : (ar ? "المتبقي " : TX("Remaining ")) + dg(rem)) + '</div></div>');
        bodyEl.appendChild(box);
        hintEl.style.fontSize = "30px";
        tsFit(box);
        tiles.push({ el: box, run: tsCount, hold: function () { openDhikrInfo("tasbih", adhkarTab, tsIdx); } });
        box.addEventListener("click", tsCount);
        hintEl.textContent = ar ? "موافق: عدّ · موافق مطوّلاً: فائدة الذكر · ◄ ► التالي والسابق · رجوع" : TX("OK: count · Hold OK: virtue · ◄ ► next / previous · Back");
    }


    /* ---------- v8.7.69: the dhikr text (Arabic without the narrator; English under it in English mode) and its virtue view ---------- */
    /* v8.9.98: Quranic verses inside a dhikr render in the bundled Quran font (APL Hafs / AmiriQuran),
       so waqf marks (U+06D6..U+06DA) have glyphs; the braces stay outside the span. */
        /* v8.9.98: a digit range like 285-286 sits in RTL text; without an isolate the hyphen
       flips the two numbers on screen. The span forces the range to read left to right. */
    function __bidiNums(t) {
        return String(t || "").replace(/(\d+)\s*[-\u2013]\s*(\d+)/g, function (m, a, b) {
            return '<span dir="ltr" class="adhkar__num">' + a + "-" + b + '</span>';
        });
    }
/* v8.9.98: the repetition label reads properly in both languages: once, twice, n times. */
function __targetLabel(n) {
    var head = APL.t("Target:") + " ";
    if (APL.lang === "ar") {
        return head + (n === 1 ? "مرة واحدة" : (n === 2 ? "مرتان" : (n <= 10 ? dg(n) + " مرات" : dg(n) + " مرة")));
    }
    return head + (n === 1 ? "once" : (n === 2 ? "twice" : dg(n) + " times"));
}
function __quranSpans(t) {
        return String(t || "").replace(/\{([^}]{8,})\}/g, function (m, v) {
            return "{" + '<span class="adhkar__quran">' + v + '</span>' + "}";
        });
    }
    function dhikrHtml(tab, idx, pre) {
        var inf = APL.adhkarInfo ? APL.adhkarInfo.get(tab, idx) : null;
        if (!inf) return "";
        var en = APL.lang !== "ar" && inf.en;
        var len = inf.ar.length + (en ? inf.en.length : 0);
        var sz = len > 520 ? "--xs" : (len > 260 ? "--s" : "");
        return '<div class="' + pre + '__text' + (sz ? " " + pre + "__text" + sz : "") + '">' + __bidiNums(__quranSpans(inf.ar)) + '</div>' + (en ? '<div class="' + pre + '__en' + (sz ? " " + pre + "__en" + sz : "") + '">' + inf.en + '</div>' : "");
    }
    var infoFrom = "tasbih", infoTab = "morning", infoIdx = 0, infoFocus = 0;
    function openDhikrInfo(from, tab, idx) {
        if (!(APL.adhkarInfo)) return;
        infoFrom = from; infoTab = tab; infoIdx = idx; infoFocus = focusIndex;
        mode = "dhikr-info";
        focusIndex = 0;
        render();
    }
    function buildDhikrInfo() {
        bodyEl.innerHTML = "";
        tiles = [];
        var ar = APL.lang === "ar";
        var inf = APL.adhkarInfo.get(infoTab, infoIdx);
        titleEl.textContent = ar ? "فائدة الذكر" : TX("Virtue of this dhikr");
        subEl.textContent = adhkarTabName(infoTab, ar) + " · " + dg(infoIdx + 1);
        var short = inf.ar.length > 110 ? inf.ar.slice(0, 110) + "…" : inf.ar;
        var html = '<div class="di__dhikr">' + short + '</div>';
        if (inf.v) {
            html += '<div class="di__lbl">' + (ar ? "الفائدة" : TX("Virtue")) + '</div><div class="di__txt' + (ar ? "" : " di__txt--en") + '">' + (ar ? inf.v.ar : inf.v.en) + '</div>' +
                '<div class="di__lbl">' + (ar ? "المرجع" : TX("Reference")) + '</div><div class="di__ref">' + (ar ? inf.v.refAr : inf.v.refEn) + '</div>';
        } else {
            html += '<div class="di__txt di__txt--none">' + (ar ? "لا يوجد فضل خاص موثّق لهذا الذكر في مصادر التطبيق." : TX("No specific virtue is recorded for this dhikr.")) + '</div>';
        }
        if (inf.srcAr) {
            html += '<div class="di__lbl">' + (ar ? "المصدر" : TX("Source")) + '</div><div class="di__ref">' + (ar ? inf.srcAr : inf.srcEn) + '</div>';
        }
        var box = el("div", "di", html);
        bodyEl.appendChild(box);
        tiles.push({ el: box, run: function () { dhikrInfoBack(); } });
        box.addEventListener("click", dhikrInfoBack);
        hintEl.textContent = ar ? "رجوع أو موافق للعودة" : TX("Back or OK to return");
    }
    function dhikrInfoBack() {
        mode = infoFrom === "tasbih" ? "tasbih" : "adhkar-home";   /* v8.9.98: Back from a dhikr info returns to the category grid, never the removed reader */
        focusIndex = infoFocus;
        render();
    }

    function buildAdhkar() {
        bodyEl.innerHTML = "";
        tiles = [];
        if (!adhkarTab) {
            var h = new Date().getHours();
            adhkarTab = (h >= 4 && h < 15) ? "morning" : "evening";
        }
        var listData = (APL.adhkar && APL.adhkar[adhkarTab]) || [];
        var total = listData.length;
        var done = 0;
        for (var i = 0; i < total; i++) {
            if (getAdhkarRemaining(adhkarTab, i, listData[i].count) === 0) done++;
        }

        titleEl.textContent = APL.lang === "ar" ? "الأذكار" : TX("Adhkar");
        subEl.textContent = adhkarTabName(adhkarTab, APL.lang === "ar") +
            " · " + dg(done) + " / " + dg(total) + " " + APL.t("Completed");

        var tabs = el("div", "pw-btns adhkar-tabs");
        var arT = APL.lang === "ar";
        var tabLbl = { morning: APL.t("Morning Adhkar"), evening: APL.t("Evening Adhkar"), afterprayer: arT ? "بعد الصلاة" : TX("After Prayer"), sleep: arT ? "النوم" : TX("Sleep"), dua: arT ? "أدعية" : "Du'as" };
        var tabIco = { morning: "sun", evening: "moon", afterprayer: "prayerRug", sleep: "moon", dua: "handsDua" };
        var tabBtns = [];
        ADH_TABS.forEach(function (tb, ti) {
            tabBtns.push(pwBtn(tabLbl[tb] + " (" + dg(((APL.adhkar && APL.adhkar[tb]) || []).length) + ")", tabIco[tb], adhkarTab === tb, false, function () {
                if (adhkarTab !== tb) {
                    adhkarTab = tb;
                    focusIndex = ti;
                    render();
                }
            }));
        });
        var catLbl = isCatTab(adhkarTab) ? adhkarTabName(adhkarTab, arT) : (arT ? "أذكار حسب الحال" : TX("Azkar by occasion"));
        var catBtn = pwBtn(catLbl, "book", isCatTab(adhkarTab), false, function () {
            mode = "adhkar-cats";
            focusIndex = isCatTab(adhkarTab) ? Number(adhkarTab.slice(1)) : 0;
            render();
        });
        tabBtns.push(catBtn);
        var resetBtn = pwBtn(APL.t("Reset Counter"), "refresh", false, false, function () {
            resetAdhkar(adhkarTab);
            if (APL.toast) APL.toast(APL.t("Counter reset"), true);
            render();
        });
        tabBtns.forEach(function (tbn) { tabs.appendChild(tbn); });
        tabs.appendChild(resetBtn);
        bodyEl.appendChild(tabs);

        var list = el("div", "aplx-list adhkar-list");
        /* v8.9.98: two adhkar whose opening text is identical must still be tellable apart in a one-line row */
        var __adhkarPfx = {};
        listData.forEach(function (it) { var k = String(it.text || "").slice(0, 60); __adhkarPfx[k] = (__adhkarPfx[k] || 0) + 1; });
        listData.forEach(function (item, idx) {
            var target = item.count || 1;
            var rem = getAdhkarRemaining(adhkarTab, idx, target);
            var isDone = rem === 0;

            var chipHtml = "";
            if (isDone) {
                chipHtml = '<span class="adhkar__chip-done">✓</span>';
            } else {
                chipHtml = '<span class="adhkar__chip-num">' + dg(rem) + '</span>' +
                    (target > 1 ? '<span class="adhkar__chip-target">/' + dg(target) + '</span>' : '');
            }

            var metaHtml = "";
            if (__adhkarPfx[String(item.text || "").slice(0, 60)] > 1) {
                metaHtml += '<span class="adhkar__meta-ref">#' + dg(idx + 1) + '</span>';
            }
            if (target > 1) {
                metaHtml += '<span class="adhkar__meta-rep">' + __targetLabel(target) + '</span>';
            }
            if (isDone) {
                metaHtml += '<span class="aplx-badge aplx-badge--on">' + APL.t("Completed") + '</span>';
            }

/* v8.9.98: when this dhikr is said, from the Hisn al-Muslim chapter heading or the
   entry's own text. Smaller than the translation line, and never inside the dhikr body. */
var catIx = /^c\d+$/.test(String(adhkarTab)) ? Number(String(adhkarTab).slice(1)) : -1;
var whenPair = item.wa ? [item.wa, item.we || ""] : ((catIx >= 0 && APL.adhkarWhen && APL.adhkarWhen[catIx]) ? APL.adhkarWhen[catIx] : null);
var whenTxt = whenPair ? (APL.lang === "ar" ? whenPair[0] : (whenPair[1] || whenPair[0])) : "";
var whenHtml = whenTxt ? '<div class="adhkar__when">' + whenTxt + '</div>' : "";
            var capTxt = APL.lang === "ar" ? item.c : item.ce;
            if (capTxt) list.appendChild(el("div", "adhkar__cap", capTxt));
            var row = el("div", "aplx-row adhkar-row" + (isDone ? " is-done" : ""),
                '<div class="adhkar__chip' + (isDone ? " is-done" : "") + '">' + chipHtml + '</div>' +
                '<div class="aplx-row__main adhkar__main">' +
                    dhikrHtml(adhkarTab, idx, "adhkar") +
                    whenHtml +
                    (metaHtml ? '<div class="adhkar__meta">' + metaHtml + '</div>' : '') +
                '</div>'
            );

            (function (index, tgt, rowEl) {
                var run = function () {
                    var before = getAdhkarRemaining(adhkarTab, index, tgt);
                    var after = decrementAdhkar(adhkarTab, index, tgt);
                    if (APL.sound) APL.sound.tick();
                    /* v8.1.0: when this dhikr reaches its count, focus moves to the next one still open */
                    if (before === 1 && after === 0) {
                        var nxt = -1, n = listData.length, j;
                        for (j = index + 1; j < n && nxt < 0; j++) {
                            if (getAdhkarRemaining(adhkarTab, j, listData[j].count || 1) > 0) nxt = j;
                        }
                        for (j = 0; j < index && nxt < 0; j++) {
                            if (getAdhkarRemaining(adhkarTab, j, listData[j].count || 1) > 0) nxt = j;
                        }
                        if (nxt >= 0) focusIndex = NT + nxt;
                        else if (APL.toast) APL.toast(APL.t("Completed"), true);
                    }
                    render();
                };
                rowEl.addEventListener("click", run);
                tiles.push({ el: rowEl, run: run, hold: function () { openDhikrInfo("adhkar", adhkarTab, index); } });
            })(idx, target, row);

            list.appendChild(row);
        });

        bodyEl.appendChild(list);
        hintEl.textContent = APL.t("OK: count dhikr") + " · " + (APL.lang === "ar" ? "موافق مطوّلاً: فائدة الذكر" : TX("Hold OK: virtue")) + " · " + (APL.lang === "ar" ? "◄ ► تبديل القائمة" : TX("◄ / ► switch list")) + " · " + APL.t("Back to return");
    }

    /* v8.7.90: the whole adhkar library, by category */
    function buildAdhkarCats() {
        bodyEl.innerHTML = "";
        tiles = [];
        var ar = APL.lang === "ar", cats = APL.adhkarLib || [], list = el("div", "aplx-list adhkar-list");
        titleEl.textContent = ar ? "الأذكار" : TX("Adhkar");
        subEl.textContent = ar ? "أذكار حسب الحال" : TX("Azkar by occasion");
        cats.forEach(function (c, k) {
            var n = ((APL.adhkar && APL.adhkar["c" + k]) || []).length;
            var row = el("div", "aplx-row adhkar-row adhkar-catrow",
                '<div class="aplx-row__main adhkar__main"><div class="adhkar__text adhkar__catname">' + LT(c, 0, 1) + '</div></div>' +
                '<div class="adhkar__chip"><span class="adhkar__chip-num">' + dg(n) + '</span></div>');
            var run = function () {
                adhkarTab = "c" + k;
                if (APL.sound) APL.sound.tick();
                openSibhaFor("c" + k);   /* v8.9.98: every category opens the tasbih window, never the old reader */
            };
            row.addEventListener("click", run);
            tiles.push({ el: row, run: run });
            list.appendChild(row);
        });
        bodyEl.appendChild(list);
        hintEl.textContent = ar ? "موافق: فتح الفئة · رجوع" : TX("OK: open category · Back");
    }

    /* ---------- Hekam & Mawaez - Kalem Tayeb (v8.5.0) ---------- */
    /* v8.7.69: English names for the wisdom sections (the texts inside are the Arabic library as it is); Arabic keeps the original names */
    var HEKAM_EN = {
        "فوائد من كتب ابن ابى الدنيا": "Benefits from the books of Ibn Abi al-Dunya",
        "درر من أقوال العلماء والدعاة المعاصرين": "Gems from the sayings of contemporary scholars and preachers",
        "الزهد والرقائق": "Asceticism and heart-softening reminders",
        "حكم ومواعظ وأقوال مأثورة": "Wisdom, sermons and well-known sayings",
        "الآداب والفضائل": "Manners and virtues",
        "حياة السلف بين القول والعمل": "The lives of the early generations: words and deeds",
        "التربية والتزكية": "Education and self-purification",
        "تحصيل أسباب السعادة والنجاح": "Ways to happiness and success",
        "فوائد من كتب ابن القيم": "Benefits from the books of Ibn al-Qayyim",
        "مختصر صفة الصفوة": "Summary of Safwat al-Safwa",
        "فوائد منتقاة من كتب متنوعة": "Selected benefits from various books",
        "السمو وعلو الهمة": "Lofty aims and high ambition",
        "فوائد من كتب ابن رجب الحنبلى": "Benefits from the books of Ibn Rajab al-Hanbali",
        "فوائد متنوعة من أقوال العلماء": "Various benefits from the sayings of scholars",
        "درر من أقوال أئمة السلف": "Gems from the sayings of the early imams",
        "فوائد من كتب ابن الجوزى": "Benefits from the books of Ibn al-Jawzi",
        "الزواجر عن اقتراف الكبائر": "Al-Zawajir: warnings against committing major sins",
        "فوائد من كتب ابن تيمية": "Benefits from the books of Ibn Taymiyyah",
        "فوائد من كتب ابن عثيمين": "Benefits from the books of Ibn Uthaymeen",
        "من أقوال العلماء في العلم": "Sayings of the scholars on knowledge",
        "تعظيم قدر الصلاة - محمد بن نصر المروزي": "Honouring the status of prayer - Muhammad ibn Nasr al-Marwazi",
        "ترتيب أحداث السيرة النبوية": "The order of the events of the Prophet's biography",
        "فوائد من سير اعلام النبلاء": "Benefits from Siyar A'lam al-Nubala",
        "فوائد من كتاب سير السلف للأصبهانى": "Benefits from Siyar al-Salaf by al-Asbahani",
        "فوائد من كتب الامام الغزالى": "Benefits from the books of Imam al-Ghazali",
        "فوائد ومقالات من جامع بيان العلم وفضله لابن عبد البر": "Benefits and articles from Jami' Bayan al-Ilm wa Fadlih by Ibn Abd al-Barr",
        "تهذيب الأخلاق وتطهير الأعراق - لابن مسكويه": "Tahdhib al-Akhlaq by Ibn Miskawayh",
        "فوائد من كتب إبراهيم بن عمر السكران": "Benefits from the books of Ibrahim ibn Umar al-Sakran",
        "فوائد من كتب الشيخ محمد إسماعيل المقدم": "Benefits from the books of Sheikh Muhammad Ismail al-Muqaddam",
        "من أقوال الإمام ابن حزم": "From the sayings of Imam Ibn Hazm",
        "فوائد من كتب الألباني": "Benefits from the books of al-Albani",
        "فوائد مختارة من كتاب \"المُصنف\" لابن أبي شيبة .": "Selected benefits from al-Musannaf by Ibn Abi Shaybah",
        "إمتاع الشيوخ بالملح والنوادر من معجمي الذهبي المختص بالمحدثين والشيوخ": "Imta' al-Shuyukh: wit and anecdotes from al-Dhahabi's two Mu'jams",
        "فوائد من كتاب الأمثال": "Benefits from the book of proverbs",
        "فوائد من كتب ابن حبان": "Benefits from the books of Ibn Hibban",
        "فوائد من كتاب الهشاشة النفسية": "Benefits from the book Psychological Fragility",
        "فوائد من كتاب لماذا تشكو النساء ولا يستمع الرجال": "Benefits from the book Why Women Complain and Men Do Not Listen",
        "فوائد من كتاب الخطب المنبرية": "Benefits from the book of pulpit sermons",
        "فوائد من كتاب معجم النواهي اللفظية": "Benefits from the book Mu'jam of verbal prohibitions",
        "فوائد من كتاب محاور الذكاء": "Benefits from the book Axes of Intelligence",
        "53 فائدة من كتاب \" 1000 طريقة للصبر \"": "53 benefits from the book 1000 Ways to Patience",
        "فوائد منتقاة من شرح «كتاب التوحيد» لفضيلة الشيخ : خالد بن إبراهيم الفليج": "Selected benefits from the explanation of Kitab al-Tawhid by Sheikh Khalid ibn Ibrahim al-Fulayj",
        "فوائد من كتاب الاستدراك على معجم المناهي اللفظية": "Benefits from the book al-Istidrak on the Mu'jam of verbal prohibitions",
        "١٣١ فائدة من كتاب \" نعم أستطيع \"": "131 benefits from the book Yes, I Can",
        "فوائد من كتاب \" حفز نفسك \"": "Benefits from the book Motivate Yourself",
        "فوائد من كتاب هجر السنة": "Benefits from the book Abandoning the Sunnah",
        "فَوَائِد من كتاب الغرباء للآجري": "Benefits from the book al-Ghuraba by al-Ajurri",
        "فوائد من كتاب \" طبقات الحنابلة ج 1 \"": "Benefits from the book Tabaqat al-Hanabilah, part 1",
        "‏أدركنا الناس للشيخ عبدالكريم الخضير حفظه الله": "Adraknan-Nas by Sheikh Abdulkarim al-Khudair",
        "فوائد من من كتاب التراتيب الإدارية": "Benefits from the book al-Taratib al-Idariyyah",
        "مختارات من كتاب الأدب من المصنف لأبي بكر بن أبي شيبة": "Selections from the Book of Manners in al-Musannaf by Abu Bakr ibn Abi Shaybah",
        "فوائد من كتاب دُرَرُ الحِكَمِ لأبي منصور الثعالبي عبد الملك بن محمد بن إسماعيل": "Benefits from Durar al-Hikam by Abu Mansur al-Tha'alibi",
        "من أسباب حسن الخاتمة قِصر الأمل والتَّفكُّر في حقارة الدنيا": "One cause of a good ending: a short hope and reflecting on how small this world is"
    };
    function secName(sec) { return APL.lang === "ar" ? sec.name : (HEKAM_EN.hasOwnProperty(sec.name) ? HEKAM_EN[sec.name] : sec.name); }
    APL.hekamSecName = secName;   /* js/hikam.js shows it as the source line of a wisdom that has no reference of its own */
    var hekamSectionsData = null, hekamSecCache = {}, hekamCurSec = null, hekamPage = 0;
    var hekamReturn = 0, hekamRandomList = null, hekamRandomCur = null;
    /* v8.6.5: at most 3 opened sections stay in memory (a section file is up to 1.8 MB of JSON); the oldest one is dropped */
    var hekamSecOrder = [];
    function hekamCacheSet(id, d) {
        var i = hekamSecOrder.indexOf(id);
        if (i !== -1) hekamSecOrder.splice(i, 1);
        hekamSecOrder.push(id);
        hekamSecCache[id] = d;
        while (hekamSecOrder.length > 3) { delete hekamSecCache[hekamSecOrder.shift()]; }
    }
    function hekamCacheClear() { hekamSecCache = {}; hekamSecOrder = []; hekamCurSec = null; hekamRandomList = null; hekamRandomCur = null; hekamSectionsData = null; }

    function loadHekamJSON(path, cb) {
        if (APL.fetchJSON) {
            APL.fetchJSON(path, 10000).then(function (d) { cb(null, d); }, function () {
                var r = new XMLHttpRequest();
                r.open("GET", path, true);
                r.onload = function () {
                    try { cb(null, JSON.parse(r.responseText)); } catch (err) { cb(err); }
                };
                r.onerror = function () { cb(new Error("XHR failed")); };
                r.send();
            });
        } else {
            var r = new XMLHttpRequest();
            r.open("GET", path, true);
            r.onload = function () {
                try { cb(null, JSON.parse(r.responseText)); } catch (err) { cb(err); }
            };
            r.onerror = function () { cb(new Error("XHR failed")); };
            r.send();
        }
    }

    var HK_BAR_AT = 7;   /* 5 columns x 4 rows: index 7 is row 2, column 3 - the true center cell of the grid */
    /* v8.9.143: the random button's cell is HK_BAR_AT, or the last cell when the list is shorter than that. With fewer
       than 8 groups the button was never inserted at all, so bar stayed null and the scroll line below threw. */
    function hkBarAt(n) { return Math.max(0, Math.min(HK_BAR_AT, n - 1)); }
    var hkWantBarFocus = false;   /* openHekam asks for the focus to start on the button; the next real build puts it there */
    function openHekam() {
        if (!root) buildDom();
        mainReturn = focusIndex;
        mode = "hikam-home";
        /* the remote starts ON the random button, without pressing it - at the cell the list can hold */
        focusIndex = hkBarAt(APL.hikam ? APL.hikam.groups.length : HK_BAR_AT + 1);
        hkWantBarFocus = true;    /* and if the module is still loading, the build below puts it there */
        render();
    }
    /* Wisdom & Sermons: section squares like the adhkar page; OK opens the section on its first wisdom in the reading window
       (js/hikam.js). The last square opens the full library list (the older reader) so nothing in the library is lost. */
    function openHikamFor(gi) {
        var go = function () { if (APL.hikam) APL.hikam.open(gi); };
        if (APL.hikam) { go(); return; }
        if (!APL.lazyLoad) { loadFail(); return; }   /* v8.9.143: a dead tap is worse than a message */
        APL.lazyLoad("js/hikam.js", function (ok) { if (ok && APL.hikam) go(); else loadFail(); });
    }
    /* رياض الصالحين: the Wisdom page's own home grid, then its reading window (js/riyad.js). */
    function openRiyad() {
        if (!root) buildDom();
        mainReturn = focusIndex;
        mode = "riyad-home";
        focusIndex = 0;
        render();
    }
    function openRiyadDoor(di) {
        if (!APL.riyad) return;
        APL.riyad.openDoor(di);
    }
    function buildRiyadHome() {
        bodyEl.innerHTML = "";
        tiles = [];
        var ar = APL.lang === "ar";
        titleEl.textContent = ar ? "رياض الصالحين" : TX("Riyad as-Salihin");
        subEl.textContent = "";
        hintEl.textContent = ar ? "موافق: فتح الباب · رجوع" : TX("OK: open a door · Back");
        hintEl.style.cssText = "font-size:26px;opacity:.95;color:#f0dcae;letter-spacing:.2px";
        if (!APL.riyad) {
            bodyEl.appendChild(el("div", "aplx-row", '<div class="aplx-row__main"><span class="aplx-row__label">' + L("جارٍ التحميل…", "Loading…") + '</span></div>'));
            if (APL.lazyLoad) APL.lazyLoad("js/riyad.js", function (ok) { if (ok && APL.riyad && mode === "riyad-home") render(); else if (!ok) loadFail(); });
            return;
        }
        /* the tiles must go through render() so the remote's focus lands on the first door */
        if (!APL.riyad.ready()) {
            bodyEl.appendChild(el("div", "aplx-row", '<div class="aplx-row__main"><span class="aplx-row__label">' + L("جارٍ التحميل…", "Loading…") + '</span></div>'));
            APL.riyad.load(function (ok) {
                if (mode !== "riyad-home") return;
                if (!ok) { loadFail(); return; }
                render();
            });
            return;
        }
        paintRiyadGrid();
    }
    /* the doors, in the Wisdom home's tiles: same grid, same glass, same focus, icon + name + how many hadiths */
    function paintRiyadGrid() {
        bodyEl.innerHTML = "";
        tiles = [];
        var ar = APL.lang === "ar";
        var gw = el("div", "adhh-scroll"), grid = el("div", "adhh-grid adhh-grid--hk");
        APL.riyad.doors().forEach(function (d) {
            var n = APL.riyad.count(d.id);
            var t = el("div", "adhh-tile",
                '<div class="adhh-ico">' + APL.riyad.icon(d.id) + '</div>' +
                '<div class="adhh-name' + (String(APL.riyad.name(d) || "").length > 26 ? " is-long" : "") + '">' + rydEsc(APL.riyad.name(d)) + '</div>' +
                '<div class="adhh-n">' + (n ? dg(n) + L(" حديثًا", " hadiths") : L("لا أحاديث بعد", "no hadiths yet")) + '</div>');
            var run = function () { openRiyadDoor(d.id); };
            t.addEventListener("click", run);
            tiles.push({ el: t, run: run });
            grid.appendChild(t);
        });
        gw.style.cssText = "flex:1 1 auto; min-height:0; overflow-y:auto; overflow-x:hidden; scrollbar-width:none; -ms-overflow-style:none;";
        gw.appendChild(grid);
        bodyEl.appendChild(gw);
        fitAdhkarTiles();
        if (document.fonts && document.fonts.ready && document.fonts.ready.then) document.fonts.ready.then(fitAdhkarTiles);
    }
    function rydEsc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
    function buildHikamHome() {
        bodyEl.innerHTML = "";
        tiles = [];
        var ar = APL.lang === "ar";
        titleEl.textContent = ar ? "حكم ومواعظ" : TX("Wisdom & Sermons");
        subEl.textContent = "";
        hintEl.textContent = ar ? "موافق: فتح القسم أو حكمة عشوائية · رجوع" : TX("OK: open a section or a random wisdom · Back");
        hintEl.style.cssText = "font-size:26px;opacity:.95;color:#f0dcae;letter-spacing:.2px";
        if (!APL.hikam) {
            var ldRow = el("div", "aplx-row", '<div class="aplx-row__main"><span class="aplx-row__label">' + L("جارٍ التحميل…", "Loading…") + '</span></div>');
            bodyEl.appendChild(ldRow);
            /* v8.9.143: a module that never arrives used to leave "Loading…" on the page for good */
            var ldBad = function () {
                var lbl = ldRow.querySelector ? ldRow.querySelector(".aplx-row__label") : null;
                if (lbl) lbl.textContent = L("تعذّر التحميل", "Could not load"); else ldRow.textContent = L("تعذّر التحميل", "Could not load");
                loadFail();
            };
            if (APL.lazyLoad) APL.lazyLoad("js/hikam.js", function (ok) {
                if (!(ok && APL.hikam)) { ldBad(); return; }
                if (mode !== "hikam-home") return;
                /* v8.9.143: render() takes the focus at its own start, so it has to be right before the call */
                if (hkWantBarFocus) { focusIndex = hkBarAt(APL.hikam.groups.length); hkWantBarFocus = false; }
                render();
            });
            else ldBad();
            return;
        }
        /* v8.9.110: every section of the library on this one page, no "see all" step. The grid scrolls with the remote;
           19 sections + the random-wisdom button = 20 tiles = 5 columns x 4 rows with no empty cells. The button
           sits in the center cell (row 2, column 3) and is where the focus lands when the page opens (focus only, OK starts it). */
        var cntEls = [], gw = el("div", "adhh-scroll"), grid = el("div", "adhh-grid adhh-grid--hk"), bar = null;
        var barAt = hkBarAt(APL.hikam.groups.length);   /* v8.9.143: the button is in the grid for any list length */
        APL.hikam.groups.forEach(function (g, gi) {
            var t = el("div", "adhh-tile",
                '<div class="adhh-ico">' + APL.icon(g.icon, 56, 1.5) + '</div>' +
                '<div class="adhh-name">' + (ar ? g.ar : TX(g.en)) + '</div><div class="adhh-n"></div>');
            cntEls.push(t.querySelector(".adhh-n"));
            var run = function () { openHikamFor(gi); };
            t.addEventListener("click", run);
            if (gi === barAt) {
                bar = el("div", "adhh-tile adhh-tile--rnd",
                    '<div class="adhh-ico">' + APL.icon("bookStar", 60, 1.5) + '</div>' +
                    '<div class="adhh-name">' + L("حكمة عشوائية", "Random wisdom") + '</div>');
                var runR = function () { openHikamFor(-1); };
                bar.addEventListener("click", runR);
                tiles.push({ el: bar, run: runR });
                grid.appendChild(bar);
            }
            tiles.push({ el: t, run: run });
            grid.appendChild(t);
        });
        /* v8.9.143: the focus openHekam asked for lands on the button's real cell, and never outside the tiles */
        if (hkWantBarFocus) { focusIndex = barAt; hkWantBarFocus = false; }
        if (focusIndex > tiles.length - 1) focusIndex = Math.max(0, tiles.length - 1);
        if (APL.hikam.counts) APL.hikam.counts(function (c) {
            if (mode !== "hikam-home") return;
            for (var i = 0; i < cntEls.length && i < c.length; i++) if (c[i] > 0) cntEls[i].textContent = dg(c[i]) + L(" نص", " texts");
        });
        gw.style.cssText = "flex:1 1 auto; min-height:0; overflow-y:auto; overflow-x:hidden; scrollbar-width:none; -ms-overflow-style:none;";
        gw.appendChild(grid);
        bodyEl.appendChild(gw);
        /* the tiles array is in page order, so the bar's place in it is HK_BAR_AT; start the page with the bar in the middle of the view */
        if (bar) gw.scrollTop = Math.max(0, bar.offsetTop - Math.round((gw.clientHeight - bar.offsetHeight) / 2));   /* v8.9.143: an empty list has no button to centre */
        fitAdhkarTiles();
        if (document.fonts && document.fonts.ready && document.fonts.ready.then) document.fonts.ready.then(fitAdhkarTiles);
    }

    function buildHekamSections() {
        bodyEl.innerHTML = "";
        tiles = [];
        titleEl.textContent = HK("حكم ومواعظ الكلم الطيب");
        subEl.textContent = HK("موسوعة الحكم والمواعظ والفوائد والأقوال المأثورة · أوفلاين بالكامل (٣٥ ألف مادة عبر ٥٣ قسماً)");

        var topBar = el("div", "pw-btns");
        var rndBtn = pwBtn(HK("حكمة اليوم العشوائية"), "bookStar", false, false, function () {
            mode = "hekam-random";
            focusIndex = 0;
            render();
        });
        topBar.appendChild(rndBtn);
        bodyEl.appendChild(topBar);

        if (!hekamSectionsData) {
            var loadingEl = el("div", "aplx-row", '<div class="aplx-row__main"><span class="aplx-row__label">' + L("جارٍ قراءة قائمة الأقسام من الحزمة…", "Reading the section list from the package…") + '</span></div>');
            bodyEl.appendChild(loadingEl);
            loadHekamJSON("data/hekam/sections.json", function (e, d) {
                if (!e && d && d.length) {
                    hekamSectionsData = d;
                    if (mode === "hekam") render();
                } else { loadingEl.textContent = L("\u062A\u0639\u0630\u0651\u0631 \u062A\u062D\u0645\u064A\u0644 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A. \u0627\u0631\u062C\u0639 \u0648\u062D\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649", "Couldn't load the data. Go back and try again"); }
            });
            hintEl.textContent = HK("رجوع للقائمة الرئيسية");
            return;
        }

        var list = el("div", "aplx-list");
        hekamSectionsData.forEach(function (sec, idx) {
            var row = el("div", "aplx-row",
                '<div class="aplx-row__main">' +
                    '<span class="aplx-row__label">' + secName(sec) + '</span>' +
                    '<span class="aplx-row__sub num">' + dg(sec.count) + " " + HK("مادة وفائدة") + " · " + dg(sec.subs) + " " + HK("باب") + '</span>' +
                '</div>' +
                '<span class="aplx-badge aplx-badge--on num">‹</span>');
            var run = function () {
                hekamCurSec = sec;
                hekamPage = 0;
                hekamReturn = idx + 1; // offset by topBar rndBtn
                mode = "hekam-items";
                focusIndex = 0;
                render();
            };
            row.addEventListener("click", run);
            tiles.push({ el: row, run: run });
            list.appendChild(row);
        });

        bodyEl.appendChild(list);
        hintEl.textContent = HK("OK لفتح القسم وقراءة الحكم · حكمة عشوائية · رجوع للصلاة والقرآن");
    }

    function buildHekamItems() {
        bodyEl.innerHTML = "";
        tiles = [];
        if (!hekamCurSec) { mode = "hekam"; render(); return; }

        var sid = hekamCurSec.id;
        var cached = hekamSecCache[sid];

        titleEl.textContent = secName(hekamCurSec);

        var navRow = el("div", "pw-btns");
        var backBtn = pwBtn(HK("◄ رجوع للأقسام"), "back", false, false, function () {
            mode = "hekam";
            focusIndex = hekamReturn;
            render();
        });
        navRow.appendChild(backBtn);

        if (!cached) {
            subEl.textContent = HK("جارٍ تحميل المواد والفوائد أوفلاين…");
            bodyEl.appendChild(navRow);
            var loadingEl = el("div", "aplx-row", '<div class="aplx-row__main"><span class="aplx-row__label">' + L("جارٍ قراءة الملف ", "Reading the file ") + 'data/hekam/' + hekamCurSec.file + '…</span></div>');
            bodyEl.appendChild(loadingEl);
            loadHekamJSON("data/hekam/" + hekamCurSec.file, function (e, d) {
                if (!e && d && d.items) {
                    hekamCacheSet(sid, d);
                    if (mode === "hekam-items") render();
                } else { loadingEl.textContent = L("\u062A\u0639\u0630\u0651\u0631 \u062A\u062D\u0645\u064A\u0644 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A. \u0627\u0631\u062C\u0639 \u0648\u062D\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649", "Couldn't load the data. Go back and try again"); }
            });
            hintEl.textContent = HK("رجوع لقائمة الأقسام");
            return;
        }

        var items = cached.items || [];
        var total = items.length;
        var pageSize = 20;
        var totalPages = Math.ceil(total / pageSize) || 1;
        var start = hekamPage * pageSize;
        var pageItems = items.slice(start, start + pageSize);

        subEl.textContent = secName(hekamCurSec) + " · " + dg(total) + " " + (APL.lang === "ar" ? "مادة · صفحة" : TX("items · page")) + " " + dg(hekamPage + 1) + (APL.lang === "ar" ? " من " : " of ") + dg(totalPages);

        if (hekamPage > 0) {
            var prevBtn = pwBtn(HK("السابقة ►"), "prev", false, false, function () {
                hekamPage--;
                focusIndex = 1;
                render();
            });
            navRow.appendChild(prevBtn);
        }
        if (start + pageSize < total) {
            var nextBtn = pwBtn((APL.lang === "ar" ? "◄ المزيد (" : TX("More ► (")) + dg(total - start - pageSize) + ")", "next", false, false, function () {
                hekamPage++;
                focusIndex = 1;
                render();
            });
            navRow.appendChild(nextBtn);
        }
        bodyEl.appendChild(navRow);

        var list = el("div", "aplx-list");
        pageItems.forEach(function (it) {
            var badgeText = it.ref || it.title || secName(hekamCurSec);
            var row = el("div", "aplx-row hekam-row",
                '<div class="hekam__head">' +
                    '<span class="hekam__badge">' + badgeText + '</span>' +
                '</div>' +
                '<div class="hekam__text">' + it.text + '</div>');
            var run = function () {
                if (APL.toast) APL.toast(badgeText, true);
            };
            row.addEventListener("click", run);
            tiles.push({ el: row, run: run });
            list.appendChild(row);
        });

        bodyEl.appendChild(list);
        hintEl.textContent = HK("▲▼ للتمرير · ◄ المزيد للصفحة التالية · رجوع للأقسام");
    }

    function buildHekamRandom() {
        bodyEl.innerHTML = "";
        tiles = [];
        titleEl.textContent = HK("حكمة اليوم · الكلم الطيب");
        subEl.textContent = HK("مقتطفات مختارة من أقوال أئمة السلف وحكم العلماء والمواعظ");

        var navRow = el("div", "pw-btns");
        var rndBtn = pwBtn(HK("حكمة أخرى"), "refresh", false, false, function () {
            if (hekamRandomList && hekamRandomList.length) {
                var rIdx = Math.floor(Math.random() * hekamRandomList.length);
                hekamRandomCur = hekamRandomList[rIdx];
                focusIndex = 0;
                render();
                if (APL.sound) APL.sound.tick();
            }
        });
        navRow.appendChild(rndBtn);
        var secBtn = pwBtn(HK("تصفح كل الأقسام"), "book", false, false, function () {
            mode = "hekam";
            focusIndex = 0;
            render();
        });
        navRow.appendChild(secBtn);
        bodyEl.appendChild(navRow);

        if (!hekamRandomList) {
            var loadingEl = el("div", "aplx-row", '<div class="aplx-row__main"><span class="aplx-row__label">' + L("جارٍ تحميل المقتطفات…", "Loading the excerpts…") + '</span></div>');
            bodyEl.appendChild(loadingEl);
            loadHekamJSON("data/hekam/excerpts.json", function (e, d) {
                if (!e && d && d.length) {
                    hekamRandomList = d;
                    var rIdx = Math.floor(Math.random() * d.length);
                    hekamRandomCur = d[rIdx];
                    if (mode === "hekam-random") render();
                } else { loadingEl.textContent = L("\u062A\u0639\u0630\u0651\u0631 \u062A\u062D\u0645\u064A\u0644 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A. \u0627\u0631\u062C\u0639 \u0648\u062D\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649", "Couldn't load the data. Go back and try again"); }
            });
            hintEl.textContent = HK("رجوع للصلاة والقرآن");
            return;
        }

        var it = hekamRandomCur || hekamRandomList[0];
        var card = el("div", "hekam-featured-card",
            '<div class="hekam-featured__text">' + it.text + '</div>' +
            '<div class="hekam-featured__ref">' +
                '<span>' + (it.ref || HK("الكلم الطيب")) + '</span>' +
                '<span style="opacity:0.75; font-size:16px;">' + (it.sec || "") + '</span>' +
            '</div>');
        bodyEl.appendChild(card);
        hintEl.textContent = HK("OK لتغيير الحكمة · لتصفح الأقسام الـ ٥٣ · رجوع للخروج");
    }

    /* what the big figure of a card says: the days left, or a word */
    function occasionValue(st) {
        if (st.kind === "soon") return { num: st.days, unit: APL.t("days") };
        if (st.kind === "today") return { word: APL.t("Today"), now: true };
        if (st.kind === "tonight") return { word: APL.t("Tonight"), now: true };
        return { num: st.left, unit: APL.t("days left"), now: true };           // under way: days to its end
    }
    function occasionNote(st) {
        if (st.kind === "now" && st.dayNo) {
            if (st.ev.key === "ramadan" || st.ev.key === "last10") return APL.t("Day {d} of Ramadan", { d: dg(st.dayNo) });
            if (st.ev.key === "first10") return APL.t("Day {d} of Dhul-Hijjah", { d: dg(st.dayNo) });
        }
        return (st.exact ? "" : "≈ ") + dg(st.dateText);
    }
    function occasionCard(st) {
        var v = occasionValue(st);
        var c = el("div", "aplx-card evt" + (v.now ? " is-now" : ""),
            '<div class="evt__name">' + st.name + "</div>" +
            '<div class="evt__val">' +
                (v.num !== undefined ? '<span class="evt__num num">' + dg(v.num) + "</span>" : '<span class="evt__word">' + v.word + "</span>") +
                (v.unit ? '<span class="evt__unit">' + v.unit + "</span>" : "") +
            "</div>" +
            '<div class="evt__date">' + occasionNote(st) + "</div>" +
            (st.fadl && APL.lang === "ar" ? '<div class="evt__fadl">' + st.fadl + "</div>" : ""));
        c.addEventListener("click", openOccasions);
        tiles.push({ el: c, run: openOccasions });
        return c;
    }
    /* Ramadan, the last ten nights, Eid al-Fitr and Eid al-Adha, the nearest first. Four cards, so that they
       sit exactly above the four columns of buttons: the remote's arrows (js/navigation.js looks at the
       geometry) then go left, right, up and down without jumping from one row to another. */
    function occasionsStrip() {
        var row = el("div", "aplx-cards evt-strip");
        var o = null;
        try { o = APL.islamic ? APL.islamic.occasions() : null; } catch (e) { o = null; }
        if (!o) return row;
        /* v7.0.9: the four occasions that come first from today, nearest first (before: always the same four, Ramadan,
           the last ten nights and the two Eids, wherever they were in the year). The Monday/Thursday fast and the
           White Days repeat all the time, so they stay in the full list only. */
        /* The 3rd and 4th slots are the inheritance and zakat calculators: the 2 nearest occasions + the two calculator cards.
           The 4th occasion stays in the full list (OK on any card) and on the home widget. Future new buttons go in this slot. */
        o.all.filter(function (st) { return st.ev && st.ev.key !== "white" && st.ev.key !== "monthu"; })
            .slice(0, 3).forEach(function (st) { row.appendChild(occasionCard(st)); });
        /* The 4th slot of the row holds the service buttons (inheritance, zakat, qada and kaffara, prayer tracking,
           financial health, other) as a small grid, so they take the place of the removed 4th card and no new line is used. They wrap onto a second row once there are more than 4. */
        var svc = el("div", "svc-cell");
        svc.appendChild(mawCard());
        svc.appendChild(zakatCard());
        svc.appendChild(qadaCard());
        svc.appendChild(trackCard());
        svc.appendChild(finCard());
        svc.appendChild(othCard());
        row.appendChild(svc);
        return row;
    }
    /* Inheritance calculator: lazy-loaded (engine, then screens), not in the eager bundle */
    function openMaw() {
        mainReturn = focusIndex;
        if (APL.mawareeth) { APL.mawareeth.open(); return; }
        if (!APL.lazyLoad) return;
        APL.lazyLoad("js/mawareeth-engine.js", function (ok) {
            if (!ok) { loadFail(); return; }
            APL.lazyLoad("js/mawareeth.js", function (ok2) { if (ok2 && APL.mawareeth) APL.mawareeth.open(); else loadFail(); });
        });
    }
    /* Zakat calculator: the 4th card, next to the inheritance calculator; lazy-loaded the same way */
    function openZakat() {
        mainReturn = focusIndex;
        if (APL.zakat) { APL.zakat.open(); return; }
        if (!APL.lazyLoad) return;
        /* v8.9.108 (audit B17): the bundled nisab figures first (a script load, so it works from file://), then the engine.
           A missing file is not an error: the engine keeps its built-in values. */
        APL.lazyLoad("js/nisab-data.js", function () {
            APL.lazyLoad("js/zakat-engine.js", function (ok) {
                if (!ok) { loadFail(); return; }
                APL.lazyLoad("js/zakat.js", function (ok2) { if (ok2 && APL.zakat) APL.zakat.open(); else loadFail(); });
            });
        });
    }
    /* Compact service buttons (inheritance, zakat, and later qada, kaffara, prayer tracking): icon + short title, the widgets' frosted glass.
       They sit in their own row under the 3 occasion cards and wrap onto a new row when more are added, 4 to a row. */
    var SVC_ICON = {
        qada: '<svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="#ffd36b" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"><path d="M44 8a24 24 0 1 0 12 30A20 20 0 0 1 44 8z"/><path d="M20 30l8 8 14-16"/></g></svg>',
        track: '<svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="#ffd36b" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"><rect x="8" y="12" width="48" height="44" rx="6"/><path d="M8 24h48M20 6v10M44 6v10"/><path d="M18 40l6 6 10-12M40 38h8M40 46h8"/></g></svg>',
        zakat: '<svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="#ffd36b" stroke-width="4" stroke-linejoin="round"><path d="M9 38h18l3 18H6z"/><path d="M37 38h18l3 18H34z"/><path d="M23 14h18l3 18H20z"/></g></svg>',
        maw: '<svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="#ffd36b" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"><path d="M30 34V10A24 24 0 1 0 54 34z"/><path d="M36 28V4a24 24 0 0 1 24 24z"/></g></svg>',
        fin: '<svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="#ffd36b" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"><path d="M10 52a24 24 0 0 1 44 0"/><path d="M32 52L44 30"/><circle cx="32" cy="52" r="4"/></g></svg>',
        tasbih: '<svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="#ffd36b" stroke-width="4" stroke-linecap="round"><path d="M32 2v6"/><circle cx="32" cy="16" r="7"/><circle cx="32" cy="31" r="7"/><circle cx="32" cy="46" r="7"/><path d="M32 53v3M32 56l-5 6M32 56l5 6M32 56v7"/></g></svg>',
        oth: '<svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="#ffd36b" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"><path d="M32 8l6 13 14 2-10 9 2.6 14L32 39l-12.6 7 2.6-14-10-9 14-2z"/></g></svg>'
    };
    function svcMini(nameAr, nameEn, icon, run) {
        var ar = APL.lang === "ar";
        var c = el("div", "aplx-card svc-card svc-mini",
            '<span class="svc-mini__ico">' + icon + '</span><span class="evt__name svc-mini__name">' + (ar ? nameAr : TX(nameEn)) + "</span>");
        c.addEventListener("click", run);
        tiles.push({ el: c, run: run });
        return c;
    }
    function loadFail() { if (APL.toast) APL.toast(APL.lang === "ar" ? "\u062A\u0639\u0630\u0651\u0631 \u0641\u062A\u062D \u0647\u0630\u0647 \u0627\u0644\u0635\u0641\u062D\u0629" : "Couldn't open this page", true); }   /* v8.9.97: a failed lazy load used to be a dead tap */
    function openLazyWin(name, file) {
        mainReturn = focusIndex;
        if (APL[name]) { APL[name].open(); return; }
        if (!APL.lazyLoad) return;
        APL.lazyLoad(file || "js/qada.js", function (ok) { if (ok && APL[name]) APL[name].open(); else loadFail(); });
    }
    function openQada() { openLazyWin("qada"); }
    /* تلاوات مختارة: the Tilawah page, lazy-loaded like the calculator windows (js/talawat.js) */
    function openTalawat() { openLazyWin("talawat", "js/talawat.js"); }
    function openTracker() { openLazyWin("tracker"); }
    /* Financial health score: the 5th service card, lazy-loaded
       from its own file like the qada window. */
    function openFin() { openLazyWin("finhealth", "js/finhealth.js"); }
    /* "Other" window: the 6th service card; today it holds the
       child's home-activities star chart, lazy-loaded from js/kids.js like the qada window. */
    /* cgn-C5: "Other" opens one Tools menu that gathers every calculator and small tool in one place.
       The child's tracker that used to be behind this card is the last item, so nothing that was here is lost. */
    function openDripTool() {
        mainReturn = focusIndex;
        if (APL.drip) { APL.drip.open(); return; }
        if (!APL.lazyLoad) return;
        APL.lazyLoad("js/drip-engine.js", function (ok) {
            if (!ok) { loadFail(); return; }
            APL.lazyLoad("js/drip.js", function (ok2) { if (ok2 && APL.drip) APL.drip.open(); else loadFail(); });
        });
    }
    /* Bank el-Haz: the Egyptian board game, lazy-loaded like the other tool windows (js/bank.js) */
    function openKidsSiteByKey(k) {
        APL.lazyLoad("js/kids.js", function (ok) { if (ok && APL.kids && APL.kids.site) APL.kids.site(k); });
    }
    function openOther() {
        var anchor = document.querySelector(".svc-cell .svc-mini.is-focused") || document.querySelector(".svc-cell") || document.body;
        if (!APL.contextMenu) { openLazyWin("kids", "js/kids.js"); return; }
        APL.contextMenu.open(anchor, [
            { label: APL.t("Inheritance calculator"), icon: "info", run: openMaw },
            { label: APL.t("Zakat calculator"), icon: "info", run: openZakat },
            { label: APL.t("Qada and kaffara"), icon: "info", run: openQada },
            { label: APL.t("Prayer tracking"), icon: "info", run: openTracker },
            { label: APL.t("Financial health"), icon: "info", run: openFin },
            { label: APL.t("Retirement calculator"), icon: "info", run: function () { openLazyWin("retire", "js/retire.js"); } },
            { label: APL.t("Dividend calculator"), icon: "info", run: openDripTool },
            { label: APL.t("Hijri calendar"), icon: "info", run: function () { openLazyWin("hijrical", "js/hijrical.js"); } },
            { label: APL.t("Hijri date converter"), icon: "info", run: function () { openLazyWin("hijriConvert", "js/hijri-convert.js"); } },
            { label: APL.t("Digital tasbih"), icon: "info", run: openSibhaWin },
            /* v1.0: the two games the user asked for, offline and in the launcher's own spirit (js/bank.js, js/chess.js) */
            { label: APL.t("Bank el-Haz (board game)"), icon: "info", run: function () { openLazyWin("bank", "js/bank.js"); } },
            { label: APL.t("Chess (two players)"), icon: "info", run: openChess },
            { label: APL.t("Kids tracker"), icon: "info", run: function () { openLazyWin("kids", "js/kids.js"); } },
            { label: APL.t("Qurrah: Quran memorization for kids (opens the TV browser)"), icon: "globe", run: function () { openKidsSiteByKey("site_q"); } },
            { label: APL.t("GT-SARARIM: kids stories and quizzes (opens the TV browser)"), icon: "globe", run: function () { openKidsSiteByKey("site_g"); } },
            /* v1.0: the three kids sites the user asked for, in the same browser path as the two above */
            { label: APL.t("Dani Kids: educational games (opens the TV browser)"), icon: "globe", run: function () { openKidsSiteByKey("site_d"); } },
            { label: APL.t("Dani Kids: practice (opens the TV browser)"), icon: "globe", run: function () { openKidsSiteByKey("site_dp"); } },
            { label: APL.t("Arab Fingers: games (opens the TV browser)"), icon: "globe", run: function () { openKidsSiteByKey("site_a"); } },
            { label: APL.t("Abkoor: mini games (opens the TV browser)"), icon: "globe", run: function () { openKidsSiteByKey("site_k"); } }
        ]);
    }
    /* Chess: the engine first (the rules), then the window - the menu entry asks for js/chess.js */
    function openChess() {
        mainReturn = focusIndex;
        if (APL.chess) { APL.chess.open(); return; }
        if (!APL.lazyLoad) return;
        APL.lazyLoad("js/chess-engine.js", function (ok) {
            if (!ok) { loadFail(); return; }
            APL.lazyLoad("js/chess.js", function (ok2) { if (ok2 && APL.chess) APL.chess.open(); else loadFail(); });
        });
    }
    /* Digital tasbih: the 7th service card;
       lazy-loaded engine then window, like the zakat calculator. */
    function openSibhaWin() {
        mainReturn = focusIndex;
        if (APL.tasbih) { APL.tasbih.open(); return; }
        if (!APL.lazyLoad) return;
        APL.lazyLoad("js/tasbih-engine.js", function (ok) {
            if (!ok) { loadFail(); return; }
            APL.lazyLoad("js/tasbih.js", function (ok2) { if (ok2 && APL.tasbih) APL.tasbih.open(); else loadFail(); });
        });
    }
    function mawCard() { return svcMini("المواريث", "Inheritance", SVC_ICON.maw, openMaw); }
    function qadaCard() { return svcMini("القضاء", "Qada", SVC_ICON.qada, openQada); }
    function trackCard() { return svcMini("المتابعة", "Tracking", SVC_ICON.track, openTracker); }
    function zakatCard() { return svcMini("الزكاة", "Zakat", SVC_ICON.zakat, openZakat); }
    function finCard() { return svcMini("الصحة المالية", "Financial", SVC_ICON.fin, openFin); }
    function othCard() { return svcMini("أخرى", "Other", SVC_ICON.oth, openOther); }

    /* v1.2.99: OK on an occasion puts it in Tasks (a reminder on its day: 8:00, or 18:00 for a night that starts
       at sunset); OK again takes it out. Only for an occasion that is still ahead. */
    function reminderDate(st) {
        try { return APL.islamic.isoOf(st.start); } catch (e) { return ""; }
    }
    function findReminder(st) {
        if (!APL.tasks) return null;
        var iso = reminderDate(st), all = APL.tasks.list();
        for (var i = 0; i < all.length; i++) {
            if (all[i].repeat === "once" && all[i].date === iso && all[i].title === String(st.name).slice(0, 80)) return all[i];
        }
        return null;
    }
    function markReminder(row, on) {
        var b = row.querySelector(".occ__bell");
        if (on && !b) {
            b = el("span", "aplx-badge occ__bell", "" + APL.t("Reminder"));
            row.appendChild(b);
        } else if (!on && b) {
            b.parentNode.removeChild(b);
        }
    }
    function toggleReminder(st, row) {
        if (!APL.tasks) return;
        if (st.kind !== "soon") { APL.toast(APL.t("This occasion is already under way"), true); return; }
        var have = findReminder(st);
        if (have) {
            APL.tasks.remove(have.id);
            markReminder(row, false);
            APL.toast(APL.t("Reminder removed"), true);
            return;
        }
        var iso = reminderDate(st);
        if (!iso) return;
        APL.tasks.add({ title: st.name, date: iso, time: st.ev.evening ? "18:00" : "08:00", repeat: "once" });
        markReminder(row, true);
        APL.toast(APL.t("Reminder added: {name}", { name: st.name }), true);
    }

    function buildEvents() {
        bodyEl.innerHTML = "";
        tiles = [];
        titleEl.textContent = APL.t("Islamic Occasions");
        subEl.textContent = APL.t("Dates follow the Hijri calendar and are confirmed by the moon sighting. ≈ marks an estimate.");
        var o = null;
        try { o = APL.islamic ? APL.islamic.occasions() : null; } catch (e) { o = null; }
        var list = el("div", "aplx-list evt-list");
        (o ? o.all : []).forEach(function (st) {
            var chip, cls = "", extra = "";
            if (st.kind === "soon") {
                chip = '<span class="occ__num num">' + dg(st.days) + '</span><span class="occ__unit">' + APL.t("days") + "</span>";
                if (st.days <= 7) cls = " is-soon";
            } else {
                cls = " is-now";
                chip = '<span class="occ__word">' + (st.kind === "now" ? APL.t("Under way") : st.kind === "tonight" ? APL.t("Tonight") : APL.t("Today")) + "</span>";
                if (st.kind === "now") extra = '<span class="aplx-badge aplx-badge--on">' + dg(st.left) + " " + APL.t("days left") + "</span>";
            }
            var r = el("div", "aplx-row occ" + cls,
                '<div class="occ__chip">' + chip + "</div>" +
                '<div class="aplx-row__main"><span class="aplx-row__label">' + st.name + "</span>" +
                '<span class="aplx-row__sub">' + dg(st.hijri) + "</span>" +
                '<span class="aplx-row__sub">' + (st.exact ? "" : "≈ ") + dg(st.dateText) + "</span>" +
                (st.fadlFull && APL.lang === "ar" ? '<span class="aplx-row__sub occ__fadl">' + st.fadlFull + "</span>" : "") + "</div>" + extra);
            (function (st, row) {
                var go = function () { toggleReminder(st, row); };
                row.addEventListener("click", go);
                tiles.push({ el: row, run: go });
                if (findReminder(st)) markReminder(row, true);
            })(st, r);
            list.appendChild(r);
        });
        bodyEl.appendChild(list);
        hintEl.textContent = APL.t("OK on an occasion: add / remove a reminder") + " · " + APL.t("Back to return");
    }

    /* v1.2.96: the pills under the prayer widget: adjust the times, summer time, the names, the occasions.
       They are created last, so the remote's list keeps the Radio button first (see moveVertical). */
    var PW_ICO = {
        cloud:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10.6 3.7 3.7 0 0 1 17.4 18z"/></svg>',
        adjust: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2h5"/></svg>',
        summer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
        names:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/></svg>',
        size:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><rect x="9" y="9" width="6" height="6" rx="1.5"/></svg>',
        pin:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
        cal:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>',
        quran:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v15M3 4c4-1 6 0 9 2 3-2 5-3 9-2v14c-4-1-6 0-9 2-3-2-5-3-9-2z"/></svg>',
        book:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
        sun:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
        moon:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.6A8.2 8.2 0 0 1 9.4 4 8.2 8.2 0 1 0 20 14.6z"/></svg>',
        back:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>',
        prev:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>',
        next:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
        sparkle:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.4 7.2L21 12l-6.6 2.8L12 22l-2.4-7.2L3 12l6.6-2.8z"/></svg>',
        refresh:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
        headphones: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><path d="M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z"/></svg>',
        /* رياض الصالحين: an eight-pointed star over an open book, thin lines only (no plus, no four-point star) */
        riyad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9.8V21"/><path d="M2.6 11.6c2.9-1.5 6.2-1.5 9.4.8 3.2-2.3 6.5-2.3 9.4-.8v9c-2.9-1.5-6.2-1.5-9.4.8-3.2-2.3-6.5-2.3-9.4-.8z"/><rect x="9.7" y="1.4" width="4.6" height="4.6"/><rect x="9.7" y="1.4" width="4.6" height="4.6" transform="rotate(45 12 3.7)"/></svg>'
    };
    /* v1.2.108: the radio, alert, auto-off, black screen and refresh buttons are small icon tiles (one short row) */
    function ic(path) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + path + "</svg>"; }
    var ACT_ICO = {
        radio:   ic('<circle cx="12" cy="12" r="2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"/>'),
        bell:    ic('<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 21h4"/>'),
        bellOff: ic('<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 21h4M4 4l16 16"/>'),
        pause:   ic('<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>'),
        test:    ic('<circle cx="12" cy="12" r="9"/><path d="M10 8.5l5.5 3.5-5.5 3.5z"/>'),
        sleep:   ic('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
        power:   ic('<path d="M12 3v8M6.3 6.6a8 8 0 1 0 11.4 0"/>'),
        net:     ic('<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/>'),
        refresh: ic('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>'),
        kahf:    ic('<path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20a2 2 0 0 0 2 2h13v-4M9 7.5h6M9 11h6"/>'),
        talawat: ic('<path d="M12 6.5C9.8 5 7.2 4.4 4.5 4.8v12.6c2.7-.4 5.3.2 7.5 1.7 2.2-1.5 4.8-2.1 7.5-1.7V4.8c-2.7-.4-5.3.2-7.5 1.7z"/><path d="M12 6.5v12.6"/>'),
        resume:  ic('<path d="M8 5.5v13l10-6.5z"/>'),
        restart: ic('<path d="M4 12a8 8 0 1 1 2.4 5.7M4 19v-5.5h5.5"/>'),
        takbeer: ic('<path d="M4 10v4h3.5L13 18V6L7.5 10z"/><path d="M16 9.2a4 4 0 0 1 0 5.6M18.8 6.8a7.5 7.5 0 0 1 0 10.4"/>'),
        quranOnline: ic('<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><path d="M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z"/>')
    };
    function actBtn(ico, label, on, run, hold, hint) {
        var b = el("div", "pw-ic" + (on ? " is-on" : ""), (ACT_ICO[ico] || "") + "<span>" + label + "</span>");
        b.addEventListener("click", run);
        tiles.push({ el: b, run: run, hold: hold || null, hint: hint || "" });
        return b;
    }
    /* auto screen off: 30 min, then every 10 min up to 3 hours (the Sleep Timer of the Control Center) */
    var SLEEP_STEPS = (function () { var a = [0], m; for (m = 30; m <= 180; m += 10) a.push(m); return a; })();
    function sleepOn() { return (sys.pref("sleepAt") || 0) > Date.now() && sys.pref("sleepTimer") > 0; }
    function minText(n) {
        var h = Math.floor(n / 60), m = n % 60;
        if (!n) return APL.t("Off");
        if (h && m) return APL.t("{h} h {m} min", { h: dg(h), m: dg(m) });
        if (h) return APL.t("{h} h", { h: dg(h) });
        return dg(n) + " " + APL.t("min");
    }
    function openSleep() {
        mainReturn = focusIndex;
        var cur = sleepOn() ? sys.pref("sleepTimer") : 0, i = SLEEP_STEPS.indexOf(cur);
        focusIndex = i < 0 ? 0 : i;
        mode = "sleep"; render();
    }
    function buildSleep() {
        bodyEl.innerHTML = "";
        tiles = [];
        titleEl.textContent = APL.t("Auto Screen Off");
        subEl.textContent = APL.t("Choose when the screen goes to sleep by itself. It is the same timer as the Sleep Timer of the Control Center.");
        var list = el("div", "aplx-list"), cur = sleepOn() ? sys.pref("sleepTimer") : 0;
        SLEEP_STEPS.forEach(function (n) {
            var row = el("div", "aplx-row",
                '<div class="aplx-row__main"><span class="aplx-row__label num">' + (n ? dg(n) + " " + APL.t("min") + (n >= 60 ? " · " + minText(n) : "") : APL.t("Off")) + "</span></div>" +
                (n === cur ? '<span class="aplx-badge aplx-badge--on">✓</span>' : ""));
            var run = function () {
                sys.armSleepTimer(n);
                mode = "main"; focusIndex = mainReturn; render();
                if (APL.toast) APL.toast(n ? APL.t("Going to sleep in {n} min", { n: n }) : APL.t("Sleep Timer off"), true);
            };
            row.addEventListener("click", run);
            tiles.push({ el: row, run: run });
            list.appendChild(row);
        });
        bodyEl.appendChild(list);
        hintEl.textContent = APL.t("OK to choose · Back to cancel");
    }
    function pwBtn(label, ico, on, round, run) {
        var b = el("div", "pw-btn" + (on ? " is-on" : "") + (round ? " pw-btn--round" : ""),
            (PW_ICO[ico] || "") + (label ? "<span>" + label + "</span>" : ""));
        b.addEventListener("click", run);
        tiles.push({ el: b, run: run });
        return b;
    }
    /* v1.2.105: size of the Home Screen prayer widget: OK goes to the next size, after +100% back to the current size */
    var WIDGET_SCALES = [0, 25, 50, 75, 100, 150, 200];
    function scaleText(v) { return v ? "\u2066" + dg(String(100 + v)) + "%\u2069" : APL.t("Current size"); }
    sys.onPref("prayerWidgetFull", function () { if (APL.prayerPage && APL.prayerPage.refresh) APL.prayerPage.refresh(); });
    function nextScale() {
        var cur = p().scaleOf(), i = WIDGET_SCALES.indexOf(cur);
        sys.setPref("prayerWidgetScale", WIDGET_SCALES[(i + 1) % WIDGET_SCALES.length]);
    }
    function contentButtons() {
        var row = el("div", "pw-btns");
        /* v7.0.1: the Mushaf opens from this page too */
        var quranEntry = pwBtn(APL.lang === "ar" ? "المصحف" : TX("Quran"), "quran", false, false, openQuran);
        quranEntry.classList.add("pw-btn--adhkar", "pw-btn--quran");
        row.appendChild(quranEntry);

        var quranAudioEntry = pwBtn(APL.lang === "ar" ? "استماع القرآن" : TX("Listen"), "headphones", false, false, function () {
            if (APL.quranAudio) APL.quranAudio.open();
        });
        quranAudioEntry.classList.add("pw-btn--adhkar", "pw-btn--quran-audio");
        row.appendChild(quranAudioEntry);

        /*: one tasbih, no duplicate entries — this button opens the improved beaded
           tasbih like the service card; the old adhkar-reader counter (apl.tasbih.v1) keeps its data */
        var tasbihEntry = pwBtn(APL.lang === "ar" ? "سبحة" : TX("Tasbih"), "beads", false, false, function () { openSibhaWin(); });
        tasbihEntry.classList.add("pw-btn--adhkar", "pw-btn--tasbih");
        row.appendChild(tasbihEntry);

        /* v8.9.115: رياض الصالحين, next to the Wisdom page: the doors, then the hadiths, then one hadith with its word meanings.
           v8.9.119: the button itself reads «حديث» / "Hadith" (the book's name stays as the page title inside),
           and it sits BEFORE حكم ومواعظ in the reading order (right to left) — the user asked for that order. */
        var riyadEntry = pwBtn(APL.lang === "ar" ? "حديث" : TX("Hadith"), "riyad", false, false, function () { openRiyad(); });
        riyadEntry.classList.add("pw-btn--adhkar", "pw-btn--riyad");
        row.appendChild(riyadEntry);

        var hekamEntry = pwBtn(APL.lang === "ar" ? "حكم ومواعظ" : TX("Wisdom & Sermons"), "scroll", false, false, function () { openHekam(); });
        hekamEntry.classList.add("pw-btn--adhkar", "pw-btn--hekam");
        row.appendChild(hekamEntry);

        var adhkarEntry = pwBtn((APL.lang === "ar" ? "الأدعية والأذكار" : TX("Du'as & Adhkar")), "book", false, false, function () { openAdhkar(); });
        adhkarEntry.classList.add("pw-btn--adhkar");
        row.appendChild(adhkarEntry);

        if (APL.personal) {
            row.appendChild(pwBtn(APL.lang === "ar" ? "مناسباتي" : TX("My Occasions"), "cal", false, false, function () { mainReturn = focusIndex; APL.personal.open(); }));
        }

        if (APL.tasks && APL.tasks.setFriday) {
            row.appendChild(pwBtn(APL.t("Friday Reminders"), "cal", APL.tasks.fridayOn(), false, function () {
                var on = !APL.tasks.fridayOn();
                APL.tasks.setFriday(on);
                if (APL.toast) APL.toast(on ? APL.t("Friday reminders added to Tasks: Al-Kahf 9:00, blessings 10:00, 30 min before Dhuhr") : APL.t("Friday reminders removed"), true);
                render();
            }));
        }

        row.appendChild(pwBtn(p().cityName(), "pin", false, false, function () { openCity(); }));
        row.appendChild(pwBtn(weatherText() === "\u2014" ? L("\u0627\u0644\u0637\u0642\u0633", "Weather") : weatherText(), weatherText() === "\u2014" ? "cloud" : "", false, false, function () { openWeather(); }));

        return row;
    }

    function openAdjust() {
        mainReturn = focusIndex;
        mode = "adjust";
        focusIndex = 0;
        render();
    }

    function prayerSettingsButtons() {
        var row = el("div", "pw-btns");
        row.appendChild(pwBtn(APL.t("Adjust Prayer Times"), "adjust", false, false, openAdjust));
        row.appendChild(pwBtn(L("المواقيت الشهرية", "Monthly Times"), "cal", false, false, function () { mainReturn = focusIndex; openMonthly(); }));
        row.appendChild(pwBtn(APL.t("Summer Time"), "summer", p().summerOn(), false, function () {
            var on = !p().summerOn();
            sys.setPref("prayerSummer", on);
            if (on && APL.toast) APL.toast(APL.t("Summer Time is on: the times are one hour later"), true);
            render();
        }));
        row.appendChild(pwBtn(APL.t("Names"), "names", p().namesOn(), false, function () {
            sys.setPref("prayerNames", !p().namesOn());
            render();
        }));
        row.appendChild(pwBtn(APL.t("Widget Size") + (p().scaleOf() ? " · " + scaleText(p().scaleOf()) : ""), "size", p().scaleOf() > 0, false, function () {
            nextScale();
            render();
        }));
        row.appendChild(pwBtn(HK("عرض كامل بالرئيسية"), "size", !!sys.pref("prayerWidgetFull"), false, function () {
            sys.setPref("prayerWidgetFull", !sys.pref("prayerWidgetFull"));
            render();
        }));

        var curShow = sys.pref("prayerWidgetShow");
        var showLabel = curShow === "ayah" ? HK("آية اليوم") :
            curShow === "tafsir" ? HK("آية وتفسير") :
            curShow === "hekam" ? HK("حكمة اليوم") :
            curShow === "pers" ? HK("مناسبتي القادمة") : HK("المناسبات");
        row.appendChild(pwBtn(HK("يعرض: ") + showLabel, "reset", curShow !== "occ", false, function () {
            var cur = sys.pref("prayerWidgetShow");
            var nxt = cur === "ayah" ? "tafsir" :
                cur === "tafsir" ? "hekam" :
                cur === "hekam" ? "pers" :
                cur === "pers" ? "occ" : "ayah";
            sys.setPref("prayerWidgetShow", nxt);
            render();
        }));

        return row;
    }

    function hekamSettingsButtons() {
        var row = el("div", "pw-btns");
        var hekamOn = !!sys.pref("hekamWidget");
        row.appendChild(pwBtn(HK("ويدجت الحكمة: ") + (hekamOn ? HK("شغال") : HK("مغلق")), "bookStar", hekamOn, false, function () {
            var nxt = !hekamOn;
            sys.setPref("hekamWidget", nxt);
            if (APL.toast) APL.toast(nxt ? HK("تم تفعيل ويدجت الحكمة على الرئيسية") : HK("تم إيقاف ويدجت الحكمة"), true);
            render();
        }));

        /* the content choice Settings has (hk / hd / both) sits here too: this row is where the viewer looks for the
           widget, and the on/off button above used to be the only thing here, so the three choices were invisible. */
        var HEKAM_MODES = [
            { key: "hk", label: HK("حكمة بس") },
            { key: "hd", label: HK("أحاديث بس") },
            { key: "both", label: HK("الحكمة + الحديث") }
        ];
        var curMode = sys.pref("hekamWidgetMode") || "hk", curModeObj = HEKAM_MODES[0], mi;
        for (mi = 0; mi < HEKAM_MODES.length; mi++) if (HEKAM_MODES[mi].key === curMode) { curModeObj = HEKAM_MODES[mi]; break; }
        row.appendChild(pwBtn(HK("المحتوى: ") + curModeObj.label, "sliders", hekamOn && curMode !== "hk", false, function () {
            var cidx = 0, i;
            for (i = 0; i < HEKAM_MODES.length; i++) if (HEKAM_MODES[i].key === (sys.pref("hekamWidgetMode") || "hk")) { cidx = i; break; }
            var nxtMode = HEKAM_MODES[(cidx + 1) % HEKAM_MODES.length];
            sys.setPref("hekamWidgetMode", nxtMode.key);
            if (!sys.pref("hekamWidget")) sys.setPref("hekamWidget", true);
            if (APL.toast) APL.toast(HK("محتوى الويدجت: ") + nxtMode.label, true);
            render();
        }));

        var curHekamPos = sys.pref("hekamPos") || "above-dock";
        var posMap = {
            "above-dock": HK("فوق التطبيقات"),
            "top-center": HK("أعلى المنتصف"),
            "top-right": HK("أعلى اليمين"),
            "top-left": HK("أعلى اليسار"),
            "bottom-center": HK("أسفل المنتصف"),
            "bottom-right": HK("أسفل اليمين"),
            "bottom-left": HK("أسفل اليسار"),
            "inline": HK("بشريط الصلاة")
        };
        var posKeys = ["above-dock", "top-center", "top-right", "top-left", "bottom-center", "bottom-right", "bottom-left", "inline"];
        row.appendChild(pwBtn(HK("الموضع: ") + (posMap[curHekamPos] || HK("فوق التطبيقات")), "pin", hekamOn, false, function () {
            var idx = posKeys.indexOf(sys.pref("hekamPos") || "above-dock");
            var nxtPos = posKeys[(idx + 1) % posKeys.length];
            sys.setPref("hekamPos", nxtPos);
            if (!sys.pref("hekamWidget")) sys.setPref("hekamWidget", true);
            render();
        }));

        var HEKAM_SCALES = [100, 125, 150, 175, 200];
        var curHekamScale = Number(sys.pref("hekamScale")) || 100;
        row.appendChild(pwBtn(L("الحجم: ", "Size: ") + "\u2066" + dg(curHekamScale) + "%\u2069", "size", curHekamScale > 100, false, function () {
            var sidx = HEKAM_SCALES.indexOf(curHekamScale);
            var nxtScale = HEKAM_SCALES[(sidx + 1) % HEKAM_SCALES.length];
            sys.setPref("hekamScale", nxtScale);
            render();
        }));

        var HEKAM_COLORS = [
            { key: "gold", label: HK("ذهبي ملكي") },
            { key: "white", label: HK("أبيض كريستال") },
            { key: "sky", label: HK("أزرق سماوي") },
            { key: "galaxy", label: HK("موف المجرة") },
            { key: "green", label: HK("أخضر فسفوري") },
            { key: "violetpink", label: HK("تدرّج بنفسجي وردي") },
            { key: "ocean", label: APL.lang === "ar" ? "أزرق محيطي (تدرّج)" : TX("Ocean cyan to blue (gradient)") },
            { key: "sunset", label: APL.lang === "ar" ? "غروب برتقالي إلى وردي (تدرّج)" : TX("Sunset amber to pink (gradient)") },
            { key: "aurora", label: APL.lang === "ar" ? "شفق تركوازي إلى بنفسجي (تدرّج)" : TX("Aurora teal to violet (gradient)") },
            { key: "rosegold", label: APL.lang === "ar" ? "ذهبي وردي (تدرّج)" : TX("Rose gold (gradient)") },
            { key: "candy", label: APL.lang === "ar" ? "وردي إلى سماوي (تدرّج)" : TX("Candy pink to sky (gradient)") },
            { key: "fire", label: APL.lang === "ar" ? "نار ذهبي إلى أحمر (تدرّج)" : TX("Fire gold to red (gradient)") },
            { key: "lavender", label: APL.lang === "ar" ? "لافندر إلى سماوي (تدرّج)" : TX("Lavender to sky (gradient)") },
            { key: "cosmic", label: APL.lang === "ar" ? "كوني فوشيا إلى نيلي (تدرّج)" : TX("Cosmic magenta to indigo (gradient)") },
            { key: "mint", label: APL.lang === "ar" ? "نعناع إلى سماوي (تدرّج)" : TX("Mint to aqua (gradient)") },
            { key: "neon", label: APL.lang === "ar" ? "أخضر فسفوري نيون (تدرّج)" : TX("Neon green (gradient)") },
            { key: "goldshine", label: APL.lang === "ar" ? "ذهبي لامع (تدرّج)" : TX("Shining gold (gradient)") },
            { key: "mihrabgold", label: APL.lang === "ar" ? "ذهبي الميحراب (#F1D394)" : TX("Mihrab gold (#F1D394)") },
            { key: "auto", label: APL.lang === "ar" ? "تلقائي (يتبع لون اللانشر)" : TX("Auto (follows the launcher)") }
        ];
        var curColor = sys.pref("hekamColor") || "auto";
        var curColorObj = HEKAM_COLORS[1];
        for (var c = 0; c < HEKAM_COLORS.length; c++) {
            if (HEKAM_COLORS[c].key === curColor) { curColorObj = HEKAM_COLORS[c]; break; }
        }
        row.appendChild(pwBtn(HK("اللون: ") + curColorObj.label, "drop", false, false, function () {
            var cidx = 0;
            for (var i = 0; i < HEKAM_COLORS.length; i++) {
                if (HEKAM_COLORS[i].key === (sys.pref("hekamColor") || "auto")) { cidx = i; break; }
            }
            var nxtColor = HEKAM_COLORS[(cidx + 1) % HEKAM_COLORS.length];
            sys.setPref("hekamColor", nxtColor.key);
            if (APL.toast) APL.toast(HK("لون خط الحكمة: ") + nxtColor.label, true);
            render();
        }));

        row.appendChild(pwBtn(L("اختيار الخلفية", "Background"), "photo", false, false, function () { mainReturn = focusIndex; openBgPicker(); }));

        return row;
    }

    function buildAdjust() {
        bodyEl.innerHTML = "";
        tiles = [];
        titleEl.textContent = APL.t("Adjust Prayer Times");
        subEl.textContent = APL.t("Move a prayer earlier or later, in minutes. The alerts follow the adjusted time.");
        var list = el("div", "aplx-list");
        var byKey = {};
        p().list().forEach(function (t) { byKey[t.key] = t; });
        p().names().forEach(function (n) {
            var v = p().adjOf(n.key), t = byKey[n.key];
            var tp = t ? p().hhmm(t.time) : "—";
            var row = el("div", "aplx-row",
                '<div class="aplx-row__main"><span class="aplx-row__label">' + n.name + "</span>" +
                '<span class="aplx-row__sub num">' + tp + "</span></div>" +
                '<span class="aplx-badge ' + (v ? "aplx-badge--on" : "aplx-badge--off") + ' num">◀ ' + (v > 0 ? "+" : "") + dg(v) + " " + APL.t("min") + " ▶</span>");
            var run = function () { p().setAdj(n.key, 0); };
            row.addEventListener("click", run);
            tiles.push({ el: row, run: run, key: n.key });
            list.appendChild(row);
        });
        /* v1.2.117: minutes from the adhan to the iqama (0 = no countdown) */
        p().names().forEach(function (n) {
            if (n.key === "sunrise") return;
            var iv = p().iqamaOf(n.key);
            var irow = el("div", "aplx-row",
                '<div class="aplx-row__main"><span class="aplx-row__label">' + APL.t("Iqama after the adhan") + " · " + n.name + "</span></div>" +
                '<span class="aplx-badge ' + (iv ? "aplx-badge--on" : "aplx-badge--off") + ' num">◀ ' + (iv ? dg(iv) + " " + APL.t("min") : APL.t("Off")) + " ▶</span>");
            var irun = function () { p().setIqama(n.key, 0); };
            irow.addEventListener("click", irun);
            tiles.push({ el: irow, run: irun, iqama: n.key });
            list.appendChild(irow);
        });
        var rst = el("div", "aplx-row", '<div class="aplx-row__main"><span class="aplx-row__label">' + APL.t("Reset all adjustments") + "</span></div>");
        var runAll = function () { p().resetAdj(); };
        rst.addEventListener("click", runAll);
        tiles.push({ el: rst, run: runAll });
        list.appendChild(rst);
        bodyEl.appendChild(list);
        hintEl.textContent = "◀ ▶ " + APL.t("change by one minute") + " (" + APL.t("Iqama: 0 = off") + ")" + " · OK " + APL.t("Reset") + " · " + APL.t("Back to return");
    }

    function nightText() {
        var n = null;
        try { n = p().night ? p().night() : null; } catch (e) { n = null; }
        if (!n) return null;
        if (n.inLastThird) return { on: true, text: "\u2605 " + APL.t("Last third of the night now · until Fajr {f}", { f: p().hhmm(n.fajrHM) }) };
        return { on: false, text: APL.t("Last third of the night starts {t} · midnight {m}", { t: p().hhmm(n.lastThirdHM), m: p().hhmm(n.midnightHM) }) };
    }

    /* v3.4.1: where today's times come from: saved AlAdhan day, or calculated here (with or without the learned minute offsets); manual / Summer Time shift noted. Untested on the TV. */
    function badge() {
        try {
            var s = p().source ? p().source() : null; if (!s) return "";
            var en = APL.lang !== "ar", t;
            /* v8.7.70: the normal case (today's AlAdhan times, saved) shows no source line; only a shift, calculated times or no times are said */
            if (s.kind === "aladhan") {
                if (!s.adjusted) return "";
                return "\n" + (en ? "With manual / Summer Time shift" : "\u0645\u0639 \u062A\u0639\u062F\u064A\u0644 \u064A\u062F\u0648\u064A/\u062A\u0648\u0642\u064A\u062A \u0635\u064A\u0641\u064A");
            }
            if (en) {                                    /* v8.7.69: the English page has no Arabic words */
                t = s.kind === "aladhan" ? "\u25CF Source: saved"
                  : s.kind === "calc" ? "\u2248 Source: calculated on the TV" + (s.calibrated ? " (calibrated)" : "")
                  : "Source: not available";
                if (s.adjusted) t += " \u00B7 with manual / Summer Time shift";
                return "\n" + t;
            }
            t = s.kind === "aladhan" ? "\u25CF \u0627\u0644\u0645\u0635\u062F\u0631: \u0645\u062D\u0641\u0648\u0638\u0629"
                  : s.kind === "calc" ? "\u2248 \u0627\u0644\u0645\u0635\u062F\u0631: \u0645\u062D\u0633\u0648\u0628\u0629 \u0639\u0644\u0649 \u0627\u0644\u0634\u0627\u0634\u0629" + (s.calibrated ? " (\u0645\u0639\u0627\u064A\u064E\u0631\u0629 \u0639\u0644\u0649 " + APL.digits(String(s.n)) + " \u064A\u0648\u0645)" : " (\u0628\u062F\u0648\u0646 \u0645\u0639\u0627\u064A\u0631\u0629)")
                  : "\u0627\u0644\u0645\u0635\u062F\u0631: \u063A\u064A\u0631 \u0645\u062A\u0627\u062D";
            if (s.adjusted) t += " \u00B7 \u0645\u0639 \u062A\u0639\u062F\u064A\u0644 \u064A\u062F\u0648\u064A/\u062A\u0648\u0642\u064A\u062A \u0635\u064A\u0641\u064A";
            return "\n" + t;
        } catch (e) { return ""; }
    }

    /* v7.0.1: opens the offline Hafs reader on top of this page (the page stays open underneath; Back in the reader returns here) */
    function openQuran() {
        mainReturn = focusIndex;
        try {
            if (APL.khatma && APL.khatma.open) { APL.khatma.open(); return; }
        } catch (e) {}
        if (APL.toast) APL.toast(APL.lang === "ar" ? "\u0627\u0644\u0645\u0635\u062D\u0641 \u063A\u064A\u0631 \u0645\u062A\u0627\u062D" : "The Mushaf is not available", true);
    }

    function audioIcons() {
        var icons = el("div", "pw-ics");
        var rs = radioState(), alertsOn = p().alertsOn(), pauseOn = sys.pref("radioDuringAlert") !== false, sl = sleepOn();
        icons.appendChild(actBtn("radio", APL.t("Radio") + (rs.playing ? " · LIVE" : (rs.starting ? " …" : "")), rs.playing || rs.starting, function () { openStations(); }, function () { toggleRadio(); }, function () {
            /* v8.7.70: OK opens the radio options; hold OK plays the radio (the last chosen station); hold OK again stops it */
            var h = APL.lang === "ar" ? "موافق: خيارات الإذاعة · موافق مطوّلاً: تشغيل الإذاعة · مطوّلاً مرة أخرى: إيقافها" : TX("OK: radio options \u00B7 Hold OK: play the radio \u00B7 Hold OK again: stop it");
            return rs.failed ? (rs.note + " · " + h) : h;   /* v8.9.x: a stream that cannot play says why, on the hint line */
        }));
        /* v8.9.216: تلاوات مختارة — the reciters, the recordings, the surahs and the stations of شبكة تلاوة
           (tilawah.net) inside the launcher, in its own page (js/talawat.js, lazy-loaded). */
        icons.appendChild(actBtn("talawat", L("\u062A\u0644\u0627\u0648\u0627\u062A", "Recitations"), false, openTalawat, null,
            L("OK: \u0627\u0644\u0642\u0631\u0627\u0621 \u0648\u0627\u0644\u062A\u0644\u0627\u0648\u0627\u062A \u0648\u0627\u0644\u0633\u0648\u0631 \u0648\u0627\u0644\u0625\u0630\u0627\u0639\u0627\u062A \u0645\u0646 \u0634\u0628\u0643\u0629 \u062A\u0644\u0627\u0648\u0629",
              "OK: the reciters, recordings, surahs and stations of Tilawah")));
        /* v1.2.116: Surat Al-Kahf and the Eid takbeer, played from the APL-Audio folder on the TV (not inside the package) */
        /* v8.7.68: the Black Screen button comes before Al-Kahf */
        icons.appendChild(actBtn("power", APL.t("Black Screen"), false, function () { enterBlackout(); }));
        icons.appendChild(audioBtn("kahf", "kahf", APL.t("Al-Kahf")));
        var kmini = kahfMini(); if (kmini) icons.appendChild(kmini);      /* v7.2.0: Resume / Restart, two small buttons stacked beside the Al-Kahf tile */
        icons.appendChild(actBtn("sleep", sl ? minText(sys.pref("sleepTimer")) : APL.t("Auto Off"), sl, openSleep));  /* swapped with the Alerts button (user request, ui/swap-alerts-autooff) */
        icons.appendChild(actBtn("pause", APL.t("Pause on alert"), pauseOn, function () { sys.setPref("radioDuringAlert", sys.pref("radioDuringAlert") === false); render(); }));
        icons.appendChild(actBtn("test", APL.t("Test Alert"), false, function () { if (APL.prayerAlert) APL.prayerAlert.test(); }));
        icons.appendChild(actBtn(alertsOn ? "bell" : "bellOff", APL.t("Alerts"), alertsOn, function () { p().setAlerts(!p().alertsOn()); render(); }));
        icons.appendChild(audioBtn("takbeer", "takbeer", APL.t("Eid Takbeer")));
        icons.appendChild(actBtn("refresh", APL.t("Refresh"), false, function () {
            p().refresh(); render();
            if (APL.toast) APL.toast(APL.t("Updated {time}", { time: new Date().toLocaleTimeString(APL.locale) }), true);
        }));
        /* v8.7.70: Internet button (opens the usage panel with the day / week / month choices and the breakdown) */
        if (APL.dataUsage) icons.appendChild(actBtn("net", APL.lang === "ar" ? "الإنترنت" : TX("Internet"), false, function () { APL.dataUsage.panel(0); },
            null, APL.lang === "ar" ? "OK: تفاصيل استهلاك الإنترنت" : TX("OK: internet usage details")));
        return icons;
    }

    /* v8.7.0: each button row gets a small label at its start (listen / services / prayer / wisdom): the same rows, the same tiles,
       the same remote order; only the grouping is visible now. */
    function ppRow(label, kind, rowEl) {
        var r = el("div", "pp-row pp-row--" + kind);
        r.appendChild(el("div", "pp-row__lab", "<span>" + label + "</span>"));
        r.appendChild(rowEl);
        return r;
    }

    function buildMain() {
        bodyEl.innerHTML = "";
        tiles = [];
        titleEl.textContent = APL.t("Prayer and Quran");
        subEl.textContent = (p().hijri() ? p().hijri() + " \u00B7 " : "") + p().cityName() + badge();

        var wrap = el("div", "pw-wrap", p().widgetHtml({ variant: "page" }));
        if (!wrap.firstChild) { wrap = nextCard(); }
        bodyEl.appendChild(wrap);
        bodyEl.appendChild(ppRow(L("\u0627\u0644\u0627\u0633\u062A\u0645\u0627\u0639", "Listen"), "audio", audioIcons()));
        bodyEl.appendChild(ppRow(L("\u0627\u0644\u062E\u062F\u0645\u0627\u062A", "Services"), "serv", contentButtons()));
        bodyEl.appendChild(ppRow(L("\u0627\u0644\u0635\u0644\u0627\u0629", "Prayer"), "pray", prayerSettingsButtons()));
        bodyEl.appendChild(ppRow(L("\u0627\u0644\u062D\u0643\u0645\u0629", "Wisdom"), "wis", hekamSettingsButtons()));
        bodyEl.appendChild(occasionsStrip());
        var iq = null;                                  // v1.2.117: iqama countdown (set in Adjust Prayer Times)
        try { iq = p().iqama ? p().iqama() : null; } catch (e) { iq = null; }
        if (iq) bodyEl.appendChild(el("div", "pw-night is-on", APL.t("Iqama of {prayer} {left}", { prayer: iq.name, left: p().left(iq.ms) })));
        var nightLine = nightText();                    // v1.2.117: last third of the night (plain text, not a tile: the remote's order is unchanged)
        nightRow = nightLine;       /* v8.7.71: shown in the bottom row, on the right, beside the internet line on the left */

        /* v8.9.108 (review 11/41): ◀ ▶ on a prayer tile changes the iqama minutes and saves it at once, with nothing
           on screen saying so. The line names it, so a press does not surprise anyone. */
        hintEl.textContent = APL.t("OK to choose · Back to cancel") + " · ⏯ " + APL.t("Control Center") +
                             " · " + L("◀ ▶ على بلاطة الصلاة: دقايق الإقامة", "◀ ▶ on a prayer tile: iqama minutes") +
                             " · " + APL.t("OK on an occasion: all occasions") +
                             " · ≈ " + APL.t("estimated until the moon sighting");
        mainHint = hintEl.textContent;
    }

    function buildWeather() {
        bodyEl.innerHTML = "";
        tiles = [];
        var w = APL.weather && APL.weather.get();
        titleEl.textContent = APL.t("Weather Forecast");
        var pName = (APL.weather && APL.weather.placeName && APL.weather.placeName()) || "";
        subEl.textContent = APL.t("Detailed live conditions and 7-day forecast from a public weather service") + (pName ? " · " + pName : "");

        var wapi = APL.weather;
        function retry() {
            if (!wapi) return;
            APL.toast(APL.t("Updating weather…"), true);
            wapi.refresh().then(function () {
                if (!(openFlag && mode === "weather")) return;
                if (wapi.failed()) APL.toast(APL.t("No connection"), true);
                else APL.toast(APL.t("Weather updated successfully"), true);
                render();
            });
        }
        /* v1.2.99: no data at all: say why, and offer to try again (it was "loading" for ever) */
        if (!w) {
            var offline = !!(wapi && wapi.failed());
            var empty = el("div", "aplx-list",
                '<div class="aplx-row' + (offline ? " wx-offline" : "") + '"><span class="aplx-row__label">' +
                (offline ? APL.t("Can't reach the weather service. Check the internet and try again.") : APL.t("Weather data loading…")) +
                "</span></div>");
            var rr = el("div", "aplx-row wx-retry", '<span class="aplx-row__label">↻ ' + APL.t("Retry") + "</span>");
            rr.addEventListener("click", retry);
            tiles.push({ el: rr, run: retry });
            empty.appendChild(rr);
            bodyEl.appendChild(empty);
            hintEl.textContent = APL.t("OK to retry · Back to return");
            /* the very first visit, before the launcher has tried at all: try now (once; a failure sets the flag) */
            if (wapi && !wapi.busy() && !wapi.failed()) {
                setTimeout(function () {
                    wapi.refresh().then(function () { if (openFlag && mode === "weather") render(); });
                }, 50);
            }
            return;
        }

        /* data on the screen but the last try failed, or it is old: say so, with the time of the data */
        if (wapi && (wapi.failed() || Date.now() - w.at > 7200000)) {
            var stale = el("div", "aplx-list",
                '<div class="aplx-row wx-offline"><span class="aplx-row__label">' +
                APL.t("No connection · last updated {time}", { time: wapi.clock(w.at) }) + "</span></div>");
            bodyEl.appendChild(stale);
        }

        var mainRow = el("div", "aplx-cards");
        var curText = APL.lang === "ar" ? w.textAr : TX(w.textEn);
        var curCard = card(
            APL.t("Current Weather"),
            w.icon + ' <span dir="ltr">' + dg(w.temp) + "°</span>",
            curText + (w.apparent !== undefined ? " · " + APL.t("Feels like {t}", { t: APL.deg(w.apparent) }) : ""),
            function () {
                APL.toast(APL.t("Updating weather…"), true);
                if (APL.weather) APL.weather.refresh().then(render);
            },
            { cls: "aplx-badge--on", text: APL.t("Live") }
        );
        curCard.classList.add("wx-cur");
        mainRow.appendChild(curCard);

        var humCard = card(
            APL.t("Humidity"),
            (w.humidity !== undefined ? '<span dir="ltr">' + dg(w.humidity) + "%</span>" : "—"),
            APL.t("Relative air humidity"),
            function () {}
        );
        mainRow.appendChild(humCard);

        var windCard = card(
            APL.t("Wind"),
            (w.wind !== undefined ? '<span dir="ltr">' + dg(w.wind) + " " + (APL.weather && APL.weather.windUnit ? APL.weather.windUnit() : "km/h") + "</span>" : "—"),
            APL.t("Surface wind speed"),
            function () {}
        );
        mainRow.appendChild(windCard);

        var refCard = card(
            APL.t("Refresh"),
            "↻",
            APL.t("Update weather now"),
            function () {
                APL.toast(APL.t("Updating weather…"), true);
                if (APL.weather) {
                    APL.weather.refresh().then(function () {
                        APL.toast(APL.t("Weather updated successfully"), true);
                        render();
                    });
                }
            }
        );
        mainRow.appendChild(refCard);
        bodyEl.appendChild(mainRow);

        if (w.days && w.days.length) {
            var fHead = el("h2", "praynext__label wx-head", APL.t("7-Day Forecast"));
            bodyEl.appendChild(fHead);
            var fList = el("div", "aplx-list wx-list");
            var gMin = 99, gMax = -99, DROP = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5C9 7 6 10.2 6 14.2a6 6 0 0 0 12 0C18 10.2 15 7 12 2.5z"/></svg>';
            w.days.forEach(function (d) { if (d.min < gMin) gMin = d.min; if (d.max > gMax) gMax = d.max; });
            var span = Math.max(1, gMax - gMin);
            w.days.forEach(function (d, i) {
                var dText = APL.lang === "ar" ? d.textAr : TX(d.textEn), dayA = String(d.date), dayB = "";
                var dm = /^(\d{4})-(\d{2})-(\d{2})/.exec(dayA);
                if (dm && APL.islamic) {
                    try {
                        var g = APL.islamic.gregorian(new Date(+dm[1], +dm[2] - 1, +dm[3]));
                        dayA = i === 0 ? APL.t("Today") : i === 1 ? APL.t("Tomorrow") : g.weekday;
                        dayB = g.day + " " + g.month;
                    } catch (e) {}
                }
                var left = Math.round((d.min - gMin) / span * 100), wid = Math.max(8, Math.round((d.max - d.min) / span * 100));
                var row = el("div", "aplx-row wx-row",
                    '<div class="wx-day"><span class="wx-day__n">' + dayA + '</span><span class="wx-day__d">' + dg(dayB) + "</span></div>" +
                    '<span class="wx-ico">' + d.icon + "</span>" +
                    '<span class="wx-txt">' + dText + "</span>" +
                    '<span dir="ltr" class="wx-meta wx-rain' + (d.rainProb >= 50 ? " is-wet" : "") + '">' + DROP + dg(d.rainProb) + "%</span>" +
                    '<span dir="ltr" class="wx-meta wx-uv">UV ' + dg(Math.round(d.uv)) + "</span>" +
                    '<span class="wx-range"><span class="wx-lo">' + dg(d.min) + '°</span><span class="wx-track"><i style="margin-inline-start:' + left + "%;width:" + wid + '%"></i></span><span class="wx-hi">' + dg(d.max) + "°</span></span>"
                );
                (function (idx) {
                    var go = function () { openWxDay(idx); };
                    row.addEventListener("click", go);
                    tiles.push({ el: row, run: go });
                })(i);
                fList.appendChild(row);
            });
            bodyEl.appendChild(fList);
        }

        hintEl.textContent = APL.t("OK on a day: hour by hour") + " · " + APL.t("Back to return") + " · " + APL.t("OK on Refresh to update live weather");
    }

    function openWeather() {
        mainReturn = focusIndex;
        mode = "weather";
        focusIndex = 0;
        render();
    }

    /* ---------- v1.2.99: the hours of one day (OK on a day of the forecast) ---------- */
    function hourText(t) {
        var h = parseInt(String(t).slice(0, 2), 10) || 0;
        if (sys.pref("clockFormat") === "24") return dg((h < 10 ? "0" : "") + h + ":00");
        return dg((h % 12) || 12) + " " + (h < 12 ? (APL.lang === "ar" ? "ص" : "AM") : (APL.lang === "ar" ? "م" : "PM"));
    }
    function openWxDay(i) {
        var w = APL.weather && APL.weather.get();
        if (!w) return;
        if (!w.hoursAll || !w.hoursAll.length) {
            APL.toast(APL.t("Refresh the weather to see the hours"), true);
            if (APL.weather) APL.weather.refresh().then(function () { if (openFlag && mode === "weather") render(); });
            return;
        }
        wxDay = i;
        wxReturn = focusIndex;
        mode = "wxday";
        /* today: the remote starts on the hour it is now */
        var d = w.days && w.days[i], list = d ? w.hoursAll.filter(function (x) { return x.d === d.date; }) : [], at = 0;
        if (i === 0 && w.curTime) {
            var nowH = w.curTime.slice(11, 13);
            list.forEach(function (x, k) { if (x.t.slice(0, 2) === nowH) at = k; });
        }
        focusIndex = at;
        render();
    }
    function buildWxDay() {
        bodyEl.innerHTML = "";
        tiles = [];
        var w = APL.weather && APL.weather.get();
        var d = w && w.days && w.days[wxDay];
        titleEl.textContent = APL.t("Hourly Forecast");
        var pName = (APL.weather && APL.weather.placeName && APL.weather.placeName()) || "";
        var dayName = "", dm = d && /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d.date));
        if (dm && APL.islamic) {
            try {
                var g = APL.islamic.gregorian(new Date(+dm[1], +dm[2] - 1, +dm[3]));
                dayName = (wxDay === 0 ? APL.t("Today") : wxDay === 1 ? APL.t("Tomorrow") : g.weekday) + " " + dg(g.day) + " " + g.month;
            } catch (e) {}
        }
        subEl.textContent = dayName + (pName ? " · " + pName : "");
        var list = d ? w.hoursAll.filter(function (x) { return x.d === d.date; }) : [];
        var DROP = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5C9 7 6 10.2 6 14.2a6 6 0 0 0 12 0C18 10.2 15 7 12 2.5z"/></svg>';
        var nowKey = w && w.curTime ? w.curTime.slice(0, 13) : "";
        var fList = el("div", "aplx-list wx-list");
        list.forEach(function (x) {
            var desc = APL.weather.describe(x.code), past = nowKey && (x.d + "T" + x.t.slice(0, 2)) < nowKey;
            var row = el("div", "aplx-row wx-row" + (past ? " is-past" : ""),
                '<div class="wx-day"><span class="wx-day__n">' + hourText(x.t) + "</span></div>" +
                '<span class="wx-ico">' + desc.icon + "</span>" +
                '<span class="wx-txt">' + (APL.lang === "ar" ? desc.ar : desc.en) + "</span>" +
                '<span dir="ltr" class="wx-meta wx-rain' + (x.rain >= 50 ? " is-wet" : "") + '">' + DROP + dg(x.rain) + "%</span>" +
                '<span class="wx-meta wx-hum">' + APL.t("Humidity") + " " + dg(x.hum) + "%</span>" +
                '<span dir="ltr" class="wx-temp">' + dg(x.temp) + "°</span>");
            tiles.push({ el: row, run: function () {} });
            fList.appendChild(row);
        });
        bodyEl.appendChild(fList);
        hintEl.textContent = APL.t("Back to return");
    }

    function weatherText() {
        var w = APL.weather && APL.weather.get();
        if (!w) return "—";
        return w.icon + " " + APL.deg(w.temp) + " " + (APL.lang === "ar" ? w.textAr : TX(w.textEn));
    }

    /* v8.7.28: the city for the prayer times AND the weather: first the country, then its cities. */
    function openCity() {
        mainReturn = focusIndex;
        mode = "city";
        cityCC = null;
        focusIndex = 0;
        render();
    }
    function countryLabel(cc) { return (global.APL_COUNTRY_NAME && global.APL_COUNTRY_NAME(cc)) || cc; }
    function buildCountries() {
        bodyEl.innerHTML = "";
        tiles = [];
        titleEl.textContent = APL.t("Choose Country");
        subEl.textContent = p().cityName();
        var list = el("div", "aplx-list"), seen = {}, groups = [], curKey = p().cityKey(), curCc = (global.APL_CITY(curKey) || {}).cc, cu = global.APL_CITY_CUSTOM && global.APL_CITY_CUSTOM();
        (global.APL_CITIES || []).forEach(function (c) {
            if (!seen[c.cc]) { seen[c.cc] = { cc: c.cc, n: 0, name: countryLabel(c.cc) }; groups.push(seen[c.cc]); }
            seen[c.cc].n++;
        });
        groups.sort(function (a, b) {
            if (a.cc === "EG") return -1;
            if (b.cc === "EG") return 1;
            return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
        });
        function add(label, sub, on, run) {
            var row = el("div", "aplx-row",
                '<div class="aplx-row__main"><span class="aplx-row__label">' + label + "</span>" +
                '<span class="aplx-row__sub">' + sub + "</span></div>" +
                (on ? '<span class="aplx-badge aplx-badge--on">' + APL.t("On") + "</span>" : ""));
            row.addEventListener("click", run);
            tiles.push({ el: row, run: run });
            list.appendChild(row);
        }
        if (cu) add("\u2605 " + (cu.en || cu.ar), APL.t("Your searched city") + (cu.cc ? " \u00b7 " + countryLabel(cu.cc) : ""), curKey === "custom", function () { choose("custom"); });
        groups.forEach(function (g) {
            add(g.name, APL.t("{n} cities", { n: g.n }), g.cc === curCc && curKey !== "custom", function () { cityCC = g.cc; focusIndex = 0; render(); });
        });
        bodyEl.appendChild(list);
        hintEl.textContent = APL.t("OK to choose · Back to cancel");
    }
    function buildCity() {
        if (!cityCC) { buildCountries(); return; }
        bodyEl.innerHTML = "";
        tiles = [];
        titleEl.textContent = countryLabel(cityCC);
        subEl.textContent = (APL.prayer && APL.prayer.methodNote ? APL.prayer.methodNote() : APL.t("Prayer times: Egyptian General Authority of Survey. Timezone Africa/Cairo."));
        var list = el("div", "aplx-list");
        (global.APL_CITIES || []).filter(function (c) { return c.cc === cityCC; }).forEach(function (c) {
            var on = c.key === p().cityKey();
            var row = el("div", "aplx-row",
                '<div class="aplx-row__main"><span class="aplx-row__label">' + (APL.lang === "ar" ? c.ar : c.en) + "</span>" +
                '<span class="aplx-row__sub num">' + c.lat.toFixed(3) + ", " + c.lon.toFixed(3) + "</span></div>" +
                (on ? '<span class="aplx-badge aplx-badge--on">' + APL.t("On") + "</span>" : ""));
            row.addEventListener("click", function () { choose(c.key); });
            tiles.push({ el: row, run: function () { choose(c.key); } });
            list.appendChild(row);
        });
        bodyEl.appendChild(list);
        hintEl.textContent = APL.t("OK to choose · Back to cancel");
    }

    function choose(key) {
        p().setCity(key);
        cityCC = null;
        mode = "main"; focusIndex = mainReturn;
        render();
        if (APL.toast) APL.toast(p().cityName(), true);
    }

    /* The main Prayer and Quran page is visually a 3 × 4 card grid, but its
       action list intentionally starts with Radio (then the second row) before
       the visually first occasions row. Geometry-only focus therefore becomes
       unreliable as cards are redrawn or the page scrolls. Route vertical keys
       by the visible rows; LEFT/RIGHT remain the standard geometric behaviour. */
    function moveVertical(code) {
        if (mode === "adjust" && nav && tiles.length && (code === APL.KEY.LEFT || code === APL.KEY.RIGHT)) {
            var tl = tiles[nav.index];
            if (tl && tl.key) { p().setAdj(tl.key, p().adjOf(tl.key) + (code === APL.KEY.RIGHT ? 1 : -1)); if (APL.sound) APL.sound.tick(); }
            else if (tl && tl.iqama) { p().setIqama(tl.iqama, p().iqamaOf(tl.iqama) + (code === APL.KEY.RIGHT ? 1 : -1)); if (APL.sound) APL.sound.tick(); }
            return true;
        }
        if (mode === "dhikr-info") return code === APL.KEY.LEFT || code === APL.KEY.RIGHT || code === APL.KEY.UP || code === APL.KEY.DOWN;
        if (mode === "tasbih") {
            var fwd = APL.lang === "ar" ? APL.KEY.LEFT : APL.KEY.RIGHT, bwd = APL.lang === "ar" ? APL.KEY.RIGHT : APL.KEY.LEFT;
            if (code === fwd || code === APL.KEY.DOWN) { tsMove(1); return true; }
            if (code === bwd || code === APL.KEY.UP) { tsMove(-1); return true; }
            return false;
        }
        if (mode === "adhkar" && nav && tiles.length) {
            if (code === APL.KEY.LEFT || code === APL.KEY.RIGHT) {
                if (nav.index < NT) {
                    var nextTab = nav.index + ((code === APL.KEY.RIGHT) === (APL.lang === "ar") ? -1 : 1);
                    if (nextTab >= 0 && nextTab < NT) {
                        nav.focus(nextTab);
                        if (APL.sound) APL.sound.tick();
                    }
                } else {
                    var ci = ADH_TABS.indexOf(adhkarTab);
                    if (ci < 0) ci = 0;
                    ci = (ci + ((code === APL.KEY.RIGHT) === (APL.lang === "ar") ? -1 : 1) + ADH_TABS.length) % ADH_TABS.length;
                    adhkarTab = ADH_TABS[ci];
                    focusIndex = ci;
                    if (APL.sound) APL.sound.tick();
                    render();
                }
                return true;
            }
            if (code === APL.KEY.UP) {
                if (nav.index <= 0) return true;
                if (nav.index === NT) {
                    nav.focus(ADH_TABS.indexOf(adhkarTab) >= 0 ? ADH_TABS.indexOf(adhkarTab) : ADH_TABS.length);
                } else if (nav.index > NT) {
                    nav.focus(nav.index - 1);
                }
                if (APL.sound) APL.sound.tick();
                return true;
            }
            if (code === APL.KEY.DOWN) {
                if (nav.index < NT) {
                    if (nav.tiles.length > NT) nav.focus(NT);
                } else if (nav.index < nav.tiles.length - 1) {
                    nav.focus(nav.index + 1);
                }
                if (APL.sound) APL.sound.tick();
                return true;
            }
            return false;
        }
        if ((mode === "main" || mode === "adhkar-home") && nav && nav.tiles && nav.tiles.length &&
            (code === APL.KEY.UP || code === APL.KEY.DOWN || code === APL.KEY.LEFT || code === APL.KEY.RIGHT)) {
            /* v7.0.1: all four arrows follow the VISIBLE rows. The tiles are clustered by their vertical centre
               (so a wrapped row is two rows, and a focused tile that grows does not change its row); inside a row
               LEFT/RIGHT go to the neighbour by on-screen x (correct in RTL too) and STOP at the row's end instead of
               jumping to another row; UP/DOWN go to the tile of the next row nearest in x. The key is always used up. */
            var items = [], i, j, rows = [], cur = -1, r, c, dir;
            for (i = 0; i < nav.tiles.length; i++) {
                var b = nav.tiles[i].getBoundingClientRect(), cy = b.top + b.height / 2, host = nav.tiles[i].parentNode;
                /* v7.2.0: the two small stacked buttons belong to the row of the icon tiles (not a row of their own) */
                if (nav.tiles[i].classList && nav.tiles[i].classList.contains("pw-ic--mini") && host && host.parentNode) {
                    var hb = host.parentNode.getBoundingClientRect(); cy = hb.top + hb.height / 2;
                }
                /* v8.8.3: the 2x2 service grid (svc-cell) is one visual row with the occasion cards, so its
                   four buttons join the cards' row instead of forming two rows of their own above and below it */
                if (nav.tiles[i].classList && nav.tiles[i].classList.contains("svc-mini") && host) {
                    var sc = host.getBoundingClientRect(); cy = sc.top + sc.height / 2;
                }
                items.push({ i: i, x: b.left + b.width / 2, y: cy, ry: b.top, yy: b.top + b.height / 2 });
            }
            items.slice().sort(function (a, b2) { return a.y - b2.y; }).forEach(function (t) {
                var last = rows[rows.length - 1];
                if (last && Math.abs(t.y - last.y) < 22) last.t.push(t);
                else rows.push({ y: t.y, t: [t] });
            });
            rows.forEach(function (row) { row.t.sort(function (a, b2) { return (Math.abs(a.x - b2.x) > 6 ? a.x - b2.x : 0) || (b2.ry - a.ry); }); });      /* v8.7.70: tiles in the same column (the two small stacked buttons) tie even when sub-pixel layout differs */
            for (r = 0; r < rows.length && cur < 0; r++) {
                for (c = 0; c < rows[r].t.length; c++) if (rows[r].t[c].i === nav.index) { cur = r; break; }
            }
            if (cur < 0) return true;
            if (code === APL.KEY.LEFT || code === APL.KEY.RIGHT) {
                for (c = 0; c < rows[cur].t.length; c++) if (rows[cur].t[c].i === nav.index) break;
                dir = code === APL.KEY.LEFT ? -1 : 1;
                /* v8.8.3: move by screen columns, not flat order. The 2x2 service grid and the stacked mini
                   buttons put two tiles in one column; a horizontal key must jump the whole column and land
                   on the tile nearest in height, never on the tile stacked under or over the current one. */
                var me2 = rows[cur].t[c], sideX = 0, h, t2;
                for (h = 0; h < rows[cur].t.length; h++) {
                    t2 = rows[cur].t[h];
                    var dx = t2.x - me2.x, adx = Math.abs(dx);
                    if ((dir < 0 && dx > -6) || (dir > 0 && dx < 6)) continue;   /* not strictly on that side */
                    if (!sideX || adx < Math.abs(sideX) - 6) sideX = dx;         /* the nearest column that way */
                }
                var nx = null;
                if (sideX) {
                    for (h = 0; h < rows[cur].t.length; h++) {
                        t2 = rows[cur].t[h];
                        if (Math.abs(t2.x - (me2.x + sideX)) > 6) continue;      /* that column only */
                        if (!nx || Math.abs(t2.yy - me2.yy) < Math.abs(nx.yy - me2.yy) || (Math.abs(t2.yy - me2.yy) === Math.abs(nx.yy - me2.yy) && t2.ry < nx.ry)) nx = t2;   /* same height wins, then the upper tile */
                    }
                }
                if (nx) { nav.focus(nx.i); if (APL.sound) APL.sound.tick(); return true; }
                /* v8.9.281: at the row's end the arrow wraps to the far end of the SAME row (it used to stop dead
                   there, so the last column of every row was a wall). Still one visible row: it never jumps to
                   another row, and the far column's tile nearest in height wins, exactly like the step above. */
                var farX = null;
                for (h = 0; h < rows[cur].t.length; h++) {
                    t2 = rows[cur].t[h];
                    if (t2.i === nav.index) continue;
                    if (farX === null || (dir < 0 ? t2.x > farX : t2.x < farX)) farX = t2.x;
                }
                var far = null;
                if (farX !== null) {
                    for (h = 0; h < rows[cur].t.length; h++) {
                        t2 = rows[cur].t[h];
                        if (t2.i === nav.index || Math.abs(t2.x - farX) > 6) continue;
                        if (!far || Math.abs(t2.yy - me2.yy) < Math.abs(far.yy - me2.yy)) far = t2;
                    }
                }
                if (far) { nav.focus(far.i); if (APL.sound) APL.sound.tick(); }
                else if (APL.sound && APL.sound.edge) APL.sound.edge();
                return true;
            }
            dir = code === APL.KEY.UP ? -1 : 1;
            /* v8.8.3: inside the service grid UP/DOWN move within the grid's own column first
               (top-left to bottom-left and so on); only the outer edge leaves the grid.
               With a 5th service card the grid has 3 rows, so the match is the NEAREST tile in
               the column, not the first in DOM order (before: the first match won, and the 5th
               card jumped two rows up). */
            var curTile = nav.tiles[nav.index];
            if (curTile && curTile.classList && curTile.classList.contains("svc-mini")) {
                var meR = curTile.getBoundingClientRect(), meX = meR.left + meR.width / 2, meY = meR.top + meR.height / 2, sib = -1, sibDy = 0;
                for (var s2 = 0; s2 < nav.tiles.length; s2++) {
                    var st2 = nav.tiles[s2];
                    if (s2 === nav.index || !st2.classList || !st2.classList.contains("svc-mini")) continue;
                    var sr = st2.getBoundingClientRect(), sy = sr.top + sr.height / 2;
                    if (Math.abs(sr.left + sr.width / 2 - meX) > 6) continue;
                    if ((dir < 0 && sy < meY - 6) || (dir > 0 && sy > meY + 6)) {
                        var dy = Math.abs(sy - meY);
                        if (sib < 0 || dy < sibDy) { sib = s2; sibDy = dy; }
                    }
                }
                if (sib >= 0) { nav.focus(sib); if (APL.sound) APL.sound.tick(); return true; }
            }
            var tr = rows[cur + dir];
            if (tr) {
                var me = items[nav.index], best = tr.t[0];
                for (j = 1; j < tr.t.length; j++) if (Math.abs(tr.t[j].x - me.x) < Math.abs(best.x - me.x)) best = tr.t[j];
                nav.focus(best.i);
                if (cur + dir === 0 && bodyEl) bodyEl.scrollTop = 0;        // the first row: show the widget and the title again
                if (APL.sound) APL.sound.tick();
            } else if (APL.sound && APL.sound.edge) APL.sound.edge();
            return true;
        }
        if (mode === "stations" && nav && tiles.length && stationsKey(code)) return true;
        if (!nav || !nav.tiles || !nav.tiles.length || (code !== APL.KEY.UP && code !== APL.KEY.DOWN)) return false;
        var delta = code === APL.KEY.UP ? -1 : 1;
        /* City, occasions, weather and hekam use true vertical lists. */
        if (mode === "city" || mode === "events" || mode === "weather" || mode === "wxday" || mode === "adjust" || mode === "sleep" || mode === "stations" || mode === "hekam" || mode === "hekam-items" || mode === "hekam-random") {
            var next = nav.index + delta;
            if (next >= 0 && next < nav.tiles.length) {
                nav.focus(next);
                if (APL.sound) APL.sound.tick();
            }
            return true;
        }
        return false;
    }

    /* v1.2.116: the two recordings kept outside the package (js/audio-pack.js) */
    function audioBtn(id, ico, label) {
        var a = APL.audioPack, st = a ? a.state() : {};
        var on = !!(st.id === id && (st.playing || st.preparing || st.paused));
        var mark = on ? (st.playing ? " \u25B6" : (st.paused ? " \u23F8" : " \u2026")) : "";
        return actBtn(ico, label + mark, on, function () { toggleAudio(id); });
    }
    /* v7.2.0: two half-size buttons, one above the other, between the Al-Kahf and the Eid Takbeer tiles */
    /* v8.7.22: English text for strings that were written in Arabic only */
    var HK_D = {
        "رجوع للقائمة الرئيسية": "Back to the main list",
        "مادة وفائدة": "items",
        "باب": "chapters",
        "OK لفتح القسم وقراءة الحكم · حكمة عشوائية · رجوع للصلاة والقرآن": "OK to open the section and read · random wisdom · Back to Prayer & Quran",
        "حكم ومواعظ الكلم الطيب": "Wisdom & Sermons (Kalem Tayeb)",
        "موسوعة الحكم والمواعظ والفوائد والأقوال المأثورة · أوفلاين بالكامل (٣٥ ألف مادة عبر ٥٣ قسماً)": "Encyclopedia of wisdom, sermons, benefits and sayings · fully offline (35 thousand items in 53 sections) · text in Arabic",
        "حكمة اليوم العشوائية": "Random wisdom",
        "جارٍ قراءة قائمة الأقسام من الحزمة…": "Reading the section list from the package…",
        "◄ رجوع للأقسام": "◄ Back to sections",
        "جارٍ تحميل المواد والفوائد أوفلاين…": "Loading the items offline…",
        "رجوع لقائمة الأقسام": "Back to the section list",
        "السابقة ►": "◄ Previous",
        "▲▼ للتمرير · ◄ المزيد للصفحة التالية · رجوع للأقسام": "▲▼ scroll · ◄ More for the next page · Back to sections",
        "حكمة اليوم · الكلم الطيب": "Wisdom of the day · Kalem Tayeb",
        "مقتطفات مختارة من أقوال أئمة السلف وحكم العلماء والمواعظ": "Selected sayings of the early imams, wisdom of scholars and sermons (text in Arabic)",
        "حكمة أخرى": "Another one",
        "تصفح كل الأقسام": "Browse all sections",
        "جارٍ تحميل المقتطفات…": "Loading the excerpts…",
        "رجوع للصلاة والقرآن": "Back to Prayer & Quran",
        "الكلم الطيب": "Kalem Tayeb",
        "OK لتغيير الحكمة · لتصفح الأقسام الـ ٥٣ · رجوع للخروج": "OK for another one · browse the 53 sections · Back to exit",
        "عرض كامل بالرئيسية": "Full width on Home",
        "آية اليوم": "Verse of the day",
        "آية وتفسير": "Verse and tafsir",
        "حكمة اليوم": "Wisdom of the day",
        "مناسبتي القادمة": "My next occasion",
        "المناسبات": "Occasions",
        "يعرض: ": "Shows: ",
        "ويدجت الحكمة: ": "Wisdom widget: ",
        "شغال": "On",
        "مغلق": "Off",
        "تم تفعيل ويدجت الحكمة على الرئيسية": "Wisdom widget turned on for Home",
        "تم إيقاف ويدجت الحكمة": "Wisdom widget turned off",
        "المحتوى: ": "Content: ",
        "محتوى الويدجت: ": "Widget content: ",
        "حكمة بس": "Wisdom only",
        "أحاديث بس": "Hadith only",
        "الحكمة + الحديث": "Wisdom + hadith",
        "فوق التطبيقات": "Above the apps",
        "أعلى المنتصف": "Top center",
        "أعلى اليمين": "Top right",
        "أعلى اليسار": "Top left",
        "أسفل المنتصف": "Bottom center",
        "أسفل اليمين": "Bottom right",
        "أسفل اليسار": "Bottom left",
        "بشريط الصلاة": "On the prayer strip",
        "الموضع: ": "Position: ",
        "الحجم: ⁦": "Size: ⁦",
        "ذهبي ملكي": "Royal gold",
        "أبيض كريستال": "Crystal white",
        "أزرق سماوي": "Sky blue",
        "موف المجرة": "Galaxy purple",
        "أخضر فسفوري": "Neon green",
        "تدرّج بنفسجي وردي": "Purple-pink gradient",
        "اللون: ": "Color: ",
        "لون خط الحكمة: ": "Wisdom text color: "
    };
    function HK(s) { return (APL.lang !== "ar" && Object.prototype.hasOwnProperty.call(HK_D, s)) ? TX(HK_D[s]) : s; }

    function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */
    function L(ar, en) { return APL.lang === "ar" ? ar : TX(en); }
    function LT(v, a, b) { return APL.lang === "ar" ? v[a] : TX(v[b]); }
    function miniBtn(ico, label, run) {
        var b = el("div", "pw-ic pw-ic--mini", (ACT_ICO[ico] || "") + "<span>" + label + "</span>");
        b.addEventListener("click", run);
        tiles.push({ el: b, run: run });
        return b;
    }
    function audioRun(promise) {
        promise.then(function () { render(); }, function (e) {
            var m = e && e.message;
            if (m === "stopped") return;
            if (APL.toast) {
                APL.toast(e && e.noFile
                    ? (e.triedOnline ? APL.t("Not found on the TV, and the online recording would not play. Check the internet, or copy the file into a folder named APL-Audio.") : APL.t("File not found. Copy it into a folder named APL-Audio on the TV or on a USB stick."))
                    : APL.t("Could not play the file: {why}", { why: m || "?" }));
            }
            render();
        });
    }
    function kahfMini() {
        var col = el("div", "pw-mini"), a = APL.audioPack;
        if (!a) return null;      /* no audio pack: no empty column, so no reserved gap after Al-Kahf */
        col.appendChild(miniBtn("resume", L("استئناف", "Resume"), function () {
            var st = a.state();
            if (st.id === "kahf" && st.playing) { if (APL.toast) APL.toast(L("سورة الكهف شغّالة دلوقتي", "Al-Kahf is playing now"), true); return; }
            if (APL.toast) APL.toast(a.hasResume("kahf") ? L("بنكمّل سورة الكهف من آخر مكان…", "Resuming Al-Kahf…") : L("مفيش مكان محفوظ، هتبدأ من الأول…", "No saved place, starting from the beginning…"), true);
            audioRun(a.resume("kahf"));
        }));
        col.appendChild(miniBtn("restart", L("من الأول", "Restart"), function () {
            if (APL.toast) APL.toast(L("سورة الكهف من الأول…", "Al-Kahf from the beginning…"), true);
            audioRun(a.restart("kahf"));
        }));
        return col;
    }
    function toggleAudio(id) {
        var a = APL.audioPack;
        if (!a) return;
        var st = a.state();
        if (st.id === id && (st.playing || st.preparing || st.paused)) {
            a.stop().then(function () { if (APL.toast) APL.toast(APL.t("Stopped"), true); render(); });
            return;
        }
        if (APL.toast) APL.toast(APL.t("Opening {name}\u2026", { name: APL.t(a.items[id].name) }), true);
        a.play(id).then(function () { render(); }, function (e) {
            var m = e && e.message;
            if (m === "stopped") return;
            if (APL.toast) {
                APL.toast(e && e.noFile
                    ? (e.triedOnline ? APL.t("Not found on the TV, and the online recording would not play. Check the internet, or copy the file into a folder named APL-Audio.") : APL.t("File not found. Copy it into a folder named APL-Audio on the TV or on a USB stick."))
                    : APL.t("Could not play the file: {why}", { why: m || "?" }));
            }
            render();
        });
    }

    /* v8.7.65: long OK on the Radio tile opens the list of Quran radio stations (js/radio-stations.js) */
    var stationReturn = 0, mainHint = "", stFilter = "", stLang = false, stQuiet = false, stRowStart = 2, stTop = 2, stActiveChip = 2, stChipsEl = null, stListEl = null;
    var AR_ORDER = "ابتثجحخدذرزسشصضطظعغفقكلمنهوىي";
    function arNorm(c) { return /[\u0623\u0625\u0622\u0671]/.test(c) ? "\u0627" : (c === "\u0629" ? "\u0647" : c); }
    function stLetter(o, ar) {
        var n = String((ar ? o.ar : (o.en || o.ar)) || "").replace(/^\s+/, "");
        if (!n) return "";
        return ar ? arNorm(n.charAt(0)) : n.charAt(0).toUpperCase();
    }
    function letterRank(c, ar) {
        var i = ar ? AR_ORDER.indexOf(c) : "ABCDEFGHIJKLMNOPQRSTUVWXYZ".indexOf(c);
        return i < 0 ? 100 + c.charCodeAt(0) : i;
    }
    function stationName(st) {
        var cur = st && st.id ? st : null;
        return cur ? (APL.lang === "ar" ? cur.ar : (cur.en || cur.ar)) : "";
    }
    function openStations() {
        if (!APL.radioStations || !APL.radioStations.list.length) return;
        stationReturn = focusIndex;
        mode = "stations";
        stFilter = "";
        stLang = false;
        focusIndex = 0;
        render();
        if (APL.tip) APL.tip("tipRadioFav", "تلميح: اضغط OK مطولاً على أي إذاعة لإضافتها للمفضلة", "Tip: hold OK on a station to add it to your favourites");
        /* v8.7.68: the list always opens on the original radio button (the playing station is marked with a tick) */
        nav.focus(0);
    }
    /* v8.7.92: favourite stations (no limit, v8.7.96): hold OK on a station to add or remove it; they sit beside the original radio button */
    function favList() {
        var a = sys.pref("radioFavs"), out = [], S = APL.radioStations;
        if (!Array.isArray(a)) return out;
        for (var i = 0; i < a.length; i++) if (typeof a[i] === "string" && S && S.get(a[i]) && out.indexOf(a[i]) < 0) out.push(a[i]);
        return out;
    }
    function toggleFav(id) {
        var ar = APL.lang === "ar", f = favList(), at = f.indexOf(id), idx = nav ? nav.index : 0, top0 = stTop;
        if (at >= 0) {
            f.splice(at, 1);
            if (APL.toast) APL.toast(ar ? "اتشالت من المفضلة" : TX("Removed from favourites"), true);
        } else {
            f.push(id);
            if (APL.toast) APL.toast(ar ? "اتضافت للمفضلة" : TX("Added to favourites"), true);
        }
        sys.setPref("radioFavs", f);
        var delta = (2 + f.length) - top0;
        focusIndex = idx >= top0 ? idx + delta : Math.min(idx, 1);
        render();
    }
    function pickStation(id) {
        var r = APL.radio, prev = sys.pref("radioStation") || "", rs = null;
        /* v8.7.71: OK again on the station that is playing stops the radio (another station switches as before) */
        try { rs = r && r.state ? r.state() : null; } catch (e0) { rs = null; }
        if (r && (id || "") === prev && rs && (rs.playing || rs.starting || rs.wanted)) {
            try { r.stop(); } catch (e1) {}
            if (APL.toast) APL.toast(APL.lang === "ar" ? "تم إيقاف الراديو" : TX("Radio stopped"), true);
            setTimeout(function () { if (openFlag && mode === "main") render(); }, 150);
            return;
        }
        sys.setPref("radioStation", id || "");
        var o = id ? APL.radioStations.get(id) : null;
        var name = o ? stationName(o) : (APL.lang === "ar" ? "إذاعة القرآن الكريم من القاهرة" : TX("Qur'an Cairo"));
        /* v8.7.69: stay in the stations screen: the station starts, the focus stays, and the tick moves to the chosen one */
        var k, t, b;
        for (k = 0; k < tiles.length; k++) {
            t = tiles[k];
            if (t.cairo) t.el.classList.toggle("is-on", !id);
            if (t.sid === undefined) continue;
            b = t.el.querySelector(".aplx-badge");
            if (b) t.el.removeChild(b);
            if (id && t.sid === id) { b = el("span", "aplx-badge aplx-badge--on", "✓"); t.el.appendChild(b); }
        }
        if (!r) return;
        try { r.stop(); } catch (e) {}
        if (APL.toast) APL.toast((APL.lang === "ar" ? "جاري تشغيل: " : TX("Playing: ")) + name + " …", true);
        setTimeout(function () {
            r.play().then(function () { if (openFlag && mode === "main") render(); }, function (e) {
                if (APL.toast) APL.toast((e && e.message) || APL.t("The radio needs the internet."));
                if (openFlag && mode === "main") render();
            });
        }, 400);
    }
    function stRowsFill(list) {
        var ar = APL.lang === "ar", S = APL.radioStations, cur = sys.pref("radioStation") || "", i, o, h, n = 0;
        list.innerHTML = "";
        var favSet = {}; favList().forEach(function (x) { favSet[x] = 1; });
        /* v8.9.104: kids episode lists resume where they stopped; this row restarts them */
        if (!stLang && cur && APL.radioStations.episodic && APL.radioStations.episodic(cur) && APL.radio && APL.radio.episodeInfo) {
            var ep = null;
            try { ep = APL.radio.episodeInfo(cur); } catch (e0) {}
            if (ep) {
                var eo = S.get(cur);
                var rl = el("div", "aplx-row", '<div class="aplx-row__main"><span class="aplx-row__label"></span><span class="aplx-row__sub"></span></div>');
                rl.querySelector(".aplx-row__label").textContent = ar ? "من الأول" : TX("From the beginning");
                rl.querySelector(".aplx-row__sub").textContent = eo ? (ar ? eo.ar : (eo.en || eo.ar)) : "";
                var rrun = function () {
                    try { APL.radio.epReset(cur); } catch (e1) {}
                    var rs2 = null;
                    try { rs2 = APL.radio.state ? APL.radio.state() : null; } catch (e2) {}
                    if (rs2 && (rs2.playing || rs2.starting || rs2.wanted)) {
                        try { APL.radio.stop(); } catch (e3) {}
                        setTimeout(function () {
                            APL.radio.play().then(function () { if (openFlag && mode === "main") render(); }, function () {});
                        }, 400);
                    } else if (openFlag && mode === "main") render();
                };
                rl.addEventListener("click", rrun);
                tiles.push({ el: rl, run: rrun });
                list.appendChild(rl);
                n++;
            }
        }
        function row(label, sub, on, id) {
            var r = el("div", "aplx-row", '<div class="aplx-row__main"><span class="aplx-row__label"></span>' + (sub ? '<span class="aplx-row__sub"></span>' : "") + "</div>" + (on ? '<span class="aplx-badge aplx-badge--on">✓</span>' : ""));
            r.querySelector(".aplx-row__label").textContent = label;
            if (sub) r.querySelector(".aplx-row__sub").textContent = sub;
            var run = function () { pickStation(id); };
            r.addEventListener("click", run);
            if (favSet[id]) { var lb = r.querySelector(".aplx-row__label"); lb.textContent = "\u2605 " + label; }
            tiles.push({ el: r, run: run, sid: id, hold: function () { toggleFav(id); } });
            list.appendChild(r);
            n++;
        }
        if (stLang) {                                   /* v8.7.69: the non-Arabic stations, grouped by language (English first) */
            var G = S.langGroups(), g, q, nm, at;
            for (g = 0; g < G.length; g++) {
                h = el("div", "stn__cat");
                h.textContent = ar ? G[g].ar : G[g].en;
                list.appendChild(h);
                for (q = 0; q < G[g].items.length; q++) {
                    o = G[g].items[q];
                    nm = ar ? o.ar : (o.en || o.ar);
                    at = nm.indexOf(" - ");                   /* the part after the dash (reciter or version), else the kind of station */
                    nm = at > 0 ? nm.slice(at + 3).replace(/^\s+/, "") : (o.id === "kids_bedtime_en" ? nm : (o.id.indexOf("mokhtasr") === 0 ? (ar ? "المختصر في التفسير" : TX("Concise interpretation")) : (ar ? "ترجمة معاني القرآن" : TX("Translation of the meanings"))));
                    row(nm, "", o.id === cur, o.id);
                }
            }
            return;
        }
        for (i = 0; i < S.list.length; i++) {
            o = S.list[i];
            if (S.isForeign(o.id)) continue;                  /* v8.7.69: the non-Arabic stations live under their own button */
            if (stFilter && stLetter(o, ar) !== stFilter) continue;
            var sub2 = "";
            if (S.episodic && S.episodic(o.id) && APL.radio && APL.radio.episodeInfo) {
                var ei = null;
                try { ei = APL.radio.episodeInfo(o.id); } catch (e4) {}
                if (ei) sub2 = (ar ? ("الحلقة " + (ei.i + 1) + " من " + ei.n) : ("Episode " + (ei.i + 1) + " of " + ei.n)) + (ei.name ? ": " + ei.name : "");
            }
            row(ar ? o.ar : (o.en || o.ar), sub2, o.id === cur, o.id);
        }
        if (!n) { h = el("div", "stn__empty"); h.textContent = ar ? "لا توجد إذاعات بهذا الحرف" : TX("No stations for this letter"); list.appendChild(h); }
    }
    /* v8.7.66: focusing a letter filters the stations at once (no OK needed) */
    function stationsFocus(i) {
        var t = tiles[i];
        if (stQuiet || !t || !t.chip || t.letter === stFilter) return;
        stFilter = t.letter;
        stActiveChip = i;
        var k;
        for (k = 0; k < tiles.length; k++) if (tiles[k].chip) tiles[k].el.classList.toggle("is-on", tiles[k].letter === stFilter);
        tiles.length = stRowStart;
        stRowsFill(stListEl);
        stListEl.scrollTop = 0;
        nav.tiles = tiles.map(function (x) { return x.el; });
    }
    /* v8.7.67: a glass panel on one side (the original radio and the letters, big keys) and the stations list beside it */
    function buildStations() {
        bodyEl.innerHTML = "";
        tiles = [];
        var ar = APL.lang === "ar", S = APL.radioStations, cur = sys.pref("radioStation") || "";
        titleEl.textContent = ar ? "إذاعات القرآن الكريم" : TX("Quran radio stations");
        if (APL.listenTime) {      /* v8.7.70: listening time today and this month, beside the title */
            var lb = el("span", "listen-badge", APL.listenTime.badgeText());
            titleEl.appendChild(lb);
        }
        /* v8.7.70: the station that is playing now, beside the timer pill (nothing when no radio plays) */
        try {
            var rs = APL.radio && APL.radio.state ? APL.radio.state() : null;
            if (rs ? (rs.playing && !rs.starting) : (APL.radio && APL.radio.isPlaying && APL.radio.isPlaying())) {
                var cs = S && cur ? S.get(cur) : null;
                var nm = cs ? (ar ? cs.ar : cs.en) : (ar ? "الإذاعة الأصلية · القاهرة" : TX("Original radio \u00B7 Qur'an Cairo"));
                /* v8.7.98: also show which engine is playing it (radio.js already computes state().engine) */
                if (nm) titleEl.appendChild(el("span", "listen-badge listen-badge--now", "\u25B6 " + nm + (rs && rs.engine ? " \u00B7 " + rs.engine : "")));
            }
        } catch (e) {}
        subEl.textContent = stLang ? (ar ? "إذاعات القرآن بلغات أخرى، مرتبة حسب اللغة" : TX("Quran stations in other languages, grouped by language")) : (ar ? "قف على حرف لتصفية الإذاعات، ثم اختر إذاعة واضغط OK" : TX("Move onto a letter to filter, then pick a station and press OK"));
        subEl.style.fontSize = "26px";
        hintEl.style.fontSize = "24px"; hintEl.style.color = ""; hintEl.style.fontWeight = "";
        /* the first letters that really exist among the names, nothing else */
        var seen = {}, letters = [], i, c;
        for (i = 0; i < S.list.length; i++) {
            if (S.isForeign(S.list[i].id)) continue;
            c = stLetter(S.list[i], ar);
            if (c && !seen[c]) { seen[c] = 1; letters.push(c); }
        }
        letters.sort(function (x, y) { return letterRank(x, ar) - letterRank(y, ar); });
        if (stFilter && !seen[stFilter]) stFilter = "";
        var wrap = el("div", "stn");
        var cairo = el("div", "stn__cairo" + (!cur ? " is-on" : ""), (ACT_ICO.radio || "") + "<span></span>");
        cairo.querySelector("span").textContent = ar ? "الإذاعة الأصلية · القاهرة" : TX("Original radio · Qur'an Cairo");
        var cairoRun = function () { pickStation(""); };
        cairo.addEventListener("click", cairoRun);
        tiles.push({ el: cairo, run: cairoRun, cairo: true });
        var top = el("div", "stn__top");
        top.appendChild(cairo);
        var favs = favList();
        stTop = 2 + favs.length;
        favs.forEach(function (fid) {
            var fo = S.get(fid), fb = el("div", "stn__cairo stn__fav" + (fid === cur ? " is-on" : ""), "<span></span>");
            fb.querySelector("span").textContent = "\u2605 " + stationName(fo);
            var frun = function () { pickStation(fid); }, fhold = function () { toggleFav(fid); };
            fb.addEventListener("click", frun);
            tiles.push({ el: fb, run: frun, hold: fhold, fav: true });
            top.appendChild(fb);
        });
        /* v8.7.69: v8.7.96: after the favourites: the non-Arabic stations, grouped by language */
        var langBtn = el("div", "stn__cairo stn__lang" + (stLang ? " is-on" : ""), "<span></span>");
        langBtn.querySelector("span").textContent = ar ? "إذاعات بلغات أخرى" : TX("Non-Arabic stations");
        var langRun = function () {
            if (stLang) { if (tiles.length > stRowStart) nav.focus(stRowStart); return; }
            stLang = true; focusIndex = stTop; render();
        };
        langBtn.addEventListener("click", langRun);
        tiles.push({ el: langBtn, run: langRun, lang: true });
        top.appendChild(langBtn);
        wrap.appendChild(top);
        var chips = el("div", "stn__bar");
        stChipsEl = chips;
        function chip(label, letter) {
            var t = el("div", "stn__key" + (letter ? "" : " stn__key--all") + (stFilter === letter ? " is-on" : ""));
            t.textContent = label;
            var run = function () { if (tiles.length > stRowStart) nav.focus(stRowStart); };
            t.addEventListener("click", function () { var k; for (k = 0; k < tiles.length; k++) if (tiles[k].el === t) { nav.focus(k); break; } });
            if (stFilter === letter) stActiveChip = tiles.length;
            tiles.push({ el: t, run: run, chip: true, letter: letter });
            chips.appendChild(t);
        }
        if (!stLang) {
            chip(ar ? "الجميع" : TX("All"), "");
            for (i = 0; i < letters.length; i++) chip(letters[i], letters[i]);
            wrap.appendChild(chips);
        } else stActiveChip = 1;
        stRowStart = tiles.length;
        stListEl = el("div", "stn__list");
        stRowsFill(stListEl);
        wrap.appendChild(stListEl);
        bodyEl.appendChild(wrap);
        hintEl.textContent = stLang ? (ar ? "الأسهم للتنقل · OK للاختيار · رجوع للقائمة العادية" : TX("Arrows move · OK to choose · Back for the normal list"))
            : (ar ? "الأسهم للتنقل · الحروف تصفّي فوراً · OK للاختيار · اضغط OK مطولاً للمفضلة ★ · رجوع للإلغاء" : TX("Arrows move · letters filter at once · OK to choose · hold OK for favourite ★ · Back to cancel"));
    }
    /* arrows inside the stations screen: the original-radio button, the letter bar (one row), the stations list below */
    function stCenter(node) { var r = node.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    function stationsKey(code) {
        var idx = nav.index, k, best = -1, bd = 1e9, dx;
        var left = code === APL.KEY.LEFT, right = code === APL.KEY.RIGHT, up = code === APL.KEY.UP, down = code === APL.KEY.DOWN;
        if (!(left || right || up || down) || !tiles[idx]) return false;
        function go(i) { if (i >= 0 && i !== idx && i < tiles.length) { nav.focus(i); if (APL.sound) APL.sound.tick(); } }
        if (idx >= stRowStart) {                                       /* in the stations list */
            if (up) go(idx > stRowStart ? idx - 1 : stActiveChip);
            else if (down) go(idx + 1 < tiles.length ? idx + 1 : idx);
            else {                                                     /* v8.7.67: left/right on a station = the next/previous letter (by position, so RTL follows) */
                var from = tiles[stActiveChip] ? stCenter(tiles[stActiveChip].el).x : 0, cand = -1, cd = 1e9;
                for (k = stTop; k < stRowStart; k++) {
                    dx = stCenter(tiles[k].el).x - from;
                    if (left ? dx >= -1 : dx <= 1) continue;
                    if (Math.abs(dx) < cd) { cd = Math.abs(dx); cand = k; }
                }
                if (cand >= 0) {
                    stationsFocus(cand);
                    if (tiles.length > stRowStart) nav.focus(stRowStart);
                    if (APL.sound) APL.sound.tick();
                }
            }
            return true;
        }
        if (idx < stTop) {                                             /* the buttons side by side: the original radio, the non-Arabic stations, the favourites */
            if (down) go(stLang ? stRowStart : stActiveChip);   /* v8.9.97: no letter chips in the non-Arabic view */
            else if (left || right) {
                var me0 = stCenter(tiles[idx].el).x, bo = -1, bdx = 1e9;
                for (k = 0; k < stTop; k++) {
                    if (k === idx) continue;
                    dx = stCenter(tiles[k].el).x - me0;
                    if (left ? dx >= -1 : dx <= 1) continue;
                    if (Math.abs(dx) < bdx) { bdx = Math.abs(dx); bo = k; }
                }
                if (bo >= 0) go(bo);
            }
            return true;
        }
        if (up) { go(0); return true; }                                /* a letter */
        if (down) { if (tiles.length > stRowStart) go(stRowStart); return true; }
        var me = stCenter(tiles[idx].el).x;
        for (k = stTop; k < stRowStart; k++) {                           /* the nearest letter on that side, by position */
            if (k === idx) continue;
            dx = stCenter(tiles[k].el).x - me;
            if (left ? dx >= -1 : dx <= 1) continue;
            if (Math.abs(dx) < bd) { bd = Math.abs(dx); best = k; }
        }
        if (best >= 0) go(best);
        return true;
    }

    function toggleRadio() {
        var r = APL.radio;
        if (!r) return;
        var st = r.state ? r.state() : {};
        var active = r.isPlaying() || st.playing || st.starting || (r.wanted && r.wanted());
        if (active) {
            r.stop();
            if (APL.toast) APL.toast(APL.lang === "ar" ? "تم إيقاف إذاعة القرآن الكريم فوراً" : APL.t("Radio stopped"), true);
            render();
            return;
        }
        if (APL.toast) APL.toast(APL.lang === "ar" ? "جاري تشغيل إذاعة القرآن الكريم…" : APL.t("Opening the radio…"), true);
        r.play().then(function () { render(); }, function (e) {
            if (APL.toast) APL.toast((e && e.message) || APL.t("The radio needs the internet."));
            render();
        });
    }

    /* ---------- build / render ---------- */
    function buildDom() {
        root = el("section", "aplpage aplpage--glass");
        var head = el("div", "aplpage__head");
        var wrap = el("div", "aplpage__titlewrap");
        titleEl = el("h1", "aplpage__title");
        subEl = el("p", "aplpage__sub");
        wrap.appendChild(titleEl); wrap.appendChild(subEl);
        head.appendChild(wrap);
        bodyEl = el("div", "aplpage__body");
        hintEl = el("p", "aplpage__hint");
        root.appendChild(head); root.appendChild(bodyEl); root.appendChild(hintEl);
        netEl = el("div", "aplpage__net"); netL = el("span", "aplpage__netl"); netR = el("span", "aplpage__netr"); netEl.appendChild(netL); netEl.appendChild(netR); root.appendChild(netEl);
        document.body.appendChild(root);
        nav = new APL.Nav({
            onFocus: function (i) {
                focusIndex = i;
                if (mode === "stations") stationsFocus(i);
                /* v8.7.66: a tile with a hint (the Radio tile) shows it in the footer while focused */
                if (mode === "main" && hintEl) {
                    var tt = tiles[i];
                    /* the Radio tile's hint: clear gold text, two font steps larger (17 px to 24 px) */
                    if (tt && tt.hint) { hintEl.textContent = typeof tt.hint === "function" ? tt.hint() : tt.hint; hintEl.style.fontSize = "24px"; hintEl.style.color = "#ffd36b"; hintEl.style.fontWeight = "600"; }
                    else { if (mainHint) hintEl.textContent = mainHint; hintEl.style.fontSize = ""; hintEl.style.color = ""; hintEl.style.fontWeight = ""; }
                }
            },
            onSelect: function (i) { if (tiles[i] && tiles[i].run) tiles[i].run(); },
            canHold: function (i) { return !!(tiles[i] && tiles[i].hold); },
            onLongPress: function (i) { if (tiles[i] && tiles[i].hold) tiles[i].hold(); },
            onKey: moveVertical,
            /* The main Prayer grid has its own visible-row routing. */
            rawArrowKeys: true,
            onBack: function () {
                if (mode === "dhikr-info") { dhikrInfoBack(); return; }
                if (mode === "adhkar-cats") { mode = "adhkar-home"; focusIndex = 0; render(); return; }   /* v8.9.98: no path back into the old reader */
                if (mode === "wxday") { mode = "weather"; focusIndex = wxReturn; render(); return; }
                if (mode === "hekam-items") { mode = "hekam"; focusIndex = hekamReturn; render(); return; }
                if (mode === "hekam-random") { mode = "hekam"; focusIndex = 0; render(); return; }
                if (mode === "stations" && stLang) { stLang = false; focusIndex = 1; render(); return; }      /* v8.7.69: back from the languages to the normal list */
        if (mode === "stations") { mode = "main"; focusIndex = stationReturn; render(); return; }
                if (mode === "hikam-home") { focusIndex = mainReturn; mode = "main"; render(); return; }
                if (mode === "riyad-home") { focusIndex = mainReturn; mode = "main"; render(); return; }
                if (mode === "hekam") { mode = "hikam-home"; focusIndex = hkBarAt(APL.hikam ? APL.hikam.groups.length : HK_BAR_AT + 1); render(); return; }   /* v8.9.143: the same cell, not a fixed 7 */
                if (mode === "city" && cityCC) { cityCC = null; focusIndex = 0; render(); return; }      // v8.7.28: back from a country's cities to the countries
                if (mode === "city" || mode === "events" || mode === "weather" || mode === "adjust" || mode === "sleep" || mode === "adhkar" || mode === "adhkar-home" || mode === "tasbih") {
                    focusIndex = mainReturn;
                    mode = "main";
                    render();
                    return;
                }
                close();
            }
        });
    }

    function render() {
        var keep = Math.min(focusIndex, 999);
        if (hintEl) hintEl.style.cssText = "";   /* the wisdom page enlarges its own hint line */
        /* v8.9.98: a background load can grow the adhkar list under the reader, so remember the dhikr
           they are on by its text, not by its position, and put the highlight back on it after the rebuild. */
        var keepText = null;
        if (mode === "adhkar" && tiles.length && tiles[focusIndex] && tiles[focusIndex].el && tiles[focusIndex].el.querySelector) {
            var kt = tiles[focusIndex].el.querySelector(".adhkar__text");
            if (kt) keepText = (kt.textContent || "").slice(0, 60);
        }
        if (mode !== "stations") { if (subEl) subEl.style.fontSize = ""; if (hintEl) { hintEl.style.fontSize = ""; hintEl.style.color = ""; hintEl.style.fontWeight = ""; } }
        if (mode === "city") buildCity();
        else if (mode === "sleep") buildSleep();
        else if (mode === "stations") buildStations();
        else if (mode === "events") buildEvents();
        else if (mode === "weather") buildWeather();
        else if (mode === "wxday") buildWxDay();
        else if (mode === "adjust") buildAdjust();
        else if (mode === "adhkar") { var tb0 = adhkarTab; mode = "adhkar-home"; render(); openSibhaFor(tb0); }   /* v8.9.98: the old reader is unreachable; anything that lands here opens the tasbih */
        else if (mode === "adhkar-home") buildAdhkarHome();
        else if (mode === "adhkar-cats") buildAdhkarCats();
        else if (mode === "tasbih") buildTasbih();
        else if (mode === "dhikr-info") buildDhikrInfo();
        else if (mode === "hikam-home") buildHikamHome();
        else if (mode === "riyad-home") buildRiyadHome();
        else if (mode === "hekam") buildHekamSections();
        else if (mode === "hekam-items") buildHekamItems();
        else if (mode === "hekam-random") buildHekamRandom();
        else { nightRow = null; buildMain(); }
        if (netEl) {
            var nl = (mode === "main" && APL.dataUsage && APL.dataUsage.weekLine) ? APL.dataUsage.weekLine() : "";
            var nr = (mode === "main" && nightRow) ? nightRow.text : "";
            netL.textContent = nl; netR.textContent = nr;
            netR.className = "aplpage__netr" + (nightRow && nightRow.on ? " is-on" : "");
            netEl.style.display = (nl || nr) ? "" : "none";
        }
        if (keepText) {
            for (var kk = 0; kk < tiles.length; kk++) {
                var kel = tiles[kk].el;
                var kte = (kel && kel.querySelector) ? kel.querySelector(".adhkar__text") : null;
                if (kte && (kte.textContent || "").slice(0, 60) === keepText) { keep = kk; focusIndex = kk; break; }
            }
        }
        stQuiet = true;                      /* v8.7.69: rebuilding the stations screen must not re-filter by the old focus */
        nav.setTiles(tiles.map(function (t) { return t.el; }), true);
        nav.focus(tiles.length ? Math.min(keep, tiles.length - 1) : 0);
        stQuiet = false;
    }

    function open() {
        if (!root) buildDom();
        mode = "main";
        /* v8.9.281: opening the page always starts on the FIRST tile of the FIRST row. focusIndex is a module
           variable that outlives a close, so before this the page reopened on whatever tile was focused last
           (usually the occasions strip at the bottom) and the remote had nowhere to go from there. Callers that
           want another place (openWeather / openHekam / openRiyad) set their mode right after this call. */
        focusIndex = 0;
        openFlag = true;
        if (bodyEl) bodyEl.scrollTop = 0;
        render();
        root.classList.add("is-open");
        document.body.classList.add("has-aplpage");
        APL.pushNav(nav);
        if (p()) p().refresh().then(function () { if (openFlag && mode === "main") render(); });
        // The countdown on the page follows the clock
        clearInterval(tickTimer);
        /* v1.2.96: only the widget is redrawn (not the whole page), and not while the launcher is in the background */
        tickTimer = setInterval(function () {
            if (!openFlag || mode !== "main" || blackoutArmed || document.hidden) return;
            var w = bodyEl && bodyEl.querySelector(".pw-wrap");
            if (w && p()) w.innerHTML = p().widgetHtml({ variant: "page" }) || w.innerHTML;
            else render();
        }, 30000);
    }

    function close() {
        if (!openFlag) return;
        leaveBlackout();
        openFlag = false;
        clearInterval(tickTimer);
        root.classList.remove("is-open");
        document.body.classList.remove("has-aplpage");
        hekamCacheClear();          // v8.6.5: the big wisdom data goes back to the system on leaving the page
        APL.popNav(nav);
    }


    /* ===== v8.7.92: Monthly prayer times (a popup) and the background chooser (a side panel with a live preview) ===== */
    var pop = null;                   // the open popup: { box, close, onKey }
    function popClose() {
        if (!pop) return;
        var q = pop; pop = null;
        document.removeEventListener("keydown", q.onKey, true);
        if (q.box.parentNode) q.box.parentNode.removeChild(q.box);
        if (q.done) q.done();
        document.body.classList.remove("bgpick-on");
    }
    function popOpen(box, handler, done) {
        popClose();
        document.body.appendChild(box);
        function onKey(e) {
            var c = e.keyCode;
            if (c === 447 || c === 448 || c === 449) return;          // volume keys go to the system
            e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
            if (c === APL.KEY.RETURN || c === APL.KEY.ESC || c === APL.KEY.BACKSPACE) { popClose(); return; }
            handler(c);
        }
        document.addEventListener("keydown", onKey, true);
        pop = { box: box, onKey: onKey, done: done };
    }
    var DAY_AR = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
    var DAY_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var MON_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
    var MON_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    var MKEYS = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    function openMonthly() {
        if (!p()) return;
        var today = new Date(), cur = { y: today.getFullYear(), m: today.getMonth() + 1 };
        try { var tk = p().todayKey(); var q = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tk); if (q) cur = { y: +q[1], m: +q[2] }; var todayIso = tk; } catch (e) {}
        todayIso = todayIso || (today.getFullYear() + "-" + pad(today.getMonth() + 1) + "-" + pad(today.getDate()));
        var box = el("div", "pm-box"), card = el("div", "pm-card");
        var head = el("div", "pm-head", '<h3>' + L("مواقيت الصلاة الشهرية", "Monthly Prayer Times") + '</h3>');
        var x = el("button", "pm-x", "\u2715"); x.type = "button"; x.addEventListener("click", popClose); head.appendChild(x);
        var nav = el("div", "pm-nav"), navL = el("span", "pm-arrow", "\u2039"), navT = el("span", "pm-month"), navR = el("span", "pm-arrow", "\u203A"), city = el("span", "pm-city");
        navL.addEventListener("click", function () { shift(APL.lang === "ar" ? 1 : -1); }); navR.addEventListener("click", function () { shift(APL.lang === "ar" ? -1 : 1); });
        nav.appendChild(city); nav.appendChild(navL); nav.appendChild(navT); nav.appendChild(navR);
        var thead = el("div", "pm-row pm-row--h"), list = el("div", "pm-list");
        var th = '<span class="pm-c pm-c--d">' + L("التاريخ", "Date") + '</span>';
        MKEYS.forEach(function (k) { th += '<span class="pm-c">' + p().nameOf(k) + '</span>'; });
        thead.innerHTML = th;
        var note = el("div", "pm-note");
        card.appendChild(head); card.appendChild(nav); card.appendChild(thead); card.appendChild(list); card.appendChild(note);
        box.appendChild(card);
        var rows = [], idx = 0, lastApprox = 0;
        function draw() {
            var ar = APL.lang === "ar", n = new Date(cur.y, cur.m, 0).getDate(), approx = 0;
            navT.innerHTML = "<b class=\"pm-mn\">" + (ar ? MON_AR : MON_EN)[cur.m - 1] + "</b><b class=\"pm-yr\">" + dg(String(cur.y)) + "</b>"; lastApprox = 0;
            city.textContent = p().cityName();
            list.innerHTML = ""; rows = [];
            for (var d = 1; d <= n; d++) {
                var iso = cur.y + "-" + pad(cur.m) + "-" + pad(d), t = p().dayTimes(iso), wd = new Date(cur.y, cur.m - 1, d).getDay();
                var hj = ""; try { var hh = APL.islamic && APL.islamic.toHijri ? APL.islamic.toHijri(cur.y, cur.m, d) : null; if (hh && hh.d) hj = dg(String(hh.d)) + "/" + dg(String(hh.m)); } catch (e) {}
                var r = el("div", "pm-row" + (iso === todayIso ? " is-today" : "") + (wd === 5 ? " is-fri" : ""));
                var h = '<span class="pm-c pm-c--d"><b>' + (ar ? DAY_AR : DAY_EN)[wd] + " " + dg(String(d)) + '</b><i>' + hj + '</i></span>';
                MKEYS.forEach(function (k) { h += '<span class="pm-c">' + (t && t[k] ? p().hhmm(t[k]) : "\u2014") + '</span>'; });
                if (t && t.approx) approx++;
                r.innerHTML = h; list.appendChild(r); rows.push(r);
            }
            lastApprox = approx; note.textContent = approx ? L("\u2248 بعض الأيام محسوبة داخل اللانشر لأن الإنترنت مش متاح لهذا الشهر.", "\u2248 Some days are worked out inside the launcher because this month was not downloaded.") : "";
            var ti = -1; for (var i = 0; i < rows.length; i++) if (rows[i].classList.contains("is-today")) ti = i;
            focus(ti >= 0 ? ti : 0);
        }
        function focus(i) {
            if (!rows.length) return;
            idx = Math.max(0, Math.min(rows.length - 1, i));
            for (var j = 0; j < rows.length; j++) rows[j].classList.toggle("is-focused", j === idx);
            var r = rows[idx], top = r.offsetTop, h = r.offsetHeight;
            if (top < list.scrollTop) list.scrollTop = top; else if (top + h > list.scrollTop + list.clientHeight) list.scrollTop = top + h - list.clientHeight;
        }
        function shift(dm) {
            cur.m += dm; if (cur.m < 1) { cur.m = 12; cur.y--; } else if (cur.m > 12) { cur.m = 1; cur.y++; }
            draw();
            var y = cur.y, m = cur.m;
            p().ensureMonth(y, m).then(function (ok) { if (ok && lastApprox > 0 && pop && pop.box === box && cur.y === y && cur.m === m) { var keep = idx; draw(); focus(keep); } });
        }
        popOpen(box, function (c) {
            var ar = APL.lang === "ar";
            if (c === APL.KEY.DOWN) focus(idx + 1);
            else if (c === APL.KEY.UP) focus(idx - 1);
            else if (c === APL.KEY.LEFT) shift(ar ? 1 : -1);
            else if (c === APL.KEY.RIGHT) shift(ar ? -1 : 1);
            if (APL.sound && APL.sound.tick && (c >= 37 && c <= 40)) APL.sound.tick();
        });
        draw();
        var y0 = cur.y, m0 = cur.m;
        p().ensureMonth(y0, m0).then(function (ok) { if (ok && lastApprox > 0 && pop && pop.box === box && cur.y === y0 && cur.m === m0) { var keep = idx; draw(); focus(keep); } });
    }

    function openBgPicker() {
        var W = APL.wallpapers;
        if (!W || !W.choices) return;
        var items = [["", L("تلقائي (بتتغير لوحدها)", "Automatic (rotating)")]].concat(W.choices());
        var box = el("div", "pm-box pm-box--side"), card = el("div", "pm-card pm-card--side");
        card.appendChild(el("div", "pm-head", '<h3>' + L("اختيار الخلفية", "Choose a Background") + '</h3>'));
        var list = el("div", "pm-list pm-list--side"), rows = [], idx = 0, saved = W.pinned() || "";
        items.forEach(function (it, i) {
            var r = el("div", "pm-pick" + (it[0] === saved ? " is-on" : ""), "<span>" + it[1] + "</span>");
            r.addEventListener("click", function () { focus(i); choose(); });
            list.appendChild(r); rows.push(r);
            if (it[0] === saved) idx = i;
        });
        card.appendChild(list);
        card.appendChild(el("div", "pm-note", L("الصورة اللي وراك بتتغير مباشرة. OK للتثبيت · رجوع للإلغاء", "The picture behind changes live. OK to keep · Back to cancel")));
        box.appendChild(card);
        function focus(i) {
            idx = Math.max(0, Math.min(rows.length - 1, i));
            for (var j = 0; j < rows.length; j++) rows[j].classList.toggle("is-focused", j === idx);
            var r = rows[idx];
            if (r.offsetTop < list.scrollTop) list.scrollTop = r.offsetTop; else if (r.offsetTop + r.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = r.offsetTop + r.offsetHeight - list.clientHeight;
            if (sys.pref("wallpapers") === false) return;
            W.preview(items[idx][0] || null);
        }
        function choose() {
            sys.setPref("wallpaperPick", items[idx][0]);
            if (sys.pref("wallpapers") === false) sys.setPref("wallpapers", true);
            if (APL.toast) APL.toast(items[idx][1], true);
            popClose();
        }
        popOpen(box, function (c) {
            if (c === APL.KEY.DOWN) focus(idx + 1);
            else if (c === APL.KEY.UP) focus(idx - 1);
            else if (c === APL.KEY.ENTER || c === 65385 || c === 29443) choose();
        }, function () { W.preview(null); });
        document.body.classList.add("bgpick-on");
        focus(idx);
    }

    APL.prayerPage = {
        open: open,
        close: close,
        isOpen: function () { return openFlag; },
        refresh: function () { if (openFlag) render(); },
        openOccasions: openOccasions,
        openAdhkar: openAdhkar,
        openHekam: openHekam,
        openRiyad: openRiyad,
        openOther: openOther,
        openWeather: openWeather,
        openCity: openCity,
        openMonthly: openMonthly,
        openBgPicker: openBgPicker, openStations: openStations,
        blackout: enterBlackout,
        isBlackout: function () { return blackoutArmed; },
        leaveBlackout: leaveBlackout
    };

    /* The radio and the alerts change the page while it is open */
    if (APL.radio) APL.radio.onChange(function () { if (openFlag && mode === "main") render(); });
    if (APL.audioPack) APL.audioPack.onChange(function () { if (openFlag && mode === "main") render(); });
    sys.onPref("clockFormat", function () { if (openFlag) render(); });
})(window);
