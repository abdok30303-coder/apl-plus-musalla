/* ============================================================
   chess.js — «الشطرنج» on the TV: one remote, two players.

   The rules live in js/chess-engine.js (loaded first). This file
   is only the screen: a 960 board on the right, an 840 panel on
   the left (turn, taken pieces, moves, hint), the promotion
   dialog and the end dialog. Design v2: no blur, no transform,
   no animation — every state is a colour and a border. Nothing
   here is a cross, a plus or a four-point star.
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
    var SQ = 120;                       /* 8 × 120 = 960 */

    /* القطع: SVG مملوءة، viewBox 100، مفيش صليب ولا زائد ولا معين في أي واحدة */
    var S0 = '<svg viewBox="0 0 100 100" width="112" height="112" stroke-linejoin="round" stroke-linecap="round">';
    var PATHS = {
        K: '<path d="M22 84h56l-4-14H26z"/><path d="M26 66 14 30l22 16 14-24 14 24 22-16-12 36z"/>' +
            '<circle cx="14" cy="26" r="7"/><circle cx="50" cy="16" r="7"/><circle cx="86" cy="26" r="7"/>',
        Q: '<path d="M22 86h56l-4-14H26z"/><path d="M28 68 12 28l24 18 14-26 14 26 24-18-16 40z"/>' +
            '<circle cx="12" cy="24" r="7"/><circle cx="88" cy="24" r="7"/><circle cx="50" cy="12" r="7"/>',
        R: '<path d="M20 86h60v-12H20z"/><path d="M26 72h48l-4-34H30z"/>' +
            '<path d="M20 38h60V14H66v8H56v-8H44v8H34v-8H20z"/>',
        B: '<path d="M22 86h56l-4-12H26z"/><path d="M32 72c-8-14-4-32 18-52 22 20 26 38 18 52z"/>' +
            '<circle cx="50" cy="14" r="8"/>',
        N: '<path d="M22 86h60l-4-14c6-26-4-48-30-60l-4 12-20 22 6 10 14-6-12 18c-6 8-8 12-10 18z"/>',
        P: '<path d="M20 90h60l-6-14H26z"/><path d="M30 76c2-16 8-22 20-26-14-6-14-30 0-30s14 24 0 30c12 4 18 10 20 26z"/>'
    };
    function pieceSvg(p) {
        var c = E.col(p), t = E.typ(p);
        var fill = c === "w" ? "#FFF3C9" : "#1B2340";
        var line = c === "w" ? "#6B5316" : "#E8C86A";
        return S0.replace(">", ' fill="' + fill + '" stroke="' + line + '" stroke-width="4">') + (PATHS[t] || "") + "</svg>";
    }

    var CSS = "" +
        ".ch-box{position:fixed;left:0;top:0;right:0;bottom:0;z-index:9000;direction:rtl;overflow:hidden;color:#F7F1E3;" +
        "background:radial-gradient(ellipse at 50% 45%,#16224A 0%,#0B1226 45%,#05070A 100%)}" +
        "body.perf .ch-box{background:#0B1226}" +
        /* ---- اللوح: 960 خانة ١٢٠، إطار ٦px ---- */
        ".ch-board{position:absolute;left:914px;top:54px;width:972px;height:972px;box-sizing:border-box;border:6px solid #E8C86A;" +
        "border-radius:20px;overflow:hidden;background:#243059}" +
        ".ch-sq{position:absolute;width:120px;height:120px;box-sizing:border-box}" +
        ".ch-sq.l{background:linear-gradient(135deg,#F1E2B0,#DCC58A)}" +
        ".ch-sq.d{background:linear-gradient(135deg,#34457A,#243059)}" +
        ".ch-sq.last{background:#CFE58A}" +
        ".ch-sq.sel{background:#F2D492;box-shadow:inset 0 0 0 6px #4DA3FF}" +
        ".ch-sq.chk{background:#7A2A2A;box-shadow:inset 0 0 0 8px #FF6B6B}" +
        ".ch-piece{position:absolute;left:4px;top:4px;width:112px;height:112px;z-index:3}" +
        ".ch-tgt{position:absolute;width:120px;height:120px;pointer-events:none;z-index:4}" +
        ".ch-tgt i{position:absolute;left:44px;top:44px;width:32px;height:32px;box-sizing:border-box;border-radius:50%;" +
        "background:rgba(61,220,151,.9);border:3px solid #fff}" +
        ".ch-tgt.cap{box-shadow:inset 0 0 0 8px #FF6B6B}" +
        ".ch-ring{position:absolute;width:120px;height:120px;box-sizing:border-box;pointer-events:none;z-index:5}" +
        ".ch-ring.sel{box-shadow:inset 0 0 0 6px #4DA3FF}" +
        ".ch-ring.chk{box-shadow:inset 0 0 0 8px #FF6B6B}" +
        ".ch-cursor{position:absolute;width:120px;height:120px;box-sizing:border-box;pointer-events:none;z-index:6;" +
        "box-shadow:inset 0 0 0 6px #FFFFFF,inset 0 0 0 7px rgba(5,7,10,.55)}" +
        /* ---- اللوحة الجانبية: ٨٤٠ ---- */
        ".ch-side{position:absolute;left:40px;top:60px;width:840px;height:960px;box-sizing:border-box}" +
        ".ch-pn{position:absolute;left:0;width:840px;box-sizing:border-box;border-radius:24px;border:2px solid rgba(232,200,106,.5);" +
        "background:linear-gradient(160deg,rgba(255,255,255,.12),rgba(255,255,255,.04))}" +
        ".ch-turn{top:0;height:120px;border:4px solid #F2D492;display:flex;align-items:center;gap:24px;padding:0 30px;" +
        "background:linear-gradient(90deg,rgba(232,200,106,.30),rgba(232,200,106,.10))}" +
        ".ch-turn__d{flex:0 0 56px;width:56px;height:56px;box-sizing:border-box;border-radius:50%;border:4px solid #F7F1E3}" +
        ".ch-turn__tx{display:flex;flex-direction:column;gap:2px}" +
        ".ch-turn__t{font-size:44px;font-weight:800;line-height:1.15;color:#F7F1E3}" +
        ".ch-turn__s{font-size:28px;color:#C9BFA9;line-height:1.2}" +
        ".ch-turn__s.chk{color:#FF6B6B;font-weight:700}" +
        ".ch-capb{top:140px;height:150px;padding:12px 26px;display:flex;flex-direction:column;gap:6px}" +
        ".ch-capw{top:300px;height:150px;padding:12px 26px;display:flex;flex-direction:column;gap:6px}" +
        ".ch-cap__t{font-size:28px;color:#C9BFA9;line-height:1.2;text-align:right}" +
        ".ch-cap__r{flex:1;display:flex;gap:10px;justify-content:flex-start;align-items:center;overflow:hidden}" +
        ".ch-cap__r svg{width:64px;height:64px;flex:0 0 64px}" +
        ".ch-mvs{top:470px;height:380px;padding:14px 20px;display:flex;flex-direction:column;gap:6px}" +
        ".ch-mvs__t{font-size:32px;font-weight:800;color:#E8C86A;line-height:1.2}" +
        ".ch-mvs__l{flex:1;min-height:0;display:flex;flex-direction:column;gap:4px;overflow:hidden}" +
        ".ch-mv{height:56px;display:flex;align-items:center;box-sizing:border-box;border:3px solid transparent;border-radius:12px;padding:0 8px}" +
        ".ch-mv.last{background:rgba(232,200,106,.30);border-color:#F2D492}" +
        ".ch-mv__n{flex:0 0 60px;width:60px;font-size:32px;color:#C9BFA9;text-align:center}" +
        ".ch-mv__w,.ch-mv__b{flex:1;min-width:0;font-size:32px;font-weight:700;color:#F7F1E3;direction:ltr;text-align:center}" +
        ".ch-hint{top:880px;height:80px;display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:700;" +
        "color:#E8C86A;line-height:1.2}" +
        /* ---- الأوفرلاي: لون صلب، بدون blur ---- */
        ".ch-ov{position:absolute;left:0;top:0;right:0;bottom:0;background:rgba(5,7,10,.78);z-index:30}" +
        ".ch-dlg{position:absolute;box-sizing:border-box;border-radius:28px;border:3px solid #E8C86A;background:#101830;overflow:hidden}" +
        ".ch-dlg__h{height:110px;display:flex;align-items:center;justify-content:center;font-size:56px;font-weight:800;line-height:1.1}" +
        ".ch-promo{left:550px;top:310px;width:820px;height:460px}" +
        ".ch-promo__row{position:absolute;left:40px;top:140px;width:740px;display:flex;gap:20px}" +
        ".ch-pc{width:170px;height:200px;box-sizing:border-box;border-radius:20px;border:4px solid rgba(232,200,106,.55);" +
        "background:rgba(255,255,255,.08);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px}" +
        ".ch-pc.focus{border-color:#FFFFFF;background:#F2D492;color:#1A1405}" +
        ".ch-pc__n{font-size:32px;font-weight:800;line-height:1.1}" +
        ".ch-promo__s{position:absolute;left:0;right:0;top:372px;text-align:center;font-size:30px;font-weight:700;color:#E8C86A}" +
        ".ch-end{left:560px;top:290px;width:800px;height:500px}" +
        ".ch-end__r{position:absolute;left:0;right:0;top:140px;text-align:center;font-size:56px;font-weight:800;line-height:1.15;color:#F7F1E3}" +
        ".ch-end__s{position:absolute;left:0;right:0;top:222px;text-align:center;font-size:32px;color:#C9BFA9;line-height:1.2}" +
        ".ch-btn{position:absolute;top:340px;width:350px;height:88px;box-sizing:border-box;border-radius:22px;border:4px solid rgba(232,200,106,.55);" +
        "background:rgba(255,255,255,.08);color:#F7F1E3;font-size:40px;font-weight:800;display:flex;align-items:center;justify-content:center}" +
        ".ch-btn.a{left:40px}.ch-btn.b{left:410px}" +
        ".ch-btn.focus{border-color:#FFFFFF;background:#F2D492;color:#1A1405}" +
        ".ch-hide{display:none}";

    var box = null, boardEl = null, cursorEl = null, sideEl = null, ovEl = null, handler = null, st = null;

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
                boardEl.appendChild(sq);
            }
        }
        cursorEl = el("div", "ch-cursor");
        cursorEl.style.left = "0px"; cursorEl.style.top = "0px";
        boardEl.appendChild(cursorEl);
        sideEl = el("div", "ch-side");
        box.appendChild(sideEl);
        box.appendChild(boardEl);
        document.body.appendChild(box);
        handler = onKey; document.addEventListener("keydown", handler, true);
    }

    function sqEl(i) { return boardEl.querySelector('.ch-sq[data-i="' + i + '"]'); }

    function paint() {
        if (!box || !st) return;
        var i, k, p;
        var stale = boardEl.querySelectorAll(".ch-tgt, .ch-ring");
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
                sq.appendChild(pc);
            }
        }
        if (st.last[0] >= 0 && sqEl(st.last[0])) sqEl(st.last[0]).classList.add("last");
        if (st.last[1] >= 0 && sqEl(st.last[1])) sqEl(st.last[1]).classList.add("last");
        if (st.sel >= 0 && sqEl(st.sel)) sqEl(st.sel).classList.add("sel");
        var chkSq = -1;
        if (E.inCheck(st.pos, st.pos.turn)) {
            for (i = 0; i < 64; i++) if (st.pos.b[i] === st.pos.turn + "K") chkSq = i;
            if (chkSq >= 0 && sqEl(chkSq)) sqEl(chkSq).classList.add("chk");
        }
        if (st.sel >= 0) {
            var rg = el("div", "ch-ring sel");
            rg.style.left = (E.fileOf(st.sel) * SQ) + "px";
            rg.style.top = (E.rankOf(st.sel) * SQ) + "px";
            boardEl.appendChild(rg);
        }
        if (chkSq >= 0) {
            var rk = el("div", "ch-ring chk");
            rk.style.left = (E.fileOf(chkSq) * SQ) + "px";
            rk.style.top = (E.rankOf(chkSq) * SQ) + "px";
            boardEl.appendChild(rk);
        }
        st.targets.forEach(function (m) {
            var d = el("div", "ch-tgt" + (m.cap ? " cap" : ""), m.cap ? "" : "<i></i>");
            d.style.left = (E.fileOf(m.to) * SQ) + "px";
            d.style.top = (E.rankOf(m.to) * SQ) + "px";
            boardEl.appendChild(d);
        });
        cursorEl.style.left = (E.fileOf(st.cur) * SQ) + "px";
        cursorEl.style.top = (E.rankOf(st.cur) * SQ) + "px";
        paintSide();
        paintOverlay();
    }

    function paintSide() {
        var s = st.pos, turn = s.turn, stt = E.status(s), h = "";
        var side = turn === "w" ? T("الأبيض", "White") : T("الأسود", "Black");
        var sub = st.over ? "" : (stt.check ? T("كش!", "Check!") : T("اختر قطعة", "Pick a piece"));
        h += '<div class="ch-pn ch-turn"><span class="ch-turn__d" style="background:' +
            (turn === "w" ? "#FFF3C9" : "#1B2340") + '"></span>' +
            '<span class="ch-turn__tx"><span class="ch-turn__t">' + esc(T("دور ", "To move: ") + side) + "</span>" +
            (sub ? '<span class="ch-turn__s' + (stt.check ? " chk" : "") + '">' + esc(sub) + "</span>" : "") + "</span></div>";
        /* «من الأسود» = القطع السوداء اللي الأبيض أكلها (cap.w) */
        [["w", T("المأسورة من الأسود", "Taken from Black")], ["b", T("المأسورة من الأبيض", "Taken from White")]].forEach(function (x) {
            var cls = x[0] === "b" ? "ch-capb" : "ch-capw";
            var caps = (st.cap[x[0]] || []).map(function (q) { return pieceSvg(q); }).join("");
            h += '<div class="ch-pn ' + cls + '"><div class="ch-cap__t">' + esc(x[1]) + '</div><div class="ch-cap__r">' + caps + "</div></div>";
        });
        /* قائمة الحركات: صف لكل دور، آخر ٥ صفوف */
        var rows = [], i;
        for (i = 0; i < st.moves.length; i += 2) rows.push([st.moves[i], st.moves[i + 1] || ""]);
        var shown = rows.slice(-5);
        h += '<div class="ch-pn ch-mvs"><div class="ch-mvs__t">' + esc(T("الحركات", "Moves")) + '</div><div class="ch-mvs__l">';
        if (!shown.length) h += '<div class="ch-mv"><span class="ch-mv__n">—</span><span class="ch-mv__w" style="direction:rtl">' +
            esc(T("لسه مفيش حركات", "No moves yet")) + "</span></div>";
        shown.forEach(function (row, k) {
            h += '<div class="ch-mv' + (k === shown.length - 1 ? " last" : "") + '">' +
                '<span class="ch-mv__n">' + num(rows.length - shown.length + k + 1) + "</span>" +
                '<span class="ch-mv__w">' + esc(row[0]) + "</span>" +
                '<span class="ch-mv__b">' + esc(row[1]) + "</span></div>";
        });
        h += "</div></div>";
        h += '<div class="ch-pn ch-hint">' + esc(T("الأسهم للتنقل • OK للاختيار • رجوع للخروج", "Arrows to move • OK to choose • Back to exit")) + "</div>";
        sideEl.innerHTML = h;
    }

    function paintOverlay() {
        if (ovEl && ovEl.parentNode) ovEl.parentNode.removeChild(ovEl);
        ovEl = null;
        if (st.phase !== "promo" && !st.over) return;
        var stt = E.status(st.pos), h = "";
        if (st.phase === "promo" && st.promo) {
            h = '<div class="ch-dlg ch-promo"><div class="ch-dlg__h" style="background:linear-gradient(160deg,#F2D492,#D1A94A);color:#1A1405">' +
                esc(T("ترقية البيدق", "Pawn promotion")) + '</div><div class="ch-promo__row">';
            ["Q", "R", "B", "N"].forEach(function (t, i) {
                h += '<div class="ch-pc' + (st.btn === i ? " focus" : "") + '">' + pieceSvg(st.pos.turn + t) +
                    '<span class="ch-pc__n">' + esc(t === "Q" ? T("وزير", "Queen") : t === "R" ? T("قلعة", "Rook") :
                        t === "B" ? T("فيل", "Bishop") : T("حصان", "Knight")) + "</span></div>";
            });
            h += '</div><div class="ch-promo__s">' + esc(T("الأسهم للاختيار • OK للتأكيد", "Arrows to choose • OK to confirm")) + "</div></div>";
        } else if (st.over) {
            var draw = stt.state !== "checkmate";
            var head = draw ? (stt.state === "stalemate" ? T("جمود", "Stalemate") : T("تعادل", "Draw")) : T("كش مات", "Checkmate");
            var grad = draw ? "linear-gradient(160deg,#8E96A8,#5C6475)" : "linear-gradient(160deg,#FF8A8A,#C93A3A)";
            var who = stt.state === "checkmate" ? (stt.winner === "w" ? T("فاز الأبيض", "White wins") : T("فاز الأسود", "Black wins"))
                : T("مفيش فايز", "No winner");
            var sub2 = draw ? (stt.why === "material" ? T("تعادل بالمادة", "Draw by material") : stt.why === "fifty" ?
                T("تعادل بالخمسين حركة", "Draw by fifty moves") : T("تعادل بالجمود", "Draw by stalemate"))
                : T("بعد ", "After ") + num(st.moves.length) + T(" حركة", " moves");
            h = '<div class="ch-dlg ch-end"><div class="ch-dlg__h" style="background:' + grad + ';color:#FFFFFF">' + esc(head) + "</div>" +
                '<div class="ch-end__r">' + esc(who) + '</div><div class="ch-end__s">' + esc(sub2) + "</div>" +
                '<div class="ch-btn a' + (st.btn === 0 ? " focus" : "") + '">' + esc(T("لعبة جديدة", "New game")) + "</div>" +
                '<div class="ch-btn b' + (st.btn === 1 ? " focus" : "") + '">' + esc(T("خروج", "Exit")) + "</div></div>";
        }
        ovEl = el("div", "ch-ov", h);
        box.appendChild(ovEl);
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
        box = null; boardEl = null; cursorEl = null; sideEl = null; ovEl = null; st = null;
    }

    APL.chess = { open: open, close: close, _engine: E, _saveKey: SAVE_KEY, _new: newState };
})(window);
