-- 012_app_queries.sql
-- Read functions for the customer screens of the Next.js app.
--
-- Row-level security lets a customer see only their own rows, so they can't read the
-- name on the other side of a transfer. These SECURITY DEFINER functions return exactly
-- what the screens show (the other person's display name, never their email, wallet
-- list or balance) and only for the logged-in user's own transactions.
BEGIN;
SET ROLE midas_owner;

-- The customer's history across all their wallets, newest first, with the other side.
CREATE FUNCTION my_activity(p_limit integer DEFAULT 20, p_wallet bigint DEFAULT NULL)
RETURNS TABLE (transaction_id bigint, created_at timestamptz, kind text, status text, note text,
               wallet_id bigint, wallet_name text, amount bigint, counterparty text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT t.id, le.created_at, t.kind, t.status, t.note, w.id, w.name, le.amount,
         CASE
           WHEN t.kind = 'cash_in'  THEN 'Cash in at the counter'
           WHEN t.kind = 'cash_out' THEN 'Cash out at the counter'
           WHEN t.kind = 'reversal' THEN 'Reversal'
           WHEN ow.user_id = w.user_id THEN w.name || ' ↔ ' || ow.name   -- between own wallets
           ELSE ou.full_name
         END
    FROM ledger_entries le
    JOIN wallets w      ON w.id = le.wallet_id AND w.user_id = app_user_id()
    JOIN transactions t ON t.id = le.transaction_id
    LEFT JOIN LATERAL (SELECT o.wallet_id FROM ledger_entries o
                        WHERE o.transaction_id = t.id AND o.wallet_id <> le.wallet_id
                        ORDER BY o.id LIMIT 1) other ON true
    LEFT JOIN wallets ow ON ow.id = other.wallet_id
    LEFT JOIN users ou   ON ou.id = ow.user_id
   WHERE p_wallet IS NULL OR le.wallet_id = p_wallet
   ORDER BY le.created_at DESC, le.id DESC
   LIMIT least(greatest(p_limit, 1), 100)
$$;

-- People the customer has sent money to most recently (for "Quick send"): their
-- display name and the wallet that received the money. No emails or balances.
CREATE FUNCTION my_recent_recipients(p_limit integer DEFAULT 4)
RETURNS TABLE (wallet_id bigint, full_name text, last_sent timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT ow.id, ou.full_name, max(le.created_at)
    FROM ledger_entries le
    JOIN wallets w        ON w.id = le.wallet_id AND w.user_id = app_user_id()
    JOIN transactions t   ON t.id = le.transaction_id AND t.kind = 'transfer'
    JOIN ledger_entries o ON o.transaction_id = t.id AND o.amount > 0
    JOIN wallets ow       ON ow.id = o.wallet_id AND ow.user_id <> app_user_id() AND ow.status = 'active'
    JOIN users ou         ON ou.id = ow.user_id AND ou.status = 'active'
   WHERE le.amount < 0
   GROUP BY ow.id, ou.full_name
   ORDER BY max(le.created_at) DESC
   LIMIT least(greatest(p_limit, 1), 10)
$$;

RESET ROLE;
REVOKE EXECUTE ON FUNCTION my_activity(integer, bigint), my_recent_recipients(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION my_activity(integer, bigint), my_recent_recipients(integer) TO midas_customer;

INSERT INTO schema_migrations (name) VALUES ('012_app_queries');
COMMIT;
