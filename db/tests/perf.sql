-- perf.sql
-- Performance tuning evidence (criterion 8): the three queries the app runs most, each
-- run as the role that really runs it, WITHOUT the indexes from 010_indexes.sql (dropped
-- inside a transaction that is rolled back) and then WITH them.
--
--   docker exec -i -u postgres midas-db psql -d midas -f /tests/perf.sql

\set ON_ERROR_STOP on
\set QUIET on
\pset footer off

-- Fresh statistics and visibility map, so both runs are planned from the same facts.
VACUUM (ANALYZE) ledger_entries, transactions, wallets;

SELECT id AS andrea FROM users WHERE email = 'andrea@midas.test' \gset
SELECT id AS admin  FROM users WHERE email = 'admin@midas.test'  \gset
SELECT min(id) AS wallet FROM wallets WHERE user_id = :andrea \gset

-- Runs one query 5 times as the given role and app user; returns the median execution
-- time and the plan's main access path.
CREATE FUNCTION pg_temp.measure(p_role text, p_user bigint, p_sql text)
RETURNS TABLE (median_ms numeric, access_path text)
LANGUAGE plpgsql AS $$
DECLARE
  v_plan json;
  v_times numeric[] := '{}';
  v_text text := '';
  r record;
BEGIN
  PERFORM set_config('app.user_id', p_user::text, true);
  EXECUTE format('SET LOCAL ROLE %I', p_role);
  FOR i IN 1..5 LOOP
    EXECUTE 'EXPLAIN (ANALYZE, FORMAT JSON) ' || p_sql INTO v_plan;
    v_times := v_times || (v_plan -> 0 ->> 'Execution Time')::numeric;
  END LOOP;
  FOR r IN EXECUTE 'EXPLAIN (COSTS OFF) ' || p_sql LOOP
    IF v_text = '' AND r."QUERY PLAN" ~ '(Seq Scan|Index Scan|Index Only Scan|Bitmap Heap Scan)( using \S+)? on (ledger_entries|transactions|daily_transaction_volume)' THEN
      v_text := substring(r."QUERY PLAN" from '((Parallel )?(Seq Scan|Index Scan|Index Only Scan|Bitmap Heap Scan)( using \S+)? on (ledger_entries|transactions|daily_transaction_volume))');
    END IF;
  END LOOP;
  RESET ROLE;
  SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY t) INTO median_ms FROM unnest(v_times) t;
  median_ms := round(median_ms, 2);
  access_path := v_text;
  RETURN NEXT;
END;
$$;

SELECT format($q$SELECT le.created_at, le.amount, t.kind, t.note
                  FROM ledger_entries le JOIN transactions t ON t.id = le.transaction_id
                 WHERE le.wallet_id = %s ORDER BY le.created_at DESC LIMIT 20$q$, :wallet) AS q1 \gset
\set q2 'SELECT wallet_id, name, balance FROM wallet_balances ORDER BY wallet_id'
\set q4 'SELECT day, kind, transactions FROM daily_transaction_volume WHERE day >= current_date - 30 ORDER BY 1, 2'
\set q3 'SELECT date_trunc(''day'', created_at) AS day, kind, count(*) FROM transactions WHERE created_at >= now() - interval ''30 days'' GROUP BY 1, 2 ORDER BY 1, 2'

-- BEFORE: the two indexes dropped inside a transaction that is rolled back afterwards.
-- Results are kept in psql variables (\gset), which a ROLLBACK doesn't undo.
BEGIN;
DROP INDEX IF EXISTS ledger_entries_wallet_created_idx;
DROP INDEX IF EXISTS transactions_created_idx;
SELECT median_ms AS b1, access_path AS bp1 FROM pg_temp.measure('midas_customer', :andrea, :'q1') \gset
SELECT median_ms AS b2, access_path AS bp2 FROM pg_temp.measure('midas_customer', :andrea, :'q2') \gset
SELECT median_ms AS b3, access_path AS bp3 FROM pg_temp.measure('midas_admin',    :admin,  :'q3') \gset
\echo
\echo '== Q1 wallet history, plan WITHOUT the index =='
SELECT set_config('app.user_id', :'andrea', true) \g /dev/null
SET LOCAL ROLE midas_customer;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) :q1;
ROLLBACK;

-- AFTER: the rollback brought the indexes back.
SELECT median_ms AS a1, access_path AS ap1 FROM pg_temp.measure('midas_customer', :andrea, :'q1') \gset
SELECT median_ms AS a2, access_path AS ap2 FROM pg_temp.measure('midas_customer', :andrea, :'q2') \gset
SELECT median_ms AS a3, access_path AS ap3 FROM pg_temp.measure('midas_admin',    :admin,  :'q3') \gset
SELECT median_ms AS a4, access_path AS ap4 FROM pg_temp.measure('midas_admin',    :admin,  :'q4') \gset
\echo
\echo '== Q1 wallet history, plan WITH the index =='
BEGIN;
SELECT set_config('app.user_id', :'andrea', true) \g /dev/null
SET LOCAL ROLE midas_customer;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) :q1;
ROLLBACK;

\echo
\echo '== Summary: median of 5 runs, milliseconds =='
\pset format aligned
SELECT query, before_ms, after_ms,
       round(before_ms / NULLIF(after_ms, 0), 1) || 'x' AS faster,
       before_path, after_path
  FROM (VALUES
    ('Q1 wallet history (customer)',     :b1::numeric, :a1::numeric, :'bp1', :'ap1'),
    ('Q2 my wallet balances (customer)', :b2::numeric, :a2::numeric, :'bp2', :'ap2'),
    ('Q3 daily volume, 30 days (admin)', :b3::numeric, :a3::numeric, :'bp3', :'ap3'),
    ('Q3 from the summary table',        :b3::numeric, :a4::numeric, :'bp3', :'ap4')
  ) v(query, before_ms, after_ms, before_path, after_path);

\echo
\echo '== Index sizes (the cost of the speed-up) =='
SELECT indexrelid::regclass AS index, pg_size_pretty(pg_relation_size(indexrelid)) AS size
  FROM pg_index WHERE indexrelid IN ('ledger_entries_wallet_created_idx'::regclass, 'transactions_created_idx'::regclass);
