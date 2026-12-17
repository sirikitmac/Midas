/**
 * Read queries for each screen. Each runs as the role of the screen that needs it, so
 * the database's own permissions and row-level security decide what comes back.
 */
import { num, withUser } from "./db";
import type { Session } from "./session";
import type { AppUser, AuditLogEntry, Contact, Transaction, TxCategory, TxKind, Wallet } from "./mock-data";

const THEMES: Wallet["theme"][] = ["blue", "graphite", "lime"];
const TYPE_LABEL: Record<string, Wallet["type"]> = { spending: "Spending", savings: "Savings", budget: "Budget" };
const CARD_KIND: Record<string, Wallet["cardKind"]> = { spending: "physical", budget: "virtual", savings: "pocket" };
const CATEGORIES: TxCategory[] = ["food", "transport", "shopping", "bills", "transfer", "income"];
const MERCHANT_DOMAIN = "@merchants.midas.test";

function initials(name: string) {
  const parts = name.replace(/[^\p{L}\s]/gu, " ").trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "•";
}

type ActivityRow = {
  transaction_id: string; created_at: Date; kind: string; status: string; note: string | null;
  wallet_id: string; wallet_name: string; amount: string; counterparty: string | null;
};

/** One ledger entry of the customer, in the shape the screens use. */
function toTransaction(r: ActivityRow): Transaction {
  const amount = num(r.amount);
  const own = (r.counterparty ?? "").includes("↔");
  // Payments from the app carry their category in the note (e.g. "food", "bills").
  const noteCategory = CATEGORIES.find((c) => c === r.note);
  let kind: TxKind;
  if (r.kind === "cash_in" || r.kind === "cash_out") kind = r.kind;
  else if (own || r.kind === "reversal") kind = "transfer";
  else if (noteCategory === "bills" && amount < 0) kind = "bill";
  else kind = amount < 0 ? "sent" : "received";
  const category: TxCategory =
    noteCategory ?? (r.kind === "cash_in" || amount > 0 ? "income" : "transfer");
  const counterparty = r.counterparty ?? "Midas";
  const note = r.note && !noteCategory && !own && r.kind === "transfer" ? ` · ${r.note}` : "";
  return {
    id: r.transaction_id,
    kind,
    category,
    counterparty: counterparty + note,
    initials: r.kind === "cash_in" || r.kind === "cash_out" ? "₱" : r.kind === "reversal" ? "↺" : initials(counterparty),
    walletName: r.wallet_name.replace(/ Wallet$/, ""),
    amount,
    createdAt: new Date(r.created_at).toISOString(),
    status: r.status === "reversed" ? "reversed" : "posted",
  };
}

function toWallet(r: Record<string, unknown>, i: number): Wallet {
  const walletNo = String(r.wallet_no);
  const type = String(r.wallet_type);
  return {
    id: String(r.wallet_id),
    name: String(r.name),
    type: TYPE_LABEL[type] ?? "Spending",
    cardKind: CARD_KIND[type] ?? "physical",
    last4: walletNo.slice(-4),
    balance: num(r.balance),
    openedAt: new Date(r.created_at as Date).toISOString(),
    theme: THEMES[i % THEMES.length],
    frozen: r.status === "frozen",
    // Card settings are not in the database yet: sensible defaults the screens can show.
    dailyLimit: 5_000_000,
    pin: "••••",
  };
}

const TONES: Contact["tone"][] = ["blue", "violet", "green", "amber", "rose"];
function toContact(r: Record<string, unknown>, i: number): Contact {
  const name = String(r.full_name);
  return { id: String(r.wallet_id), name, handle: `Wallet ••${String(r.wallet_id).slice(-4)}`, initials: initials(name), tone: TONES[i % TONES.length] };
}

export type Me = { id: string; name: string; firstName: string; email: string; handle: string; role: string; walletNo: string };

/** Everything the customer screens show, in one transaction as the customer role. */
export async function customerSnapshot(s: Session) {
  return withUser("customer", s.userId, async (db) => {
    const me = await db.query("SELECT id, full_name, email, role FROM users WHERE id = $1", [s.userId]);
    const wallets = await db.query(
      `SELECT b.wallet_id, b.name, b.wallet_no, b.wallet_type, b.status, b.balance, w.created_at
         FROM wallet_balances b JOIN wallets w ON w.id = b.wallet_id
        WHERE b.wallet_type <> 'system' AND b.status <> 'closed'
        ORDER BY b.wallet_id`,
    );
    const activity = await db.query<ActivityRow>("SELECT * FROM my_activity($1)", [50]);
    const recipients = await db.query("SELECT wallet_id, full_name FROM my_recent_recipients($1)", [8]);
    // Money out per day, last 7 days, not counting moves between the customer's own wallets.
    const week = await db.query(
      `SELECT d::date AS day, COALESCE(sum(-le.amount), 0)::bigint AS out
         FROM generate_series(current_date - 6, current_date, interval '1 day') d
         LEFT JOIN ledger_entries le
           ON le.wallet_id IN (SELECT id FROM wallets WHERE user_id = app_user_id())
          AND le.amount < 0 AND le.created_at >= d AND le.created_at < d + interval '1 day'
          AND NOT EXISTS (SELECT 1 FROM ledger_entries o JOIN wallets ow ON ow.id = o.wallet_id
                           WHERE o.transaction_id = le.transaction_id AND o.amount > 0 AND ow.user_id = app_user_id())
        GROUP BY d ORDER BY d`,
    );
    const u = me.rows[0];
    const email = String(u.email);
    const walletRows = wallets.rows.map(toWallet);
    return {
      me: {
        id: String(u.id),
        name: String(u.full_name),
        firstName: String(u.full_name).split(" ")[0],
        email,
        handle: `@${email.split("@")[0]}`,
        role: String(u.role),
        walletNo: String(wallets.rows[0]?.wallet_no ?? ""),
      } satisfies Me,
      wallets: walletRows,
      transactions: activity.rows.map(toTransaction),
      contacts: recipients.rows.map(toContact),
      weeklySpending: week.rows.map((r) => ({
        day: new Date(r.day).toLocaleDateString("en-PH", { weekday: "narrow", timeZone: "UTC" }),
        amount: num(r.out),
      })),
    };
  });
}
export type CustomerSnapshot = Awaited<ReturnType<typeof customerSnapshot>>;

