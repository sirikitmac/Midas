-- 005_fix_balance_check.sql
-- Bug fix: a customer's transfer was rejected at COMMIT as "unbalanced".
--
-- Why: the double-entry check (check_transaction_balanced) is a trigger function, and
-- trigger functions run as the user who caused them, not as the table owner. When a
-- customer commits a transfer, the check runs as the customer, and row-level security
-- hides the other person's ledger row from them. The check then sees only one of the two
-- entries and refuses the transaction. Staff roles were not affected because their
-- policies let them read every ledger row.
--
-- Fix: run the check as midas_owner (SECURITY DEFINER). The owner isn't limited by
-- row-level security, so the check sees every entry of the transaction. search_path is
-- pinned as with the other definer functions. Test: access.sql "transfer commits".
BEGIN;
ALTER FUNCTION check_transaction_balanced() SECURITY DEFINER;
ALTER FUNCTION check_transaction_balanced() SET search_path = public, pg_temp;
REVOKE EXECUTE ON FUNCTION check_transaction_balanced() FROM PUBLIC;
COMMIT;
