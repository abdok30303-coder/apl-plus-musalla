/* ============================================================
   hijri-convert.js — type a date and read it in the other calendar.

   C5 idea 3: "What Hijri date is my birthday?" / "When is 15 Sha'ban this year?" answered on the TV,
   with no phone and no network. The conversion is the one js/islamic.js already uses for the calendar
   (the same offset and the same manual corrections), so the answer here matches the calendar screen.
   Entry: eight digits YYYYMMDD. Left/Right swaps the direction. Nothing is saved or sent.
   ============================================================ */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL || !APL.islamic) return;

    var box = null, handler = null, st = null;

    function ar() { return APL.lang === "ar"; }
        function TX(s) { return APL.tx ? APL.tx(s) : s; }   /* French: the English text is the key into lang-fr.js; missing = English */
    function LT(v, a, b) { return ar() ? v[a] : TX(v[b]); }
    function T(a, e) { return ar() ? a : TX(e); }
    function dg(x) { return APL.digits ? APL.digits(String(x)) : String(x); }
    function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html !== undefined) n.innerHTML = html; return n; }
    function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
    function p2(n) { return (n < 10 ? "0" : "") + n; }

    /* ---- the two conversions (pure; the same engine as the calendar screen) ---- */
    function gregOk(y, m, d) {
        if (!(y >= 1900 && y <= 2100) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return false;
        var t = new Date(y, m - 1, d);
        return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d;
    }
    function hijriOk(y, m, d) { return y >= 1300 && y <= 1600 && m >= 1 && m <= 12 && d >= 1 && d <= 30; }
    function gregToHijri(y, m, d) { return gregOk(y, m, d) ? APL.islamic.toHijri(y, m, d) : null; }
    function hijriToGreg(y, m, d) {
        if (!hijriOk(y, m, d)) return null;
        var lo = APL.islamic.jdn(1900, 1, 1), hi = APL.islamic.jdn(2100, 12, 31), want = y * 10000 + m * 100 + d, i, mid, p, h, k;
        for (i = 0; i < 26 && lo <= hi; i++) {
            mid = Math.floor((lo + hi) / 2);
            p = APL.islamic.ymd(mid);
            h = APL.islamic.toHijri(p.y, p.m, p.d);
            if (!h) return null;
            k = h.y * 10000 + h.m * 100 + h.d;
            if (k === want) return { y: p.y, m: p.m, d: p.d };
            if (k < want) lo = mid + 1; else hi = mid - 1;
        }
        return null;
    }

    /* ---- the screen ---- */
    function split(v) { return { y: +v.slice(0, 4), m: +v.slice(4, 6), d: +v.slice(6, 8) }; }

    function resultText() {
        var v = st.digits;
        if (v.length < 8) return "";
        var p = split(v);
        if (st.dir === "g2h") {
            var h = gregToHijri(p.y, p.m, p.d);
            if (!h) return T("تاريخ ميلادي غير صحيح", "Not a valid Gregorian date");
            return T("هجري: ", "Hijri: ") + APL.islamic.hijriText(h) + (h.exact === false ? " " + T("(تقديري)", "(estimate)") : "");
        }
        var g = hijriToGreg(p.y, p.m, p.d);
        if (!g) return T("تاريخ هجري غير صحيح", "Not a valid Hijri date");
        return T("ميلادي: ", "Gregorian: ") + APL.islamic.gregorian(APL.islamic.jdn(g.y, g.m, g.d)).date;
    }

    function draw() {
        if (!box) return;
        var v = st.digits, shown = "";
        if (v.length) shown = v.slice(0, 4) + (v.length > 4 ? "-" + v.slice(4, 6) : "") + (v.length > 6 ? "-" + v.slice(6, 8) : "");
        st.head.textContent = st.dir === "g2h" ? T("من ميلادي إلى هجري", "Gregorian to Hijri") : T("من هجري إلى ميلادي", "Hijri to Gregorian");
        st.sub.textContent = st.dir === "g2h" ? T("اكتب التاريخ الميلادي: سنة شهر يوم", "Type the Gregorian date: year month day") : T("اكتب التاريخ الهجري: سنة شهر يوم", "Type the Hijri date: year month day");
        var out = resultText();
        st.body.innerHTML = '<div style="font-size:74px;font-weight:700;letter-spacing:2px;text-align:center;padding:18px 0">' +
            (shown ? esc(dg(shown)) : '<span style="opacity:.35">' + esc(dg("YYYY-MM-DD")) + "</span>") + "</div>" +
            (out ? '<div style="font-size:40px;text-align:center;padding:10px 0;color:#ffd36b">' + esc(out) + "</div>" : "") +
            '<div style="font-size:24px;opacity:.7;text-align:center;padding-top:14px">' +
            esc(T("الحساب أوفلاين بنفس محرك التقويم في اللانشر، ويأخذ في حسبانه التصحيحات اليدوية إن وُجدت.", "The conversion is offline, uses the launcher's own calendar engine, and honours any manual correction.")) + "</div>";
    }

    function onKey(e) {
        if (!st) return;
        var c = e.keyCode, K = APL.KEY;
        if (c === 447 || c === 448 || c === 449) return;
        e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) {
            if (c === K.BACKSPACE && st.digits.length) { st.digits = st.digits.slice(0, -1); draw(); return; }
            close(); return;
        }
        if (c >= 48 && c <= 57) { if (st.digits.length < 8) { st.digits += String(c - 48); draw(); } return; }
        if (c >= 96 && c <= 105) { if (st.digits.length < 8) { st.digits += String(c - 96); draw(); } return; }
        if (c === K.LEFT || c === K.RIGHT) { st.dir = st.dir === "g2h" ? "h2g" : "g2h"; st.digits = ""; draw(); return; }
        if (c === 427 || c === 428) {   /* CH: today's date, in the current direction */
            var t = new Date();
            if (st.dir === "g2h") st.digits = t.getFullYear() + p2(t.getMonth() + 1) + p2(t.getDate());
            else { var h = APL.islamic.hijriToday(); st.digits = h.y + p2(h.m) + p2(h.d); }
            draw();
        }
    }

    function open(done) {
        if (box) close();
        st = { dir: "g2h", digits: "", done: done, head: null, sub: null, body: null };
        box = el("div", "apl-gbox");
        box.setAttribute("dir", ar() ? "rtl" : "ltr"); box.setAttribute("lang", ar() ? "ar" : (APL.lang === "fr" ? "fr" : "en"));
        box.style.cssText = "position:fixed;left:50%;top:50%;width:1100px;max-width:92vw;transform:translate(-50%,-50%);padding:26px 34px;border-radius:26px;z-index:9000";
        st.head = el("h1"); st.head.style.cssText = "font-size:38px;margin:0 0 6px";
        st.sub = el("p"); st.sub.style.cssText = "font-size:24px;opacity:.75;margin:0 0 10px";
        st.body = el("div");
        var foot = el("div", "", esc(T("أرقام الريموت للكتابة · ◀▶ عكس الاتجاه · CH النهاردة · رجوع مسح/إغلاق", "Remote digits to type · Left/Right swaps direction · CH today · Back deletes/closes")));
        foot.style.cssText = "font-size:22px;opacity:.65;padding-top:12px;text-align:center";
        box.appendChild(st.head); box.appendChild(st.sub); box.appendChild(st.body); box.appendChild(foot);
        document.body.appendChild(box);
        handler = onKey; document.addEventListener("keydown", handler, true);
        draw();
    }
    function close() {
        if (!box) return;
        document.removeEventListener("keydown", handler, true);
        if (box.parentNode) box.parentNode.removeChild(box);
        box = null; var d = st && st.done; st = null; if (d) d();
    }

    APL.hijriConvert = { open: open, close: close, _g2h: gregToHijri, _h2g: hijriToGreg };
})(window);
