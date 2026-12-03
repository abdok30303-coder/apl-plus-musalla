/* node tests/prayer-alert-bg.test.js - alert while the page is hidden must go through the root daemon, never the silent HTML audio path */
"use strict";
var fs = require("fs"), src = fs.readFileSync(__dirname + "/../app/js/prayer-alert.js", "utf8"), n = 0, bad = 0;
function eq(id, a, b) { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log("FAIL " + id + " got " + JSON.stringify(a) + " exp " + JSON.stringify(b)); } else console.log("ok   " + id); }
function run(hidden, availSeq, installOk, playOk, cb, radioLog) {
  var log = { html: 0, played: 0, installs: 0, err: [], resumed: 0 }, avail = availSeq.slice();
  var g = { document: { hidden: hidden, body: { appendChild: function () {} }, createElement: function () { log.html++; return { play: function () { log.html++; return Promise.resolve(); }, pause: function () {}, addEventListener: function () {}, style: {} }; } },
    APL_ERRLOG: { push: function (a, m) { log.err.push(m); } } };
  g.APL = { radio: { isPlaying: function () { return true; }, pauseForAlert: function () { return Promise.resolve(true); }, resumeAfterAlert: function () { log.resumed++; return Promise.resolve(true); } }, sys: { pref: function () { return undefined; } }, t: function (s) { return s; }, lang: "en", toast: function () {},
    bgAudio: { available: function () { return Promise.resolve(avail.length ? avail.shift() : false); },
      install: function () { log.installs++; return installOk ? Promise.resolve(true) : Promise.reject(new Error("x")); },
      state: function () { return { why: "vetro unreachable (port 8099)" }; },
      playAlert: function () { log.played++; return playOk === "reject" ? Promise.reject(new Error("x")) : Promise.resolve(playOk); } } };
  new Function("window", "document", src.replace(/\}\)\(window\);\s*$/, "})(window);"))(g, g.document);
  g.APL.prayerAlert.play("fajr");
  setTimeout(function () { cb(log, g); }, 900);
}
run(true, [false, true], true, true, function (l) {
  eq("hidden, daemon down then repaired: plays via daemon", [l.played, l.installs, l.html], [1, 1, 0]);
  run(true, [false], false, true, function (l2, g2) {
    eq("hidden, daemon unreachable: no HTML fallback, failure recorded", [l2.played, l2.html, l2.err.length, !!g2.APL.prayerAlert.bgFailure], [0, 0, 1, true]);
    run(false, [false], false, true, function (l3) {
      eq("visible, daemon unreachable: HTML fallback kept", l3.html > 0, true);
      run(true, [true], true, false, function (l4) {
        eq("hidden, daemon ok but playAlert fails after radio paused: radio resumed, no HTML", [l4.played, l4.resumed, l4.html], [1, 1, 0]);
        run(true, [true], true, "reject", function (l5) {
          eq("hidden, playAlert rejects after pause: radio resumed", [l5.resumed, l5.html], [1, 0]);
          run(false, [true], true, true, function (l6) {
            eq("visible, daemon ok: one daemon play, no HTML on top, radio resumed by schedule only", [l6.played, l6.html], [1, 0]);
            console.log(n + " checks, " + bad + " fail"); process.exit(bad ? 1 : 0);
          });
        });
      });
    });
  });
});
