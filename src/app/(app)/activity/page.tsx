import TransactionList from "@/components/TransactionList";
import { customerActivity } from "@/lib/queries";
import { requireRole } from "@/lib/session";

/** Full history across the customer's wallets, straight from the ledger. */
export default async function ActivityPage() {
  const session = await requireRole("customer");
  const items = await customerActivity(session, 50);
  return (
    <div className="mx-auto flex max-w-[860px] flex-col gap-6">
      <header>
        <h1 className="num text-[28px] font-semibold">Activity</h1>
        <p className="mt-1 text-sm text-muted">Your last {items.length} ledger entries, newest first. Reversed payments stay in the history.</p>
      </header>
      <section className="rounded-[28px] border border-line bg-panel px-5 py-4 sm:px-7">
        {items.length ? <TransactionList items={items} /> : <p className="py-6 text-center text-sm text-muted">No activity yet.</p>}
      </section>
    </div>
  );
}
