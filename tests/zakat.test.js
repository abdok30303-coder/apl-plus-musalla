/* node tests/zakat.test.js - arithmetic checks for app/js/zakat-engine.js, values worked out by hand */
"use strict";
var Z = require("../app/js/zakat-engine.js"), n = 0, bad = 0;
function eq(id, a, b) { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log("FAIL " + id + "\n got " + JSON.stringify(a) + "\n exp " + JSON.stringify(b)); } else console.log("ok   " + id); }
var m = Z.money(100000, 10000, 3000);            /* nisab 255000: below */
eq("money below nisab", [m.net, m.nisab, m.due], [90000, 255000, false]);
m = Z.money(400000, 100000, 3000);               /* net 300000 >= 255000, 2.5% = 7500 */
eq("money above nisab", [m.net, m.due, m.zakat], [300000, true, 7500]);
m = Z.money(400000, 0, 0);
eq("money no price", [m.nisab, m.due, m.zakatIfDue], [null, null, 10000]);
eq("money debts exceed", Z.money(100, 500, 0).net, 0);
var g = Z.gold({ 24: 50, 21: 40, 18: 10 }, 3000);   /* 50 + 35 + 7.5 = 92.5 pure */
eq("gold pure + due", [g.pureGrams, g.due, g.zakatGrams, g.zakatValue], [92.5, true, 2.313, 6937.5]);
g = Z.gold({ 21: 90 }, 3000);                         /* 78.75 pure: below 85 */
eq("gold below", [g.pureGrams, g.due, g.zakatGrams], [78.75, false, 0]);
var s = Z.silver(600, 40);
eq("silver due", [s.due, s.zakatGrams, s.zakatValue], [true, 15, 600]);
eq("silver below", Z.silver(594, 40).due, false);
/* v8.9.99 (audit C3): the three cases behind the due-date line - nothing is due below the nisab, nothing
   is due on worn jewellery that is exempt, and something is due above the nisab */
eq("below nisab: nothing due", [Z.money(50000, 0, 5000).due, Z.gold({ 21: 40 }, 5000).due], [false, false]);
eq("worn jewellery exempt: nothing due", [Z.gold({}, 5000).due, Z.gold({}, 5000).pureGrams, Z.silver(0, 40).due], [false, 0, false]);
eq("above nisab: due", [Z.money(900000, 0, 5000).due, Z.gold({ 24: 100 }, 5000).due], [true, true]);
var k = Z.stocks(300000, 20000, 3000);
eq("stocks", [k.trade.due, k.trade.zakat, k.invest.zakat, k.total], [true, 7500, 500, 8000]);
eq("stocks trade below", Z.stocks(100000, 0, 3000).total, 0);
var f = Z.fitr(4, 35);
eq("fitr", [f.persons, f.kg, f.total], [4, 8.16, 140]);
eq("fitr no amount", Z.fitr(3, 0).total, null);
var T = Z.total({ cash: 100000, w: { 21: 40 }, silverG: 100, shares: 50000, crypto: 10000, property: 0, business: 20000, owed: 5000 }, 25000, 3000, 40);
/* gold 40*21/24=35 g *3000 = 105000; silver 100*40 = 4000; assets = 100000+105000+4000+50000+10000+20000+5000 = 294000; net 269000; nisab 255000 -> due, 2.5% = 6725 */
eq("total due", [T.assets, T.net, T.nisab, T.silverNisab, T.due, T.zakat], [294000, 269000, 255000, 23800, true, 6725]);
T = Z.total({ cash: 100000 }, 0, 3000, 0);
eq("total below nisab", [T.net, T.due, T.zakat], [100000, false, 0]);
T = Z.total({ cash: 400000, w: { 24: 10 } }, 0, 0, 0);
eq("total no prices", [T.due, T.nisab, T.zakatIfDue, T.missing], [null, null, 10000, ["gold"]]);
T = Z.total({ cash: 20000 }, 0, 3000, 40, "silver");   /* silver nisab 595*40 = 23800: below; with gold basis 255000 also below; use cash 30000 */
eq("total silver basis below", [T.basis, T.nisab, T.due], ["silver", 23800, false]);
T = Z.total({ cash: 30000 }, 0, 3000, 40, "silver");
eq("total silver basis due", [T.due, T.zakat], [true, 750]);
T = Z.total({ cash: 30000 }, 0, 3000, 0, "silver");
eq("total silver basis no silver price", [T.nisab, T.due], [null, null]);


