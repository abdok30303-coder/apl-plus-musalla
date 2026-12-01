/* tasbih.js — the digital tasbih window (his request, Telegram 45112252, modeled on the reference video he
   sent: a vertical string of large beads, the dhikr in calligraphy with its transliteration, a big count
   "29 OF 33", three diamond round markers, a tassel at the end of a round, and the "100 A HUNDRED TODAY"
   completion state). Lazy-loaded from the Prayer page service cards, engine in js/tasbih-engine.js.
   Remote only: OK counts, ◀▶ switch the dhikr, ▲▼ switch the bead style, Yellow (405) resets the current
   dhikr, CH Up/Down (427/428) = Skip on the choice screens, Back returns. Counts for today are kept on the
   device; nothing is sent. Same brown TV style as the other windows. */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;
    var E = function () { return APL.tasbihEngine; };
    var ar = function () { return APL.lang !== "en"; };
    function T(a, e) { return ar() ? a : e; }
    function dg(x) { return APL.digits ? APL.digits(String(x)) : String(x); }
    function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
    function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return c === "&" ? "&amp;" : (c === "<" ? "&lt;" : "&gt;"); }); }
    function p2(n) { return (n < 10 ? "0" : "") + n; }
    function ymd(d) { return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
    function today() { return ymd(new Date()); }
    function store() { return global.localStorage; }

    var CSS = ".tb-box{position:fixed;left:120px;top:60px;right:120px;bottom:60px;z-index:9000;display:flex;flex-direction:column;font-size:30px;line-height:1.35;color:#fff}" +
        ".tb-head{padding:28px 56px 8px}.tb-head h1{margin:0;font-size:46px;color:#d9a184}.tb-head p{margin:6px 0 0;font-size:26px;opacity:.8}" +
        ".tb-body{flex:1;overflow:hidden;padding:12px 56px;position:relative}.tb-body h2{margin:6px 0 10px;font-size:34px}.tb-foot{padding:10px 56px 22px;font-size:24px;opacity:.75}" +
        ".tb-box .is-focused{background:rgba(177,124,106,.22)!important;border-color:#d9a184!important}" +
        ".tb-row{display:flex;align-items:center;justify-content:space-between;padding:12px 24px;margin:6px 0;border-radius:16px;background:rgba(255,255,255,.06);border:3px solid transparent;box-sizing:border-box}" +
        ".tb-row small{display:block;font-size:22px;opacity:.7}.tb-ban{margin:6px 0;padding:10px 20px;font-size:24px}.tb-warn{color:#ffd9a8}.tb-list{height:100%;overflow:hidden}.tb-txt{overflow:hidden;font-size:30px;line-height:1.7;height:66%}" +
        ".tb-countwrap{display:flex;align-items:stretch;direction:ltr;background:#000;position:absolute;left:0;top:0;right:0;bottom:0;padding:0 40px}.tb-scene-black .tb-head{display:none}.tb-scene-black .tb-foot{background:#000}.tb-beadshadow{position:absolute;left:50%;bottom:-6px;width:56px;height:10px;margin-left:-28px;border-radius:50%;background:rgba(0,0,0,.5)}" +
        ".tb-beadcol{flex:0 0 340px;display:flex;justify-content:center;overflow:hidden;position:relative}" +
        ".tb-string{position:relative;height:100%;width:160px}" +
        ".tb-thread{position:absolute;left:78px;top:-40px;bottom:-40px;width:4px;border-radius:2px;background:linear-gradient(180deg,rgba(233,196,138,.1),rgba(233,196,138,.55),rgba(233,196,138,.1))}" +
        ".tb-beads{position:absolute;left:0;top:0;transition:transform .22s ease-out}" +
        ".tb-bead{width:160px;height:92px;display:flex;align-items:center;justify-content:center;transition:transform .18s;position:relative}" +
        ".tb-bead.on{transform:scale(1.18)}" +
        ".tb-bead.on svg{filter:drop-shadow(0 0 14px rgba(255,211,107,.55))}" +
        ".tb-tassel{position:absolute;left:0;bottom:6px;width:160px;display:flex;justify-content:center;transition:opacity .3s}" +
        ".tb-textcol{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 30px}" +
        ".tb-dhikr{font-size:76px;font-weight:700;color:#f5ead6;line-height:1.5}" +
        ".tb-translit{font-size:24px;letter-spacing:6px;opacity:.75;margin-top:2px;display:flex;align-items:center;justify-content:center}" +
        ".tb-num{font-size:170px;font-weight:300;color:#e9dfce;line-height:1.1;margin-top:6px}" +
        ".tb-of{font-size:26px;letter-spacing:4px;opacity:.8;margin-top:2px}" +
        ".tb-dias{display:flex;justify-content:center;margin-top:14px}" +
        ".tb-dia{width:16px;height:16px;margin:0 9px;border:2px solid #d9a184;transform:rotate(45deg);box-sizing:border-box}" +
        ".tb-dia.on{background:#ffd36b;border-color:#ffd36b}" +
        ".tb-done{font-size:34px;color:#22c55e;font-weight:700;margin-top:6px}" +
        ".tb-box{background:linear-gradient(180deg,#412d2e 0%,#372525 45%,#1f1313 100%);border-color:#b17c6a;-webkit-backdrop-filter:none;backdrop-filter:none}body.perf .tb-box{background:#241818}";

    var box, headT, headS, body, foot, handler, st;
    function ensureCss() { if (document.getElementById("tb-css")) return; var s = el("style"); s.id = "tb-css"; s.appendChild(document.createTextNode(CSS)); document.head.appendChild(s); }
    function setFocus(i) {
        var l = st.items; if (!l.length) return;
        st.f = Math.max(0, Math.min(l.length - 1, i));
        for (var j = 0; j < l.length; j++) l[j].classList.toggle("is-focused", j === st.f);
        var e = l[st.f], host = e.parentNode;
        if (host && host.classList.contains("tb-list")) { var er = e.getBoundingClientRect(), hr = host.getBoundingClientRect(); if (er.top < hr.top) host.scrollTop -= hr.top - er.top + 6; else if (er.bottom > hr.bottom) host.scrollTop += er.bottom - hr.bottom + 6; }
    }
    function foot0(t) { foot.textContent = t; }
    function fillRest(elm, reserve) {
        body.appendChild(elm);
        var h = body.clientHeight - elm.offsetTop - (reserve == null ? 100 : reserve);
        if (h > 60) elm.style.height = h + "px";
    }
    function moreCue(host) { if (!host || host.__cue) return; host.__cue = 1; var c = document.createElement("div"); c.setAttribute("aria-hidden", "true"); c.style.cssText = "position:sticky;bottom:0;height:0;overflow:visible;pointer-events:none;display:none"; c.innerHTML = '<span style="position:absolute;left:50%;bottom:6px;margin-left:-24px;width:48px;height:30px;line-height:30px;text-align:center;border-radius:15px;background:rgba(0,0,0,.6);color:#fff;font-size:20px">&#9660;</span>'; host.appendChild(c); function upd() { c.style.display = host.scrollTop < 8 && host.clientHeight < host.scrollHeight - 4 ? "block" : "none"; } host.addEventListener("scroll", upd); setTimeout(upd, 0); setTimeout(upd, 400); }

    /* ---------- beads (inline SVG, no emoji: the TV font has none) ---------- */
    var BEAD_GRAD = {
        wood: ['#f0d3a0', '#caa06a', '#8a5f33'],
        turquoise: ['#a8e6f2', '#3fb6d4', '#166f88'],
        amber: ['#ffd98f', '#f09a2e', '#a34708']
    };
    function beadSvg(style, i) {
        var g = BEAD_GRAD[style] || BEAD_GRAD.wood, id = "tbg" + style + i;
        var extra = "";
        if (style === "wood") extra = '<path d="M18 26q14-10 28 0M16 40q16 12 32 0M24 14q8-5 16 0" stroke="#7a4f26" stroke-width="2.5" fill="none" opacity=".5"/>';
        else if (style === "turquoise") extra = '<path d="M14 30q10 6 20 2t16-6" stroke="#0d4a5c" stroke-width="2" fill="none" opacity=".45"/>';
        else extra = '<ellipse cx="32" cy="36" rx="16" ry="10" fill="#ffedb8" opacity=".35"/>';
        return '<svg width="92" height="92" viewBox="0 0 64 64" aria-hidden="true"><defs><radialGradient id="' + id + '" cx="38%" cy="30%" r="75%">' +
            '<stop offset="0%" stop-color="' + g[0] + '"/><stop offset="55%" stop-color="' + g[1] + '"/><stop offset="100%" stop-color="' + g[2] + '"/></radialGradient></defs>' +
            '<circle cx="32" cy="32" r="26" fill="url(#' + id + ')"/>' + extra +
            '<ellipse cx="24" cy="21" rx="9" ry="6" fill="#fff" opacity=".38"/></svg>';
    }
    function tasselSvg(style) {
        var g = BEAD_GRAD[style] || BEAD_GRAD.wood;
        return '<svg width="72" height="150" viewBox="0 0 64 132" aria-hidden="true">' +
            '<rect x="28" y="0" width="8" height="16" rx="4" fill="' + g[1] + '"/>' +
            '<path d="M32 14 L48 40 Q32 52 16 40 Z" fill="' + g[1] + '"/>' +
            '<path d="M32 14 L48 40 Q32 52 16 40 Z" fill="none" stroke="' + g[2] + '" stroke-width="2"/>' +
            '<g stroke="' + g[1] + '" stroke-width="4" stroke-linecap="round"><path d="M22 46 L18 120"/><path d="M28 48 L26 126"/><path d="M32 49 L32 130"/><path d="M36 48 L38 126"/><path d="M42 46 L46 120"/></g>' +
            '<g stroke="' + g[0] + '" stroke-width="1.6" stroke-linecap="round" opacity=".7"><path d="M25 47 L23 118"/><path d="M35 47 L36 118"/></g></svg>';
    }
    var N_BEADS = 9, BEAD_H = 92;
    function beadCol(style) {
        var col = el("div", "tb-beadcol");
        var str = el("div", "tb-string");
        str.appendChild(el("div", "tb-thread"));
        var beads = el("div", "tb-beads");
        for (var i = 0; i < N_BEADS; i++) { var b = el("div", "tb-bead", beadSvg(style, i)); beads.appendChild(b); }
        str.appendChild(beads);
        var tas = el("div", "tb-tassel", tasselSvg(style));
        tas.style.opacity = "0";
        str.appendChild(tas);
        col.appendChild(str);
        return { col: col, beads: beads, tas: tas };
    }
    function layBeads(refs, idx, completeNow, animate) {
        /* The string hangs from above; the active bead sits one third down. Past the last bead it snaps back
           to the top of the next round, like pulling the string through. */
        var topBase = 40, activeAt = 3;
        var shift = (activeAt - idx) * BEAD_H;
        if (!animate) refs.beads.style.transition = "none"; else refs.beads.style.transition = "";
        refs.beads.style.transform = "translateY(" + (topBase + shift) + "px)";
        var kids = refs.beads.childNodes;
        for (var j = 0; j < kids.length; j++) kids[j].classList.toggle("on", j === idx);
        refs.tas.style.transition = animate ? "" : "none";
        refs.tas.style.opacity = completeNow ? "1" : "0";
    }

    /* ---------- state ---------- */
    function load() { st.data = E().load(store(), today()); }
    function persist() {
        if (!E().save(store(), st.data) && APL.toast) APL.toast(T("تعذّر حفظ التسبيح، قد لا يبقى هذا العدّ.", "Could not save the tasbih; this count may not be kept."));
    }
    function cur() { return E().dhikr(st.data.dhikr); }
    function todayN(id) { return E().todayOf(st.data, id || st.data.dhikr); }
    function disp(id) { var d = E().dhikr(id || st.data.dhikr); return E().displayCount(todayN(d.id), d.target); }

    /* ---------- screens ---------- */
    function drawMenu() {
        body.appendChild(el("h2", "", esc(T("ماذا تريد؟", "What would you like to do?"))));
        var list = el("div", "tb-list"); fillRest(list, 14);
        var d = cur(), n = disp(), tot = E().grandTotal(st.data);
        [["count", n > 0 ? T("استئناف التسبيح", "Resume the tasbih") : T("ابدأ التسبيح", "Start the tasbih"), n > 0 ? T("المتابعة من ", "Continue from ") + dg(n) + T(" من ", " of ") + dg(d.target) : T(d.ar, d.en) + " · " + dg(d.target)],
         ["dhikr", T("الذكر", "The dhikr"), T(d.ar, d.en) + " · " + T("جولته ", "its round is ") + dg(d.target)],
         ["style", T("شكل الخرز", "The beads"), T("خشب · فيروز · كهرمان — الحالي: ", "Wood · turquoise · amber — now: ") + T(st.data.style === "wood" ? "خشب" : st.data.style === "turquoise" ? "فيروز" : "كهرمان", st.data.style)],
         ["today", T("مجموع اليوم", "Today's total"), tot > 0 ? dg(tot) + T(" تسبيحة اليوم", " counted today") : T("لم تُسبّح اليوم بعد", "Nothing counted yet today")],
         ["about", T("عن السبحة", "About the tasbih"), T("ماذا فيها ومن أين جاءت فكرتها", "What it holds and where the idea came from")]].forEach(function (t) {
            var r = el("div", "tb-row", "<div>" + esc(T(t[1], t[1])) + "<small>" + esc(t[2]) + "</small></div>");
            r.setAttribute("data-t", t[0]); st.items.push(r); list.appendChild(r);
        });
        foot0(T("▲▼ للتنقل · OK للاختيار · رجوع للخروج", "▲▼ move · OK select · Back to close"));
    }
    function drawDhikr() {
        body.appendChild(el("h2", "", esc(T("اختر الذكر", "Choose the dhikr"))));
        var list = el("div", "tb-list"); fillRest(list, 14);
        E().DHIKRS.forEach(function (d) {
            var r = el("div", "tb-row", "<div>" + esc(T(d.ar, d.en)) + "<small>" + esc(T("جولته ", "A round is ") + dg(d.target) + (d.id === st.data.dhikr ? T(" · الحالي", " · current") : "")) + "</small></div>");
            r.setAttribute("data-d", d.id); st.items.push(r); list.appendChild(r);
        });
        body.appendChild(el("div", "tb-ban", esc(T("التخطي يبقي الذكر الحالي.", "Skip keeps the current dhikr."))));
        var i, cur0 = 0;
        for (i = 0; i < E().DHIKRS.length; i++) if (E().DHIKRS[i].id === st.data.dhikr) cur0 = i;
        st.f0 = cur0;
        foot0(T("▲▼ للتنقل · OK للاختيار · CH: تخطي · رجوع", "▲▼ move · OK select · CH: Skip · Back"));
    }
    function drawStyle() {
        body.appendChild(el("h2", "", esc(T("اختر شكل الخرز", "Choose the beads"))));
        var list = el("div", "tb-list"); fillRest(list, 14);
        var names = { wood: T("خشب", "Wood"), turquoise: T("فيروز", "Turquoise"), amber: T("كهرمان", "Amber") };
        E().STYLES.forEach(function (s, i) {
            var r = el("div", "tb-row", '<div style="display:flex;align-items:center"><span style="margin:0 12px">' + beadSvg(s, "m") + "</span><span>" + esc(names[s]) + (s === st.data.style ? "<small>" + esc(T("الحالي", "current")) + "</small>" : "") + "</span></div>");
            r.setAttribute("data-s", s); st.items.push(r); list.appendChild(r);
        });
        body.appendChild(el("div", "tb-ban", esc(T("التخطي يبقي الشكل الحالي.", "Skip keeps the current beads."))));
        st.f0 = Math.max(0, E().STYLES.indexOf(st.data.style));
        foot0(T("▲▼ للتنقل · OK للاختيار · CH: تخطي · رجوع", "▲▼ move · OK select · CH: Skip · Back"));
    }
    function drawCount() {
        var d = cur(), n = disp(), done = E().complete(n, d.target);
        var wrap = el("div", "tb-countwrap");
        var refs = beadCol(st.data.style);
        var txt = el("div", "tb-textcol");
        txt.appendChild(el("div", "tb-dhikr", esc(d.ar)));
        var tr = el("div", "tb-translit", esc(d.en) + '<svg width="18" height="12" viewBox="0 0 18 12" style="margin-left:10px" aria-hidden="true"><path d="M2 2l7 7 7-7" fill="none" stroke="#e9dfce" stroke-width="2.4" stroke-linecap="round" opacity=".8"/></svg>');
        tr.setAttribute("dir", "ltr");
        txt.appendChild(tr);
        var num = el("div", "tb-num", esc(dg(n)));
        txt.appendChild(num);
        var of = el("div", "tb-of", done && d.target === 100 ? esc(T("مائة اليوم", "A HUNDRED TODAY")) : (done ? esc(T("أتممت الجولة", "ROUND DONE")) : esc(T("من ", "OF ") + dg(d.target))));
        txt.appendChild(of);
        var dias = el("div", "tb-dias");
        E().diamonds(n).forEach(function (on) { dias.appendChild(el("span", "tb-dia" + (on ? " on" : ""))); });
        txt.appendChild(dias);
        if (done) txt.appendChild(el("div", "tb-done", esc(T("اضغط OK لجولة جديدة · تقبّل الله", "May Allah accept · OK starts a new round"))));
        txt.style.flex = "1";
        txt.setAttribute("dir", APL.lang === "ar" ? "rtl" : "ltr");
        wrap.appendChild(txt);
        wrap.appendChild(refs.col);
        body.appendChild(wrap);
        box.classList.add("tb-scene-black");
        st.refs = refs;
        var idx = n % N_BEADS;
        layBeads(refs, idx, done, false);
        foot0(T("OK للتسبيح · ◀▶ الذكر · ▲▼ الخرز · الأصفر: تصفير · رجوع", "OK count · ◀▶ dhikr · ▲▼ beads · Yellow: reset · Back"));
    }
    function drawToday() {
        body.appendChild(el("h2", "", esc(T("مجموع اليوم", "Today's total"))));
        var list = el("div", "tb-list"); fillRest(list, 14);
        var any = false;
        E().DHIKRS.forEach(function (d) {
            var n = todayN(d.id); if (n <= 0) return; any = true;
            list.appendChild(el("div", "tb-row", "<div>" + esc(T(d.ar, d.en)) + "<small>" + esc(T("الجولة ", "the round is ") + dg(d.target)) + "</small></div><b style='color:#d9a184'>" + esc(dg(n)) + "</b>"));
        });
        if (!any) list.appendChild(el("div", "tb-ban", esc(T("لم تُسبّح اليوم بعد. ابدأ من القائمة.", "Nothing counted yet today. Start from the menu."))));
        body.appendChild(el("div", "tb-ban", "<b style='color:#ffd36b;font-size:32px'>" + esc(dg(E().grandTotal(st.data))) + "</b> " + esc(T("تسبيحة اليوم", "counted today"))));
        foot0(T("رجوع للقائمة", "Back to the menu"));
    }
    function drawAbout() {
        var h = '<div class="tb-ban">' + esc(T("سبحة رقمية على شكل الانشر الذي أرسله المستخدم: خرزة تتحرك مع كل تسبيحة، والذكر بخط عربي كبير مع نطقه اللاتيني، والعدد واضح من بعيد، وثلاث معينات (معينات الجولة) تمتلئ عند ٣٣ و٦٦ و١٠٠، وشرّابة تظهر عند إتمام الجولة، وحالة «مائة اليوم». الأذكار: سبحان الله ٣٣، الحمد لله ٣٣، الله أكبر ٣٤، أستغفر الله ١٠٠، لا إله إلا الله ١٠٠، سبحان الله وبحمده ١٠٠. العدّ يُحفظ على الجهاز ليوم واحد ويصفّر مع اليوم الجديد، والذكر وشكل الخرز يبقيان. بلا إنترنت ولا يُرسل شيء.", "A digital tasbih shaped after the reference the user sent: a bead moves with every count, the dhikr in large Arabic calligraphy with its Latin transliteration, a count readable from afar, three diamond round markers that fill at 33, 66 and 100, a tassel that appears when the round completes, and a 'a hundred today' state. The dhikrs: Subhanallah 33, Alhamdulillah 33, Allahu Akbar 34, Astaghfirullah 100, La ilaha illallah 100, Subhanallahi wa bihamdih 100. The count is kept on the device for the day and resets on a new day; the dhikr and the bead style persist. Works offline; nothing is sent.")) + "</div>";
        h += '<div class="tb-ban">' + esc(T("مفاتيحها: OK يسبّح، ◀▶ يبدّل الذكر، ▲▼ يبدّل شكل الخرز، الأصفر يصفّر الذكر الحالي، ورجوع يعود للقائمة. من القائمة تبدّل الذكر والخرز بشاشة اختيار واحدة، والتخطي (CH) يبقي الحالي.", "Its keys: OK counts, ◀▶ switches the dhikr, ▲▼ switches the beads, Yellow resets the current dhikr, and Back returns to the menu. From the menu, the dhikr and the beads each get one choice screen, and Skip (CH) keeps the current one.")) + "</div>";
        body.appendChild(el("h2", "", esc(T("عن السبحة", "About the tasbih"))));
        var d = el("div", "tb-txt", h); st.txtEl = d; fillRest(d, 100); moreCue(d);
        foot0(T("▲▼ للتمرير · رجوع", "▲▼ scroll · Back"));
    }
    function show(kind, f0) {
        box.setAttribute("dir", ar() ? "rtl" : "ltr"); box.setAttribute("lang", ar() ? "ar" : "en");
        st.kind = kind; st.items = []; st.txtEl = null; st.f0 = 0; body.innerHTML = "";
        box.classList.remove("tb-scene-black");
        headT.textContent = T("السبحة", "Tasbih");
        headS.textContent = T("سبحة رقمية بالخرز · عدّاد اليوم · بلا إنترنت", "A beaded digital tasbih · today's count · offline");
        if (kind === "menu") drawMenu(); else if (kind === "dhikr") drawDhikr(); else if (kind === "style") drawStyle();
        else if (kind === "count") drawCount(); else if (kind === "today") drawToday(); else if (kind === "about") drawAbout();
        setFocus(f0 !== undefined ? f0 : (st.f0 || 0));
    }

    function cycleDhikr(dir) {
        var L = E().DHIKRS, i, ix = 0;
        for (i = 0; i < L.length; i++) if (L[i].id === st.data.dhikr) ix = i;
        ix = (ix + dir + L.length) % L.length;
        st.data.dhikr = L[ix].id; persist(); show("count");
    }
    function cycleStyle(dir) {
        var L = E().STYLES, ix = L.indexOf(st.data.style);
        ix = (ix + dir + L.length) % L.length;
        st.data.style = L[ix]; persist(); show("count");
    }
    function pressBead() {
        var r = E().tick(st.data, st.data.dhikr, today());
        persist();
        var d = cur(), n = r.display, done = r.complete;
        var numEl = body.querySelector(".tb-num"), ofEl = body.querySelector(".tb-of"), dias = body.querySelector(".tb-dias");
        if (!numEl) { show("count"); return; }
        numEl.textContent = dg(n);
        ofEl.textContent = done && d.target === 100 ? T("مائة اليوم", "A HUNDRED TODAY") : (done ? T("أتممت الجولة", "ROUND DONE") : T("من ", "OF ") + dg(d.target));
        var ds = dias.childNodes;
        for (var j = 0; j < ds.length; j++) ds[j].classList.toggle("on", r.diamonds[j]);
        var doneEl = body.querySelector(".tb-done");
        if (done && !doneEl) body.querySelector(".tb-textcol").appendChild(el("div", "tb-done", esc(T("اضغط OK لجولة جديدة · تقبّل الله", "May Allah accept · OK starts a new round"))));
        else if (!done && doneEl) doneEl.parentNode.removeChild(doneEl);
        /* Bead walk: advance one bead; past the last, snap the string back for the next round. */
        var idx = n % N_BEADS, prev = (n - 1) % N_BEADS;
        layBeads(st.refs, idx, done, !(idx < prev));
        if (idx < prev) { /* wrapped: place without animation, then animate to the new bead */
            layBeads(st.refs, idx, done, false);
        }
        if (APL.sound && APL.sound.tick) APL.sound.tick();
    }
    function onKey(e) {
        var c = e.keyCode, K = APL.KEY;
        if (c === 447 || c === 448 || c === 449) return;
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        var _now = Date.now();
        if (e.repeat && c !== K.ENTER && st && st._lk === c && (!(c >= 37 && c <= 40) || _now - st._lt < 170)) return;
        if (st) { st._lk = c; st._lt = _now; }
        var it = st.items, f = st.f, kind = st.kind;
        if (c === 427 || c === 428) { if (kind === "dhikr" || kind === "style") show("menu"); return; }
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) {
            if (kind === "menu") close();
            else if (kind === "count") show("menu");
            else show("menu");
            return;
        }
        if (kind === "menu") {
            if (c === K.DOWN) setFocus(f + 1); else if (c === K.UP) setFocus(f - 1);
            else if (c === K.ENTER) { var t = it[f].getAttribute("data-t"); show(t); }
        } else if (kind === "dhikr") {
            if (c === K.DOWN) setFocus(f + 1); else if (c === K.UP) setFocus(f - 1);
            else if (c === K.ENTER) { st.data.dhikr = it[f].getAttribute("data-d"); persist(); show("count"); }
        } else if (kind === "style") {
            if (c === K.DOWN) setFocus(f + 1); else if (c === K.UP) setFocus(f - 1);
            else if (c === K.ENTER) { st.data.style = it[f].getAttribute("data-s"); persist(); show("count"); }
        } else if (kind === "count") {
            if (c === K.ENTER) pressBead();
            else if (c === K.RIGHT) cycleDhikr(ar() ? -1 : 1);
            else if (c === K.LEFT) cycleDhikr(ar() ? 1 : -1);
            else if (c === K.DOWN) cycleStyle(1);
            else if (c === K.UP) cycleStyle(-1);
            else if (c === 405) { E().reset(st.data, st.data.dhikr, today()); persist(); show("count"); }
        } else if (kind === "today") {
            /* a static list; all keys but Back land here */
        } else if (kind === "about") {
            if (c === K.DOWN && st.txtEl) st.txtEl.scrollTop += 140; else if (c === K.UP && st.txtEl) st.txtEl.scrollTop -= 140;
        }
        if (APL.sound && APL.sound.tick && c >= 37 && c <= 40) APL.sound.tick();
    }
    function open(done) {
        ensureCss(); if (box) close();
        st = { kind: "menu", items: [], f: 0, data: null, done: done };
        load();
        box = el("div", "tb-box apl-gbox"); var head = el("div", "tb-head"); headT = el("h1"); headS = el("p"); head.appendChild(headT); head.appendChild(headS);
        body = el("div", "tb-body"); foot = el("div", "tb-foot"); box.appendChild(head); box.appendChild(body); box.appendChild(foot);
        document.body.appendChild(box); handler = onKey; document.addEventListener("keydown", handler, true);
        box.addEventListener("click", function (ev) { var t = ev.target, host = t.closest ? (t.closest(".tb-row") || t.closest(".tb-btn")) : t, i = st.items.indexOf(host); if (i >= 0) { setFocus(i); onKey({ keyCode: APL.KEY.ENTER, preventDefault: function () {}, stopPropagation: function () {} }); } });
        show("menu");
    }
    function close() {
        if (!box) return;
        document.removeEventListener("keydown", handler, true);
        if (box.parentNode) box.parentNode.removeChild(box);
        box = null; var d = st && st.done; st = null; if (d) d();
    }
    APL.tasbih = { open: open, close: close };
})(window);
