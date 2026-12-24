-- Several phones, one player (#757). The admin joins two players on /yllapito/: the one that goes
-- becomes a row here, and server/api.js mainPlayer() reads its phone's id as `player` from then on.
-- `id` is that phone's secret player id and `pid` its public friend id (pidOf). The foreign key
-- is what refuses two joins at once that would leave a phone pointing at a player that is gone.
CREATE TABLE devices (
  id TEXT PRIMARY KEY,
  pid TEXT NOT NULL UNIQUE,
  player TEXT NOT NULL REFERENCES players (id),
  at TEXT NOT NULL
);
CREATE INDEX devices_player ON devices (player);
