-- The cloud recording a library video was copied from.
ALTER TABLE recording ADD COLUMN rtk_id TEXT;
CREATE UNIQUE INDEX recording_rtk ON recording(rtk_id) WHERE rtk_id IS NOT NULL;
