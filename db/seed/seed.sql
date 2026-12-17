-- seed.sql
-- Synthetic data for Midas: no real names, numbers or money (rubric guideline 7).
--   * 1 treasury user + the cash vault wallet
--   * 5 demo accounts you can log in with (password: Midas-Demo-2026)
--   * 5,000 synthetic customers with 1-3 wallets each (~9,500 wallets)
--   * an opening cash-in per wallet + 495,000 transfers  ->  about 1,000,000 ledger entries
--
-- Run once on an empty database, as postgres:
--   docker exec -i midas-db psql -U postgres -d midas -f /seed/seed.sql
--
-- For speed, triggers (including the per-row balance check and foreign-key checks) are
-- switched off inside this one transaction. Every rule they enforce is verified at the
-- end instead, and the whole seed rolls back if anything is wrong.

\set ON_ERROR_STOP on
\timing on

BEGIN;
SET LOCAL session_replication_role = replica;

-- Refuse to run twice.
DO $$
BEGIN
  -- The synthetic merchant and biller accounts from migration 013 don't count.
  IF EXISTS (SELECT 1 FROM users WHERE email NOT LIKE '%@merchants.midas.test') THEN
    RAISE EXCEPTION 'Database already has users; seed only runs on an empty database';
  END IF;
END $$;

-- 1. Treasury + cash vault ------------------------------------------------------------
INSERT INTO users (email, full_name, password_hash, role, created_at)
VALUES ('treasury@midas.test', 'Midas Treasury',
        crypt(gen_random_uuid()::text, gen_salt('bf', 10)), 'system', now() - interval '400 days');

INSERT INTO wallets (user_id, name, wallet_type, created_at)
SELECT id, 'Cash vault', 'system', created_at FROM users WHERE email = 'treasury@midas.test';

-- 2. Demo accounts (bcrypt cost 10, like the real app) -----------------------------------
INSERT INTO users (email, full_name, password_hash, role, created_at)
SELECT email, full_name, crypt('Midas-Demo-2026', gen_salt('bf', 10)), role, now() - interval '380 days'
  FROM (VALUES ('andrea@midas.test', 'Andrea Santos',  'customer'),
               ('juan@midas.test',   'Juan Dela Cruz', 'customer'),
               ('mia@midas.test',    'Mia Reyes',      'customer'),
               ('carla@midas.test',  'Carla Mendoza',  'cashier'),
               ('admin@midas.test',  'System Admin',   'admin')) d(email, full_name, role);

-- 3. 5,000 synthetic customers (cheap bcrypt cost 4, test data only) --------------------
INSERT INTO users (email, full_name, password_hash, role, created_at)
SELECT format('customer%s@midas.test', lpad(g::text, 4, '0')),
       (ARRAY['Andrea','Juan','Mia','Kyle','Carla','Paolo','Rico','Bea','Miguel','Sofia',
              'Gabriel','Isabel','Rafael','Camille','Nathan','Trisha','Joshua','Angela','Marco','Liza'])
         [1 + floor(random() * 20)::int]
       || ' ' ||
       (ARRAY['Santos','Reyes','Cruz','Bautista','Garcia','Mendoza','Torres','Flores','Ramos','Lim',
              'Tan','Villanueva','Aquino','Castillo','Rivera','Navarro','Domingo','Pascual','Salazar','Dizon'])
         [1 + floor(random() * 20)::int],
       crypt('Midas-Demo-2026', gen_salt('bf', 4)),
       'customer',
       now() - (200 + random() * 165) * interval '1 day'
  FROM generate_series(1, 5000) g;

-- 4. Wallets: everyone gets a Main Wallet; ~60% a Savings; ~30% an Allowance ------------
INSERT INTO wallets (user_id, name, wallet_type, created_at)
SELECT u.id, w.name, w.wallet_type, u.created_at + interval '1 hour'
  FROM users u
 CROSS JOIN (VALUES ('Main Wallet', 'spending', 1.0),
                    ('Savings',     'savings',  0.6),
                    ('Allowance',   'budget',   0.3)) w(name, wallet_type, share)
 WHERE u.role = 'customer'
   AND (w.share = 1.0 OR random() < w.share OR u.email = 'andrea@midas.test');

