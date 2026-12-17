import { BottomNav, Sidebar } from "@/components/AppNav";
import { WalletProvider } from "@/components/WalletStore";
import { customerSnapshot } from "@/lib/queries";
import { requireRole } from "@/lib/session";

// Every customer page depends on who is logged in: never pre-render one at build time.
export const dynamic = "force-dynamic";

/**
 * Shell for customer screens. Customers only. Loads the customer's wallets, history and
 * contacts from PostgreSQL (as midas_customer, row-level security on) into the store.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("customer");
  const snapshot = await customerSnapshot(session);
  return (
    <WalletProvider initial={snapshot}>
      <div className="flex min-h-screen">
        <Sidebar />
        <main className="min-w-0 flex-1 px-5 pb-32 pt-6 sm:px-8 lg:px-10 lg:pb-12 lg:pt-8">{children}</main>
        <BottomNav />
      </div>
    </WalletProvider>
  );
}