export { MERCHANT_DOMAIN };

/* ------------------------------------------------------------------ */
/* Admin                                                               */
/* ------------------------------------------------------------------ */

export type AuditRow = AuditLogEntry & { detail: string };
export async function adminOverview(s: Session) {
  return withUser("admin", s.userId, async (db) => {
    const kpi = await db.query(
      `SELECT (SELECT count(*) FROM users WHERE role <> 'system') AS users,
              (SELECT count(*) FROM users WHERE status = 'locked') AS locked,
              (SELECT count(*) FROM users WHERE failed_logins > 0) AS with_failures,
              (SELECT COALESCE(sum(failed_logins), 0) FROM users) AS failed_logins,
              (SELECT count(*) FROM transactions WHERE created_at >= current_date) AS tx_today,
              (SELECT count(*) FROM ledger_entries) AS ledger_entries,
              (SELECT -COALESCE(sum(le.amount), 0) FROM ledger_entries le
                 JOIN wallets w ON w.id = le.wallet_id WHERE w.wallet_type = 'system') AS funds_held,
              (SELECT count(*) FROM audit_log) AS audit_rows`,
    );
    const audit = await db.query(
      `SELECT a.id, a.occurred_at, a.action, a.table_name, a.row_id, a.db_user, host(a.client_addr) AS ip,
              a.new_data, a.old_data, a.row_hash, a.prev_hash, u.email
         FROM audit_log a LEFT JOIN users u ON u.id = a.app_user_id
        ORDER BY a.id DESC LIMIT 60`,
    );
    const verification = await db.query(
      `SELECT checked_at, ok, rows_checked, broken_at_id, problem FROM audit_verifications ORDER BY id DESC LIMIT 1`,
    );
    const integrity = await db.query(
      `SELECT checked_at, ok, unbalanced_transactions, negative_customer_wallets, ledger_total
         FROM integrity_checks ORDER BY id DESC LIMIT 1`,
    );
    const users = await db.query(
      `SELECT id, full_name, email, role, status, failed_logins, created_at, last_login_at FROM users
        WHERE role <> 'system' AND email NOT LIKE '%@merchants.midas.test'
        ORDER BY (status <> 'active') DESC, (role <> 'customer') DESC, last_login_at DESC NULLS LAST, id
        LIMIT 25`,
    );
    const alerts = await db.query(
      `SELECT * FROM (
         SELECT 'high' AS severity, 'Account locked' AS title,
                full_name || ' (' || email || ') was locked after ' || failed_logins || ' failed logins.' AS detail,
                NULL::timestamptz AS at
           FROM users WHERE status = 'locked'
         UNION ALL
         SELECT 'medium', 'Personal data revealed',
                'Mobile number of user #' || r.user_id || ' decrypted by ' || u.email || ': "' || r.reason || '"',
                r.revealed_at
           FROM pii_reveals r JOIN users u ON u.id = r.revealed_by
         UNION ALL
         SELECT 'high', 'Audit chain broken', problem, checked_at
           FROM audit_verifications WHERE NOT ok AND checked_at > now() - interval '7 days'
       ) a ORDER BY at DESC NULLS FIRST LIMIT 5`,
    );
    const archiver = await db.query(
      `SELECT archived_count, last_archived_time, failed_count, current_setting('archive_timeout') AS archive_timeout
         FROM pg_stat_archiver`,
    );
    const k = kpi.rows[0];
    return {
      kpi: {
        users: num(k.users), locked: num(k.locked), withFailures: num(k.with_failures), failedLogins: num(k.failed_logins),
        txToday: num(k.tx_today), ledgerEntries: num(k.ledger_entries), fundsHeld: num(k.funds_held), auditRows: num(k.audit_rows),
      },
      audit: audit.rows.map(toAuditRow),
      verification: verification.rows[0]
        ? {
            at: new Date(verification.rows[0].checked_at).toISOString(),
            ok: verification.rows[0].ok as boolean,
            rows: num(verification.rows[0].rows_checked),
            brokenAt: verification.rows[0].broken_at_id === null ? null : num(verification.rows[0].broken_at_id),
            problem: verification.rows[0].problem as string | null,
          }
        : null,
      integrity: integrity.rows[0]
        ? { at: new Date(integrity.rows[0].checked_at).toISOString(), ok: integrity.rows[0].ok as boolean }
        : null,
      users: users.rows.map(toAppUser),
      alerts: alerts.rows.map((a, i) => ({
        id: String(i), severity: a.severity as "high" | "medium" | "low", title: a.title as string,
        detail: a.detail as string, at: a.at ? new Date(a.at).toISOString() : null,
      })),
      archiver: {
        archived: num(archiver.rows[0].archived_count),
        lastArchived: archiver.rows[0].last_archived_time ? new Date(archiver.rows[0].last_archived_time).toISOString() : null,
        failed: num(archiver.rows[0].failed_count),
        timeout: String(archiver.rows[0].archive_timeout),
      },
    };
  });
}

