import Link from "next/link";
import Logo from "@/components/Logo";
import { ArrowRight, Contactless } from "@/components/Icons";

export default function Welcome() {
  return (
    <div className="flex min-h-screen flex-col bg-ink bg-[radial-gradient(90%_50%_at_50%_0%,rgba(59,111,245,0.12)_0%,rgba(11,13,17,0)_65%)]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="mx-auto flex w-full max-w-[1200px] items-center justify-between gap-8 border-b border-line px-6 py-4">
        <Link href="/" className="whitespace-nowrap shrink-0">
          <Logo size={20} />
        </Link>
        <nav aria-label="Primary" className="hidden items-center gap-7 text-sm font-medium text-muted md:flex">
          <Link href="/dashboard" className="whitespace-nowrap shrink-0 transition-colors hover:text-fg">Dashboard</Link>
          <Link href="/wallets" className="whitespace-nowrap shrink-0 transition-colors hover:text-fg">Wallets</Link>
          <Link href="/send" className="whitespace-nowrap shrink-0 transition-colors hover:text-fg">Transfers</Link>
          <Link href="/admin" className="whitespace-nowrap shrink-0 transition-colors hover:text-fg">Admin</Link>
        </nav>
        <Link
          href="/login"
          className="inline-flex h-9 items-center justify-center whitespace-nowrap shrink-0 rounded-lg bg-blue px-4 text-sm font-medium text-white transition-colors hover:bg-blue-soft"
        >
          Sign in
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col justify-center px-6 py-14 lg:py-20">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-14">
          {/* Copy */}
          <div className="flex flex-col items-start lg:col-span-6">
            <p className="text-xs font-medium tracking-wide text-muted">
              Custodial Cooperative Treasury · SHA-256 Ledger
            </p>
            <h1 className="num mt-4 max-w-xl text-balance text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-fg sm:text-[52px]">
              Your money, accounted for down to every centavo.
            </h1>
            <p className="mt-5 max-w-lg text-[16px] leading-relaxed text-muted">
              Send, receive, and reconcile member funds across segregated wallets, backed by a tamper-evident PostgreSQL hash chain you can verify anytime.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/login"
                className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-lg bg-blue px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-soft"
              >
                Get started
                <ArrowRight size={16} />
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex h-11 items-center whitespace-nowrap rounded-lg border border-line-2 bg-panel px-5 text-sm font-medium text-fg transition-colors hover:border-muted"
              >
                Explore live demo
              </Link>
            </div>
            <p className="mt-5 text-xs text-dim">
              Simulated balances for demonstration · No real money moves.
            </p>
          </div>

          {/* Institutional anodized wallet deck */}
          <div aria-hidden="true" className="relative mx-auto h-[320px] w-full max-w-[440px] lg:col-span-6">
            <div
              className="absolute left-3 top-14 flex h-[176px] w-[288px] -rotate-6 flex-col justify-between rounded-2xl border border-white/10 px-5 py-4.5 shadow-[0_24px_48px_rgba(0,0,0,0.55)]"
              style={{ background: "linear-gradient(135deg,#0D241E 0%,#153A30 58%,#1E4D40 100%)" }}
            >
              <div className="flex items-center justify-between text-xs text-white/75">
                <span className="num font-semibold text-white">Midas</span>
                <span>Savings</span>
              </div>
              <div className="mono-num text-sm text-white/75">•••• 1177</div>
            </div>

            <div
              className="absolute right-2 top-8 flex h-[188px] w-[312px] rotate-2 flex-col justify-between rounded-2xl border border-white/15 px-6 py-5 shadow-[0_28px_64px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)]"
              style={{ background: "linear-gradient(135deg,#10204A 0%,#1E429F 55%,#2B5CE0 100%)" }}
            >
              <div className="flex items-center justify-between">
                <span className="num text-[15px] font-semibold text-white">Midas</span>
                <Contactless size={18} className="text-white/80" />
              </div>
              <div>
                <div className="text-xs text-white/70">Main Wallet</div>
                <div className="num mt-1 text-[28px] font-semibold tracking-[-0.025em] text-white">
                  ₱32,480<span className="text-white/55">.75</span>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-white/75">
                <span className="mono-num">•••• 4821</span>
                <span>Spending</span>
              </div>
            </div>

            {/* Clean unboxed proof bar anchored underneath */}
            <div className="absolute bottom-2 inset-x-4 flex items-center justify-between rounded-xl border border-line bg-panel/95 px-4 py-3 text-xs backdrop-blur">
              <span className="font-medium text-fg">Latest settlement</span>
              <span className="mono-num text-lime">−₱1,200.00 · Verified</span>
            </div>
          </div>
        </div>

        {/* Quantitative ledger proof strip */}
        <div className="mt-14 grid grid-cols-1 gap-6 border-t border-line pt-8 sm:grid-cols-3">
          <div>
            <div className="num text-2xl font-semibold text-fg">18,204</div>
            <div className="mt-1 text-xs text-muted">Hash-chained ledger entries verified</div>
          </div>
          <div>
            <div className="num text-2xl font-semibold text-fg">₱0.00</div>
            <div className="mt-1 text-xs text-muted">Member-to-member transfer fees</div>
          </div>
          <div>
            <div className="num text-2xl font-semibold text-fg">11.4 min</div>
            <div className="mt-1 text-xs text-muted">Last tested point-in-time recovery</div>
          </div>
        </div>
      </main>
    </div>
  );
}
