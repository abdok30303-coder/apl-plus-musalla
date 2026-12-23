/* node tests/lg-back-key.test.js - the Back key reaches the screen that holds the keys on an LG TV.
   webos-boot.js turns LG's Back (461) into the Samsung code (10009) the launcher already reads. It used to dispatch
   the synthesised event at document.body, and an event dispatched at body never reaches a capture listener bound to an
   element inside the page: the path is window -> document -> html -> body. The recitation screen (js/talawat.js) binds
   its own capture listener on its own element, so Back did nothing there on a real LG screen. The event now goes to
   document.activeElement, which is where the key would have gone anyway. This runs the real webos-boot.js in a sandbox
   with a small fake DOM. */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");

var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "webos-boot.js"), "utf8");

/* ---- a small DOM: elements with capture listeners, a bubbling dispatch, a body and an activeElement ---- */
function El(name, parent) {
    this.name = name;
    this.parentNode = parent || null;
    this.listeners = [];
}
El.prototype.addEventListener = function (type, fn, capture) {
    this.listeners.push({ type: type, fn: fn, capture: !!capture });
};
El.prototype.dispatchEvent = function (e) {
    /* the real path: capture from the window down to the target, then the target's own listeners */
    var chain = [], n = this;
    while (n) { chain.unshift(n); n = n.parentNode; }
    var i, j, l;
    for (i = 0; i < chain.length; i++) {
        l = chain[i].listeners;
        for (j = 0; j < l.length; j++) if (l[j].capture && l[j].type === e.type) l[j].fn.call(chain[i], e);
    }
    l = this.listeners;
    for (j = 0; j < l.length; j++) if (!l[j].capture && l[j].type === e.type) l[j].fn.call(this, e);
    return true;
};

function env() {
    var body = new El("body");
    var page = new El("page", body);
    var reel = new El("reel", page);
    var doc = {
        body: body,
        documentElement: body,
        activeElement: body,
        readyState: "complete",
        addEventListener: function () {},
        createElement: function () { return new El("div", null); }
    };
    var windowHandlers = [];
    var g = {
        PalmSystem: {},                     /* an LG screen */
        document: doc,
        addEventListener: function (type, fn, capture) { windowHandlers.push({ type: type, fn: fn, capture: !!capture }); },
        KeyboardEvent: function (type, opts) {
            this.type = type;
            this.bubbles = !!(opts && opts.bubbles);
            this.cancelable = !!(opts && opts.cancelable);
            this.key = (opts && opts.key) || "";
            this.defaultPrevented = false;
            this.stopped = false;
        }
    };
    g.KeyboardEvent.prototype.preventDefault = function () { this.defaultPrevented = true; };
    g.KeyboardEvent.prototype.stopPropagation = function () { this.stopped = true; };
    g.window = g;
    vm.createContext(g);
    vm.runInContext(SRC, g);
    return { g: g, body: body, page: page, reel: reel, handlers: windowHandlers };
}

function pressBack(e) {
    var h = e.handlers.filter(function (x) { return x.type === "keydown"; })[0];
    assert.ok(h, "webos-boot listens for keydown on the window");
    var ev = { keyCode: 461, timeStamp: 1234, defaultPrevented: false, stopped: false,
               preventDefault: function () { this.defaultPrevented = true; },
               stopPropagation: function () { this.stopped = true; } };
    h.fn(ev);
    return ev;
}

/* ---- 1. the focused element is the one that gets the Samsung code ---- */
var e1 = env();
var got = [];
e1.reel.addEventListener("keydown", function (e) { got.push(e.keyCode); }, true);   /* exactly what js/talawat.js does */
e1.g.document.activeElement = e1.reel;                                             /* it calls b.focus() */
var ev1 = pressBack(e1);
assert.ok(ev1.defaultPrevented && ev1.stopped, "the LG code itself is swallowed");
assert.deepStrictEqual(got, [10009], "the focused screen's own capture listener receives 10009 (was: nothing)");

/* ---- 2. a second capture listener further up the same path also fires (the page-level key router) ---- */
var e2 = env();
var order = [];
e2.page.addEventListener("keydown", function (e) { order.push("page:" + e.keyCode); }, true);
e2.reel.addEventListener("keydown", function (e) { order.push("reel:" + e.keyCode); }, true);
e2.g.document.activeElement = e2.reel;
pressBack(e2);
assert.deepStrictEqual(order, ["page:10009", "reel:10009"], "capture runs from the page down to the focused element");

/* ---- 3. nothing focused: it falls back to body, and it does not throw ---- */
var e3 = env();
e3.g.document.activeElement = e3.body;
var bodyGot = [];
e3.body.addEventListener("keydown", function (e) { bodyGot.push(e.keyCode); }, false);
pressBack(e3);
assert.deepStrictEqual(bodyGot, [10009], "with nothing focused the event still lands on body");

/* ---- 4. other keys are not touched: an arrow goes through untouched ---- */
var e4 = env();
var h = e4.handlers.filter(function (x) { return x.type === "keydown"; })[0];
var arrow = { keyCode: 38, timeStamp: 1, preventDefault: function () { throw new Error("an arrow must not be prevented"); },
              stopPropagation: function () { throw new Error("an arrow must not be stopped"); } };
h.fn(arrow);
assert.ok(true, "an arrow passes through");

/* ---- 5. the same key twice is not re-wrapped (10009 in, 10009 out, no loop) ---- */
var e5 = env();
var h5 = e5.handlers.filter(function (x) { return x.type === "keydown"; })[0];
var again = { keyCode: 10009, timeStamp: 1, preventDefault: function () { throw new Error("10009 must not be prevented"); },
              stopPropagation: function () { throw new Error("10009 must not be stopped"); } };
h5.fn(again);

console.log("lg-back-key: ok (focused element gets 10009, document handlers still see it, body fallback, arrows untouched)");
