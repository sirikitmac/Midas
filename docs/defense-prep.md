# Midas: project context and defense prep

Everything the group needs to explain, demo and defend Midas. Read it top to bottom once, then use the Q&A section to practise.

- **Course:** ITD104 Database Administration and Security, MSU-IIT
- **Team:** Sirikit M. Macarambon, Jausten Borromeo, Juhyrah Surigao
- **Project:** Midas, a simulated e-wallet. Domain D7 (cooperatives / microfinance), fallback D3 (e-commerce / payments)
- **Innovation track:** T6, tamper-evident audit trails
- **Repo:** https://github.com/sirikitmac/Midas (branch `main`)
- **Report (draft):** Claude Doc "Midas — ITD104 Final Project Report"
- **Data:** synthetic only. No real people, companies, money or personal data.

---

## 1. The one-minute pitch

Midas is a simulated e-wallet where the **database itself** guarantees the money is right and the history is honest.

1. **Every peso is a balanced pair of ledger entries.** Money can only move, never appear or vanish. The database rejects any transaction that doesn't sum to zero.
2. **The database decides who sees what.** Each role logs in as its own low-privilege user, and row-level security stops a customer from seeing anyone else's data, even if the app has a bug.
3. **History can't be changed secretly.** Every change goes into a SHA-256 hash chain. Even the superuser can't edit a row without the integrity check naming that exact row.

It runs self-hosted in Docker on our laptop, hardened, encrypted, backed up, and measured.

---

## 2. What we built, by rubric criterion

