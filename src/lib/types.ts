/**
 * Shapes the screens use. Money is always integer centavos (PHP 1.00 = 100), as in the
 * database (BIGINT), never floats.
 */

export type Role = "customer" | "cashier" | "admin";

export type Wallet = {
  id: string;
  name: string;
  walletNo?: string; // e.g. MD-1000000042
  type: "Spending" | "Savings" | "Budget";
  last4: string;
  balance: number; // centavos
  openedAt: string; // ISO date
  theme: "blue" | "graphite" | "lime";
};

export type TxKind = "sent" | "received" | "cash_in" | "cash_out" | "transfer";

export type Transaction = {
  id: string;
  kind: TxKind;
  counterparty: string;
  initials: string;
  walletName: string;
  amount: number; // centavos, signed from the customer's point of view
  createdAt: string; // ISO datetime
  status: "posted" | "pending" | "reversed";
};

export type Contact = { id: string; name: string; handle: string; initials: string; tone: "blue" | "violet" | "green" };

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
