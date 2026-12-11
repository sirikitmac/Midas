-- 001_extensions.sql
-- Extensions Midas uses. Runs automatically the first time the container starts.
--   pgcrypto            bcrypt password hashes, column encryption, SHA-256 for the audit chain
--   pg_stat_statements  query statistics for tuning (criterion 8)
--   pgaudit             audit logging (criterion 7); also needs shared_preload_libraries
--   pg_cron             scheduled jobs (criteria 2 and 9)
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
CREATE EXTENSION IF NOT EXISTS pgaudit;
CREATE EXTENSION IF NOT EXISTS pg_cron;
