import Link from "next/link";
import WalletHero from "@/components/WalletHero";
import TransactionList from "@/components/TransactionList";
import { Bell, Plus, Search } from "@/components/Icons";
import { LogoMark } from "@/components/Logo";
import { peso } from "@/lib/format";
import { customerHome } from "@/lib/queries";
import { requireRole } from "@/lib/session";

const TONES = {
  blue: "bg-[#1E2A4A] text-blue-tint",
  violet: "bg-[#2B2140] text-[#C4B5FD]",
  green: "bg-[#1F2E27] text-[#86EFAC]",
} as const;

export default async function DashboardPage() {
  const session = await requireRole("customer");
  const { wallets, activity: transactions, contacts, week: weeklySpending } = await customerHome(session);
  const firstName = session.name.split(" ")[0];
  const hour = Number(new Date().toLocaleString("en-PH", { hour: "numeric", hour12: false, timeZone: "Asia/Manila" }));
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const weekTotal = weeklySpending.reduce((s, d) => s + d.amount, 0);
  const maxDay = Math.max(1, ...weeklySpending.map((d) => d.amount));
  const today = new Date().toLocaleDateString("en-PH", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Manila" });

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-7">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="lg:hidden">
            <LogoMark size={22} />
          </span>
          <div>
            <div className="text-sm text-muted">{today}</div>
            <h1 className="num mt-1 text-[26px] font-semibold sm:text-[30px]">{greeting}, {firstName}</h1>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <label className="hidden h-11 items-center gap-2 rounded-full border border-[#1E1E24] bg-[#131316] px-4 text-sm text-muted md:flex">
            <Search size={16} />
            <span className="sr-only">Search transactions</span>
            <input placeholder="Search transactions" className="w-44 bg-transparent text-fg outline-none placeholder:text-muted" />
          </label>
          <button type="button" aria-label="Notifications" className="flex h-11 w-11 items-center justify-center rounded-full border border-[#1E1E24] bg-[#131316]">
            <Bell size={18} />
          </button>
          <div aria-label={`${session.name}'s profile`} role="img" className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-blue-soft to-[#6C4DFF] font-semibold">
            {firstName[0]}
          </div>
        </div>
      </header>

      <div className="flex flex-wrap items-start gap-6">
        {/* Left column */}
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
          <WalletHero wallets={wallets} />

          <section className="rounded-[28px] border border-line bg-panel px-5 py-6 sm:px-7">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="num text-[19px] font-semibold">Recent activity</h2>
              <Link href="/activity" className="text-sm text-muted hover:text-fg">View all</Link>
            </div>
            {transactions.length ? (
              <TransactionList items={transactions.slice(0, 5)} />
            ) : (
              <p className="py-6 text-center text-sm text-muted">No activity yet.</p>
            )}
          </section>
        </div>

        {/* Right column */}
        <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
          <section className="flex flex-col gap-4.5 rounded-[28px] border border-line bg-panel p-6">
            <h2 className="num text-[19px] font-semibold">Quick send</h2>
            <div className="flex gap-3">
              {contacts.map((c, i) => (
                <Link key={c.id} href={`/send?to=${c.id}`} className="flex flex-col items-center gap-1.5 text-xs text-muted hover:text-fg">
                  <span
                    className={`flex h-13 w-13 items-center justify-center rounded-full text-base font-semibold ${TONES[c.tone]} ${
                      i === 0 ? "ring-2 ring-blue-soft ring-offset-2 ring-offset-panel" : ""
                    }`}
                  >
                    {c.initials}
                  </span>
                  {c.name.split(" ")[0]}
                </Link>
              ))}
              <Link href="/send" className="flex flex-col items-center gap-1.5 text-xs text-muted hover:text-fg">
                <span className="flex h-13 w-13 items-center justify-center rounded-full border border-dashed border-[#3A3A42]">
                  <Plus size={18} />
                </span>
                New
              </Link>
            </div>
            {contacts[0] && (
              <>
                <div className="rounded-[20px] bg-panel-2 p-4.5">
                  <div className="text-[13px] text-muted">Amount to {contacts[0].name.split(" ")[0]}</div>
                  <div className="num mt-1.5 text-4xl font-semibold">
                    ₱1,500<span className="text-dim">.00</span>
                  </div>
                  <div className="mt-2 text-[13px] text-muted">From {wallets[0]?.name ?? "your wallet"} · no fee</div>
                </div>
                <Link href={`/send?to=${contacts[0].id}&amount=150000`} className="flex h-13 items-center justify-center rounded-full bg-blue text-[15px] font-semibold text-white transition hover:bg-blue-soft">
                  Send ₱1,500
                </Link>
              </>
            )}
          </section>

          <section className="rounded-[28px] border border-line bg-panel p-6">
            <div className="flex items-baseline justify-between">
              <h2 className="num text-[19px] font-semibold">Last 7 days</h2>
              <span className="num text-[15px] text-muted">{peso(weekTotal).text.replace(/\.\d+$/, "")} out</span>
            </div>
            <div className="mt-5 flex h-32 items-end gap-2.5" role="img" aria-label="Money sent per day, last 7 days">
              {weeklySpending.map((d, i) => {
                const isPeak = d.amount === maxDay && d.amount > 0;
                return (
                  <div key={i} className="flex flex-1 flex-col items-center gap-2">
                    <div className={`w-full rounded-lg ${isPeak ? "bg-lime" : "bg-line-2"}`} style={{ height: `${Math.max(10, (d.amount / maxDay) * 100)}px` }} />
                    <span className="text-[11px] text-muted">{d.day}</span>
                  </div>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