| # | Criterion | What we built | Proof (in `docs/evidence/`) |
|---|---|---|---|
| 1 | Design and implementation | Double-entry ledger (users, wallets, transactions, ledger_entries); money in BIGINT centavos; balance check at COMMIT; append-only ledger; reversals instead of edits; 13 migrations; ~1M synthetic rows | `tests-constraints.txt` 15/15, `seed-row-counts.txt` |
| 2 | Administration and configuration | Every non-default setting written down with a reason; pg_cron jobs (hourly chain check and anchor, nightly vacuum and integrity check, 15-min report refresh); healthcheck script | `docs/config-changes.md`, `healthcheck.txt` |
| 3 | Access control | 5 roles (customer, cashier, admin, auditor, pgaudit marker); one login per app role, expiring, connection-limited; row-level security; lockout after 5 failed logins; signed session cookie | `tests-access.txt` 28/28 |
| 4 | Hardening | 26-check CIS-style scan, SQL injection tests, secrets scan over all of Git history; 5 findings fixed | `hardening-scan.txt` (25 pass, 1 accepted risk, 0 fail), `tests-sqli.txt`, `secrets-scan.txt`, `docs/hardening.md` |
| 5 | Encryption | TLS 1.2+ required; bcrypt app passwords; SCRAM DB passwords; pgcrypto AES-256 on mobile numbers (every reveal logged); AES-256 backups | `tests-encryption.txt` |
| 6 | Backup and recovery | Base backup + continuous WAL + logical dump, encrypted, checksummed, 7 kept; scripted restore drill; point-in-time restore | `backup.txt`, `restore-drill.txt` (5.6 s), `restore-drill-pitr.txt` (4.5 s), `docs/backup-recovery.md` |
| 7 | Auditing and monitoring | Server log (logins, DDL, slow queries, lock waits), pgaudit, the audit hash chain, admin dashboard alerts | `audit-tamper-demo.txt`, `audit-anchor.txt` |
| 8 | Performance | Indexes and a summary table chosen from EXPLAIN ANALYZE; concurrency demos | `perf.txt`, `concurrency.txt`, `docs/performance.md` |
| 9 | Innovation (T6) | SHA-256 hash chain with hourly anchors (also copied outside the DB), verify function, live tamper detection in the admin UI | all of 7 + the live demo |
| 10 | Documentation | README with screenshots, db/README, docs/*.md, report | |
| 11 | Defense | Individual: everyone must be able to explain sections 1, 4 and 6 of this file | |

---

## 3. Key numbers (from our laptop's final run)

| What | Number |
|---|---|
| Data | 5,014 users (incl. 8 synthetic merchants/billers), 9,609 wallets, 504,608 transactions, 1,009,216 ledger entries |
| Constraint tests | 15 / 15 pass |
| Access tests | 28 / 28 pass |
| Hardening scan | 25 pass, 1 accepted risk (WARN), 0 fail |
| App end-to-end test | 24 / 24 pass |
| Full restore | 5.6 s (target RTO 30 min) |
| Point-in-time restore | 4.5 s |
| Worst-case data loss | 5 min (`archive_timeout`; target RPO 15 min) |
| Q1 wallet history | 59.6 ms → 0.19 ms (313×) |
| Q2 my balances | 69.2 ms → 0.61 ms (113×) |
| Q3 admin report, index only | 39.3 ms → 47.9 ms (0.8×, no help) |
| Q3 admin report, summary table | 39.3 ms → 0.01 ms (~3,900×) |
| Concurrency | 40 / 40 opposite transfers, 0 deadlocks |

---

## 4. How the main pieces work (explain these in your own words)

### Double-entry ledger
- A transfer of ₱250 from Andrea to Juan = one `transactions` row + two `ledger_entries`: −25000 (Andrea's wallet) and +25000 (Juan's). Amounts are centavos.
- A **deferred constraint trigger** checks at COMMIT that each transaction's entries sum to 0 and there are at least 2. Unbalanced = whole transaction rejected.
- **Balance = SUM of the wallet's entries** (`wallet_balances` view). No stored balance column.
- The ledger is **append-only**: UPDATE / DELETE / TRUNCATE are blocked by triggers. A mistake is undone by `reverse_transaction()`, which posts the opposite entries.

### Money moves only through functions
`transfer()`, `cash_in()`, `cash_out()`, `reverse_transaction()` are **SECURITY DEFINER** (they run as the owner, so app roles need no INSERT on the ledger). Each one:
1. checks the caller's role and that their account is active,
2. checks the idempotency key (a retry returns the first result),
3. **locks both wallets in id order** (`SELECT … FOR UPDATE`),
4. checks the key again (two clicks at once), ownership, status and balance,
5. writes balanced entries.
Their `search_path` is pinned so nobody can trick them with a look-alike table or function.

### Access control
- Tables belong to `midas_owner`, which **cannot log in**. The app never uses `postgres`.
- The app has 3 connection pools: `midas_customer_app`, `midas_cashier_app`, `midas_admin_app`, each with only its role's rights.
- Each request: `BEGIN` → `set_config('app.user_id', <id>, true)` → queries → `COMMIT`. Row-level security policies compare rows with `app_user_id()`, so a customer's `SELECT * FROM wallets` returns only their wallets.
- Login: bcrypt compare in the app; `record_login()` counts failures; 5 in a row → `locked`.
- Session: HMAC-signed, HTTP-only cookie. Editing it (e.g. role → admin) breaks the signature → back to login (tested).

### Tamper-evident audit trail (our T6 innovation)
- A trigger writes one `audit_log` row for every change to users, wallets, transactions and ledger entries: who, when, from where, old and new values (password hashes and ciphertext redacted).
- Each row stores `row_hash = sha256(prev_hash + its contents)`. So each row depends on every row before it.
- `audit_head` holds the newest hash; every writer locks it, so rows chain in one strict order.
- `audit_log` is append-only for everyone.
- **Anchors:** every hour pg_cron saves the newest hash; `anchor-audit.sh` also copies it **outside** the database.
- `verify_audit_chain()` recomputes every hash, checks every link, the head and every anchor, and returns the first broken row.

Three attacks it catches (demo file `db/tests/audit_tamper.sql`):
1. Edit the log directly → **blocked** (append-only).
2. Disable the trigger and edit a row → **caught**: that row's contents no longer match its hash.
3. Also recompute all later hashes → **caught**: the earlier anchor no longer matches. pgaudit also logged the DISABLE TRIGGER.

Honest limit: it **detects** changes, it doesn't prevent or undo them (backups undo). Someone who controls every outside copy of the anchors too could hide it. Future work: publish anchors to OpenTimestamps.

### Encryption
- In transit: TLS 1.2+, our own CA, the app verifies the server certificate (`verify-full`).
- Passwords: bcrypt (one-way). A CHECK constraint rejects anything that isn't a bcrypt/Argon2 hash.
- Mobile numbers: `pgp_sym_encrypt` AES-256. Key lives in `db/.env` and the app's environment, **never in the DB or Git**, sent as a `$1` parameter so it never appears in logs. Only last 4 digits are plain. An admin reveal needs a reason and is chained into the audit log.
- Backups: AES-256 with `MIDAS_BACKUP_KEY`.

### Backups
- Daily base backup (`pg_basebackup`) + continuous WAL archive + daily logical dump, all encrypted, each with a SHA-256 checksum, newest 7 kept.
- Restore drill: checks the checksum, decrypts, starts a **second server** on port 5499, replays WAL, then compares counts, the ledger total (must be 0), and re-verifies the audit chain in the copy.
- PITR drill: notes time T, makes 3 transfers, restores to T, and the copy must not have them.

### Performance
- Index `ledger_entries (wallet_id, created_at DESC) INCLUDE (amount, transaction_id)`: finds one wallet's rows among 1M, already newest-first, and index-only (never touches the table).
- The admin report reads ~16% of the table, so an index didn't help (0.8×). We built a **materialized view** refreshed CONCURRENTLY every 15 minutes → ~3,900× faster. Trade-off: up to 15 minutes stale, fine for a report.
- Autovacuum tuned to run earlier on the insert-only ledger, which keeps index-only scans working.

---

## 5. Bugs and findings we caught (great defense stories)

| Found by | Problem | Fix |
|---|---|---|
| Testing a real customer transfer | The balance check ran with the customer's rights; RLS hid the other person's ledger row, so **every customer transfer failed at COMMIT** | Check runs as the owner (migration 005) + a test that fails if it comes back |
| Concurrency demo 3 | A double-click raced past the idempotency check; the second click got an error (still charged once) | Re-check the key after locking (migration 011) |
| Hardening scan | `pg_stat_statements` readable by every role: anyone could read other users' SQL | Revoked from PUBLIC (migration 009) |
| Reviewing logging | Slow-query log would print bind parameters, including the encryption key | `log_parameter_max_length = 0` |
| Setting up pg_cron | It logs in over the network, which would need a stored superuser password | `cron.use_background_workers = on` |
| Laptop perf run | The report index alone made it slower (0.8×) | Summary table instead |

The point to make: **we tested, found real problems, and fixed them with evidence.**

---

## 6. Demo script (about 5 minutes)

Before the defense: laptop charged, Docker Desktop open (midas-db green), `npm run dev` running, pgAdmin connected (port 15432), browser at http://localhost:3000.

1. **Customer** (`andrea@midas.test` / `Midas-Demo-2026`): show the dashboard, send ₱50 to Juan, pay a QR merchant. "Each of these is a real `transfer()` in PostgreSQL."
2. **pgAdmin**: `SELECT * FROM ledger_entries ORDER BY id DESC LIMIT 4;` shows the −/+ pair summing to zero.
3. **Lockout**: sign in as `mia@midas.test` with a wrong password 5 times → locked.
4. **Admin** (`admin@midas.test`): mia appears locked with an alert; the audit log shows each failed attempt. Press **Run integrity check** → intact.
5. **Tamper live**: in pgAdmin run `db/tests/tamper-live.sql`. Press **Run integrity check** → it names the exact edited row, plus a high alert.
6. Run `db/tests/untamper-live.sql`, check again → intact. Unlock mia.
7. If time allows: `docker exec -u postgres midas-db bash /tests/concurrency.sh` (two users, same money) or `bash /scripts/restore-drill.sh --pitr`.

If something breaks: the evidence files in `docs/evidence/` show every test already passed.

---

## 7. Likely defense questions and answers

**What happens when two users update the same record at the same time?**
`transfer()` locks the wallet rows with `SELECT … FOR UPDATE` before reading the balance. The second session waits until the first commits, then reads the new balance and is refused if it's not enough. Demo 1 in `concurrency.sh` shows it. We lock wallets in id order so opposite transfers can't deadlock (40/40, 0 deadlocks).

**Why not store a balance column?**
Two deposits at the same time with read-then-write lose one (demo 4 shows ₱1,500 instead of ₱2,000). A sum of append-only entries can't drift, and the index makes it fast (0.6 ms).

**Why double-entry?**
Money can only move between wallets, never be created. The database proves it: the ledger total is always 0, checked nightly.

**Why integers and not decimals/floats?**
Floats can't store 0.10 exactly. BIGINT centavos never round.

**How does the database know which customer is asking?**
The app sets `app.user_id` at the start of each transaction (local to it). RLS policies and the money functions read it.

**Can an admin change a balance?**
No. Admins have no INSERT/UPDATE on the ledger. They can only post a reversal, which is itself recorded and chained.

**What stops SQL injection?**
Every query uses `$1` parameters, and all money movement is in functions. `tests-sqli.txt`: 6 payloads into every input function, all treated as plain data.

**Where is the encryption key? What if someone steals a backup?**
The key is only in `db/.env` and the app's environment, not in the DB or Git. A stolen backup is AES-256 encrypted and the mobile numbers inside are ciphertext.

**What's your RPO and RTO and how do you know?**
RPO 15 min (worst case 5 min because WAL is forced out every 5 min). RTO 30 min target; the drill measured 5.6 s. The drill compares the restored copy with the live one and re-verifies the audit chain.

**How do you know a backup isn't corrupt?**
SHA-256 checksum checked before restore, data checksums on every page, and the drill proves the copy matches.

**A DBA could just disable your trigger. So what's the point?**
They can change data, but they can't hide it. The hash breaks at that row; if they recompute every hash, the anchor saved earlier (and copied outside the DB) no longer matches; and pgaudit logs the DISABLE TRIGGER in the server log.

**Why not blockchain?**
We need tamper *evidence* inside one organisation, not consensus between strangers. A hash chain plus external anchors gives the same evidence without the cost. Publishing anchors to a public timestamp service is the next step.

**Why self-hosted and not Supabase?**
The course grades us on configuring, hardening and backing up the server ourselves. A hosted service hides those parts.

**Why is there one WARN in the hardening scan?**
`postgres` can still log in over TLS for pgAdmin. Accepted risk: the port is on 127.0.0.1 only, TLS + SCRAM required, logins logged. Production fix: a named DBA role and `hostssl all postgres 0.0.0.0/0 reject`.

**Why didn't the index fix the admin report?**
It reads ~16% of the table; an index helps only when you read a small slice. We pre-computed it in a summary table refreshed every 15 minutes.

**What would you do with more time?**
Savings goals and card settings in the database (they're on-screen only now), anchors to OpenTimestamps, a read replica, Tailscale group access, a named DBA role.

---

## 8. Running it (laptop)

Where everything is:

| Thing | Location |
|---|---|
| Project | `C:\Users\sirik\Downloads\Midas` |
| Database | Docker container `midas-db`, port **15432** on 127.0.0.1 (5432 and 5433 were taken on the laptop) |
| Passwords and keys | `db\.env` (gitignored, never commit, keep a copy in a password manager) |
| App settings | `.env.local` (made by `run-evidence.ps1`) |
| App | `npm run dev` → http://localhost:3000 |
| Demo accounts | `andrea@`, `juan@`, `mia@` (customer), `carla@` (cashier), `admin@` `midas.test`, password `Midas-Demo-2026` |
| pgAdmin | Host 127.0.0.1, port 15432, db `midas`, user `postgres`, for the password, use the POSTGRES_PASSWORD line in `db\.env`, SSL `verify-full`, root cert `db\certs\ca.crt` |

Daily start: open Docker Desktop (midas-db starts by itself), then in the project folder `npm run dev`.

Re-run every test and refresh evidence: `cd db` then `powershell -ExecutionPolicy Bypass -File .\run-evidence.ps1`.

Use **PowerShell**, not Git Bash, for the commands in this file. In Git Bash, `.\script.ps1` loses its backslash.

### Troubleshooting

| Symptom | Fix |
|---|---|
| "ports are not available" | Change `DB_PORT` in `db\.env` to a free port, `docker compose up -d` |
| "Peer authentication failed" | Add `-u postgres` to `docker exec` |
| Account locked during practice | Admin page → Unlock, or `docker exec -i -u postgres midas-db psql -d midas -c "UPDATE users SET status='active', failed_logins=0 WHERE email='admin@midas.test';"` |
| `git pull` blocked by package-lock.json | `git checkout -- package-lock.json`, then pull |
| App says it can't reach the database | Docker Desktop open? `docker ps` shows midas-db? |
| Vercel shows the screens but login fails | Expected: Vercel can't reach a database on the laptop. Demo locally. |

---

## 9. Who should know what

Everyone: sections 1, 4 (double-entry, access control, audit chain) and the concurrency answer. The panel can ask anyone.

| Member | Suggested focus |
|---|---|
| Sirikit | Database design, security, audit chain, backups, running the demo |
| Jausten | App design and frontend, how the screens call the database |
| Juhyrah | _to decide: e.g. documentation, performance and evidence, Q&A on backups_ |

(Fill in real contributions in the report's team table and the README.)

---

## 10. Still to do

- [ ] Fill in each member's contributions (report + README)
- [ ] Confirm self-hosting with the professor; submit the proposal (D7 or D3 + T6)
- [ ] Everyone practises the demo script once and the Q&A
- [ ] Save `MIDAS_DATA_KEY` and `MIDAS_BACKUP_KEY` in a password manager
- [ ] Optional: Tailscale so groupmates can connect; savings goals in the DB; `npm audit` warnings
