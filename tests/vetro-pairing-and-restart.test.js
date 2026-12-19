/* node tests/vetro-pairing-and-restart.test.js - v8.9.147
   1. Vetro 0.5+ answers 401 "Pair this device first" once it decides the caller must pair. The launcher used to throw
      the status away ("unknown error"). It now reads it, pairs itself (POST /auth/pair, the code from GET
      /auth/pending, POST /auth/confirm), keeps the key and sends it as "Authorization: Bearer".
   2. "Restart Vetro Service" called tizen.application.launch() on a service id, which the platform refuses with a
      nameless error. It now runs what Vetro's own updater runs (app_launcher -k / -s through root) and falls back to
      the public service operation, and says what each answered. */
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
        bridgeRequest: ctx.bridgeRequest
    };
    w.window = w; w.global = w;
    vm.runInNewContext(pairCode, w);
    return w;
}

/* a call that is refused once, then answers: the launcher pairs by itself and repeats it */
var calls = [], paired = null;
var w = pairing({
    bridgeRequest: function (method, path, body) {
        calls.push(method + " " + path);
        if (path === "/exec" && !paired) return Promise.resolve({ status: 401, body: JSON.stringify({ error: "Pair this device first: open the dashboard and enter the code shown on the TV" }) });
        if (path === "/auth/pair") return Promise.resolve({ status: 200, body: JSON.stringify({ id: "abc", expiresIn: 120 }) });
        if (path === "/auth/pending") return Promise.resolve({ status: 200, body: JSON.stringify({ code: "123456", name: "Salah Launcher", expiresIn: 110 }) });
        if (path === "/auth/confirm") { paired = JSON.parse(body).code; return Promise.resolve({ status: 200, body: JSON.stringify({ ok: true, token: "f".repeat(64) }) }); }
        if (path === "/exec") return Promise.resolve({ status: 200, body: JSON.stringify({ ok: true, output: "done" }) });
        return Promise.resolve({ status: 404, body: "{}" });
    }
});
w.vetroCall("POST", "/exec", JSON.stringify({ cmd: "true" }), 5000).then(function (r) {
    assert.strictEqual(r.status, 200, "the call goes through after pairing");
    assert.deepStrictEqual(calls, ["POST /exec", "POST /auth/pair", "GET /auth/pending", "POST /auth/confirm", "POST /exec"],
        "asked, paired, then repeated once: " + calls.join(" | "));
    assert.strictEqual(paired, "123456", "the code the TV showed is the one confirmed");
    assert.strictEqual(w.vetroToken, "f".repeat(64), "the key is kept");
    assert.strictEqual(w.localStorage.getItem("apl.vetroToken"), "f".repeat(64), "and stored for the next start");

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
        assert.ok(/pairing/.test(e.message), "named as a pairing question");
        assert.ok(/pairing from the launcher failed/.test(e.message), "and says that its own attempt failed too");

        /* an already paired launcher sends its key and is not asked again */
        var w3 = pairing({
            store: { "apl.vetroToken": "a".repeat(64) },
            bridgeRequest: function () { return Promise.resolve({ status: 200, body: JSON.stringify({ ok: true }) }); }
        });
        assert.strictEqual(w3.vetroToken, "a".repeat(64), "a stored key is read at start-up");
        return w3.vetroCall("GET", "/status", "", 1000).then(function (r) {
            assert.strictEqual(r.status, 200);
            console.log("ok   pairing: 401 read, self-paired, key kept and reused");
        });
    });
}).catch(function (e) { console.error("FAIL " + (e && e.stack || e)); process.exit(1); });

