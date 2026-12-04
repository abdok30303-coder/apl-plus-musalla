/* ============================================================
   chess.js — «الشطرنج» on the TV: one remote, two players.

   The rules live in js/chess-engine.js (loaded first). This file
   is only the screen: an 8x8 board, a gold cursor that moves with
   the arrows, OK to pick a piece and OK again to put it down, and
   a side panel with whose turn it is, what has been taken and the
   move list. Nothing animates: the cursor is a border, the pieces
   are drawn SVG, and no shape is a cross or a plus.
   ============================================================ */
(function (global) {
    var APL = global.APL || (global.APL = {});
    var ar = function () { return APL.lang === "ar"; };
    function TX(s) { return APL.tx ? APL.tx(s) : s; }
    function T(a, e) { return ar() ? a : TX(e); }
    function dg(x) { return APL.digits ? APL.digits(String(x)) : String(x); }
    function num(x) { return dg(String(x)); }
    function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html !== undefined) n.innerHTML = html; return n; }
    function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
    function lsGet(k, d) { try { var v = global.localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
    function lsSet(k, v) { try { global.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

    var SAVE_KEY = "apl.chess.v1";
    var E = global.APL_CHESS;
    var SQ = 104, BOARD_X = 1028, BOARD_Y = 120;

    /* القطع: مرسومة كلها، مفيش صور، ومفيش صليب ولا زائد في أي واحدة */
    var S0 = '<svg viewBox="0 0 48 48" width="68" height="68" stroke-linejoin="round" stroke-linecap="round">';
    var PATHS = {
        P: '<circle cx="24" cy="15" r="7"/><path d="M15 23h18l4 15H11z"/><path d="M11 38h26v5H11z"/>',
        R: '<path d="M13 41V17h5v5h5v-5h4v5h5v-5h4v24z"/><path d="M11 41h26v4H11z"/>',
        N: '<path d="M15 41V27c0-8 7-15 15-15 4 0 6 2 6 5 0 2-2 3-2 5 0 5 4 6 4 11v8z"/><circle cx="29" cy="20" r="2.2"/><path d="M13 41h26v4H13z"/>',
        B: '<path d="M24 8c6 5 9 11 9 17 0 5-4 8-9 8s-9-3-9-8c0-6 3-12 9-17z"/><path d="M16 36h16l3 5H13z"/><circle cx="24" cy="9" r="2.6"/>',
        Q: '<path d="M10 40V20l7 6 4-11 3 11 3-11 4 11 7-6v20z"/><circle cx="24" cy="7" r="3"/><path d="M10 40h28v4H10z"/>',
        K: '<path d="M13 40V23l5 5 6-13 6 13 5-5v17z"/><circle cx="24" cy="6" r="3.4"/><path d="M10 40h28v4H10z"/>'
    };
    function pieceSvg(p) {
        var c = E.col(p), t = E.typ(p);
        var fill = c === "w" ? "#F7F1E3" : "#100C16";
        var line = c === "w" ? "#0B0F18" : "#E8C86A";
        return S0.replace(">", ' fill="' + fill + '" stroke="' + line + '" stroke-width="2.4">') + (PATHS[t] || "") + "</svg>";
    }

    var CSS = "" +
        ".ch-box{position:fixed;left:0;top:0;right:0;bottom:0;z-index:9000;direction:rtl;overflow:hidden;color:#F7F1E3;" +
        "background:linear-gradient(180deg,#05070A 0%,#0B1226 100%)}" +
        "body.perf .ch-box{background:#05070A}" +
        ".ch-board{position:absolute;left:1028px;top:120px;width:832px;height:832px;box-sizing:border-box;border:3px solid rgba(212,175,106,.45);border-radius:18px;overflow:hidden}" +
        ".ch-sq{position:absolute;width:104px;height:104px;box-sizing:border-box;display:flex;align-items:center;justify-content:center}" +
        ".ch-sq.d{background:#1B1520}.ch-sq.l{background:#2E2536}" +
        ".ch-sq .ch-f{font-size:22px;color:rgba(232,200,106,.45);position:absolute;right:6px;bottom:2px}" +
        ".ch-sq .ch-r{font-size:22px;color:rgba(232,200,106,.45);position:absolute;left:6px;top:2px}" +
        ".ch-cursor{position:absolute;left:1028px;top:120px;width:104px;height:104px;box-sizing:border-box;border:4px solid #F2D492;border-radius:8px;pointer-events:none;z-index:6}" +
        ".ch-tgt{position:absolute;width:104px;height:104px;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:4}" +
        ".ch-tgt i{display:block;width:30px;height:30px;border-radius:50%;background:rgba(232,200,106,.55)}" +
        ".ch-tgt.cap i{width:88px;height:88px;background:none;border:4px solid rgba(255,107,107,.85);border-radius:50%}" +
        ".ch-sq.sel{box-shadow:inset 0 0 0 4px rgba(232,200,106,.9)}" +
        ".ch-sq.last{box-shadow:inset 0 0 0 3px rgba(95,211,196,.55)}" +
        ".ch-sq.chk{box-shadow:inset 0 0 0 4px rgba(255,107,107,.95)}" +
        ".ch-side{position:absolute;left:60px;top:120px;width:900px;height:832px;box-sizing:border-box;display:flex;flex-direction:column;gap:16px}" +
        ".ch-title{font-size:56px;font-weight:800;color:#F2D492;line-height:1.1}" +
        ".ch-sub{font-size:26px;color:#C9BFA9}" +
        ".ch-pc{display:flex;align-items:center;gap:18px;padding:14px 22px;box-sizing:border-box;border-radius:20px;background:rgba(255,255,255,.05);border:2px solid rgba(255,255,255,.12)}" +
        ".ch-pc.is-cur{border-color:#F2D492;background:rgba(212,175,106,.18)}" +
        ".ch-pc__n{font-size:36px;font-weight:800;min-width:150px}" +
        ".ch-pc__t{font-size:28px;color:#C9BFA9;flex:0 0 auto}" +
        ".ch-pc__cap{flex:1;display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-end}" +
        ".ch-pc__cap svg{width:36px;height:36px}" +
        ".ch-card{flex:1;min-height:0;box-sizing:border-box;border-radius:22px;background:rgba(255,255,255,.05);border:2px solid rgba(212,175,106,.35);padding:18px 22px;display:flex;flex-direction:column;gap:10px}" +
        ".ch-card__t{font-size:30px;font-weight:800;color:#E8C86A}" +
        ".ch-mv{font-size:28px;color:#E4DCCD;line-height:1.5;font-variant-numeric:tabular-nums;overflow:hidden;display:flex;flex-direction:column;gap:4px}" +
        ".ch-mv__r{direction:ltr;text-align:right;white-space:nowrap}" +
        ".ch-mv b{color:#E8C86A;font-weight:700}" +
        ".ch-msg{font-size:34px;font-weight:800;line-height:1.3;color:#F7F1E3}" +
        ".ch-msg.win{color:#3DDC97}.ch-msg.chk{color:#FF6B6B}" +
        ".ch-btns{display:flex;gap:18px;flex-wrap:wrap}" +
        ".ch-btn{box-sizing:border-box;border:4px solid transparent;border-radius:16px;height:88px;padding:0 30px;font-size:32px;font-weight:800;" +
        "display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.07);color:#F7F1E3}" +
        ".ch-btn.primary{background:#E8C86A;color:#1A1405}" +
        ".ch-btn.focus{border-color:#F2D492;background:rgba(212,175,106,.22);color:#fff}" +
        ".ch-btn.primary.focus{background:#F2D492;color:#1A1405}" +
        ".ch-promo{position:absolute;left:1184px;top:360px;width:520px;box-sizing:border-box;border-radius:24px;background:rgba(10,16,28,.96);" +
        "border:2px solid rgba(212,175,106,.55);padding:22px;display:flex;flex-direction:column;gap:16px;z-index:20}" +
        ".ch-promo__t{font-size:30px;font-weight:800;color:#E8C86A;text-align:center}" +
        ".ch-promo__row{display:flex;gap:14px;justify-content:center}" +
        ".ch-promo__c{width:104px;height:104px;border-radius:18px;background:rgba(255,255,255,.06);border:4px solid transparent;display:flex;align-items:center;justify-content:center}" +
        ".ch-promo__c.focus{border-color:#F2D492;background:rgba(212,175,106,.22)}" +
        ".ch-foot{position:absolute;left:60px;bottom:36px;right:60px;text-align:center;font-size:26px;color:#A89E90}" +
        ".ch-hide{display:none}";

    var box = null, boardEl = null, cursorEl = null, sideEl = null, handler = null, st = null;

    function ensureCss() {
        if (document.getElementById("ch-css")) return;
        var s = document.createElement("style"); s.id = "ch-css"; s.textContent = CSS;
        document.head.appendChild(s);
    }

    function newState() {
        return { pos: E.start(), cur: E.squareOf("e2"), sel: -1, targets: [], last: [-1, -1],
            phase: "play", moves: [], cap: { w: [], b: [] }, msg: "", promo: null, btn: 0, over: false };
    }

    function save() {
        if (!st) return;
        lsSet(SAVE_KEY, { pos: st.pos, moves: st.moves, cap: st.cap, last: st.last, msg: st.msg });
    }
    function loadSaved() {
        var s = lsGet(SAVE_KEY, null);
        if (!s || !s.pos || !s.pos.b || s.pos.b.length !== 64) return null;
        var n = newState();
        n.pos = s.pos; n.moves = s.moves || []; n.cap = s.cap || { w: [], b: [] };
        n.last = s.last || [-1, -1]; n.msg = s.msg || "";
        return n;
    }

    /* ---------- الشاشة ---------- */
    function build() {
        box = el("div", "ch-box");
        box.setAttribute("dir", "rtl");
        boardEl = el("div", "ch-board");
        var r, c, i;
        for (r = 0; r < 8; r++) {
            for (c = 0; c < 8; c++) {
                i = E.idx(r, c);
                var sq = el("div", "ch-sq " + ((r + c) % 2 ? "d" : "l"));
                sq.style.left = (c * SQ) + "px"; sq.style.top = (r * SQ) + "px";
                sq.dataset.i = i;
                if (r === 7) sq.appendChild(el("span", "ch-f", E.algebraic(i).charAt(0)));
                if (c === 7) sq.appendChild(el("span", "ch-r", String(8 - r)));
                boardEl.appendChild(sq);
            }
        }
        cursorEl = el("div", "ch-cursor");
        box.appendChild(boardEl); box.appendChild(cursorEl);
        sideEl = el("div", "ch-side");
        box.appendChild(sideEl);
        box.appendChild(el("div", "ch-foot", esc(T("الأسهم للتنقل · OK للاختيار والتحريك · رجوع = إلغاء أو خروج",
            "Arrows to move · OK to pick and place · Back = cancel or exit"))));
        document.body.appendChild(box);
        handler = onKey; document.addEventListener("keydown", handler, true);
    }

    function sqEl(i) { return boardEl.querySelector('.ch-sq[data-i="' + i + '"]'); }

    function paint() {
        if (!box || !st) return;
        var i, k, p;
        var stale = boardEl.querySelectorAll(".ch-tgt");
        for (k = 0; k < stale.length; k++) stale[k].parentNode.removeChild(stale[k]);
        for (i = 0; i < 64; i++) {
            var sq = sqEl(i);
            if (!sq) continue;
            var old = sq.querySelectorAll(".ch-piece");
            for (k = 0; k < old.length; k++) old[k].parentNode.removeChild(old[k]);
            sq.classList.remove("sel", "last", "chk");
            p = st.pos.b[i];
            if (p) {
                var pc = el("div", "ch-piece");
                pc.innerHTML = pieceSvg(p);
                pc.style.zIndex = 3;
                sq.appendChild(pc);
            }
        }
        if (st.last[0] >= 0 && sqEl(st.last[0])) sqEl(st.last[0]).classList.add("last");
        if (st.last[1] >= 0 && sqEl(st.last[1])) sqEl(st.last[1]).classList.add("last");
        if (st.sel >= 0 && sqEl(st.sel)) sqEl(st.sel).classList.add("sel");
        if (E.inCheck(st.pos, st.pos.turn)) {
            var ks = -1;
            for (i = 0; i < 64; i++) if (st.pos.b[i] === st.pos.turn + "K") ks = i;
            if (ks >= 0 && sqEl(ks)) sqEl(ks).classList.add("chk");
        }
        st.targets.forEach(function (m) {
            var d = el("div", "ch-tgt" + (m.cap ? " cap" : ""), "<i></i>");
            d.style.left = (E.fileOf(m.to) * SQ) + "px";
            d.style.top = (E.rankOf(m.to) * SQ) + "px";
            boardEl.appendChild(d);
        });
        cursorEl.style.left = (BOARD_X + E.fileOf(st.cur) * SQ) + "px";
        cursorEl.style.top = (BOARD_Y + E.rankOf(st.cur) * SQ) + "px";
        paintSide();
    }

    function paintSide() {
        var s = st.pos, turn = s.turn, h = "";
        h += '<div><div class="ch-title">' + esc(T("الشطرنج", "Chess")) + "</div>" +
            '<div class="ch-sub">' + esc(T("لاعبين على شاشة واحدة", "two players, one screen")) + "</div></div>";
        [["w", T("الأبيض", "White")], ["b", T("الأسود", "Black")]].forEach(function (x) {
            var c = x[0], caps = (st.cap[c] || []).map(function (p) { return pieceSvg(p); }).join("");
            h += '<div class="ch-pc' + (c === turn && !st.over ? " is-cur" : "") + '">' +
                '<span class="ch-pc__n">' + esc(x[1]) + "</span>" +
                '<span class="ch-pc__t">' + (c === turn && !st.over ? esc(T("دوره", "to move")) : "") + "</span>" +
                '<span class="ch-pc__cap">' + caps + "</span></div>";
        });
        var stt = E.status(s), msg = st.msg;
        if (!msg) {
            if (stt.state === "checkmate") msg = T("كش مات — ", "Checkmate — ") + T(stt.winner === "w" ? "الأبيض كسب" : "الأسود كسب", stt.winner === "w" ? "White wins" : "Black wins");
            else if (stt.state === "stalemate") msg = T("تعادل: مفيش حركة", "Draw: no legal move");
            else if (stt.state === "draw") msg = T("تعادل", "Draw");
            else if (stt.state === "check") msg = T("كش!", "Check!");
            else msg = T(turn === "w" ? "دور الأبيض" : "دور الأسود", turn === "w" ? "White to move" : "Black to move");
        }
        var cls = stt.state === "checkmate" ? " win" : (stt.state === "check" ? " chk" : "");
        var shown = st.moves.slice(-8), base = st.moves.length - shown.length;
        h += '<div class="ch-card"><div class="ch-card__t">' + esc(T("آخر الحركات", "Moves")) + "</div>" +
            '<div class="ch-mv">' + (shown.length ? shown.map(function (m, i) {
                return '<div class="ch-mv__r"><b>' + num(base + i + 1) + ".</b> " + esc(m) + "</div>";
            }).join("") : esc(T("لسه مفيش حركات", "No moves yet"))) + "</div>" +
            '<div class="ch-msg' + cls + '">' + esc(msg) + "</div></div>";
        if (st.over) {
            h += '<div class="ch-btns"><div class="ch-btn primary' + (st.btn === 0 ? " focus" : "") + '">' +
                esc(T("لعبة جديدة", "New game")) + '</div><div class="ch-btn' + (st.btn === 1 ? " focus" : "") + '">' +
                esc(T("خروج", "Exit")) + "</div></div>";
        }
        sideEl.innerHTML = h;
        var oldP = box.querySelector(".ch-promo");
        if (oldP) oldP.parentNode.removeChild(oldP);
        if (st.phase === "promo" && st.promo) {
            var pr = el("div", "ch-promo");
            var row = '<div class="ch-promo__t">' + esc(T("اختر الترقية", "Choose the promotion")) + '</div><div class="ch-promo__row">';
            ["Q", "R", "B", "N"].forEach(function (t, i) {
                row += '<div class="ch-promo__c' + (st.btn === i ? " focus" : "") + '">' + pieceSvg(st.pos.turn + t) + "</div>";
            });
            pr.innerHTML = row + "</div>";
            box.appendChild(pr);
        }
    }

    /* ---------- اللعب ---------- */
    function pickPiece(i) {
        var p = st.pos.b[i];
        if (!p || E.col(p) !== st.pos.turn) return false;
        st.sel = i;
        st.targets = E.movesFrom(st.pos, i);
        return true;
    }

    function play(mv) {
        if (mv.promo) { st.promo = mv; st.phase = "promo"; st.btn = 0; paint(); return; }
        commit(mv);
    }
    function commit(mv) {
        var mover = st.pos.turn;
        var txt = E.algebraic(mv.from) + (mv.cap ? "×" : "-") + E.algebraic(mv.to) + (mv.promo ? "=" + mv.promo : "") +
            (mv.castle ? " " + (mv.castle === "K" ? "O-O" : "O-O-O") : "");
        if (mv.cap) st.cap[mover].push(mv.cap);
        st.pos = E.apply(st.pos, mv);
        st.last = [mv.from, mv.to];
        st.moves.push(txt);
        st.sel = -1; st.targets = []; st.msg = ""; st.promo = null;
        st.cur = mv.to;
        st.phase = "play";
        var stt = E.status(st.pos);
        st.over = stt.state === "checkmate" || stt.state === "stalemate" || stt.state === "draw";
        if (st.over) st.btn = 0;
        if (APL.sound && APL.sound.tick) APL.sound.tick();
        paint(); save();
    }

    function onKey(e) {
        var c = e.keyCode, K = APL.KEY || {};
        if (!st) return;
        e.preventDefault(); e.stopPropagation();
        var back = c === K.RETURN || c === K.ESC || c === K.BACKSPACE;
        if (st.phase === "promo") {
            if (c === K.LEFT || c === K.RIGHT) { st.btn = (st.btn + (c === K.LEFT ? 1 : 3)) % 4; paint(); return; }
            if (c === K.ENTER) {
                var mv = st.promo;
                commit({ from: mv.from, to: mv.to, piece: mv.piece, cap: mv.cap, promo: ["Q", "R", "B", "N"][st.btn], ep: mv.ep, castle: mv.castle });
                return;
            }
            if (back) { st.promo = null; st.phase = "play"; st.sel = -1; st.targets = []; paint(); }
            return;
        }
        if (st.over) {
            if (c === K.LEFT || c === K.RIGHT) { st.btn = 1 - st.btn; paint(); return; }
            if (c === K.ENTER) { if (st.btn === 0) { st = newState(); paint(); save(); } else close(); return; }
            if (back) close();
            return;
        }
        if (back) {
            if (st.sel >= 0) { st.sel = -1; st.targets = []; paint(); return; }
            close(); return;
        }
        var r = E.rankOf(st.cur), f = E.fileOf(st.cur), nr = r, nf = f;
        if (c === K.LEFT) nf = Math.max(0, f - 1);
        else if (c === K.RIGHT) nf = Math.min(7, f + 1);
        else if (c === K.UP) nr = Math.max(0, r - 1);
        else if (c === K.DOWN) nr = Math.min(7, r + 1);
        else if (c === K.ENTER) {
            var hit = st.targets.filter(function (m) { return m.to === st.cur; })[0];
            if (hit) { play(hit); return; }
            if (st.sel >= 0 && st.cur === st.sel) { st.sel = -1; st.targets = []; paint(); return; }
            if (pickPiece(st.cur)) { paint(); return; }
            st.sel = -1; st.targets = []; paint(); return;
        } else return;
        st.cur = E.idx(nr, nf);
        paint();
    }

    function open() {
        if (box) close();
        ensureCss();
        build();
        st = loadSaved() || newState();
        var stt = E.status(st.pos);
        st.over = stt.state === "checkmate" || stt.state === "stalemate" || stt.state === "draw";
        paint();
    }
    function close() {
        if (handler) { document.removeEventListener("keydown", handler, true); handler = null; }
        if (box && box.parentNode) box.parentNode.removeChild(box);
        box = null; boardEl = null; cursorEl = null; sideEl = null; st = null;
    }

    APL.chess = { open: open, close: close, _engine: E, _saveKey: SAVE_KEY, _new: newState };
})(window);
