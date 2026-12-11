-- 002_schema.sql
-- Midas core schema: users, wallets, transactions and a double-entry ledger.
--
-- Design rules enforced by the database itself (criterion 1):
--   * Money is BIGINT centavos (PHP 1.00 = 100). Never floats.
--   * Every transaction's ledger entries sum to zero (double-entry), checked at COMMIT.
--   * Ledger entries are append-only: mistakes are fixed with a reversal transaction.
--   * Balances are computed from the ledger (wallet_balances view), never stored and edited.
--   * Money only moves through functions (transfer, cash_in, cash_out, reverse_transaction)
--     that lock the wallets involved, check the balance and post balanced entries.
--
-- All objects are owned by midas_owner, a role with no login. The app never connects as
-- the owner or as postgres (see 003_roles.sql).

BEGIN;

CREATE ROLE midas_owner NOLOGIN;
GRANT USAGE, CREATE ON SCHEMA public TO midas_owner;
SET ROLE midas_owner;

-- ---------------------------------------------------------------------------
-- Helper: the app user making the current request. The app runs
--   SELECT set_config('app.user_id', '<id>', true)
-- at the start of every transaction; row-level security and the money functions read it.
-- ---------------------------------------------------------------------------
CREATE FUNCTION app_user_id() RETURNS bigint
LANGUAGE sql STABLE
AS $$ SELECT NULLIF(current_setting('app.user_id', true), '')::bigint $$;

-- ---------------------------------------------------------------------------
-- users: people who use Midas (customers, cashiers, admins) and the system treasury
-- ---------------------------------------------------------------------------
CREATE TABLE users (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email         text NOT NULL
                CONSTRAINT users_email_format CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  full_name     text NOT NULL
                CONSTRAINT users_full_name_not_blank CHECK (length(btrim(full_name)) > 0),
  -- Only bcrypt or Argon2 hashes are accepted, so a plain-text password can never be stored.
  password_hash text NOT NULL
                CONSTRAINT users_password_is_hashed CHECK (password_hash ~ '^\$(2[aby]\$\d{2}\$|argon2)'),
  role          text NOT NULL DEFAULT 'customer'
                CONSTRAINT users_role_valid CHECK (role IN ('customer', 'cashier', 'admin', 'system')),
  status        text NOT NULL DEFAULT 'active'
                CONSTRAINT users_status_valid CHECK (status IN ('active', 'locked', 'disabled')),
  failed_logins integer NOT NULL DEFAULT 0
                CONSTRAINT users_failed_logins_not_negative CHECK (failed_logins >= 0),
  created_at    timestamptz NOT NULL DEFAULT now()
);
-- Emails are unique regardless of letter case.
CREATE UNIQUE INDEX users_email_lower_key ON users (lower(email));

-- ---------------------------------------------------------------------------
-- wallets: each user can own several wallets; the treasury owns the cash vault
-- ---------------------------------------------------------------------------
CREATE SEQUENCE wallet_number_seq START 1000000001;

