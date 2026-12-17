-- Records one applied migration (used by run-evidence.ps1):  psql -v name=005_x -f ...
SELECT set_config('midas.migration', :'name', false) \g /dev/null
DO $do$
BEGIN
  IF to_regclass('schema_migrations') IS NOT NULL THEN
    INSERT INTO schema_migrations (name) VALUES (current_setting('midas.migration')) ON CONFLICT DO NOTHING;
  END IF;
END
$do$;
