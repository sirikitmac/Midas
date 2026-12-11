-- 003_roles.sql
-- Role-based access control with least privilege (criterion 3).
--
--   midas_owner     owns every table and function; no login; the app never uses it
--   midas_customer  sees only their own rows (row-level security); moves money via transfer()
--   midas_cashier   sees customers and balances; records cash in/out
--   midas_admin     sees everything except password hashes; locks/unlocks users; reverses transactions
--   midas_auditor   read-only on the ledger and transactions, for audits
--   midas_pgaudit   no login, no members: pgaudit logs every use of what it's granted on
--
-- Login users (one per group role) are created in 004 with passwords from .env.
-- The privilege matrix in the docs is a table of exactly the GRANTs below.

BEGIN;

-- 1. Remove PostgreSQL's default rights for everyone ------------------------------
REVOKE ALL ON DATABASE midas FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
-- Functions are executable by everyone by default; take that away.
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE midas_owner REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- 2. Group roles (no login) -----------------------------------------------------------
CREATE ROLE midas_customer NOLOGIN;
CREATE ROLE midas_cashier  NOLOGIN;
CREATE ROLE midas_admin    NOLOGIN;
CREATE ROLE midas_auditor  NOLOGIN;
CREATE ROLE midas_pgaudit  NOLOGIN;

GRANT CONNECT ON DATABASE midas TO midas_customer, midas_cashier, midas_admin, midas_auditor;
GRANT USAGE ON SCHEMA public TO midas_customer, midas_cashier, midas_admin, midas_auditor;

-- Used inside row-level security policies, so every role needs it.
GRANT EXECUTE ON FUNCTION app_user_id() TO midas_customer, midas_cashier, midas_admin, midas_auditor;

-- Login support: the app's connection fetches a hash and records the outcome.
GRANT EXECUTE ON FUNCTION get_login(text), record_login(text, boolean)
  TO midas_customer, midas_cashier, midas_admin;

-- 3. Customer -------------------------------------------------------------------------
-- No password_hash column; no INSERT/UPDATE/DELETE anywhere.
GRANT SELECT (id, email, full_name, role, status, created_at) ON users TO midas_customer;
GRANT SELECT ON wallets, transactions, ledger_entries, wallet_balances TO midas_customer;
GRANT EXECUTE ON FUNCTION transfer(bigint, bigint, bigint, text, text),
                          lookup_recipient(text)
  TO midas_customer;

-- 4. Cashier --------------------------------------------------------------------------
GRANT SELECT (id, email, full_name, role, status) ON users TO midas_cashier;
GRANT SELECT ON wallets, ledger_entries, wallet_balances TO midas_cashier;
GRANT EXECUTE ON FUNCTION cash_in(bigint, bigint, text),
                          cash_out(bigint, bigint, text)
  TO midas_cashier;

-- 5. Admin ----------------------------------------------------------------------------
GRANT SELECT (id, email, full_name, role, status, failed_logins, created_at) ON users TO midas_admin;
GRANT UPDATE (status, failed_logins) ON users TO midas_admin;
GRANT SELECT ON wallets, transactions, ledger_entries, wallet_balances TO midas_admin;
GRANT EXECUTE ON FUNCTION reverse_transaction(bigint, text, text) TO midas_admin;

-- 6. Auditor --------------------------------------------------------------------------
GRANT SELECT ON transactions, ledger_entries TO midas_auditor;

-- 7. pgaudit object auditing: every read or change of these tables is logged ------
GRANT SELECT, UPDATE ON users TO midas_pgaudit;
GRANT SELECT ON wallets TO midas_pgaudit;

-- 8. Row-level security -----------------------------------------------------------------
-- The owner (used by the SECURITY DEFINER money functions) is not restricted.
ALTER TABLE users          ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallets        ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions   ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_entries ENABLE ROW LEVEL SECURITY;

-- Customers: only their own account, wallets, entries and transactions.
CREATE POLICY users_customer_self ON users
  FOR SELECT TO midas_customer
  USING (id = app_user_id());

CREATE POLICY wallets_customer_own ON wallets
  FOR SELECT TO midas_customer
  USING (user_id = app_user_id());

CREATE POLICY ledger_customer_own ON ledger_entries
  FOR SELECT TO midas_customer
  USING (wallet_id IN (SELECT id FROM wallets WHERE user_id = app_user_id()));

CREATE POLICY transactions_customer_own ON transactions
  FOR SELECT TO midas_customer
  USING (EXISTS (SELECT 1
                   FROM ledger_entries le
                   JOIN wallets w ON w.id = le.wallet_id
                  WHERE le.transaction_id = transactions.id
                    AND w.user_id = app_user_id()));

-- Staff: all rows of the tables they were granted above.
CREATE POLICY users_staff_read ON users
  FOR SELECT TO midas_cashier, midas_admin
  USING (true);

CREATE POLICY users_admin_update ON users
  FOR UPDATE TO midas_admin
  USING (role <> 'system')
  WITH CHECK (role <> 'system');

CREATE POLICY wallets_staff_read ON wallets
  FOR SELECT TO midas_cashier, midas_admin
  USING (true);

CREATE POLICY ledger_staff_read ON ledger_entries
  FOR SELECT TO midas_cashier, midas_admin, midas_auditor
  USING (true);

CREATE POLICY transactions_staff_read ON transactions
  FOR SELECT TO midas_admin, midas_auditor
  USING (true);

COMMIT;
