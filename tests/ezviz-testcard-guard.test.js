/* node tests/ezviz-testcard-guard.test.js - v8.9.350: one press means one card.
   The test card takes up to 95 s to answer. Pressing again during that wait must do nothing at all:
   no second card, no second answer. And the guard has to be closed by every ending - the answer, the
   timeout, and an exception - so the row can never stay dead.
   This loads the real js/ezviz.js with a stubbed screen and a stubbed request. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var SRC = fs.readFileSync(path.join(__dirname, "..", "app", "js", "ezviz.js"), "utf8");

function load() {
    var sent = [], alerts = [], store = {};
    function canvas() {
        return {
            width: 0, height: 0,
            getContext: function () {
                return {
                    fillStyle: "", strokeStyle: "", lineWidth: 0, font: "",
                    fillRect: function () {}, beginPath: function () {}, moveTo: function () {},
                    lineTo: function () {}, stroke: function () {}, fillText: function () {}
                };
            },
            toDataURL: function () { return "data:image/jpeg;base64," + new Array(400).join("A"); }
        };
    }
    var xhrs = [];
    var aborted = [];
    function XHR() {
        var self = this;
        this.open = function (m, u) { self.url = u; };
        this.send = function (body) { sent.push({ url: self.url, body: body }); xhrs.push(self); };
        this.abort = function () { aborted.push(self.url); };
    }
    var listeners = {};
    var w = {
        addEventListener: function (n, fn) { (listeners[n] = listeners[n] || []).push(fn); },
        document: { createElement: function (n) { return n === "canvas" ? canvas() : { style: {}, appendChild: function () {} }; }, getElementById: function () { return null; }, body: null },
        XMLHttpRequest: XHR,
        localStorage: { getItem: function (k) { return store[k] === undefined ? null : store[k]; }, setItem: function (k, v) { store[k] = String(v); } },
        btoa: function (s) { return Buffer.from(s, "binary").toString("base64"); },
        atob: function (s) { return Buffer.from(s, "base64").toString("binary"); },
        unescape: global.unescape, encodeURIComponent: encodeURIComponent,
        setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: function () { return 0; }, clearInterval: function () {},
        Promise: Promise, JSON: JSON, Date: Date, Math: Math, console: console,
        APL: {
            lang: "en", t: function (s) { return s; },
            alert: function (o) { alerts.push(o); }, toast: function () {},
            sys: {
                pref: function () { return null; },
                exec: function () { return Promise.resolve({ output: "" }); },
                /* v8.9.348: the row asks the bridge for the receiver's state first; running, so no
                   attempt to open the listener and no 800 ms wait before the request */
                bridge: function () { return Promise.resolve({ answered: true, ezviz: { running: true, port: 8931, why: "" } }); },
                noVetro: function () { return false; }
            }
        },
        APL_ERRLOG: { push: function () {} }
    };
    w.window = w; w.global = w;
    vm.runInNewContext(SRC, w);
    return { APL: w.APL, sent: sent, alerts: alerts, xhrs: xhrs, aborted: aborted, fire: function (n) { (listeners[n] || []).forEach(function (f) { f(); }); } };
}

function tick() { return new Promise(function (ok) { setTimeout(ok, 10); }); }

var pass = 0, fail = 0;
function check(name, ok, detail) {
    if (ok) { pass++; console.log("PASS  " + name); }
    else { fail++; console.log("FAIL  " + name + (detail ? "  ->  " + detail : "")); }
}

(async function () {
    var a = load();
    var first = a.APL.ezviz.testCard(1280);
    await tick();
    check("the first press sends one request", a.sent.length === 1, a.sent.length);
    check("and it carries the picture at the width that was chosen",
        /"w":1280/.test(String(a.sent[0].body)) && /data:image\/jpeg/.test(String(a.sent[0].body)), String(a.sent[0].body).slice(0, 60));

    var second = await a.APL.ezviz.testCard(1920);
    check("a second press while the first is waiting sends nothing at all", a.sent.length === 1, a.sent.length);
    check("and it is not a card, it is a skip", second && second.skipped === true, JSON.stringify(second));
    check("nothing is said on the screen for the skipped press", a.alerts.length === 0, a.alerts.length);

    /* the guard must open again on an ending: the answer */
    var xhrs = [];
    var b = load();
    b.APL.ezviz.testCard(640);
    await tick();
    check("a fresh screen sends its request", b.sent.length === 1, b.sent.length);
    /* the answer arrives through the real request object: simulate it by letting the guard clear through
       the timeout path, which is one of the endings that must open the guard */
    await new Promise(function (ok) { setTimeout(ok, 5); });
    /* the promise resolves only when the request answers; a second press stays blocked until then */
    var again = await b.APL.ezviz.testCard(640);
    check("still blocked while the request has not answered", again.skipped === true, JSON.stringify(again));

    /* the guard opens again on every ending: an answer, and a timeout */
    var c = load();
    var p1 = c.APL.ezviz.testCard(1280);
    await tick();
    c.xhrs[0].onload = c.xhrs[0].onload;      /* the handler the code set */
    c.xhrs[0].responseText = JSON.stringify({ ok: true, id: "42" });
    c.xhrs[0].onload();
    var r1 = await p1;
    check("an answer ends the card", r1 && r1.ok === true, JSON.stringify(r1));
    c.APL.ezviz.testCard(1280);
    await tick();
    check("after an answer a new press sends again", c.sent.length === 2, c.sent.length);

    var d = load();
    var p2 = d.APL.ezviz.testCard(1920);
    await tick();
    d.xhrs[0].ontimeout();
    var r2 = await p2;
    check("a timeout ends the card too", r2 && r2.ok === false, JSON.stringify(r2));
    d.APL.ezviz.testCard(1920);
    await tick();
    check("after a timeout a new press sends again", d.sent.length === 2, d.sent.length);

    /* the page closes while a request is in the air: the guard opens, and the answer that comes back
       afterwards must not speak, must not clear the guard of the new request, and must not alert */
    var e = load();
    var pOld = e.APL.ezviz.testCard(1280);
    await tick();
    check("one request is in the air", e.sent.length === 1, e.sent.length);
    e.fire("pagehide");
    check("pagehide aborts the request in the air", e.aborted.length === 1, JSON.stringify(e.aborted));
    var afterHide = e.APL.ezviz.testCard(640);      /* not awaited: it answers only when the request does */
    await tick();
    check("after the page closed a new press is not blocked", e.sent.length === 2, e.sent.length);
    /* the abandoned request answers now */
    e.xhrs[0].responseText = JSON.stringify({ ok: true, id: "1" });
    e.xhrs[0].onload();
    await pOld; await tick();
    check("the abandoned answer says nothing on the screen", e.alerts.length === 0, JSON.stringify(e.alerts));
    var stillBlocked = await e.APL.ezviz.testCard(1920);
    check("and it does not clear the guard of the newer request", stillBlocked.skipped === true, JSON.stringify(stillBlocked));

    console.log((fail ? "FAIL " : "ok ") + "ezviz-testcard-guard: " + pass + " passed, " + fail + " failed");
    process.exit(fail ? 1 : 0);
})();
