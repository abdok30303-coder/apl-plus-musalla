/* node tests/security-lan-exec.test.js - v8.9.376
   Main, 30 Dec: tell from inside the launcher whether Vetro's command port answers on the TV's LAN address without a
   pairing token, without asking the owner to run anything. What this test holds:
     1. The probe asks the TV's own LAN address, not localhost and not anyone else.
     2. It sends exactly one harmless command ("true") and nothing else.
     3. An answer is "open", a token request is "protected", silence is "closed".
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

assert.ok(/xhr\.open\("POST", url, true\)/.test(fn), "one POST, to the address it built");
assert.ok(/var url = "http:\/\/" \+ ip \+ ":" \+ \(vetroPortNum \|\| 8099\) \+ "\/exec"/.test(fn), "the URL is this TV's own LAN address and Vetro's port");
assert.ok(/JSON\.stringify\(\{ cmd: "true" \}\)/.test(fn), "the only thing sent is the harmless check command");
assert.strictEqual((fn.match(/xhr\.send\(/g) || []).length, 1, "and it is sent once");
assert.ok(/st === 401 \|\| st === 403 \|\| \/token\|pair\/i\.test\(body\)/.test(fn), "a token request is read as protected");
assert.ok(/end\("open", "answered without a token", st\)/.test(fn), "any other answer is open");
assert.ok(/xhr\.onerror = function \(\) \{ end\("closed"/.test(fn), "no answer is closed");
assert.ok(/lanExecProbe: lanExecProbe/.test(sys), "and it is on the API");
assert.ok(/APL\.sys\.lanExecProbe\(\)/.test(tree), "and a settings action runs it");

console.log("security-lan-exec: ok");
