-- 013_merchants_and_staff.sql
-- Database support for the redesigned app screens:
--   1. Synthetic merchants and billers, so QR payments and bill payments are real
--      transfers through transfer() instead of changes that exist only on screen.
--   2. users.last_login_at, set on every successful login (shown on the admin page).
--   3. admin_create_user(): admins add users without INSERT rights on the table.
--   4. my_recent_recipients() leaves merchants and billers out of "people you've paid".
--
-- All names are invented (rubric: synthetic data only, no real companies or people).
BEGIN;

-- 1. Merchants and billers ----------------------------------------------------------
-- They are ordinary customer accounts that receive money; nobody can sign in as them
-- (random password nobody knows). The app finds each one by email with
-- lookup_recipient(), the same function customers use to find people.
INSERT INTO users (email, full_name, password_hash, role)
SELECT m.email, m.name, crypt(gen_random_uuid()::text, gen_salt('bf', 10)), 'customer'
  FROM (VALUES
    ('qr_kapeng@merchants.midas.test',     'Kapeng Barako Cafe'),
    ('qr_botika@merchants.midas.test',     'Botika ng Bayan Pharmacy'),
    ('qr_sakay@merchants.midas.test',      'Sakay Ride Express Pay'),
    ('qr_bistro@merchants.midas.test',     'Bistro Iligan'),
    ('biller_power@merchants.midas.test',  'Lanao Power and Light'),
    ('biller_water@merchants.midas.test',  'Iligan City Water District'),
    ('biller_fiber@merchants.midas.test',  'Tala Fiber Internet'),
    ('biller_cable@merchants.midas.test',  'Bayanihan Broadband')
  ) AS m(email, name)
ON CONFLICT DO NOTHING;

INSERT INTO wallets (user_id, name, wallet_type)
SELECT u.id, 'Merchant account', 'spending'
  FROM users u
 WHERE u.email LIKE '%@merchants.midas.test'
   AND NOT EXISTS (SELECT 1 FROM wallets w WHERE w.user_id = u.id);

-- 2. Last login ---------------------------------------------------------------------
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at timestamptz;
GRANT SELECT (last_login_at) ON users TO midas_customer, midas_cashier, midas_admin;

SET ROLE midas_owner;

-- Same as in 002, plus: a successful login stamps last_login_at.
CREATE OR REPLACE FUNCTION record_login(p_email text, p_success boolean) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status text;
BEGIN
  IF p_success THEN
    UPDATE users SET failed_logins = 0, last_login_at = now()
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

-- 3. Admins add users -----------------------------------------------------------------
-- The app makes a one-time temporary password, hashes it with bcrypt and sends only
-- the hash; the plain password is shown once to the admin and never stored.
-- A new customer gets a Main Wallet. The insert lands in the audit chain like any other.
CREATE FUNCTION admin_create_user(p_email text, p_full_name text, p_role text, p_password_hash text)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id bigint;
BEGIN
  PERFORM require_active_user(ARRAY['admin']);
  IF p_role NOT IN ('customer', 'cashier', 'admin') THEN
    RAISE EXCEPTION 'Role must be customer, cashier or admin' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF EXISTS (SELECT 1 FROM users WHERE lower(email) = lower(p_email)) THEN
    RAISE EXCEPTION 'A user with that email already exists' USING ERRCODE = 'unique_violation';
  END IF;
  INSERT INTO users (email, full_name, password_hash, role)
  VALUES (lower(btrim(p_email)), btrim(p_full_name), p_password_hash, p_role)
  RETURNING id INTO v_id;
  IF p_role = 'customer' THEN
    INSERT INTO wallets (user_id, name, wallet_type) VALUES (v_id, 'Main Wallet', 'spending');
  END IF;
  RETURN v_id;
END;
$$;

-- "People you've paid" lists people, not the shops and billers paid by QR or bill pay.
CREATE OR REPLACE FUNCTION my_recent_recipients(p_limit integer DEFAULT 4)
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
                         AND ou.email NOT LIKE '%@merchants.midas.test'
   WHERE le.amount < 0
   GROUP BY ow.id, ou.full_name
   ORDER BY max(le.created_at) DESC
   LIMIT least(greatest(p_limit, 1), 10)
$$;

RESET ROLE;
REVOKE EXECUTE ON FUNCTION admin_create_user(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_create_user(text, text, text, text) TO midas_admin;

INSERT INTO schema_migrations (name) VALUES ('013_merchants_and_staff');
COMMIT;
