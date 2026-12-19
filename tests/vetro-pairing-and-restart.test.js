/* node tests/vetro-pairing-and-restart.test.js - v8.9.147 (after Claude's review, 19 Dec 2026)
   1. Vetro 0.5+ answers 401 "Pair this device first" once it decides the caller must pair. The launcher used to throw
      the status away ("unknown error"). It now reads it, pairs itself once (POST /auth/pair, the code from GET
      /auth/pending, POST /auth/confirm), keeps the key and sends it as "Authorization: Bearer". Concurrent 401s share
      one pairing; a 403 that does not mention pairing is not a pairing question.
   2. "Restart Vetro Service" ran app_launcher in the foreground through the service it kills, and called
      tizen.application.launch() on a service id. It now detaches the two steps (setsid, else nohup), proves the
      restart with a real /status answer, and falls back to the public service operation - saying what each answered. */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
function read(p) { return fs.readFileSync(path.join(__dirname, "..", "app", p), "utf8"); }
var sys = read("js/system.js");
var bridge = read("bridge/service.js");
function t(s, v) { return v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k]; }) : s; }

/* ---------- 1. the pairing path ---------- */
var a0 = sys.indexOf("    /* ---------- pairing with Vetro (v8.9.147) ----------");
var a1 = sys.indexOf("    function vetroGet(path) {");
assert.ok(a0 > 0 && a1 > a0, "the pairing block is where the test expects it");
var pairCode = sys.slice(a0, a1);

function pairing(ctx) {
    var store = ctx.store || {};
    var w = {
        PREVIEW: false, tz: {}, setTimeout: setTimeout, clearTimeout: clearTimeout, Promise: Promise, JSON: JSON, Date: Date,
        APL: { t: t },
        localStorage: {
            getItem: function (k) { return store[k] === undefined ? null : store[k]; },
            setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; }
        },
        bridgeRequest: ctx.bridgeRequest,
        vetroRoute: ctx.bridgeRequest
    };
    w.window = w; w.global = w;
    vm.runInNewContext(pairCode, w);
    return w;
}

