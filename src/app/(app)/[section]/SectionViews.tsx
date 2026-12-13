"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import CardCarousel from "@/components/CardCarousel";
import SpendingRing from "@/components/SpendingRing";
import SavingsGoalsPanel from "@/components/SavingsGoalsPanel";
import TransactionList from "@/components/TransactionList";
import { useWalletStore } from "@/components/WalletStore";
import { currentUser, type Transaction } from "@/lib/mock-data";
import { cn } from "@/lib/format";
import { filterTransactions } from "@/lib/wallet-logic";
import { Check, Lock, Search, Shield } from "@/components/Icons";

const KIND_FILTERS: Array<{ value: Transaction["kind"] | "all"; label: string }> = [
  { value: "all", label: "All" },
  { value: "sent", label: "Sent" },
  { value: "received", label: "Received" },
  { value: "bill", label: "Bills" },
  { value: "cash_in", label: "Cash in" },
  { value: "cash_out", label: "Cash out" },
  { value: "transfer", label: "Transfer" },
];

export default function SectionViews({ section }: { section: "wallets" | "activity" | "security" | "profile" }) {
  const { transactions } = useWalletStore();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<Transaction["kind"] | "all">("all");
  const [twoFaEnabled, setTwoFaEnabled] = useState(true);
  const [alertsEnabled, setAlertsEnabled] = useState(true);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedSearch(search), 200);
    return () => window.clearTimeout(id);
  }, [search]);

  const filtered = useMemo(
    () => filterTransactions(transactions, debouncedSearch, kindFilter),
    [transactions, debouncedSearch, kindFilter],
  );

  if (section === "wallets") {
    return (
      <div className="mx-auto flex max-w-[1220px] flex-col gap-6">
        <header className="border-b border-line pb-5">
          <div className="text-xs text-muted">Cards, savings pockets &amp; monthly analytics</div>
          <h1 className="num mt-0.5 text-[26px] font-semibold tracking-[-0.02em]">Cards &amp; Pockets</h1>
        </header>

        <CardCarousel />

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-line bg-panel p-6">
            <div className="mb-4">
              <h2 className="num text-[17px] font-semibold">Monthly spending</h2>
              <p className="mt-0.5 text-xs text-muted">Tap a slice or category to inspect your outflow share</p>
            </div>
            <SpendingRing transactions={transactions} />
          </section>

          <SavingsGoalsPanel />
        </div>
      </div>
    );
  }

  if (section === "activity") {
    return (
      <div className="mx-auto flex max-w-[1220px] flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
          <div>
            <div className="text-xs text-muted">Full transaction ledger</div>
            <h1 className="num mt-0.5 text-[26px] font-semibold tracking-[-0.02em]">Activity</h1>
          </div>
          <label className="flex h-10 w-full items-center gap-2 rounded-lg border border-line bg-panel px-3 text-sm text-muted focus-within:border-blue-soft sm:w-72">
            <Search size={15} />
            <span className="sr-only">Filter activity</span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search counterparty or wallet"
              className="w-full bg-transparent text-sm text-fg outline-none placeholder:text-dim"
            />
          </label>
        </header>

        <div
          className="inline-flex w-fit flex-wrap gap-1 rounded-lg border border-line bg-panel p-1"
          role="group"
          aria-label="Filter by transaction type"
        >
          {KIND_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setKindFilter(f.value)}
              aria-pressed={kindFilter === f.value}
              className={cn(
                "h-8 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors",
                kindFilter === f.value
                  ? "bg-panel-2 text-fg ring-1 ring-line-2"
                  : "text-muted hover:text-fg",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <section className="rounded-2xl border border-line bg-panel px-5 py-6 sm:px-6">
          <TransactionList
            items={filtered}
            pageSize={5}
            emptyMessage="No activity matches your current filter."
            onClearFilter={
              search || kindFilter !== "all"
                ? () => {
                    setSearch("");
                    setKindFilter("all");
                  }
                : undefined
            }
          />
        </section>
      </div>
    );
  }

  if (section === "security") {
    return (
      <div className="mx-auto flex max-w-[920px] flex-col gap-6">
        <header className="border-b border-line pb-5">
          <div className="text-xs text-muted">Account protection &amp; ledger proof</div>
          <h1 className="num mt-0.5 text-[26px] font-semibold tracking-[-0.02em]">Security</h1>
        </header>

        <section className="rounded-2xl border border-line bg-panel p-6">
          <div className="flex items-start gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-lime/25 bg-[#0D241C] text-lime">
              <Shield size={20} />
            </span>
            <div>
              <h2 className="num text-[17px] font-semibold">Hash-chained ledger protection</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted">
                All transfers and balance updates are recorded in an append-only SHA-256 hash chain verified against on-chain anchors.
              </p>
              <div className="mono-num mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-lime">
                <Check size={14} /> 18,204 entries verified · TLS 1.3 transport
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-panel p-6">
          <h2 className="num text-[17px] font-semibold">Sign-in controls</h2>
          <div className="mt-4 flex flex-col divide-y divide-line">
            <div className="flex items-center justify-between gap-4 py-4">
              <div>
                <div className="text-sm font-medium text-fg">Two-factor authentication</div>
                <div className="text-xs text-muted">Require verification code on unrecognized devices.</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={twoFaEnabled}
                onClick={() => setTwoFaEnabled((v) => !v)}
                className={cn(
                  "h-8 whitespace-nowrap rounded-lg px-3.5 text-xs font-medium transition-colors",
                  twoFaEnabled ? "bg-blue text-white" : "border border-line-2 bg-panel-2 text-muted",
                )}
              >
                {twoFaEnabled ? "Enabled" : "Disabled"}
              </button>
            </div>
            <div className="flex items-center justify-between gap-4 py-4">
              <div className="flex items-start gap-3">
                <Lock size={15} className="mt-0.5 shrink-0 text-muted" />
                <div>
                  <div className="text-sm font-medium text-fg">Auto-lockout policy</div>
                  <div className="text-xs text-muted">Accounts lock automatically after 5 failed sign-in attempts.</div>
                </div>
              </div>
              <span className="text-xs font-medium text-lime">Active</span>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-[920px] flex-col gap-6">
      <header className="border-b border-line pb-5">
        <div className="text-xs text-muted">Member identity</div>
        <h1 className="num mt-0.5 text-[26px] font-semibold tracking-[-0.02em]">Profile</h1>
      </header>
      <section className="rounded-2xl border border-line bg-panel p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-line-2 bg-panel-2 text-lg font-semibold text-fg">
            {currentUser.firstName[0]}
          </div>
          <div>
            <div className="num text-lg font-semibold">{currentUser.name}</div>
            <div className="mono-num text-xs text-muted">andrea@midas.test · {currentUser.id}</div>
          </div>
        </div>
        <div className="mt-6 flex flex-col divide-y divide-line border-t border-line">
          <div className="flex items-center justify-between py-4 text-sm">
            <span className="text-muted">KYC verification</span>
            <span className="font-medium text-lime">Verified</span>
          </div>
          <div className="flex items-center justify-between py-4 text-sm">
            <span className="text-muted">Transfer alerts</span>
            <button
              type="button"
              role="switch"
              aria-checked={alertsEnabled}
              onClick={() => setAlertsEnabled((v) => !v)}
              className={cn(
                "h-8 rounded-lg px-3.5 text-xs font-medium transition-colors",
                alertsEnabled ? "bg-blue text-white" : "border border-line-2 bg-panel-2 text-muted",
              )}
            >
              {alertsEnabled ? "On" : "Off"}
            </button>
          </div>
          <div className="flex items-center justify-between py-4 text-sm">
            <span className="text-muted">Role</span>
            <span className="capitalize text-fg">{currentUser.role}</span>
          </div>
        </div>
        <div className="mt-5 flex gap-2.5">
          <Link href="/dashboard" className="flex h-10 items-center rounded-lg bg-blue px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-soft">
            Back to home
          </Link>
          <Link href="/login" className="flex h-10 items-center rounded-lg border border-line-2 px-4 text-sm font-medium text-muted transition-colors hover:border-muted hover:text-fg">
            Switch account
          </Link>
        </div>
      </section>
    </div>
  );
}
