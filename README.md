<div align="center">

# Midas

**A simulated e-wallet on a self-hosted, hardened PostgreSQL 16 database, with a tamper-evident audit trail.**

ITD104 Database Administration and Security · MSU-IIT · Final project, track T6 (tamper-evident audit trails)

![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)

<img src="docs/screenshots/dashboard.jpg" alt="Midas customer dashboard: wallet cards, balance, quick send, spending breakdown and recent activity" width="100%">

</div>

Every peso in Midas is a balanced pair of ledger entries, every change is written to a SHA-256 hash chain, and the database itself (not the app) decides who may see or move what. All money is simulated and all data is synthetic: no real people, companies or payments.

## Highlights

| | |
|---|---|
| **Double-entry ledger** | Every transaction's entries sum to zero, checked by the database at COMMIT. Balances are computed, never stored. The ledger is append-only: mistakes are reversed, never edited. |
| **Tamper-evident audit trail** | Every change lands in a SHA-256 hash chain with hourly anchors, also copied outside the database. An insider with full superuser access who edits history is caught, even after recomputing every hash. |
| **Least privilege** | Five database roles, one login per app role, row-level security on every customer table, money moved only through checked functions. The app never connects as `postgres`. |
| **Encryption** | TLS 1.2+ required, bcrypt passwords, AES-256 column encryption for mobile numbers (every reveal is logged), encrypted backups. |
| **Backups you can trust** | Base backup + continuous WAL + logical dump. A scripted drill restores into a separate server and compares; point-in-time restore proven. Restore time on the demo laptop: 5.6 s. |
| **Measured tuning** | Wallet history 313× faster, balances 113× faster, admin report ~3,900× faster (EXPLAIN ANALYZE before/after on 1M ledger rows). |

## Screenshots

| Customer | |
|---|---|
| <img src="docs/screenshots/send.jpg" alt="Send money keypad"> | <img src="docs/screenshots/qr-pay.jpg" alt="QR pay to a merchant with slide-to-pay"> |
| **Send money**: keypad, recipients, slide-to-pay over ₱1,000, idempotency key per payment | **Scan & pay**: a merchant payment is a real `transfer()` in the database |
| <img src="docs/screenshots/cards.jpg" alt="Cards and pockets"> | <img src="docs/screenshots/activity.jpg" alt="Activity history"> |
| **Cards & pockets** with monthly spending by category | **Activity**: history straight from the ledger |

| Staff | |
|---|---|
| <img src="docs/screenshots/admin.jpg" alt="Admin overview"> | <img src="docs/screenshots/cashier.jpg" alt="Cashier counter"> |
| **Admin**: KPIs, audit-chain check, audit log, users, alerts, WAL archiving | **Cashier**: cash in and cash out at the counter |

<table>
<tr>
<td width="62%"><img src="docs/screenshots/admin-tamper.jpg" alt="Integrity check catching an edited audit row"></td>
<td><b>Tamper caught live.</b> Someone with superuser access switched off the protection and edited one audit row. <b>Run integrity check</b> recomputes the chain in PostgreSQL and names the exact row.<br><br><img src="docs/screenshots/mobile.jpg" alt="Mobile dashboard" width="70%"></td>
</tr>
</table>

## Tech stack

| Layer | Technology | Used for |
|---|---|---|
| Database | **PostgreSQL 16** in **Docker** (self-hosted) | Ledger, roles, row-level security, functions, triggers |
| Extensions | **pgaudit**, **pg_cron**, **pgcrypto**, **pg_stat_statements** | Audit logging, scheduled jobs, encryption, query statistics |
| Web app | **Next.js 15** (App Router, server actions), **React 19**, **TypeScript** | Customer, cashier and admin screens |
| Styling | **Tailwind CSS 4** | Dark, card-based UI |
| Database driver | **node-postgres** (`pg`), **bcryptjs** | One TLS pool per role; password hashing |
| Tooling | pgAdmin 4, Docker Desktop, detect-secrets | Administration, local hosting, secrets scan |

## How it fits together

```mermaid
flowchart LR
  subgraph Browser
    UI[Customer / cashier / admin screens]
  end
  subgraph "Next.js server"
    SA[Server actions + signed session cookie]
    P1[Pool: midas_customer_app]
    P2[Pool: midas_cashier_app]
    P3[Pool: midas_admin_app]
  end
  subgraph "Docker: midas-db (PostgreSQL 16)"
    F[Money functions<br/>transfer, cash_in, reverse]
    RLS[Row-level security]
    L[(Ledger)]
    A[(Audit hash chain)]
    J[pg_cron: verify chain, vacuum, integrity]
  end
  B[(db/backups<br/>base + WAL + dump, AES-256)]
  UI --> SA
  SA --> P1 & P2 & P3
  P1 & P2 & P3 -- "TLS + SCRAM" --> F & RLS
  F --> L
  L -- trigger --> A
  J --> A
  L -. WAL archive .-> B
```

Every request runs in one transaction that sets `app.user_id`; row-level security and the money functions read it. All SQL uses `$1` parameters.

## Run it

**Needs:** Docker Desktop and Node.js 20+. Full database guide: [`db/README.md`](db/README.md).

