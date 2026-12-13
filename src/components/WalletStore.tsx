"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import {
  contacts,
  savingsGoals as initialSavingsGoals,
  transactions as initialTransactions,
  users as initialUsers,
  wallets as initialWallets,
  weeklySpending as initialWeeklySpending,
  type AppUser,
  type Contact,
  type Role,
  type TxCategory,
} from "@/lib/mock-data";
import {
  applyGoalTopUp,
  applyRegenerateVirtualCard,
  applyToggleCardFreeze,
  applyTransfer,
  applyUpdateCardLimit,
  applyWalletOperation,
  type GoalTopUpResult,
  type NotificationItem,
  type TransferResult,
  type WalletOpKind,
  type WalletOpResult,
  type WalletState,
} from "@/lib/wallet-logic";

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "n_init_1",
    title: "Cash in posted",
    detail: "₱5,000.00 credited to Main Wallet via Cashier 03",
    at: "2026-11-29T14:10:00+08:00",
    read: false,
  },
  {
    id: "n_init_2",
    title: "Ledger integrity verified",
    detail: "Hash chain intact across 18,204 entries",
    at: "2026-11-29T19:45:00+08:00",
    read: true,
  },
];

type AddUserInput = { name: string; email: string; role: Role };
type AddUserResult = { ok: true; user: AppUser } | { ok: false; error: string };

interface WalletContextValue extends WalletState {
  contacts: Contact[];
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
  topUpGoal: (params: {
    goalId: string;
    fromWalletId: string;
    amountCentavos: number;
  }) => Promise<GoalTopUpResult>;
  toggleCardFreeze: (walletId: string) => void;
  updateCardLimit: (walletId: string, dailyLimitCentavos: number) => void;
  regenerateVirtualCard: (walletId: string) => void;
  markNotificationsRead: () => void;
  addAdminUser: (input: AddUserInput) => AddUserResult;
  toggleUserStatus: (userId: string) => void;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<WalletState>(() => ({
    wallets: initialWallets,
    transactions: initialTransactions,
    weeklySpending: initialWeeklySpending,
    savingsGoals: initialSavingsGoals,
    users: initialUsers,
    notifications: INITIAL_NOTIFICATIONS,
  }));

  const stateRef = useRef<WalletState>(state);
  stateRef.current = state;

  const sendTransfer = useCallback(
    async ({
      fromWalletId,
      contact,
      amountCentavos,
      category,
    }: {
      fromWalletId: string;
      contact: Contact;
      amountCentavos: number;
      category?: TxCategory;
    }) => {
      await new Promise((r) => setTimeout(r, 220));
      const refCode = `MD-${Date.now().toString().slice(-8)}`;
      const nowIso = new Date().toISOString();
      const next = applyTransfer(stateRef.current, {
        fromWalletId,
        contact,
        amountCentavos,
        category,
        nowIso,
        refCode,
      });
      if (!next.ok) return next;
      stateRef.current = next.state;
      setState(next.state);
      return { ...next, refCode };
    },
    [],
  );

  const runWalletOp = useCallback(
    async ({
      walletId,
      kind,
      amountCentavos,
      counterparty,
    }: {
      walletId: string;
      kind: WalletOpKind;
      amountCentavos: number;
      counterparty: string;
    }) => {
      await new Promise((r) => setTimeout(r, 180));
      const refCode = `MD-${Date.now().toString().slice(-8)}`;
      const nowIso = new Date().toISOString();
      const next = applyWalletOperation(stateRef.current, {
        walletId,
        kind,
        amountCentavos,
        counterparty,
        nowIso,
        refCode,
      });
      if (!next.ok) return next;
      stateRef.current = next.state;
      setState(next.state);
      return { ...next, refCode };
    },
    [],
  );

  const topUpGoal = useCallback(
    async ({ goalId, fromWalletId, amountCentavos }: { goalId: string; fromWalletId: string; amountCentavos: number }) => {
      await new Promise((r) => setTimeout(r, 180));
      const refCode = `MD-${Date.now().toString().slice(-8)}`;
      const nowIso = new Date().toISOString();
      const next = applyGoalTopUp(stateRef.current, { goalId, fromWalletId, amountCentavos, nowIso, refCode });
      if (!next.ok) return next;
      stateRef.current = next.state;
      setState(next.state);
      return next;
    },
    [],
  );

  const toggleCardFreeze = useCallback((walletId: string) => {
    const nextState = applyToggleCardFreeze(stateRef.current, walletId);
    stateRef.current = nextState;
    setState(nextState);
  }, []);

  const updateCardLimit = useCallback((walletId: string, dailyLimitCentavos: number) => {
    const nextState = applyUpdateCardLimit(stateRef.current, walletId, dailyLimitCentavos);
    stateRef.current = nextState;
    setState(nextState);
  }, []);

  const regenerateVirtualCard = useCallback((walletId: string) => {
    const nextLast4 = String(Math.floor(1000 + Math.random() * 9000));
    const nextCvv = String(Math.floor(100 + Math.random() * 900));
    const nextState = applyRegenerateVirtualCard(stateRef.current, walletId, nextLast4, nextCvv);
    stateRef.current = nextState;
    setState(nextState);
  }, []);

  const markNotificationsRead = useCallback(() => {
    setState((prev) => {
      const nextState = {
        ...prev,
        notifications: prev.notifications.map((n) => (n.read ? n : { ...n, read: true })),
      };
      stateRef.current = nextState;
      return nextState;
    });
  }, []);

  const addAdminUser = useCallback((input: AddUserInput): AddUserResult => {
    const name = input.name.trim();
    const email = input.email.trim().toLowerCase();
    if (name.length < 2) return { ok: false, error: "Enter a full name (at least 2 characters)." };
    if (!/^\S+@\S+\.\S+$/.test(email)) return { ok: false, error: "Enter a valid email address." };

    if (stateRef.current.users.some((u) => u.email.toLowerCase() === email)) {
      return { ok: false, error: "A user with that email already exists." };
    }

    const newUser: AppUser = {
      id: `u_${Date.now().toString().slice(-5)}`,
      name,
      email,
      role: input.role,
      status: "active",
      lastLogin: new Date().toISOString(),
      failedLogins24h: 0,
    };

    const nextState: WalletState = { ...stateRef.current, users: [newUser, ...stateRef.current.users] };
    stateRef.current = nextState;
    setState(nextState);
    return { ok: true, user: newUser };
  }, []);

  const toggleUserStatus = useCallback((userId: string) => {
    setState((prev) => {
      const nextState: WalletState = {
        ...prev,
        users: prev.users.map((u) => {
          if (u.id !== userId) return u;
          const nextStatus = u.status === "active" ? "disabled" : "active";
          return { ...u, status: nextStatus, failedLogins24h: nextStatus === "active" ? 0 : u.failedLogins24h };
        }),
      };
      stateRef.current = nextState;
      return nextState;
    });
  }, []);

  const value = useMemo<WalletContextValue>(
    () => ({
      ...state,
      contacts,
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
    [
      state,
      sendTransfer,
      runWalletOp,
      topUpGoal,
      toggleCardFreeze,
      updateCardLimit,
      regenerateVirtualCard,
      markNotificationsRead,
      addAdminUser,
      toggleUserStatus,
    ],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWalletStore() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWalletStore must be used inside WalletProvider");
  return ctx;
}
