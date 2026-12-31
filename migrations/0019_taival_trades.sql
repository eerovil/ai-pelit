CREATE TABLE taival_trades (
  trade TEXT NOT NULL,
  profile TEXT NOT NULL,
  base INTEGER NOT NULL,
  original TEXT NOT NULL,
  ticket TEXT NOT NULL,
  deadline INTEGER NOT NULL,
  outcome TEXT NOT NULL DEFAULT 'open',
  stamp TEXT,
  digest TEXT,
  ciphertext TEXT,
  PRIMARY KEY(trade, profile)
);
CREATE UNIQUE INDEX taival_active ON taival_trades(profile) WHERE outcome='open';
CREATE INDEX taival_submitted ON taival_trades(profile) WHERE stamp IS NOT NULL;
CREATE INDEX taival_history ON taival_trades(profile, outcome, base DESC);
CREATE INDEX taival_expiry ON taival_trades(deadline) WHERE outcome='open';

-- Only the second immutable upload can publish. Abort the statement on a partial match.
CREATE TRIGGER taival_publish AFTER UPDATE OF stamp ON taival_trades
WHEN NEW.outcome='open' AND NEW.stamp IS NOT NULL AND
  (SELECT count(stamp) FROM taival_trades WHERE trade=NEW.trade AND outcome='open')=2
BEGIN
  UPDATE taival SET revision=revision+1, stamp=s.stamp, ciphertext=s.ciphertext
    FROM taival_trades s WHERE s.trade=NEW.trade AND s.profile=taival.profile
      AND s.base=taival.revision AND s.original=taival.stamp;
  SELECT CASE WHEN changes()<>2 THEN RAISE(ABORT,'changed saves') END;
  INSERT INTO taival_receipts SELECT profile,stamp,digest,base+1 FROM taival_trades WHERE trade=NEW.trade;
  SELECT CASE WHEN changes()<>2 THEN RAISE(ABORT,'missing receipt') END;
  UPDATE taival_trades SET outcome='committed', ciphertext=NULL WHERE trade=NEW.trade;
  SELECT CASE WHEN changes()<>2 THEN RAISE(ABORT,'missing decision') END;
END;
