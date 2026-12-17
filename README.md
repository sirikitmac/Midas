# Midas — simulated e-wallet

Our ITD104 (Database Administration and Security) final project: a simulated e-wallet on a
self-hosted, hardened PostgreSQL 16 database, with a tamper-evident audit trail (track T6).
Simulated funds and synthetic data only: no real money, payment providers or personal data.

**Stack:** PostgreSQL 16 in Docker (pgaudit, pg_cron, pgcrypto) · Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · node-postgres

| Folder | What |
| --- | --- |
| `db/` | The database: Docker setup, config, migrations, seed, tests, backup scripts. Start with [`db/README.md`](db/README.md). |
| `docs/` | Write-ups for the report: config changes, hardening, backup and recovery, performance. `docs/evidence/` holds test outputs. |
| `src/` | The web app. |

## Run the app

The database must be running first (`db/README.md`). Then, from this folder:

```powershell
npm install
Copy-Item .env.example .env.local
notepad .env.local      # the three passwords from db\.env, and a random SESSION_SECRET
npm run dev
```

Open http://localhost:3000. Demo accounts (synthetic), password `Midas-Demo-2026`:

| Account | Role | Lands on |
| --- | --- | --- |
| `andrea@midas.test`, `juan@midas.test`, `mia@midas.test` | customer | `/dashboard` |
| `carla@midas.test` | cashier | `/cashier` |
| `admin@midas.test` | admin | `/admin` |

| Route | Screen | Database |
| --- | --- | --- |
| `/login` | Sign in: bcrypt check, 5 failures lock the account | `get_login` / `record_login` |
| `/dashboard` | Wallet cards, balances, quick send, cash-in/bills actions, spending breakdown, activity | `customerSnapshot()` as `midas_customer_app`, row-level security |
| `/send` | Send money (keypad, slide-to-pay over ₱1,000, find by email) | `transfer()` with an idempotency key |
| `/qr` | Scan & pay a merchant, or show your own QR | `transfer()` to a synthetic merchant account (migration 013) |
| Bills (dashboard) | Pay a biller | `transfer()` to a synthetic biller account, category `bills` |
| `/activity`, `/profile`, `/wallets`, `/security` | History, profile, cards and pockets, security | From the same snapshot |
| `/cashier` | Find a customer, record cash in / cash out | `cash_in()` / `cash_out()` as `midas_cashier_app` |
| `/admin` | KPIs, **audit chain integrity check**, audit log, users (lock / unlock / disable / add), alerts, WAL archiving | `midas_admin_app` |

**Shown on screen only, not stored yet:** savings goals, card freeze / daily limit / virtual card
settings, money requests, notifications. Customers can't cash in or out from the app; the
cashier records it at the counter, as in a real e-wallet's partner outlets.

**How the app talks to the database** (`src/lib/db.ts`): one connection pool per role, each
logging in as that role's own least-privilege user over TLS (verify-full). Every request is one
transaction that first sets `app.user_id`, which row-level security and the money functions
read. All SQL uses `$1` parameters. Sessions are an HMAC-signed, HTTP-only cookie
(`src/lib/session.ts`); a forged or edited cookie is rejected.

The app reaches the database on the PC it runs on (or over Tailscale), so run it locally for the
demo; a Vercel deployment can show the screens but can't reach the database.

## Defense demo: catching a tamper live

1. Sign in as `admin@midas.test`, press **Run integrity check**: intact.
2. In pgAdmin (as postgres), run `db/tests/tamper-live.sql`. It switches off the append-only
   protection and changes one amount in the audit log, as a dishonest insider would.
3. Press **Run integrity check** again: it reports the exact row whose contents no longer match its hash.
4. Run `db/tests/untamper-live.sql`, check again: intact. pgaudit's server log still shows the tampering.

## Project structure

```
src/
  app/
    actions.ts               Server actions: login, send money, integrity check, lock/unlock, cash in/out
    login/                   Sign-in
    (app)/                   Customer screens; the layout loads the customer's data into WalletStore
    cashier/                 Cashier counter
    admin/                   Admin dashboard, IntegrityPanel, UserStatusButton
  components/                WalletStore (client store backed by the server actions), WalletHero, CardCarousel,
                             SlideToPay, CelebratoryReceipt, SpendingRing, SavingsGoalsPanel, AppNav, …
  lib/
    db.ts                    Pools per role, withUser() transaction helper, safe error messages
    session.ts               Signed session cookie, requireRole()
    queries.ts               Read queries per screen
    mock-data.ts             Types the screens use; sample lists for merchants, billers, savings goals
    wallet-logic.ts          Pure helpers (peso parsing, filters, pagination) + their unit tests
    format.ts                Peso formatting
db/                          See db/README.md
```

Design tokens (colors, fonts) are in `src/app/globals.css` under `@theme`:
black `ink`, graphite `panel`, primary `blue` (#2E62F5), secondary `lime` (#C6F432).
