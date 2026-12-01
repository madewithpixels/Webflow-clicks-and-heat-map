CREATE TABLE totals (
  day TEXT NOT NULL,
  site TEXT NOT NULL,
  page TEXT NOT NULL,
  bp TEXT NOT NULL,
  kind TEXT NOT NULL,
  label TEXT NOT NULL,
  cell INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (site, page, bp, day, kind, label, cell)
) WITHOUT ROWID;

CREATE TABLE batch_receipts (
  site TEXT NOT NULL,
  batch TEXT NOT NULL,
  write_key TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  PRIMARY KEY (site, batch)
) WITHOUT ROWID;

CREATE INDEX batch_receipts_received_at ON batch_receipts (received_at);