/* the key travels with every request, and the bridge carries it to Vetro */
assert.ok(/\{ key: "vauth", value: vetroToken \|\| "" \}/.test(sys), "the launcher sends its key with each bridge request");
assert.ok(/if \(vetroAuth\) headers\.Authorization = "Bearer " \+ vetroAuth;/.test(bridge), "the bridge sends it as a bearer key");
assert.ok(/\{ key: "vauth", value: kv\(data, "vauth"\)/.test(bridge) || /kv\(data, "vauth"\) \|\| ""/.test(bridge), "and reads it from the message");
/* the 401 that started all this: the bridge must not claim to be a widget on routes only the TV itself may use */
assert.ok(!/headers\.Origin = "null";/.test(bridge), "the bridge no longer sends an opaque Origin");
assert.ok(/"\/auth\/pair": 1, "\/auth\/pending": 1, "\/auth\/confirm": 1/.test(bridge), "the pairing routes are allowed");
assert.ok(/v8\.9\.147: and send NO Origin/.test(bridge), "with the reason written down");

/* ---------- 2. restarting Vetro's service ---------- */
var b0 = sys.indexOf('    var VETRO_SERVICE_ID = "vetrotvapp.svc";');
var b1 = sys.indexOf("    /* Read-only: what Vetro's app inventory says");
assert.ok(b0 > 0 && b1 > b0, "the restart block is where the test expects it");
var restartCode = sys.slice(b0, b1);

function restart(ctx) {
    var w = {
        PREVIEW: false, aliveAt: 5, bridgeDownUntil: 5, Promise: Promise, JSON: JSON, Date: Date,
        APL: { t: t },
        errDetail: function (e) { if (!e) return "no reason given"; var o = []; if (e.name) o.push(String(e.name)); if (e.message && o.indexOf(e.message) === -1) o.push(String(e.message)); return o.length ? o.join(" · ") : String(e); },
        tz: ctx.tz, tvExec: ctx.tvExec
    };
    w.window = w; w.global = w;
    vm.runInNewContext(restartCode, w);
    return w;
}

/* through Vetro's root: stop, start, read back */
var cmds = [];
var r1 = restart({ tvExec: function (cmd) { cmds.push(cmd); return Promise.resolve({ ok: true, output: "1\n" }); }, tz: { application: {} } });
r1.restartVetroService().then(function (id) {
    assert.strictEqual(id, "vetrotvapp.svc");
    assert.ok(/app_launcher -k vetrotvapp\.svc/.test(cmds[0]) && /app_launcher -s vetrotvapp\.svc/.test(cmds[0]),
        "the two steps Vetro's own updater uses: " + cmds[0]);
    assert.ok(/app_launcher -S/.test(cmds[0]), "and the read-back that it is running");

    /* root answers but the service does not come back: the public service operation is tried, not a silent success */
    var launched = 0;
    var r2 = restart({
        tvExec: function () { return Promise.resolve({ ok: true, output: "0\n" }); },
        tz: { application: { launchAppControl: function (ctl, id, ok) { launched++; ok(); } }, ApplicationControl: function (op) { this.operation = op; } }
    });
    return r2.restartVetroService().then(function (id2) {
        assert.strictEqual(id2, "vetrotvapp.svc");
        assert.strictEqual(launched, 1, "the public service operation is the fallback");

        /* no root and a refused service start: both reasons, never "unknown error" */
        var r3 = restart({
            tvExec: function () { var e = new Error("Vetro is not responding (timeout)"); return Promise.reject(e); },
            tz: { application: { launchAppControl: function (ctl, id, ok, ko) { ko({ name: "UnknownError", code: 0, message: "" }); } }, ApplicationControl: function (op) { this.operation = op; } }
        });
        return r3.restartVetroService().then(function () { assert.fail("a refused start is not a success"); }, function (e) {
            assert.ok(/did not accept the service start/.test(e.message), "says what the screen refused: " + e.message);
            assert.ok(/UnknownError/.test(e.message), "with the platform's own error name");
            assert.ok(/timeout/.test(e.message), "and what root answered");
            assert.ok(!/unknown error/i.test(e.message), "never the old nameless message");
            assert.ok(/tizen\.application\.launch\(/.test(sys) === false || sys.indexOf('tz.application.launch(ids[0]') < 0, "the old launch() on a service id is gone");
            console.log("ok   restart: root steps, public fallback, both reasons on failure");
        });
    });
}).catch(function (e) { console.error("FAIL " + (e && e.stack || e)); process.exit(1); });

/* ---------- 3. the waits that were too short ---------- */
assert.ok(/\}, 6000\);/.test(sys), "the bridge token wait is 6 s, not 1.5 s");
assert.ok(/var VETRO_FIRST_MS = 6000, VETRO_RETRY_GAPS = \[1000, 2000, 4000\], VETRO_TOTAL_MS = 15000;/.test(sys),
    "Vetro gets 6 s, then 1 s / 2 s / 4 s apart, 15 s in all");
assert.ok(/vetroConnect\(\)/.test(sys), "the reconnect uses the patient path");
assert.ok(/return vetroConnect\(\)\.then\(function \(r\) \{/.test(sys), "and reports what came back");
