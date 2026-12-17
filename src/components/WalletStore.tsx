"use client";

/**
 * Client-side store for the wallet screens. Same API the screens were built against, now
 * backed by PostgreSQL:
 *
 *   - Wallets, balances, history, weekly spending, contacts and admin users come from the
 *     server (the layout loads them as the logged-in user's database role).
 *   - Sending money, QR payments and bill payments call the `pay` server action, which runs
 *     transfer() in the database; the store then shows the balances the database returns.
 *   - Admin lock/unlock/disable and "Add user" call server actions too.
 *
 * Not in the database yet, kept on screen only: savings goals, card freeze / limit /
 * virtual-card settings, money requests and notifications. Cash in and cash out happen
 * at the cashier counter (/cashier), so the customer app points there instead.
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { adminCreateUser, pay, setUserStatus } from "@/app/actions";
import type { CustomerSnapshot, Me } from "@/lib/queries";
import {
  billers,
  savingsGoals as initialSavingsGoals,
  type AppUser,
  type Contact,
  type Role,
  type TxCategory,
} from "@/lib/mock-data";
import {
  applyRegenerateVirtualCard,
  applyToggleCardFreeze,
  applyUpdateCardLimit,
  applyWalletOperation,
  type GoalTopUpResult,
  type NotificationItem,
  type TransferResult,
  type WalletOpKind,
  type WalletOpResult,
  type WalletState,
} from "@/lib/wallet-logic";

type AddUserInput = { name: string; email: string; role: Role };
type AddUserResult = { ok: true; user: AppUser; tempPassword: string } | { ok: false; error: string };

interface WalletContextValue extends WalletState {
  me: Me | null;
  contacts: Contact[];
  addContact: (contact: Contact) => void;
  sendTransfer: (params: {
    fromWalletId: string;
    contact: Contact;
    amountCentavos: number;
    category?: TxCategory;
  }) => Promise<TransferResult & { refCode?: string }>;
  runWalletOp: (params: {
    walletId: string;
    kind: WalletOpKind;
    amountCentavos: number;
    counterparty: string;
  }) => Promise<WalletOpResult & { refCode?: string }>;
  topUpGoal: (params: { goalId: string; fromWalletId: string; amountCentavos: number }) => Promise<GoalTopUpResult>;
  toggleCardFreeze: (walletId: string) => void;
  updateCardLimit: (walletId: string, dailyLimitCentavos: number) => void;
  regenerateVirtualCard: (walletId: string) => void;
  markNotificationsRead: () => void;
  addAdminUser: (input: AddUserInput) => Promise<AddUserResult>;
  toggleUserStatus: (userId: string) => Promise<void>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export type WalletInitial = Partial<Pick<CustomerSnapshot, "wallets" | "transactions" | "weeklySpending" | "contacts">> & {
  me?: Me;
  users?: AppUser[];
};

const newKey = () => `pay-${crypto.randomUUID()}`;

export function WalletProvider({ children, initial = {} }: { children: React.ReactNode; initial?: WalletInitial }) {
  const [state, setState] = useState<WalletState>(() => ({
    wallets: initial.wallets ?? [],
    transactions: initial.transactions ?? [],
    weeklySpending: initial.weeklySpending ?? [],
    savingsGoals: initialSavingsGoals,
    users: initial.users ?? [],
    notifications: [],
  }));
  const [contacts, setContacts] = useState<Contact[]>(initial.contacts ?? []);
  const me = initial.me ?? null;

  const stateRef = useRef<WalletState>(state);
  stateRef.current = state;

  // Idempotency: a retry of the same payment (same wallet, payee and amount) that hasn't
  // succeeded yet reuses its key, so a double-click or a retry posts at most once.
  const pending = useRef<{ sig: string; key: string } | null>(null);
  const keyFor = (sig: string) => {
    if (pending.current?.sig !== sig) pending.current = { sig, key: newKey() };
    return pending.current.key;
  };

  const commit = useCallback((next: WalletState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /** Pays a person (wallet id) or a merchant/biller (qr_… / biller_…) through the database. */
  const payThroughDb = useCallback(
    async (p: { fromWalletId: string; to: string; toName: string; amountCentavos: number; category?: TxCategory }) => {
      const source = stateRef.current.wallets.find((w) => w.id === p.fromWalletId);
      if (!source) return { ok: false as const, error: "Selected source wallet was not found." };
      if (source.frozen) return { ok: false as const, error: `${source.name} is currently frozen. Unfreeze it in Cards to send.` };
      if (p.amountCentavos > source.dailyLimit) return { ok: false as const, error: `Amount exceeds ${source.name}'s daily spending limit.` };

      const sig = `${p.fromWalletId}>${p.to}:${p.amountCentavos}`;
      const res = await pay({
        fromWalletId: p.fromWalletId,
        to: p.to,
        amountCentavos: p.amountCentavos,
        idempotencyKey: keyFor(sig),
        note: p.category,
      });
      if (!res.ok) return res;
      pending.current = null; // done: the next identical payment is a new one

      const { snapshot } = res;
      const refCode = `#${res.transactionId}`;
      const transaction =
        snapshot.transactions.find((t) => t.id === String(res.transactionId) && t.amount < 0) ?? snapshot.transactions[0];
      const notification: NotificationItem = {
        id: `n_${res.transactionId}`,
        title: `Paid ${p.toName}`,
        detail: `Transaction ${refCode} · From ${source.name}`,
        at: new Date().toISOString(),
        read: false,
      };
      // Keep on-screen-only card settings (freeze, limits) on the refreshed wallets.
      const prev = new Map(stateRef.current.wallets.map((w) => [w.id, w]));
      const next: WalletState = {
        ...stateRef.current,
        wallets: snapshot.wallets.map((w) => ({ ...w, ...pick(prev.get(w.id)) })),
        transactions: snapshot.transactions,
        weeklySpending: snapshot.weeklySpending,
        notifications: [notification, ...stateRef.current.notifications],
      };
      commit(next);
      setContacts(snapshot.contacts);
      return { ok: true as const, state: next, transaction, refCode };
    },
    [commit],
  );

  const sendTransfer = useCallback(
    async ({ fromWalletId, contact, amountCentavos, category }: {
      fromWalletId: string; contact: Contact; amountCentavos: number; category?: TxCategory;
    }) => payThroughDb({ fromWalletId, to: contact.id, toName: contact.name, amountCentavos, category }),
    [payThroughDb],
  );

  const runWalletOp = useCallback(
    async ({ walletId, kind, amountCentavos, counterparty }: {
      walletId: string; kind: WalletOpKind; amountCentavos: number; counterparty: string;
    }): Promise<WalletOpResult & { refCode?: string }> => {
      if (kind === "bill") {
        const biller = billers.find((b) => b.name.toLowerCase() === counterparty.trim().toLowerCase());
        if (!biller) return { ok: false, error: "Choose a biller from the list." };
        return payThroughDb({ fromWalletId: walletId, to: biller.id, toName: biller.name, amountCentavos, category: "bills" });
      }
      if (kind === "cash_in" || kind === "cash_out") {
        return {
          ok: false,
          error: `${kind === "cash_in" ? "Cash in" : "Cash out"} is done at a Midas cashier counter. Show your wallet number to the cashier.`,
        };
      }
      // A money request moves no money; it is shown on screen only.
      const refCode = `REQ-${Date.now().toString().slice(-6)}`;
      const next = applyWalletOperation(stateRef.current, {
        walletId, kind, amountCentavos, counterparty, nowIso: new Date().toISOString(), refCode,
      });
      if (!next.ok) return next;
      commit(next.state);
      return { ...next, refCode };
    },
    [commit, payThroughDb],
  );

  const topUpGoal = useCallback(async (): Promise<GoalTopUpResult> => {
    return { ok: false, error: "Savings goals are a preview and aren't saved to the database yet." };
  }, []);

  const toggleCardFreeze = useCallback((walletId: string) => commit(applyToggleCardFreeze(stateRef.current, walletId)), [commit]);
  const updateCardLimit = useCallback(
    (walletId: string, dailyLimitCentavos: number) => commit(applyUpdateCardLimit(stateRef.current, walletId, dailyLimitCentavos)),
    [commit],
  );
  const regenerateVirtualCard = useCallback((walletId: string) => {
    const nextLast4 = String(Math.floor(1000 + Math.random() * 9000));
    const nextCvv = String(Math.floor(100 + Math.random() * 900));
    commit(applyRegenerateVirtualCard(stateRef.current, walletId, nextLast4, nextCvv));
  }, [commit]);

  const markNotificationsRead = useCallback(() => {
    commit({ ...stateRef.current, notifications: stateRef.current.notifications.map((n) => (n.read ? n : { ...n, read: true })) });
  }, [commit]);

  const addAdminUser = useCallback(async (input: AddUserInput): Promise<AddUserResult> => {
    const res = await adminCreateUser(input);
    if (res.ok) commit({ ...stateRef.current, users: [res.user, ...stateRef.current.users] });
    return res;
  }, [commit]);

  /** Active → disabled; locked or disabled → active (unlock). Saved in the database and audited. */
  const toggleUserStatus = useCallback(async (userId: string) => {
    const user = stateRef.current.users.find((u) => u.id === userId);
    if (!user) return;
    const nextStatus = user.status === "active" ? "disabled" : "active";
    const res = await setUserStatus(Number(userId), nextStatus);
    if (res && "error" in res) {
      commit({
        ...stateRef.current,
        notifications: [{ id: `n_${Date.now()}`, title: "Could not change user", detail: String(res.error), at: new Date().toISOString(), read: false }, ...stateRef.current.notifications],
      });
      return;
    }
    commit({
      ...stateRef.current,
      users: stateRef.current.users.map((u) =>
        u.id === userId ? { ...u, status: nextStatus, failedLogins24h: nextStatus === "active" ? 0 : u.failedLogins24h } : u,
      ),
    });
  }, [commit]);

  const addContact = useCallback((c: Contact) => {
    setContacts((cs) => (cs.some((x) => x.id === c.id) ? cs : [c, ...cs]));
  }, []);

  const value = useMemo<WalletContextValue>(
    () => ({
      ...state,
      me,
      contacts,
      addContact,
      sendTransfer,
      runWalletOp,
      topUpGoal,
      toggleCardFreeze,
      updateCardLimit,
      regenerateVirtualCard,
      markNotificationsRead,
      addAdminUser,
      toggleUserStatus,
    }),
    [state, me, contacts, addContact, sendTransfer, runWalletOp, topUpGoal, toggleCardFreeze, updateCardLimit, regenerateVirtualCard, markNotificationsRead, addAdminUser, toggleUserStatus],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

/** On-screen-only card settings to carry over when balances are refreshed. */
function pick(w?: { frozen?: boolean; dailyLimit: number; last4: string; cvv?: string }) {
  if (!w) return {};
  return { frozen: w.frozen, dailyLimit: w.dailyLimit, cvv: w.cvv };
}

export function useWalletStore() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWalletStore must be used inside WalletProvider");
  return ctx;
}

/** The logged-in user, as loaded from the database (a neutral placeholder before that). */
export function useMe(): Me {
  const { me } = useWalletStore();
  return me ?? { id: "", name: "Midas user", firstName: "there", email: "", handle: "@user", role: "customer", walletNo: "" };
}
