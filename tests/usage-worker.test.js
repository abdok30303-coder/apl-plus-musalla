/* The counter's server: one row per TV per day, the hash and nothing else, a repeat ignored, /stats behind a token,
   and active3d = distinct TVs over the last three days. Runs the real worker.js against a fake D1 database. */
var fs = require("fs"), vm = require("vm"), path = require("path"), nodeCrypto = require("crypto");
var here = path.join(__dirname, "..", "server", "usage-count");
var src = fs.readFileSync(path.join(here, "worker.js"), "utf8");
var schema = fs.readFileSync(path.join(here, "schema.sql"), "utf8").replace(/--.*$/gm, "");
var fails = 0;
function ok(c, m) { if (!c) { fails++; console.log("FAIL: " + m); } else console.log("ok   " + m); }

var NOW = Date.UTC(2026, 11, 9, 12, 0, 0);          /* 2026-12-09 */
var TOKEN = "test-token-123";

function fakeDb() {
    var rows = [];
    function stmt(sql) {
        return { bind: function () {
            var args = [].slice.call(arguments);
            return {
                run: function () {
                    if (/INSERT OR IGNORE INTO daily/i.test(sql)) {
                        var day = args[0], hash = args[1];
                        var dup = rows.some(function (r) { return r.day === day && r.hash === hash; });
                        if (!dup) rows.push({ day: day, hash: hash, v: args[2], lang: args[3] });
                    } else if (/DELETE FROM daily/i.test(sql)) {
                        for (var i = rows.length - 1; i >= 0; i--) if (rows[i].day < args[0]) rows.splice(i, 1);
                    }
                    return Promise.resolve({ success: true });
                },
                all: function () {
                    var m = {}, keys = [];
                    rows.forEach(function (r) { if (r.day >= args[0]) { if (!m[r.day]) { m[r.day] = {}; keys.push(r.day); } m[r.day][r.hash] = 1; } });
                    return Promise.resolve({ results: keys.sort().reverse().map(function (d) { return { day: d, users: Object.keys(m[d]).length }; }) });
                },
                first: function () {
                    var s = {};
                    rows.forEach(function (r) { if (r.day >= args[0]) s[r.hash] = 1; });
                    return Promise.resolve({ users: Object.keys(s).length });
                }
            };
        } };
    }
    return { rows: rows, prepare: stmt };
}

/* The worker reads Date.now() for the UTC day, so the test freezes it at NOW: without this the check passed only
   on the day it was written. */
function FrozenDate(v) { return v === undefined ? new Date(NOW) : new Date(v); }
FrozenDate.now = function () { return NOW; };
FrozenDate.UTC = Date.UTC;
FrozenDate.parse = Date.parse;

function boot(db, token) {
    /* the worker is an ES module (export default), so the test swaps that one keyword and runs it as a script */
    var sandbox = {
        Response: Response, Request: Request, URL: URL, TextEncoder: TextEncoder, Uint8Array: Uint8Array,
        crypto: nodeCrypto.webcrypto, JSON: JSON, Date: FrozenDate, parseInt: parseInt, console: console,
        Promise: Promise, Error: Error, RegExp: RegExp, String: String
    };
    vm.createContext(sandbox);
    vm.runInContext(src.replace(/^export default/m, "var __worker ="), sandbox);
    var worker = sandbox.__worker;
    var env = { COUNT_DB: db, STATS_TOKEN: token === undefined ? TOKEN : token };
    return {
        worker: worker, env: env,
        ping: function (body) {
            var req = new Request("https://counter.example/ping", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });
            return worker.fetch(req, env, {});
        },
        stats: function (q) {
            var req = new Request("https://counter.example/stats" + (q || ""), { method: "GET" });
            return worker.fetch(req, env, {});
        },
        scheduled: function () {
            return worker.scheduled({}, env, { waitUntil: function (p) { return p; } });
        }
    };
}

var ID1 = "0123456789abcdef0123456789abcdef", ID2 = "fedcba9876543210fedcba9876543210";

