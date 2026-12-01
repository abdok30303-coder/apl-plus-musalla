/* tasbih.js — the digital tasbih window (his request, Telegram 45112252, modeled on the reference video he
   sent: a vertical string of large beads, the dhikr in calligraphy with its transliteration, a big count
   "29 OF 33", three diamond round markers, the tassel at the end of the string, and the "100 A HUNDRED TODAY"
   completion state. The beads, cord, silver ring and tassel are the real pixels from that video's frames
   (images/tasbih/), one bead sliding down through the cord zone per count like in the video). Lazy-loaded from the Prayer page service cards, engine in js/tasbih-engine.js.
   Remote only: OK counts, ◀▶ switch the dhikr, ▲▼ switch the bead style, Yellow (405) resets the current
   dhikr, CH Up/Down (427/428) = Skip on the choice screens, Back returns. Counts for today are kept on the
   device; nothing is sent. Same brown TV style as the other windows.
   His 45787934: the tasbih opens DIRECTLY on the first unfinished dhikr of the morning or evening
   adhkar (by the clock, the reader's 4:00-15:00 rule), no choice pages first; OK/▶ count one (the
   bead visibly FALLS onto the pile like the video), ◀ changes the bead style, ▲▼ and CH change the
   dhikr, Yellow resets, Back opens the menu. */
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
        ".tb-dense .tb-row{font-size:24px;padding:5px 18px;margin:2px 0;border-radius:12px}.tb-dense .tb-row small{font-size:18px}.tb-dense .tb-ban{font-size:18px;padding:2px 18px;margin:0}" +
        ".tb-row small{display:block;font-size:22px;opacity:.7}.tb-ban{margin:6px 0;padding:10px 20px;font-size:24px}.tb-warn{color:#ffd9a8}.tb-list{height:100%;overflow:hidden}.tb-txt{overflow:hidden;font-size:30px;line-height:1.7;height:66%}" +
        ".tb-countwrap{display:flex;align-items:stretch;direction:ltr;background:#000;position:absolute;left:0;top:0;right:0;bottom:0;padding:0 40px}.tb-scene-black .tb-head{display:none}.tb-scene-black .tb-foot{background:#000}.tb-beadshadow{position:absolute;left:50%;bottom:-6px;width:56px;height:10px;margin-left:-28px;border-radius:50%;background:rgba(0,0,0,.5)}" +
        ".tb-beadcol{flex:0 0 340px;margin-right:342px;display:flex;justify-content:center;overflow:hidden;position:relative}" +  /* strand center at 65% of the screen, measured from the frames (audit r6) */
        ".tb-cord{position:absolute;left:50%;width:12px;margin-left:-6px;top:-2px;bottom:-2px;background-repeat:repeat-y;background-position:center top;background-size:12px auto;transition:bottom .6s ease-out}" +  /* center-core tile at 1:1 keeps the video's rope twist readable (audit r2) */
        ".tb-marker{position:absolute;left:50%;top:0;transition:transform 1s ease-in,opacity .8s ease;pointer-events:none;z-index:1}" +
        ".tb-bead{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;justify-content:center;transition:transform .25s ease-out,opacity .25s ease-out;z-index:2}" +
        ".tb-bead img{width:106px;height:auto}" +  /* natural aspect; per-style width overrides below (his 45393394/45395216, audit r1) */
        "" +
        ".tb-tasselimg{position:absolute;left:50%;top:0;height:262px;width:auto;transform:translate(-50%,-320px);transition:transform .6s ease-out;z-index:3}" +  /* the end piece TRAVELS with the strand and arrives as the round completes (video f036->f048; audit r6) */
        ".tb-bead.tb-low img{-webkit-box-reflect:below 2px -webkit-linear-gradient(top, rgba(255,255,255,.16), transparent 55%)}" +
        ".tb-textcol{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 30px}" +
        "@font-face{font-family:'TbAmiri';src:url(fonts/amiri.woff2) format('woff2');font-weight:400;font-display:swap}" +
        "@font-face{font-family:'TbCormorant';src:url(fonts/cormorant-400.woff2) format('woff2');font-weight:400;font-display:swap}" +
        "@font-face{font-family:'TbCormorant';src:url(fonts/cormorant-500.woff2) format('woff2');font-weight:500;font-display:swap}" +
        "@font-face{font-family:'TbNumerals';src:url(fonts/tasbih-numerals.ttf) format('truetype');font-weight:400;font-display:swap}" +
        ".tb-dhikr{font-size:110px;font-weight:400;font-family:'TbAmiri',serif;color:var(--tb-tint,#f5ead6);line-height:1.5}" +
        ".tb-translit{font-size:26px;font-family:'TbCormorant',serif;font-weight:500;letter-spacing:7px;text-transform:uppercase;opacity:.75;margin-top:2px;display:flex;align-items:center;justify-content:center}" +
        ".tb-num{font-size:170px;font-weight:400;color:var(--tb-tint,#e9dfce);line-height:1.1;margin-top:6px}" +
        ".tb-countwrap.tb-ar .tb-num{font-family:'TbAmiri',serif}" +
        ".tb-countwrap.tb-en .tb-num{font-family:'TbNumerals','TbCormorant',serif}" +
        ".tb-of{font-family:'TbCormorant','TbAmiri',serif;font-feature-settings:'lnum' 1}" +  /* lining figures like the reference "OF 33" (audit r4) */
        ".tb-of{font-size:26px;letter-spacing:4px;opacity:.8;margin-top:2px}" +
        ".tb-dhikr-long{font-size:44px;font-family:'TbAmiri',serif;color:var(--tb-tint,#f5ead6);line-height:1.65;text-align:center}" +
        ".tb-setlbl{font-size:24px;opacity:.7;margin-top:6px}" +
        "@keyframes tbfade{from{opacity:0}to{opacity:1}}.tb-fadein{animation:tbfade .45s ease-out}" +
        ".tb-dias{display:flex;justify-content:center;margin-top:14px;direction:ltr}" +  /* the reference fills the diamonds left to right in every UI language (audit r6) */
        ".tb-fadl{position:absolute;left:0;right:0;top:0;bottom:0;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 120px;text-align:center}" +
        ".tb-fadl .tb-fdhikr{font-size:56px;font-family:'TbAmiri',serif;color:var(--tb-tint,#f5ead6);margin-bottom:10px;line-height:1.5}" +
        ".tb-fadl .tb-fhead{font-size:26px;letter-spacing:3px;opacity:.7;margin-bottom:16px}" +
        ".tb-fadl .tb-ftxt{font-size:36px;font-family:'TbAmiri',serif;line-height:1.8;max-height:470px;overflow:hidden}" +
        ".tb-fadl .tb-fref{font-size:24px;opacity:.65;margin-top:20px}" +
        ".tb-dia{width:16px;height:16px;margin:0 9px;border:2px solid var(--tb-tint,#d9a184);transform:rotate(45deg);box-sizing:border-box}" +
        ".tb-dia.on{background:var(--tb-tint,#ffd36b);border-color:var(--tb-tint,#ffd36b)}" +
        ".tb-box{background:linear-gradient(180deg,#412d2e 0%,#372525 45%,#1f1313 100%);border-color:#b17c6a;-webkit-backdrop-filter:none;backdrop-filter:none}body.perf .tb-box{background:#241818}";

    var box, headT, headS, body, foot, handler, handlerUp, st;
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

    /* ---------- beads: the REAL beads, cord, silver ring and tassel from the reference video frames
       (his 45191715: "the beads themselves, the ones in the video"), extracted frame-by-frame to
       images/tasbih/ (ffmpeg crops, no redraw). The string is a loop: one bead slides down through the
       exposed cord zone per count, exactly like the video; the bead that leaves at the bottom edge comes
       back around at the top edge with the next look. ---------- */
    var IMG = "images/tasbih/";
    var STYLE_CFG = {
        wood: { beads: ["wood-0.png", "wood-1.png", "wood-2.png", "wood-3.png"], pitch: 119, gap: 290, cord: "cord-gold.png", marker: "wood-marker.png", markerW: 76, tassel: false, tint: "#e9dfc9", slots: 6, beadW: 133, topBase: -124 },
        turquoise: { beads: ["turq-0.png", "turq-1.png", "turq-2.png", "turq-3.png"], pitch: 128, gap: 290, cord: "cord-blue.png", marker: "ring.png", markerW: 94, tassel: false, tint: "#e8ecf0", slots: 6, beadW: 133, topBase: -124 },
        amber: { beads: ["amber-0.png", "amber-1.png", "amber-2.png", "amber-3.png"], pitch: 124, gap: 290, cord: "cord-red.png", marker: "loop-red.png", markerW: 52, tassel: true, tint: "#f5d5a2", slots: 5, beadW: 120, topBase: -60 }
    };
    var TOP_GROUP = 3;
    function topBase(cfg) { return cfg.topBase || -Math.round(cfg.pitch * 0.9); }
    /* The marker (the ribbed ring / small wood disc / glass loop) is threaded on the string. The
       video shows it GLIDING down the strand one slot per count, not sitting fixed: at count 65 it
       is inside the top group, at 66 it rests on the pile top, at 67 it is one bead into the pile
       (f019/f026/f034). A 100-round's separators fall at 33 and 66; the end piece is the third
       (f036 at 98 shows no ring, it is the last separator itself). */
    function markerRestY(cfg) { return topBase(cfg) + TOP_GROUP * cfg.pitch - 12; }
    function ringRel(n, target) {
        var fs = target >= 67 ? [33, 66] : (target >= 34 ? [33] : []);
        for (var i = 0; i < fs.length; i++) { var rel = n - fs[i]; if (rel >= -2 && rel <= 2) return rel; }
        return -99; /* hidden */
    }
    function ringY(cfg, rel) {
        if (rel === -2) return slotY(cfg, 0) + cfg.pitch - 15;
        if (rel === -1) return slotY(cfg, 1) + cfg.pitch - 15;
        if (rel === 0) return slotY(cfg, TOP_GROUP) - 22;
        if (rel === 1) return slotY(cfg, TOP_GROUP) + cfg.pitch - 15;
        return slotY(cfg, TOP_GROUP + 1) + cfg.pitch - 15; /* rel 2 */
    }
    function placeRing(refs, n, target, instant) {
        if (!refs || !refs.marker) return;
        var rel = ringRel(n, target);
        if (instant) refs.marker.style.transition = "none";
        if (rel === -99) refs.marker.style.opacity = "0";
        else { refs.marker.style.opacity = refs.cfg.tassel ? "0.85" : "1"; refs.marker.style.transform = "translateY(" + ringY(refs.cfg, rel) + "px)"; }
        if (instant) { void refs.marker.offsetWidth; refs.marker.style.transition = ""; }
    }
    function slotY(cfg, p) {
        if (p < TOP_GROUP) return topBase(cfg) + p * cfg.pitch;
        return topBase(cfg) + TOP_GROUP * cfg.pitch + cfg.gap + (p - TOP_GROUP) * cfg.pitch;
    }
    function beadCol(style) {
        var cfg = STYLE_CFG[style] || STYLE_CFG.wood;
        var col = el("div", "tb-beadcol");
        var cord = el("div", "tb-cord");
        cord.style.backgroundImage = "url(" + IMG + cfg.cord + ")";
        col.appendChild(cord);
        var marker = null;
        if (cfg.marker) {
            marker = el("img", "tb-marker");
            marker.src = IMG + cfg.marker; marker.alt = "";
            marker.style.width = cfg.markerW + "px";
            marker.style.marginLeft = (-Math.round(cfg.markerW / 2)) + "px";
            marker.style.transform = "translateY(" + markerRestY(cfg) + "px)";
            marker.style.opacity = "0"; /* placeRing shows it in its video window */
            col.appendChild(marker);
        }
        var slots = [];
        for (var i = 0; i < cfg.slots; i++) {
            var b = el("div", "tb-bead");
            b.style.height = cfg.pitch + "px";
            var im = el("img"); im.src = IMG + cfg.beads[i % cfg.beads.length]; im.alt = "";
            im.style.width = (cfg.beadW || 106) + "px";
            b.appendChild(im);
            col.appendChild(b);
            slots.push({ el: b, img: im, p: i, v: i % cfg.beads.length });
        }
        var tas = null;
        if (cfg.tassel) {
            tas = el("img", "tb-tasselimg");
            tas.src = IMG + "tassel-amber.png"; tas.alt = "";
            col.appendChild(tas);
        }
        return { col: col, cfg: cfg, slots: slots, marker: marker, end: tas, cord: cord };
    }
    /* The end piece is threaded at the end of the string: hidden above the screen while the round is
       young, it peeks in from the top for the last beads (f036, count 98) and comes to rest at the
       bottom when the round completes (f048, count 100). */
    function endY(remaining) { return remaining >= 3 ? -320 : remaining === 2 ? -70 : remaining === 1 ? -70 : 549; }
    /* the string drains near the round's end: with 2 beads left the end piece peeks from the top edge
       above one bead (f036); with 1 left it hangs alone above the cord zone */
    function hiddenTop(remaining) { return remaining === 2 ? 2 : remaining === 1 ? TOP_GROUP : 0; }
    function beadOpacity(refs, p) {
        if (!refs.cfg.tassel) return "1";
        if (refs.completed && p >= TOP_GROUP) return "0";
        if (!refs.completed && p < TOP_GROUP && p < hiddenTop(refs.remaining)) return "0";
        return "1";
    }
    function updateEnd(refs, remaining) {
        if (!refs || !refs.end) return;
        refs.remaining = remaining;
        refs.end.style.transform = "translate(-50%," + endY(remaining) + "px)";
        /* at rest the cord disappears into the knob; mid-round it runs the full column (audit r6) */
        refs.cord.style.bottom = remaining === 0 ? "96px" : "-2px";
    }
    function laySlots(refs, animate) {
        for (var j = 0; j < refs.slots.length; j++) {
            var s = refs.slots[j];
            s.el.style.transition = animate ? "" : "none";
            s.el.style.transform = "translateY(" + slotY(refs.cfg, s.p) + "px)";
            s.el.style.opacity = beadOpacity(refs, s.p);
            s.el.classList.toggle("tb-low", s.p === refs.slots.length - 1);
        }
    }
    function advanceBeads(refs) {
        var N = refs.slots.length;
        for (var j = 0; j < refs.slots.length; j++) {
            var s = refs.slots[j];
            s.p = (s.p + 1) % N;
            if (s.p === 0) { /* the bead that left at the bottom comes back around the loop: it re-enters
                                  from ABOVE the screen and slides in, no pop (audit r6) */
                s.v = (s.v + 1) % refs.cfg.beads.length;
                s.img.src = IMG + refs.cfg.beads[s.v];
                s.el.classList.toggle("tb-low", false);
                s.el.style.transition = "none";
                s.el.style.opacity = "0";
                s.el.style.transform = "translateY(" + slotY(refs.cfg, -1) + "px)";
                void s.el.offsetWidth;
                s.el.style.transition = "";
                s.el.style.opacity = "1";
                s.el.style.transform = "translateY(" + slotY(refs.cfg, 0) + "px)";
            } else {
                s.el.style.transform = "translateY(" + slotY(refs.cfg, s.p) + "px)";
                s.el.style.opacity = beadOpacity(refs, s.p);
                s.el.classList.toggle("tb-low", s.p === N - 1);
            }
        }
    }

    /* Every 10 counts the threaded marker drops through the cord zone onto the pile and a new one
       is threaded under the top group (his 45506230: "every 10 counts the 10-separator (ring) drops";
       video: the marker is a piece of the strand, not a fixed ornament). The drop is NOT a count. */
    function dropMarker(refs) {
        if (!refs || !refs.marker) return;
        var cfg = refs.cfg, im = refs.marker;
        var y0 = markerRestY(cfg), y1 = y0 + cfg.gap + 34;
        im.style.transition = "none"; im.style.opacity = cfg.tassel ? "0.85" : "1";
        im.style.transform = "translateY(" + y0 + "px)"; void im.offsetWidth; im.style.transition = "";
        if (window.__TB_FREEZE_LOOP) { /* test hook: hold it mid-glide for screenshots */
            im.style.transition = "none";
            im.style.transform = "translateY(" + Math.round((y0 + y1) / 2) + "px)";
            im.style.opacity = "0.9";
            return;
        }
        setTimeout(function () { im.style.transform = "translateY(" + y1 + "px)"; im.style.opacity = "0"; }, 40);
        setTimeout(function () { if (im.parentNode) im.parentNode.removeChild(im); }, 1150);
        setTimeout(function () {
            if (!refs.col.isConnected) return;
            var nw = el("img", "tb-marker");
            nw.src = IMG + cfg.marker; nw.alt = "";
            nw.style.width = cfg.markerW + "px";
            nw.style.marginLeft = (-Math.round(cfg.markerW / 2)) + "px";
            nw.style.transform = "translateY(" + y0 + "px)";
            nw.style.transition = "none"; nw.style.opacity = "0"; /* the glide (placeRing) owns it now */
            refs.col.appendChild(nw);
            refs.marker = nw;
        }, 1250);
    }

    /* The tasbih shows the morning or evening adhkar by the clock (his 45787934: "the tasbih shows
       morning or evening adhkar by the time") — the adhkar reader's own lists and its 4:00-15:00
       rule (prayer-page.js) — then the eight short dhikrs after them. */
    function adhkarTab() { if (global.__TB_TAB) return global.__TB_TAB; var h = new Date().getHours(); return (h >= 4 && h < 15) ? "morning" : "evening"; }
    /* the display carries no source/narrator tails or (surah:ayah) refs (his 45965371); the
       sources stay in the data and show in the long-press virtue view instead */
    function stripRef(t) {
        var s2 = (APL.adhkarInfo && APL.adhkarInfo.clean) ? APL.adhkarInfo.clean(t) : String(t || "");
        s2 = s2.replace(/\s*\([^)]*:\d+(?:\s*[-–]\s*\d+)?\)/g, "");
        return s2.replace(/[،,\s]+[.:]?‌?$/, "").replace(/\s+$/, "");
    }
    function buildList() {
        var tab = adhkarTab();
        var src = (APL.adhkar && APL.adhkar[tab]) || [];
        var items = [], i;
        for (i = 0; i < src.length; i++) items.push({ id: "a" + (tab === "morning" ? "m" : "e") + i, ar: stripRef(src[i].text), en: "", target: src[i].count || 1, long: true, idx: i });
        for (i = 0; i < E().DHIKRS.length; i++) items.push(E().DHIKRS[i]);
        return { tab: tab, items: items, adhkarN: src.length };
    }
    function setName(tab) { return tab === "morning" ? T("أذكار الصباح", "Morning adhkar") : T("أذكار المساء", "Evening adhkar"); }
    function dLabel(d) { return d.long ? setName(st.tab) + " · " + dg(d.idx + 1) : T(d.ar, d.en); }
    function slotAt(refs, p) { for (var i = 0; i < refs.slots.length; i++) if (refs.slots[i].p === p) return refs.slots[i]; return null; }

    /* ---------- state ---------- */
    function load() { st.data = E().load(store(), today()); }
    function persist() {
        if (!E().save(store(), st.data) && APL.toast) APL.toast(T("تعذّر حفظ التسبيح، قد لا يبقى هذا العدّ.", "Could not save the tasbih; this count may not be kept."));
    }
    /* The bead style is chosen once (first open asks once), saved, and remembered afterward;
       it stays manually changeable from the menu chooser (his Telegram 45287484). */
    function markPicked() { if (!st.data.stylePicked) { st.data.stylePicked = true; persist(); } }
    function cur() { return E().dhikr(st.data.dhikr); }
    function todayN(id) { return E().todayOf(st.data, id || st.data.dhikr); }
    function disp(id) { var d = E().dhikr(id || st.data.dhikr); return E().displayCount(todayN(d.id), d.target); }

    /* ---------- screens ---------- */
    function drawMenu() {
        body.appendChild(el("h2", "", esc(T("ماذا تريد؟", "What would you like to do?"))));
        var list = el("div", "tb-list"); fillRest(list, 14);
        var d = cur(), n = disp(), tot = E().grandTotal(st.data);
        [["count", n > 0 ? T("استئناف التسبيح", "Resume the tasbih") : T("ابدأ التسبيح", "Start the tasbih"), n > 0 ? T("المتابعة من ", "Continue from ") + dg(n) + T(" من ", " of ") + dg(d.target) : T(d.ar, d.en) + " · " + dg(d.target)],
         ["dhikr", T("الذكر", "The dhikr"), dLabel(d) + " · " + T("جولته ", "its round is ") + dg(d.target)],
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
        var list = el("div", "tb-list tb-dense"); fillRest(list, 14);
        var L = E().list();
        L.forEach(function (d) {
            var main = d.long ? d.ar.slice(0, 70) + (d.ar.length > 70 ? "…" : "") : T(d.ar, d.en);
            var sub = d.long
                ? setName(st.tab) + " " + dg(d.idx + 1) + " / " + dg(st.adhkarN) + " · " + (d.target > 1 ? dg(d.target) + T(" مرات", " times") : T("مرة واحدة", "once"))
                : T(d.mAr, d.mEn) + " · " + T("جولته ", "a round is ") + dg(d.target);
            var r = el("div", "tb-row", "<div>" + esc(main) + "<small>" + esc(sub + (d.id === st.data.dhikr ? T(" · الحالي", " · current") : "")) + "</small></div>");
            r.setAttribute("data-d", d.id); st.items.push(r); list.appendChild(r);
        });
        var note = el("div", "tb-ban", esc(T("التخطي يبقي الذكر الحالي.", "Skip keeps the current dhikr.")));
        list.parentNode.insertBefore(note, list);
        moreCue(list);
        var i, cur0 = 0;
        for (i = 0; i < L.length; i++) if (L[i].id === st.data.dhikr) cur0 = i;
        st.f0 = cur0;
        foot0(T("▲▼ للتنقل · OK للاختيار · CH: تخطي · رجوع", "▲▼ move · OK select · CH: Skip · Back"));
    }
    function drawStyle() {
        body.appendChild(el("h2", "", esc(T("اختر شكل الخرز", "Choose the beads"))));
        if (!st.data.stylePicked) body.appendChild(el("div", "tb-ban", esc(T("أول مرة: اختيارك يُحفظ ولن نسأل عنه مرة أخرى — وتقدر تغيّره في أي وقت من القائمة.", "First time: your choice is saved and we will not ask again — you can change it anytime from the menu."))));
        var list = el("div", "tb-list"); fillRest(list, 14);
        var names = { wood: T("خشب", "Wood"), turquoise: T("فيروز", "Turquoise"), amber: T("كهرمان", "Amber") };
        E().STYLES.forEach(function (s, i) {
            var r = el("div", "tb-row", '<div style="display:flex;align-items:center"><span style="margin:0 12px"><img src="' + IMG + STYLE_CFG[s].beads[0] + '" style="height:64px;width:auto;vertical-align:middle" alt=""></span><span>' + esc(names[s]) + (s === st.data.style ? "<small>" + esc(T("الحالي", "current")) + "</small>" : "") + "</span></div>");
            r.setAttribute("data-s", s); st.items.push(r); list.appendChild(r);
        });
        body.appendChild(el("div", "tb-ban", esc(T("التخطي يبقي الشكل الحالي.", "Skip keeps the current beads."))));
        st.f0 = Math.max(0, E().STYLES.indexOf(st.data.style));
        foot0(T("▲▼ للتنقل · OK للاختيار · CH: تخطي · رجوع", "▲▼ move · OK select · CH: Skip · Back"));
    }
    function drawCount() {
        var d = cur(), n = disp(), done = E().complete(n, d.target);
        var wrap = el("div", "tb-countwrap");
        var refs = beadCol(st.data.style); st.refs = refs;
        var txt = el("div", "tb-textcol tb-fadein");
        var longFit = null;
        if (d.long) {
            longFit = el("div", "tb-dhikr-long");
            longFit.appendChild(el("div", "tb-dhikr-longin", esc(d.ar)));
            txt.appendChild(longFit);
            txt.appendChild(el("div", "tb-setlbl", esc(setName(st.tab) + " · " + dg(d.idx + 1) + " / " + dg(st.adhkarN))));
        } else {
            txt.appendChild(el("div", "tb-dhikr", esc(d.ar)));
            var tr = el("div", "tb-translit", esc(d.en) + '<svg width="18" height="12" viewBox="0 0 18 12" style="margin-left:10px" aria-hidden="true"><path d="M2 2l7 7 7-7" fill="none" stroke="#e9dfce" stroke-width="2.4" stroke-linecap="round" opacity=".8"/></svg>');
            tr.setAttribute("dir", "ltr");
            txt.appendChild(tr);
        }
        var num = el("div", "tb-num", esc(dg(n)));
        txt.appendChild(num);
        var of = el("div", "tb-of", done && d.target === 100 ? esc(T("مائة اليوم", "A HUNDRED TODAY")) : (done ? esc(T("أتممت الجولة", "ROUND DONE")) : esc(T("من ", "OF ") + dg(d.target))));
        txt.appendChild(of);
        var dias = el("div", "tb-dias");
        E().diamonds(n, d.target).forEach(function (on) { dias.appendChild(el("span", "tb-dia" + (on ? " on" : ""))); });
        txt.appendChild(dias);
        txt.style.flex = "1";
        txt.setAttribute("dir", APL.lang === "ar" ? "rtl" : "ltr");
        wrap.style.setProperty("--tb-tint", refs.cfg.tint);
        wrap.classList.add(APL.lang === "ar" ? "tb-ar" : "tb-en");
        wrap.appendChild(txt);
        wrap.appendChild(refs.col);
        body.appendChild(wrap);
        box.classList.add("tb-scene-black");
        st.refs = refs;
        for (var bi = 0; bi < refs.slots.length; bi++) { refs.slots[bi].v = (bi + n) % refs.cfg.beads.length; refs.slots[bi].img.src = IMG + refs.cfg.beads[refs.slots[bi].v]; }
        refs.completed = done;
        if (refs.cfg.tassel) updateEnd(refs, d.target - n);
        laySlots(refs, false);
        placeRing(refs, n, d.target, true);
        if (longFit) { /* the adhkar are long readings: start large and step down to fit, never below 32px */
            var limit = Math.max(220, wrap.clientHeight - 360), fs = 44; /* space the column actually has (the column itself grows with content, so it cannot be the measure) */
            longFit.style.fontSize = fs + "px";
            while (longFit.scrollHeight > limit && fs > 32) { fs -= 2; longFit.style.fontSize = fs + "px"; } /* his 45973075: a little shrink is allowed, never tiny (elderly readers) */
            if (longFit.scrollHeight > limit) { /* still too long at 32px (ayaat al-kursi): SCROLL it, never shrink further (his 45968972) */
                var over = longFit.scrollHeight - limit;
                longFit.style.height = limit + "px"; longFit.style.overflow = "hidden";
                var inn = longFit.firstChild;
                setTimeout(function () { inn.style.transition = "transform " + Math.max(6, Math.round(over / 40)) + "s linear"; inn.style.transform = "translateY(" + (-over) + "px)"; }, 1600);
            }
        }
        foot0(T("OK/▶ تسبيحة · مطوّلاً OK الفضل · ◀ شكل الخرز · ▲▼ أو CH الذكر · الأصفر: تصفير · رجوع", "OK/▶ count · hold OK virtue · ◀ beads · ▲▼ or CH dhikr · Yellow: reset · Back"));
    }
    /* long-press (OK held) opens the dhikr's virtue (his 45965371). Virtues come only from the
       app's own vetted adhkar-info table (a named hadith or none) or the engine's dhikr fields. */
    function fadlFor(d) {
        if (d.long && APL.adhkarInfo) {
            var info = APL.adhkarInfo.get(st.tab, d.idx);
            if (info && info.v) return { ar: info.v.ar, en: info.v.en, refAr: info.v.refAr || info.srcAr || "", refEn: info.v.refEn || info.srcEn || "" };
            if (info && info.srcAr) return { ar: "", en: "", refAr: info.srcAr, refEn: info.srcEn || "" };
            return null;
        }
        if (d.fadlAr) return { ar: d.fadlAr, en: d.fadlEn || "", refAr: d.fadlRefAr || "", refEn: d.fadlRefEn || "" };
        return { ar: d.mAr || "", en: d.mEn || "", refAr: "", refEn: "" }; /* short dhikrs at least show their meaning */
    }
    function drawFadl() {
        var d = cur(), f = fadlFor(d);
        var w = el("div", "tb-fadl");
        w.style.setProperty("--tb-tint", (st.refs && st.refs.cfg.tint) || "#f5ead6");
        w.appendChild(el("div", "tb-fdhikr", esc(d.long ? dLabel(d) : T(d.ar, d.en))));
        w.appendChild(el("div", "tb-fhead", esc(T("الفضل", "VIRTUE"))));
        var txt = (f && (APL.lang === "ar" ? f.ar : (f.en || f.ar))) || T("لم يرد في حديث مُسمّى فضلٌ مخصوص لهذا الذكر.", "No named hadith states a specific virtue for this dhikr.");
        st.txtEl = el("div", "tb-ftxt", esc(txt));
        w.appendChild(st.txtEl);
        var ref = f && (APL.lang === "ar" ? f.refAr : (f.refEn || f.refAr));
        if (ref) w.appendChild(el("div", "tb-fref", esc(ref)));
        body.appendChild(w);
        box.classList.add("tb-scene-black");
        foot0(T("رجوع", "Back"));
    }
    function drawToday() {
        body.appendChild(el("h2", "", esc(T("مجموع اليوم", "Today's total"))));
        var list = el("div", "tb-list"); fillRest(list, 14);
        var any = false;
        E().list().forEach(function (d) {
            var n = todayN(d.id); if (n <= 0) return; any = true;
            list.appendChild(el("div", "tb-row", "<div>" + esc(dLabel(d)) + "<small>" + esc(T("الجولة ", "the round is ") + dg(d.target)) + "</small></div><b style='color:#d9a184'>" + esc(dg(n)) + "</b>"));
        });
        if (!any) list.appendChild(el("div", "tb-ban", esc(T("لم تُسبّح اليوم بعد. ابدأ من القائمة.", "Nothing counted yet today. Start from the menu."))));
        body.appendChild(el("div", "tb-ban", "<b style='color:#ffd36b;font-size:32px'>" + esc(dg(E().grandTotal(st.data))) + "</b> " + esc(T("تسبيحة اليوم", "counted today"))));
        foot0(T("رجوع للقائمة", "Back to the menu"));
    }
    function drawAbout() {
        var h = '<div class="tb-ban">' + esc(T("سبحة رقمية على شكل الانشر الذي أرسله المستخدم: تفتح مباشرة على أول ذكر من أذكار الصباح أو المساء حسب الوقت (من ٤ صباحاً لـ ٣ عصراً صباحية وغيرها مسائية، قاعدة قارئ الأذكار نفسها)، وبعدها الأذكار القصيرة، وبعد كل واحد يُكمل عدده تنتقل للي بعده تلقائياً وتنزل فاصلة الذكر لحظتها بغير عدّ. خرزة تنزل تقع على اللي تحتها مع كل تسبيحة، والذكر بخط عربي كبير، والعدد واضح من بعيد، وثلاث معينات تمتلئ مع تقدم الجولة، والخرز والخيط والشرّابة هي نفسها المأخوذة من الفيديو، وحالة «مائة اليوم»، ومع كل عشر تسبيحات تهبط الفاصلة المُنَظِّمة على الخيط غير محسوبة، وفي الكهرمان تقترب قطعة النهاية مع آخر الخرز وتستقر في الأسفل عند الإتمام. العدّ يُحفظ على الجهاز ليوم واحد ويصفّر مع اليوم الجديد، والذكر وشكل الخرز يبقيان. بلا إنترنت ولا يُرسل شيء.", "A digital tasbih shaped after the reference the user sent: it opens straight onto the first unfinished dhikr of the morning or evening adhkar by the clock (morning from 4 AM to 3 PM, the adhkar reader's own rule), with the short dhikrs after them; when one finishes its count it moves to the next by itself and the dhikr-change separator drops at that moment, uncounted. A bead visibly falls onto the pile with every count, the dhikr in large Arabic calligraphy, a count readable from afar, three diamond round markers that fill as the round progresses, the very beads, cord and tassel extracted from the video frames, a 'a hundred today' state, the threaded separator ring drops on the cord uncounted after every 10 counts, and in amber the end piece draws near with the last beads and settles at the bottom on completion. Counts are kept on the device for the day and reset on a new day; the dhikr and the bead style persist. Works offline; nothing is sent.")) + "</div>";
        h += '<div class="tb-ban">' + esc(T("مفاتيحها: OK أو ▶ يسبّح، ◀ يبدّل شكل الخرز (خشب · فيروز · كهرمان)، ▲▼ أو زر القنوات يبدّل الذكر، الأصفر يصفّر الذكر الحالي، ورجوع يفتح القائمة.", "Its keys: OK or ▶ counts, ◀ switches the beads (wood, turquoise, amber), ▲▼ or the channel button switches the dhikr, Yellow resets the current dhikr, and Back opens the menu.")) + "</div>";
        body.appendChild(el("h2", "", esc(T("عن السبحة", "About the tasbih"))));
        var d = el("div", "tb-txt", h); st.txtEl = d; fillRest(d, 100); moreCue(d);
        foot0(T("▲▼ للتمرير · رجوع", "▲▼ scroll · Back"));
    }
    function show(kind, f0) {
        box.setAttribute("dir", ar() ? "rtl" : "ltr"); box.setAttribute("lang", ar() ? "ar" : "en");
        st.kind = kind; st.items = []; st.txtEl = null; st.f0 = 0; st.falling = false; body.innerHTML = "";
        box.classList.remove("tb-scene-black");
        headT.textContent = T("السبحة", "Tasbih");
        headS.textContent = T("سبحة رقمية بالخرز · عدّاد اليوم · بلا إنترنت", "A beaded digital tasbih · today's count · offline");
        if (kind === "menu") drawMenu(); else if (kind === "dhikr") drawDhikr(); else if (kind === "style") drawStyle();
        else if (kind === "count") drawCount(); else if (kind === "today") drawToday(); else if (kind === "about") drawAbout();
        else if (kind === "fadl") drawFadl();
        setFocus(f0 !== undefined ? f0 : (st.f0 || 0));
    }

    function cycleDhikr(dir) {
        var L = E().list(), i, ix = 0;
        for (i = 0; i < L.length; i++) if (L[i].id === st.data.dhikr) ix = i;
        ix = (ix + dir + L.length) % L.length;
        st.data.dhikr = L[ix].id; persist(); show("count");
        /* a MANUAL dhikr change drops nothing: the dhikr-change separator drops only when a dhikr
           finishes by itself (his 45506230: "it does NOT need to drop when skipping") */
    }
    function cycleStyle(dir) {
        var L = E().STYLES, ix = L.indexOf(st.data.style);
        ix = (ix + dir + L.length) % L.length;
        st.data.style = L[ix]; persist(); show("count");
    }
    function pressBead() {
        /* a press during the completion pause means "another round of the same dhikr": cancel the
           pending automatic switch (his 45506230: the switch happens when the dhikr finishes) */
        if (st.pendingSwitch) { clearTimeout(st.pendingSwitch); st.pendingSwitch = null; }
        if (st.falling) return; /* one bead per pull, like the reference */
        var refs = st.refs;
        if (!refs || !body.querySelector(".tb-num")) { show("count"); return; }
        var r = E().tick(st.data, st.data.dhikr, today());
        persist();
        var d = cur(), n = r.display, done = r.complete;
        st.falling = true;
        /* phase 1 (his 45787934): the lowest uncounted bead DETACHES and FALLS through the cord zone
           onto the pile — fast, ease-in, alone; it never vanishes and reappears */
        var x = slotAt(refs, TOP_GROUP - 1);
        if (x && x.el.style.opacity !== "0") {
            var yLand = slotY(refs.cfg, TOP_GROUP) - refs.cfg.pitch; /* ON the pile, not through it */
            if (window.__TB_FREEZE_LOOP) { /* test hook: hold the fall mid-glide for screenshots */
                x.el.style.transition = "none";
                x.el.style.transform = "translateY(" + Math.round((slotY(refs.cfg, TOP_GROUP - 1) + yLand) / 2) + "px)";
            } else {
                x.el.style.transition = "transform .22s ease-in";
                x.el.style.zIndex = "4";
                x.el.style.transform = "translateY(" + yLand + "px)";
            }
        } else if (refs.cfg.tassel && refs.remaining === 1 && refs.end && !window.__TB_FREEZE_LOOP) {
            /* the round's last pull brings the end piece itself down (f036 at 98: nothing is left
               up top but the string's end; audit r7) */
            refs.end.style.transition = "transform .22s ease-in";
            refs.end.style.transform = "translate(-50%," + (slotY(refs.cfg, TOP_GROUP) - 60) + "px)";
        }
        /* phase 2: the count LANDS (number, diamonds, end piece, sound), then the strand shifts one
           step: the pile sinks, a fresh bead enters from the top edge */
        setTimeout(function () {
            st.falling = false;
            var numEl = body.querySelector(".tb-num"), ofEl = body.querySelector(".tb-of"), dias = body.querySelector(".tb-dias");
            if (!numEl) return;
            numEl.textContent = dg(n);
            ofEl.textContent = done && d.target === 100 ? T("مائة اليوم", "A HUNDRED TODAY") : (done ? T("أتممت الجولة", "ROUND DONE") : T("من ", "OF ") + dg(d.target));
            var ds = dias.childNodes;
            for (var j = 0; j < ds.length; j++) ds[j].classList.toggle("on", r.diamonds[j]);
            refs.completed = done;
            if (refs.cfg.tassel) updateEnd(refs, d.target - n);
            if (APL.sound && APL.sound.tick) APL.sound.tick();
            setTimeout(function () { if (st.refs === refs && !global.__TB_FREEZE_LOOP) { advanceBeads(refs); placeRing(refs, n, d.target, false); } if (refs.end) refs.end.style.transition = ""; }, 70);
        }, window.__TB_FREEZE_LOOP ? 0 : 230);
        /* when the dhikr finishes it switches to the next one automatically, and the dhikr-change
           separator drops at that moment, uncounted (his 45506230) */
        if (done) {
            st.pendingSwitch = setTimeout(function () {
                st.pendingSwitch = null;
                st.data.dhikr = E().nextDhikr(st.data.dhikr); persist();
                show("count");
                setTimeout(function () { if (st.refs) { advanceBeads(st.refs); dropMarker(st.refs); } }, 150);
            }, 2400);
        }
    }
    function onKey(e) {
        var c = e.keyCode, K = APL.KEY;
        if (c === 447 || c === 448 || c === 449) return;
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        var _now = Date.now();
        if (e.repeat && c !== K.ENTER && st && st._lk === c && (!(c >= 37 && c <= 40) || _now - st._lt < 170)) return;
        if (st) { st._lk = c; st._lt = _now; }
        var it = st.items, f = st.f, kind = st.kind;
        if (c === 427 || c === 428) {
            if (kind === "count") { cycleDhikr(c === 427 ? 1 : -1); return; } /* CH flips the dhikr (his 45787934) */
            if (kind === "style") markPicked(); if (kind === "dhikr" || kind === "style") show("menu"); return;
        }
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) {
            if (kind === "menu") close();
            else if (kind === "count") show("menu");
            else { if (kind === "style") markPicked(); show("menu"); }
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
            else if (c === K.ENTER) { st.data.style = it[f].getAttribute("data-s"); st.data.stylePicked = true; persist(); show("count"); }
        } else if (kind === "count") {
            /* his 45787934: OK and ▶ count one; ◀ changes the bead style; ▲▼ change the dhikr
               by direction (CH flips it too, handled above) */
            if (c === K.ENTER) {
                if (e.repeat) return; /* a held OK opens the virtue view; it does not rapid-count (his 45965371) */
                pressBead();
                clearTimeout(st.holdT);
                st.holdT = setTimeout(function () { if (st && st.kind === "count") show("fadl"); }, 650);
            }
            else if (c === K.RIGHT) pressBead();
            else if (c === K.LEFT) cycleStyle(1);
            else if (c === K.DOWN) cycleDhikr(1);
            else if (c === K.UP) cycleDhikr(-1);
            else if (c === 405) { E().reset(st.data, st.data.dhikr, today()); persist(); show("count"); }
        } else if (kind === "fadl") {
            if (c === K.ENTER || c === K.LEFT || c === K.RIGHT) show("count");
            else if (c === K.DOWN && st.txtEl) st.txtEl.scrollTop += 120;
            else if (c === K.UP && st.txtEl) st.txtEl.scrollTop -= 120;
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
        var bl = buildList();
        st.tab = bl.tab; st.adhkarN = bl.adhkarN;
        E().setList(bl.items);
        load();
        box = el("div", "tb-box apl-gbox"); var head = el("div", "tb-head"); headT = el("h1"); headS = el("p"); head.appendChild(headT); head.appendChild(headS);
        body = el("div", "tb-body"); foot = el("div", "tb-foot"); box.appendChild(head); box.appendChild(body); box.appendChild(foot);
        document.body.appendChild(box); handler = onKey; document.addEventListener("keydown", handler, true);
        handlerUp = function (e) { if (e.keyCode === APL.KEY.ENTER && st) clearTimeout(st.holdT); };
        document.addEventListener("keyup", handlerUp, true);
        box.addEventListener("click", function (ev) { var t = ev.target, host = t.closest ? (t.closest(".tb-row") || t.closest(".tb-btn")) : t, i = st.items.indexOf(host); if (i >= 0) { setFocus(i); onKey({ keyCode: APL.KEY.ENTER, preventDefault: function () {}, stopPropagation: function () {} }); } });
        /* it opens DIRECTLY on the counter, no style or options page first (his 45787934): the stored
           dhikr resumes when it is still in today's list; a finished adhkar item (or a dhikr from the
           other time's set) lands on the first unfinished dhikr of this time's adhkar, and once those
           are all done it lands on the first short dhikr. */
        var ix = -1, i0, nx = -1;
        for (i0 = 0; i0 < bl.adhkarN; i0++) {
            var it1 = bl.items[i0];
            if (!E().complete(E().displayCount(E().todayOf(st.data, it1.id), it1.target), it1.target)) { nx = i0; break; }
        }
        for (i0 = 0; i0 < bl.items.length; i0++) if (bl.items[i0].id === st.data.dhikr) { ix = i0; break; }
        /* an unfinished adhkar item always wins, unless the stored dhikr is itself an unfinished
           adhkar item (resume the reading flow); after the adhkar are all done the stored dhikr
           (or the first short one) is where it lands */
        if (nx >= 0 && !(ix >= 0 && ix < bl.adhkarN)) ix = nx;
        else if (ix < 0) ix = nx >= 0 ? nx : bl.adhkarN;
        st.data.dhikr = bl.items[ix].id;
        persist();
        show("count");
    }
    function close() {
        if (!box) return;
        document.removeEventListener("keydown", handler, true);
        if (handlerUp) document.removeEventListener("keyup", handlerUp, true);
        if (box.parentNode) box.parentNode.removeChild(box);
        box = null; var d = st && st.done; st = null; if (d) d();
    }
    APL.tasbih = { open: open, close: close };
})(window);