```powershell
# 1. Database (in the db folder, PowerShell)
cd db
Copy-Item .env.example .env          # then set the passwords in .env
docker compose build
New-Item -ItemType Directory -Force certs | Out-Null
docker compose run --rm --no-deps --entrypoint bash -v "${PWD}\certs:/certs-out" db /scripts/gen-certs.sh
docker compose up -d
docker exec -i -u postgres midas-db psql -d midas -f /seed/seed.sql      # ~1M synthetic rows

# 2. Every test, demo, backup and restore drill; writes docs/evidence and the app's .env.local
powershell -ExecutionPolicy Bypass -File .\run-evidence.ps1

# 3. App
cd ..
npm install
npm run dev                          # http://localhost:3000
```

If port 5432 is taken (an existing PostgreSQL install), set `DB_PORT` in `db/.env` to a free port such as `15432`.

**Demo accounts** (synthetic), password `Midas-Demo-2026`:

| Account | Role | Opens |
|---|---|---|
| `andrea@midas.test`, `juan@midas.test`, `mia@midas.test` | Customer | `/dashboard` |
| `carla@midas.test` | Cashier | `/cashier` |
| `admin@midas.test` | Admin | `/admin` |

Five wrong passwords lock an account; an admin can unlock it.

## Rubric coverage

| Criterion | What we built | Evidence |
|---|---|---|
| 1 Design and implementation | Double-entry ledger, 13 migrations, constraints the database enforces | [`tests-constraints`](docs/evidence/tests-constraints.txt): 15/15 |
| 2 Administration and configuration | Documented config, pg_cron jobs, healthcheck | [`config-changes.md`](docs/config-changes.md), [`healthcheck`](docs/evidence/healthcheck.txt) |
| 3 Access control | Roles, row-level security, lockout, signed sessions | [`tests-access`](docs/evidence/tests-access.txt): 28/28 |
| 4 Hardening | 26-check scan, SQL injection tests, secrets scan | [`hardening.md`](docs/hardening.md), [`hardening-scan`](docs/evidence/hardening-scan.txt): 25 pass, 1 accepted risk |
| 5 Encryption | TLS, bcrypt, pgcrypto AES-256, encrypted backups | [`tests-encryption`](docs/evidence/tests-encryption.txt) |
| 6 Backup and recovery | Base + WAL + dump, timed full and point-in-time restore | [`backup-recovery.md`](docs/backup-recovery.md), [`restore-drill`](docs/evidence/restore-drill.txt) |
| 7 Auditing and monitoring | pgaudit, server logs, audit chain, dashboard alerts | [`audit-tamper-demo`](docs/evidence/audit-tamper-demo.txt) |
| 8 Performance | Indexes and a summary table from EXPLAIN ANALYZE; concurrency demos | [`performance.md`](docs/performance.md), [`perf`](docs/evidence/perf.txt), [`concurrency`](docs/evidence/concurrency.txt) |
| 9 Innovation (T6) | SHA-256 hash chain, anchors, live tamper detection in the app | [`audit-anchor`](docs/evidence/audit-anchor.txt) |

## Live defense demo

1. Sign in as `admin@midas.test`, press **Run integrity check**: intact.
2. In pgAdmin (as postgres), run [`db/tests/tamper-live.sql`](db/tests/tamper-live.sql): it switches off the append-only protection and edits one amount, as a dishonest insider would.
3. Press **Run integrity check** again: the exact edited row is named, and a high alert appears.
4. Run [`db/tests/untamper-live.sql`](db/tests/untamper-live.sql) and check again: intact. pgaudit's server log still recorded the tampering.

Also worth showing: [`db/tests/concurrency.sh`](db/tests/concurrency.sh) (two users spending the same balance at once) and `restore-drill.sh --pitr` (undoing a mistake at a known time).

## Project structure

```
db/
  docker-compose.yml, Dockerfile     PostgreSQL 16 + pgaudit + pg_cron
  config/                            postgresql.conf and pg_hba.conf, every change explained
  migrations/                        001-013: schema, roles, audit chain, encryption, indexes, ...
  seed/                              ~1M rows of synthetic data
  tests/                             constraints, access, hardening, SQL injection, perf, concurrency, tamper demos
  scripts/                           backup, restore drill, audit anchors, healthcheck, certificates
  run-evidence.ps1                   one command: migrate, test, back up, restore, write evidence
docs/
  evidence/                          outputs of every test and drill
  screenshots/                       the images in this README
  config-changes.md, hardening.md, backup-recovery.md, performance.md
src/
  app/                               screens (customer, cashier, admin, login) and server actions
  components/                        WalletStore (data store backed by the server), cards, slide-to-pay, ...
  lib/                               db.ts (pools per role), session.ts, queries.ts, wallet logic + unit tests
```

**Shown on screen only, not stored yet:** savings goals, card freeze and limit settings, money requests and notifications.

## Team

| Member | Role |
|---|---|
| Sirikit M. Macarambon | |
| Jausten Borromeo | |
| Juhyrah Surigao | |

---

<sub>Simulated funds and synthetic data only. Merchant, biller and customer names are invented.</sub>
