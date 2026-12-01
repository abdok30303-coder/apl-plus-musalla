/* tasbih.test.js — node tests for js/tasbih-engine.js: the round model, the diamond thresholds from the
   reference video (fill at 33/66/99), completion states, the next-round wrap, daily rollover, reset,
   corrupt-record quarantine, and save-failure honesty. Run: node tests/tasbih.test.js */
"use strict";
var E = require("../app/js/tasbih-engine.js");
var n = 0, fails = 0;
function ok(cond, msg) { n++; if (cond) console.log("ok   " + msg); else { console.log("FAIL " + msg); fails++; } }

function memStore() {
    var m = {};
    return { getItem: function (k) { return k in m ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; }, _m: m };
}
var DAY = "2026-12-01", NEXT = "2026-12-02";

/* 1. defaults: first dhikr subhanallah 33, wood beads */
var st = E.blank(DAY);
ok(st.dhikr === "subhan" && st.style === "wood" && E.grandTotal(st) === 0, "blank state: subhanallah, wood, zero");

/* 2. dhikr table matches the reference: 33/33/34 then the hundreds */
ok(E.dhikr("subhan").target === 33 && E.dhikr("hamd").target === 33 && E.dhikr("akbar").target === 34, "targets 33/33/34 for the after-prayer three");
ok(E.dhikr("istighfar").target === 100 && E.dhikr("tahlil").target === 100 && E.dhikr("subhanbih").target === 100, "targets 100 for istighfar, tahlil, subhanallahi wa bihamdih");
ok(E.dhikr("bogus").id === "subhan" && E.style("bogus") === "wood", "unknown dhikr/style fall back to the defaults");

/* 3. counting: display is the position inside the round */
st = E.blank(DAY);
var r = E.tick(st, "subhan", DAY);
ok(r.display === 1 && r.target === 33 && !r.complete, "first press shows 1 of 33");
for (var i = 0; i < 27; i++) r = E.tick(st, "subhan", DAY);
ok(r.display === 28 && r.today === 28, "28 presses show 28");

/* 4. the video's diamond rule: hollow at 29, first fills at 33, two at 66, still two at 99, three at 100 */
function dias(today, target) { return E.diamonds(E.displayCount(today, target)); }
ok(dias(29, 33).join() === "false,false,false", "29 of 33: all three hollow (video frame 1)");
ok(dias(33, 33).join() === "true,false,false", "33: first diamond filled");
ok(dias(66, 100).join() === "true,true,false", "66 of 100: two filled (video frame 3)");
ok(dias(99, 100).join() === "true,true,false", "99 of 100: two filled, third hollow (video frame 4)");
ok(dias(100, 100).join() === "true,true,true", "100: all three filled (video frames 5-6)");

/* 5. completion and the next-round wrap: past the target the round starts over, today keeps growing */
st = E.blank(DAY);
for (i = 0; i < 33; i++) r = E.tick(st, "subhan", DAY);
ok(r.complete && r.display === 33, "33 of 33 completes the round");
r = E.tick(st, "subhan", DAY);
ok(r.display === 1 && r.today === 34 && !r.complete, "next press starts a new round, today keeps counting");
for (i = 0; i < 32; i++) r = E.tick(st, "subhan", DAY);
ok(r.display === 33 && r.complete && r.today === 66, "second full round completes too (today 66)");

/* 6. a hundred target: 100 completes, 101 wraps */
st = E.blank(DAY);
for (i = 0; i < 100; i++) r = E.tick(st, "istighfar", DAY);
ok(r.complete && r.display === 100 && r.target === 100, "100 of 100 completes (A HUNDRED TODAY state)");
r = E.tick(st, "istighfar", DAY);
ok(r.display === 1 && r.today === 101, "press 101 wraps to a fresh round");

/* 7. per-dhikr counts are independent; the grand total sums them */
st = E.blank(DAY);
E.tick(st, "subhan", DAY); E.tick(st, "subhan", DAY);
E.tick(st, "tahlil", DAY);
ok(E.todayOf(st, "subhan") === 2 && E.todayOf(st, "tahlil") === 1 && E.grandTotal(st) === 3, "independent per-dhikr counts, grand total sums");
ok(st.dhikr === "tahlil", "the last-used dhikr becomes current");

