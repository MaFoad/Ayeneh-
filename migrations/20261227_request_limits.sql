-- Additive D1 migration: per-client authentication request limits.
-- Raw IP addresses are not stored; the Worker stores a SHA-256-derived bucket key.
CREATE TABLE IF NOT EXISTS request_limits (
  bucket_key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0
);
