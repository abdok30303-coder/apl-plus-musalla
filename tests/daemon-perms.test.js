/* node tests/daemon-perms.test.js - the daemon file is deposited with safe permissions, and a 666 copy is replaced.
   Runs the launcher's real shell commands against a temp folder (paths swapped), with the relay's open umask. */
"use strict";
var fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process"), assert = require("assert");
var src = fs.readFileSync(__dirname + "/../app/js/background-engine.js", "utf8");
var tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aplperm-")), persist = tmp + "/APL", run = tmp + "/run";
fs.mkdirSync(persist); fs.mkdirSync(run);
function swap(c) { return c.split("/opt/usr/home/owner/APL").join(persist).split("/run/apl-bg").join(run); }
var sys = { PREVIEW: false, pref: function () {}, onPref: function () {}, exec: function (cmd) {
  try { var out = cp.execSync("umask 000; " + swap(cmd), { shell: "/bin/sh", encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); return Promise.resolve({ ok: true, exit_code: 0, output: out }); }
  catch (e) { return Promise.resolve({ ok: false, exit_code: e.status, output: String(e.stdout || ""), stderr: String(e.stderr || "") }); } } };
var g = { APL: { sys: sys, t: function (s) { return s; }, lang: "en", toast: function () {} }, APL_BG_DAEMON: "#!/bin/sh\ncase \"$1\" in version) echo 4.17;; *) echo \"HEALTH keeper=0 supervisor=0 alert=0 hdmi=0 pulse=none\";; esac\n",
  document: { addEventListener: function () {}, hidden: false }, btoa: function (s) { return Buffer.from(s, "binary").toString("base64"); } };
new Function("window", "document", "btoa", "setTimeout", src)(g, g.document, g.btoa, function () {});
function mode(f) { return (fs.statSync(f).mode & 0o777).toString(8); }
(async function () {
  var f = persist + "/bg-daemon.sh";
  await g.APL.bgAudio.install();
  assert.equal(mode(f), "755", "fresh deposit mode " + mode(f));
  console.log("ok   fresh deposit is 755 even with an open umask");
  fs.chmodSync(f, 0o666);                                   // what his TV has
  // a second engine instance (new session): must see the 666 file as not ready and replace it
  var g2 = { APL: { sys: sys, t: g.APL.t, lang: "en", toast: function () {} }, APL_BG_DAEMON: g.APL_BG_DAEMON, document: g.document, btoa: g.btoa };
  new Function("window", "document", "btoa", "setTimeout", src)(g2, g2.document, g2.btoa, function () {});
  await g2.APL.bgAudio.install();
  assert.equal(mode(f), "755", "after repair mode " + mode(f));
  console.log("ok   a 666 daemon file is detected and re-deposited as 755 in the same session");
  var h = await g2.APL.bgAudio.health();
  assert.equal(h.keeper, false); assert.ok(!h.why, h.why);
  console.log("ok   daemon runs again after the repair (health answered)");
  fs.rmSync(tmp, { recursive: true, force: true });
})().catch(function (e) { console.log("FAIL", e && e.stack || e); process.exit(1); });
