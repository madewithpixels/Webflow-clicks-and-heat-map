-- Read-only. Never passes identifiers, labels or credentials out of the database.
-- The timestamp is evaluated once for this statement. 90/180/365 days are examples, not policy.
WITH clock AS (
  SELECT unixepoch('now') * 1000 AS now_ms, date('now') AS today
)
SELECT 'batch receipts' AS table_name, 'existing 9-day expiry' AS cutoff,
  (SELECT COUNT(*) FROM batch_receipts) AS total_rows,
  (SELECT COUNT(*) FROM batch_receipts WHERE received_at <= now_ms - 9 * 86400000) AS eligible_rows
FROM clock
UNION ALL
SELECT 'reader devices', 'existing per-device expiry',
  (SELECT COUNT(*) FROM reader_devices),
  (SELECT COUNT(*) FROM reader_devices WHERE expires_at <= now_ms)
FROM clock
UNION ALL
SELECT 'daily totals', '90-day option',
  (SELECT COUNT(*) FROM totals),
  (SELECT COUNT(*) FROM totals WHERE day < date(today, '-90 days'))
FROM clock
UNION ALL
SELECT 'daily totals', '180-day option',
  (SELECT COUNT(*) FROM totals),
  (SELECT COUNT(*) FROM totals WHERE day < date(today, '-180 days'))
FROM clock
UNION ALL
SELECT 'daily totals', '365-day option',
  (SELECT COUNT(*) FROM totals),
  (SELECT COUNT(*) FROM totals WHERE day < date(today, '-365 days'))
FROM clock;
