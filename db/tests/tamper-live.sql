-- tamper-live.sql
-- LIVE defense demo, part 1: really tamper with the audit log (committed), so the admin
-- dashboard's "Run integrity check" catches it. Run as postgres (pgAdmin Query Tool,
-- or docker exec). Undo it afterwards with untamper-live.sql.
--
-- Plays an insider with full access: switches the append-only protection off, changes
-- the amount in the newest ledger row of the log, switches the protection back on.
\set ON_ERROR_STOP on

CREATE TABLE IF NOT EXISTS public.tamper_demo_original (id bigint PRIMARY KEY, new_data jsonb NOT NULL);
REVOKE ALL ON public.tamper_demo_original FROM PUBLIC;

BEGIN;
SELECT id AS target FROM audit_log WHERE table_name = 'ledger_entries' ORDER BY id DESC LIMIT 1 \gset
INSERT INTO public.tamper_demo_original SELECT id, new_data FROM audit_log WHERE id = :target ON CONFLICT DO NOTHING;
ALTER TABLE audit_log DISABLE TRIGGER audit_log_append_only;
UPDATE audit_log SET new_data = jsonb_set(new_data, '{amount}', to_jsonb((new_data ->> 'amount')::bigint / 100))
 WHERE id = :target;
ALTER TABLE audit_log ENABLE TRIGGER audit_log_append_only;
COMMIT;

SELECT o.id AS tampered_row, o.new_data ->> 'amount' AS real_amount, a.new_data ->> 'amount' AS amount_now_in_log
  FROM public.tamper_demo_original o JOIN audit_log a USING (id);
\echo 'Now press "Run integrity check" on the admin dashboard.'
