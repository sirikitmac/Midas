-- 008_encryption.sql
-- Column-level encryption of a sensitive field (criterion 5), with pgcrypto.
--
-- Each customer's mobile number (synthetic, like all Midas data) is stored encrypted
-- with pgp_sym_encrypt (AES-256, salted and iterated key derivation, integrity check).
-- Only the last 4 digits are stored in plain text, for display ("•••• 4821").
--
-- Where the key lives: NOT in the database. It's MIDAS_DATA_KEY in db/.env (gitignored)
-- and the app's environment. The app sends it as a bind parameter ($1) with each call,
-- so it never appears in SQL text, pgaudit lines or pg_stat_statements, and
-- log_parameter_max_length = 0 keeps bind values out of the slow-query log.
-- A stolen backup or a copied data folder shows only ciphertext.
--
-- Encryption in transit is TLS (postgresql.conf); backups are encrypted by backup.sh.

BEGIN;

-- 003 removed EXECUTE on every function in public from PUBLIC, pgcrypto's included.
-- Only the owner of the functions below needs them.
GRANT EXECUTE ON FUNCTION pgp_sym_encrypt(text, text, text), pgp_sym_decrypt(bytea, text)
  TO midas_owner;

ALTER TABLE users
  ADD COLUMN mobile_enc   bytea,
  ADD COLUMN mobile_last4 text
    CONSTRAINT users_mobile_last4_format CHECK (mobile_last4 ~ '^[0-9]{4}$');

SET ROLE midas_owner;

-- Every time someone decrypts a number, a row goes here, and the audit trigger chains it
-- into audit_log. Reading personal data leaves a tamper-evident trace.
CREATE TABLE pii_reveals (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  revealed_at timestamptz NOT NULL DEFAULT now(),
  revealed_by bigint NOT NULL REFERENCES users (id),
  user_id     bigint NOT NULL REFERENCES users (id),
  field       text NOT NULL,
  reason      text NOT NULL CONSTRAINT pii_reveals_reason_not_blank CHECK (length(btrim(reason)) >= 5)
);
CREATE TRIGGER pii_reveals_audit AFTER INSERT ON pii_reveals
  FOR EACH ROW EXECUTE FUNCTION audit_capture();

-- Internal: checks the shape of a PH mobile number and encrypts it.
CREATE FUNCTION encrypt_mobile(p_mobile text, p_key text) RETURNS bytea
LANGUAGE plpgsql VOLATILE
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_mobile !~ '^09[0-9]{9}$' THEN
    RAISE EXCEPTION 'Mobile number must look like 09XXXXXXXXX' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF p_key IS NULL OR length(p_key) < 32 THEN
    RAISE EXCEPTION 'Encryption key missing or too short' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  RETURN pgp_sym_encrypt(p_mobile, p_key, 'cipher-algo=aes256, s2k-mode=3');
END;
$$;

-- Customer sets or changes their own mobile number.
CREATE FUNCTION set_my_mobile(p_mobile text, p_key text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user users;
BEGIN
  v_user := require_active_user(ARRAY['customer']);
  UPDATE users SET mobile_enc = encrypt_mobile(p_mobile, p_key), mobile_last4 = right(p_mobile, 4)
   WHERE id = v_user.id;
  RETURN right(p_mobile, 4);
END;
$$;

-- Admin decrypts one customer's number, for a stated reason that is logged and chained.
CREATE FUNCTION reveal_mobile(p_user_id bigint, p_reason text, p_key text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_admin users;
  v_enc   bytea;
BEGIN
  v_admin := require_active_user(ARRAY['admin']);
  SELECT mobile_enc INTO v_enc FROM users WHERE id = p_user_id;
  IF v_enc IS NULL THEN
    RETURN NULL;
  END IF;
  INSERT INTO pii_reveals (revealed_by, user_id, field, reason)
  VALUES (v_admin.id, p_user_id, 'mobile', p_reason);
  RETURN pgp_sym_decrypt(v_enc, p_key);   -- a wrong key raises an error instead of garbage
END;
$$;

RESET ROLE;

REVOKE ALL ON pii_reveals FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION encrypt_mobile(text, text), set_my_mobile(text, text),
  reveal_mobile(bigint, text, text) FROM PUBLIC;

-- Masked digits are visible like the other profile columns; ciphertext is visible to no app role.
GRANT SELECT (mobile_last4) ON users TO midas_customer, midas_cashier, midas_admin;
GRANT EXECUTE ON FUNCTION set_my_mobile(text, text) TO midas_customer;
GRANT EXECUTE ON FUNCTION reveal_mobile(bigint, text, text) TO midas_admin;
GRANT SELECT ON pii_reveals TO midas_admin, midas_auditor;

INSERT INTO schema_migrations (name) VALUES ('008_encryption');

COMMIT;
