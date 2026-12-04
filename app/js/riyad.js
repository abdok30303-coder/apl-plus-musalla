/* riyad.js - رياض الصالحين reading window (lazy-loaded from the Prayer page, next to "حكم ومواعظ").
   The Wisdom window's sibling (js/hikam.js): the same frame, the same gold ornaments, the same remote-only keys,
   but a book read in three steps: the doors, then the hadiths of a door, then one hadith with its word meanings.
   The text is the package's own file (data/riyad/riyad.json): text only, no pictures, nothing fetched from the network.
   Every hadith keeps its own wording, its own door and its own word glosses exactly as the file has them;
   nothing is written or corrected here.
   Remote only: doors: arrows move, OK opens the door, Back closes. hadiths: Up/Down move, OK opens the hadith, Back to the doors.
   one hadith: Left/Right (or Up/Down) previous/next hadith in the same door, Back to the list. */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;
    function TX(s) { return APL.tx ? APL.tx(s) : s; }
    function ar() { return APL.lang === "ar"; }
    function T(a, e) { return ar() ? a : TX(e); }
    function dg(x) { return APL.digits ? APL.digits(String(x)) : String(x); }
    function el(tag, cls, txt) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (txt != null) e.textContent = String(txt);
        return e;
    }
    function esc(s) {
        return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    var KEY = "apl.riyad.v1", FILE = "data/riyad/riyad.json";
    var box, st, handler, cssDone = false, data = null;

    var ORN = '<svg viewBox="0 0 220 24" class="rd-orn" aria-hidden="true"><g fill="none" stroke="#D4AF37" stroke-width="1.2" stroke-linecap="round">' +
        '<path d="M6 12h78M136 12h78" stroke-opacity=".7"/><path transform="translate(98 0) scale(.24)" d="M50.0 0.0L61.5 22.3L85.4 14.6L77.7 38.5L100.0 50.0L77.7 61.5L85.4 85.4L61.5 77.7L50.0 100.0L38.5 77.7L14.6 85.4L22.3 61.5L0.0 50.0L22.3 38.5L14.6 14.6L38.5 22.3z" fill="#D4AF37" fill-opacity=".9" stroke="none"/>' +
        '<circle cx="88" cy="12" r="2" fill="#D4AF37" stroke="none"/><circle cx="132" cy="12" r="2" fill="#D4AF37" stroke="none"/></g></svg>';

    function ensureCss() {
        if (cssDone) return; cssDone = true;
        var s = el("style"); s.setAttribute("data-riyad", "1");
        s.appendChild(document.createTextNode(
            "@font-face{font-family:'RdAmiri';src:url(fonts/amiri.woff2) format('woff2');font-weight:400;font-display:swap}" +
            /* the frame: the Wisdom window's box, gold on dark, nothing blurred behind live content */
            ".rd-box{position:fixed;left:120px;top:60px;right:120px;bottom:60px;z-index:9000;display:flex;flex-direction:column;overflow:hidden;" +
            "background:radial-gradient(ellipse 70% 62% at 50% 30%,rgba(232,182,76,.16) 0%,rgba(232,182,76,.04) 55%,transparent 80%),linear-gradient(180deg,#241a20 0%,#1a1116 50%,#0f0a0d 100%);" +
            "border:2px solid #b17c6a;border-radius:28px;color:#f5ead6}" +
            "body.perf .rd-box{background:#1c1317}" +
            ".rd-head{position:relative;z-index:2;padding:20px 52px 0;display:flex;align-items:center;justify-content:space-between;gap:24px}" +
            ".rd-head h1{margin:0;font-size:34px;font-weight:600;color:#E8C86A;letter-spacing:.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
            ".rd-head span{flex:0 0 auto;font-size:26px;font-weight:700;background:rgba(0,0,0,.45);padding:4px 18px;border-radius:999px;font-variant-numeric:tabular-nums}" +
            ".rd-stage{position:relative;flex:1;min-height:0;display:flex;justify-content:center;padding:8px 52px 0}" +
            ".rd-col{position:relative;z-index:1;width:100%;max-width:1560px;min-height:0;display:flex;flex-direction:column}" +
            /* ---- the doors ---- */
            ".rd-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;align-content:start;overflow-y:auto;overflow-x:hidden;padding:6px 2px 4px}" +
            ".rd-door{display:flex;align-items:center;gap:16px;padding:16px 20px;border-radius:18px;border:2px solid rgba(232,182,76,.28);" +
            "background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.025));min-height:100px;box-sizing:border-box}" +
            ".rd-door__n{flex:0 0 auto;width:52px;height:52px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:25px;font-weight:700;color:#1c1317;background:#E8C86A}" +
            ".rd-door__w{min-width:0}.rd-door__t{display:block;font-size:27px;font-weight:700;line-height:1.35;color:#fff6e2}" +
            ".rd-door__c{display:block;font-size:20px;opacity:.7;margin-top:2px}" +
            ".rd-door.is-focused{border-color:#E8C86A;background:linear-gradient(180deg,#f7edd4,#eadfc4)}" +
            ".rd-door.is-focused .rd-door__t{color:#1c1317}.rd-door.is-focused .rd-door__c{opacity:.85;color:#3a2a12}" +
            ".rd-door.is-focused .rd-door__n{background:#1c1317;color:#E8C86A}" +
            /* ---- the hadiths of one door ---- */
            ".rd-rows{display:flex;flex-direction:column;gap:10px;overflow-y:auto;overflow-x:hidden;padding:4px 2px}" +
            ".rd-grid::-webkit-scrollbar,.rd-rows::-webkit-scrollbar{width:0;height:0}" +
            ".rd-grid,.rd-rows{scrollbar-width:none;-ms-overflow-style:none}" +
            ".rd-row{display:flex;align-items:center;gap:20px;padding:14px 24px;border-radius:16px;border:2px solid rgba(232,182,76,.22);background:rgba(255,255,255,.055);box-sizing:border-box}" +
            ".rd-row__n{flex:0 0 auto;min-width:70px;font-size:26px;font-weight:700;color:#E8C86A;text-align:center;font-variant-numeric:tabular-nums}" +
            ".rd-row__w{min-width:0}.rd-row__b{display:block;font-size:27px;line-height:1.4;color:#fff6e2;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}" +
            ".rd-row__s{display:block;font-size:20px;opacity:.62;margin-top:2px}" +
            ".rd-row.is-focused{background:#f5f5f7;border-color:#fff}" +
            ".rd-row.is-focused .rd-row__n{color:#8a5a10}.rd-row.is-focused .rd-row__b{color:#1c1d21}.rd-row.is-focused .rd-row__s{opacity:.8;color:#33353a}" +
            /* ---- one hadith ---- */
            ".rd-read{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;padding:0 0 2px;width:100%}" +
            ".rd-bab{flex:0 0 auto;font-size:26px;color:#E8C86A;text-align:center;padding:6px 22px;border:1px solid rgba(232,182,76,.38);border-radius:999px;margin-bottom:12px;max-width:100%;box-sizing:border-box;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}" +
            ".rd-text{flex:1 1 auto;min-height:0;overflow:hidden;display:flex;align-items:flex-end;justify-content:center;width:100%;max-width:1400px}" +
            ".rd-text__in{font-family:'RdAmiri',serif;line-height:1.95;text-align:center;color:#fffaf0;width:100%;text-shadow:0 2px 12px rgba(0,0,0,.7)}" +
            ".rd-gloss{flex:0 0 auto;margin-top:14px;width:100%;max-width:1400px;border-top:1px solid rgba(232,182,76,.3);padding-top:10px;display:flex;flex-wrap:wrap;gap:10px 24px;justify-content:center}" +
            ".rd-gloss__h{width:100%;text-align:center;font-size:21px;opacity:.6;margin-bottom:2px}" +
            ".rd-gloss__i{display:flex;align-items:baseline;gap:10px;background:rgba(255,255,255,.05);border:1px solid rgba(232,182,76,.25);border-radius:12px;padding:6px 16px;max-width:100%;box-sizing:border-box}" +
            ".rd-gloss__w{font-size:25px;font-weight:700;color:#E8C86A;flex:0 0 auto}" +
            ".rd-gloss__d{color:#E8C86A;opacity:.5;font-size:22px;flex:0 0 auto}" +
            ".rd-gloss__m{font-size:23px;color:#efe4cd;opacity:.92}" +
            ".rd-empty{padding:40px;text-align:center;font-size:28px;opacity:.8}" +
            ".rd-foot{position:relative;z-index:2;padding:6px 52px 16px;font-size:24px;opacity:.7;text-align:center}" +
            ".rd-orn{width:220px;height:24px;opacity:.9;display:block;margin:0 auto 4px}" +
            ".rd-src{font-size:19px;opacity:.5;margin-top:2px}" +

            "body.rd-modal .aplpage__title,body.rd-modal .aplpage__sub{visibility:hidden}"));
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

    function readStore() { try { var o = JSON.parse(global.localStorage.getItem(KEY) || "null"); return (o && typeof o === "object") ? o : {}; } catch (e) { return {}; } }
    function saveStore(o) { try { global.localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
    function remember() {
        if (!st) return;
        saveStore({ door: st.di, had: st.hi });
    }

    /* the hadiths of one door, in the file's own order */
    function ofDoor(di) {
        var out = [], d = (data && data.hadiths) || [], i;
        for (i = 0; i < d.length; i++) if (d[i] && d[i].door === di) out.push(d[i]);
        return out;
    }
    function doorName(di) {
        var d = (data && data.doors) || [], i;
        for (i = 0; i < d.length; i++) if (d[i] && d[i].id === di) return d[i].name || "";
        return "";
    }
    function countOf(di) { return ofDoor(di).length; }

    function showFocus(list, i) {
        for (var k = 0; k < list.length; k++) list[k].classList.remove("is-focused");
        var n = list[i]; if (!n) return;
        n.classList.add("is-focused");
        if (n.scrollIntoView) { try { n.scrollIntoView({ block: "nearest" }); } catch (e) { n.scrollIntoView(false); } }
    }
    /* the first words of a hadith, for the list: enough to know which one it is, never the whole text */
    function snip(t, n) {
        var s = String(t || "").replace(/\s+/g, " ").trim();
        if (s.length <= n) return s;
        s = s.slice(0, n);
        var sp = s.lastIndexOf(" ");
        if (sp > n * 0.6) s = s.slice(0, sp);
        return s + "\u2026";
    }

    /* ---------------- the doors ---------------- */
    function paintDoors(keepFocus) {
        st.view = "doors";
        var doors = (data && data.doors) || [], i;
        st.body.innerHTML = "";
        st.headT.textContent = T("رياض الصالحين", "Riyad as-Salihin");
        st.headS.textContent = dg(doors.length) + " " + T("بابًا", "doors");
        st.foot.textContent = T("الأسهم للتنقل · موافق: فتح الباب · رجوع للخروج", "Arrows: move · OK: open the door · Back: leave");
        st.srcEl.textContent = (data && data.source) ? String(data.source) : "";
        var grid = el("div", "rd-grid");
        st.focusEls = [];
        for (i = 0; i < doors.length; i++) {
            var d = doors[i], n = countOf(d.id);
            var c = el("div", "rd-door");
            c.innerHTML = '<span class="rd-door__n">' + dg(i + 1) + '</span><span class="rd-door__w"><span class="rd-door__t">' + esc(d.name || "") + '</span>' +
                '<span class="rd-door__c">' + (n ? dg(n) + " " + T("حديثًا", "hadiths") : T("لا أحاديث بعد", "no hadiths yet")) + '</span></span>';
            grid.appendChild(c);
            st.focusEls.push(c);
        }
        if (!doors.length) grid.appendChild(el("div", "rd-empty", T("ملف الأحاديث فارغ", "The hadith file is empty")));
        st.body.appendChild(grid);
        st.cols = 4;
        st.fi = Math.max(0, Math.min(st.focusEls.length - 1, keepFocus || 0));
        if (st.focusEls.length) showFocus(st.focusEls, st.fi);
    }

    /* ---------------- the hadiths of a door ---------------- */
    function openDoor(di, focusRow) {
        st.di = di;
        st.items = ofDoor(((data.doors || [])[di] || {}).id);
        st.view = "list";
        st.body.innerHTML = "";
        st.headT.textContent = doorName(((data.doors || [])[di] || {}).id) || T("باب", "Door");
        st.headS.textContent = dg(st.items.length) + " " + T("حديثًا", "hadiths");
        st.foot.textContent = T("▲▼ للتنقل · موافق: فتح الحديث · رجوع للأبواب", "Up Down: move · OK: open the hadith · Back: the doors");
        st.srcEl.textContent = "";
        var rows = el("div", "rd-rows");
        st.focusEls = [];
        if (!st.items.length) rows.appendChild(el("div", "rd-empty", T("لا أحاديث في هذا الباب بعد", "No hadiths in this door yet")));
        st.items.forEach(function (it, j) {
            var r = el("div", "rd-row"), prev = j ? st.items[j - 1] : null;
            var newBab = !prev || prev.bab !== it.bab;
            r.innerHTML = '<span class="rd-row__n">' + dg(it.id) + '</span><span class="rd-row__w"><span class="rd-row__b">' + esc(snip(it.text, 64)) + '</span>' +
                (newBab ? '<span class="rd-row__s">' + esc(it.bab || "") + '</span>' : '') + '</span>';
            rows.appendChild(r);
            st.focusEls.push(r);
        });
        st.body.appendChild(rows);
        st.fi = Math.max(0, Math.min(st.focusEls.length - 1, focusRow || 0));
        if (st.focusEls.length) showFocus(st.focusEls, st.fi);
    }

    /* ---------------- one hadith ---------------- */
    function openHadith(hi) {
        if (!st.items || !st.items.length) return;
        st.hi = Math.max(0, Math.min(st.items.length - 1, hi));
        var it = st.items[st.hi], i;
        st.view = "read";
        st.body.innerHTML = "";
        st.headT.textContent = T("حديث", "Hadith") + " " + dg(it.id);
        st.headS.textContent = dg(st.hi + 1) + " / " + dg(st.items.length);
        st.foot.textContent = T("◀▶ الحديث السابق والتالي · رجوع للقائمة", "Left Right: previous and next hadith · Back: the list");
        st.srcEl.textContent = "";
        var wrap = el("div", "rd-read");
        wrap.appendChild(el("div", "rd-bab", it.bab || ""));
        var txOut = el("div", "rd-text"), txIn = el("div", "rd-text__in");
        txIn.setAttribute("dir", "rtl");
        txIn.textContent = it.text || "";
        txOut.appendChild(txIn);
        wrap.appendChild(txOut);
        /* the word meanings, under the hadith, in smaller type */
        var g = it.gloss || [];
        if (g.length) {
            var gl = el("div", "rd-gloss");
            gl.appendChild(el("div", "rd-gloss__h", T("معاني الكلمات", "Word meanings")));
            for (i = 0; i < g.length; i++) {
                if (!g[i] || !g[i][0]) continue;
                var w = el("span", "rd-gloss__i");
                w.innerHTML = '<span class="rd-gloss__w">' + esc(g[i][0]) + '</span><span class="rd-gloss__d">\u00b7</span><span class="rd-gloss__m">' + esc(g[i][1] || "") + '</span>';
                gl.appendChild(w);
            }
            wrap.appendChild(gl);
        }
        st.body.appendChild(wrap);
        st.textEl = txIn; st.textOut = txOut;
        fitText();
        remember();
    }
    /* never cut a hadith: step the type down until the text fits the space above the word meanings */
    function fitText() {
        var tx = st && st.textEl, out = st && st.textOut;
        if (!tx || !out) return;
        var fs = 58, guard = 0;
        tx.style.fontSize = fs + "px";
        while (fs > 28 && tx.offsetHeight > out.clientHeight + 1 && guard++ < 20) { fs -= 2; tx.style.fontSize = fs + "px"; }
    }

    /* ---------------- keys ---------------- */
    function onKey(e) {
        var c = e.keyCode, K = APL.KEY;
        if (c === 447 || c === 448 || c === 449) return;
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        if (!st) return;
        var now = Date.now();
        if (e.repeat && st._lk === c && now - st._lt < 200) return;   /* a held key moves at a readable pace */
        st._lk = c; st._lt = now;
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) {
            if (st.view === "read") { openDoor(st.di, st.hi); return; }
            if (st.view === "list") { paintDoors(st.di); return; }
            close(); return;
        }
        if (st.view === "doors") {
            var n = st.focusEls.length, cols = st.cols || 4;
            if (!n) return;
            if (c === K.RIGHT) { st.fi = Math.min(n - 1, st.fi + 1); showFocus(st.focusEls, st.fi); }
            else if (c === K.LEFT) { st.fi = Math.max(0, st.fi - 1); showFocus(st.focusEls, st.fi); }
            else if (c === K.DOWN) { st.fi = Math.min(n - 1, st.fi + cols); showFocus(st.focusEls, st.fi); }
            else if (c === K.UP) { st.fi = Math.max(0, st.fi - cols); showFocus(st.focusEls, st.fi); }
            else if (c === K.ENTER || c === 34) { openDoor(st.fi, 0); }
        } else if (st.view === "list") {
            var m = st.focusEls.length;
            if (c === K.DOWN || c === K.RIGHT) { if (m) { st.fi = Math.min(m - 1, st.fi + 1); showFocus(st.focusEls, st.fi); } }
            else if (c === K.UP || c === K.LEFT) { if (m) { st.fi = Math.max(0, st.fi - 1); showFocus(st.focusEls, st.fi); } }
            else if (c === K.ENTER || c === 34) { if (m) openHadith(st.fi); }
        } else if (st.view === "read") {
            var last = st.items.length - 1;
            if (c === K.RIGHT || c === K.DOWN || c === K.ENTER || c === 34) { openHadith(st.hi >= last ? 0 : st.hi + 1); }
            else if (c === K.LEFT || c === K.UP || c === 33) { openHadith(st.hi <= 0 ? last : st.hi - 1); }
        }
        if (APL.sound && APL.sound.tick && c >= 37 && c <= 40) APL.sound.tick();
    }

    function open() {
        ensureCss(); if (box) close();
        st = { view: "doors", di: 0, hi: 0, fi: 0 };
        box = el("div", "rd-box apl-gbox");
        var head = el("div", "rd-head"), h1 = el("h1"), sp = el("span");
        head.appendChild(h1); head.appendChild(sp);
        var stage = el("div", "rd-stage"), col = el("div", "rd-col"), body = el("div", "rd-body");
        body.style.cssText = "flex:1;min-height:0;display:flex;flex-direction:column";
        col.appendChild(body); stage.appendChild(col);
        var foot = el("div", "rd-foot");
        var orn = el("div"); orn.innerHTML = ORN;
        foot.appendChild(orn.firstChild);
        var fh = el("div"), srcEl = el("div", "rd-src");
        foot.appendChild(fh); foot.appendChild(srcEl);
        box.appendChild(head); box.appendChild(stage); box.appendChild(foot);
        st.headT = h1; st.headS = sp; st.body = body; st.col = col; st.foot = fh; st.srcEl = srcEl;
        document.body.appendChild(box); document.body.classList.add("rd-modal");
        handler = onKey; document.addEventListener("keydown", handler, true);
        var keep = st;
        var go = function () {
            if (st !== keep) return;
            var o = readStore();
            paintDoors(0);
            /* start on the door the reader left last time, if the file still has it */
            if (typeof o.door === "number" && o.door >= 0 && o.door < st.focusEls.length) { st.fi = o.door; showFocus(st.focusEls, st.fi); }
        };
        if (data) { go(); return; }
        st.body.appendChild(el("div", "rd-empty", T("جارٍ القراءة…", "Reading…")));
        loadJSON(FILE, function (e, d) {
            if (st !== keep) return;
            if (e || !d || !d.hadiths) {
                st.body.innerHTML = "";
                st.body.appendChild(el("div", "rd-empty", T("تعذّر تحميل ملف الأحاديث", "Could not read the hadith file")));
                return;
            }
            data = d;
            go();
        });
    }
    function close() {
        if (!box) return;
        document.removeEventListener("keydown", handler, true);
        if (box.parentNode) box.parentNode.removeChild(box);
        document.body.classList.remove("rd-modal");
        remember();
        box = null; st = null;
    }
    APL.riyad = { open: open, close: close };
})(window);
