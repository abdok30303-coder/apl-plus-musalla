/* node tests/pref-boot-apply.test.js - v8.9.377
   Inventory (main, 30 Dec): seven Vetro switches were applied only when the switch was touched - onPref only registers a
   listener - so after a reboot the TV showed them on and did nothing. What this test holds:
     1. Each of the seven is in the boot map.
     2. The boot apply runs at start and again a minute later (Vetro is not up when the launcher starts).
     3. A stored value is passed to its function; a setting never set is left alone.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");

var a = src.indexOf("    function applyVetroPrefsAtBoot() {");
assert.ok(a > 0, "applyVetroPrefsAtBoot is there");
var depth = 0, i = src.indexOf("{", a);
for (; i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}") { depth--; if (!depth) break; } }
var fn = src.slice(a, i + 1);

["blockFirmwareUpdate: blockFirmwareUpdates", "keepRemovedApps: setKeepRemovedApps", "disableAmbient: disableAmbientMode",
 "disableAirPlay: disableAirPlay", "disableHbbtv: disableHbbTV", "disableVoice: disableVoiceAll", "dnsAdBlock: applyDnsAdblock"]
    .forEach(function (pair) { assert.ok(fn.indexOf(pair) !== -1, "in the boot map: " + pair); });
assert.ok(/setTimeout\(function \(\) \{ try \{ applyVetroPrefsAtBoot\(\); \} catch \(e\) \{\} \}, 20000\)/.test(src), "applied 20 s after start");
assert.ok(/setTimeout\(function \(\) \{ try \{ applyVetroPrefsAtBoot\(\); \} catch \(e\) \{\} \}, 90000\)/.test(src), "and again at 90 s");

/* the function itself, run with stubs */
var calls = [];
var prefs = { blockFirmwareUpdate: true, disableVoice: false };   /* the other five were never set */
var ctx = {
    Object: Object,
    pref: function (k) { return prefs[k]; },
    blockFirmwareUpdates: function (v) { calls.push(["blockFirmwareUpdate", v]); },
    setKeepRemovedApps: function (v) { calls.push(["keepRemovedApps", v]); },
    disableAmbientMode: function (v) { calls.push(["disableAmbient", v]); },
    disableAirPlay: function (v) { calls.push(["disableAirPlay", v]); },
    disableHbbTV: function (v) { calls.push(["disableHbbtv", v]); },
    disableVoiceAll: function (v) { calls.push(["disableVoice", v]); },
    applyDnsAdblock: function (v) { calls.push(["dnsAdBlock", v]); }
};
vm.runInNewContext(fn + "\nthis.apply = applyVetroPrefsAtBoot;", ctx);
ctx.apply();
assert.deepStrictEqual(calls, [["blockFirmwareUpdate", true], ["disableVoice", false]],
    "only the settings that were set are applied, with their own value: " + JSON.stringify(calls));

console.log("pref-boot-apply: ok");
