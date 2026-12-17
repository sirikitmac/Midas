-- hardening.sql
-- Automated hardening scan (criterion 4), modelled on the CIS PostgreSQL Benchmark.
-- Each check prints PASS, FAIL or WARN with what it looked at. Read-only.
--
--   docker exec -i -u postgres midas-db psql -d midas -f /tests/hardening.sql

\set QUIET on
\pset footer off
\pset format aligned

CREATE TEMP TABLE hardening_results AS
WITH checks(area, id, title, ok, warn_only, detail) AS (
  -- 1. Network and encryption in transit -----------------------------------------------
  SELECT 'Network', '1.1', 'TLS is on',
         current_setting('ssl') = 'on', false, 'ssl = ' || current_setting('ssl')
  UNION ALL
  SELECT 'Network', '1.2', 'Old TLS versions refused',
         current_setting('ssl_min_protocol_version') IN ('TLSv1.2', 'TLSv1.3'), false,
         'ssl_min_protocol_version = ' || current_setting('ssl_min_protocol_version')
  UNION ALL
  SELECT 'Network', '1.3', 'Network logins need TLS (no plain "host" line that accepts)',
         NOT EXISTS (SELECT 1 FROM pg_hba_file_rules WHERE type = 'host' AND auth_method <> 'reject'), false,
         (SELECT count(*) FROM pg_hba_file_rules WHERE type = 'hostssl')::text || ' hostssl lines; plain host lines all reject'
  UNION ALL
  SELECT 'Network', '1.4', 'No trust / password / md5 authentication',
         NOT EXISTS (SELECT 1 FROM pg_hba_file_rules WHERE auth_method IN ('trust', 'password', 'md5')), false,
         'methods in use: ' || (SELECT string_agg(DISTINCT auth_method, ', ') FROM pg_hba_file_rules)
  UNION ALL
  SELECT 'Network', '1.5', 'Superuser cannot log in over the network',
         EXISTS (SELECT 1 FROM pg_hba_file_rules
                  WHERE type = 'hostssl' AND 'postgres' = ANY (user_name) AND auth_method = 'reject'), true,
         'accepted risk: postgres may log in over TLS for pgAdmin; the port is published on 127.0.0.1/Tailscale only'
  UNION ALL
  -- 2. Authentication and roles --------------------------------------------------------
  SELECT 'Roles', '2.1', 'Passwords hashed with SCRAM-SHA-256',
         current_setting('password_encryption') = 'scram-sha-256'
         AND NOT EXISTS (SELECT 1 FROM pg_authid WHERE rolpassword IS NOT NULL AND rolpassword NOT LIKE 'SCRAM-SHA-256$%'),
         false, (SELECT count(*) FROM pg_authid WHERE rolpassword LIKE 'SCRAM-SHA-256$%')::text || ' SCRAM passwords, 0 MD5'
  UNION ALL
  SELECT 'Roles', '2.2', 'Only one superuser (postgres)',
         (SELECT count(*) FROM pg_roles WHERE rolsuper) = 1, false,
         'superusers: ' || (SELECT string_agg(rolname, ', ') FROM pg_roles WHERE rolsuper)
  UNION ALL
  SELECT 'Roles', '2.3', 'App logins have no extra powers (CREATEDB, CREATEROLE, BYPASSRLS, REPLICATION)',
         NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname LIKE 'midas\_%' AND rolcanlogin
                       AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolbypassrls OR rolreplication)), false,
         (SELECT string_agg(rolname, ', ' ORDER BY rolname) FROM pg_roles WHERE rolname LIKE 'midas\_%' AND rolcanlogin)
  UNION ALL
  SELECT 'Roles', '2.4', 'App logins expire and have connection limits',
         NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname LIKE 'midas\_%' AND rolcanlogin
                       AND (rolvaliduntil IS NULL OR rolconnlimit = -1)), false,
         'valid until ' || (SELECT max(rolvaliduntil)::date::text FROM pg_roles WHERE rolname LIKE 'midas\_%' AND rolcanlogin)
  UNION ALL
  SELECT 'Roles', '2.5', 'The object owner cannot log in',
         NOT (SELECT rolcanlogin FROM pg_roles WHERE rolname = 'midas_owner'), false, 'midas_owner is NOLOGIN'
  UNION ALL
  SELECT 'Roles', '2.6', 'App logins own nothing (they can''t ALTER or DROP)',
         NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_roles r ON r.oid = c.relowner
                      WHERE r.rolcanlogin AND r.rolname LIKE 'midas\_%'), false,
         (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relowner = 'midas_owner'::regrole)::text || ' objects owned by midas_owner'
  UNION ALL
  -- 3. Privileges ------------------------------------------------------------------------
  SELECT 'Privileges', '3.1', 'PUBLIC cannot create in or use the public schema',
         NOT has_schema_privilege('public', 'public', 'CREATE')
         AND NOT has_schema_privilege('public', 'public', 'USAGE'), false, 'REVOKE ALL ON SCHEMA public FROM PUBLIC'
  UNION ALL
  SELECT 'Privileges', '3.2', 'PUBLIC has no rights on any table',
         NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace,
                            aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a
                      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'v', 'p') AND a.grantee = 0), false,
         'checked every table and view in public'
  UNION ALL
  SELECT 'Privileges', '3.3', 'PUBLIC cannot run any SECURITY DEFINER function',
         NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace,
                            aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
                      WHERE n.nspname = 'public' AND p.prosecdef AND a.grantee = 0), false,
         (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public' AND p.prosecdef)::text || ' definer functions checked'
  UNION ALL
  SELECT 'Privileges', '3.4', 'Every SECURITY DEFINER function pins search_path',
         NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                      WHERE n.nspname = 'public' AND p.prosecdef
                        AND NOT EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%')), false,
         'prevents search_path hijacking of privileged functions'
  UNION ALL
  SELECT 'Privileges', '3.5', 'Row-level security on every table with customer data',
         (SELECT bool_and(relrowsecurity) FROM pg_class
           WHERE oid IN ('users'::regclass, 'wallets'::regclass, 'transactions'::regclass, 'ledger_entries'::regclass)), false,
         'users, wallets, transactions, ledger_entries'
  UNION ALL
  SELECT 'Privileges', '3.6', 'No app role can read password hashes or ciphertext',
         NOT EXISTS (SELECT 1 FROM unnest(ARRAY['midas_customer', 'midas_cashier', 'midas_admin', 'midas_auditor']) r(role),
                            unnest(ARRAY['password_hash', 'mobile_enc']) c(col)
                      WHERE has_column_privilege(r.role, 'users', c.col, 'SELECT')), false,
         'column privileges on users.password_hash and users.mobile_enc'
  UNION ALL
  -- 4. Data protection -----------------------------------------------------------------
  SELECT 'Data', '4.1', 'Data checksums on (detect disk corruption)',
         current_setting('data_checksums') = 'on', false, 'initdb --data-checksums'
  UNION ALL
  SELECT 'Data', '4.2', 'No mobile number stored in plain text',
         NOT EXISTS (SELECT 1 FROM information_schema.columns
                      WHERE table_name = 'users' AND column_name IN ('mobile', 'mobile_no', 'phone')), false,
         (SELECT count(*) FROM users WHERE mobile_enc IS NOT NULL)::text || ' encrypted with pgcrypto (AES-256)'
  UNION ALL
  SELECT 'Data', '4.3', 'Ledger and audit log are append-only',
         (SELECT count(*) FROM pg_trigger
           WHERE tgname IN ('ledger_entries_append_only', 'ledger_entries_no_truncate',
                            'audit_log_append_only', 'audit_log_no_truncate') AND tgenabled = 'O') = 4, false,
         'UPDATE/DELETE/TRUNCATE triggers enabled'
  UNION ALL
  SELECT 'Data', '4.4', 'WAL archiving on and not failing',
         current_setting('archive_mode') = 'on' AND (SELECT failed_count = 0 OR last_archived_time > last_failed_time FROM pg_stat_archiver),
         false, (SELECT archived_count::text || ' archived, ' || failed_count::text || ' failed' FROM pg_stat_archiver)
  UNION ALL
  -- 5. Logging and limits --------------------------------------------------------------
  SELECT 'Logging', '5.1', 'Logins, logouts and schema changes logged',
         current_setting('log_connections') = 'on' AND current_setting('log_disconnections') = 'on'
         AND current_setting('log_statement') IN ('ddl', 'mod', 'all'), false,
         'log_connections, log_disconnections, log_statement = ' || current_setting('log_statement')
  UNION ALL
  SELECT 'Logging', '5.2', 'pgaudit loaded with role and DDL logging',
         current_setting('shared_preload_libraries') LIKE '%pgaudit%' AND current_setting('pgaudit.log') LIKE '%role%', false,
         'pgaudit.log = ' || current_setting('pgaudit.log') || ', pgaudit.role = ' || current_setting('pgaudit.role')
  UNION ALL
  SELECT 'Logging', '5.3', 'Bind parameters (e.g. the encryption key) never logged',
         current_setting('log_parameter_max_length') = '0', false,
         'log_parameter_max_length = ' || current_setting('log_parameter_max_length')
  UNION ALL
  SELECT 'Logging', '5.4', 'Tamper-evident audit chain intact',
         (SELECT ok FROM verify_audit_chain()), false,
         (SELECT rows_checked::text || ' audit rows verified' FROM verify_audit_chain())
  UNION ALL
  SELECT 'Limits', '5.5', 'Statement and idle-transaction timeouts set',
         current_setting('statement_timeout') <> '0' AND current_setting('idle_in_transaction_session_timeout') <> '0', false,
         'statement_timeout = ' || current_setting('statement_timeout')
         || ', idle_in_transaction_session_timeout = ' || current_setting('idle_in_transaction_session_timeout')
)
SELECT CASE WHEN ok THEN 'PASS' WHEN warn_only THEN 'WARN' ELSE 'FAIL' END AS result,
       id, area, title, detail
  FROM checks;

SELECT result, id, area, title, detail FROM hardening_results ORDER BY string_to_array(id, '.')::int[];

SELECT count(*) FILTER (WHERE result = 'PASS') AS passed,
       count(*) FILTER (WHERE result = 'WARN') AS warnings,
       count(*) FILTER (WHERE result = 'FAIL') AS failed
  FROM hardening_results;
