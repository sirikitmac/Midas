# Midas database

Self-hosted PostgreSQL 16 in Docker, with TLS, least-privilege roles, row-level security,
a double-entry ledger, and about 1 million rows of synthetic data.

## What's in this folder

| Path | What it is |
| --- | --- |
| `Dockerfile` | PostgreSQL 16 + pgaudit + pg_cron + openssl |
| `docker-compose.yml` | Runs the server as the `midas-db` container |
| `config/postgresql.conf` | Server settings, each change commented with its reason |
| `config/pg_hba.conf` | Who may connect: TLS + SCRAM passwords only |
| `migrations/` | Run automatically, in order, the first time the database is created |
| `seed/seed.sql` | Synthetic data: 5,006 users, ~9,500 wallets, ~1M ledger entries |
| `tests/constraints.sql` | Shows invalid data being rejected (criterion 1) |
| `tests/access.sql` | Shows each role's allowed and denied actions (criterion 3) |
| `scripts/healthcheck.sql` | Server health report (criterion 2) |
| `scripts/gen-certs.sh` | Creates the TLS certificates |
| `run-evidence.ps1` | **Updates an existing database and produces every evidence file** |
| `tests/hardening.sql`, `sqli.sql`, `encryption.sql` | Hardening scan, SQL injection and encryption tests (criteria 4, 5) |
| `tests/audit_tamper.sql`, `scripts/anchor-audit.sh` | Tamper-evident audit trail demo and anchors (T6, criterion 7) |
| `tests/perf.sql`, `tests/concurrency.sh` | Query tuning before/after and concurrency demos (criterion 8) |
| `scripts/backup.sh`, `scripts/restore-drill.sh` | Encrypted backups and the timed restore drill (criterion 6) |

Not in Git (see `.gitignore`): `.env` (passwords), `certs/` (keys), `backups/`.

## First-time setup (Windows, PowerShell)

Run every command from inside this `db` folder: `cd path\to\Midas\db`

**0. Before you start**
- Docker Desktop is running and says "Engine running".
- If an old Windows PostgreSQL service exists (`services.msc` → "postgresql-x64-…"),
  stop it and set it to Manual, or set `DB_PORT=5433` in `.env`.

**1. Passwords**
```powershell
Copy-Item .env.example .env
notepad .env
```
Replace every `change-me-…` with a strong password of your own. If groupmates will connect
over Tailscale, set `DB_BIND_IP` to this PC's Tailscale IP (Tailscale icon → your PC's IP).

**2. Build the image**
```powershell
docker compose build
```

**3. Create the TLS certificates** (put your Tailscale IP at the end, or leave it off)
```powershell
New-Item -ItemType Directory -Force certs | Out-Null
docker compose run --rm --no-deps --entrypoint bash -v "${PWD}\certs:/certs-out" db /scripts/gen-certs.sh 100.x.y.z
```
This writes `ca.crt`, `server.crt` and `server.key` into `certs\`. Never commit them.

**4. Start the server**
```powershell
docker compose up -d
docker compose logs -f db
```
Wait for `database system is ready to accept connections`, then press Ctrl+C.
The first start runs every file in `migrations/` automatically, in order.

**5. Load the synthetic data** (about 15–30 seconds)
```powershell
docker exec -i -u postgres midas-db psql -d midas -f /seed/seed.sql
```
The last lines show the row counts. Save that output as evidence.

`-u postgres` matters: inside the container the superuser may only connect over the local
socket as the `postgres` OS user (`peer` in `pg_hba.conf`). Without it `docker exec` runs as
root and fails with `Peer authentication failed for user "postgres"`.

**6. Run the tests** (save both outputs as evidence)
```powershell
docker exec -i -u postgres midas-db psql -d midas -f /tests/constraints.sql
docker exec -i -u postgres midas-db psql -d midas -f /tests/access.sql
```
Every line should start with `PASS`.

**7. Health check**
```powershell
docker exec -i -u postgres midas-db psql -d midas -f /scripts/healthcheck.sql
```

## Updating an existing database and making the evidence

After `git pull`, from this `db` folder:
```powershell
powershell -ExecutionPolicy Bypass -File .\run-evidence.ps1
```
It adds `MIDAS_DATA_KEY` and `MIDAS_BACKUP_KEY` to `.env` if missing (copy both into a
password manager), restarts the container, applies new migrations, then runs every test,
demo, backup and restore drill and saves each output in `docs\evidence\`. Takes about a
minute or two. Safe to run again. On a brand-new database, run steps 1-5 above first.

Individual demos, for the defense:
```powershell
docker exec -i -u postgres midas-db psql -d midas -f /tests/audit_tamper.sql     # T6 tamper demo
docker exec -u postgres midas-db bash /tests/concurrency.sh                      # two users, same record
docker exec -u postgres midas-db bash /scripts/restore-drill.sh --pitr           # point-in-time restore
docker exec -i -u postgres midas-db psql -d midas -f /tests/hardening.sql       # hardening scan
docker exec -i -u postgres midas-db psql -d midas -c "SELECT * FROM verify_audit_chain();"
```

## Connect with pgAdmin

Register → Server:
- **Host:** `127.0.0.1` on this PC (or the Tailscale IP from another laptop)
- **Port:** `5432` (or your `DB_PORT`)
- **Maintenance database:** `midas`
- **Username:** `postgres` for admin work, or `midas_auditor_user` for read-only checks
- **Parameters tab → SSL mode:** `verify-full`, **Root certificate:** `db\certs\ca.crt`

A connection without SSL is rejected on purpose.

## Demo logins (synthetic data)

All demo accounts use the password `Midas-Demo-2026`:
`andrea@midas.test`, `juan@midas.test`, `mia@midas.test` (customers),
`carla@midas.test` (cashier), `admin@midas.test` (admin).

## How the database is designed

- **Double-entry ledger.** Every movement of money is a `transactions` row plus at least
  two `ledger_entries` rows that sum to zero. A deferred constraint trigger rejects any
  transaction that doesn't balance at COMMIT.
- **Append-only.** Ledger entries can't be updated or deleted; mistakes are fixed with
  `reverse_transaction()`, which posts the opposite entries.
- **Balances are computed** from the ledger (`wallet_balances` view), never stored.
- **Money moves only through functions:** `transfer()` (customers), `cash_in()` and
  `cash_out()` (cashiers), `reverse_transaction()` (admins). Each locks the wallets involved
  in id order (no double-spending, no deadlocks), checks the balance, and uses an
  idempotency key so a double-click posts once.
- **Roles:** `midas_customer`, `midas_cashier`, `midas_admin`, `midas_auditor` (group roles),
  each with one login user created from `.env`. Tables belong to `midas_owner`, which has no
  login. Row-level security limits customers to their own rows.
- **The app sets who is asking** at the start of each transaction:
  `SELECT set_config('app.user_id', '<user id>', true);`

## Starting over

```powershell
docker compose down -v
```
`-v` deletes the database volume, so everything is recreated from the migrations on the
next `docker compose up -d`. Backups in `backups\` are kept.
