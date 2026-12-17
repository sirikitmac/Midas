-- 010_indexes.sql
-- Indexes chosen from measurements (criterion 8). db/tests/perf.sql shows each query's
-- plan and time without and with them.
--
-- CONCURRENTLY builds an index without blocking writes, so the app keeps running while
-- it's created. It can't run inside a transaction, so this file has no BEGIN/COMMIT.

-- Q1 wallet history ("last 20 movements of this wallet, newest first") and
-- Q2 balances ("sum of this wallet's entries").
-- Leading wallet_id finds one wallet's ~100 rows among 1M; created_at DESC returns them
-- already sorted, so LIMIT 20 stops after 20; INCLUDE (amount, transaction_id) lets the
-- balance sum and the history read the index alone (index-only scan), never the table.
CREATE INDEX CONCURRENTLY IF NOT EXISTS ledger_entries_wallet_created_idx
  ON ledger_entries (wallet_id, created_at DESC) INCLUDE (amount, transaction_id);

-- Q3 admin daily volume ("transactions per day and type, last 30 days").
-- A range on created_at reads only the last month; INCLUDE (kind) avoids the table.
CREATE INDEX CONCURRENTLY IF NOT EXISTS transactions_created_idx
  ON transactions (created_at) INCLUDE (kind);

-- Row-level security for customers looks up "my wallets" on every query
-- (wallets.user_id). The unique (user_id, name) index already serves that; no new index.

-- Q3 still reads ~16% of the table for a 30-day window, so an index alone helps little
-- (measured: about 2x). Reports don't need to-the-second numbers, so the dashboard reads
-- a small summary table instead, refreshed by pg_cron every 15 minutes. CONCURRENTLY
-- refreshes it without blocking readers (needs the unique index).
CREATE MATERIALIZED VIEW daily_transaction_volume AS
SELECT date_trunc('day', t.created_at)::date AS day,
       t.kind,
       count(*)                               AS transactions,
       COALESCE(sum(m.moved), 0)::bigint      AS amount_moved   -- centavos
  FROM transactions t
  LEFT JOIN (SELECT transaction_id, sum(amount) FILTER (WHERE amount > 0) AS moved
               FROM ledger_entries GROUP BY transaction_id) m ON m.transaction_id = t.id
 GROUP BY 1, 2;
ALTER MATERIALIZED VIEW daily_transaction_volume OWNER TO midas_owner;
CREATE UNIQUE INDEX daily_transaction_volume_key ON daily_transaction_volume (day, kind);
REVOKE ALL ON daily_transaction_volume FROM PUBLIC;
GRANT SELECT ON daily_transaction_volume TO midas_admin, midas_auditor;
SELECT cron.schedule('midas-refresh-daily-volume', '*/15 * * * *',
  'REFRESH MATERIALIZED VIEW CONCURRENTLY daily_transaction_volume');

ANALYZE ledger_entries;
ANALYZE transactions;

INSERT INTO schema_migrations (name) VALUES ('010_indexes') ON CONFLICT DO NOTHING;
