/* ============================================================
   chess-engine.js — the rules of chess, no DOM, no network.

   A 64-square board (index 0 = a8, 63 = h1), pieces as "wK"/"bP",
   and one function that matters: legalMoves() - every move the
   side to move may really play, castling and en passant included,
   with every move that would leave its own king in check removed.

   The UI (js/chess.js) never touches the board directly; it asks
   this file for the legal moves of a square and plays one.
   ============================================================ */
(function (root, factory) {
    var api = factory();
    if (typeof module === "object" && module.exports) module.exports = api;
    else root.APL_CHESS = api;
})(typeof window !== "undefined" ? window : this, function () {
    var FILES = "abcdefgh";
    var START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    var KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    var KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    var BISHOP = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    var ROOK = [[-1, 0], [1, 0], [0, -1], [0, 1]];

    function idx(r, c) { return r * 8 + c; }
    function rankOf(i) { return i >> 3; }
    function fileOf(i) { return i & 7; }
    function on(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }
    function col(p) { return p ? p.charAt(0) : ""; }
    function typ(p) { return p ? p.charAt(1) : ""; }
    function other(c) { return c === "w" ? "b" : "w"; }
    function algebraic(i) { return i < 0 ? "-" : FILES.charAt(fileOf(i)) + (8 - rankOf(i)); }
    function squareOf(s) {
        if (typeof s !== "string" || s.length !== 2) return -1;
        var f = FILES.indexOf(s.charAt(0)), r = 8 - parseInt(s.charAt(1), 10);
        return (f < 0 || !(r >= 0 && r < 8)) ? -1 : idx(r, f);
    }

    function empty() { var b = [], i; for (i = 0; i < 64; i++) b.push(""); return b; }

    function fromFen(fen) {
        var p = String(fen || START).trim().split(/\s+/), rows = p[0].split("/"), b = empty(), r, f, i;
        for (r = 0; r < 8; r++) {
            f = 0;
            for (i = 0; i < rows[r].length; i++) {
                var ch = rows[r].charAt(i);
                if (ch >= "1" && ch <= "8") { f += parseInt(ch, 10); continue; }
                var c = ch === ch.toUpperCase() ? "w" : "b";
                b[idx(r, f)] = c + ch.toUpperCase();
                f++;
            }
        }
        var cast = { wK: 0, wQ: 0, bK: 0, bQ: 0 };
        if ((p[2] || "").indexOf("K") >= 0) cast.wK = 1;
        if ((p[2] || "").indexOf("Q") >= 0) cast.wQ = 1;
        if ((p[2] || "").indexOf("k") >= 0) cast.bK = 1;
        if ((p[2] || "").indexOf("q") >= 0) cast.bQ = 1;
        return { b: b, turn: p[1] === "b" ? "b" : "w", cast: cast, ep: squareOf(p[3] || "-"),
            half: parseInt(p[4] || "0", 10) || 0, full: parseInt(p[5] || "1", 10) || 1 };
    }
    function start() { return fromFen(START); }

    function kingSq(b, c) { for (var i = 0; i < 64; i++) if (b[i] === c + "K") return i; return -1; }

    function attacked(b, target, by) {
        if (target < 0) return false;
        var tr = rankOf(target), tf = fileOf(target), i, r, c, p;
        var pr = by === "w" ? tr + 1 : tr - 1;
        if (on(pr, tf - 1) && b[idx(pr, tf - 1)] === by + "P") return true;
        if (on(pr, tf + 1) && b[idx(pr, tf + 1)] === by + "P") return true;
        for (i = 0; i < 8; i++) {
            r = tr + KNIGHT[i][0]; c = tf + KNIGHT[i][1];
            if (on(r, c) && b[idx(r, c)] === by + "N") return true;
        }
        for (i = 0; i < 8; i++) {
            r = tr + KING[i][0]; c = tf + KING[i][1];
            if (on(r, c) && b[idx(r, c)] === by + "K") return true;
        }
        for (i = 0; i < 4; i++) {
            r = tr + BISHOP[i][0]; c = tf + BISHOP[i][1];
            while (on(r, c)) {
                p = b[idx(r, c)];
                if (p) { if (col(p) === by && (typ(p) === "B" || typ(p) === "Q")) return true; break; }
                r += BISHOP[i][0]; c += BISHOP[i][1];
            }
        }
        for (i = 0; i < 4; i++) {
            r = tr + ROOK[i][0]; c = tf + ROOK[i][1];
            while (on(r, c)) {
                p = b[idx(r, c)];
                if (p) { if (col(p) === by && (typ(p) === "R" || typ(p) === "Q")) return true; break; }
                r += ROOK[i][0]; c += ROOK[i][1];
            }
        }
        return false;
    }
    function inCheck(pos, c) { return attacked(pos.b, kingSq(pos.b, c), other(c)); }

    function pseudo(pos, color) {
        var out = [], b = pos.b, i, r, c, p, rr, cc, k, m, q;
        var dir = color === "w" ? -1 : 1, home = color === "w" ? 6 : 1, promoRank = color === "w" ? 0 : 7;
        for (i = 0; i < 64; i++) {
            p = b[i];
            if (!p || col(p) !== color) continue;
            var t = typ(p);
            r = rankOf(i); c = fileOf(i);
            if (t === "P") {
                if (on(r + dir, c) && !b[idx(r + dir, c)]) {
                    addPawn(out, i, idx(r + dir, c), promoRank, color);
                    if (r === home && !b[idx(r + 2 * dir, c)]) out.push({ from: i, to: idx(r + 2 * dir, c), piece: p, cap: "", dbl: 1 });
                }
                for (var d = -1; d <= 1; d += 2) {
                    rr = r + dir; cc = c + d;
                    if (!on(rr, cc)) continue;
                    q = b[idx(rr, cc)];
                    if (q && col(q) !== color) addPawn(out, i, idx(rr, cc), promoRank, color);
                    else if (!q && idx(rr, cc) === pos.ep) out.push({ from: i, to: idx(rr, cc), piece: p, cap: other(color) + "P", ep: 1 });
                }
                continue;
            }
            if (t === "N" || t === "K") {
                var steps = t === "N" ? KNIGHT : KING;
                for (k = 0; k < steps.length; k++) {
                    rr = r + steps[k][0]; cc = c + steps[k][1];
                    if (!on(rr, cc)) continue;
                    q = b[idx(rr, cc)];
                    if (q && col(q) === color) continue;
                    out.push({ from: i, to: idx(rr, cc), piece: p, cap: q || "" });
                }
                if (t === "K") castling(out, pos, color, i);
                continue;
            }
            var rays = t === "B" ? BISHOP : (t === "R" ? ROOK : BISHOP.concat(ROOK));
            for (m = 0; m < rays.length; m++) {
                rr = r + rays[m][0]; cc = c + rays[m][1];
                while (on(rr, cc)) {
                    q = b[idx(rr, cc)];
                    if (q) { if (col(q) !== color) out.push({ from: i, to: idx(rr, cc), piece: p, cap: q }); break; }
                    out.push({ from: i, to: idx(rr, cc), piece: p, cap: "" });
                    rr += rays[m][0]; cc += rays[m][1];
                }
            }
        }
        return out;
    }
    function addPawn(out, from, to, promoRank, color) {
        if (rankOf(to) === promoRank) {
            ["Q", "R", "B", "N"].forEach(function (t) { out.push({ from: from, to: to, piece: color + "P", cap: "", promo: t }); });
        } else out.push({ from: from, to: to, piece: color + "P", cap: "" });
    }
    function castling(out, pos, color, ks) {
        var b = pos.b, back = color === "w" ? 7 : 0;
        if (ks !== idx(back, 4)) return;
        if (attacked(b, ks, other(color))) return;
        var kSide = color === "w" ? pos.cast.wK : pos.cast.bK;
        var qSide = color === "w" ? pos.cast.wQ : pos.cast.bQ;
        if (kSide && !b[idx(back, 5)] && !b[idx(back, 6)] && b[idx(back, 7)] === color + "R" &&
            !attacked(b, idx(back, 5), other(color)) && !attacked(b, idx(back, 6), other(color)))
            out.push({ from: ks, to: idx(back, 6), piece: color + "K", cap: "", castle: "K" });
        if (qSide && !b[idx(back, 3)] && !b[idx(back, 2)] && !b[idx(back, 1)] && b[idx(back, 0)] === color + "R" &&
            !attacked(b, idx(back, 3), other(color)) && !attacked(b, idx(back, 2), other(color)))
            out.push({ from: ks, to: idx(back, 2), piece: color + "K", cap: "", castle: "Q" });
    }

    function apply(pos, mv) {
        var b = pos.b.slice(), cast = { wK: pos.cast.wK, wQ: pos.cast.wQ, bK: pos.cast.bK, bQ: pos.cast.bQ };
        var c = col(mv.piece), t = typ(mv.piece);
        b[mv.to] = mv.promo ? c + mv.promo : mv.piece;
        b[mv.from] = "";
        if (mv.ep) b[idx(rankOf(mv.from), fileOf(mv.to))] = "";
        if (mv.castle === "K") { b[idx(rankOf(mv.from), 5)] = b[idx(rankOf(mv.from), 7)]; b[idx(rankOf(mv.from), 7)] = ""; }
        if (mv.castle === "Q") { b[idx(rankOf(mv.from), 3)] = b[idx(rankOf(mv.from), 0)]; b[idx(rankOf(mv.from), 0)] = ""; }
        if (t === "K") { if (c === "w") { cast.wK = 0; cast.wQ = 0; } else { cast.bK = 0; cast.bQ = 0; } }
        if (t === "R") {
            if (mv.from === idx(7, 0)) cast.wQ = 0;
            if (mv.from === idx(7, 7)) cast.wK = 0;
            if (mv.from === idx(0, 0)) cast.bQ = 0;
            if (mv.from === idx(0, 7)) cast.bK = 0;
        }
        if (mv.to === idx(7, 0)) cast.wQ = 0;
        if (mv.to === idx(7, 7)) cast.wK = 0;
        if (mv.to === idx(0, 0)) cast.bQ = 0;
        if (mv.to === idx(0, 7)) cast.bK = 0;
        var ep = (t === "P" && Math.abs(rankOf(mv.to) - rankOf(mv.from)) === 2) ? idx((rankOf(mv.to) + rankOf(mv.from)) / 2, fileOf(mv.from)) : -1;
        return { b: b, turn: other(pos.turn), cast: cast, ep: ep,
            half: (t === "P" || mv.cap) ? 0 : pos.half + 1, full: pos.full + (pos.turn === "b" ? 1 : 0) };
    }

    function legalMoves(pos, color) {
        var me = color || pos.turn, all = pseudo(pos, me), out = [], i;
        for (i = 0; i < all.length; i++) {
            var nx = apply(pos, all[i]);
            if (!attacked(nx.b, kingSq(nx.b, me), other(me))) out.push(all[i]);
        }
        return out;
    }
    function movesFrom(pos, sqi) {
        return legalMoves(pos).filter(function (m) { return m.from === sqi; });
    }

    function insufficient(pos) {
        var b = pos.b, pieces = [], i;
        for (i = 0; i < 64; i++) if (b[i]) pieces.push({ p: b[i], dark: (rankOf(i) + fileOf(i)) % 2 === 1 });
        var heavy = pieces.filter(function (x) { return "QRP".indexOf(typ(x.p)) >= 0; });
        if (heavy.length) return false;
        var minors = pieces.filter(function (x) { return typ(x.p) === "N" || typ(x.p) === "B"; });
        if (minors.length <= 1) return true;
        if (minors.length === 2) {
            var bs = minors.filter(function (x) { return typ(x.p) === "B"; });
            if (bs.length === 2 && bs[0].dark === bs[1].dark) return true;
        }
        return false;
    }

    function status(pos) {
        var me = pos.turn, mv = legalMoves(pos, me), chk = inCheck(pos, me);
        if (!mv.length) return { state: chk ? "checkmate" : "stalemate", check: chk, winner: chk ? other(me) : "" };
        if (pos.half >= 100) return { state: "draw", check: chk, winner: "", why: "fifty" };
        if (insufficient(pos)) return { state: "draw", check: chk, winner: "", why: "material" };
        return { state: chk ? "check" : "playing", check: chk, winner: "" };
    }

    function perft(pos, depth) {
        if (depth <= 0) return 1;
        var mv = legalMoves(pos), n = 0, i;
        if (depth === 1) return mv.length;
        for (i = 0; i < mv.length; i++) n += perft(apply(pos, mv[i]), depth - 1);
        return n;
    }

    return { START: START, start: start, fromFen: fromFen, empty: empty, idx: idx, rankOf: rankOf, fileOf: fileOf,
        col: col, typ: typ, other: other, algebraic: algebraic, squareOf: squareOf, attacked: attacked, inCheck: inCheck,
        pseudo: pseudo, legalMoves: legalMoves, movesFrom: movesFrom, apply: apply, status: status, insufficient: insufficient, perft: perft };
});
