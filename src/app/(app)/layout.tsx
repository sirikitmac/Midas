import { BottomNav, Sidebar } from "@/components/AppNav";

/** Shell for customer screens: sidebar on desktop, floating pill nav on mobile. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="min-w-0 flex-1 px-5 pb-32 pt-6 sm:px-8 lg:px-10 lg:pb-12 lg:pt-8">{children}</main>
      <BottomNav />
    </div>
  );
}
