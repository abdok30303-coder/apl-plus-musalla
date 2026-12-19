/* v8.9.171 (owner, 19 Dec 2026): «لو الشاشة الرئيسية مش جاهزة، ارسم شاشة فشل».

   The try/catch in boot.js only covers loading the scripts. A bundle that throws while it runs is not caught there, so
   boot.js draws a failure screen of its own: one sentence, the version and a button. This runs the real boot.js in a
   world where the page never becomes ready and checks that the screen appears - through window.onerror, through an
   unhandled rejection, and through the 8 s watchdog.
*/
"use strict";
var assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "boot.js"), "utf8");

function world() {
    var nodes = [], timers = [], reloaded = 0;
    function el(tag) {
        var n = { tagName: tag, style: { cssText: "" }, textContent: "", id: "", children: [], parentNode: null,
                  appendChild: function (c) { c.parentNode = n; n.children.push(c); return c; },
                  removeChild: function (c) { n.children = n.children.filter(function (x) { return x !== c; }); return c; },
                  setAttribute: function () {}, addEventListener: function () {} };
        return n;
    }
    var body = el("body");
    var w = {
        JSON: JSON, Math: Math, Date: Date, setTimeout: function (fn, ms) { timers.push({ fn: fn, ms: ms }); return timers.length; },
        clearTimeout: function () {}, Promise: Promise, console: { error: function () {} },
        location: { reload: function () { reloaded++; }, search: "", pathname: "/index.html" },
        document: { body: body, documentElement: el("html"), readyState: "complete",
                    createElement: function (t) { var n = el(t); nodes.push(n); return n; },
                    getElementById: function (id) { return body.children.filter(function (c) { return c.id === id; })[0] || null; },
                    addEventListener: function () {}, querySelector: function () { return null; } },
        navigator: { userAgent: "Tizen" },
        localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} },
        APL_BUILD: { version: "8.9.171", scripts: [], bundle: "js/app.bundle.js", images: [] }
    };
    w.window = w; w.global = w; w.self = w;
    return { w: w, body: body, timers: timers, nodes: nodes, reloaded: function () { return reloaded; } };
}
function failureOn(body) { return body.children.filter(function (c) { return c.id === "apl-boot-fail"; })[0]; }
function textOf(node) {
    var out = node.textContent || "";
    node.children.forEach(function (c) { out += " " + textOf(c); });
    return out;
}

/* 1. a script that throws while it runs: window.onerror draws the screen */
var a = world();
vm.runInNewContext(src, a.w, { timeout: 5000 });
assert.strictEqual(typeof a.w.onerror, "function", "boot.js does not listen for a throw");
a.w.onerror("boom", "app.bundle.js", 1, 1);
var f1 = failureOn(a.body);
assert.ok(f1, "no failure screen after a throw");
assert.ok(/تعذر تشغيل المشغل/.test(textOf(f1)), "the screen does not say, in Arabic, that the launcher could not start");
assert.ok(/8\.9\.171/.test(textOf(f1)), "the screen does not show the version");
assert.ok(/جرب تاني/.test(textOf(f1)), "the screen has no retry button");
assert.ok(!/boom|TypeError|stack/i.test(textOf(f1)), "the screen shows technical detail to the person");

/* 2. the retry button reloads */
var btn = (function find(n) { if (/جرب تاني/.test(n.textContent || "")) return n; for (var i = 0; i < n.children.length; i++) { var r = find(n.children[i]); if (r) return r; } return null; })(f1);
assert.ok(btn && typeof btn.onclick === "function", "the retry button does nothing");
btn.onclick();
assert.strictEqual(a.reloaded(), 1, "the retry button did not reload the page");

/* 3. an unhandled rejection draws the same screen */
var b = world();
vm.runInNewContext(src, b.w, { timeout: 5000 });
var handler = null;
b.w.addEventListener = function (name, fn) { if (name === "unhandledrejection") handler = fn; };
vm.runInNewContext(src, b.w, { timeout: 5000 });
assert.ok(handler, "boot.js does not listen for an unhandled rejection");
handler({ reason: new Error("promise broke") });
assert.ok(failureOn(b.body), "no failure screen after an unhandled rejection");

/* 4. the watchdog: eight seconds and the Home Screen is still not ready */
var c = world();
vm.runInNewContext(src, c.w, { timeout: 5000 });
var watch = c.timers.filter(function (t) { return t.ms >= 8000; })[0];
assert.ok(watch, "boot.js has no watchdog for a Home Screen that never comes up");
watch.fn();
assert.ok(failureOn(c.body), "the watchdog did not draw the failure screen");

/* 5. v8.9.172 (review): the Home Screen came up - the watchdog must draw nothing, and a late throw must not cover it */
var d = world();
vm.runInNewContext(src, d.w, { timeout: 5000 });
d.w.APL_BOOT_OK = true;
var wd = d.timers.filter(function (t) { return t.ms >= 8000; })[0];
wd.fn();
assert.ok(!failureOn(d.body), "the watchdog covered a Home Screen that was already up");
d.w.onerror("late throw from a background timer");
assert.ok(!failureOn(d.body), "a late throw covered a Home Screen that was already up");

/* and the flag really is set by the launcher, after the rows are drawn */
var launcher = fs.readFileSync(path.join(__dirname, "..", "app", "js", "launcher.js"), "utf8");
var i = launcher.indexOf("APL_BOOT_OK = true");
assert.ok(i > 0, "launcher.js never sets APL_BOOT_OK, so the failure screen would cover a working launcher");
var before = launcher.slice(Math.max(0, i - 1200), i);
assert.ok(/render\(\);/.test(before) || /buildList\(/.test(before), "APL_BOOT_OK is set before the Home Screen is drawn");

console.log("ok   boot failure screen: a throw, an unhandled rejection and the 8 s watchdog all put a screen in front of the person, and a working Home Screen is never covered");
