/**
 * Sample data and types. The customer and admin screens now load real data from
 * PostgreSQL (src/lib/queries.ts); the values here remain for UI previews, tests, and the
 * parts that are not in the database yet (savings goals, card settings, biller/merchant lists).
 * Merchant and biller ids match the synthetic accounts made by db/migrations/013.
 *
 * Every type here mirrors a table (or view) you will create in the database.
 * Money is stored as integer centavos (₱1.00 = 100), never as floats:
 * use BIGINT or NUMERIC(18,2) in Postgres, and do the same in your API.
 *
 * Suggested mapping:
 *   Wallet            -> wallets (+ balance computed from ledger_entries)
 *   Transaction       -> transactions JOIN ledger_entries
 *   Contact           -> users (recipients the customer has paid before)
 *   AppUser           -> users JOIN user_roles JOIN roles
 *   AuditLogEntry     -> audit_logs (hash-chained, append-only)
 *   SecurityAlert     -> a view / query over audit_logs + pgaudit logs
 *   BackupRecord      -> a table your backup script writes to
 */

export type Role = "customer" | "cashier" | "admin";

export type CardKind = "physical" | "virtual" | "pocket";

export type Wallet = {
  id: string;
  name: string;
  type: "Spending" | "Savings" | "Budget";
  cardKind: CardKind;
  last4: string;
  balance: number; // centavos
  openedAt: string; // ISO date
  theme: "blue" | "graphite" | "lime";
  frozen?: boolean;
  dailyLimit: number; // centavos
  pin: string;
  cvv?: string;
};

export type TxKind = "sent" | "received" | "cash_in" | "cash_out" | "transfer" | "bill";
export type TxCategory = "food" | "transport" | "shopping" | "bills" | "transfer" | "income";

export type Transaction = {
  id: string;
  kind: TxKind;
  category?: TxCategory;
  counterparty: string;
  initials: string;
  walletName: string;
  amount: number; // centavos, signed from the customer's point of view
  createdAt: string; // ISO datetime
  status: "posted" | "pending" | "reversed";
};

export type Contact = {
  id: string;
  name: string;
  handle: string;
  initials: string;
  tone: "blue" | "violet" | "green" | "amber" | "rose";
};

export type SavingsGoal = {
  id: string;
  name: string;
  icon: "shield" | "plane" | "laptop";
  saved: number; // centavos
  target: number; // centavos
  accent: "emerald" | "blue" | "violet";
};

export type Biller = {
  id: string;
  name: string;
  category: "bills";
  accountMask: string;
  suggestedAmount: number; // centavos
};

export type QrMerchant = {
  id: string;
  name: string;
  category: "food" | "shopping" | "transport" | "bills";
  location: string;
  amount: number; // centavos
  code: string;
};

export type AppUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: "active" | "locked" | "disabled";
  lastLogin: string;
  failedLogins24h: number;
};

export type AuditLogEntry = {
  id: number;
  at: string;
  actor: string;
  action: string;
  target: string;
  ip: string;
  hash: string; // sha256(prev_hash || row data), shortened for display
  prevHash: string;
  valid: boolean;
};

export type SecurityAlert = {
  id: string;
  severity: "high" | "medium" | "low";
  title: string;
  detail: string;
  at: string;
};

export type BackupRecord = {
  id: string;
  kind: "Full (pg_basebackup)" | "WAL archive" | "Logical (pg_dump)";
  at: string;
  sizeMb: number;
  status: "ok" | "failed" | "running";
  restoreTested: boolean;
};

/* ------------------------------------------------------------------ */
/* Customer side                                                       */
/* ------------------------------------------------------------------ */

export const currentUser = {
  id: "u_1001",
  name: "Andrea Santos",
  firstName: "Andrea",
  handle: "@andreasantos",
  role: "customer" as Role,
};

export const wallets: Wallet[] = [
  {
    id: "w_main",
    name: "Main Wallet",
    type: "Spending",
    cardKind: "physical",
    last4: "4821",
    balance: 3248075,
    openedAt: "2026-03-02",
    theme: "blue",
    frozen: false,
    dailyLimit: 5000000,
    pin: "4829",
  },
  {
    id: "w_save",
    name: "Disposable Virtual",
    type: "Savings",
    cardKind: "virtual",
    last4: "7742",
    balance: 1264000,
    openedAt: "2026-04-11",
    theme: "graphite",
    frozen: false,
    dailyLimit: 1500000,
    pin: "9104",
    cvv: "618",
  },
  {
    id: "w_allow",
    name: "Savings Pocket",
    type: "Budget",
    cardKind: "pocket",
    last4: "9034",
    balance: 313000,
    openedAt: "2026-08-20",
    theme: "lime",
    frozen: false,
    dailyLimit: 2000000,
    pin: "3317",
  },
];

