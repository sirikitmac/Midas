import Logo from "@/components/Logo";
import { WalletProvider } from "@/components/WalletStore";
import { logout } from "@/app/actions";
import { adminUsers } from "@/lib/queries";
import { requireRole } from "@/lib/session";
import { Activity, Database, Home, Logout, Shield, Users } from "@/components/Icons";

const NAV = [
  { href: "#overview", label: "Overview", icon: Home },
  { href: "#integrity", label: "Audit integrity", icon: Shield },
  { href: "#audit", label: "Audit log", icon: Activity },
  { href: "#users", label: "Users & roles", icon: Users },
  { href: "#backups", label: "Backups", icon: Database },
];

export const dynamic = "force-dynamic";

/** Admin shell. Admins only; users come from PostgreSQL as midas_admin. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("admin");
  const users = await adminUsers(session);
  return (
    <WalletProvider initial={{ users }}>
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Mobile / tablet admin top navigation */}
      <header className="sticky top-0 z-30 border-b border-line bg-ink/95 backdrop-blur lg:hidden">
        <div className="flex items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Logo />
            <span className="h-3.5 w-px bg-line-2" aria-hidden="true" />
            <span className="text-xs font-medium tracking-wide text-muted">Admin</span>
          </div>
          <form action={logout}>
            <button
              type="submit"
              className="flex items-center gap-1.5 rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-medium text-muted transition hover:border-line-2 hover:text-fg"
            >
              <Logout size={14} />
              Log out
            </button>
          </form>
        </div>
        <nav aria-label="Admin sections" className="no-scrollbar flex items-center gap-1 overflow-x-auto border-t border-line/70 px-4 py-2 sm:px-6">
          {NAV.map(({ href, label, icon: Icon }) => (
            <a
              key={href}
              href={href}
              className="flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition hover:bg-panel hover:text-fg"
            >
              <Icon size={14} />
              {label}
            </a>
          ))}
        </nav>
      </header>

      <nav aria-label="Admin" className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-6 border-r border-line bg-panel/40 px-4 py-6 lg:flex">
        <div className="flex items-center gap-2.5 px-2">
          <Logo />
          <span className="h-3.5 w-px bg-line-2" aria-hidden="true" />
          <span className="text-xs font-medium tracking-wide text-muted">Admin</span>
        </div>
        <div className="flex flex-col gap-0.5">
          {NAV.map(({ href, label, icon: Icon }) => (
            <a
              key={href}
              href={href}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-muted transition hover:bg-panel hover:text-fg"
            >
              <Icon size={16} />
              {label}
            </a>
          ))}
        </div>
        <div className="mt-auto border-t border-line pt-3">
          <form action={logout}>
            <button
              type="submit"
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-muted transition hover:bg-panel hover:text-fg"
            >
              <Logout size={16} />
              Log out
            </button>
          </form>
        </div>
      </nav>
      <main className="min-w-0 flex-1 px-5 pb-16 pt-6 sm:px-8 lg:px-10 lg:pt-8">{children}</main>
    </div>
    </WalletProvider>
  );
}
