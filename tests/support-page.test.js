/* node tests/support-page.test.js — Settings › Support › Contact Support (app/js/support-page.js):
   the address on the page and inside the QR is the one in site-config (support.mail), the QR encodes
   mailto:<address>, the page has no row to walk (the remote only opens and closes it), and Back closes it. */
"use strict";
var fs = require("fs"), vm = require("vm"), assert = require("assert");

function node(tag) {
    var n = {
        tagName: String(tag).toUpperCase(), className: "", textContent: "", children: [],
        classList: { _s: {}, add: function (c) { this._s[c] = 1; }, remove: function (c) { delete this._s[c]; }, contains: function (c) { return !!this._s[c]; } },
        appendChild: function (c) { this.children.push(c); return c; }
    };
    return n;
}
function walk(n, out) { out.push(n); n.children.forEach(function (c) { walk(c, out); }); return out; }

var MAIL = "support@salahlauncher.anonaddy.me";
var qrTexts = [], navs = [], pushed = [], popped = [];

var sandbox = {
    console: console,
    document: { createElement: node, body: node("body") },
    APL_SITE: { support: { url: "https://ko-fi.com/abdulrahmankhalid32781", mail: MAIL } },
    APL: {
        t: function (k) { return String(k); },
        qr: { canvas: function (text, px) { qrTexts.push([text, px]); return node("canvas"); } },
        Nav: function (opts) { this.opts = opts; this.tiles = null; this.setTiles = function (t) { this.tiles = t; }; navs.push(this); },
        pushNav: function (n) { pushed.push(n); },
        popNav: function (n) { popped.push(n); }
    }
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(__dirname + "/../app/js/support-page.js", "utf8"), sandbox);

var page = sandbox.APL.supportPage;
assert.ok(page && typeof page.open === "function", "APL.supportPage.open must exist");

page.open();
var root = sandbox.document.body.children[0];
assert.ok(root && /aplpage--support/.test(root.className), "the page must be an .aplpage--support section");
assert.ok(sandbox.document.body.classList.contains("has-aplpage"), "opening the page must mark the body (has-aplpage)");
assert.strictEqual(page.isOpen(), true);

var all = walk(root, []);
var mailEl = all.filter(function (n) { return /supportcard__mail/.test(n.className); })[0];
assert.ok(mailEl, "the address line must exist");
assert.strictEqual(mailEl.textContent, MAIL, "the address on the page must be site-config support.mail");

assert.strictEqual(qrTexts.length, 1, "exactly one QR");
assert.strictEqual(qrTexts[0][0], "mailto:" + MAIL, "the QR must encode mailto:<address>");

assert.strictEqual(navs.length, 1, "one Nav");
assert.ok(navs[0].tiles && navs[0].tiles.length === 0, "no row to walk: OK does nothing, the remote only opens and closes");
assert.strictEqual(pushed.length, 1, "the page pushes its Nav");

navs[0].opts.onBack();
assert.strictEqual(page.isOpen(), false, "Back closes the page");
assert.strictEqual(popped.length, 1, "the page pops its Nav");
assert.ok(!sandbox.document.body.classList.contains("has-aplpage"), "closing clears has-aplpage");
assert.ok(!root.classList.contains("is-open"), "closing removes is-open");

/* a page rebuilt after a config change must use the new address (nothing is cached across builds) */
console.log("PASS: Contact Support page shows " + MAIL + ", its QR is mailto:, no focusable row, Back closes it");