CREATE TABLE wallets (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     bigint NOT NULL REFERENCES users (id),
  name        text NOT NULL
              CONSTRAINT wallets_name_not_blank CHECK (length(btrim(name)) > 0),
  wallet_type text NOT NULL
              CONSTRAINT wallets_type_valid CHECK (wallet_type IN ('spending', 'savings', 'budget', 'system')),
  wallet_no   text NOT NULL DEFAULT ('MD-' || nextval('wallet_number_seq'))
              CONSTRAINT wallets_wallet_no_format CHECK (wallet_no ~ '^MD-[0-9]{10}$'),
  status      text NOT NULL DEFAULT 'active'
              CONSTRAINT wallets_status_valid CHECK (status IN ('active', 'frozen', 'closed')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT wallets_wallet_no_key UNIQUE (wallet_no),
  CONSTRAINT wallets_user_name_key UNIQUE (user_id, name)
);
-- The unique constraint above already indexes (user_id, name), so "wallets of a user"
-- lookups are covered without a separate index.

-- ---------------------------------------------------------------------------
-- transactions: one row per money movement; the amounts live in ledger_entries
-- ---------------------------------------------------------------------------
CREATE TABLE transactions (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind            text NOT NULL
                  CONSTRAINT transactions_kind_valid CHECK (kind IN ('transfer', 'cash_in', 'cash_out', 'reversal')),
  status          text NOT NULL DEFAULT 'posted'
                  CONSTRAINT transactions_status_valid CHECK (status IN ('posted', 'reversed')),
  note            text
                  CONSTRAINT transactions_note_length CHECK (length(note) <= 140),
  created_by      bigint NOT NULL REFERENCES users (id),
  -- Sent by the app with each request, so a double-click or retry posts only once.
  idempotency_key text NOT NULL
                  CONSTRAINT transactions_idempotency_key_length CHECK (length(idempotency_key) BETWEEN 8 AND 100),
  reverses_id     bigint REFERENCES transactions (id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT transactions_idempotency_key UNIQUE (created_by, idempotency_key),
  -- A reversal must point at what it reverses; nothing else may.
  CONSTRAINT transactions_reversal_link CHECK ((kind = 'reversal') = (reverses_id IS NOT NULL))
);

-- ---------------------------------------------------------------------------
-- ledger_entries: the double-entry ledger, the source of truth for every balance
-- ---------------------------------------------------------------------------
CREATE TABLE ledger_entries (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  transaction_id bigint NOT NULL REFERENCES transactions (id),
  wallet_id      bigint NOT NULL REFERENCES wallets (id),
  -- Negative = money out of the wallet (debit), positive = money in (credit).
  amount         bigint NOT NULL
                 CONSTRAINT ledger_entries_amount_not_zero CHECK (amount <> 0),
  created_at     timestamptz NOT NULL DEFAULT now()
);
-- Needed by the balance check below (find all entries of one transaction).
CREATE INDEX ledger_entries_transaction_id_idx ON ledger_entries (transaction_id);
-- Deliberately NO index on wallet_id yet: Phase 7 (criterion 8) measures the wallet
-- history and balance queries before and after adding the right index.

-- Double-entry rule: a transaction's entries must sum to zero across at least 2 rows.
-- DEFERRABLE INITIALLY DEFERRED = checked at COMMIT, after all its rows are inserted.
CREATE FUNCTION check_transaction_balanced() RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_sum   bigint;
  v_count integer;
BEGIN
  SELECT COALESCE(sum(amount), 0), count(*)
    INTO v_sum, v_count
    FROM ledger_entries
   WHERE transaction_id = NEW.transaction_id;

  IF v_sum <> 0 OR v_count < 2 THEN
    RAISE EXCEPTION 'Transaction % is unbalanced: % entries summing to % (must be at least 2 entries summing to 0)',
      NEW.transaction_id, v_count, v_sum
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER ledger_entries_balanced
  AFTER INSERT ON ledger_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_transaction_balanced();

-- Append-only rule: posted entries are never edited or deleted.
CREATE FUNCTION forbid_ledger_change() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'ledger_entries is append-only (% blocked): post a reversal transaction instead', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER ledger_entries_append_only
  BEFORE UPDATE OR DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION forbid_ledger_change();

CREATE TRIGGER ledger_entries_no_truncate
  BEFORE TRUNCATE ON ledger_entries
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_ledger_change();

-- ---------------------------------------------------------------------------
-- wallet_balances: balance = sum of the wallet's ledger entries.
-- security_invoker = row-level security of the person querying still applies.
-- ---------------------------------------------------------------------------
CREATE VIEW wallet_balances WITH (security_invoker = true) AS
SELECT w.id          AS wallet_id,
       w.user_id,
       w.name,
       w.wallet_no,
       w.wallet_type,
       w.status,
       COALESCE(sum(le.amount), 0)::bigint AS balance
  FROM wallets w
  LEFT JOIN ledger_entries le ON le.wallet_id = w.id
 GROUP BY w.id;

-- ---------------------------------------------------------------------------
-- Money functions. SECURITY DEFINER = they run with midas_owner's rights, so app roles
-- can move money without having INSERT on the ledger. search_path is pinned so a
-- caller can't hijack them with look-alike objects.
-- ---------------------------------------------------------------------------

-- Internal: current balance of a wallet (callers must already hold its row lock).
CREATE FUNCTION wallet_balance(p_wallet_id bigint) RETURNS bigint
LANGUAGE sql STABLE
SET search_path = public, pg_temp
AS $$ SELECT COALESCE(sum(amount), 0)::bigint FROM ledger_entries WHERE wallet_id = p_wallet_id $$;

-- Internal: the active user making the request, or an error.
CREATE FUNCTION require_active_user(p_roles text[]) RETURNS users
LANGUAGE plpgsql STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user users;
BEGIN
  SELECT * INTO v_user FROM users WHERE id = app_user_id();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No app user for this request (app.user_id is not set)' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_user.status <> 'active' THEN
    RAISE EXCEPTION 'User % is %', v_user.id, v_user.status USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NOT (v_user.role = ANY (p_roles)) THEN
    RAISE EXCEPTION 'Role % may not do this', v_user.role USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN v_user;
END;
$$;

-- Customer sends money from one of their wallets to any active wallet.
CREATE FUNCTION transfer(p_from_wallet bigint,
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

-- Internal: the single cash vault wallet (the other side of every cash in/out).
CREATE FUNCTION cash_vault_id() RETURNS bigint
LANGUAGE sql STABLE
SET search_path = public, pg_temp
AS $$ SELECT id FROM wallets WHERE wallet_type = 'system' AND name = 'Cash vault' $$;

-- Cashier records cash handed over the counter (direction 'in') or paid out ('out').
CREATE FUNCTION cashier_movement(p_kind text, p_wallet bigint, p_amount bigint, p_idempotency_key text)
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

CREATE FUNCTION cash_in(p_wallet bigint, p_amount bigint, p_idempotency_key text) RETURNS bigint
LANGUAGE sql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$ SELECT cashier_movement('cash_in', p_wallet, p_amount, p_idempotency_key) $$;

CREATE FUNCTION cash_out(p_wallet bigint, p_amount bigint, p_idempotency_key text) RETURNS bigint
LANGUAGE sql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$ SELECT cashier_movement('cash_out', p_wallet, p_amount, p_idempotency_key) $$;

-- Admin undoes a posted transaction by posting the opposite entries (never by editing).
CREATE FUNCTION reverse_transaction(p_transaction_id bigint, p_idempotency_key text, p_reason text)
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

-- Customer looks up who they're sending to by email; returns only what the send screen needs.
CREATE FUNCTION lookup_recipient(p_email text)
RETURNS TABLE (wallet_id bigint, wallet_name text, wallet_no text, full_name text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT w.id, w.name, w.wallet_no, u.full_name
    FROM users u
    JOIN wallets w ON w.user_id = u.id
   WHERE lower(u.email) = lower(p_email)
     AND u.role = 'customer' AND u.status = 'active'
     AND w.status = 'active' AND w.wallet_type <> 'system'
   ORDER BY w.id
$$;

-- ---------------------------------------------------------------------------
-- Login support for the app. The app connects as a low-privilege role, so it can't read
-- password hashes directly; it fetches one user's hash through this function and
-- verifies it with bcrypt in Node, then reports the result.
-- ---------------------------------------------------------------------------
CREATE FUNCTION get_login(p_email text)
RETURNS TABLE (user_id bigint, password_hash text, role text, status text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT id, password_hash, role, status FROM users
   WHERE lower(email) = lower(p_email) AND role <> 'system'
$$;

-- Records a login attempt; locks the account after 5 failures in a row.
-- Returns the account status after the attempt.
CREATE FUNCTION record_login(p_email text, p_success boolean) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status text;
BEGIN
  IF p_success THEN
    UPDATE users SET failed_logins = 0
     WHERE lower(email) = lower(p_email) AND status = 'active';
    SELECT status INTO v_status FROM users WHERE lower(email) = lower(p_email);
  ELSE
    UPDATE users
       SET failed_logins = failed_logins + 1,
           status = CASE WHEN failed_logins + 1 >= 5 AND status = 'active' THEN 'locked' ELSE status END
     WHERE lower(email) = lower(p_email) AND role <> 'system'
    RETURNING status INTO v_status;
  END IF;
  RETURN v_status;
END;
$$;

RESET ROLE;
COMMIT;