export const transactions: Transaction[] = [
  { id: "t_9001", kind: "sent", category: "food", counterparty: "Kapeng Barako Cafe", initials: "KB", walletName: "Main", amount: -34500, createdAt: "2026-11-29T19:42:00+08:00", status: "posted" },
  { id: "t_9000", kind: "cash_in", category: "income", counterparty: "Cash in at Cashier 03", initials: "C3", walletName: "Main", amount: 500000, createdAt: "2026-11-29T14:10:00+08:00", status: "posted" },
  { id: "t_8996", kind: "sent", category: "transport", counterparty: "Sakay Ride · Pala-o", initials: "SR", walletName: "Main", amount: -28500, createdAt: "2026-11-29T09:15:00+08:00", status: "posted" },
  { id: "t_8994", kind: "received", category: "income", counterparty: "Mia Reyes", initials: "MR", walletName: "Main", amount: 85000, createdAt: "2026-11-28T18:05:00+08:00", status: "posted" },
  { id: "t_8992", kind: "bill", category: "bills", counterparty: "Lanao Power and Light", initials: "LP", walletName: "Main", amount: -248000, createdAt: "2026-11-28T11:20:00+08:00", status: "posted" },
  { id: "t_8990", kind: "transfer", category: "transfer", counterparty: "Main → Savings Pocket", initials: "SP", walletName: "Savings Pocket", amount: 300000, createdAt: "2026-11-27T09:30:00+08:00", status: "posted" },
  { id: "t_8985", kind: "sent", category: "shopping", counterparty: "Tindahan ni Aling Nena", initials: "TN", walletName: "Main", amount: -169000, createdAt: "2026-11-26T17:45:00+08:00", status: "posted" },
  { id: "t_8981", kind: "sent", category: "transfer", counterparty: "Juan Dela Cruz", initials: "JD", walletName: "Main", amount: -120000, createdAt: "2026-11-26T12:15:00+08:00", status: "posted" },
  { id: "t_8979", kind: "sent", category: "food", counterparty: "Bistro Iligan", initials: "BI", walletName: "Main", amount: -112000, createdAt: "2026-11-25T20:10:00+08:00", status: "posted" },
  { id: "t_8975", kind: "cash_out", category: "transfer", counterparty: "Cash out at Cashier 01", initials: "C1", walletName: "Main", amount: -200000, createdAt: "2026-11-25T16:40:00+08:00", status: "reversed" },
];

export const contacts: Contact[] = [
  { id: "u_2001", name: "Juan Dela Cruz", handle: "@juandc", initials: "JD", tone: "blue" },
  { id: "u_2002", name: "Mia Reyes", handle: "@miareyes", initials: "MR", tone: "violet" },
  { id: "u_2003", name: "Kyle Lim", handle: "@kylelim", initials: "KL", tone: "green" },
  { id: "u_2005", name: "Sofia Gomez", handle: "@sofiag", initials: "SG", tone: "amber" },
  { id: "u_2006", name: "Marco Tan", handle: "@marcotan", initials: "MT", tone: "rose" },
];

export const savingsGoals: SavingsGoal[] = [
  { id: "g_emergency", name: "Emergency Fund", icon: "shield", saved: 3800000, target: 5000000, accent: "emerald" },
  { id: "g_japan", name: "Tokyo Autumn Trip", icon: "plane", saved: 2450000, target: 4000000, accent: "blue" },
  { id: "g_laptop", name: "Workstation Upgrade", icon: "laptop", saved: 1950000, target: 3000000, accent: "violet" },
];

export const billers: Biller[] = [
  { id: "biller_power", name: "Lanao Power and Light", category: "bills", accountMask: "CAN •••• 8821", suggestedAmount: 248000 },
  { id: "biller_water", name: "Iligan City Water District", category: "bills", accountMask: "ACCT •••• 1044", suggestedAmount: 64000 },
  { id: "biller_fiber", name: "Tala Fiber Internet", category: "bills", accountMask: "LINE •••• 5590", suggestedAmount: 169900 },
  { id: "biller_cable", name: "Bayanihan Broadband", category: "bills", accountMask: "SUB •••• 3172", suggestedAmount: 150000 },
];

export const qrMerchants: QrMerchant[] = [
  { id: "qr_kapeng", name: "Kapeng Barako Cafe", category: "food", location: "Quezon Ave, Iligan", amount: 24500, code: "QRPH-KBC-8821" },
  { id: "qr_botika", name: "Botika ng Bayan Pharmacy", category: "shopping", location: "Tibanga Branch", amount: 68000, code: "QRPH-BNB-3019" },
  { id: "qr_sakay", name: "Sakay Ride Express Pay", category: "transport", location: "Iligan City", amount: 31500, code: "QRPH-SRE-4412" },
  { id: "qr_bistro", name: "Bistro Iligan", category: "food", location: "Pala-o", amount: 145000, code: "QRPH-BIL-9010" },
];

