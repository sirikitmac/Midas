-- constraints.sql
-- Evidence for criterion 1: the database itself rejects invalid data.
-- Every test prints PASS or FAIL. Everything runs inside a transaction that is rolled
-- back at the end, so the database is left unchanged.
--
--   docker exec -i midas-db psql -U postgres -d midas -f /tests/constraints.sql

\set ON_ERROR_STOP on
\set QUIET on
BEGIN;

-- Runs p_sql and expects it to fail. Deferred checks are made immediate so they fire
-- inside the test instead of at COMMIT.
CREATE FUNCTION pg_temp.expect_error(p_label text, p_sql text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  SET CONSTRAINTS ALL IMMEDIATE;
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'PASS  %  ->  rejected [%] %', p_label, SQLSTATE, SQLERRM;
    RETURN;
  END;
  RAISE NOTICE 'FAIL  %  ->  was accepted', p_label;
END;
$$;

CREATE FUNCTION pg_temp.expect_ok(p_label text, p_sql text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  SET CONSTRAINTS ALL IMMEDIATE;
  EXECUTE p_sql;
  RAISE NOTICE 'PASS  %  ->  accepted', p_label;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'FAIL  %  ->  rejected [%] %', p_label, SQLSTATE, SQLERRM;
END;
$$;

\echo
\echo '== Keys and constraints =='
SELECT pg_temp.expect_error('Foreign key: ledger entry for a wallet that does not exist',
  $$INSERT INTO ledger_entries (transaction_id, wallet_id, amount)
    VALUES ((SELECT min(id) FROM transactions), 999999999, 100)$$);

SELECT pg_temp.expect_error('CHECK: ledger amount of zero',
  $$INSERT INTO ledger_entries (transaction_id, wallet_id, amount)
    VALUES ((SELECT min(id) FROM transactions), (SELECT min(id) FROM wallets), 0)$$);

SELECT pg_temp.expect_error('CHECK: badly formatted email',
  $$INSERT INTO users (email, full_name, password_hash)
    VALUES ('not-an-email', 'Test User', crypt('x', gen_salt('bf', 4)))$$);

SELECT pg_temp.expect_error('CHECK: plain-text password instead of a bcrypt hash',
  $$INSERT INTO users (email, full_name, password_hash)
    VALUES ('plain@midas.test', 'Test User', 'password123')$$);

SELECT pg_temp.expect_error('UNIQUE: same email with different letter case',
  $$INSERT INTO users (email, full_name, password_hash)
    VALUES ('ANDREA@MIDAS.TEST', 'Copy Cat', crypt('x', gen_salt('bf', 4)))$$);

SELECT pg_temp.expect_error('CHECK: unknown wallet type',
  $$INSERT INTO wallets (user_id, name, wallet_type)
    VALUES ((SELECT id FROM users WHERE email = 'andrea@midas.test'), 'Crypto', 'bitcoin')$$);

\echo
\echo '== Double-entry ledger =='
SELECT pg_temp.expect_error('Unbalanced transaction: money created from nothing (+500 only)',
  $$WITH t AS (
      INSERT INTO transactions (kind, created_by, idempotency_key)
      VALUES ('transfer', (SELECT id FROM users WHERE email = 'andrea@midas.test'), 'test-unbalanced-1')
      RETURNING id)
    INSERT INTO ledger_entries (transaction_id, wallet_id, amount)
    SELECT t.id, (SELECT min(id) FROM wallets WHERE wallet_type <> 'system'), 50000 FROM t$$);

SELECT pg_temp.expect_error('Append-only: UPDATE a posted ledger entry',
  $$UPDATE ledger_entries SET amount = amount * 10 WHERE id = (SELECT min(id) FROM ledger_entries)$$);

SELECT pg_temp.expect_error('Append-only: DELETE a posted ledger entry',
  $$DELETE FROM ledger_entries WHERE id = (SELECT min(id) FROM ledger_entries)$$);

\echo
\echo '== transfer() business rules (as Andrea) =='
SELECT set_config('app.user_id', (SELECT id::text FROM users WHERE email = 'andrea@midas.test'), true);

SELECT pg_temp.expect_error('Send more than the balance',
  $$SELECT transfer((SELECT id FROM wallets WHERE user_id = app_user_id() AND name = 'Main Wallet'),
                    (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id
                      WHERE u.email = 'juan@midas.test' AND w.name = 'Main Wallet'),
                    999999999999, 'test-too-much-1')$$);

SELECT pg_temp.expect_error('Send to the same wallet',
  $$SELECT transfer((SELECT id FROM wallets WHERE user_id = app_user_id() AND name = 'Main Wallet'),
                    (SELECT id FROM wallets WHERE user_id = app_user_id() AND name = 'Main Wallet'),
                    100, 'test-same-wallet-1')$$);

SELECT pg_temp.expect_error('Send from someone else''s wallet',
  $$SELECT transfer((SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id
                      WHERE u.email = 'juan@midas.test' AND w.name = 'Main Wallet'),
                    (SELECT id FROM wallets WHERE user_id = app_user_id() AND name = 'Main Wallet'),
                    100, 'test-not-mine-1')$$);

SELECT pg_temp.expect_error('Negative amount',
  $$SELECT transfer((SELECT id FROM wallets WHERE user_id = app_user_id() AND name = 'Main Wallet'),
                    (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id
                      WHERE u.email = 'juan@midas.test' AND w.name = 'Main Wallet'),
                    -500, 'test-negative-1')$$);

SELECT pg_temp.expect_ok('Valid transfer of PHP 150.00 to Juan',
  $$SELECT transfer((SELECT id FROM wallets WHERE user_id = app_user_id() AND name = 'Main Wallet'),
                    (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id
                      WHERE u.email = 'juan@midas.test' AND w.name = 'Main Wallet'),
                    15000, 'test-valid-1')$$);

-- Idempotency: the same request key sent again must not post a second transaction.
DO $$
DECLARE
  v_first bigint;
  v_again bigint;
  v_from bigint := (SELECT id FROM wallets WHERE user_id = app_user_id() AND name = 'Main Wallet');
  v_to   bigint := (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id
                     WHERE u.email = 'juan@midas.test' AND w.name = 'Main Wallet');
BEGIN
  v_first := transfer(v_from, v_to, 2000, 'test-double-click-1');
  v_again := transfer(v_from, v_to, 2000, 'test-double-click-1');
  IF v_first = v_again
     AND (SELECT count(*) FROM transactions WHERE idempotency_key = 'test-double-click-1') = 1 THEN
    RAISE NOTICE 'PASS  Double-click: same key twice posts once (transaction %)', v_first;
  ELSE
    RAISE NOTICE 'FAIL  Double-click posted twice (% and %)', v_first, v_again;
  END IF;
END $$;

\echo
ROLLBACK;
\echo 'All test changes rolled back.'
