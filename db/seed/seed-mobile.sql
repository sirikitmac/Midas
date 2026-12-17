-- seed-mobile.sql
-- Gives every synthetic customer a synthetic, encrypted mobile number (migration 008).
-- The key is read from the container's MIDAS_DATA_KEY (db/.env) and kept in a session
-- setting, so it never appears in the text of the UPDATE (which pgaudit logs).
--
--   docker exec -u postgres midas-db psql -d midas -f /seed/seed-mobile.sql

\set ON_ERROR_STOP on
\set QUIET on
\getenv data_key MIDAS_DATA_KEY
\if :{?data_key}
\else
  \echo 'MIDAS_DATA_KEY is not set in the container (add it to db/.env and run docker compose up -d)'
  \quit
\endif

BEGIN;
SELECT set_config('midas.data_key', :'data_key', true) \g /dev/null
\unset data_key

-- Only customers who don't have one yet, so running this twice changes nothing.
WITH numbers AS (
  SELECT id, '09' || lpad((floor(random() * 1e9))::bigint::text, 9, '0') AS mobile
    FROM users WHERE role = 'customer' AND mobile_enc IS NULL
)
UPDATE users u
   SET mobile_enc   = encrypt_mobile(n.mobile, current_setting('midas.data_key')),
       mobile_last4 = right(n.mobile, 4)
  FROM numbers n
 WHERE u.id = n.id;

SELECT count(*) FILTER (WHERE mobile_enc IS NOT NULL) AS customers_with_encrypted_mobile,
       count(*) FILTER (WHERE role = 'customer')      AS customers
  FROM users;
COMMIT;