/** Outflow per day this week (centavos), Mon..Sun */
export const weeklySpending = [
  { day: "M", amount: 76000 },
  { day: "T", amount: 130000 },
  { day: "W", amount: 57000 },
  { day: "T", amount: 160000 },
  { day: "F", amount: 200000 },
  { day: "S", amount: 103000 },
  { day: "S", amount: 47000 },
];

/* ------------------------------------------------------------------ */
/* Admin side                                                          */
/* ------------------------------------------------------------------ */

export const adminStats = {
  totalUsers: 1284,
  activeToday: 312,
  totalFunds: 1846250075, // centavos held across all wallets
  txToday: 2_418,
  failedLogins24h: 37,
  ledgerEntries: 18_204,
};

export const users: AppUser[] = [
  { id: "u_1001", name: "Andrea Santos", email: "andrea@midas.test", role: "customer", status: "active", lastLogin: "2026-11-29T19:40:00+08:00", failedLogins24h: 0 },
  { id: "u_2001", name: "Juan Dela Cruz", email: "juan@midas.test", role: "customer", status: "active", lastLogin: "2026-11-29T18:02:00+08:00", failedLogins24h: 1 },
  { id: "u_3001", name: "Carla Mendoza", email: "carla@midas.test", role: "cashier", status: "active", lastLogin: "2026-11-29T08:00:00+08:00", failedLogins24h: 0 },
  { id: "u_2004", name: "Rico Tan", email: "rico@midas.test", role: "customer", status: "locked", lastLogin: "2026-11-29T03:14:00+08:00", failedLogins24h: 9 },
  { id: "u_9001", name: "System Admin", email: "admin@midas.test", role: "admin", status: "active", lastLogin: "2026-11-29T20:01:00+08:00", failedLogins24h: 0 },
  { id: "u_3002", name: "Paolo Cruz", email: "paolo@midas.test", role: "cashier", status: "disabled", lastLogin: "2026-11-20T17:30:00+08:00", failedLogins24h: 0 },
];

export const auditLog: AuditLogEntry[] = [
  { id: 18204, at: "2026-11-29T20:01:12+08:00", actor: "admin@midas.test", action: "LOGIN_SUCCESS", target: "auth", ip: "100.64.0.3", hash: "a3f9…c21e", prevHash: "7be0…19d4", valid: true },
  { id: 18203, at: "2026-11-29T19:42:05+08:00", actor: "andrea@midas.test", action: "TRANSFER_POSTED", target: "transactions#t_9001", ip: "100.64.0.7", hash: "7be0…19d4", prevHash: "51c2…aa07", valid: true },
  { id: 18202, at: "2026-11-29T14:10:44+08:00", actor: "carla@midas.test", action: "CASH_IN_POSTED", target: "transactions#t_9000", ip: "100.64.0.5", hash: "51c2…aa07", prevHash: "e48d…02bf", valid: true },
  { id: 18201, at: "2026-11-29T03:14:51+08:00", actor: "rico@midas.test", action: "ACCOUNT_LOCKED", target: "users#u_2004", ip: "203.0.113.45", hash: "e48d…02bf", prevHash: "0c9a…7731", valid: true },
  { id: 18200, at: "2026-11-29T03:14:20+08:00", actor: "rico@midas.test", action: "LOGIN_FAILED ×9", target: "auth", ip: "203.0.113.45", hash: "0c9a…7731", prevHash: "b6f1…4e58", valid: true },
  { id: 18199, at: "2026-11-28T22:47:03+08:00", actor: "admin@midas.test", action: "GRANT cashier → paolo", target: "user_roles", ip: "100.64.0.3", hash: "b6f1…4e58", prevHash: "9d22…c6a0", valid: true },
];

export const securityAlerts: SecurityAlert[] = [
  { id: "al_1", severity: "high", title: "Brute-force attempt", detail: "9 failed logins for rico@midas.test from 203.0.113.45 in 2 min. Account auto-locked.", at: "2026-11-29T03:14:51+08:00" },
  { id: "al_2", severity: "medium", title: "Privilege change", detail: "Role cashier granted to paolo@midas.test by admin@midas.test.", at: "2026-11-28T22:47:03+08:00" },
  { id: "al_3", severity: "low", title: "Large transfer", detail: "₱45,000 sent from w_main of u_2001 (above ₱40,000 review threshold).", at: "2026-11-28T15:20:00+08:00" },
];

export const backups: BackupRecord[] = [
  { id: "b_1", kind: "WAL archive", at: "2026-11-29T20:00:00+08:00", sizeMb: 16, status: "ok", restoreTested: false },
  { id: "b_2", kind: "Full (pg_basebackup)", at: "2026-11-29T02:00:00+08:00", sizeMb: 842, status: "ok", restoreTested: true },
  { id: "b_3", kind: "Logical (pg_dump)", at: "2026-11-28T02:30:00+08:00", sizeMb: 214, status: "ok", restoreTested: true },
];

export const recoveryObjectives = { rpoMinutes: 15, rtoMinutes: 30, lastMeasuredRestoreMinutes: 11.4 };
