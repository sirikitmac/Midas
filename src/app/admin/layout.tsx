import Logo from "@/components/Logo";
import { Activity, Database, Home, Logout, Shield, Users } from "@/components/Icons";
import { logout } from "@/app/actions";
import { requireRole } from "@/lib/session";

const NAV = [
  { href: "#overview", label: "Overview", icon: Home },
  { href: "#integrity", label: "Audit integrity", icon: Shield },
  { href: "#audit", label: "Audit log", icon: Activity },
  { href: "#users", label: "Users & roles", icon: Users },
  { href: "#backups", label: "Backups", icon: Database },
];

export const dynamic = "force-dynamic";

/** Admin shell. Admins only; everyone else is sent to their own home page. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("admin");
  return (
    <div className="flex min-h-screen">
      <nav aria-label="Admin" className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-7 border-r border-line px-5 py-7 lg:flex">
        <div className="flex items-center gap-2.5 px-2">
          <Logo />
          <span className="rounded-full bg-[#1C2208] px-2 py-0.5 text-[11px] font-semibold text-lime">ADMIN</span>
        </div>
        <div className="flex flex-col gap-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <a key={href} href={href} className="flex items-center gap-3 rounded-[14px] px-3.5 py-3 text-sm text-muted transition hover:bg-panel hover:text-fg">
              <Icon size={18} />
              {label}
            </a>
          ))}
        </div>
        <form action={logout} className="mt-auto">
          <button type="submit" className="flex w-full items-center gap-3 rounded-[14px] px-3.5 py-3 text-sm text-muted hover:bg-panel hover:text-fg">
            <Logout size={18} />
            Log out <span className="truncate text-dim">· {session.name.split(" ")[0]}</span>
          </button>
        </form>
      </nav>
      <main className="min-w-0 flex-1 px-5 pb-16 pt-6 sm:px-8 lg:px-10 lg:pt-8">{children}</main>
    </div>
  );
}
