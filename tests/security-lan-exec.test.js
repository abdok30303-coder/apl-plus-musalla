/* node tests/security-lan-exec.test.js - v8.9.376
   Main, 30 Dec: tell from inside the launcher whether Vetro's command port answers on the TV's LAN address without a
   pairing token, without asking the owner to run anything. What this test holds:
     1. The probe asks the TV's own LAN address, not localhost and not anyone else.
     2. It is a READ-ONLY request: nothing is ever sent to /exec, and nothing is executed.
     3. An answer with content is "open", a token request is "protected", silence is "closed", no readable answer is
        "not measured".
     4. It is on the API and it is on a settings screen.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path");
var sys = fs.readFileSync(path.join(__dirname, "..", "app", "js", "system.js"), "utf8");
var tree = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");

var a = sys.indexOf("    function lanExecProbe() {");
assert.ok(a > 0, "lanExecProbe is there");
var depth = 0, i = sys.indexOf("{", a);
for (; i < sys.length; i++) { if (sys[i] === "{") depth++; else if (sys[i] === "}") { depth--; if (!depth) break; } }
var fn = sys.slice(a, i + 1);

assert.ok(/xhr\.open\("GET", url, true\)/.test(fn), "one GET, to the address it built");
assert.ok(/\+ "\/status"/.test(fn), "the read-only status endpoint");
assert.ok(!/\/exec/.test(fn), "nothing ever goes to /exec");
assert.ok(!/POST/.test(fn), "and nothing is posted");
assert.ok(/xhr\.send\(\);/.test(fn), "the request carries no body: nothing is executed");
assert.strictEqual((fn.match(/xhr\.send\(/g) || []).length, 1, "and it is sent once");
assert.ok(/if \(st === 401 \|\| st === 403\) \{ end\("protected", "token required", st, null\); return; \}/.test(fn), "a token request is read as protected");
assert.ok(/end\("open", "plain port open to unpaired devices", st, pol\)/.test(fn), "only Vetro's own policy can say the plain port is open");
assert.ok(/if \(!pol\) \{ end\("unknown", "the status answer carries no policy field", st, null\); return; \}/.test(fn),
    "a 200 with no policy field is not measured, never open");
assert.ok(!/pick\("token"\)/.test(fn), "and a token value is never read");
assert.ok(/end\("unknown", "the status answer does not say", st, pol\)/.test(fn), "a policy that says neither is not measured");
assert.ok(/xhr\.onerror = function \(\) \{ end\("closed"/.test(fn), "no answer is closed");
assert.ok(/lanExecProbe: lanExecProbe/.test(sys), "and it is on the API");
assert.ok(/APL\.sys\.lanExecProbe\(\)/.test(tree), "and a settings action runs it");
/* v8.9.377 (main): the open line says what it means and what to do, not only that there is a risk */
assert.ok(!/run root commands on this TV/.test(tree), "the line never claims what can be run");
assert.ok(/Vetro's own status says the plain port is available to devices that are not paired/.test(tree), "it quotes Vetro's own policy");
assert.ok(/Turn on pairing in Vetro's settings, or close the port\./.test(tree), "and what to do about it");
assert.ok(/Not measured from here — the real check needs a command from another device on the network/.test(tree),
    "and when the status says nothing, the line says it is not measured");

console.log("security-lan-exec: ok");
