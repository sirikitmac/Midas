-- Prints the applied migrations as one comma-separated line (used by run-evidence.ps1).
-- Before 006 created schema_migrations, 001-004 ran automatically on first start.
\set QUIET on
\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned
SELECT to_regclass('schema_migrations') IS NOT NULL AS has_table \gset
\if :has_table
SELECT string_agg(name, ',' ORDER BY name) FROM schema_migrations;
\else
SELECT '001_extensions,002_schema,003_roles,004_login_users';
\endif