function describe(table: string, action: string, n: Record<string, unknown> | null, o: Record<string, unknown> | null) {
  if (table === "ledger_entries") {
    const amt = num(n?.amount) / 100;
    return `${amt < 0 ? "Debit" : "Credit"} ₱${Math.abs(amt).toLocaleString("en-PH", { minimumFractionDigits: 2 })} · wallet #${n?.wallet_id}`;
  }
  if (table === "transactions") {
    if (action === "UPDATE" && o?.status !== n?.status) return `Status ${o?.status} → ${n?.status}`;
    return `${String(n?.kind ?? "").replace("_", " ")}${n?.note ? ` · "${n.note}"` : ""}`;
  }
  if (table === "users" && action === "UPDATE") {
    const changes = Object.keys(n ?? {}).filter((key) => JSON.stringify(n?.[key]) !== JSON.stringify(o?.[key]));
    return changes.map((key) => `${key}: ${o?.[key]} → ${n?.[key]}`).join(", ") || "updated";
  }
  if (table === "pii_reveals") return `Mobile number revealed: "${n?.reason}"`;
  return action.toLowerCase();
}

function toAuditRow(r: Record<string, unknown>): AuditRow {
  const table = String(r.table_name);
  const action = String(r.action);
  return {
    id: num(r.id),
    at: new Date(r.occurred_at as Date).toISOString(),
    actor: (r.email as string) ?? String(r.db_user),
    action: `${action} ${table}`,
    target: describe(table, action, r.new_data as Record<string, unknown> | null, r.old_data as Record<string, unknown> | null),
    detail: `${table}#${r.row_id}`,
    ip: (r.ip as string) ?? "local",
    hash: `${String(r.row_hash).slice(0, 4)}…${String(r.row_hash).slice(-4)}`,
    prevHash: `${String(r.prev_hash).slice(0, 4)}…${String(r.prev_hash).slice(-4)}`,
    valid: true, // set per row from the last chain verification on the admin page
  };
}

/** Users for the admin's "Users & roles" table (merchant accounts left out). */
export async function adminUsers(s: Session) {
  return withUser("admin", s.userId, async (db) => {
    const r = await db.query(
      `SELECT id, full_name, email, role, status, failed_logins, created_at, last_login_at FROM users
        WHERE role <> 'system' AND email NOT LIKE '%@merchants.midas.test'
        ORDER BY (status <> 'active') DESC, (role <> 'customer') DESC, last_login_at DESC NULLS LAST, id
        LIMIT 25`,
    );
    return r.rows.map(toAppUser);
  });
}

export function toAppUser(u: Record<string, unknown>): AppUser {
  return {
    id: String(u.id),
    name: String(u.full_name),
    email: String(u.email),
    role: u.role as AppUser["role"],
    status: u.status as AppUser["status"],
    // Empty = never signed in (shown as "Never").
    lastLogin: u.last_login_at ? new Date(u.last_login_at as Date).toISOString() : "",
    failedLogins24h: num(u.failed_logins),
  };
}

/* ------------------------------------------------------------------ */
/* Cashier                                                             */
/* ------------------------------------------------------------------ */

export async function cashierLookup(s: Session, email: string) {
  if (!/^\S+@\S+\.\S+$/.test(email)) return null;
  return withUser("cashier", s.userId, async (db) => {
    const u = await db.query(
      `SELECT id, full_name, email, status FROM users WHERE lower(email) = lower($1) AND role = 'customer'`,
      [email],
    );
    if (!u.rows[0]) return null;
    const w = await db.query(
      `SELECT wallet_id, name, wallet_no, status, balance FROM wallet_balances WHERE user_id = $1 ORDER BY wallet_id`,
      [u.rows[0].id],
    );
    return {
      name: u.rows[0].full_name as string,
      email: u.rows[0].email as string,
      status: u.rows[0].status as string,
      wallets: w.rows.map((x) => ({ id: num(x.wallet_id), name: x.name as string, walletNo: x.wallet_no as string, status: x.status as string, balance: num(x.balance) })),
    };
  });
}
