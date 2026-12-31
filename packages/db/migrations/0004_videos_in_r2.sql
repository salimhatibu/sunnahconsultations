-- Recordings are files in the private bucket, not Cloudflare Stream videos.
ALTER TABLE recording RENAME COLUMN stream_uid TO video_key;
ALTER TABLE recording RENAME COLUMN stream_status TO video_status;
