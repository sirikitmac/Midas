# Midas: performance tuning and concurrency (criterion 8)

## Method

1. `pg_stat_statements` and the slow-query log (`log_min_duration_statement = 500ms`) show which queries cost the most.
2. The three queries the app runs most were measured with `EXPLAIN (ANALYZE)`, each run as the role that really runs it (customer queries go through row-level security), median of 5 runs, on the 1M-row ledger.
3. Indexes and a summary table were added (migration 010), and the same queries measured again.

Run it yourself: `docker exec -i -u postgres midas-db psql -d midas -f /tests/perf.sql`. The script drops the indexes inside a transaction that is rolled back, so "before" can be measured at any time. Results: `docs/evidence/perf.txt`.

## Changes and why

| Query | Problem (before) | Change | Why it works |
|---|---|---|---|
| Q1 wallet history: last 20 entries of a wallet | Seq scan of all ~1M ledger rows to find ~100 | Index `(wallet_id, created_at DESC) INCLUDE (amount, transaction_id)` | Finds the wallet's rows directly, already newest-first, stops after 20; index-only scan never touches the table |
| Q2 my balances: sum of each wallet's entries | Seq scan of the whole ledger for 3 wallets | Same index | Sums `amount` straight from the index |
| Q3 admin daily volume, last 30 days | Parallel seq scan of 500k transactions | Index `(created_at) INCLUDE (kind)`: only about 2x, because the query still reads ~16% of the table | |
| Q3, final | | Materialized view `daily_transaction_volume`, refreshed `CONCURRENTLY` by pg_cron every 15 min | The dashboard reads ~40 pre-computed rows; up to 15 minutes stale, which is fine for a report |

Supporting changes: autovacuum triggers earlier on the insert-only ledger (migration 007), which keeps the visibility map current so the index-only scans report `Heap Fetches: 0`; `work_mem = 16MB` keeps report sorts in memory.

**Trade-off:** the two indexes take about 67 MB and add a little work to every insert. For a ledger read far more often than written, that's worth it. They were built `CONCURRENTLY`, so the app kept running.

## Concurrency: two users changing the same record

`db/tests/concurrency.sh` runs these with two real sessions at once (results: `docs/evidence/concurrency.txt`):

| Situation | What happens in Midas | Mechanism |
|---|---|---|
| Two transfers spend the same balance at once | The second waits, then sees the new balance and is refused. Never negative. | `SELECT ... FOR UPDATE` on the wallet rows before reading the balance |
| A to B and B to A at the same moment | Both succeed, no deadlock (40/40) | Wallets are always locked in id order |
| The same request twice (double-click, retry) | One transaction; both requests get its id back | Idempotency key, unique per user, re-checked after locking (migration 011) |
| Read-modify-write on a stored balance (the naive design) | One deposit is lost (shown on a scratch table) | Why Midas never stores balances: they are sums of append-only ledger rows |
| A transaction left open | Cut off after 5 minutes, releasing its locks | `idle_in_transaction_session_timeout` |

Isolation level: the app uses PostgreSQL's default READ COMMITTED; row locks make it safe for money movement without the retries SERIALIZABLE would need.
