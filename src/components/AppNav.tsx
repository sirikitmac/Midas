"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "./Logo";
import { Activity, Home, Logout, QrCode, Scan, Shield, Transfer, User, Wallet } from "./Icons";
import { cn } from "@/lib/format";
import { logout } from "@/app/actions";
import { triggerHaptic } from "@/lib/haptics";

const items = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/wallets", label: "Cards & Pockets", icon: Wallet },
  { href: "/send", label: "Transfers", icon: Transfer },
  { href: "/qr", label: "Scan & Pay", icon: QrCode },
  { href: "/activity", label: "Activity", icon: Activity },
  { href: "/security", label: "Security", icon: Shield },
];

/** Desktop sidebar (lg and up). */
export function Sidebar() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-panel/50 px-4 py-6 lg:flex">
      <Link href="/dashboard" className="px-2.5 py-1">
        <Logo />
      </Link>
      <div className="mt-7 flex flex-col gap-0.5">
        {items.map(({ href, label, icon: Icon }) => {
          const on = path === href;
          return (
            <Link
              key={href}
              href={href}
              onClick={() => triggerHaptic("light")}
              aria-current={on ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 text-[14px] transition-colors duration-150",
                on
                  ? "border border-line-2 bg-panel-2 font-medium text-fg"
                  : "border border-transparent text-muted hover:bg-panel hover:text-fg",
              )}
            >
              <Icon size={17} className={on ? "text-blue-tint" : "text-dim"} />
              {label}
            </Link>
          );
        })}
      </div>
      <div className="mt-auto flex flex-col gap-3 border-t border-line pt-4">
        <div className="px-2.5">
          <div className="flex items-center gap-2 text-[13px] font-medium text-fg">
            <Shield size={14} className="shrink-0 text-lime" />
            Tamper-evident ledger
          </div>
          <p className="mono-num mt-1 text-[11px] text-muted">
            SHA-256 chain · checked hourly
          </p>
        </div>
        <form action={logout}>
          <button
            type="submit"
            className="flex w-full items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 text-[14px] text-muted transition-colors duration-150 hover:bg-panel hover:text-fg"
          >
            <Logout size={17} className="text-dim" />
            Log out
          </button>
        </form>
      </div>
    </nav>
  );
}

/** Mobile bottom navigation bar with prominent raised Center QR Scanner button. */
export function BottomNav() {
  const path = usePathname();
  const left = [
    { href: "/dashboard", label: "Home", icon: Home },
    { href: "/send", label: "Send", icon: Transfer },
  ];
  const right = [
    { href: "/wallets", label: "Cards", icon: Wallet },
    { href: "/profile", label: "Profile", icon: User },
  ];
  const qrActive = path === "/qr";

  return (
    <nav
      aria-label="Main"
      className="fixed bottom-3.5 left-1/2 z-50 flex w-[calc(100%-1.5rem)] max-w-[390px] -translate-x-1/2 items-center justify-between rounded-2xl border border-line-2 bg-panel/95 px-2.5 py-1.5 shadow-[0_14px_38px_rgba(0,0,0,0.65)] backdrop-blur-xl lg:hidden"
    >
      <div className="flex flex-1 items-center justify-around">
        {left.map(({ href, label, icon: Icon }) => {
          const on = path === href;
          return (
            <Link
              key={href}
              href={href}
              onClick={() => triggerHaptic("light")}
              aria-current={on ? "page" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-1.5 text-[11px] font-medium transition-colors",
                on ? "text-fg" : "text-muted hover:text-fg",
              )}
            >
              <Icon size={18} className={on ? "text-blue-tint" : undefined} />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>

      {/* Prominent raised center QR button */}
      <Link
        href="/qr"
        onClick={() => triggerHaptic("medium")}
        aria-label="Scan QR or show my QR"
        aria-current={qrActive ? "page" : undefined}
        className={cn(
          "relative -mt-6 flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue text-white shadow-[0_10px_28px_rgba(59,111,245,0.48)] ring-4 ring-ink transition-transform active:scale-95",
          qrActive && "bg-blue-soft ring-blue/40",
        )}
      >
        <Scan size={23} strokeWidth={2.2} />
      </Link>

      <div className="flex flex-1 items-center justify-around">
        {right.map(({ href, label, icon: Icon }) => {
          const on = path === href;
          return (
            <Link
              key={href}
              href={href}
              onClick={() => triggerHaptic("light")}
              aria-current={on ? "page" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-1.5 text-[11px] font-medium transition-colors",
                on ? "text-fg" : "text-muted hover:text-fg",
              )}
            >
              <Icon size={18} className={on ? "text-blue-tint" : undefined} />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
