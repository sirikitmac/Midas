"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "./Logo";
import { Activity, Home, Logout, Shield, Transfer, User, Wallet } from "./Icons";
import { cn } from "@/lib/format";
import { logout } from "@/app/actions";

const items = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/wallets", label: "Wallets", icon: Wallet },
  { href: "/send", label: "Transfers", icon: Transfer },
  { href: "/activity", label: "Activity", icon: Activity },
  { href: "/security", label: "Security", icon: Shield },
];

/** Desktop sidebar (lg and up). */
export function Sidebar({ name }: { name: string }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-7 border-r border-line px-5 py-7 lg:flex">
      <Link href="/dashboard" className="px-2">
        <Logo />
      </Link>
      <div className="flex flex-col gap-1">
        {items.map(({ href, label, icon: Icon }) => {
          const on = path === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={on ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-[14px] px-3.5 py-3 text-sm transition",
                on ? "bg-panel-2 font-medium text-fg" : "text-muted hover:bg-panel hover:text-fg",
              )}
            >
              <Icon size={18} />
              {label}
            </Link>
          );
        })}
      </div>
      <div className="mt-auto flex flex-col gap-3">
        <div className="flex flex-col gap-2 rounded-[18px] border border-[#1E1E24] bg-panel p-4">
          <div className="flex items-center gap-2 text-[13px] font-semibold">
            <span className="h-2 w-2 rounded-full bg-lime" />
            Tamper-evident ledger
          </div>
          <p className="text-xs leading-relaxed text-muted">Every peso you move is recorded in a SHA-256 hash chain that is checked every hour.</p>
        </div>
        <form action={logout}>
          <button type="submit" className="flex w-full items-center gap-3 rounded-[14px] px-3.5 py-3 text-sm text-muted hover:bg-panel hover:text-fg">
            <Logout size={18} />
            Log out <span className="truncate text-dim">· {name.split(" ")[0]}</span>
          </button>
        </form>
      </div>
    </nav>
  );
}

/** Floating pill nav for phones and tablets (below lg). */
export function BottomNav() {
  const path = usePathname();
  const mobile = [
    { href: "/dashboard", label: "Home", icon: Home },
    { href: "/send", label: "Transfers", icon: Transfer },
    { href: "/wallets", label: "Wallets", icon: Wallet },
    { href: "/profile", label: "Profile", icon: User },
  ];
  return (
    <nav
      aria-label="Main"
      className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[#2A2A31] bg-[rgba(28,28,33,.82)] p-1.5 shadow-[0_10px_30px_rgba(0,0,0,.6)] backdrop-blur-xl lg:hidden"
    >
      {mobile.map(({ href, label, icon: Icon }) => {
        const on = path === href;
        return on ? (
          <Link key={href} href={href} aria-current="page" className="flex h-11 items-center gap-2 rounded-full bg-fg px-4.5 text-sm font-semibold text-ink">
            <Icon size={18} />
            {label}
          </Link>
        ) : (
          <Link key={href} href={href} aria-label={label} className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:text-fg">
            <Icon size={20} />
          </Link>
        );
      })}
    </nav>
  );
}
