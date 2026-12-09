# Anonymous user counter

How many TVs have the launcher on them, without knowing whose. The TV sends one small request every three days
(`app/js/usage-count.js`); this folder is the tiny server that counts it.

## What the server receives and keeps

The request body is exactly three fields:

| field  | what it is |
|--------|------------|
| `id`   | a random 32-character id made on that TV the first time, kept in its own storage. No device, account or person is attached to it. |
| `v`    | the launcher version, e.g. `8.9.135` |
| `lang` | the interface language, `ar`, `en` or `fr` |

The worker hashes the id together with the UTC day (`sha256(id + "|" + day)`, first 32 characters) and stores only
that hash, plus the day, version and language. So:

- no name, no city, no country, no MAC, no serial number, no account is ever sent;
- the stored hash is different every day, so two days cannot be joined back to one TV;
- the worker never reads the request's address, and nothing in it is logged. (Cloudflare's own dashboard request
  logs are off by default; if you turn Workers Logs on, keep in mind they record addresses for a few days.)

A TV that is offline, or a server that is down, changes nothing: the launcher fails silently and tries again three
days later.

## Setup (about ten minutes, free)

1. `npm install -g wrangler` then `wrangler login` (a free Cloudflare account is enough).
2. `wrangler d1 create apl-usage` — copy the `database_id` it prints into `wrangler.toml`.
3. `wrangler d1 execute apl-usage --remote --file schema.sql`
4. `wrangler secret put STATS_TOKEN` — a long random string you keep; `/stats` needs it.
5. `wrangler deploy` — it prints the worker's address, e.g. `https://apl-usage.<you>.workers.dev`.
6. `app/js/usage-count.js` already carries that address plus `/ping` in `ENDPOINT`; change it only if you deploy
   somewhere else.
7. The daily cron in `wrangler.toml` prunes rows older than 90 days; it is already set.

Free tier is more than enough: D1 allows 100,000 row writes a day and the counter writes at most one row per TV
per day, and a repeat from the same TV the same day is ignored.

## Reading the number

```sh
curl "https://apl-usage.<you>.workers.dev/stats?token=<STATS_TOKEN>&days=30"
```

```json
{ "active3d": 412, "perDay": [ { "day": "2026-12-09", "users": 380 }, ... ] }
```

`active3d` is what the manager asked for: distinct TVs seen in the last three days. `perDay` is the same count per
day, newest first.

## Files

- `worker.js` — the whole server (`POST /ping`, `GET /stats`, daily prune). It is an ES module
  (`export default { fetch, scheduled }`, bindings from `env`) because Cloudflare refuses a D1 binding on the
  older service-worker format.
- `schema.sql` — one table, one row per TV per day.
- `wrangler.toml` — the D1 binding, the secret name and the cron trigger.

## Tests

`node tests/usage-worker.test.js` runs the worker against a fake database and checks that a repeat the same day is
not counted twice, that only the hash is stored, that `/stats` needs the token, and that `active3d` counts a TV once
across the three days.
