import Logo from "@/components/Logo";
import { Logout, Search } from "@/components/Icons";
import { logout } from "@/app/actions";
import { cn, peso } from "@/lib/format";
import { cashierLookup } from "@/lib/queries";
import { requireRole } from "@/lib/session";
import CashForm from "./CashForm";

/**
 * Cashier counter: find a customer by email, record cash handed over (cash in) or paid
 * out (cash out). Runs as midas_cashier: it can read customers and balances and call
 * cash_in()/cash_out(), nothing else (no transfers, no reversals, no audit log).
 */
export default async function CashierPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const session = await requireRole("cashier");
  const { email = "" } = await searchParams;
  const customer = email ? await cashierLookup(session, email) : null;

  return (
    <div className="mx-auto flex min-h-screen max-w-[720px] flex-col gap-6 px-5 py-8">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Logo />
          <span className="rounded-full bg-[#121A2E] px-2 py-0.5 text-[11px] font-semibold text-blue-tint">CASHIER</span>
        </div>
        <form action={logout}>
          <button type="submit" className="flex items-center gap-2 text-sm text-muted hover:text-fg">
            <Logout size={16} /> Log out · {session.name.split(" ")[0]}
          </button>
        </form>
      </header>

      <div>
        <h1 className="num text-[28px] font-semibold">Cash counter</h1>
        <p className="mt-1 text-sm text-muted">Find the customer, then record the cash you received or paid out.</p>
      </div>

      <form className="flex gap-2" action="/cashier">
        <label className="flex h-12 flex-1 items-center gap-2 rounded-full border border-line-2 bg-panel-2 px-4 focus-within:border-blue-soft">
          <Search size={16} className="text-muted" />
          <span className="sr-only">Customer email</span>
          <input name="email" type="email" defaultValue={email} placeholder="Customer email, e.g. andrea@midas.test" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-dim" />
        </label>
        <button type="submit" className="h-12 rounded-full bg-blue px-6 text-sm font-semibold text-white hover:bg-blue-soft">Find</button>
      </form>

      {email && !customer && <p className="rounded-2xl bg-panel p-5 text-sm text-muted">No customer with that email.</p>}

      {customer && (
        <section className="rounded-[28px] border border-line bg-panel p-6">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <div className="num text-xl font-semibold">{customer.name}</div>
              <div className="text-sm text-muted">{customer.email}</div>
            </div>
            <span className={cn("text-sm capitalize", customer.status === "active" ? "text-lime" : "text-danger")}>{customer.status}</span>
          </div>
          <ul className="mt-5 flex flex-col gap-4">
            {customer.wallets.map((w) => (
              <li key={w.id} className="rounded-[20px] bg-panel-2 p-4">
                <div className="flex items-baseline justify-between">
                  <div>
                    <div className="font-medium">{w.name}</div>
                    <div className="num text-xs text-muted">{w.walletNo} · {w.status}</div>
                  </div>
                  <div className="num text-lg font-semibold">{peso(w.balance).text}</div>
                </div>
                {w.status === "active" && customer.status === "active" && <CashForm walletId={w.id} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
