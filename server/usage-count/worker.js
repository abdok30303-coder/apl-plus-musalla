/* worker.js — the launcher's anonymous user counter (Cloudflare Worker, ES module syntax).
 *
 * ES module, not the older service-worker syntax: Cloudflare refuses a D1 binding on a service-worker worker,
 * so this file exports `default { fetch, scheduled }` and takes its bindings from `env`.
 *
 * The TV sends one small request every three days: { id, v, lang } — a random id made on that TV, the launcher
 * version, the interface language. This worker stores SHA-256(id + "|" + the UTC day), cut to 32 characters, and
 * nothing else: not the id itself, not the address of the request, not the country Cloudflare would offer. The
 * hash changes every day, so two rows can never be joined back to one TV.
 *
 *   POST /ping   { id, v, lang }        -> 204, counted once per TV per day (a repeat is ignored)
 *   GET  /stats?token=...&days=30       -> { active3d, perDay: [{ day, users }] }  (the token is a secret)
 *
 * active3d is the number the manager asked for: distinct TVs seen in the last three days.
 * A daily cron trigger prunes rows older than 90 days.
 *
 * Bindings (wrangler.toml): COUNT_DB = the D1 database, STATS_TOKEN = a long random string you keep.
 */
export default {
    async fetch(req, env) {
        if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors() });
        var url = new URL(req.url);
        if (url.pathname === "/ping" && req.method === "POST") return ping(req, env);
        if (url.pathname === "/stats" && req.method === "GET") return stats(url, env);
        return json({ error: "not found" }, 404);
    },
    async scheduled(event, env, ctx) {
        var work = prune(env);
        if (ctx && ctx.waitUntil) ctx.waitUntil(work); else await work;
    }
};

function cors() {
    return {
        "content-type": "application/json; charset=utf-8",
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "POST, GET, OPTIONS",
        "access-control-allow-headers": "content-type",
        "cache-control": "no-store"
    };
}
function json(o, code) { return new Response(JSON.stringify(o), { status: code || 200, headers: cors() }); }
function dayOf(ms) { return new Date(ms).toISOString().slice(0, 10); }

async function sha32(s) {
    var buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    var b = new Uint8Array(buf), out = "", i;
    for (i = 0; i < 16; i++) out += (b[i] + 256).toString(16).slice(1);
    return out;
}

async function ping(req, env) {
    var body = {};
    try { body = JSON.parse(await req.text()); } catch (e) { return json({ error: "bad body" }, 400); }
    var id = String((body && body.id) || "");
    if (!/^[0-9a-f]{32}$/.test(id)) return json({ error: "bad id" }, 400);
    var v = String(body.v || "").slice(0, 16), lang = String(body.lang || "").slice(0, 5);
    var day = dayOf(Date.now()), hash = await sha32(id + "|" + day);
    await env.COUNT_DB.prepare("INSERT OR IGNORE INTO daily (day, hash, v, lang) VALUES (?, ?, ?, ?)")
        .bind(day, hash, v, lang).run();
    return new Response(null, { status: 204, headers: cors() });
}

async function stats(url, env) {
    var token = env.STATS_TOKEN;
    if (!token || url.searchParams.get("token") !== token) return json({ error: "forbidden" }, 403);
    var days = parseInt(url.searchParams.get("days") || "30", 10);
    if (!(days >= 1 && days <= 90)) days = 30;
    var since = dayOf(Date.now() - (days - 1) * 86400000);
    var per = await env.COUNT_DB.prepare("SELECT day, COUNT(DISTINCT hash) AS users FROM daily WHERE day >= ? GROUP BY day ORDER BY day DESC")
        .bind(since).all();
    var win = dayOf(Date.now() - 2 * 86400000);
    var act = await env.COUNT_DB.prepare("SELECT COUNT(DISTINCT hash) AS users FROM daily WHERE day >= ?").bind(win).first();
    return json({ active3d: (act && act.users) || 0, perDay: (per && per.results) || [] });
}

async function prune(env) {
    var cut = dayOf(Date.now() - 90 * 86400000);
    await env.COUNT_DB.prepare("DELETE FROM daily WHERE day < ?").bind(cut).run();
}