var calls = [], confirmed = null, paired = false;
var w = pairing({
    bridgeRequest: function (method, path, body) {
        calls.push(method + " " + path);
        if (path === "/exec" && !paired) return Promise.resolve({ status: 401, body: JSON.stringify({ error: "Pair this device first: open the dashboard and enter the code shown on the TV" }) });
        if (path === "/auth/pair") return Promise.resolve({ status: 200, body: JSON.stringify({ id: "abc", expiresIn: 120 }) });
        if (path === "/auth/pending") return Promise.resolve({ status: 200, body: JSON.stringify({ code: "123456", name: "Salah Launcher", expiresIn: 110 }) });
        if (path === "/auth/confirm") { confirmed = JSON.parse(body).code; paired = true; return Promise.resolve({ status: 200, body: JSON.stringify({ ok: true, token: "f".repeat(64) }) }); }
        if (path === "/exec") return Promise.resolve({ status: 200, body: JSON.stringify({ ok: true, output: "done" }) });
        return Promise.resolve({ status: 404, body: "{}" });
    }
});
w.vetroCall("POST", "/exec", JSON.stringify({ cmd: "true" }), 5000).then(function (r) {
    assert.strictEqual(r.status, 200, "the call goes through after pairing");
    assert.deepStrictEqual(calls, ["POST /exec", "POST /auth/pair", "GET /auth/pending", "POST /auth/confirm", "POST /exec"],
        "asked, paired, then repeated once: " + calls.join(" | "));
    assert.strictEqual(confirmed, "123456", "the code the TV showed is the one confirmed");
    assert.strictEqual(w.vetroToken, "f".repeat(64), "the key is kept");
    assert.strictEqual(w.localStorage.getItem("apl.vetroToken"), "f".repeat(64), "and stored for the next start");

    /* two calls refused together share ONE pairing (Claude review: a status poll and a command can both hit 401) */
    var pairCalls = 0, shared = pairing({
        bridgeRequest: function (method, path) {
            if (path === "/auth/pair") { pairCalls++; return new Promise(function (r) { setTimeout(function () { r({ status: 200, body: JSON.stringify({ id: "z" }) }); }, 20); }); }
            if (path === "/auth/pending") return Promise.resolve({ status: 200, body: JSON.stringify({ code: "654321" }) });
            if (path === "/auth/confirm") return Promise.resolve({ status: 200, body: JSON.stringify({ ok: true, token: "e".repeat(64) }) });
            if (path === "/status") return Promise.resolve({ status: 401, body: JSON.stringify({ error: "Pair this device first" }) });
            return Promise.resolve({ status: 200, body: "{}" });
        }
    });
    return Promise.all([shared.vetroCall("GET", "/status", "", 1000), shared.vetroCall("GET", "/status", "", 1000)]).then(function () {
        assert.strictEqual(pairCalls, 1, "one pairing for two refusals, not two");

        /* a 403 that is not about pairing is not a pairing question */
        var noPair = 0, w4 = pairing({
            bridgeRequest: function (method, path) {
                if (path === "/auth/pair") { noPair++; return Promise.resolve({ status: 500, body: "{}" }); }
                return Promise.resolve({ status: 403, body: JSON.stringify({ error: "Cross-site request refused" }) });
            }
        });
        return w4.vetroCall("POST", "/exec", "{}", 1000).then(function (r4) {
            assert.strictEqual(r4.status, 403, "a cross-site refusal is handed back as it is");
            assert.strictEqual(noPair, 0, "and no pairing is attempted for it");

            /* a refusal that cannot be repaired says what Vetro said, with the status */
            var w2 = pairing({
                bridgeRequest: function (method, path) {
                    if (path === "/auth/pair") return Promise.resolve({ status: 403, body: JSON.stringify({ error: "Cross-site request refused" }) });
                    return Promise.resolve({ status: 401, body: JSON.stringify({ error: "Pair this device first: open the dashboard and enter the code shown on the TV" }) });
                }
            });
            return w2.vetroCall("GET", "/status", "", 1000).then(function () { assert.fail("a 401 is not a success"); }, function (e) {
                assert.ok(/Pair this device first/.test(e.message), "Vetro's own words are kept: " + e.message);
                assert.ok(/HTTP 401/.test(e.message), "and the status");
                assert.ok(/pairing from the launcher failed/.test(e.message), "and that its own attempt failed too");

                /* an already paired launcher sends its key and is not asked again */
                var w3 = pairing({
                    store: { "apl.vetroToken": "a".repeat(64) },
                    bridgeRequest: function () { return Promise.resolve({ status: 200, body: JSON.stringify({ ok: true }) }); }
                });
                assert.strictEqual(w3.vetroToken, "a".repeat(64), "a stored key is read at start-up");
                return w3.vetroCall("GET", "/status", "", 1000).then(function (r3) {
                    assert.strictEqual(r3.status, 200);
                    console.log("ok   pairing: 401 read, one self-pairing, key kept and reused, 403 not a pairing");
                });
            });
        });
    });
}).catch(function (e) { console.error("FAIL " + (e && e.stack || e)); process.exit(1); });

/* the key travels with every request, and the bridge carries it only when it could be a header */
/* v8.9.170: no message on a service port exists any more, so the key travels on the direct request only */
assert.ok(!/sendMessage|addMessagePortListener/.test(sys), "the page still uses a service port");
assert.ok(/if \(vetroToken\) hdrs\.Authorization = "Bearer " \+ vetroToken;/.test(sys), "the launcher no longer sends its Vetro key on the direct request");
assert.ok(/Authorization/.test(bridge), "the service no longer sets an Authorization header");
assert.ok(/function cleanVetroAuth\(v\)/.test(bridge) && /\^\[\\x21-\\x7E\]\+\$/.test(bridge), "after a shape check (no CR/LF/space)");
assert.ok(/Authorization/.test(bridge), "the service no longer sets an Authorization header");
assert.ok(!/headers\.Origin = "null";/.test(bridge), "the bridge no longer sends an opaque Origin");
assert.ok(/"\/auth\/pair": 1, "\/auth\/pending": 1, "\/auth\/confirm": 1/.test(bridge), "the pairing routes are allowed");

/* ---------- 2. restarting Vetro's service ---------- */
var b0 = sys.indexOf('    var VETRO_SERVICE_ID = "vetrotvapp.svc";');
var b1 = sys.indexOf("    /* Read-only: what Vetro's app inventory says");
assert.ok(b0 > 0 && b1 > b0, "the restart block is where the test expects it");
var restartCode = sys.slice(b0, b1);

