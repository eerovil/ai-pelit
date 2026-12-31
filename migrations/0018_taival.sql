CREATE TABLE taival (
  profile TEXT PRIMARY KEY,
  verifier TEXT NOT NULL,
  build TEXT NOT NULL,
  revision INTEGER NOT NULL,
  stamp TEXT NOT NULL,
  ciphertext TEXT NOT NULL
);
CREATE TABLE taival_receipts (
  profile TEXT NOT NULL,
  stamp TEXT NOT NULL,
  digest TEXT NOT NULL,
  revision INTEGER NOT NULL,
  PRIMARY KEY(profile, stamp)
);
