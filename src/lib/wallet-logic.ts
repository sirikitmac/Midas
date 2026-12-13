import type { AppUser, Contact, SavingsGoal, Transaction, TxCategory, Wallet } from "./mock-data";

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

export const HIGH_VALUE_SLIDER_THRESHOLD = 100000; // ₱1,000.00 requires Slide-to-Pay

export interface WeeklyBar {
  day: string;
  amount: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  at: string;
  read: boolean;
}

export interface WalletState {
  wallets: Wallet[];
  transactions: Transaction[];
  weeklySpending: WeeklyBar[];
  savingsGoals: SavingsGoal[];
  users: AppUser[];
  notifications: NotificationItem[];
}

/**
 * Exact decimal string to integer centavos parser (no IEEE-754 float drift).
 * Examples: "1500" -> 150000, "1500.5" -> 150050, "0.29" -> 29, "." -> 0.
 */
export function parsePesoInputToCentavos(raw: string): number {
  const cleaned = raw.trim();
  if (!cleaned || cleaned === ".") return 0;
  if (!/^\d*(\.\d{0,2})?$/.test(cleaned)) return 0;
  const [wholePart = "0", decPart = ""] = cleaned.split(".");
  const whole = wholePart ? parseInt(wholePart, 10) : 0;
  const cents = decPart ? parseInt(decPart.padEnd(2, "0").slice(0, 2), 10) : 0;
  if (!Number.isFinite(whole) || !Number.isFinite(cents)) return 0;
  return whole * 100 + cents;
}