/* unknown values must not masquerade as a payable amount or a below-nisab verdict */
eq("unknown money payable is null", Z.money(400000,0,0).zakat, null);
eq("missing silver prevents final verdict", Z.total({cash:100000,silverG:1000},0,3000,0).due, null);
eq("missing asset payable is null", Z.total({cash:100000,silverG:1000},0,3000,0).zakat, null);
eq("below-nisab stock trade field", Z.stocks(100000,0,3000).trade.zakat, 0);
eq("unknown stock total", Z.stocks(100000,0,0).total, null);
eq("unknown stock trade due is null", Z.stocks(100000,0,0).trade.due, null);
eq("unknown stock trade payable is null", Z.stocks(100000,0,0).trade.zakat, null);
eq("unknown stock trade nisab is null", Z.stocks(100000,0,0).trade.nisab, null);
/* crops: Dar al-Ifta nisab 612 kg, rain 10%, irrigated 5%, mixed 7.5% */
eq("crops rain due", [Z.crops(1000,10,"rain").due, Z.crops(1000,10,"rain").zakatKg, Z.crops(1000,10,"rain").zakatValue], [true, 100, 1000]);
eq("crops below nisab", [Z.crops(611,10,"rain").due, Z.crops(611,10,"rain").zakatKg], [false, 0]);
eq("crops irrigated 5%", Z.crops(1000,0,"irr").zakatKg, 50);
eq("crops mixed 7.5%", Z.crops(1000,0,"mixed").zakatKg, 75);
eq("crops no price value null", Z.crops(1000,0,"rain").zakatValue, null);
eq("rikaz fifth", [Z.rikaz(1000).rate, Z.rikaz(1000).zakat], [0.2, 200]);
eq("pension proxy 25%", [Z.pension(100000).proxy, Z.PENSION_PROXY], [25000, 0.25]);
eq("share proxy 30%", Z.SHARE_PROXY, 0.3);
/* livestock tables (the commonly published ones) */
eq("livestock below nisab", [Z.livestock(4,29,39).camels, Z.livestock(4,29,39).cattle, Z.livestock(4,29,39).sheep], [null, null, 0]);
eq("camels 7 = 1 sheep", JSON.stringify(Z.livestock(7,0,0).camels), JSON.stringify({sheep:1}));
eq("camels 24 = 4 sheep", JSON.stringify(Z.livestock(24,0,0).camels), JSON.stringify({sheep:4}));
eq("camels 26 bint makhad", JSON.stringify(Z.livestock(26,0,0).camels), JSON.stringify({bintMakhad:1}));
eq("camels 40 bint labun", JSON.stringify(Z.livestock(40,0,0).camels), JSON.stringify({bintLabun:1}));
eq("camels 50 hiqqah", JSON.stringify(Z.livestock(50,0,0).camels), JSON.stringify({hiqqah:1}));
eq("camels 70 jadhaah", JSON.stringify(Z.livestock(70,0,0).camels), JSON.stringify({jadhaah:1}));
eq("camels 85 = 2 bint labun", JSON.stringify(Z.livestock(85,0,0).camels), JSON.stringify({bintLabun:2}));
eq("camels 95 = 2 hiqqah", JSON.stringify(Z.livestock(95,0,0).camels), JSON.stringify({hiqqah:2}));
eq("camels 121 = 3 bint labun", JSON.stringify(Z.livestock(121,0,0).camels), JSON.stringify({bintLabun:3}));
eq("camels 130 = hiqqah + 2 labun", JSON.stringify(Z.livestock(130,0,0).camels), JSON.stringify({hiqqah:1,bintLabun:2}));
eq("camels 200 = 4 hiqqah", JSON.stringify(Z.livestock(200,0,0).camels), JSON.stringify({hiqqah:4}));
eq("cattle 30 tabi", JSON.stringify(Z.livestock(0,30,0).cattle), JSON.stringify({tabi:1}));
eq("cattle 45 musinnah", JSON.stringify(Z.livestock(0,45,0).cattle), JSON.stringify({musinnah:1}));
eq("cattle 65 = 2 tabi", JSON.stringify(Z.livestock(0,65,0).cattle), JSON.stringify({tabi:2}));
eq("cattle 75 = musinnah + tabi", JSON.stringify(Z.livestock(0,75,0).cattle), JSON.stringify({musinnah:1,tabi:1}));
eq("cattle 85 = 2 musinnah", JSON.stringify(Z.livestock(0,85,0).cattle), JSON.stringify({musinnah:2}));
eq("cattle 100 = musinnah + 2 tabi", JSON.stringify(Z.livestock(0,100,0).cattle), JSON.stringify({musinnah:1,tabi:2}));
eq("cattle 50-59 still 1 musinnah (waqas up to 29)", JSON.stringify([Z.livestock(0,50,0).cattle,Z.livestock(0,55,0).cattle,Z.livestock(0,59,0).cattle]), JSON.stringify([{musinnah:1},{musinnah:1},{musinnah:1}]));
eq("cattle 90 = 3 tabi", JSON.stringify(Z.livestock(0,90,0).cattle), JSON.stringify({tabi:3}));
eq("cattle 120 = 3 musinnah (table allows 4 tabi too)", JSON.stringify(Z.livestock(0,120,0).cattle), JSON.stringify({musinnah:3}));
eq("cattle 130 = musinnah + 3 tabi", JSON.stringify(Z.livestock(0,130,0).cattle), JSON.stringify({musinnah:1,tabi:3}));
eq("cattle huge count stays exact", (function(){var c=Z.livestock(0,999999999999,0).cattle;return 40*c.musinnah+30*(c.tabi||0);})(), 999999999990);
/* the published brackets: 40-120 = 1, 121-200 = 2, 201-399 = 3, then one for each full hundred (400 = 4 ... 599 = 5).
   v8.9.99: this line used to expect 301 = 4 and 401 = 5, the same mistake the engine made, which is why it never failed. */
