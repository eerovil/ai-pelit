-- Optional activity for one local round. A shelf can wait for one friend's round at a time.
ALTER TABLE presence ADD COLUMN solo TEXT;
ALTER TABLE presence ADD COLUMN wanted TEXT;
ALTER TABLE presence ADD COLUMN wanted_at TEXT;
ALTER TABLE presence ADD COLUMN ticket TEXT;
ALTER TABLE presence ADD COLUMN revision INTEGER;
ALTER TABLE presence ADD COLUMN publisher TEXT;
ALTER TABLE presence ADD COLUMN seq INTEGER;
ALTER TABLE presence ADD COLUMN phase TEXT;
ALTER TABLE invites ADD COLUMN instance TEXT;
