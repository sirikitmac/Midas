"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import WalletHero from "@/components/WalletHero";
import TransactionList from "@/components/TransactionList";
import ContactAvatar from "@/components/ContactAvatar";
import SpendingRing from "@/components/SpendingRing";
import { Bell, ChevronRight, Plus, Search } from "@/components/Icons";
import { LogoMark } from "@/components/Logo";
import { useWalletStore } from "@/components/WalletStore";
import { currentUser } from "@/lib/mock-data";
import { peso, shortTime } from "@/lib/format";
import { filterTransactions } from "@/lib/wallet-logic";
import { triggerHaptic } from "@/lib/haptics";

export default function DashboardClient({ today, greeting }: { today: string; greeting: string }) {
  const { wallets, transactions, contacts, savingsGoals, notifications, markNotificationsRead } = useWalletStore();

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedSearch(searchInput), 200);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  useEffect(() => {
    if (!notifOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNotifOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [notifOpen]);

  const filteredTx = useMemo(() => filterTransactions(transactions, debouncedSearch), [transactions, debouncedSearch]);
  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);
  const topGoal = savingsGoals[0];
  const topGoalPct = topGoal ? Math.min(100, Math.round((topGoal.saved / Math.max(1, topGoal.target)) * 100)) : 0;

  function toggleNotifications() {
    triggerHaptic("light");
    const next = !notifOpen;
    setNotifOpen(next);
    if (next && unreadCount > 0) {
      markNotificationsRead();
    }
  }

  return (
    <div className="mx-auto flex max-w-[1220px] flex-col gap-6">
      {/* Header — single-row on mobile without truncating Andrea's name */}
      <header className="flex items-center justify-between gap-2 border-b border-line pb-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="shrink-0 lg:hidden">
            <LogoMark size={20} />
          </span>
          <div className="min-w-0">
            <div className="text-xs text-muted">{today}</div>
            <h1 className="num mt-0.5 truncate text-[18px] font-semibold tracking-[-0.02em] sm:text-[26px]">
              {greeting}, {currentUser.firstName}
            </h1>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <label className="hidden h-10 items-center gap-2 rounded-lg border border-line bg-panel px-3 text-sm text-muted transition-colors focus-within:border-blue-soft md:flex">
            <Search size={15} />
            <span className="sr-only">Search transactions</span>
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search activity"
              className="w-52 bg-transparent text-sm text-fg outline-none placeholder:text-dim"
            />
          </label>
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={toggleNotifications}
              aria-label="Notifications"
              aria-expanded={notifOpen}
              aria-haspopup="dialog"
              className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-panel text-muted transition-colors hover:border-line-2 hover:text-fg"
            >
              <Bell size={17} />
              {unreadCount > 0 && (
                <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-blue" aria-hidden="true" />
              )}
            </button>
            {notifOpen && (
              <div
                role="dialog"
                aria-label="Recent notifications"
                className="absolute right-0 top-12 z-40 w-80 max-w-[calc(100vw-2.5rem)] rounded-xl border border-line-2 bg-panel p-4 shadow-[0_20px_50px_rgba(0,0,0,0.65)]"
              >
                <div className="flex items-center justify-between pb-2.5 text-sm font-semibold">
                  <span>Notifications</span>
                  <span className="mono-num text-xs font-normal text-muted">{notifications.length}</span>
                </div>
                {notifications.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted">No notifications yet.</p>
                ) : (
                  <ul className="max-h-72 overflow-y-auto">
                    {notifications.slice(0, 6).map((n) => (
                      <li key={n.id} className="border-t border-line py-2.5 first:border-t-0">
                        <div className="text-xs font-semibold text-fg">{n.title}</div>
                        <div className="mt-0.5 text-xs text-muted">{n.detail}</div>
                        <div className="mono-num mt-1 text-[11px] text-dim">{shortTime(n.at)}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
          <Link
            href="/profile"
            aria-label={`${currentUser.name}'s profile`}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-line-2 bg-panel-2 text-sm font-semibold text-fg transition-colors hover:border-muted"
          >
            {currentUser.firstName[0]}
          </Link>
        </div>
      </header>

      {/* Mobile search bar */}
      <label className="flex h-10 items-center gap-2 rounded-lg border border-line bg-panel px-3 text-sm text-muted focus-within:border-blue-soft md:hidden">
        <Search size={15} />
        <span className="sr-only">Search transactions</span>
        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search activity"
          className="w-full bg-transparent text-sm text-fg outline-none placeholder:text-dim"
        />
      </label>

      <div className="flex flex-wrap items-start gap-6">
        {/* Main column: Hero Balance Card + Quick-Send Avatar Row + Clean Activity Feed */}
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
          <WalletHero wallets={wallets} />

          {/* Quick-Send Horizontal Circular Avatar Row */}
          <section aria-label="Quick send contacts" className="rounded-2xl border border-line bg-panel px-5 py-4 sm:px-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="num text-[15px] font-semibold">Quick send</h2>
              <Link href="/send" className="text-xs font-medium text-muted transition-colors hover:text-fg">
                All contacts
              </Link>
            </div>
            <div className="no-scrollbar flex items-center gap-4 overflow-x-auto pb-1">
              {contacts.map((c) => (
                <Link
                  key={c.id}
                  href={`/send?to=${c.id}`}
                  onClick={() => triggerHaptic("light")}
                  className="group flex shrink-0 flex-col items-center gap-1.5 text-center"
                >
                  <ContactAvatar
                    contact={c}
                    size="md"
                    className="group-hover:scale-105 group-active:scale-95"
                  />
                  <span className="w-14 truncate text-xs font-medium text-muted transition-colors group-hover:text-fg">
                    {c.name.split(" ")[0]}
                  </span>
                </Link>
              ))}
              <Link
                href="/send"
                onClick={() => triggerHaptic("light")}
                className="group flex shrink-0 flex-col items-center gap-1.5 text-center"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-line-2 bg-panel-2 text-muted transition-colors group-hover:border-muted group-hover:text-fg">
                  <Plus size={18} />
                </span>
                <span className="w-14 truncate text-xs font-medium text-muted transition-colors group-hover:text-fg">
                  New
                </span>
              </Link>
            </div>
          </section>

          {/* Clean Activity Feed */}
          <section className="rounded-2xl border border-line bg-panel px-5 py-6 sm:px-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="num text-[17px] font-semibold">
                {debouncedSearch ? `Matching activity (${filteredTx.length})` : "Recent activity"}
              </h2>
              <Link href="/activity" className="text-xs font-medium text-muted transition-colors hover:text-fg">
                View all
              </Link>
            </div>
            <TransactionList
              items={debouncedSearch ? filteredTx : filteredTx.slice(0, 6)}
              emptyMessage={`No transactions match "${debouncedSearch}".`}
              onClearFilter={debouncedSearch ? () => setSearchInput("") : undefined}
            />
          </section>
        </div>

        {/* Right column: Monthly Spending Ring + Savings Goal Preview */}
        <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
          <section className="rounded-2xl border border-line bg-panel p-6">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="num text-[17px] font-semibold">Spending breakdown</h2>
              <Link href="/wallets" className="text-xs font-medium text-muted transition-colors hover:text-fg">
                Analytics
              </Link>
            </div>
            <SpendingRing transactions={transactions} compact />
          </section>

          {topGoal && (
            <section className="rounded-2xl border border-line bg-panel p-6">
              <div className="flex items-center justify-between">
                <h2 className="num text-[17px] font-semibold">Savings pockets</h2>
                <Link
                  href="/wallets#goals"
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-tint transition-colors hover:text-fg"
                >
                  Top up <ChevronRight size={14} />
                </Link>
              </div>
              <div className="mt-4 flex flex-col gap-4">
                {savingsGoals.map((g) => {
                  const pct = Math.min(100, Math.round((g.saved / Math.max(1, g.target)) * 100));
                  const barColor =
                    g.accent === "emerald" ? "bg-lime" : g.accent === "blue" ? "bg-blue" : "bg-[#8B5CF6]";
                  return (
                    <div key={g.id} className="flex flex-col gap-1.5">
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="font-medium text-fg">{g.name}</span>
                        <span className="mono-num text-muted">{pct}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-panel-2">
                        <div className={`h-full rounded-full ${barColor} transition-[width] duration-500`} style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex justify-between text-[11px] text-dim">
                        <span className="num">{peso(g.saved).text.replace(/\.\d+$/, "")} saved</span>
                        <span className="num">Goal {peso(g.target).text.replace(/\.\d+$/, "")}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="mt-4 border-t border-line pt-3 text-xs text-muted">
                {topGoal.name} is at <span className="num font-semibold text-lime">{topGoalPct}%</span> of target.
              </p>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
