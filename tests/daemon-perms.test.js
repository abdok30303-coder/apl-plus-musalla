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
var g = { APL: { sys: sys, t: function (s) { return s; }, lang: "en", toast: function () {} }, APL_BG_DAEMON: "#!/bin/sh\ncase \"$1\" in version) echo 4.23;; *) echo \"HEALTH keeper=0 supervisor=0 alert=0 hdmi=0 pulse=none\";; esac\n",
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
  /* folders and data files: root-only, whatever the relay's umask */
  fs.chmodSync(persist, 0o777);
  var g3 = { APL: { sys: sys, t: g.APL.t, lang: "en", toast: function () {} }, APL_BG_DAEMON: g.APL_BG_DAEMON, document: g.document, btoa: g.btoa };
  new Function("window", "document", "btoa", "setTimeout", src)(g3, g3.document, g3.btoa, function () {});
  await g3.APL.bgAudio.syncPrayerSchedule([{ epoch: 4102444800, id: "fajr@x", key: "fajr" }], { prayerAlerts: true, pauseRadio: true, alertVol: 0.9 });
  assert.equal(mode(persist + "/bg"), "700", "data dir " + mode(persist + "/bg"));
  assert.equal(mode(persist), "755", "daemon dir " + mode(persist));
  var cfgf = persist + "/bg/alert-config.env";
  assert.ok(fs.existsSync(cfgf)); assert.equal(mode(cfgf), "600", "config file " + mode(cfgf));
  console.log("ok   data folder 700, daemon folder not writable by others, config/schedule files 600");
  /* the bridge heartbeat: the real command text from service.js */
  var svc = fs.readFileSync(__dirname + "/../app/bridge/service.js", "utf8");
  var fn = svc.slice(svc.indexOf("function heartbeatCommand"), svc.indexOf("/* Independent root heartbeat"));
  var hb = new Function("packageRoots", "DAEMON_PERSIST", "DAEMON_TMP", "DAEMON_LOG", fn + "; return heartbeatCommand;")(function () { return []; }, persist + "/bg-daemon.sh", run + "/bg-daemon.sh", tmp + "/log")(persist + "/bg-daemon.sh", run + "/bg-daemon.sh", [], tmp + "/log");
  assert.ok(hb.indexOf("/tmp/apl-bg") < 0, "no /tmp path in the heartbeat");
  var marker = tmp + "/ran";
  var daemonSrc = "#!/bin/sh\ncase \"$1\" in version) echo 4.23;; heartbeat) : > " + marker + ";; esac\n";
  function runHb() { try { fs.unlinkSync(marker); } catch (e) {} cp.execSync(hb, { shell: "/bin/sh" }); return fs.existsSync(marker); }
  fs.writeFileSync(persist + "/bg-daemon.sh", daemonSrc, { mode: 0o755 }); fs.chmodSync(persist + "/bg-daemon.sh", 0o755);
  assert.equal(runHb(), true, "safe file runs");
  fs.chmodSync(persist + "/bg-daemon.sh", 0o666);
  assert.equal(runHb(), false, "a 666 file is not run");
  fs.chmodSync(persist + "/bg-daemon.sh", 0o755);
  console.log("ok   heartbeat runs a safe daemon file and refuses a writable one, and never looks under /tmp");
  /* every root command is sent with umask 022 first (system.js vetroPost) */
  var sysSrc = fs.readFileSync(__dirname + "/../app/js/system.js", "utf8");
  var i1 = sysSrc.indexOf("function vetroPost(path, body, waitMs) {"), seg = sysSrc.slice(i1, sysSrc.indexOf("var text = JSON.stringify(body);", i1));
  assert.ok(seg.indexOf('"umask 022; " + body.cmd') > 0);
  var pre = new Function("path", "body", seg.replace(/^function vetroPost\(path, body, waitMs\) \{/, "") + " return body;");
  assert.equal(pre("/exec", { cmd: "echo hi" }).cmd, "umask 022; echo hi");
  assert.equal(pre("/exec", { cmd: "umask 022; echo hi" }).cmd, "umask 022; echo hi");
  assert.equal(pre("/status", { cmd: "x" }).cmd, "x");
  var o1 = { cmd: "a", other: 1 }; pre("/exec", o1); assert.equal(o1.cmd, "a");   /* the caller's object is not changed */
  console.log("ok   every /exec command gets umask 022 first, caller's object untouched");
  fs.rmSync(tmp, { recursive: true, force: true });
})().catch(function (e) { console.log("FAIL", e && e.stack || e); process.exit(1); });
