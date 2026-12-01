CREATE TABLE reader_devices (
  device_hash TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  origin TEXT NOT NULL,
  pin_tag TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL
) WITHOUT ROWID;

CREATE INDEX reader_devices_expiry ON reader_devices (expires_at);
