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
assert.ok(/st === 401 \|\| st === 403 \|\| \/token\|pair\/i\.test\(body\)/.test(fn), "a token request is read as protected");
assert.ok(/end\("open", "answered without a token", st\)/.test(fn), "an answer with content is open");
assert.ok(/end\("unknown", "no read-only answer to judge", st\)/.test(fn), "no readable answer is not measured");
assert.ok(/xhr\.onerror = function \(\) \{ end\("closed"/.test(fn), "no answer is closed");
assert.ok(/lanExecProbe: lanExecProbe/.test(sys), "and it is on the API");
assert.ok(/APL\.sys\.lanExecProbe\(\)/.test(tree), "and a settings action runs it");
/* v8.9.377 (main): the open line says what it means and what to do, not only that there is a risk */
assert.ok(/any device on the same Wi-Fi can run root commands on this TV/.test(tree), "the open line says what it means");
assert.ok(/Turn on pairing in Vetro's settings, or close the port\./.test(tree), "and what to do about it");

console.log("security-lan-exec: ok");
