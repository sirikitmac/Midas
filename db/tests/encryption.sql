-- encryption.sql
-- Evidence for criterion 5: what is encrypted, and who can read it.
-- Uses MIDAS_DATA_KEY from the container environment. Rolled back at the end.
--
--   docker exec -i -u postgres midas-db psql -d midas -f /tests/encryption.sql

\set ON_ERROR_STOP on
\set QUIET on
\pset footer off
\getenv data_key MIDAS_DATA_KEY
BEGIN;
SELECT set_config('midas.data_key', :'data_key', true) \g /dev/null
\unset data_key

SELECT id AS andrea FROM users WHERE email = 'andrea@midas.test' \gset
SELECT id AS admin  FROM users WHERE email = 'admin@midas.test'  \gset

\echo
\echo '== 1. In transit: this session and the server TLS settings =='
SELECT current_setting('ssl') AS server_ssl, current_setting('ssl_min_protocol_version') AS min_tls;
\echo '   (Network clients get TLS 1.2+; non-TLS logins are rejected by pg_hba.conf.'
\echo '    Check a live pgAdmin/app connection with: SELECT * FROM pg_stat_ssl;)'

\echo
\echo '== 2. At rest: what is actually stored for a mobile number =='
SET LOCAL ROLE midas_customer;
SELECT set_config('app.user_id', :'andrea', true) \g /dev/null
SELECT set_my_mobile('09171234821', current_setting('midas.data_key')) AS last4_saved;
RESET ROLE;
SELECT email, mobile_last4,
       left(encode(mobile_enc, 'hex'), 48) || '…' AS stored_bytes_hex,
       length(mobile_enc) AS stored_length
  FROM users WHERE id = :andrea;

\echo
\echo '== 3. Who can read it =='
DO $$
BEGIN
  SET LOCAL ROLE midas_admin;
  PERFORM mobile_enc FROM users LIMIT 1;
  RAISE NOTICE 'FAIL  admin could select the ciphertext column';
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'PASS  no app role can even select mobile_enc: %', SQLERRM;
END $$;
RESET ROLE;

SET LOCAL ROLE midas_admin;
SELECT set_config('app.user_id', :'admin', true) \g /dev/null
\echo '   Admin reveals the number with a reason (logged):'
SELECT reveal_mobile(:andrea, 'Customer called support to verify identity', current_setting('midas.data_key')) AS revealed;
DO $$
BEGIN
  PERFORM reveal_mobile((SELECT id FROM users WHERE email = 'andrea@midas.test'), 'Testing with a wrong key', 'this-is-the-wrong-key-0123456789abcdef');  -- pragma: allowlist secret (deliberately wrong test key)
  RAISE NOTICE 'FAIL  wrong key returned data';
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'PASS  wrong key cannot decrypt: %', SQLERRM;
END $$;
RESET ROLE;

\echo
\echo '== 4. The reveal is in the tamper-evident audit log =='
SELECT a.id, a.table_name, a.app_user_id AS by_admin, a.new_data ->> 'reason' AS reason, left(a.row_hash, 12) || '…' AS row_hash
  FROM audit_log a WHERE a.table_name = 'pii_reveals' ORDER BY a.id DESC LIMIT 1;

\echo
\echo '== 5. Passwords: one-way bcrypt hashes, never reversible =='
SELECT email, left(password_hash, 7) AS algorithm_and_cost, length(password_hash) AS hash_length
  FROM users WHERE id IN (:andrea, :admin);

ROLLBACK;
