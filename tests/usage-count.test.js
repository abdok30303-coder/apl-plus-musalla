/* The launcher's anonymous user count: one request every three days, three fields, nothing else, and silence when
   anything fails. This checks the rule on its own: the shipped address is the deployed worker, and the offline cases clear it. */
var fs = require("fs"), vm = require("vm"), path = require("path");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "usage-count.js"), "utf8");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("ok   " + m); }

function world(opts) {
    opts = opts || {};
    var store = opts.store || {};
    var reqs = [];
    function XHR() { this.headers = {}; this.sent = null; reqs.push(this); }
    XHR.prototype.open = function (m, u) { this.method = m; this.url = u; };
    XHR.prototype.setRequestHeader = function (k, v) { this.headers[k] = v; };
    XHR.prototype.send = function (body) { this.sent = body; if (opts.onSend) opts.onSend(this); };
    var win = {
        localStorage: {
            getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
            setItem: function (k, v) { store[k] = String(v); },
            removeItem: function (k) { delete store[k]; }
        },
        XMLHttpRequest: XHR,
        crypto: { getRandomValues: function (a) { for (var i = 0; i < a.length; i++) a[i] = (i * 37 + 11) & 255; return a; } },
        Uint8Array: Uint8Array,
        setTimeout: function () { return 0; },     /* the 40 s start timer never runs inside a test */
        APL_BUILD: { version: "8.9.135" },
        APL: {
            lang: opts.lang || "ar",
            today: function () { return opts.today || "2026-12-09"; },
            sys: { pref: function (k) { return (opts.prefs || {})[k]; } }
        }
    };
    win.window = win;
    vm.runInNewContext(src, { window: win, Date: Date, Math: Math, JSON: JSON, String: String, Number: Number,
        Object: Object, Array: Array, Uint8Array: Uint8Array, isFinite: isFinite, RegExp: RegExp, Error: Error,
        setTimeout: win.setTimeout });
    return { U: win.APL.usageCount, store: store, reqs: reqs, win: win };
}

/* ---- the message itself ---- */
var w = world({ today: "2026-12-09" });
ok(w.U.endpoint() === "https://apl-usage.elsiedabdulrahman.workers.dev/ping", "the launcher ships with the deployed worker's address (got " + w.U.endpoint() + ")");
var p = w.U.payload();
ok(Object.keys(p).sort().join(",") === "id,lang,v", "the whole message is three fields: " + Object.keys(p).sort().join(","));
ok(/^[0-9a-f]{32}$/.test(p.id), "the id is 32 hex characters (got " + p.id + ")");
ok(p.v === "8.9.135", "the version is the launcher's (got " + p.v + ")");
ok(p.lang === "ar", "the language is the interface language (got " + p.lang + ")");
ok(w.U.payload().id === p.id, "the id is the same one on every call");
ok(w.store["apl.uid"] === p.id, "the id is kept on the TV for the next run");
var w2 = world({ store: { "apl.uid": "not-an-id" } });
ok(/^[0-9a-f]{32}$/.test(w2.U.id()) && w2.U.id() !== "not-an-id", "a damaged id is replaced, not sent");

/* ---- once every three days ---- */
w = world({ today: "2026-12-09" });
w.U._setEndpoint("https://counter.example/ping");
ok(w.U.endpoint() === "https://counter.example/ping", "the endpoint can be replaced (the tests point it elsewhere)");
ok(w.U.due() === true, "a TV that never sent is due");
ok(w.U.send(false) === true && w.reqs.length === 1, "the first run sends one request");
ok(w.reqs[0].method === "POST" && w.reqs[0].url === "https://counter.example/ping", "it is a POST to the counter's address");
ok(/^text\/plain/.test(w.reqs[0].headers["Content-Type"] || ""), "text/plain, so a TV browser does not preflight it");
ok(Object.keys(JSON.parse(w.reqs[0].sent)).sort().join(",") === "id,lang,v", "nothing but the three fields is sent");
w.reqs[0].status = 204;
w.reqs[0].onload.call(w.reqs[0]);
ok(w.store["apl.uid.last"] === "2026-12-09", "the day is recorded after a good answer");
ok(w.U.send(false) === false && w.reqs.length === 1, "the same day again: nothing");
ok(w.U.send(false) === false && w.reqs.length === 1, "and still nothing a moment later");

w.win.APL.today = function () { return "2026-12-11"; };
ok(w.U.due() === false, "two days later the TV is not due");
ok(w.U.send(false) === false && w.reqs.length === 1, "two days later nothing is sent");
w.win.APL.today = function () { return "2026-12-12"; };
ok(w.U.due() === true, "the third day the TV is due");
ok(w.U.send(false) === true && w.reqs.length === 2, "the third day it sends once more");
w.reqs[1].status = 204;
w.reqs[1].onload.call(w.reqs[1]);
ok(w.store["apl.uid.last"] === "2026-12-12", "the new day is recorded");

/* ---- silence ---- */
w = world({ today: "2026-12-09" });
w.U._setEndpoint("");
ok(w.U.send(false) === false && w.reqs.length === 0, "no address set: nothing leaves the TV");
w.U._setEndpoint("https://counter.example/ping");
w.reqs.length = 0;
w.U.send(false);
w.reqs[0].onerror.call(w.reqs[0]);     /* offline */
ok(!w.store["apl.uid.last"], "offline: no day recorded, so the next run tries again");
ok(w.U.due() === true, "offline: still due next time");
w = world({ today: "2026-12-09", prefs: { usageCount: false } });
w.U._setEndpoint("https://counter.example/ping");
ok(w.U.send(false) === false && w.reqs.length === 0, "the kill switch (a pref, no screen) stops it");
w = world({ today: "2026-12-09" });
w.U._setEndpoint("https://counter.example/ping");
ok(w.U.send(true) === true && w.reqs.length === 1, "the explicit call still sends (tests and a forced check)");

/* ---- nothing about the person or the place can be in the code ---- */
var code = src.replace(/\/\*[\s\S]*?\*\//g, "");   /* the comments talk about privacy; the code is what ships */
["country", "city", "geo", "ipAddress", "serial", "mac", "deviceId", "profile", "location", "navigator"]
    .forEach(function (bad) { ok(!new RegExp(bad, "i").test(code), "the code never touches " + bad); });
ok(!/APL\.toast|APL\.overlay|document\.createElement/.test(code), "no message and no screen: the count is silent");
ok(/localStorage/.test(code) && /apl\.uid/.test(code), "the id lives on the TV only");

console.log(fails ? ("FAILED " + fails) : "PASS: one anonymous request every three days, three fields, silent on failure");
process.exit(fails ? 1 : 0);
