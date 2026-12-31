-- Duroos: free public lessons, on their own or in a series. Class recordings stay as they were.
CREATE TABLE series (
  id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', cover_key TEXT, sort INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
ALTER TABLE recording ADD COLUMN section TEXT NOT NULL DEFAULT 'class' CHECK (section IN ('class','duroos'));
ALTER TABLE recording ADD COLUMN series_id TEXT REFERENCES series(id) ON DELETE SET NULL;
ALTER TABLE recording ADD COLUMN episode INTEGER;
ALTER TABLE recording ADD COLUMN speaker TEXT NOT NULL DEFAULT '';
CREATE INDEX recording_series ON recording(series_id, episode);