-- 5. Plan every transaction first, then write transactions + ledger entries in bulk -----
CREATE TEMP TABLE seed_plan (
  n      bigint PRIMARY KEY,
  kind   text   NOT NULL,
  from_w bigint NOT NULL,
  to_w   bigint NOT NULL,
  amount bigint NOT NULL,
  at     timestamptz NOT NULL
) ON COMMIT DROP;

-- 5a. Opening cash-in for every customer wallet: PHP 20,000-100,000, a day after it opened.
INSERT INTO seed_plan (n, kind, from_w, to_w, amount, at)
SELECT row_number() OVER (ORDER BY w.id),
       'cash_in',
       (SELECT id FROM wallets WHERE wallet_type = 'system'),
       w.id,
       (2000000 + floor(random() * 8000001))::bigint,
       w.created_at + interval '1 day'
  FROM wallets w
 WHERE w.wallet_type <> 'system';

-- 5b. 495,000 transfers of PHP 1-500 between random customer wallets, over 180 days.
INSERT INTO seed_plan (n, kind, from_w, to_w, amount, at)
WITH w AS (
  SELECT array_agg(id ORDER BY id) AS ids, count(*)::int AS c
    FROM wallets WHERE wallet_type <> 'system'
), start AS (
  SELECT max(n) AS base FROM seed_plan
), picks AS (
  SELECT g AS k,
         1 + floor(random() * w.c)::int       AS i,
         1 + floor(random() * (w.c - 1))::int AS j
    FROM generate_series(1, 495000) g, w
)
SELECT start.base + picks.k,
       'transfer',
       w.ids[picks.i],
       w.ids[CASE WHEN picks.j >= picks.i THEN picks.j + 1 ELSE picks.j END],  -- never the same wallet
       (100 + floor(random() * 49901))::bigint,
       now() - random() * interval '180 days'
  FROM picks, w, start;

INSERT INTO transactions (id, kind, created_by, idempotency_key, created_at)
OVERRIDING SYSTEM VALUE
SELECT p.n,
       p.kind,
       CASE WHEN p.kind = 'cash_in'
            THEN (SELECT id FROM users WHERE email = 'carla@midas.test')
            ELSE fw.user_id END,
       'seed-' || lpad(p.n::text, 8, '0'),
       p.at
  FROM seed_plan p
  JOIN wallets fw ON fw.id = p.from_w;

INSERT INTO ledger_entries (transaction_id, wallet_id, amount, created_at)
SELECT n, from_w, -amount, at FROM seed_plan
UNION ALL
SELECT n, to_w,    amount, at FROM seed_plan;

-- Continue numbering new transactions after the seeded ones.
SELECT setval(pg_get_serial_sequence('transactions', 'id'), (SELECT max(id) FROM transactions));

-- 6. Verify every rule the switched-off triggers would have enforced -----------------------
DO $$
DECLARE
  v_bad bigint;
BEGIN
  SELECT count(*) INTO v_bad FROM (
    SELECT transaction_id FROM ledger_entries
     GROUP BY transaction_id HAVING sum(amount) <> 0 OR count(*) < 2) x;
  IF v_bad > 0 THEN RAISE EXCEPTION 'Seed check failed: % unbalanced transactions', v_bad; END IF;

  SELECT count(*) INTO v_bad FROM ledger_entries le
   WHERE NOT EXISTS (SELECT 1 FROM wallets w WHERE w.id = le.wallet_id)
      OR NOT EXISTS (SELECT 1 FROM transactions t WHERE t.id = le.transaction_id);
  IF v_bad > 0 THEN RAISE EXCEPTION 'Seed check failed: % entries with a missing wallet or transaction', v_bad; END IF;

  SELECT count(*) INTO v_bad FROM wallet_balances
   WHERE wallet_type <> 'system' AND balance < 0;
  IF v_bad > 0 THEN RAISE EXCEPTION 'Seed check failed: % customer wallets below zero', v_bad; END IF;

  RAISE NOTICE 'Seed checks passed: every transaction balanced, no orphans, no negative customer balances';
END $$;

COMMIT;

ANALYZE;

-- 7. Row counts (save this output as evidence) ----------------------------------------------
SELECT 'users' AS table_name, count(*) AS row_count FROM users
UNION ALL SELECT 'wallets', count(*) FROM wallets
UNION ALL SELECT 'transactions', count(*) FROM transactions
UNION ALL SELECT 'ledger_entries', count(*) FROM ledger_entries
ORDER BY 1;
