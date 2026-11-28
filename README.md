# Midas — simulated e-wallet

Frontend for **Midas**, our ITD104 (Database Administration and Security) final project.
Simulated funds only: no real money, no real payment providers, no real personal data.

**Stack:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS v4

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000.

| Route | Screen |
| --- | --- |
| `/` | Welcome |
| `/login` | Login (demo: any email + 8-character password; `admin@…` opens the admin panel) |
| `/dashboard` | Customer home: wallet card stack, balance, activity, quick send, weekly chart |
| `/send` | Send money with keypad, recipient and source wallet (`/send?to=u_2001&amount=150000` prefills) |
| `/admin` | Admin: KPIs, ledger integrity check, audit log, users and roles, alerts, backups |
| `/wallets`, `/activity`, `/security`, `/profile` | Placeholders (not built yet) |

The wallet cards: tap a card behind the front one to switch wallets, tap the front card to flip it.
On `/admin`, **Simulate tamper** then **Run integrity check** demonstrates the tamper-evident audit trail (track T6).

## Project structure

```
src/
  app/
    page.tsx                 Welcome
    login/page.tsx           Login form (mock auth)
    (app)/layout.tsx         Customer shell: sidebar (desktop) + pill nav (mobile)
    (app)/dashboard/         Customer home
    (app)/send/              Send money (SendForm.tsx is the interactive part)
    admin/                   Admin layout, page, IntegrityPanel.tsx
  components/                Logo, Icons, WalletHero (card stack), AppNav, TransactionList
  lib/
    mock-data.ts             ALL fake data lives here, typed like future DB tables
    format.ts                Peso formatting helpers (money is integer centavos)
```

Design tokens (colors, fonts) are in `src/app/globals.css` under `@theme`:
black `ink`, graphite `panel`, primary `blue` (#2E62F5), secondary `lime` (#C6F432).

## Connecting the database

Everything reads from `src/lib/mock-data.ts`. Search the code for `TODO(db)` to find each spot to wire up.

1. Add a Postgres client (`npm i pg` or `postgres`) and put the connection string in `.env.local`
   (`DATABASE_URL=...`). Never commit `.env*` files.
2. Create route handlers or server actions under `src/app/api/...` (login, transfers, admin queries).
3. Replace each mock import with a query. The types in `mock-data.ts` show the columns each screen needs.
4. Keep money as integer centavos (`BIGINT`) or `NUMERIC(18,2)`, never floats.
5. Transfers: one DB transaction, `SELECT ... FOR UPDATE` on both wallets, balanced ledger entries,
   and an idempotency key so a double-click can't post twice.
6. Connect as a least-privilege role per screen (customer / cashier / admin), not as `postgres`.

## Credits

- UI designed and built with AI assistance (Claude by Anthropic). Acknowledged per the ITD104 rubric.
- Icons are hand-drawn inline SVGs; fonts are Inter and Inter Tight from Google Fonts.