eq("sheep brackets", [39,40,120,121,200,201,299,300,301,399,400,401,499,500,599,600,1000].map(function(x){return Z.livestock(0,0,x).sheep;}), [0,1,1,2,2,3,3,3,3,3,4,4,4,5,5,6,10]);
/* v8.9.99: the gold nisab is 85 g of PURE (24k) gold, his decision (it used to offer 85 g of 21k = 74.375 g pure) */
eq("nisab is 85 g pure", [Z.GOLD_NISAB_G, Z.GOLD21_PURE_G], [85, undefined]);
eq("18k 113.34 g = 85.005 g pure -> due", [Z.gold({18:113.34}, 0).pureGrams, Z.gold({18:113.34}, 0).due], [85.005, true]);
eq("18k 113.32 g = 84.99 g pure -> not due", [Z.gold({18:113.32}, 0).pureGrams, Z.gold({18:113.32}, 0).due], [84.99, false]);
eq("85 g of 24k exactly -> due", [Z.gold({24:85}, 0).pureGrams, Z.gold({24:85}, 0).due], [85, true]);
eq("84.99 g of 24k -> not due", Z.gold({24:84.99}, 0).due, false);
/* a saved "gold21" basis must no longer lower the nisab: 80 000 against 85 000 is not due */
eq("old gold21 basis now uses 85 g pure", [Z.total({cash:80000}, 0, 1000, 0, "gold21").nisab, Z.total({cash:80000}, 0, 1000, 0, "gold21").due, Z.total({cash:80000}, 0, 1000, 0, "gold21").basis], [85000, false, "gold"]);
eq("gold basis 85 g: 86 000 is due", Z.total({cash:86000}, 0, 1000, 0, "gold").due, true);
eq("total counts pension proxy", Z.total({cash:300000,pension:25000},0,3000,0).net, 325000);
console.log(bad ? bad + " FAILED" : "ALL " + n + " PASSED"); process.exit(bad ? 1 : 0);