/** Deterministic Asia/Manila (UTC+8) greeting based on current hour. */
export function getManilaGreeting(date: Date): string {
  const manila = new Date(date.getTime() + MANILA_OFFSET_MS);
  const hour = manila.getUTCHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export type TransferInput = {
  fromWalletId: string;
  contact: Contact;
  amountCentavos: number;
  category?: TxCategory;
  nowIso: string;
  refCode: string;
};

export type TransferResult =
  | { ok: true; state: WalletState; transaction: Transaction }
  | { ok: false; error: string };

/** Pure state transition for sending money from a wallet to a contact or merchant. */
export function applyTransfer(state: WalletState, input: TransferInput): TransferResult {
  if (!Number.isInteger(input.amountCentavos) || input.amountCentavos <= 0) {
    return { ok: false, error: "Enter a valid amount greater than ₱0.00." };
  }
  const source = state.wallets.find((w) => w.id === input.fromWalletId);
  if (!source) {
    return { ok: false, error: "Selected source wallet was not found." };
  }
  if (source.frozen) {
    return { ok: false, error: `${source.name} is currently frozen. Unfreeze it in Cards to send.` };
  }
  if (input.amountCentavos > source.dailyLimit) {
    return { ok: false, error: `Amount exceeds ${source.name}'s daily spending limit.` };
  }
  if (input.amountCentavos > source.balance) {
    return { ok: false, error: `Insufficient balance in ${source.name}.` };
  }

  const wallets = state.wallets.map((w) =>
    w.id === source.id ? { ...w, balance: w.balance - input.amountCentavos } : w,
  );
  const transaction: Transaction = {
    id: `t_${input.refCode}`,
    kind: "sent",
    category: input.category ?? "transfer",
    counterparty: input.contact.name,
    initials: input.contact.initials,
    walletName: source.name.replace(" Wallet", ""),
    amount: -input.amountCentavos,
    createdAt: input.nowIso,
    status: "posted",
  };
  const weeklySpending = state.weeklySpending.map((bar, idx) =>
    idx === state.weeklySpending.length - 1
      ? { ...bar, amount: bar.amount + input.amountCentavos }
      : bar,
  );
  const notification: NotificationItem = {
    id: `n_${input.refCode}`,
    title: `Sent to ${input.contact.name}`,
    detail: `Ref ${input.refCode} · From ${source.name}`,
    at: input.nowIso,
    read: false,
  };

  return {
    ok: true,
    transaction,
    state: {
      ...state,
      wallets,
      transactions: [transaction, ...state.transactions],
      weeklySpending,
      notifications: [notification, ...state.notifications],
    },
  };
}

export type WalletOpKind = "cash_in" | "cash_out" | "request" | "bill";

export type WalletOpInput = {
  walletId: string;
  kind: WalletOpKind;
  amountCentavos: number;
  counterparty: string;
  nowIso: string;
  refCode: string;
};

export type WalletOpResult =
  | { ok: true; state: WalletState; transaction: Transaction }
  | { ok: false; error: string };

/** Pure state transition for Cash in, Cash out, Request money, or Bill payment. */
export function applyWalletOperation(state: WalletState, input: WalletOpInput): WalletOpResult {
  if (!Number.isInteger(input.amountCentavos) || input.amountCentavos <= 0) {
    return { ok: false, error: "Enter a valid amount greater than ₱0.00." };
  }
  const target = state.wallets.find((w) => w.id === input.walletId);
  if (!target) {
    return { ok: false, error: "Selected wallet was not found." };
  }
  const isOutflow = input.kind === "cash_out" || input.kind === "bill";
  if (isOutflow && target.frozen) {
    return { ok: false, error: `${target.name} is frozen. Unfreeze it first.` };
  }
  if (isOutflow && input.amountCentavos > target.balance) {
    return { ok: false, error: `Insufficient balance in ${target.name}.` };
  }

  const label = input.counterparty.trim() || (
    input.kind === "cash_in"
      ? "Cash in at Cashier 03"
      : input.kind === "cash_out"
        ? "Cash out at Cashier 01"
        : input.kind === "bill"
          ? "Utility Bill Payment"
          : "Payment request"
  );
  const initials = label
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "M";

  const delta = input.kind === "cash_in" ? input.amountCentavos : isOutflow ? -input.amountCentavos : 0;
  const wallets = delta === 0
    ? state.wallets
    : state.wallets.map((w) => (w.id === target.id ? { ...w, balance: w.balance + delta } : w));

  const txKind: Transaction["kind"] = input.kind === "request" ? "received" : input.kind;
  const txCategory: TxCategory =
    input.kind === "bill"
      ? "bills"
      : input.kind === "cash_in" || input.kind === "request"
        ? "income"
        : "transfer";

  const transaction: Transaction = {
    id: `t_${input.refCode}`,
    kind: txKind,
    category: txCategory,
    counterparty: input.kind === "request" ? `Requested from ${label}` : label,
    initials,
    walletName: target.name.replace(" Wallet", ""),
    amount: isOutflow ? -input.amountCentavos : input.amountCentavos,
    createdAt: input.nowIso,
    status: input.kind === "request" ? "pending" : "posted",
  };

  const weeklySpending = isOutflow
    ? state.weeklySpending.map((bar, idx) =>
        idx === state.weeklySpending.length - 1
          ? { ...bar, amount: bar.amount + input.amountCentavos }
          : bar,
      )
    : state.weeklySpending;

  const notification: NotificationItem = {
    id: `n_${input.refCode}`,
    title:
      input.kind === "cash_in"
        ? "Cash in posted"
        : input.kind === "cash_out"
          ? "Cash out posted"
          : input.kind === "bill"
            ? "Bill payment posted"
            : "Payment request sent",
    detail: `${transaction.counterparty} · ${target.name}`,
    at: input.nowIso,
    read: false,
  };

  return {
    ok: true,
    transaction,
    state: {
      ...state,
      wallets,
      transactions: [transaction, ...state.transactions],
      weeklySpending,
      notifications: [notification, ...state.notifications],
    },
  };
}

export type GoalTopUpResult =
  | { ok: true; state: WalletState; milestoneReached: 50 | 75 | 100 | null }
  | { ok: false; error: string };

/** Pure state transition for topping up a savings goal from a source wallet. */
export function applyGoalTopUp(
  state: WalletState,
  input: { goalId: string; fromWalletId: string; amountCentavos: number; nowIso: string; refCode: string },
): GoalTopUpResult {
  if (!Number.isInteger(input.amountCentavos) || input.amountCentavos <= 0) {
    return { ok: false, error: "Enter a valid top-up amount." };
  }
  const source = state.wallets.find((w) => w.id === input.fromWalletId);
  if (!source) return { ok: false, error: "Source wallet not found." };
  if (source.frozen) return { ok: false, error: `${source.name} is frozen.` };
  if (input.amountCentavos > source.balance) {
    return { ok: false, error: `Insufficient balance in ${source.name}.` };
  }
  const goal = state.savingsGoals.find((g) => g.id === input.goalId);
  if (!goal) return { ok: false, error: "Savings goal not found." };

  const prevPct = (goal.saved / Math.max(1, goal.target)) * 100;
  const nextSaved = goal.saved + input.amountCentavos;
  const nextPct = (nextSaved / Math.max(1, goal.target)) * 100;

  let milestoneReached: 50 | 75 | 100 | null = null;
  if (prevPct < 100 && nextPct >= 100) milestoneReached = 100;
  else if (prevPct < 75 && nextPct >= 75) milestoneReached = 75;
  else if (prevPct < 50 && nextPct >= 50) milestoneReached = 50;

  const wallets = state.wallets.map((w) =>
    w.id === source.id ? { ...w, balance: w.balance - input.amountCentavos } : w,
  );
  const savingsGoals = state.savingsGoals.map((g) =>
    g.id === goal.id ? { ...g, saved: nextSaved } : g,
  );
  const transaction: Transaction = {
    id: `t_${input.refCode}`,
    kind: "transfer",
    category: "transfer",
    counterparty: `${source.name.replace(" Wallet", "")} → ${goal.name}`,
    initials: goal.name.slice(0, 2).toUpperCase(),
    walletName: "Savings Pocket",
    amount: input.amountCentavos,
    createdAt: input.nowIso,
    status: "posted",
  };
  const notification: NotificationItem = {
    id: `n_${input.refCode}`,
    title: milestoneReached ? `${goal.name} reached ${milestoneReached}%!` : `Topped up ${goal.name}`,
    detail: `Ref ${input.refCode} · From ${source.name}`,
    at: input.nowIso,
    read: false,
  };

  return {
    ok: true,
    milestoneReached,
    state: {
      ...state,
      wallets,
      savingsGoals,
      transactions: [transaction, ...state.transactions],
      notifications: [notification, ...state.notifications],
    },
  };
}

/** Toggle freeze state on a card/wallet. */
export function applyToggleCardFreeze(state: WalletState, walletId: string): WalletState {
  return {
    ...state,
    wallets: state.wallets.map((w) => (w.id === walletId ? { ...w, frozen: !w.frozen } : w)),
  };
}

/** Update daily spending limit (centavos) on a card/wallet. */
export function applyUpdateCardLimit(state: WalletState, walletId: string, dailyLimitCentavos: number): WalletState {
  const safeLimit = Math.max(100000, Math.min(20000000, Math.round(dailyLimitCentavos)));
  return {
    ...state,
    wallets: state.wallets.map((w) => (w.id === walletId ? { ...w, dailyLimit: safeLimit } : w)),
  };
}

/** Regenerate last4 & CVV on a disposable virtual card. */
export function applyRegenerateVirtualCard(state: WalletState, walletId: string, nextLast4: string, nextCvv: string): WalletState {
  return {
    ...state,
    wallets: state.wallets.map((w) =>
      w.id === walletId && w.cardKind === "virtual" ? { ...w, last4: nextLast4, cvv: nextCvv } : w,
    ),
  };
}

export interface CategorySlice {
  category: "food" | "transport" | "shopping" | "bills";
  label: string;
  amount: number; // centavos
  percent: number; // 0-100 rounded
  color: string;
}

const RING_CATEGORIES: Array<{ key: CategorySlice["category"]; label: string; color: string }> = [
  { key: "bills", label: "Bills & Utilities", color: "#3b6ff5" },
  { key: "shopping", label: "Shopping", color: "#8b5cf6" },
  { key: "food", label: "Food & Dining", color: "#34d399" },
  { key: "transport", label: "Transport", color: "#f59e0b" },
];

/** Aggregate posted monthly spending by category for the visual donut ring. */
export function computeCategoryBreakdown(items: Transaction[]): { total: number; slices: CategorySlice[] } {
  const totals: Record<CategorySlice["category"], number> = {
    food: 0,
    transport: 0,
    shopping: 0,
    bills: 0,
  };

  for (const t of items) {
    if (t.status === "reversed" || t.amount >= 0) continue;
    if (t.category && t.category in totals) {
      totals[t.category as CategorySlice["category"]] += Math.abs(t.amount);
    }
  }

  const total = Object.values(totals).reduce((s, v) => s + v, 0);
  const slices: CategorySlice[] = RING_CATEGORIES.map(({ key, label, color }) => ({
    category: key,
    label,
    amount: totals[key],
    percent: total > 0 ? Math.round((totals[key] / total) * 100) : 0,
    color,
  })).sort((a, b) => b.amount - a.amount);

  return { total, slices };
}

/** Case-insensitive search & kind filter for transactions. */
export function filterTransactions(
  items: Transaction[],
  query: string,
  kind: Transaction["kind"] | "all" = "all",
): Transaction[] {
  const q = query.trim().toLowerCase();
  return items.filter((t) => {
    if (kind !== "all" && t.kind !== kind) return false;
    if (!q) return true;
    return (
      t.counterparty.toLowerCase().includes(q) ||
      t.walletName.toLowerCase().includes(q) ||
      t.kind.replace("_", " ").includes(q) ||
      (t.category?.toLowerCase().includes(q) ?? false) ||
      t.status.toLowerCase().includes(q)
    );
  });
}

/** Deterministic client-side pagination helper. */
export function paginate<T>(items: T[], page: number, pageSize: number) {
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(items.length / safeSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = (currentPage - 1) * safeSize;
  return {
    items: items.slice(start, start + safeSize),
    page: currentPage,
    totalPages,
    totalItems: items.length,
  };
}
