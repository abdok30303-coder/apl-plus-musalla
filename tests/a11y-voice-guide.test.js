/* node tests/a11y-voice-guide.test.js - Voice Guide: the DOM focus follows the remote focus, tiles have a role and a name, the
   Control Center tiles carry aria-pressed / slider values, and the confirmation box is a modal dialog that gives focus back. */
"use strict";
var fs = require("fs"), path = require("path"), assert = require("assert");
function read(f) { return fs.readFileSync(path.join(__dirname, "..", "app", "js", f), "utf8"); }
function mkEl(tag, text) {
    var a = {}, cls = {}, e = { tagName: tag, textContent: text || "", parentElement: null, focused: 0, _a: a, scrollTop: 0,
        classList: { add: function (c) { cls[c] = 1; }, remove: function (c) { delete cls[c]; }, contains: function (c) { return !!cls[c]; }, toggle: function (c, on) { if (on) cls[c] = 1; else delete cls[c]; } },
        setAttribute: function (k, v) { a[k] = String(v); }, getAttribute: function (k) { return k in a ? a[k] : null; }, hasAttribute: function (k) { return k in a; }, removeAttribute: function (k) { delete a[k]; },
        focus: function (o) { e.focused++; e.lastOpts = o; doc.activeElement = e; }, getBoundingClientRect: function () { return { left: 0, right: 10, top: 0, bottom: 10, width: 10, height: 10 }; },
        closest: function () { return null; } };
    return e;
}
var doc = { activeElement: null, body: { children: [] }, documentElement: {} };
var win = { document: doc, addEventListener: function () {}, getComputedStyle: function () { return { overflowY: "visible" }; }, APL: {} };
win.document = doc; doc.body.parentElement = null;
new Function("window", "document", read("navigation.js").replace(/\}\)\(window\);\s*$/, "})(window);"))(win, doc);
var Nav = win.APL.Nav; assert.ok(Nav, "Nav loaded");
var n = new Nav({}), seen = [];
n.onFocus = function (i) { seen.push(i); };
var t1 = mkEl("DIV", "Wi-Fi"), t2 = mkEl("DIV", ""), t3 = mkEl("BUTTON", "OK"), t4 = mkEl("INPUT", "");
t2._a.title = "Brightness";
n.setTiles([t1, t2, t3, t4]);
assert.strictEqual(t1.getAttribute("role"), "button", "a plain tile is a button");
assert.strictEqual(t2.getAttribute("aria-label"), "Brightness", "an icon-only tile is named from its title");
assert.strictEqual(t1.hasAttribute("aria-label"), false, "a tile with text keeps its own text as the name");
assert.strictEqual(t3.hasAttribute("role"), false, "a real button keeps its native role");
assert.strictEqual(t1.getAttribute("tabindex"), "-1", "tabindex=-1 once");
assert.strictEqual(t1.focused, 1, "DOM focus moved to the first tile"); assert.deepStrictEqual(t1.lastOpts, { preventScroll: true });
n.focus(1); assert.ok(doc.activeElement === t2 && t2.focused === 1 && t1.classList.contains("is-focused") === false, "focus follows the visual focus");
n.focus(2); assert.strictEqual(t3.hasAttribute("tabindex"), false, "native buttons get no tabindex");
doc.activeElement = t4; n.focus(0); assert.strictEqual(t1.focused, 1 + 0, "a text field being typed in is not stolen from");
assert.ok(seen.length === 4, "onFocus still fires for every move");
/* source checks for the other pieces */
var cc = read("controlcenter.js");
assert.ok(/aria-pressed/.test(cc) && /role", it.cls === "slider" \? "slider" : "button"/.test(cc), "CC: aria-pressed and slider/button roles");
assert.ok(/aria-valuemin/.test(cc) && /aria-valuenow/.test(cc) && /aria-valuetext/.test(cc), "CC: slider values");
var am = read("appmenu.js");
["role\", \"dialog\"", "aria-modal", "aria-labelledby", "aria-hidden", "role\", \"menu\"", "role\", \"menuitem\""].forEach(function (k) { assert.ok(am.indexOf(k) >= 0, "appmenu has " + k); });
assert.ok(/hideRest\(false\); giveBack\(alertOpener\)/.test(am) && /giveBack\(menuOpener\)/.test(am), "focus goes back to the opener on close");
assert.ok(/onSelect: function \(i\) \{\s*var b = alertSpec && alertSpec\.buttons\[i\];\s*closeAlert\(\);\s*if \(b && b\.run\) b\.run\(\);/.test(am), "the box buttons still close first and then run");
console.log("ok   voice guide: focus follows, roles and names, CC aria, dialog and menu roles, focus returns");
