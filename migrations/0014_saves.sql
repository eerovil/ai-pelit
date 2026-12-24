-- Game progress shared by the phones the admin has joined into one player (#758). One row per
-- player and game: the whole save of that game as one of the phones last sent it. A phone that is
-- not joined to another has no row here.
--   rev      names this content; random, made by the phone, never used twice
--   log      the last revisions this game has had, oldest first (JSON), this one last
--   data     [[key, value], ...] of the game's localStorage keys, without 'ai-pelit:<slug>:'
--   version  the newest game version that wrote it: an older one neither takes nor replaces it
--   played   when the phone says it was last played (ms), or null
CREATE TABLE saves (
  player TEXT NOT NULL,
  game TEXT NOT NULL,
  rev TEXT NOT NULL,
  log TEXT NOT NULL,
  data TEXT NOT NULL,
  version INTEGER NOT NULL,
  played INTEGER,
  at TEXT NOT NULL,
  PRIMARY KEY (player, game)
);
