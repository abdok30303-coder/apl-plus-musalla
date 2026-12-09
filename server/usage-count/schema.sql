-- D1 schema for the launcher's anonymous user counter (see worker.js).
-- One row per TV per UTC day, and the "TV" is a hash that changes every day: no row can be followed to a person
-- or to the same TV on another day.
CREATE TABLE IF NOT EXISTS daily (
    day  TEXT NOT NULL,      -- UTC date, YYYY-MM-DD
    hash TEXT NOT NULL,      -- sha256(id + "|" + day), first 32 hex characters
    v    TEXT,               -- launcher version the TV reported
    lang TEXT,               -- interface language the TV reported
    PRIMARY KEY (day, hash)
);
CREATE INDEX IF NOT EXISTS daily_day ON daily (day);
