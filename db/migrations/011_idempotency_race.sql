-- 011_idempotency_race.sql
-- Bug fix found by db/tests/concurrency.sh (demo 3): the same request sent twice at the
-- same moment (double-click, network retry).
--
-- The money functions checked the idempotency key BEFORE locking the wallets. Two twin
-- requests could both pass that check; the second then waited for the first's lock and,
-- once the first committed, hit the unique key on (created_by, idempotency_key). The
-- customer was still charged only once (the database refused the duplicate), but the
-- second request got an error instead of "already done".
--
-- Fix: the same check again right after the locks are taken. The second request now
-- returns the first request's transaction id. Function bodies are otherwise unchanged
-- from 002_schema.sql; CREATE OR REPLACE keeps their owner and grants.
BEGIN;
SET ROLE midas_owner;

CREATE OR REPLACE FUNCTION transfer(p_from_wallet bigint,
                         p_to_wallet bigint,
                         p_amount bigint,
                         p_idempotency_key text,
                         p_note text DEFAULT NULL)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user users;
  v_from wallets;
  v_to   wallets;
  v_tx   bigint;
  v_balance bigint;
BEGIN
  v_user := require_active_user(ARRAY['customer']);

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be greater than zero' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF p_from_wallet = p_to_wallet THEN
    RAISE EXCEPTION 'Cannot send to the same wallet' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- Same request sent twice: return the transaction that was already posted.
  SELECT id INTO v_tx FROM transactions
   WHERE created_by = v_user.id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    RETURN v_tx;
  END IF;

  -- Lock both wallets, always in id order, so two opposite transfers can't deadlock
  -- and two transfers from the same wallet can't both spend the same balance.
  PERFORM 1 FROM wallets WHERE id IN (p_from_wallet, p_to_wallet) ORDER BY id FOR UPDATE;

  -- Re-check after taking the locks: a twin request with the same key may have committed
  -- while this one waited. Return that transaction instead of failing on the unique key.
  SELECT id INTO v_tx FROM transactions
   WHERE created_by = v_user.id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    RETURN v_tx;
  END IF;

  SELECT * INTO v_from FROM wallets WHERE id = p_from_wallet;
  SELECT * INTO v_to   FROM wallets WHERE id = p_to_wallet;
  IF v_from.id IS NULL OR v_to.id IS NULL THEN
    RAISE EXCEPTION 'Wallet not found' USING ERRCODE = 'no_data_found';
  END IF;
  IF v_from.user_id <> v_user.id THEN
    RAISE EXCEPTION 'You can only send from your own wallet' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_from.status <> 'active' OR v_to.status <> 'active' THEN
    RAISE EXCEPTION 'Both wallets must be active' USING ERRCODE = 'check_violation';
  END IF;
  IF v_from.wallet_type = 'system' OR v_to.wallet_type = 'system' THEN
    RAISE EXCEPTION 'System wallets cannot be used for transfers' USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_balance := wallet_balance(p_from_wallet);
  IF v_balance < p_amount THEN
    RAISE EXCEPTION 'Insufficient balance: % centavos available, % requested', v_balance, p_amount
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO transactions (kind, note, created_by, idempotency_key)
  VALUES ('transfer', p_note, v_user.id, p_idempotency_key)
  RETURNING id INTO v_tx;

  INSERT INTO ledger_entries (transaction_id, wallet_id, amount)
  VALUES (v_tx, p_from_wallet, -p_amount),
         (v_tx, p_to_wallet,    p_amount);

  RETURN v_tx;
END;
$$;

CREATE OR REPLACE FUNCTION cashier_movement(p_kind text, p_wallet bigint, p_amount bigint, p_idempotency_key text)
RETURNS bigint
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user  users;
  v_wallet wallets;
  v_vault bigint := cash_vault_id();
  v_tx    bigint;
  v_sign  integer := CASE p_kind WHEN 'cash_in' THEN 1 ELSE -1 END;
BEGIN
  v_user := require_active_user(ARRAY['cashier']);

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be greater than zero' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF v_vault IS NULL THEN
    RAISE EXCEPTION 'Cash vault wallet is missing' USING ERRCODE = 'no_data_found';
  END IF;

  SELECT id INTO v_tx FROM transactions
   WHERE created_by = v_user.id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    RETURN v_tx;
  END IF;

  PERFORM 1 FROM wallets WHERE id IN (p_wallet, v_vault) ORDER BY id FOR UPDATE;

  -- Re-check after taking the locks: a twin request with the same key may have committed
  -- while this one waited. Return that transaction instead of failing on the unique key.
  SELECT id INTO v_tx FROM transactions
   WHERE created_by = v_user.id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    RETURN v_tx;
  END IF;
  SELECT * INTO v_wallet FROM wallets WHERE id = p_wallet;
  IF v_wallet.id IS NULL OR v_wallet.wallet_type = 'system' THEN
    RAISE EXCEPTION 'Customer wallet not found' USING ERRCODE = 'no_data_found';
  END IF;
  IF v_wallet.status <> 'active' THEN
    RAISE EXCEPTION 'Wallet % is %', v_wallet.wallet_no, v_wallet.status USING ERRCODE = 'check_violation';
  END IF;
  IF p_kind = 'cash_out' AND wallet_balance(p_wallet) < p_amount THEN
    RAISE EXCEPTION 'Insufficient balance for cash out' USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO transactions (kind, created_by, idempotency_key)
  VALUES (p_kind, v_user.id, p_idempotency_key)
  RETURNING id INTO v_tx;

  INSERT INTO ledger_entries (transaction_id, wallet_id, amount)
  VALUES (v_tx, p_wallet,  v_sign * p_amount),
         (v_tx, v_vault,  -v_sign * p_amount);

  RETURN v_tx;
END;
$$;

CREATE OR REPLACE FUNCTION reverse_transaction(p_transaction_id bigint, p_idempotency_key text, p_reason text)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user users;
  v_orig transactions;
  v_tx   bigint;
BEGIN
  v_user := require_active_user(ARRAY['admin']);

  IF p_reason IS NULL OR length(btrim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'A reason is required' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT id INTO v_tx FROM transactions
   WHERE created_by = v_user.id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    RETURN v_tx;
  END IF;

  SELECT * INTO v_orig FROM transactions WHERE id = p_transaction_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaction % not found', p_transaction_id USING ERRCODE = 'no_data_found';
  END IF;

  -- Re-check after taking the locks: a twin request with the same key may have committed
  -- while this one waited. Return that transaction instead of failing on the unique key.
  SELECT id INTO v_tx FROM transactions
   WHERE created_by = v_user.id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    RETURN v_tx;
  END IF;
  IF v_orig.status = 'reversed' OR v_orig.kind = 'reversal' THEN
    RAISE EXCEPTION 'Transaction % cannot be reversed (already reversed or is a reversal)', p_transaction_id
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO transactions (kind, note, created_by, idempotency_key, reverses_id)
  VALUES ('reversal', left(p_reason, 140), v_user.id, p_idempotency_key, p_transaction_id)
  RETURNING id INTO v_tx;

  INSERT INTO ledger_entries (transaction_id, wallet_id, amount)
  SELECT v_tx, wallet_id, -amount FROM ledger_entries WHERE transaction_id = p_transaction_id;

  UPDATE transactions SET status = 'reversed' WHERE id = p_transaction_id;
  RETURN v_tx;
END;
$$;

RESET ROLE;
INSERT INTO schema_migrations (name) VALUES ('011_idempotency_race');
COMMIT;
