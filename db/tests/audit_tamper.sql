-- audit_tamper.sql
-- Demo for the defense (track T6): normal activity is logged in a hash chain, and three
-- tampering attempts by an insider with full database access are all caught.
-- Everything runs in one transaction that is rolled back at the end, so the real
-- database is left exactly as it was.
--
--   docker exec -i -u postgres midas-db psql -d midas -f /tests/audit_tamper.sql

\set ON_ERROR_STOP on
\set QUIET on
\pset footer off
BEGIN;

-- Demo users
SELECT id AS andrea FROM users WHERE email = 'andrea@midas.test' \gset
SELECT id AS carla  FROM users WHERE email = 'carla@midas.test'  \gset
SELECT id AS admin  FROM users WHERE email = 'admin@midas.test'  \gset
SELECT min(w.id) AS andrea_wallet FROM wallets w WHERE w.user_id = :andrea \gset
SELECT min(w.id) AS juan_wallet FROM wallets w JOIN users u ON u.id = w.user_id
 WHERE u.email = 'juan@midas.test' \gset
SELECT coalesce(max(id), 0) AS start_id FROM audit_log \gset

\echo
\echo '== 1. Normal activity, done through the app roles =='
\echo '   Andrea sends PHP 250 to Juan; cashier Carla records a PHP 1,000 cash-in; the admin locks an account.'
SET ROLE midas_customer;
SELECT set_config('app.user_id', :'andrea', true) \g /dev/null
SELECT transfer(:andrea_wallet, :juan_wallet, 25000, 'demo-tamper-transfer-1', 'Lunch') AS transfer_tx;
RESET ROLE;

SET ROLE midas_cashier;
SELECT set_config('app.user_id', :'carla', true) \g /dev/null
SELECT cash_in(:andrea_wallet, 100000, 'demo-tamper-cashin-1') AS cash_in_tx;
RESET ROLE;

SET ROLE midas_admin;
SELECT set_config('app.user_id', :'admin', true) \g /dev/null
UPDATE users SET status = 'locked' WHERE email = 'customer0001@midas.test';
RESET ROLE;

\echo
\echo '== 2. What the audit log recorded (newest hashes shortened) =='
SELECT id, action, table_name, row_id, app_user_id AS by_user,
       coalesce(new_data ->> 'amount', new_data ->> 'status', new_data ->> 'kind') AS detail,
       left(prev_hash, 10) || '…' AS prev_hash,
       left(row_hash, 10)  || '…' AS row_hash
  FROM audit_log WHERE id > :start_id ORDER BY id;

\echo
\echo '== 3. Verify the chain (expect ok = t) and take an anchor =='
SELECT * FROM verify_audit_chain();
SELECT last_id AS anchored_row, left(last_hash, 16) || '…' AS anchored_hash FROM take_audit_anchor();

-- A bit more activity after the anchor, so attack 3 has something to rewrite.
SET ROLE midas_customer;
SELECT set_config('app.user_id', :'andrea', true) \g /dev/null
SELECT transfer(:andrea_wallet, :juan_wallet, 5000, 'demo-tamper-transfer-2', 'Coffee') AS transfer_tx \g /dev/null
RESET ROLE;

-- The ledger row of Andrea's PHP 250 transfer is the target: the insider wants the log
-- to say PHP 2.50 instead.
SELECT min(id) AS target FROM audit_log
 WHERE id > :start_id AND table_name = 'ledger_entries' AND (new_data ->> 'amount')::bigint = -25000 \gset

\echo
\echo '== 4. Attack 1: edit the log directly (as postgres, the superuser) =='
DO $$
BEGIN
  UPDATE audit_log SET new_data = jsonb_set(new_data, '{amount}', '-250') WHERE id = (SELECT max(id) FROM audit_log);
  RAISE NOTICE 'NOT BLOCKED';
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'BLOCKED: %', SQLERRM;
END $$;

\echo
\echo '== 5. Attack 2: switch the protection off, then edit the amount =='
ALTER TABLE audit_log DISABLE TRIGGER audit_log_append_only;
UPDATE audit_log SET new_data = jsonb_set(new_data, '{amount}', '-250') WHERE id = :target;
\echo '   The log now claims:'
SELECT id, table_name, new_data ->> 'amount' AS amount_in_log FROM audit_log WHERE id = :target;
\echo '   Verify:'
SELECT * FROM verify_audit_chain();

\echo
\echo '== 6. Attack 3: also recompute every hash after the edit so the chain looks valid =='
DO $$
DECLARE
  r audit_log;
  v_prev text;
BEGIN
  SELECT row_hash INTO v_prev FROM audit_log
   WHERE id < (SELECT min(id) FROM audit_log WHERE row_hash <> audit_row_hash(audit_log.*))
   ORDER BY id DESC LIMIT 1;
  FOR r IN SELECT * FROM audit_log
            WHERE id >= (SELECT min(id) FROM audit_log WHERE row_hash <> audit_row_hash(audit_log.*))
            ORDER BY id LOOP
    r.prev_hash := v_prev;
    r.row_hash  := audit_row_hash(r);
    UPDATE audit_log SET prev_hash = r.prev_hash, row_hash = r.row_hash WHERE id = r.id;
    v_prev := r.row_hash;
  END LOOP;
  UPDATE audit_head SET last_hash = v_prev;
END $$;
\echo '   Every row now matches its own hash and the one before it. Verify:'
SELECT * FROM verify_audit_chain();
\echo '   The anchor taken in step 3 no longer matches, so the rewrite is caught.'
\echo '   (If the insider also edited audit_anchors, the copy exported outside the'
\echo '    database by anchor-audit.sh still catches it with verify_audit_anchor().)'

\echo
\echo '== 7. pgaudit wrote the tampering to the server log, which ROLLBACK cannot undo =='
SELECT count(*) FILTER (WHERE line LIKE '%AUDIT: SESSION%DISABLE TRIGGER%') AS trigger_switched_off,
       count(*) FILTER (WHERE line LIKE '%AUDIT: OBJECT%public.audit_log%')   AS audit_log_writes_logged
  FROM regexp_split_to_table(pg_read_file(pg_current_logfile()), E'\n') AS line
 WHERE line LIKE '%' || pg_backend_pid() || '%';

ROLLBACK;
\echo
\echo 'Rolled back: the demo left the database unchanged.'
