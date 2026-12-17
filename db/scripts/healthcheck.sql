-- healthcheck.sql
-- Quick health report for the Midas server (criterion 2 "healthcheck routine").
--   docker exec -i midas-db psql -U postgres -d midas -f /scripts/healthcheck.sql
\pset footer off

\echo '== Server =='
SELECT version() AS postgres_version,
       pg_postmaster_start_time() AS started_at,
       now() - pg_postmaster_start_time() AS uptime;

\echo '== TLS and checksums =='
SELECT current_setting('ssl') AS ssl_enabled,
       current_setting('ssl_min_protocol_version') AS min_tls,
       current_setting('data_checksums') AS data_checksums;

\echo '== Connections (limit: max_connections) =='
SELECT count(*) AS total,
       count(*) FILTER (WHERE state = 'active') AS active,
       count(*) FILTER (WHERE state = 'idle in transaction') AS idle_in_transaction,
       current_setting('max_connections')::int AS max_connections
  FROM pg_stat_activity WHERE backend_type = 'client backend';

\echo '== Connections without TLS (should be 0 rows except local socket) =='
SELECT a.usename, a.client_addr, s.ssl
  FROM pg_stat_activity a JOIN pg_stat_ssl s USING (pid)
 WHERE a.client_addr IS NOT NULL AND NOT s.ssl;

\echo '== Size =='
SELECT pg_size_pretty(pg_database_size('midas')) AS database_size;
SELECT relname AS table_name,
       n_live_tup AS live_rows,
       n_dead_tup AS dead_rows,
       last_autovacuum, last_vacuum, last_analyze, last_autoanalyze
  FROM pg_stat_user_tables ORDER BY n_live_tup DESC;

\echo '== WAL archiving (log-based backups) =='
SELECT archived_count, last_archived_wal, last_archived_time,
       failed_count, last_failed_wal, last_failed_time
  FROM pg_stat_archiver;

\echo '== Ledger integrity: every transaction balances (expect 0) =='
SELECT count(*) AS unbalanced_transactions
  FROM (SELECT transaction_id FROM ledger_entries
         GROUP BY transaction_id HAVING sum(amount) <> 0) x;

\echo '== Locked accounts =='
SELECT count(*) FILTER (WHERE status = 'locked') AS locked_users,
       count(*) FILTER (WHERE failed_logins > 0) AS users_with_failed_logins
  FROM users;

\echo '== Scheduled jobs (pg_cron) and their last run =='
SELECT jobname, schedule, last_status, last_run FROM maintenance_status;

\echo '== Latest integrity check and audit chain check =='
SELECT checked_at, ok, unbalanced_transactions, negative_customer_wallets, ledger_total
  FROM integrity_checks ORDER BY id DESC LIMIT 1;
SELECT checked_at, ok, rows_checked, problem FROM audit_verifications ORDER BY id DESC LIMIT 1;
