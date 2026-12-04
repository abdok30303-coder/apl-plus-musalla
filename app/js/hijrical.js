/* hijrical.js (v8.9.97) - the monthly Hijri calendar window (lazy-loaded from "Other").
   One Hijri month as a grid (Saturday first), the Gregorian day under each Hijri day, the Islamic occasions marked,
   and a line under the grid for the selected day. Dates come from APL.islamic (same source, offset and rules as the
   home clock and the occasions list), so it never disagrees with them. Remote only: arrows move by a day or a week
   (and into the next or previous month), CH jumps a month, OK goes back to today. Nothing is stored. */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;
    function ar() { return APL.lang === "ar"; }
        function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */
    function LT(v, a, b) { return ar() ? v[a] : TX(v[b]); }
    function T(a, e) { return ar() ? a : TX(e); }
    function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
    function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return c === "&" ? "&amp;" : (c === "<" ? "&lt;" : "&gt;"); }); }

    /* v8.9.108 (audit): the occasions are read from islamic.js (APL.islamic.occasionsOn), the same list the occasions screen uses; plus the White Days below */
    var WHITE = [13, 14, 15];
    var WD_AR = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
    var WD_EN = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];

    var CSS = ".hc-box{position:fixed;left:120px;top:60px;right:120px;bottom:60px;z-index:9000;display:flex;flex-direction:column;color:#fff;font-size:28px;" +
        "background:linear-gradient(180deg,#1b2b25 0%,#12201b 55%,#0b1411 100%);border:2px solid #4c8a6e;border-radius:28px;overflow:hidden}body.perf .hc-box{background:#12201b}" +
        ".hc-head{display:flex;align-items:center;justify-content:space-between;padding:22px 48px 6px}.hc-title{text-align:center;flex:1}" +
        ".hc-title h1{margin:0;font-size:46px;color:#ffd36b}.hc-title p{margin:4px 0 0;font-size:26px;opacity:.85}" +
        ".hc-nav{width:70px;height:70px;border-radius:35px;background:rgba(255,255,255,.1);text-align:center;font-size:44px;line-height:66px;border:3px solid transparent;box-sizing:border-box}" +
        ".hc-body{flex:1;padding:8px 48px;overflow:hidden}" +
        ".hc-wd{display:grid;grid-template-columns:repeat(7,1fr);grid-column-gap:8px;text-align:center;font-size:24px;color:#9fd8bd;font-weight:700;padding-bottom:4px}" +
        ".hc-g{display:grid;grid-template-columns:repeat(7,1fr);grid-gap:8px}" +
        ".hc-c{height:78px;border-radius:16px;background:rgba(255,255,255,.06);border:3px solid transparent;box-sizing:border-box;text-align:center;position:relative;overflow:hidden}" +
        ".hc-c b{display:block;font-size:34px;line-height:42px;margin-top:4px}.hc-c i{display:block;font-style:normal;font-size:19px;opacity:.6;line-height:20px}" +
        ".hc-c.hc-occ{background:rgba(255,211,107,.16);border-color:rgba(255,211,107,.55)}.hc-c.hc-occ b{color:#ffd36b}" +
        ".hc-c.hc-white{background:rgba(159,216,189,.13)}" +
        ".hc-c.hc-today{background:rgba(76,138,110,.55)}" +
        ".hc-dot{position:absolute;top:6px;width:10px;height:10px;border-radius:5px;background:#ffd36b;right:8px}[dir=rtl] .hc-dot{right:auto;left:8px}" +
        ".hc-box .is-focused{border-color:#fff!important;background:rgba(255,255,255,.22)!important}" +
        ".hc-info{margin-top:10px;padding:10px 22px;border-radius:16px;background:rgba(255,255,255,.07);min-height:100px;font-size:27px;line-height:1.5}" +
        ".hc-info b{color:#ffd36b}.hc-info .hc-note{display:block;font-size:22px;opacity:.7}" +
        ".hc-foot{padding:6px 48px 18px;font-size:23px;opacity:.75}";

    var box, head, titleH, titleP, body, foot, info, navPrev, navNext, handler, cells, st;

    function I() { return APL.islamic; }
    /* v8.9.108 (review 9/34): the same day the clock shows - after Maghrib, with the switch on, that is the next one */
    function TJ() { return I().todayAfterMaghrib ? I().todayAfterMaghrib() : I().today(); }
    function toH(j) { var p = I().ymd(j); return I().toHijri(p.y, p.m, p.d); }
    function monthStart(j) { var f = j - (toH(j).d - 1), g = 0; while (toH(f).d !== 1 && g++ < 3) f += (toH(f).d > 15 ? 1 : -1); return f; }
    /* v8.9.108 (review 8/37): two fixed months that disagree can make the walk return 28 or 31; a Hijri month is
       29 or 30 days, so the grid is kept inside that (a 31-cell month and a d=32 cell are what it produced). */
    function monthLen(first) { var m = toH(first).m, n = 0; while (n < 31 && toH(first + n).m === m) n++; return n < 29 ? 29 : (n > 30 ? 30 : n); }
    function occOf(h) {
        var o = [], i;
        var list = I().occasionsOn ? I().occasionsOn(h.m, h.d) : [];   /* v8.9.108 (audit): the one occasions list (islamic.js EVENTS) */
        for (i = 0; i < list.length; i++) o.push(T(list[i].names[0], list[i].names[1]) + (list[i].evening ? T(" (تبدأ مساء اليوم السابق)", " (starts the evening before)") : ""));
        if (h.m === 9 && h.d >= 21 && h.d % 2 === 1 && h.d !== 27) o.push(T("ليلة وترية من العشر الأواخر (تبدأ مساء اليوم السابق)", "An odd night of the last ten (starts the evening before)"));
        return o;
    }
    function isWhite(h) { return WHITE.indexOf(h.d) >= 0; }

    function draw() {
        var sel = st.sel, h = toH(sel), first = monthStart(sel), len = monthLen(first), today = TJ(), i;
        var lang = ar();
        titleH.textContent = I().monthName(h.m) + " " + h.y + T(" هـ", " AH");
        var g1 = I().gregorian(first), g2 = I().gregorian(first + len - 1);
        titleP.textContent = (g1.month === g2.month ? g1.month : g1.month + " - " + g2.month) + " " + (g1.year === g2.year ? g1.year : g1.year + " - " + g2.year);
        body.innerHTML = "";
        var wd = el("div", "hc-wd");
        for (i = 0; i < 7; i++) wd.appendChild(el("div", "", esc(lang ? WD_AR[i] : TX(WD_EN[i]))));
        body.appendChild(wd);
        var grid = el("div", "hc-g");
        cells = [];
        var lead = (I().weekday(first) + 1) % 7, k;
        for (k = 0; k < lead; k++) grid.appendChild(el("div", "hc-pad"));
        for (k = 0; k < len; k++) {
            var j = first + k, hh = { y: h.y, m: h.m, d: k + 1 }, gp = I().ymd(j);
            var occ = occOf(hh), cls = "hc-c" + (occ.length ? " hc-occ" : "") + (isWhite(hh) ? " hc-white" : "") + (j === today ? " hc-today" : "") + (j === sel ? " is-focused" : "");
            var c = el("div", cls, "<b>" + (k + 1) + "</b><i>" + gp.d + "</i>" + (occ.length ? '<span class="hc-dot"></span>' : ""));
            c.setAttribute("data-j", String(j));
            grid.appendChild(c); cells.push(c);
        }
        body.appendChild(grid);
        info = el("div", "hc-info"); body.appendChild(info);
        paintInfo();
    }
    function paintInfo() {
        var sel = st.sel, hh = toH(sel), g = I().gregorian(sel), occ = occOf(hh), s = "";
        s += "<b>" + esc(g.weekday) + "</b> · " + esc(I().hijriText(hh)) + " · " + esc(g.date);
        if (sel === TJ()) s += " · " + esc(T("اليوم", "Today"));
        if (occ.length) s += "<br>" + esc(occ.join(" · "));
        else if (isWhite(hh)) s += "<br>" + esc(T("من الأيام البيض: يُستحب صيامها", "One of the White Days: fasting them is recommended"));
        else s += "<br>" + esc(T("لا مناسبة في هذا اليوم", "No occasion on this day"));
        if (occ.length && isWhite(hh)) s += "<br>" + esc(T("ومن الأيام البيض", "Also one of the White Days"));
        if (!hh.exact) s += '<span class="hc-note">' + esc(T("شهر لم يُعلن بعد: التاريخ تقديري ويتأكد بإعلان الهلال.", "This month is not announced yet: the date is an estimate until the crescent is announced.")) + "</span>";
        info.innerHTML = s;
    }
    function select(j) {
        var old = toH(st.sel), nh = toH(j);
        st.sel = j;
        if (old.m === nh.m && old.y === nh.y && cells) {
            var idx = j - monthStart(j);
            for (var i = 0; i < cells.length; i++) cells[i].classList.toggle("is-focused", i === idx);
            paintInfo();
        } else draw();
    }
    function jumpMonth(dir) {
        var h = toH(st.sel), first = monthStart(st.sel), tgt = dir > 0 ? first + monthLen(first) : monthStart(first - 1);
        st.sel = tgt + Math.min(h.d - 1, monthLen(tgt) - 1);
        draw();
    }
    function onKey(e) {
        var c = e.keyCode, K = APL.KEY;
        if (c === 447 || c === 448 || c === 449) return;
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) { close(); return; }
        var rtl = ar();
        if (c === K.LEFT) select(st.sel + (rtl ? 1 : -1));
        else if (c === K.RIGHT) select(st.sel + (rtl ? -1 : 1));
        else if (c === K.UP) select(st.sel - 7);
        else if (c === K.DOWN) select(st.sel + 7);
        else if (c === 427) jumpMonth(1);
        else if (c === 428) jumpMonth(-1);
        else if (c === K.ENTER) { st.sel = TJ(); draw(); }
        if (APL.sound && APL.sound.tick && c >= 37 && c <= 40) APL.sound.tick();
    }
    function ensureCss() { if (document.getElementById("hc-css")) return; var s = el("style"); s.id = "hc-css"; s.appendChild(document.createTextNode(CSS)); document.head.appendChild(s); }
    function open(done) {
        ensureCss(); if (box) close();
        st = { sel: TJ(), done: done };
        box = el("div", "hc-box apl-gbox");
        box.setAttribute("dir", ar() ? "rtl" : "ltr"); box.setAttribute("lang", ar() ? "ar" : (APL.lang === "fr" ? "fr" : "en"));
        head = el("div", "hc-head");
        navPrev = el("div", "hc-nav", ar() ? "&#8250;" : "&#8249;"); navNext = el("div", "hc-nav", ar() ? "&#8249;" : "&#8250;");
        var t = el("div", "hc-title"); titleH = el("h1"); titleP = el("p"); t.appendChild(titleH); t.appendChild(titleP);
        head.appendChild(navPrev); head.appendChild(t); head.appendChild(navNext);
        body = el("div", "hc-body"); foot = el("div", "hc-foot");
        foot.textContent = T("◀▶ يوم · ▲▼ أسبوع · CH شهر · OK اليوم · رجوع", "◀▶ day · ▲▼ week · CH month · OK today · Back");
        box.appendChild(head); box.appendChild(body); box.appendChild(foot);
        document.body.appendChild(box);
        handler = onKey; document.addEventListener("keydown", handler, true);
        navPrev.addEventListener("click", function () { jumpMonth(ar() ? 1 : -1); });
        navNext.addEventListener("click", function () { jumpMonth(ar() ? -1 : 1); });
        box.addEventListener("click", function (ev) {
            var n = ev.target; while (n && n !== box && !(n.getAttribute && n.getAttribute("data-j"))) n = n.parentNode;
            if (n && n.getAttribute && n.getAttribute("data-j")) select(parseInt(n.getAttribute("data-j"), 10));
        });
        draw();
    }
    function close() {
        if (!box) return;
        document.removeEventListener("keydown", handler, true);
        if (box.parentNode) box.parentNode.removeChild(box);
        box = null; var d = st && st.done; st = null; if (d) d();
    }
    APL.hijrical = { open: open, close: close,
        /* CH flips the month here, so the global "CH opens Settings" hotkey yields while this window is open */
        usesChannelKeys: function () { return !!box; } };
})(window);
