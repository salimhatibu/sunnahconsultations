-- Archived items are drafts put away for good. They leave the site but orders and links to them still make sense.
ALTER TABLE book ADD COLUMN archived_at TEXT;
ALTER TABLE recording ADD COLUMN archived_at TEXT;