/* 8. reset zeroes one dhikr only */
E.reset(st, "subhan", DAY);
ok(E.todayOf(st, "subhan") === 0 && E.todayOf(st, "tahlil") === 1, "reset clears one dhikr, keeps the rest");

/* 9. date rollover: a new day zeroes the counts but keeps the dhikr and the bead style */
st.style = "amber";
var s2 = E.rollover(st, NEXT);
ok(E.grandTotal(s2) === 0 && s2.day === NEXT && s2.dhikr === "tahlil" && s2.style === "amber", "new day: counts reset, choices survive");

/* 10. persistence: save/load round-trip; corrupt records are quarantined, never deleted silently */
var ms = memStore();
ok(E.save(ms, s2) === true, "save reports success");
var back = E.load(ms, NEXT);
ok(back.day === NEXT && back.style === "amber" && back.dhikr === "tahlil", "load round-trips the state");
ms._m[E.KEY] = "{not json";
var rec = E.load(ms, NEXT);
ok(E.grandTotal(rec) === 0 && rec.style === "wood", "corrupt record loads as a safe blank");
ok(Object.keys(ms._m).some(function (k) { return k.indexOf(E.KEY + ".bad.") === 0; }), "corrupt record quarantined to a .bad key");
ok(ms._m[E.KEY] === undefined, "the corrupt original key is cleared after quarantine");

/* 11. save failure is reported, not swallowed */
var dead = { getItem: function () { throw new Error("blocked"); }, setItem: function () { throw new Error("blocked"); }, removeItem: function () {} };
ok(E.save(dead, E.blank(DAY)) === false, "save failure returns false (the UI toasts)");
var blankFromDead = E.load(dead, DAY);
ok(blankFromDead.day === DAY && E.grandTotal(blankFromDead) === 0, "blocked storage loads as blank, no throw");

/* 12. rollover is defensive about junk shapes */
var junk = E.rollover({ day: DAY, per: "junk", dhikr: 42, style: {} }, DAY);
ok(typeof junk.per === "object" && junk.dhikr === "subhan" && junk.style === "wood", "junk fields are sanitized");

/* 12b. the dhikr set covers the reference app's six (his 45378107 + 45385416) */
var ids = E.DHIKRS.map(function (d) { return d.id; });
["subhan", "hamd", "akbar", "istighfar", "tahlil", "subhanbih", "durood", "lahawla"].forEach(function (id) {
    ok(ids.indexOf(id) !== -1, "dhikr present: " + id);
});
ok(new Set(ids).size === ids.length, "dhikr ids unique");
ok(E.DHIKRS.every(function (d) { return d.target > 0 && d.ar && d.en; }), "every dhikr has a target and bilingual text");

/* 13. the one-time stylePicked flag survives save/load and day rollover (chosen once, remembered) */
var sp = E.blank(DAY);
sp.style = "turquoise"; sp.stylePicked = true;
var spStore = memStore();
E.save(spStore, sp);
var spBack = E.load(spStore, DAY);
ok(spBack.stylePicked === true && spBack.style === "turquoise", "stylePicked flag and chosen style survive save/load");
var spNext = E.rollover(spBack, NEXT);
ok(spNext.stylePicked === true && spNext.style === "turquoise" && E.grandTotal(spNext) === 0, "stylePicked flag and style survive the new-day rollover");
ok(E.blank(DAY).stylePicked !== true, "a fresh blank has no stylePicked flag (first run asks)");

E.DHIKRS.forEach(function (d) { ok(d.mAr && d.mEn, "dhikr " + d.id + " carries a bilingual meaning line (his 45419277)"); });
/* his 45506230: when a dhikr finishes it switches to the next one automatically */
ok(E.nextDhikr("subhan") === "hamd", "nextDhikr subhan->hamd");
ok(E.nextDhikr("akbar") === "istighfar", "nextDhikr akbar->istighfar");
ok(E.nextDhikr("lahawla") === "subhan", "nextDhikr wraps to the first dhikr");

console.log(fails ? ("FAILED " + fails + "/" + n) : ("ALL " + n + " PASSED"));
process.exit(fails ? 1 : 0);
