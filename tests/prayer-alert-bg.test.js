/* node tests/prayer-alert-bg.test.js - alert while the page is hidden must go through the root daemon, never the silent HTML audio path */
"use strict";
var fs = require("fs"), src = fs.readFileSync(__dirname + "/../app/js/prayer-alert.js", "utf8"), n = 0, bad = 0;
function eq(id, a, b) { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log("FAIL " + id + " got " + JSON.stringify(a) + " exp " + JSON.stringify(b)); } else console.log("ok   " + id); }
function run(hidden, availSeq, installOk, playOk, cb) {
  var log = { html: 0, played: 0, installs: 0, err: [] }, avail = availSeq.slice();
  var g = { document: { hidden: hidden, body: { appendChild: function () {} }, createElement: function () { log.html++; return { play: function () { log.html++; return Promise.resolve(); }, pause: function () {}, addEventListener: function () {}, style: {} }; } },
    APL_ERRLOG: { push: function (a, m) { log.err.push(m); } } };
  g.APL = { sys: { pref: function () { return undefined; } }, t: function (s) { return s; }, lang: "en", toast: function () {},
    bgAudio: { available: function () { return Promise.resolve(avail.length ? avail.shift() : false); },
      install: function () { log.installs++; return installOk ? Promise.resolve(true) : Promise.reject(new Error("x")); },
      state: function () { return { why: "vetro unreachable (port 8099)" }; },
      playAlert: function () { log.played++; return Promise.resolve(playOk); } } };
  new Function("window", "document", src.replace(/\}\)\(window\);\s*$/, "})(window);"))(g, g.document);
  g.APL.prayerAlert.play("fajr");
  setTimeout(function () { cb(log, g); }, 50);
}
run(true, [false, true], true, true, function (l) {
  eq("hidden, daemon down then repaired: plays via daemon", [l.played, l.installs, l.html], [1, 1, 0]);
  run(true, [false], false, true, function (l2, g2) {
    eq("hidden, daemon unreachable: no HTML fallback, failure recorded", [l2.played, l2.html, l2.err.length, !!g2.APL.prayerAlert.bgFailure], [0, 0, 1, true]);
    run(false, [false], false, true, function (l3) {
      eq("visible, daemon unreachable: HTML fallback kept", l3.html > 0, true);
      console.log(n + " checks, " + bad + " fail"); process.exit(bad ? 1 : 0);
    });
  });
});
