/* ============================================================
   bank.js — «بنك الحظ»: لعبة لوحة مصرية على التلفزيون، أوفلاين بالكامل.
   Remote only: OK = ارمي/أكّد · ◀▶ = اختيار (اشتري/مرر) · رجوع = خروج ·
   الزر الأحمر = لعبة جديدة. مفيش ولا صورة: كل حاجة CSS و SVG بخط دهبي.
   الحالة بتتحفظ على الجهاز (localStorage) عشان تكمل لو خرجت.
   ============================================================ */
(function (global) {
    "use strict";
    var APL = global.APL;
    if (!APL) return;

    var ar = function () { return APL.lang === "ar"; };
    function TX(s) { return APL.tx ? APL.tx(s) : s; }
    function T(a, e) { return ar() ? a : TX(e); }
    function dg(x) { return APL.digits ? APL.digits(String(x)) : String(x); }
    function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html !== undefined) n.innerHTML = html; return n; }
    function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
    function grp(t) { var a = String(t), o = "", i; for (i = 0; i < a.length; i++) { if (i && (a.length - i) % 3 === 0) o += ","; o += a.charAt(i); } return o; }
    function num(x) { return dg(grp(String(Math.round(x)))); }
    function lsGet(k, d) { try { var v = global.localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
    function lsSet(k, v) { try { var s = JSON.stringify(v); global.localStorage.setItem(k, s); return global.localStorage.getItem(k) === s; } catch (e) { return false; } }

    var SAVE_KEY = "apl.bank.v1";
    var START_MONEY = 20000, PASS_START = 2000, TAX = 1500, BANK_BONUS = 1500;
    var RENT_RATE = 0.12;
    var COLORS = ["#E8C86A", "#5FD3C4", "#F08A8A", "#A88BF0"];

    /* 28 خانة على محيط لوحة 8×8: 20 عقار + 8 خاصة.
       الترتيب: البداية في الركن اليمين تحت، والحركة عكس عقارب الساعة. */
    var BOARD = [
        { t: "start", ar: "البداية", en: "Start", ic: "flag" },
        { t: "p", ar: "المعادي", en: "Maadi", price: 1800, ic: "home" },
        { t: "p", ar: "الدقي", en: "Dokki", price: 2000, ic: "home" },
        { t: "c", ar: "حظ", en: "Chance", ic: "star" },
        { t: "p", ar: "المهندسين", en: "Mohandessin", price: 2200, ic: "home" },
        { t: "p", ar: "الزمالك", en: "Zamalek", price: 3000, ic: "home" },
        { t: "bank", ar: "البنك", en: "Bank", ic: "bank" },
        { t: "p", ar: "وسط البلد", en: "Downtown", price: 2400, ic: "home" },
        { t: "p", ar: "شبرا", en: "Shubra", price: 1600, ic: "home" },
        { t: "jail", ar: "السجن", en: "Jail", ic: "bars" },
        { t: "p", ar: "حلوان", en: "Helwan", price: 1400, ic: "home" },
        { t: "p", ar: "الفيوم", en: "Fayoum", price: 1500, ic: "home" },
        { t: "c", ar: "حظ", en: "Chance", ic: "star" },
        { t: "p", ar: "طنطا", en: "Tanta", price: 1700, ic: "home" },
        { t: "p", ar: "المنصورة", en: "Mansoura", price: 1900, ic: "home" },
        { t: "p", ar: "سموحة", en: "Smouha", price: 2600, ic: "home" },
        { t: "rest", ar: "استراحة", en: "Rest", ic: "moon" },
        { t: "p", ar: "العجمي", en: "Agami", price: 2000, ic: "home" },
        { t: "p", ar: "بورسعيد", en: "Port Said", price: 2100, ic: "home" },
        { t: "c", ar: "حظ", en: "Chance", ic: "star" },
        { t: "p", ar: "الغردقة", en: "Hurghada", price: 3200, ic: "home" },
        { t: "p", ar: "شرم الشيخ", en: "Sharm el-Sheikh", price: 3400, ic: "home" },
        { t: "tax", ar: "الضريبة", en: "Tax", ic: "receipt" },
        { t: "p", ar: "أسوان", en: "Aswan", price: 1500, ic: "home" },
        { t: "p", ar: "الأقصر", en: "Luxor", price: 1700, ic: "home" },
        { t: "p", ar: "مرسى مطروح", en: "Marsa Matrouh", price: 2300, ic: "home" },
        { t: "p", ar: "العلمين", en: "El Alamein", price: 2500, ic: "home" },
        { t: "p", ar: "التجمع", en: "New Cairo", price: 2800, ic: "home" }
    ];

    var CARDS = [
        { d: 1000, ar: "البنك بيصرفلك مكافأة", en: "The bank pays you a bonus" },
        { d: -500, ar: "غرامة مرور", en: "Traffic fine" },
        { d: 800, ar: "عقارك جاب إيجار", en: "Your property earned rent" },
        { d: -700, ar: "مصاريف مدرسة", en: "School fees" },
        { d: 600, ar: "هدية من صاحبك", en: "A gift from a friend" },
        { d: -400, ar: "تأمين العربية", en: "Car insurance" },
        { d: 1200, ar: "مكافأة شغل", en: "Work bonus" },
        { d: -600, ar: "صيانة البيت", en: "Home maintenance" },
        { mv: 3, ar: "تقدم 3 خانات", en: "Move forward 3" },
        { mv: -2, ar: "ارجع 2 خانات", en: "Go back 2" },
        { jail: true, ar: "روح السجن", en: "Go to jail" }
    ];

    function rentOf(c) { return c && c.price ? Math.round(c.price * RENT_RATE / 10) * 10 : 0; }
    function stepFrom(i, n) { return ((i + n) % BOARD.length + BOARD.length) % BOARD.length; }
    /* مكان الخانة على لوحة 8×8 */
    function pos(i) {
        if (i <= 7) return { c: 7 - i, r: 7 };
        if (i <= 13) return { c: 0, r: 7 - (i - 7) };
        if (i <= 21) return { c: i - 14, r: 0 };
        return { c: 7, r: i - 21 };
    }

    /* ---- أيقونات (خط دهبي رفيع، مفيش صليب ولا زائد) ---- */
    function icon(k) {
        var o = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#E8C86A" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">';
        if (k === "flag") o += '<path d="M7 21V4"/><path d="M7 5h9l-2 3 2 3H7"/>';
        else if (k === "home") o += '<path d="M4 11l8-6 8 6"/><path d="M6 11v9h12v-9"/><path d="M10 20v-5h4v5"/>';
        else if (k === "bank") o += '<path d="M3 10l9-5 9 5"/><path d="M5 10v9M9.5 10v9M14.5 10v9M19 10v9"/><path d="M3 21h18"/>';
        else if (k === "star") o += '<path d="M12 3l2.3 4.9 5.2.7-3.8 3.6 1 5.2L12 15l-4.7 2.4 1-5.2-3.8-3.6 5.2-.7z"/>';
        else if (k === "bars") o += '<path d="M6 4v16M10.5 4v16M13.5 4v16M18 4v16"/><path d="M4 6h16M4 18h16"/>';
        else if (k === "moon") o += '<path d="M16 4a8 8 0 1 0 4 12 6.5 6.5 0 0 1-4-12z"/>';
        else if (k === "receipt") o += '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>';
        return o + "</svg>";
    }
    function dieSvg(v) {
        var P = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[26, 26], [50, 50], [74, 74]],
            4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
            6: [[28, 26], [72, 26], [28, 50], [72, 50], [28, 74], [72, 74]] };
        var s = '<svg viewBox="0 0 100 100" width="86" height="86"><rect x="3" y="3" width="94" height="94" rx="18" fill="#f2e8d2"/>';
        (P[v] || P[1]).forEach(function (p) { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="8" fill="#2a1f16"/>'; });
        return s + "</svg>";
    }

    var CSS = "" +
        ".bk-box{position:fixed;left:40px;top:30px;right:40px;bottom:30px;z-index:9000;display:flex;gap:30px;padding:24px;box-sizing:border-box;" +
        "border:3px solid #E8C86A;border-radius:28px;background:#120d13;color:#fff;overflow:hidden;box-shadow:0 0 60px rgba(0,0,0,.7)}" +
        "body.perf .bk-box{background:#120d13}" +
        ".bk-board{position:relative;width:944px;height:944px;flex:0 0 944px;border-radius:22px;background:radial-gradient(circle at 50% 40%,#231a20 0%,#150f16 70%)}" +
        ".bk-cell{position:absolute;width:112px;height:112px;box-sizing:border-box;border-radius:14px;background:rgba(255,255,255,.045);border:1px solid rgba(232,200,106,.22);" +
        "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;overflow:hidden}" +
        ".bk-cell.is-here{border-color:#E8C86A;box-shadow:inset 0 0 0 2px rgba(232,200,106,.5);background:rgba(232,200,106,.12)}" +
        ".bk-nm{font-size:17px;font-weight:600;line-height:1.15;text-align:center;padding:0 4px;color:#f4ecdf;max-height:40px;overflow:hidden}" +
        ".bk-pr{font-size:15px;color:#E8C86A;opacity:.9}" +
        ".bk-own{position:absolute;left:0;top:0;right:0;height:5px}" +
        ".bk-tok{position:absolute;bottom:5px;display:flex;gap:3px}" +
        ".bk-dot{width:14px;height:14px;border-radius:50%;box-shadow:0 0 0 2px rgba(0,0,0,.55)}" +
        ".bk-center{position:absolute;left:112px;top:112px;width:720px;height:720px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:20px;box-sizing:border-box;text-align:center}" +
        ".bk-dice{display:flex;gap:18px;align-items:center;justify-content:center}" +
        ".bk-msg{font-size:31px;line-height:1.45;font-weight:600;color:#f6efe2;max-width:660px;min-height:92px}" +
        ".bk-card{margin-top:6px;width:620px;box-sizing:border-box;border-radius:20px;border:2px solid rgba(232,200,106,.55);background:rgba(28,20,28,.96);padding:18px 22px;display:flex;flex-direction:column;gap:14px}" +
        ".bk-card__t{font-size:26px;color:#E8C86A;font-weight:700}" +
        ".bk-card__s{font-size:24px;color:#e9e0d2;line-height:1.4}" +
        ".bk-btns{display:flex;gap:16px;justify-content:center}" +
        ".bk-btn{font-size:27px;font-weight:700;padding:12px 30px;border-radius:16px;border:2px solid rgba(232,200,106,.5);color:#e9e0d2;background:rgba(255,255,255,.05)}" +
        ".bk-btn.is-f{background:#E8C86A;color:#221a10;border-color:#E8C86A}" +
        ".bk-side{flex:1;min-width:0;display:flex;flex-direction:column;gap:14px}" +
        ".bk-title{font-size:36px;font-weight:700;color:#E8C86A;margin:0}" +
        ".bk-turn{font-size:26px;color:#efe6d6;display:flex;align-items:center;gap:12px}" +
        ".bk-pl{display:flex;flex-direction:column;gap:10px;margin-top:4px}" +
        ".bk-prow{display:flex;align-items:center;gap:14px;font-size:27px;padding:10px 16px;border-radius:16px;background:rgba(255,255,255,.045);border:2px solid transparent}" +
        ".bk-prow.is-cur{border-color:#E8C86A;background:rgba(232,200,106,.14)}" +
        ".bk-prow.is-out{opacity:.4}" +
        ".bk-pm{margin-left:auto;font-size:26px;color:#E8C86A;font-weight:700}" +
        ".bk-log{flex:1;min-height:0;display:flex;flex-direction:column;gap:8px;font-size:22px;color:#cfc6b8;overflow:hidden}" +
        ".bk-log div{line-height:1.35;border-right:3px solid rgba(232,200,106,.35);padding-right:10px}" +
        ".bk-foot{font-size:21px;color:#a89e90;text-align:center;line-height:1.5}";

    var box = null, handler = null, st = null, timers = [];
    function later(fn, ms) { timers.push(global.setTimeout(fn, ms)); }
    function clearTimers() { timers.forEach(function (t) { global.clearTimeout(t); }); timers = []; }
    function ensureCss() {
        if (document.getElementById("bk-css")) return;
        var s = document.createElement("style"); s.id = "bk-css"; s.textContent = CSS;
        document.head.appendChild(s);
    }

    /* ---- حالة ---- */
    function pname(i) { return T("لاعب", "Player") + " " + num(i + 1); }
    function newState(n) {
        var ps = [], i;
        for (i = 0; i < n; i++) ps.push({ pos: 0, money: START_MONEY, jail: 0, out: false, name: pname(i) });
        return { n: n, cur: 0, phase: "roll", dice: [1, 1], owned: {}, log: [], msg: "", card: null, choice: 0, over: false, win: -1, rolled: 0, players: ps };
    }
    function save() {
        if (!st) return;
        lsSet(SAVE_KEY, { n: st.n, cur: st.cur, phase: st.phase === "setup" ? "roll" : st.phase, dice: st.dice,
            owned: st.owned, players: st.players, over: st.over, win: st.win, msg: st.msg, log: st.log.slice(0, 8), rolled: st.rolled });
    }
    function loadSaved() {
        var s = lsGet(SAVE_KEY, null);
        if (!s || !s.players || s.players.length < 2) return null;
        if (s.over || s.win >= 0) return null;
        var alive = s.players.filter(function (p) { return !p.out; });
        if (alive.length < 2) return null;
        return { n: s.players.length, cur: s.cur | 0, phase: "roll", dice: s.dice || [1, 1], owned: s.owned || {},
            log: s.log || [], msg: s.msg || "", card: null, choice: 0, over: false, win: -1, players: s.players, rolled: s.rolled | 0 };
    }

    /* ---- الرسم ---- */
    function build() {
        box = el("div", "bk-box");
        box.setAttribute("dir", ar() ? "rtl" : "ltr");
        var board = el("div", "bk-board"), i;
        for (i = 0; i < BOARD.length; i++) {
            var c = BOARD[i], p = pos(i), cell = el("div", "bk-cell");
            cell.style.left = (p.c * 118) + "px";
            cell.style.top = (p.r * 118) + "px";
            cell.dataset.i = i;
            cell.innerHTML = icon(c.ic) + '<div class="bk-nm">' + esc(ar() ? c.ar : c.en) + "</div>" +
                (c.price ? '<div class="bk-pr">' + num(c.price) + "</div>" : "");
            cell.appendChild(el("div", "bk-own"));
            cell.appendChild(el("div", "bk-tok"));
            board.appendChild(cell);
        }
        var ctr = el("div", "bk-center");
        ctr.innerHTML = '<div class="bk-dice"><span class="bk-d1"></span><span class="bk-d2"></span></div><div class="bk-msg"></div><div class="bk-card" style="display:none"></div>';
        board.appendChild(ctr);
        var side = el("div", "bk-side");
        side.innerHTML = '<h1 class="bk-title">' + esc(T("بنك الحظ", "Bank el-Haz")) + "</h1>" +
            '<div class="bk-turn"></div><div class="bk-pl"></div><div class="bk-log"></div>' +
            '<div class="bk-foot">' + esc(T("OK = ارمي · ◀▶ = اختيار · رجوع = خروج · الزر الأحمر = لعبة جديدة",
                "OK = roll · Left/Right = choose · Back = exit · Red = new game")) + "</div>";
        box.appendChild(board); box.appendChild(side);
        document.body.appendChild(box);
        handler = onKey; document.addEventListener("keydown", handler, true);
    }

    function cellEl(i) { return box.querySelector('.bk-cell[data-i="' + i + '"]'); }

    function paint() {
        if (!box || !st) return;
        /* لوحة */
        var i;
        for (i = 0; i < BOARD.length; i++) {
            var ce = cellEl(i); if (!ce) continue;
            var ow = st.owned[i];
            ce.classList.toggle("is-here", st.players.some(function (p, k) { return !p.out && p.pos === i && k === st.cur; }));
            ce.querySelector(".bk-own").style.background = ow != null ? COLORS[ow % COLORS.length] : "transparent";
            var tk = ce.querySelector(".bk-tok"); tk.innerHTML = "";
            st.players.forEach(function (p, k) {
                if (p.out || p.pos !== i) return;
                var d = el("span", "bk-dot"); d.style.background = COLORS[k % COLORS.length]; tk.appendChild(d);
            });
        }
        /* النرد */
        var d1 = box.querySelector(".bk-d1"), d2 = box.querySelector(".bk-d2");
        if (d1) d1.innerHTML = dieSvg(st.dice[0]);
        if (d2) d2.innerHTML = dieSvg(st.dice[1]);
        /* الرسالة */
        var m = box.querySelector(".bk-msg");
        if (m) m.textContent = st.msg || "";
        /* اللاعبين */
        var cur = st.players[st.cur] || {};
        var turn = box.querySelector(".bk-turn");
        if (turn) {
            turn.innerHTML = '<span class="bk-dot" style="width:18px;height:18px;background:' + COLORS[st.cur % COLORS.length] + '"></span>' +
                esc(st.phase === "setup" ? T("لعبة جديدة", "New game") : (cur.name || "") + " · " + T("دورك", "your turn"));
        }
        var pl = box.querySelector(".bk-pl"); if (pl) {
            pl.innerHTML = "";
            st.players.forEach(function (p, k) {
                var row = el("div", "bk-prow" + (k === st.cur && st.phase !== "setup" ? " is-cur" : "") + (p.out ? " is-out" : ""));
                row.innerHTML = '<span class="bk-dot" style="width:18px;height:18px;background:' + COLORS[k % COLORS.length] + '"></span>' +
                    "<span>" + esc(p.name) + (p.jail ? " · " + esc(T("في السجن", "in jail")) : "") + (p.out ? " · " + esc(T("خرج", "out")) : "") + "</span>" +
                    '<span class="bk-pm">' + num(p.money) + "</span>";
                pl.appendChild(row);
            });
        }
        var lg = box.querySelector(".bk-log"); if (lg) {
            lg.innerHTML = st.log.slice(0, 4).map(function (x) { return "<div>" + esc(x) + "</div>"; }).join("");
        }
        paintCard();
    }

    function paintCard() {
        var card = box.querySelector(".bk-card");
        if (!card) return;
        if (st.phase === "setup") {
            card.style.display = "flex";
            card.innerHTML = '<div class="bk-card__t">' + esc(T("عدد اللاعبين", "Number of players")) + "</div>" +
                '<div class="bk-card__s" style="font-size:56px;font-weight:700;color:#E8C86A">' + num(st.n) + "</div>" +
                '<div class="bk-card__s">' + esc(T("◀ ▶ لتغيير العدد · OK للبدء", "Left/Right to change · OK to start")) + "</div>";
            return;
        }
        if (st.phase === "buy" && st.card) {
            card.style.display = "flex";
            card.innerHTML = '<div class="bk-card__t">' + esc(st.card.t) + "</div>" +
                '<div class="bk-card__s">' + esc(st.card.s) + "</div>" +
                '<div class="bk-btns"><span class="bk-btn' + (st.choice === 0 ? " is-f" : "") + '">' + esc(T("اشتري", "Buy")) + "</span>" +
                '<span class="bk-btn' + (st.choice === 1 ? " is-f" : "") + '">' + esc(T("مرر", "Pass")) + "</span></div>";
            return;
        }
        if (st.phase === "card" && st.card) {
            card.style.display = "flex";
            card.innerHTML = '<div class="bk-card__t">' + esc(st.card.t) + "</div>" +
                '<div class="bk-card__s">' + esc(st.card.s) + "</div>" +
                '<div class="bk-card__s" style="opacity:.7;font-size:21px">' + esc(T("OK للمتابعة", "OK to continue")) + "</div>";
            return;
        }
        if (st.phase === "over") {
            card.style.display = "flex";
            card.innerHTML = '<div class="bk-card__t">' + esc(T("خلصت اللعبة", "Game over")) + "</div>" +
                '<div class="bk-card__s" style="font-size:34px;color:#E8C86A">' + esc((st.players[st.win] || {}).name || "") + " " + esc(T("كسب", "wins")) + "</div>" +
                '<div class="bk-card__s">' + esc(T("OK للعب تاني · رجوع للخروج", "OK to play again · Back to exit")) + "</div>";
            return;
        }
        if (st.phase === "exit") {
            card.style.display = "flex";
            card.innerHTML = '<div class="bk-card__t">' + esc(T("تخرج من اللعبة؟", "Leave the game?")) + "</div>" +
                '<div class="bk-card__s">' + esc(T("اللعبة محفوظة، هتكمل من مكانها لما ترجع.", "The game is saved; you will continue where you left off.")) + "</div>" +
                '<div class="bk-btns"><span class="bk-btn is-f">' + esc(T("أيوه اخرج", "Yes, leave")) + "</span>" +
                '<span class="bk-btn">' + esc(T("كمّل", "Keep playing")) + "</span></div>";
            return;
        }
        card.style.display = "none";
        card.innerHTML = "";
    }

    function say(a, e, log) {
        st.msg = T(a, e);
        if (log) { st.log.unshift(st.msg); st.log = st.log.slice(0, 8); }
    }

    /* ---- اللعب ---- */
    function start() {
        var n = st.n, keep = st;
        st = newState(n);
        say("ارمِ النرد بالـ OK", "Press OK to roll");
        paint(); save();
    }

    function roll() {
        st.dice = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
        var sum = st.dice[0] + st.dice[1];
        st.phase = "move";
        var p = st.players[st.cur];
        say(p.name + ": " + num(st.dice[0]) + " + " + num(st.dice[1]) + " = " + num(sum), p.name + ": " + num(st.dice[0]) + " + " + num(st.dice[1]) + " = " + num(sum), true);
        paint();
        var left = sum, tick = 0;
        (function hop() {
            if (!st || st.phase !== "move") return;
            if (left <= 0) { land(); return; }
            p.pos = stepFrom(p.pos, 1);
            left--;
            if (p.pos === 0) { p.money += PASS_START; say(T("عدّيت البداية: ", "Passed start: ") + "+" + num(PASS_START), T("عدّيت البداية: ", "Passed start: ") + "+" + num(PASS_START), true); }
            paint();
            if (APL.sound && APL.sound.tick && (tick++ % 2 === 0)) APL.sound.tick();
            later(hop, 90);
        })();
    }

    function pay(p, amt, why) {
        p.money -= amt;
        if (p.money < 0) {
            p.money = 0; p.out = true;
            say(p.name + ": " + why + " · " + T("معندوش فلوس، خرج من اللعبة", "no money left, out of the game"), p.name + ": " + why + " · out", true);
            checkWin();
            return true;
        }
        return false;
    }

    function checkWin() {
        var alive = st.players.filter(function (p) { return !p.out; });
        if (alive.length <= 1) {
            st.over = true; st.win = st.players.indexOf(alive[0]);
            st.phase = "over";
            say(T("خلصت اللعبة", "Game over"), T("خلصت اللعبة", "Game over"), true);
            return true;
        }
        return false;
    }

    function land() {
        var p = st.players[st.cur], c = BOARD[p.pos];
        st.phase = "end";
        if (c.t === "p") {
            var ow = st.owned[p.pos];
            if (ow == null) {
                st.phase = "buy"; st.choice = 0;
                st.card = { t: (ar() ? c.ar : c.en), s: T("السعر ", "Price ") + num(c.price) + " · " + T("الإيجار ", "Rent ") + num(rentOf(c)) + " · " + T("معاك ", "you have ") + num(p.money) };
                say(T("أرض للبيع: ", "For sale: ") + (ar() ? c.ar : c.en), T("أرض للبيع: ", "For sale: ") + (ar() ? c.ar : c.en), true);
            } else if (ow === st.cur) {
                say(T("أرضك، مفيش حاجة تدفعها", "Your own land, nothing to pay"), T("أرضك، مفيش حاجة تدفعها", "Your own land, nothing to pay"), true);
            } else {
                var r = rentOf(c), owner = st.players[ow];
                owner.money += r;
                var broke = pay(p, r, T("إيجار ", "rent ") + num(r));
                if (!broke) say(T("إيجار ", "Rent ") + num(r) + T(" لـ ", " to ") + owner.name, T("إيجار ", "Rent ") + num(r) + T(" لـ ", " to ") + owner.name, true);
            }
        } else if (c.t === "c") {
            var k = Math.floor(Math.random() * CARDS.length), cd = CARDS[k];
            var txt = (ar() ? cd.ar : cd.en);
            if (cd.d) {
                if (cd.d > 0) { p.money += cd.d; say(txt + ": +" + num(cd.d), txt + ": +" + num(cd.d), true); }
                else { var b2 = pay(p, -cd.d, txt); if (!b2) say(txt + ": -" + num(-cd.d), txt + ": -" + num(-cd.d), true); }
                st.phase = "end";
            } else if (cd.mv) {
                st.card = null;
                say(txt, txt, true);
                st.phase = "move";
                var left = Math.abs(cd.mv), dir = cd.mv > 0 ? 1 : -1;
                (function hop2() {
                    if (!st || st.phase !== "move") return;
                    if (left <= 0) { land(); return; }
                    p.pos = stepFrom(p.pos, dir); left--;
                    if (dir > 0 && p.pos === 0) { p.money += PASS_START; }
                    paint();
                    later(hop2, 90);
                })();
                paint(); return;
            } else if (cd.jail) {
                p.pos = 9; p.jail = 1;
                say(txt + " · " + T("توقف دور", "skip a turn"), txt + " · skip a turn", true);
                st.phase = "end";
            }
        } else if (c.t === "bank") {
            p.money += BANK_BONUS;
            say(T("البنك: +", "Bank: +") + num(BANK_BONUS), T("البنك: +", "Bank: +") + num(BANK_BONUS), true);
        } else if (c.t === "tax") {
            var b3 = pay(p, TAX, T("ضريبة", "tax"));
            if (!b3) say(T("ضريبة: -", "Tax: -") + num(TAX), T("ضريبة: -", "Tax: -") + num(TAX), true);
        } else if (c.t === "jail") {
            p.jail = 1;
            say(T("السجن: توقف دور", "Jail: skip a turn"), T("السجن: توقف دور", "Jail: skip a turn"), true);
        } else if (c.t === "rest") {
            say(T("استراحة، خد نفسك", "A rest, take a breath"), T("استراحة، خد نفسك", "A rest, take a breath"), true);
        } else {
            say(T("البداية", "Start"), T("البداية", "Start"), true);
        }
        if (st.phase !== "over") st.phase = st.phase === "move" ? "move" : (st.phase === "buy" ? "buy" : "end");
        paint(); save();
    }

    function buy(chosen) {
        var p = st.players[st.cur], c = BOARD[p.pos];
        if (chosen === 0) {
            if (p.money >= c.price) {
                p.money -= c.price; st.owned[p.pos] = st.cur;
                say(T("اشتريت ", "You bought ") + (ar() ? c.ar : c.en) + " · -" + num(c.price), T("اشتريت ", "You bought ") + (ar() ? c.ar : c.en) + " · -" + num(c.price), true);
            } else {
                say(T("معاكش تمنها", "You cannot afford it"), T("معاكش تمنها", "You cannot afford it"), true);
            }
        } else {
            say(T("مررت ", "You passed ") + (ar() ? c.ar : c.en), T("مررت ", "You passed ") + (ar() ? c.ar : c.en), true);
        }
        st.card = null; st.phase = "end"; paint(); save();
    }

    function nextTurn() {
        st.card = null;
        var guard = 0;
        do {
            st.cur = (st.cur + 1) % st.players.length;
            guard++;
            var p = st.players[st.cur];
            if (p.out) continue;
            if (p.jail) {
                p.jail = 0;
                st.phase = "roll";
                say(p.name + ": " + T("كان في السجن، الدور اللي فات", "was in jail last turn") + " · " + T("ارمِ", "roll"), p.name + ": " + T("كان في السجن، الدور اللي فات", "was in jail last turn") + " · " + T("ارمِ", "roll"), true);
                paint(); save();
                return;
            }
            break;
        } while (guard < 12);
        st.phase = "roll";
        say(st.players[st.cur].name + ": " + T("ارمِ النرد", "roll the dice"), st.players[st.cur].name + ": " + T("ارمِ النرد", "roll the dice"), true);
        paint(); save();
    }

    function onKey(e) {
        var c = e.keyCode, K = APL.KEY;
        if (!st) return;
        e.preventDefault(); e.stopPropagation();
        if (st.phase === "setup") {
            if (c === K.LEFT || c === K.DOWN) { st.n = Math.max(2, st.n - 1); paint(); }
            else if (c === K.RIGHT || c === K.UP) { st.n = Math.min(4, st.n + 1); paint(); }
            else if (c === K.ENTER) start();
            else if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) close();
            return;
        }
        if (c === K.RED) { st.phase = "exit"; st.exitNew = true; paint(); return; }
        if (st.phase === "exit") {
            if (c === K.ENTER) {
                if (st.exitNew) { st.exitNew = false; st = newState(st.n); st.phase = "setup"; st.n = 2; paint(); }
                else close();
            } else if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) { st.phase = "roll"; st.exitNew = false; paint(); }
            return;
        }
        if (st.phase === "over") {
            if (c === K.ENTER) { st = newState(st.n); st.phase = "setup"; st.n = 2; paint(); save(); }
            else if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) close();
            return;
        }
        if (st.phase === "buy") {
            if (c === K.LEFT || c === K.RIGHT || c === K.UP || c === K.DOWN) { st.choice = 1 - st.choice; paint(); }
            else if (c === K.ENTER) buy(st.choice);
            return;
        }
        if (st.phase === "card" || st.phase === "end") {
            if (c === K.ENTER) nextTurn();
            else if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) { st.phase = "exit"; st.exitNew = false; paint(); }
            return;
        }
        if (st.phase === "roll") {
            if (c === K.ENTER) roll();
            else if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) { st.phase = "exit"; st.exitNew = false; paint(); }
            return;
        }
        if (st.phase === "move") return;
        if (c === K.RETURN || c === K.ESC || c === K.BACKSPACE) { st.phase = "exit"; st.exitNew = false; paint(); }
    }

    function open() {
        if (box) close();
        ensureCss();
        var s = loadSaved();
        build();
        if (s) {
            st = s;
            say(T("كمّلت اللعبة المحفوظة", "Resumed the saved game"), T("كمّلت اللعبة المحفوظة", "Resumed the saved game"));
        } else {
            st = newState(2); st.phase = "setup"; st.n = 2;
        }
        paint();
    }
    function close() {
        if (!box) return;
        clearTimers();
        save();
        document.removeEventListener("keydown", handler, true);
        if (box.parentNode) box.parentNode.removeChild(box);
        box = null; st = null;
    }

    APL.bank = { open: open, close: close,
        /* للحسابات والاختبارات */
        _board: BOARD, _pos: pos, _rent: rentOf, _step: stepFrom, _cards: CARDS,
        _new: newState, _saveKey: SAVE_KEY };
})(window);
