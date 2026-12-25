-- Optional activity for one local round. A shelf can wait for one friend's round at a time.
ALTER TABLE presence ADD COLUMN solo TEXT;
ALTER TABLE presence ADD COLUMN wanted TEXT;
ALTER TABLE presence ADD COLUMN wanted_at TEXT;
ALTER TABLE presence ADD COLUMN ticket TEXT;
