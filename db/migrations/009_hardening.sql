-- 009_hardening.sql
-- Fixes found by the hardening scan (db/tests/hardening.sql, criterion 4).
--
-- Finding 3.2: the pg_stat_statements extension grants SELECT on its views to PUBLIC.
-- Anyone who can connect could read the (normalised) SQL that other users run, which
-- maps out the schema and the app's queries for an attacker. Only the admin and the
-- auditor need it, for tuning and reviews.
BEGIN;
REVOKE SELECT ON pg_stat_statements, pg_stat_statements_info FROM PUBLIC;
GRANT SELECT ON pg_stat_statements, pg_stat_statements_info TO midas_admin, midas_auditor;
INSERT INTO schema_migrations (name) VALUES ('009_hardening');
COMMIT;
