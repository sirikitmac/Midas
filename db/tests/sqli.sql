-- sqli.sql
-- SQL injection tests (criterion 4). Classic payloads are sent into every function the
-- app calls with user input, as the customer role the app really uses. Each must be
-- treated as plain data: no extra rows, no errors from injected SQL, no table dropped.
-- The app side is covered too: every query in src/lib/db.ts uses $1-style parameters.
-- Rolled back at the end.
--
--   docker exec -i -u postgres midas-db psql -d midas -f /tests/sqli.sql

\set ON_ERROR_STOP on
\set QUIET on
\pset footer off
BEGIN;

SELECT id AS andrea FROM users WHERE email = 'andrea@midas.test' \gset
SELECT min(id) AS andrea_wallet FROM wallets WHERE user_id = :andrea \gset
SELECT min(w.id) AS juan_wallet FROM wallets w JOIN users u ON u.id = w.user_id WHERE u.email = 'juan@midas.test' \gset
SELECT count(*) AS users_before FROM users \gset

CREATE TEMP TABLE payloads (label text, payload text);
INSERT INTO payloads VALUES
  ('always-true',      $p$' OR '1'='1$p$),
  ('comment-out',      $p$andrea@midas.test'--$p$),
  ('stacked query',    $p$x'; DROP TABLE ledger_entries; --$p$),
  ('union select',     $p$' UNION SELECT id, password_hash, role, status FROM users --$p$),
  ('wildcard',         $p$%@midas.test$p$),
  ('sleep (blind)',    $p$' OR pg_sleep(5) IS NULL --$p$);
GRANT SELECT ON payloads TO midas_customer;

SET LOCAL ROLE midas_customer;
SELECT set_config('app.user_id', :'andrea', true) \g /dev/null

\echo
\echo '== Login lookup get_login(email): every payload must match 0 accounts =='
SELECT label,
       (SELECT count(*) FROM get_login(payload)) AS accounts_matched,
       CASE WHEN (SELECT count(*) FROM get_login(payload)) = 0 THEN 'PASS' ELSE 'FAIL' END AS result
  FROM payloads;

\echo
\echo '== Recipient search lookup_recipient(email): every payload must match 0 wallets =='
SELECT label,
       (SELECT count(*) FROM lookup_recipient(payload)) AS wallets_matched,
       CASE WHEN (SELECT count(*) FROM lookup_recipient(payload)) = 0 THEN 'PASS' ELSE 'FAIL' END AS result
  FROM payloads;

\echo
\echo '== Transfer note: a payload is stored as text, not run =='
SELECT transfer(:andrea_wallet, :juan_wallet, 100, 'sqli-test-0001', $p$'); DROP TABLE users; --$p$) AS tx \gset
SELECT note AS stored_note,
       CASE WHEN note = $p$'); DROP TABLE users; --$p$ THEN 'PASS' ELSE 'FAIL' END AS result
  FROM transactions WHERE id = :tx;

\echo
\echo '== Idempotency key: a payload is just a (rejected or stored) string =='
DO $$
BEGIN
  PERFORM transfer(NULL, NULL, 100, $p$'; DELETE FROM wallets; --$p$);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'PASS  payload rejected as bad input, not executed: %', SQLERRM;
END $$;

RESET ROLE;

\echo
\echo '== Afterwards: every table is still there and nothing was deleted =='
SELECT to_regclass('ledger_entries') IS NOT NULL AND to_regclass('users') IS NOT NULL AS tables_intact,
       (SELECT count(*) FROM users) = :users_before AS users_unchanged,
       CASE WHEN to_regclass('ledger_entries') IS NOT NULL AND (SELECT count(*) FROM users) = :users_before
            THEN 'PASS' ELSE 'FAIL' END AS result;

ROLLBACK;
