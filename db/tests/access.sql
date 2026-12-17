-- access.sql
-- Evidence for criterion 3: each role can do its job and is denied everything else.
-- Runs as postgres, switching into each group role with SET ROLE. Everything is rolled
-- back at the end.
--
--   docker exec -i midas-db psql -U postgres -d midas -f /tests/access.sql

\set ON_ERROR_STOP on
\set QUIET on
BEGIN;

CREATE FUNCTION pg_temp.allowed(p_label text, p_sql text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE v_rows bigint;
BEGIN
  EXECUTE p_sql;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RAISE NOTICE 'PASS  [%] allowed: %  (% rows)', current_user, p_label, v_rows;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'FAIL  [%] should be allowed: %  ->  [%] %', current_user, p_label, SQLSTATE, SQLERRM;
END;
$$;

CREATE FUNCTION pg_temp.denied(p_label text, p_sql text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RAISE NOTICE 'FAIL  [%] should be denied: %', current_user, p_label;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'PASS  [%] denied:  %  ->  [%] %', current_user, p_label, SQLSTATE, SQLERRM;
END;
$$;

-- Row-level security check: a query that must return exactly the expected number of rows.
CREATE FUNCTION pg_temp.sees(p_label text, p_sql text, p_expected bigint) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE v_count bigint;
BEGIN
  EXECUTE p_sql INTO v_count;
  IF v_count = p_expected THEN
    RAISE NOTICE 'PASS  [%] %  (% rows)', current_user, p_label, v_count;
  ELSE
    RAISE NOTICE 'FAIL  [%] %  (expected %, got %)', current_user, p_label, p_expected, v_count;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION pg_temp.allowed(text, text), pg_temp.denied(text, text),
                          pg_temp.sees(text, text, bigint)
  TO midas_customer, midas_cashier, midas_admin, midas_auditor;

-- Look up the people and wallets used below, while still postgres.
SELECT set_config('test.andrea',   (SELECT id::text FROM users WHERE email = 'andrea@midas.test'), true);
SELECT set_config('test.carla',    (SELECT id::text FROM users WHERE email = 'carla@midas.test'),  true);
SELECT set_config('test.admin',    (SELECT id::text FROM users WHERE email = 'admin@midas.test'),  true);
SELECT set_config('test.andrea_main', (SELECT w.id::text FROM wallets w JOIN users u ON u.id = w.user_id
                                        WHERE u.email = 'andrea@midas.test' AND w.name = 'Main Wallet'), true);
SELECT set_config('test.juan_main',   (SELECT w.id::text FROM wallets w JOIN users u ON u.id = w.user_id
                                        WHERE u.email = 'juan@midas.test' AND w.name = 'Main Wallet'), true);
SELECT set_config('test.andrea_wallets', (SELECT count(*)::text FROM wallets w JOIN users u ON u.id = w.user_id
                                           WHERE u.email = 'andrea@midas.test'), true);

\echo
\echo '== midas_customer (logged in as Andrea) =='
SELECT set_config('app.user_id', current_setting('test.andrea'), true);
SET LOCAL ROLE midas_customer;
SELECT pg_temp.sees('RLS: sees only her own wallets', 'SELECT count(*) FROM wallets',
                    current_setting('test.andrea_wallets')::bigint);
SELECT pg_temp.sees('RLS: sees only her own user row', 'SELECT count(*) FROM users', 1);
SELECT pg_temp.sees('RLS: Juan''s wallet is invisible',
                    format('SELECT count(*) FROM wallets WHERE id = %s', current_setting('test.juan_main')), 0);
SELECT pg_temp.allowed('read own balances', 'SELECT * FROM wallet_balances');
SELECT pg_temp.allowed('send money with transfer()',
  format('SELECT transfer(%s, %s, 5000, %L)', current_setting('test.andrea_main'),
         current_setting('test.juan_main'), 'access-test-transfer-1'));
-- Fires the double-entry check now, as the customer, instead of at COMMIT.
SELECT pg_temp.allowed('transfer commits (balance check sees both sides under RLS)',
  'SET CONSTRAINTS ALL IMMEDIATE');
SELECT pg_temp.denied('read password hashes', 'SELECT password_hash FROM users');
SELECT pg_temp.denied('edit a balance directly', 'UPDATE wallets SET status = ''frozen''');
SELECT pg_temp.denied('insert ledger entries directly',
  format('INSERT INTO ledger_entries (transaction_id, wallet_id, amount) VALUES (1, %s, 100000)',
         current_setting('test.andrea_main')));
SELECT pg_temp.denied('cash in (cashier only)',
  format('SELECT cash_in(%s, 100000, %L)', current_setting('test.andrea_main'), 'access-test-cashin-1'));
SELECT pg_temp.denied('reverse a transaction (admin only)', 'SELECT reverse_transaction(1, ''access-test-rev-1'', ''x'')');
RESET ROLE;

\echo
\echo '== midas_cashier (logged in as Carla) =='
SELECT set_config('app.user_id', current_setting('test.carla'), true);
SET LOCAL ROLE midas_cashier;
SELECT pg_temp.allowed('look up customers', 'SELECT id, email, full_name FROM users LIMIT 5');
SELECT pg_temp.allowed('read balances', 'SELECT * FROM wallet_balances LIMIT 5');
SELECT pg_temp.allowed('cash in PHP 1,000',
  format('SELECT cash_in(%s, 100000, %L)', current_setting('test.andrea_main'), 'access-test-cashin-2'));
SELECT pg_temp.denied('read password hashes', 'SELECT password_hash FROM users');
SELECT pg_temp.denied('send money as a customer',
  format('SELECT transfer(%s, %s, 100, %L)', current_setting('test.andrea_main'),
         current_setting('test.juan_main'), 'access-test-transfer-2'));
SELECT pg_temp.denied('change a user''s status', 'UPDATE users SET status = ''locked''');
RESET ROLE;

\echo
\echo '== midas_admin (logged in as System Admin) =='
SELECT set_config('app.user_id', current_setting('test.admin'), true);
SET LOCAL ROLE midas_admin;
SELECT pg_temp.allowed('read all transactions', 'SELECT count(*) FROM transactions');
SELECT pg_temp.allowed('lock a customer account',
  format('UPDATE users SET status = ''locked'' WHERE id = %s', current_setting('test.andrea')));
SELECT pg_temp.allowed('reverse a transaction',
  'SELECT reverse_transaction((SELECT min(id) FROM transactions WHERE kind = ''transfer''), ''access-test-rev-2'', ''Access test'')');
SELECT pg_temp.denied('read password hashes', 'SELECT password_hash FROM users');
SELECT pg_temp.denied('edit the ledger', 'UPDATE ledger_entries SET amount = 1');
SELECT pg_temp.denied('make someone an admin', 'UPDATE users SET role = ''admin''');
RESET ROLE;

\echo
\echo '== midas_auditor =='
SELECT set_config('app.user_id', '', true);
SET LOCAL ROLE midas_auditor;
SELECT pg_temp.allowed('read the ledger', 'SELECT count(*) FROM ledger_entries');
SELECT pg_temp.allowed('read transactions', 'SELECT count(*) FROM transactions');
SELECT pg_temp.denied('read users', 'SELECT email FROM users');
SELECT pg_temp.denied('move money', 'SELECT cash_in(1, 100, ''access-test-cashin-3'')');
SELECT pg_temp.denied('change anything', 'UPDATE transactions SET note = ''x''');
RESET ROLE;

\echo
ROLLBACK;
\echo 'All test changes rolled back.'
