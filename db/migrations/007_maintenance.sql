-- 007_maintenance.sql
-- Scheduled maintenance and integrity checks (criterion 2), run by pg_cron inside the
-- database, so nothing depends on someone remembering to do it. Times are Asia/Manila
-- (cron.timezone), all outside the hours people use the app.
--
-- See what ran and whether it worked:
--   SELECT * FROM maintenance_status;

BEGIN;

-- ---------------------------------------------------------------------------
-- Autovacuum tuning for the busiest tables
-- ---------------------------------------------------------------------------
-- ledger_entries and audit_log only ever get INSERTs. By default autovacuum waits until
-- 20% of a table is new before it vacuums for inserts, and 10% before it refreshes
-- statistics. At 1M rows that is 200,000 / 100,000 rows of drift, so the planner works
-- from stale numbers. Lowering both keeps statistics and the visibility map current,
-- which is what makes index-only scans on the ledger work (see 009_indexes.sql).
ALTER TABLE ledger_entries SET (autovacuum_vacuum_insert_scale_factor = 0.02,
                                autovacuum_analyze_scale_factor       = 0.02);
ALTER TABLE audit_log      SET (autovacuum_vacuum_insert_scale_factor = 0.05,
                                autovacuum_analyze_scale_factor       = 0.05);
-- transactions gets an UPDATE when a transfer is reversed; same idea.
ALTER TABLE transactions   SET (autovacuum_analyze_scale_factor = 0.02);

-- ---------------------------------------------------------------------------
-- Nightly ledger integrity check, stored so the admin dashboard can show it
-- ---------------------------------------------------------------------------
SET ROLE midas_owner;

CREATE TABLE integrity_checks (
  id                      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  checked_at              timestamptz NOT NULL DEFAULT now(),
  unbalanced_transactions bigint NOT NULL,
  negative_customer_wallets bigint NOT NULL,
  ledger_total            bigint NOT NULL,   -- must always be 0: money is only moved, never created
  ok                      boolean NOT NULL
);

CREATE FUNCTION record_integrity_check() RETURNS integrity_checks
LANGUAGE sql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH unbalanced AS (
    SELECT count(*) AS n FROM (SELECT transaction_id FROM ledger_entries
                                GROUP BY transaction_id HAVING sum(amount) <> 0) t
  ), negative AS (
    SELECT count(*) AS n FROM wallet_balances WHERE wallet_type <> 'system' AND balance < 0
  ), total AS (
    SELECT COALESCE(sum(amount), 0)::bigint AS n FROM ledger_entries
  )
  INSERT INTO integrity_checks (unbalanced_transactions, negative_customer_wallets, ledger_total, ok)
  SELECT u.n, ng.n, t.n, (u.n = 0 AND ng.n = 0 AND t.n = 0)
    FROM unbalanced u, negative ng, total t
  RETURNING *
$$;

RESET ROLE;

REVOKE ALL ON integrity_checks FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION record_integrity_check() FROM PUBLIC;
GRANT SELECT ON integrity_checks TO midas_admin, midas_auditor;
GRANT EXECUTE ON FUNCTION record_integrity_check() TO midas_admin;

-- ---------------------------------------------------------------------------
-- The schedule
-- ---------------------------------------------------------------------------
-- 02:30 nightly: VACUUM (ANALYZE) the big tables, on top of autovacuum. Clears dead rows
-- left by reversals and locked-account updates, and refreshes planner statistics.
SELECT cron.schedule('midas-nightly-vacuum', '30 2 * * *',
  'VACUUM (ANALYZE) ledger_entries, transactions, wallets, users, audit_log');
-- 03:00 nightly: ledger integrity check.
SELECT cron.schedule('midas-nightly-integrity', '0 3 * * *', 'SELECT record_integrity_check()');
-- 03:30 Sundays: keep two weeks of pg_cron's own run history.
SELECT cron.schedule('midas-weekly-cron-cleanup', '30 3 * * 0',
  $$DELETE FROM cron.job_run_details WHERE end_time < now() - interval '14 days'$$);

-- One view for the healthcheck and the defense: every job, its schedule, last run.
CREATE VIEW maintenance_status AS
SELECT j.jobname,
       j.schedule,
       j.command,
       r.status       AS last_status,
       r.start_time   AS last_run,
       r.return_message
  FROM cron.job j
  LEFT JOIN LATERAL (SELECT status, start_time, return_message
                       FROM cron.job_run_details d
                      WHERE d.jobid = j.jobid
                      ORDER BY start_time DESC LIMIT 1) r ON true
 ORDER BY j.jobname;
REVOKE ALL ON maintenance_status FROM PUBLIC;

INSERT INTO schema_migrations (name) VALUES ('007_maintenance');

COMMIT;
