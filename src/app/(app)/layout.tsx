import { BottomNav, Sidebar } from "@/components/AppNav";
import { requireRole } from "@/lib/session";

// Every customer page depends on who is logged in: never pre-render one at build time.
export const dynamic = "force-dynamic";

/** Shell for customer screens: sidebar on desktop, floating pill nav on mobile. Customers only. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("customer");
  return (
    <div className="flex min-h-screen">
      <Sidebar name={session.name} />
      <main className="min-w-0 flex-1 px-5 pb-32 pt-6 sm:px-8 lg:px-10 lg:pb-12 lg:pt-8">{children}</main>
      <BottomNav />
    </div>
  );
}
