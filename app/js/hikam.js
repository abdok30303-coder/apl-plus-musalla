/* hikam.js - the Wisdom & Sermons reading window (lazy-loaded from the Prayer page, "حكم ومواعظ").
   It is the tasbih window's sibling: the same frame and the same remote-only keys, but a page to READ instead of beads to count.
   The text is the offline Kalem Tayeb library (data/hekam/, 35,218 wisdoms, already used by the Home Screen widget and the
   Prayer page reader). Nothing is written here: every wisdom shown is a record of that library, with its own source line.
   Source line: the wisdom's own reference when the library has one; otherwise the name of the library section it comes from
   (the section is named after the book or the author), shown as "From: <section>" so it is never mistaken for a page reference.
   Remote only: OK / Right = next wisdom, Left = previous, Up / Down = previous / next section group, Back = leave.
   Offline: nothing is fetched from the network; a section file is read from the package when a group is opened. */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;
    function TX(s) { return APL.tx ? APL.tx(s) : s; }
    function ar() { return APL.lang === "ar"; }
    function T(a, e) { return ar() ? a : TX(e); }
    function dg(x) { return APL.digits ? APL.digits(String(x)) : String(x); }
    function el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }

    var KEY = "apl.hikam.v1", MAXLEN = 450;

    /* The twelve groups. secs = ids in data/hekam/sections.json. The names are the user-facing labels; the order is the tile order. */
    var GROUPS = [
        { id: "salaf",    ar: "أقوال السلف",                 en: "Sayings of the early generations", icon: "lantern",  secs: [12, 143, 69, 74, 104] },
        { id: "zuhd",     ar: "الزهد والرقائق",              en: "Asceticism and heart-softening",   icon: "leaf",     secs: [70] },
        { id: "maathur",  ar: "حكم ومواعظ مأثورة",           en: "Wisdom and sermons",               icon: "book",     secs: [20] },
        { id: "qayyim",   ar: "ابن القيم",                   en: "Ibn al-Qayyim",                    icon: "heart",    secs: [66] },
        { id: "jawzi",    ar: "ابن الجوزي وابن رجب",         en: "Ibn al-Jawzi and Ibn Rajab",       icon: "moonStar", secs: [68, 78] },
        { id: "taymiyya", ar: "ابن تيمية وابن عثيمين",       en: "Ibn Taymiyyah and Ibn Uthaymeen",  icon: "shield",   secs: [73, 189] },
        { id: "adab",     ar: "الآداب والأخلاق",             en: "Manners and character",            icon: "sparkle",  secs: [138, 169] },
        { id: "tazkiya",  ar: "التربية والتزكية",            en: "Education and self-purification",  icon: "drop",     secs: [136, 187] },
        { id: "himma",    ar: "السعادة وعلو الهمة",          en: "Happiness and high ambition",      icon: "sunrise",  secs: [133, 135] },
        { id: "ilm",      ar: "العلم وأهله",                 en: "Knowledge and its people",         icon: "eye",      secs: [195, 214] },
        { id: "durar",    ar: "درر العلماء والدعاة",         en: "Gems from scholars and preachers", icon: "flag",     secs: [110, 190, 76] },
        { id: "dunya",    ar: "فوائد ابن أبي الدنيا",        en: "Benefits from Ibn Abi al-Dunya",   icon: "cloud",    secs: [82] }
    ];

    var box, st, handler, cssDone = false, secIndex = null, cache = {}, cacheOrder = [];

    function ensureCss() {
        if (cssDone) return; cssDone = true;
        var s = el("style"); s.setAttribute("data-hikam", "1");
        s.appendChild(document.createTextNode(
            "@font-face{font-family:'HkAmiri';src:url(fonts/amiri.woff2) format('woff2');font-weight:400;font-display:swap}" +
            ".hk-box{position:fixed;left:120px;top:60px;right:120px;bottom:60px;z-index:9000;display:flex;flex-direction:column;overflow:hidden;" +
            "background:linear-gradient(180deg,#412d2e 0%,#372525 45%,#1f1313 100%);border:2px solid #b17c6a;border-radius:28px;color:#f5ead6}" +
            "body.perf .hk-box{background:#241818}" +
            ".hk-head{padding:26px 56px 6px;display:flex;align-items:baseline;justify-content:space-between}" +
            ".hk-head h1{margin:0;font-size:44px;color:#e8b64c}.hk-head span{font-size:26px;opacity:.75}" +
            ".hk-body{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:10px 90px;min-height:0}" +
            ".hk-text{font-family:'HkAmiri',serif;line-height:1.7;max-height:100%;overflow:hidden;color:#f5ead6}" +
            ".hk-src{margin-top:22px;font-size:26px;opacity:.78;color:#e8b64c}" +
            ".hk-foot{padding:10px 56px 22px;font-size:24px;opacity:.7;text-align:center}" +
            "@keyframes hkfade{from{opacity:0}to{opacity:1}}.hk-fade{animation:hkfade .35s ease-out}" +
            "body.hk-modal .aplpage__title,body.hk-modal .aplpage__sub{visibility:hidden}"));
        document.head.appendChild(s);
    }

    function loadJSON(path, cb) {
        function xhr() {
            var r = new XMLHttpRequest();
            r.open("GET", path, true);
            r.onload = function () { try { cb(null, JSON.parse(r.responseText)); } catch (err) { cb(err); } };
            r.onerror = function () { cb(new Error("XHR failed")); };
            r.send();
        }
        if (APL.fetchJSON) APL.fetchJSON(path, 10000).then(function (d) { cb(null, d); }, xhr); else xhr();
    }

    /* the same wisdom order for the whole day, a different order the next day (a small seeded shuffle, no stored lists) */
    function seed(str) { var h = 2166136261, i; for (i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = (h * 16777619) >>> 0; } return h >>> 0; }
    function rng(a) { return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
    function dayKey() { try { return String(APL.today ? APL.today() : "") || new Date().toISOString().slice(0, 10); } catch (e) { return ""; } }
    function order(n, key) {
        var a = [], i, r = rng(seed(key)), j, t;
        for (i = 0; i < n; i++) a.push(i);
        for (i = n - 1; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; }
        return a;
    }

    function readStore() { try { var o = JSON.parse(global.localStorage.getItem(KEY) || "null"); return (o && typeof o === "object") ? o : {}; } catch (e) { return {}; } }
    function saveStore(o) { try { global.localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
    function remember() {
        if (!st || !st.g) return;
        var o = readStore(); if (o.day !== dayKey()) o = { day: dayKey() };
        o[st.g.id] = { s: st.si, p: st.pos };
        saveStore(o);
    }

    function secName(sec) {
        if (APL.hekamSecName) { try { return APL.hekamSecName(sec); } catch (e) {} }
        return sec.name;
    }
    function cleanRef(r) { return String(r || "").replace(/\(\(|\)\)/g, "").replace(/\s+/g, " ").trim(); }

    function useSection(si, pos, cb) {
        var sec = st.secs[si];
        if (!sec) { cb(false); return; }
        var finish = function (d) {
            var good = [], k, it;
            for (k = 0; k < d.items.length; k++) {
                it = d.items[k];
                if (it && it.text && String(it.text).length <= MAXLEN) good.push(it);
            }
            if (!good.length) { cb(false); return; }
            st.si = si; st.sec = sec; st.items = good;
            st.ord = order(good.length, dayKey() + ":" + st.g.id + ":" + sec.id);
            st.pos = Math.max(0, Math.min(good.length - 1, pos || 0));
            cb(true);
        };
        if (cache[sec.id]) { finish(cache[sec.id]); return; }
        loadJSON("data/hekam/" + sec.file, function (e, d) {
            if (!st || !box) return;
            if (e || !d || !d.items || !d.items.length) { cb(false); return; }
            cache[sec.id] = d; cacheOrder.push(sec.id);
            while (cacheOrder.length > 2) delete cache[cacheOrder.shift()];
            finish(d);
        });
    }

    function fontFor(n) { return n <= 90 ? 66 : n <= 170 ? 54 : n <= 280 ? 44 : n <= 380 ? 38 : 33; }

    function paint() {
        if (!box || !st) return;
        var it = st.items[st.ord[st.pos]], ref = cleanRef(it.ref);
        st.headT.textContent = T(st.g.ar, st.g.en);
        st.headS.textContent = dg(st.pos + 1) + " / " + dg(st.items.length);
        st.text.textContent = it.text;
        st.text.style.fontSize = fontFor(String(it.text).length) + "px";
        st.src.textContent = (ref ? T("المصدر: ", "Source: ") + ref : T("من: ", "From: ") + secName(st.sec));
        st.src.setAttribute("dir", ar() ? "rtl" : "auto");
        st.text.setAttribute("dir", "rtl");
        st.bodyEl.className = "hk-body hk-fade";
        remember();
    }

    function step(d) {
        if (!st || !st.items) return;
        var n = st.items.length, p = st.pos + d;
        if (p >= 0 && p < n) { st.pos = p; paint(); return; }
        /* past the end of a section: the next section of the same group (or back round to the first), starting at its beginning */
        if (st.secs.length > 1) {
            var ni = (st.si + (d > 0 ? 1 : st.secs.length - 1)) % st.secs.length, keep = st;
            useSection(ni, 0, function (ok) {
                if (!ok || st !== keep) return;
                if (d < 0) st.pos = st.items.length - 1;
                paint();
            });
            return;
        }
        st.pos = d > 0 ? 0 : n - 1; paint();
    }

    function openGroup(gi) {
        var g = GROUPS[(gi + GROUPS.length) % GROUPS.length], idx = secIndex, byId = {}, secs = [], i;
        for (i = 0; i < idx.length; i++) byId[idx[i].id] = idx[i];
        for (i = 0; i < g.secs.length; i++) if (byId[g.secs[i]] && byId[g.secs[i]].count) secs.push(byId[g.secs[i]]);
        st.gi = (gi + GROUPS.length) % GROUPS.length; st.g = g; st.secs = secs; st.items = null;
        st.headT.textContent = T(g.ar, g.en); st.headS.textContent = "";
        st.text.textContent = T("جارٍ القراءة…", "Reading…"); st.text.style.fontSize = "40px"; st.src.textContent = "";
        if (!secs.length) { st.text.textContent = T("القسم غير متاح في هذه الحزمة", "This section is not in this package"); return; }
        var o = readStore(), saved = (o.day === dayKey() && o[g.id]) ? o[g.id] : null;
        /* a new day starts a group in a different section, so the same first wisdom does not greet the reader every time */
        var si = saved && saved.s >= 0 && saved.s < secs.length ? saved.s : seed(dayKey() + g.id) % secs.length;
        var keep = st;
        useSection(si, saved ? saved.p : 0, function (ok) {
            if (st !== keep) return;
            if (!ok) { st.text.textContent = T("تعذّر تحميل القسم", "Could not read this section"); return; }
            paint();
        });
    }

    function onKey(e) {
        var c = e.keyCode, K = APL.KEY;
        if (c === 447 || c === 448 || c === 449) return;
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        if (!st) return;
        var now = Date.now();
        if (e.repeat && st._lk === c && now - st._lt < 220) return;   /* a held key moves at a readable pace */
        st._lk = c; st._lt = now;
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) { close(); return; }
        if (c === K.ENTER || c === K.RIGHT) step(1);
        else if (c === K.LEFT) step(-1);
        else if (c === K.DOWN || c === 427) openGroup(st.gi + 1);
        else if (c === K.UP || c === 428) openGroup(st.gi - 1);
        if (APL.sound && APL.sound.tick && c >= 37 && c <= 40) APL.sound.tick();
    }

    function open(gi, done) {
        ensureCss(); if (box) close();
        st = { done: done || null, gi: 0 };
        box = el("div", "hk-box apl-gbox");
        var head = el("div", "hk-head"), h1 = el("h1"), sp = el("span");
        head.appendChild(h1); head.appendChild(sp);
        var bodyEl = el("div", "hk-body"), tx = el("div", "hk-text"), src = el("div", "hk-src");
        bodyEl.appendChild(tx); bodyEl.appendChild(src);
        var foot = el("div", "hk-foot");
        foot.textContent = T("موافق / ◀▶ حكمة · ▲▼ قسم · رجوع", "OK / Left Right: wisdom · Up Down: section · Back");
        box.appendChild(head); box.appendChild(bodyEl); box.appendChild(foot);
        st.headT = h1; st.headS = sp; st.text = tx; st.src = src; st.bodyEl = bodyEl;
        document.body.appendChild(box); document.body.classList.add("hk-modal");
        handler = onKey; document.addEventListener("keydown", handler, true);
        var keep = st, start = typeof gi === "number" ? gi : 0;
        tx.textContent = T("جارٍ القراءة…", "Reading…"); tx.style.fontSize = "40px";
        var go = function () { if (st === keep) openGroup(start); };
        if (secIndex) { go(); return; }
        loadJSON("data/hekam/sections.json", function (e, d) {
            if (st !== keep) return;
            if (e || !d || !d.length) { tx.textContent = T("تعذّر تحميل قائمة الأقسام", "Could not read the section list"); return; }
            secIndex = d; go();
        });
    }
    function close() {
        if (!box) return;
        document.removeEventListener("keydown", handler, true);
        if (box.parentNode) box.parentNode.removeChild(box);
        document.body.classList.remove("hk-modal");
        remember();
        box = null; var d = st && st.done; st = null; if (d) d();
    }

    APL.hikam = { open: open, close: close, groups: GROUPS };
})(window);
