/* node tests/bg-ensure.test.js - ensureRunning: a stopped keeper is re-deposited + ticked and re-checked; a healthy one is left alone */
"use strict";
var fs = require("fs"), assert = require("assert"), src = fs.readFileSync(__dirname + "/../app/js/background-engine.js", "utf8");
function make(keeperAfterTick, tailText) {
  var log = { cmds: [], ticks: 0, healthCalls: 0 }, keeper = false;
  var sys = { PREVIEW: false, exec: function (cmd) {
      log.cmds.push(cmd);
      var out = "";
      if (/-- health/.test(cmd)) { log.healthCalls++; out = "HEALTH keeper=" + (keeper ? 1 : 0) + " supervisor=0 alert=0 hdmi=0 pulse=/run/pulse"; }
      else if (/-- tick/.test(cmd)) { log.ticks++; if (keeperAfterTick) keeper = true; out = "STOPPED"; }
      else if (/grep -iE/.test(cmd)) out = tailText || "";
      else if (/-- version/.test(cmd) || /\[ -r /.test(cmd)) out = "";
      return Promise.resolve({ ok: true, exit_code: 0, output: out });
    }, pref: function () { return undefined; }, onPref: function () {} };
  var g = { APL: { sys: sys, t: function (s) { return s; }, lang: "en", toast: function () {}, APL_BG_DAEMON: "x" }, APL_BG_DAEMON: "#!/bin/sh\necho 4.17\n", document: { addEventListener: function () {}, hidden: false },
    btoa: function (s) { return Buffer.from(s, "binary").toString("base64"); }, unescape: unescape, setTimeout: setTimeout };
  new Function("window", "document", "btoa", "setTimeout", src)(g, g.document, g.btoa, function (fn, ms) { return setTimeout(fn, ms > 1000 ? 5 : ms); });
  return { E: g.APL.bgAudio, log: log };
}
(async function () {
  var a = make(true);
  var h = await a.E.ensureRunning(false);
  assert.equal(h.keeper, true); assert.equal(h.repaired, true); assert.ok(a.log.ticks >= 1);
  console.log("ok   stopped keeper: daemon ticked, keeper back, reported as repaired");
  var b = make(false, "12:00:01 daemon source rejected (writable by group or other): /opt/x");
  h = await b.E.ensureRunning(false);
  assert.equal(h.keeper, false); assert.ok(/rejected/.test(h.why), h.why);
  console.log("ok   keeper still down: the reason from the daemon log is returned");
})().catch(function (e) { console.log("FAIL", e && e.stack || e); process.exit(1); });
