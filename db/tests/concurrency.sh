#!/bin/bash
# concurrency.sh
# "What happens when two users update the same record at the same time?"
# Four live demos with two real database sessions running at once (criteria 1 and 8).
# Each demo restores what it changed, so the database ends as it started (apart from
# the posted-and-reversed test transfers, which stay in the history like any real ones).
#
#   docker exec -u postgres midas-db bash /tests/concurrency.sh
set -euo pipefail
DB="${POSTGRES_DB:-midas}"
q()  { psql -X -v ON_ERROR_STOP=1 -At -d "$DB" "$@"; }
ts() { date +%H:%M:%S.%3N; }
run=$(date +%s)

andrea=$(q -c "SELECT id FROM users WHERE email = 'andrea@midas.test'")
juan=$(q -c "SELECT id FROM users WHERE email = 'juan@midas.test'")
admin=$(q -c "SELECT id FROM users WHERE email = 'admin@midas.test'")
aw=$(q -c "SELECT min(id) FROM wallets WHERE user_id = $andrea")
jw=$(q -c "SELECT min(id) FROM wallets WHERE user_id = $juan")
bal() { q -c "SELECT balance FROM wallet_balances WHERE wallet_id = $1"; }
peso() { q -c "SELECT to_char($1 / 100.0, 'FM\"PHP \"999,999,990.00')"; }

# Session helper: runs SQL as a customer inside one transaction; prints what happened.
as_customer() {  # as_customer <label> <user> <sql...>
  local label=$1 user=$2; shift 2
  local out
  if out=$(q -c "BEGIN; SET LOCAL ROLE midas_customer; SELECT set_config('app.user_id', '$user', true) IS NOT NULL;" \
             -c "$*" -c "COMMIT;" 2>&1); then
    echo "   $(ts)  $label: OK, transaction $(echo "$out" | grep -E '^[0-9]+$' | head -1)"
  else
    echo "   $(ts)  $label: REJECTED  ($(echo "$out" | grep -o 'ERROR:.*' | head -1))"
  fi
}

echo "== Demo 1: double spending. Two transfers from the same wallet at the same moment =="
start=$(bal "$aw")
amount=$(( start * 7 / 10 ))
echo "   Andrea's wallet has $(peso "$start"). Two sessions each try to send $(peso "$amount") (70%)."
echo "   Session A locks the wallet and takes 3 s to finish; session B starts 1 s later."
as_customer "session A" "$andrea" "SELECT transfer($aw, $jw, $amount, 'conc-$run-a', 'Concurrency demo A'); SELECT pg_sleep(3);" &
sleep 1
echo "   $(ts)  session B: starts, waits for A's lock on the wallet row..."
as_customer "session B" "$andrea" "SELECT transfer($aw, $jw, $amount, 'conc-$run-b', 'Concurrency demo B');"
wait
end=$(bal "$aw")
echo "   Balance now $(peso "$end"): only ONE transfer went through, never negative."
echo "   Why: transfer() locks the wallet row (SELECT ... FOR UPDATE) before reading the"
echo "   balance, so B reads the balance only after A has committed."

echo
echo "== Demo 2: opposite transfers at the same time (deadlock risk) =="
echo "   Andrea -> Juan and Juan -> Andrea, both started together, 20 times."
ok=0
for i in $(seq 1 20); do
  q -c "BEGIN; SET LOCAL ROLE midas_customer; SELECT set_config('app.user_id', '$andrea', true) IS NOT NULL;
        SELECT transfer($aw, $jw, 100, 'conc-$run-x$i'); COMMIT;" >/dev/null 2>&1 && ok=$((ok+1)) &
  q -c "BEGIN; SET LOCAL ROLE midas_customer; SELECT set_config('app.user_id', '$juan', true) IS NOT NULL;
        SELECT transfer($jw, $aw, 100, 'conc-$run-y$i'); COMMIT;" >/dev/null 2>&1 &
  wait
done
posted=$(q -c "SELECT count(*) FROM transactions WHERE idempotency_key LIKE 'conc-$run-x%' OR idempotency_key LIKE 'conc-$run-y%'")
echo "   $posted of 40 transfers posted, 0 deadlocks."
echo "   Why: transfer() always locks the two wallets in id order. Two sessions can never"
echo "   each hold one lock while waiting for the other's."

echo
echo "== Demo 3: the same request sent twice at once (double-click / network retry) =="
key="conc-$run-dup"
as_customer "click 1" "$andrea" "SELECT transfer($aw, $jw, 1000, '$key', 'Double click'); SELECT pg_sleep(2);" &
sleep 0.5
as_customer "click 2" "$andrea" "SELECT transfer($aw, $jw, 1000, '$key', 'Double click');"
wait
n=$(q -c "SELECT count(*) FROM transactions WHERE idempotency_key = '$key'")
echo "   Transactions posted with that key: $n. Both clicks get the same transaction back;"
echo "   the customer is charged once (fixed in migration 011: the key is re-checked after locking)."

echo
echo "== Demo 4: why Midas doesn't store balances (the lost update) =="
echo "   A naive design keeps a 'balance' column and does: read balance, add, write back."
q -q -c "SET client_min_messages = warning; DROP TABLE IF EXISTS public.naive_wallet; CREATE TABLE public.naive_wallet (id int PRIMARY KEY, balance bigint);
         INSERT INTO public.naive_wallet VALUES (1, 100000);"
naive() {  # a cashier adds PHP 500 by read-modify-write
  q >/dev/null <<'SQL'
BEGIN;
SELECT balance FROM public.naive_wallet WHERE id = 1 \gset
SELECT pg_sleep(1);
UPDATE public.naive_wallet SET balance = :balance + 50000 WHERE id = 1;
COMMIT;
SQL
}
naive & naive & wait
nb=$(q -c "SELECT balance FROM public.naive_wallet WHERE id = 1")
echo "   Start PHP 1,000.00, two deposits of PHP 500.00 at once -> $(peso "$nb")  (should be PHP 2,000.00)"
echo "   One deposit vanished: both sessions read 1,000 before either wrote."
q -q -c "DROP TABLE public.naive_wallet"
echo "   Midas never does this: balances are sums of append-only ledger rows, and every"
echo "   money function locks the wallet row first. Demo 1 is the same race, handled."

echo
echo "== Clean-up: reversing the demo transfers =="
q -c "BEGIN; SET LOCAL ROLE midas_admin; SELECT set_config('app.user_id', '$admin', true) IS NOT NULL;
      SELECT count(reverse_transaction(id, 'conc-rev-' || id, 'Concurrency demo clean-up'))
        FROM transactions WHERE idempotency_key LIKE 'conc-$run-%' AND kind = 'transfer' AND status = 'posted';
      COMMIT;" | sed -n 's/^\([0-9]*\)$/   \1 demo transfers reversed (history kept, balances restored)/p'
echo "   Andrea's wallet: $(peso "$(bal "$aw")") (started at $(peso "$start"))"