function restart(ctx) {
    var w = {
        PREVIEW: false, aliveAt: 5, bridgeDownUntil: 5, Promise: Promise, JSON: JSON, Date: Date,
        setTimeout: function (f) { return setTimeout(f, 0); },   /* the 3.5 s settle, without the wait */
        APL: { t: t },
        errDetail: function (e) { if (!e) return "no reason given"; return (e.name || "Error") + " \u00b7 code " + (e.code === undefined ? "n/a" : e.code) + " \u00b7 " + (e.message || String(e)); },
        tz: ctx.tz, tvExec: ctx.tvExec, vetroConnect: ctx.vetroConnect
    };
    w.window = w; w.global = w;
    vm.runInNewContext(restartCode, w);
    return w;
}
var tzApp = { application: { launchAppControl: function (ctl, id, ok) { ok(); } }, ApplicationControl: function (op) { this.operation = op; } };

/* through Vetro's root: detached, then a real /status answer */
var cmds = [], connects = 0;
var r1 = restart({
    tvExec: function (cmd) { cmds.push(cmd); return Promise.resolve({ ok: true, output: "started" }); },
    vetroConnect: function () { connects++; return Promise.resolve({ ok: true, status: {}, why: "", tries: 1, ms: 10 }); },
    tz: tzApp
});
r1.restartVetroService().then(function (id) {
    assert.strictEqual(id, "vetrotvapp.svc");
    assert.ok(/app_launcher -k vetrotvapp\.svc/.test(cmds[0]) && /app_launcher -s vetrotvapp\.svc/.test(cmds[0]), "the two steps Vetro's updater runs");
    assert.ok(/setsid sh -c/.test(cmds[0]) && /nohup sh -c/.test(cmds[0]), "detached, so the shell survives the service it kills: " + cmds[0]);
    assert.ok(!/app_launcher -S/.test(cmds[0]), "no process listing is taken as proof");
    assert.strictEqual(connects, 1, "the proof is Vetro answering /status again");

    /* the root command is accepted but Vetro never comes back: the public service operation is tried */
    var launched = 0, r2 = restart({
        tvExec: function () { return Promise.resolve({ ok: true, output: "started" }); },
        vetroConnect: function () { return Promise.resolve({ ok: false, why: "timeout", tries: 4, ms: 15000 }); },
        tz: { application: { launchAppControl: function (ctl, id, ok) { launched++; ok(); } }, ApplicationControl: function (op) { this.operation = op; } }
    });
    return r2.restartVetroService().then(function () { assert.fail("a service that never answers is not a success"); }, function (e2) {
        assert.strictEqual(launched, 1, "the public service operation is the fallback");
        assert.ok(/did not answer after the restart/.test(e2.message), "and its failure says what was missing: " + e2.message);

        /* no root and a refused service start: both reasons, never "unknown error" */
        var r3 = restart({
            tvExec: function () { return Promise.reject(new Error("Vetro is not responding (timeout)")); },
            vetroConnect: function () { return Promise.resolve({ ok: false, why: "timeout" }); },
            tz: { application: { launchAppControl: function (ctl, id, ok, ko) { ko({ name: "UnknownError", code: 0, message: "" }); } }, ApplicationControl: function (op) { this.operation = op; } }
        });
        return r3.restartVetroService().then(function () { assert.fail("a refused start is not a success"); }, function (e) {
            assert.ok(/did not accept the service start/.test(e.message), "says what the screen refused: " + e.message);
            assert.ok(/UnknownError/.test(e.message), "with the platform's own error name");
            assert.ok(/timeout/.test(e.message), "and what root answered");
            assert.ok(!/unknown error/i.test(e.message), "never the old nameless message");
            assert.ok(sys.indexOf("tz.application.launch(ids[0]") < 0, "the old launch() on a service id is gone");
            console.log("ok   restart: detached root steps, /status proof, public fallback, both reasons on failure");
        });
    });
}).catch(function (e) { console.error("FAIL " + (e && e.stack || e)); process.exit(1); });

/* ---------- 3. the waits that were too short ---------- */
assert.ok(/\}, 6000\);/.test(sys), "the bridge token wait is 6 s, not 1.5 s");
assert.ok(/var VETRO_FIRST_MS = 6000, VETRO_RETRY_GAPS = \[1000, 2000, 4000\], VETRO_TOTAL_MS = 15000;/.test(sys),
    "Vetro gets 6 s, then 1 s / 2 s / 4 s apart, 15 s in all");
assert.ok(/return vetroConnect\(\)\.then\(function \(r\) \{/.test(sys), "the reconnect uses the patient path and reports what came back");
