-- 006_audit_trail.sql
-- Tamper-evident audit trail (track T6, criteria 7 and 9).
--
-- Every change to users, wallets, transactions and ledger_entries writes one row to
-- audit_log. Each row stores the SHA-256 hash of its own contents plus the hash of the
-- row before it, so the rows form a chain:
--
--     row_hash(n) = sha256( prev_hash = row_hash(n-1), id, time, who, what, old, new )
--
-- Editing, deleting or inserting a row anywhere in the middle breaks every hash after
-- it, and verify_audit_chain() reports the first broken row. Rewriting the WHOLE chain
-- after an edit is caught by anchors: copies of the latest hash taken every hour and
-- also exported outside the database (db/scripts/anchor-audit.sh).
--
-- What this protects against: an insider with database access (even postgres) quietly
-- changing history. They can still change it, but they can't hide that they did.
--
-- Already-seeded data was loaded with triggers off, so the chain starts at the first
-- change made after this migration.

BEGIN;

-- Migration bookkeeping, so scripts/run-all can tell what has already been applied.
CREATE TABLE IF NOT EXISTS schema_migrations (
  name       text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE schema_migrations OWNER TO midas_owner;
INSERT INTO schema_migrations (name)
VALUES ('001_extensions'), ('002_schema'), ('003_roles'), ('004_login_users'), ('005_fix_balance_check')
ON CONFLICT DO NOTHING;

SET ROLE midas_owner;

-- ---------------------------------------------------------------------------
-- audit_log: the chained history
-- ---------------------------------------------------------------------------
CREATE TABLE audit_log (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  db_user     text NOT NULL,              -- PostgreSQL login that made the change
  app_user_id bigint,                     -- Midas user (app.user_id), when set by the app
  client_addr inet,                       -- where the connection came from
  action      text NOT NULL
              CONSTRAINT audit_log_action_valid CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  table_name  text NOT NULL,
  row_id      bigint,
  old_data    jsonb,
  new_data    jsonb,
  prev_hash   text NOT NULL CONSTRAINT audit_log_prev_hash_format CHECK (prev_hash ~ '^[0-9a-f]{64}$'),
  row_hash    text NOT NULL CONSTRAINT audit_log_row_hash_format CHECK (row_hash ~ '^[0-9a-f]{64}$')
);
CREATE INDEX audit_log_table_row_idx ON audit_log (table_name, row_id);
CREATE INDEX audit_log_app_user_idx ON audit_log (app_user_id, occurred_at DESC);

-- One-row table holding the newest hash. Every audited change locks this row, which
-- puts all audit rows in one strict order (see the note on concurrency below).
CREATE TABLE audit_head (
  singleton boolean PRIMARY KEY DEFAULT true CONSTRAINT audit_head_one_row CHECK (singleton),
  last_id   bigint NOT NULL,
  last_hash text NOT NULL
);
INSERT INTO audit_head (last_id, last_hash) VALUES (0, repeat('0', 64));

-- Anchors: the head hash copied at a point in time. The hourly job writes one here;
-- anchor-audit.sh also saves it outside the database, where a database user can't reach.
CREATE TABLE audit_anchors (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  anchored_at timestamptz NOT NULL DEFAULT now(),
  last_id     bigint NOT NULL,
  last_hash   text NOT NULL
);

-- Results of the scheduled chain checks, shown on the admin dashboard.
CREATE TABLE audit_verifications (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  checked_at   timestamptz NOT NULL DEFAULT now(),
  rows_checked bigint NOT NULL,
  ok           boolean NOT NULL,
  broken_at_id bigint,
  problem      text
);

-- The hash of one audit row: every field except row_hash, in a fixed order, as JSON text.
-- jsonb prints keys in a fixed order, and the time is printed in UTC, so the same row
-- always produces the same text (and the same hash) on any machine.
CREATE FUNCTION audit_row_hash(p audit_log) RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT encode(sha256(convert_to(jsonb_build_array(
           p.id,
           p.prev_hash,
           to_char(p.occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
           p.db_user,
           p.app_user_id,
           host(p.client_addr),
           p.action,
           p.table_name,
           p.row_id,
           p.old_data,
           p.new_data)::text, 'UTF8')), 'hex')
$$;

-- ---------------------------------------------------------------------------
-- Trigger: append one chained row per changed row
-- ---------------------------------------------------------------------------
-- Concurrency: SELECT ... FOR UPDATE on audit_head makes a second writer wait until the
-- first commits, then read the hash the first one left. In READ COMMITTED (the app's
-- level) that always gives an unbroken chain. In REPEATABLE READ or SERIALIZABLE the
-- second writer gets a serialization error and must retry, which is also safe.
-- Cost: audited writes from different sessions happen one at a time. Each money
-- function holds the lock for a few milliseconds, which is fine at this scale.
CREATE FUNCTION audit_capture() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_head audit_head;
  v_row  audit_log;
  v_old  jsonb;
  v_new  jsonb;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN v_old := to_jsonb(OLD); END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN v_new := to_jsonb(NEW); END IF;

  -- Never copy password hashes into the log; record only that the hash changed.
  IF TG_TABLE_NAME = 'users' THEN
    IF v_old IS NOT NULL THEN v_old := v_old || '{"password_hash": "[redacted]"}'; END IF;
    IF v_new IS NOT NULL THEN
      v_new := v_new || jsonb_build_object('password_hash',
                 CASE WHEN TG_OP = 'UPDATE' AND OLD.password_hash IS DISTINCT FROM NEW.password_hash
                      THEN '[redacted, changed]' ELSE '[redacted]' END);
    END IF;
    -- Encrypted columns (added in 007) are stored as "[encrypted]" too.
    IF v_old ? 'mobile_enc' THEN v_old := v_old || '{"mobile_enc": "[encrypted]"}'; END IF;
    IF v_new ? 'mobile_enc' THEN v_new := v_new || '{"mobile_enc": "[encrypted]"}'; END IF;
  END IF;

  -- An UPDATE that changes nothing (e.g. a successful login resetting 0 failures to 0)
  -- is not history worth keeping.
  IF TG_OP = 'UPDATE' AND v_old = v_new THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_head FROM audit_head FOR UPDATE;

  v_row.id          := nextval(pg_get_serial_sequence('audit_log', 'id'));
  v_row.occurred_at := clock_timestamp();
  v_row.db_user     := session_user;
  v_row.app_user_id := app_user_id();
  v_row.client_addr := inet_client_addr();
  v_row.action      := TG_OP;
  v_row.table_name  := TG_TABLE_NAME;
  v_row.row_id      := COALESCE(v_new, v_old) ->> 'id';
  v_row.old_data    := v_old;
  v_row.new_data    := v_new;
  v_row.prev_hash   := v_head.last_hash;
  v_row.row_hash    := audit_row_hash(v_row);

  INSERT INTO audit_log OVERRIDING SYSTEM VALUE SELECT v_row.*;
  UPDATE audit_head SET last_id = v_row.id, last_hash = v_row.row_hash;
  RETURN NULL;
END;
$$;

CREATE TRIGGER users_audit AFTER INSERT OR UPDATE OR DELETE ON users
  FOR EACH ROW EXECUTE FUNCTION audit_capture();
CREATE TRIGGER wallets_audit AFTER INSERT OR UPDATE OR DELETE ON wallets
  FOR EACH ROW EXECUTE FUNCTION audit_capture();
CREATE TRIGGER transactions_audit AFTER INSERT OR UPDATE OR DELETE ON transactions
  FOR EACH ROW EXECUTE FUNCTION audit_capture();
-- ledger_entries can only be inserted (append-only), so only INSERT is captured.
CREATE TRIGGER ledger_entries_audit AFTER INSERT ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION audit_capture();

-- The log itself is append-only for everyone, owner included. (A superuser can still
-- switch the trigger off; that is exactly what the hash chain is there to catch.)
CREATE FUNCTION forbid_audit_change() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only (% blocked)', TG_OP USING ERRCODE = 'insufficient_privilege';
END;
$$;
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION forbid_audit_change();
CREATE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_audit_change();

-- ---------------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------------
-- Walks the chain from the first row. For each row it checks that
--   1. prev_hash equals the row_hash of the row before it   (catches deleted/inserted rows)
--   2. row_hash equals the hash recomputed from its contents (catches edited rows)
-- then that audit_head and every anchor still match the chain (catches a rewrite of the
-- whole chain, or rows deleted from the end).
CREATE FUNCTION verify_audit_chain()
RETURNS TABLE (rows_checked bigint, ok boolean, broken_at_id bigint, problem text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  r        audit_log;
  v_prev   text := repeat('0', 64);
  v_last   bigint := 0;
  v_n      bigint := 0;
  v_head   audit_head;
  a        audit_anchors;
  v_hash   text;
BEGIN
  FOR r IN SELECT * FROM audit_log ORDER BY id LOOP
    v_n := v_n + 1;
    IF r.prev_hash <> v_prev THEN
      RETURN QUERY SELECT v_n, false, r.id,
        format('row %s: prev_hash does not match row %s (a row was deleted or inserted before it)', r.id, v_last);
      RETURN;
    END IF;
    IF r.row_hash <> audit_row_hash(r) THEN
      RETURN QUERY SELECT v_n, false, r.id,
        format('row %s: contents do not match its hash (the row was edited)', r.id);
      RETURN;
    END IF;
    v_prev := r.row_hash;
    v_last := r.id;
  END LOOP;

  SELECT * INTO v_head FROM audit_head;
  IF v_head.last_id <> v_last OR v_head.last_hash <> v_prev THEN
    RETURN QUERY SELECT v_n, false, v_last,
      format('chain ends at row %s but the head says row %s (rows were removed from the end)', v_last, v_head.last_id);
    RETURN;
  END IF;

  FOR a IN SELECT * FROM audit_anchors ORDER BY id LOOP
    IF a.last_id = 0 THEN CONTINUE; END IF;
    SELECT row_hash INTO v_hash FROM audit_log WHERE id = a.last_id;
    IF v_hash IS DISTINCT FROM a.last_hash THEN
      RETURN QUERY SELECT v_n, false, a.last_id,
        format('anchor %s (taken %s) no longer matches row %s (history before it was rewritten)',
               a.id, a.anchored_at, a.last_id);
      RETURN;
    END IF;
  END LOOP;

  RETURN QUERY SELECT v_n, true, NULL::bigint, NULL::text;
END;
$$;

-- Same check against an anchor kept OUTSIDE the database (from anchor-audit.sh).
-- Use this when you don't trust the audit_anchors table either.
CREATE FUNCTION verify_audit_anchor(p_last_id bigint, p_last_hash text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$ SELECT EXISTS (SELECT 1 FROM audit_log WHERE id = p_last_id AND row_hash = p_last_hash) $$;

-- Saves the current head as an anchor; returns it.
CREATE FUNCTION take_audit_anchor() RETURNS audit_anchors
LANGUAGE sql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  INSERT INTO audit_anchors (last_id, last_hash)
  SELECT last_id, last_hash FROM audit_head
  RETURNING *
$$;

-- Runs the check and stores the result (used by the hourly job and the admin page).
CREATE FUNCTION record_audit_verification() RETURNS audit_verifications
LANGUAGE sql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  INSERT INTO audit_verifications (rows_checked, ok, broken_at_id, problem)
  SELECT rows_checked, ok, broken_at_id, problem FROM verify_audit_chain()
  RETURNING *
$$;

RESET ROLE;

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------
REVOKE ALL ON audit_log, audit_head, audit_anchors, audit_verifications FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION audit_row_hash(audit_log), audit_capture(), forbid_audit_change(),
  verify_audit_chain(), verify_audit_anchor(bigint, text), take_audit_anchor(),
  record_audit_verification() FROM PUBLIC;

-- Auditor: reads the whole log and runs the checks. Cannot write anything.
GRANT SELECT ON audit_log, audit_anchors, audit_verifications TO midas_auditor;
GRANT EXECUTE ON FUNCTION verify_audit_chain(), verify_audit_anchor(bigint, text) TO midas_auditor;
-- Admin: sees the log and check results on the dashboard, can run a check.
GRANT SELECT ON audit_log, audit_anchors, audit_verifications TO midas_admin;
GRANT EXECUTE ON FUNCTION verify_audit_chain(), record_audit_verification() TO midas_admin;

-- pgaudit: any statement that changes audit_log (only possible with the trigger switched
-- off) also lands in the server log, a second record outside the table.
GRANT UPDATE, DELETE ON audit_log TO midas_pgaudit;

-- ---------------------------------------------------------------------------
-- Schedule (pg_cron, times in Asia/Manila): check the chain and take an anchor hourly
-- ---------------------------------------------------------------------------
SELECT cron.schedule('midas-audit-verify', '5 * * * *', 'SELECT record_audit_verification()');
SELECT cron.schedule('midas-audit-anchor', '0 * * * *', 'SELECT take_audit_anchor()');

INSERT INTO schema_migrations (name) VALUES ('006_audit_trail');

COMMIT;