(async function () {
    var db = fakeDb(), w = boot(db);
    var r = await w.ping({ id: ID1, v: "8.9.135", lang: "ar" });
    ok(r.status === 204, "a good ping is accepted with no content (got " + r.status + ")");
    ok(db.rows.length === 1, "one row for one TV (got " + db.rows.length + ")");
    ok(db.rows[0].hash !== ID1 && /^[0-9a-f]{32}$/.test(db.rows[0].hash), "the stored value is the day's hash, never the id");
    ok(db.rows[0].v === "8.9.135" && db.rows[0].lang === "ar", "the version and the language are kept");
    ok(db.rows[0].day === "2026-12-09", "the day is the UTC day (got " + db.rows[0].day + ")");

    await w.ping({ id: ID1, v: "8.9.135", lang: "ar" });
    ok(db.rows.length === 1, "the same TV the same day is not counted twice (got " + db.rows.length + ")");

    await w.ping({ id: ID2, v: "8.9.135", lang: "en" });
    ok(db.rows.length === 2, "a second TV is counted (got " + db.rows.length + ")");

    r = await w.ping({ id: "nope", v: "8.9.135", lang: "ar" });
    ok(r.status === 400 && db.rows.length === 2, "an id that is not 32 hex characters is refused and stored nowhere");
    r = await w.ping("{not json");
    ok(r.status === 400, "a body that is not JSON is refused");

    r = await w.stats("");
    ok(r.status === 403, "the stats need the token (got " + r.status + ")");
    r = await w.stats("?token=" + TOKEN);
    var j = await r.json();
    ok(r.status === 200 && j.active3d === 2, "active3d counts the two TVs seen today (got " + j.active3d + ")");

    /* a TV that stopped three days ago is out of the window; one that sent yesterday is in it */
    db.rows.push({ day: "2026-12-08", hash: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", v: "8.9.134", lang: "ar" });
    db.rows.push({ day: "2026-12-01", hash: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", v: "8.9.134", lang: "ar" });
    r = await w.stats("?token=" + TOKEN);
    j = await r.json();
    ok(j.active3d === 3, "a TV from yesterday is in the three-day window, one from last week is not (got " + j.active3d + ")");
    ok(j.perDay.length === 3, "the per-day list has the three days with data (got " + j.perDay.length + ")");
    ok(j.perDay[0].day === "2026-12-09", "newest day first (got " + j.perDay[0].day + ")");

    /* the prune keeps the table small */
    await w.scheduled();
    ok(!db.rows.some(function (x) { return x.day < "2026-09-10"; }), "rows older than 90 days are pruned");

    /* the shape Cloudflare requires for a D1 binding */
    ok(/export default\s*\{/.test(src), "the worker is an ES module (export default), the shape a D1 binding needs");
    ok(!/addEventListener\s*\(\s*["']fetch/.test(src) && !/addEventListener\s*\(\s*["']scheduled/.test(src),
        "no service-worker addEventListener: Cloudflare refuses a D1 binding in that format");
    var bare = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    ok((bare.match(/COUNT_DB/g) || []).length === (bare.match(/env\.COUNT_DB/g) || []).length,
        "every COUNT_DB use is env.COUNT_DB: no global binding");
    ok(/env\.STATS_TOKEN/.test(src), "the stats token comes from env too");

    /* nothing about the address, and nothing raw */
    var code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    ok(!/cf-connecting-ip|headers\.get|remoteaddr|user-agent/i.test(code), "the worker never reads the request's address or browser");
    ok(!/console\.log/.test(code), "the worker logs nothing");
    ok(/INSERT OR IGNORE INTO daily \(day, hash, v, lang\)/.test(code), "only the hash is written, with no id column");
    ok(!/CREATE TABLE[^;]*\bid\b/i.test(schema), "the table has no id column");

    var noTok = boot(fakeDb(), "");
    r = await noTok.stats("?token=");
    ok(r.status === 403, "with no secret set, /stats refuses everything (got " + r.status + ")");

    console.log(fails ? ("FAILED " + fails) : "PASS: the counter stores a daily hash, counts each TV once, and answers only the token");
    process.exit(fails ? 1 : 0);
})();
