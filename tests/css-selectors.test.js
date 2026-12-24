/* node tests/css-selectors.test.js - no CSS rule may be written with an escaped dot.
   A rule typed as "\.hekam-widget {" is not a selector: the browser drops the whole rule silently, so the element
   loses its glass, border, radius, position and padding and the text lands bare in the corner of the screen.
   That is exactly what happened to the wisdom card in 8.9.276 (the type looked huge because the card's own
   styling was gone). This test reads every stylesheet and refuses a line that starts with an escaped dot. */
"use strict";
var fs = require("fs"), assert = require("assert"), path = require("path");
var dir = path.join(__dirname, "..", "app", "css");
var bad = [];
fs.readdirSync(dir).filter(function (f) { return /\.css$/.test(f); }).forEach(function (f) {
    fs.readFileSync(path.join(dir, f), "utf8").split(/\r?\n/).forEach(function (line, i) {
        if (/^\s*\\\./.test(line)) bad.push(f + ":" + (i + 1) + " " + line.trim().slice(0, 40));
        if (/^\s*[a-zA-Z0-9_\-]*\\\./.test(line) && /\{/.test(line)) bad.push(f + ":" + (i + 1) + " " + line.trim().slice(0, 40));
    });
});
assert.deepStrictEqual(bad, [], "escaped selector(s) found: " + bad.join(" | "));

/* and the wisdom card's own rule is a real selector that carries its look */
var css = fs.readFileSync(path.join(dir, "custom.css"), "utf8");
var card = /\n\.hekam-widget \{([\s\S]*?)\n\}/.exec(css);
assert.ok(card, "the wisdom card's rule is written as .hekam-widget (not escaped)");
["position: fixed", "border-radius", "border:", "padding:", "width: auto", "max-width: 1100px", "min-width: 440px"].forEach(function (want) {
    assert.ok(card[1].indexOf(want) >= 0, "the card's rule keeps " + want);
});
assert.ok(!/height:\s*\d+px/.test(card[1]), "and no fixed height");
var txt = /\n\.hekam-w__text \{([\s\S]*?)\n\}/.exec(css);
assert.ok(txt, "the card's type rule is written as .hekam-w__text (not escaped)");
console.log("ok   every stylesheet selector is real, and the wisdom card keeps its glass, border, radius, padding and auto width");
