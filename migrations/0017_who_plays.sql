-- Who plays, for the admin only (#1065, Eero's choice; before it nothing told one phone from
-- another). A phone is its secret player id, the same with a nickname or without; the name and the
-- phones joined into one player (#757) are looked up when the admin reads. Never the IP address:
-- only the rough town Cloudflare works out from it. Rows older than VISIT_DAYS are deleted
-- (server/api.js forgetVisits()). The public counts, `plays` and GET /api/playing, stay as they were.
CREATE TABLE phones (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  town TEXT,
  seen INTEGER NOT NULL
);
CREATE INDEX phones_seen ON phones (seen);

-- One row per phone, game and UTC day: how many times opened, and when last.
CREATE TABLE phone_plays (
  phone TEXT NOT NULL,
  game TEXT NOT NULL,
  day TEXT NOT NULL,
  n INTEGER NOT NULL,
  seen INTEGER NOT NULL,
  PRIMARY KEY (phone, game, day)
);
CREATE INDEX phone_plays_day ON phone_plays (day);

-- The phone of an open game page; NULL when the page did not say (an old cached back.js).
ALTER TABLE playing ADD COLUMN phone TEXT;
