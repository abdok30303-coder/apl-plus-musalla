/* الشطرنج: قواعد اللعبة نفسها (app/js/chess-engine.js) قبل أي شكل على الشاشة.
   الأرقام المرجعية (perft) هي اللي بتثبت إن توليد الحركات صح: 20 / 400 / 8902 / 197281 من البداية،
   و48 / 2039 في وضع كيويبيت المعروف اللي بيختبر التبييت والأخذ بالتجاوز. */
var E = require("../app/js/chess-engine.js");
var assert = require("assert");

var p = E.start();
assert.strictEqual(E.perft(p, 1), 20, "perft 1");
assert.strictEqual(E.perft(p, 2), 400, "perft 2");
assert.strictEqual(E.perft(p, 3), 8902, "perft 3");
assert.strictEqual(E.perft(p, 4), 197281, "perft 4");

var kiwi = E.fromFen("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1");
assert.strictEqual(E.perft(kiwi, 1), 48, "kiwipete perft 1");
assert.strictEqual(E.perft(kiwi, 2), 2039, "kiwipete perft 2");

function has(mv, from, to) { return mv.some(function (m) { return E.algebraic(m.from) === from && E.algebraic(m.to) === to; }); }
var mvs = E.legalMoves(kiwi);
assert.ok(has(mvs, "e1", "g1"), "white may castle short");
assert.ok(has(mvs, "e1", "c1"), "white may castle long");
var blocked = E.fromFen("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
var bm = E.legalMoves(blocked);
assert.ok(has(bm, "e1", "g1") && has(bm, "e1", "c1"), "empty board: both castles");
var throughCheck = E.fromFen("r3k2r/8/8/8/8/8/5r2/R3K2R w KQkq - 0 1");
var tm = E.legalMoves(throughCheck);
assert.ok(!has(tm, "e1", "g1"), "cannot castle through an attacked square f1");

var ep = E.fromFen("rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 1");
var em = E.movesFrom(ep, E.squareOf("e5"));
var epMove = em.filter(function (m) { return m.to === E.squareOf("d6"); })[0];
assert.ok(epMove && epMove.ep, "en passant is offered");
var afterEp = E.apply(ep, epMove);
assert.strictEqual(afterEp.b[E.squareOf("d5")], "", "the captured pawn leaves d5");
assert.strictEqual(afterEp.b[E.squareOf("d6")], "wP", "the pawn lands on d6");

var promo = E.fromFen("8/4P3/8/8/8/8/8/K6k w - - 0 1");
var pm = E.movesFrom(promo, E.squareOf("e7"));
assert.strictEqual(pm.length, 4, "four promotion choices");
assert.deepStrictEqual(pm.map(function (m) { return m.promo; }).sort(), ["B", "N", "Q", "R"], "queen/rook/bishop/knight");
assert.strictEqual(E.apply(promo, pm[0]).b[E.squareOf("e8")], "w" + pm[0].promo, "the promoted piece lands on e8");

var q = E.start();
["f2f3", "e7e5", "g2g4", "d8h4"].forEach(function (s) {
    var m = E.legalMoves(q).filter(function (x) { return E.algebraic(x.from) + E.algebraic(x.to) === s; })[0];
    assert.ok(m, "move " + s + " is legal");
    q = E.apply(q, m);
});
var st = E.status(q);
assert.strictEqual(st.state, "checkmate", "fool's mate is checkmate");
assert.strictEqual(st.winner, "b", "black wins");

assert.strictEqual(E.status(E.fromFen("8/8/8/4k3/8/8/8/4K3 w - - 0 1")).state, "draw", "king vs king is a draw");
assert.strictEqual(E.status(E.fromFen("8/8/8/4k3/8/8/8/4K2R w - - 0 1")).state, "playing", "king and rook is not a draw");
assert.strictEqual(E.status(E.fromFen("7k/6Q1/6K1/8/8/8/8/8 b - - 0 1")).state, "checkmate", "queen mate in the corner");
assert.strictEqual(E.status(E.fromFen("7k/6Q1/6K1/8/8/8/8/8 w - - 0 1")).state, "playing", "white to move with the queen next to the king is not check");

var pin2 = E.fromFen("4k3/4r3/8/8/8/8/4R3/4K3 w - - 0 1");
var pinMoves = E.movesFrom(pin2, E.squareOf("e2"));
assert.ok(pinMoves.every(function (m) { return E.fileOf(m.to) === 4; }), "a pinned rook only moves along the pin");

var kings = E.fromFen("8/8/8/8/8/4k3/8/4K3 w - - 0 1");
var km = E.movesFrom(kings, E.squareOf("e1"));
assert.ok(km.every(function (m) { return E.algebraic(m.to) !== "d2" && E.algebraic(m.to) !== "e2" && E.algebraic(m.to) !== "f2"; }),
    "the white king cannot step next to the black king");

var fs = require("fs");
var ui = fs.readFileSync(__dirname + "/../app/js/chess.js", "utf8");
assert.ok(/APL_CHESS/.test(ui), "the window uses the engine");
assert.ok(!/<image|\.png|\.svg\b/i.test(ui), "pieces are drawn, not files");
assert.ok(!/transform\s*:\s*(scale|translate|rotate)/.test(ui), "no transform on any element");
assert.ok(/js\/chess-engine\.js/.test(fs.readFileSync(__dirname + "/../app/js/prayer-page.js", "utf8")), "the menu entry loads the engine first");

console.log("PASS: perft 20/400/8902/197281 and kiwipete 48/2039, castling, en passant, promotion, mate, stalemate, draw, pins");
