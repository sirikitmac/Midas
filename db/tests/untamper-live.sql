-- untamper-live.sql
-- LIVE defense demo, part 2: puts back exactly what tamper-live.sql changed. The row's
-- contents match its stored hash again, so the next check reports the chain intact.
-- (The tampering itself stays in the pgaudit server log, and in audit_verifications
-- if a check ran while it was tampered.)
\set ON_ERROR_STOP on
BEGIN;
ALTER TABLE audit_log DISABLE TRIGGER audit_log_append_only;
UPDATE audit_log a SET new_data = o.new_data FROM public.tamper_demo_original o WHERE a.id = o.id;
ALTER TABLE audit_log ENABLE TRIGGER audit_log_append_only;
DROP TABLE public.tamper_demo_original;
COMMIT;
SELECT ok, rows_checked, problem FROM verify_audit_chain();
