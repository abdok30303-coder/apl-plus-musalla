/* node tests/inventory-actions.test.js - v8.9.378
   Inventory (main, 30 Dec): three settings buttons returned in silence when their module was missing, and one button only
   explained what to do on the Home Screen. What this test holds:
     1. No settings action returns in silence because a module is missing: every "if (!APL.x)" path says something.
     2. The app-order entry is a row that explains, not a button that talks.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "settings-tree.js"), "utf8");

/* 1. every guarded action carries a message before it returns */
var silent = [];
var re = /action\(APL\.t\("([^"]*)"\),\s*function\s*\(\)\s*\{/g, m;
while ((m = re.exec(src))) {
    var label = m[1], i = m.index + m[0].length - 1, depth = 0, j;
    for (j = i; j < src.length; j++) {
        if (src[j] === "{") depth++;
        else if (src[j] === "}") { depth--; if (!depth) break; }
    }
    var body = src.slice(i + 1, j);
    var g = /if \(!APL\.[A-Za-z0-9_.]+\)\s*return;/.exec(body);
    if (g) silent.push(label);
    var g2 = /if \(!APL\.[A-Za-z0-9_.]+\) \{ ([^}]*)return; \}/.exec(body);
    if (g2 && !/toast|alert/.test(g2[1])) silent.push(label + " (returns with no message)");
}
assert.deepStrictEqual(silent, [], "these actions return in silence: " + JSON.stringify(silent));

/* 2. the app order is a row, not a button */
assert.ok(/info\(APL\.t\("Change the App Order"\)/.test(src), "the app order is an info row");
assert.ok(!/action\(APL\.t\("Change the App Order with the Remote"\)/.test(src), "and no longer a button");
assert.ok(/Hold OK on an app/.test(src), "the row says what to do");

console.log("inventory-actions: ok");
