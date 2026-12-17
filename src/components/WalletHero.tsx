"use client";

import Link from "next/link";
import { useState } from "react";
import type { Wallet } from "@/lib/types";
import { peso, cn } from "@/lib/format";
import { ArrowDownLeft, ArrowUpRight, Contactless, Eye, EyeOff, Minus, Plus } from "./Icons";

const CARD_THEMES: Record<Wallet["theme"], { bg: string; fg: string }> = {
  blue: { bg: "linear-gradient(135deg,#132B6B 0%,#3D7BFF 55%,#A9C2FF 100%)", fg: "#F5F5F7" },
  graphite: { bg: "linear-gradient(135deg,#1C1C21 0%,#4A4A53 55%,#8A8A94 100%)", fg: "#F5F5F7" },
  lime: { bg: "linear-gradient(135deg,#8FC417 0%,#C6F432 55%,#E6FF9C 100%)", fg: "#08080A" },
};

type Props = { wallets: Wallet[]; compact?: boolean };

/**
 * Stacked wallet cards.
 * - Tap a card behind the front one -> it slides forward (switches wallet).
 * - Tap the front card -> it flips to show wallet details.
 */
export default function WalletHero({ wallets, compact = false }: Props) {
  const [active, setActive] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [hidden, setHidden] = useState(false);

  const n = wallets.length;
  const current = wallets[active];
  const bal = peso(current.balance);
  const total = peso(wallets.reduce((s, w) => s + w.balance, 0));

  const step = compact ? 21 : 28;
  const cardH = compact ? 190 : 200;

  function tap(i: number, depth: number) {
    if (depth === 0) setFlipped((f) => !f);
    else {
      setActive(i);
      setFlipped(false);
    }
  }

  const deck = (
    <div className="flex flex-col gap-3.5">
      <div className="relative" style={{ height: cardH + step * (n - 1) + 6 }}>
        {wallets.map((w, i) => {
          const depth = (i - active + n) % n;
          const theme = CARD_THEMES[w.theme];
          const isFront = depth === 0;
          return (
            <button
              key={w.id}
              type="button"
              onClick={() => tap(i, depth)}
              aria-label={isFront ? (flipped ? "Flip card back" : `Flip ${w.name} card to see details`) : `Switch to ${w.name}`}
              className="perspective absolute inset-x-0 top-0 cursor-pointer rounded-[22px] text-left outline-none transition-[transform,opacity] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] focus-visible:ring-2 focus-visible:ring-blue-tint"
              style={{
                height: cardH,
                transform: `translateY(${step * (n - 1) - step * depth}px) scale(${1 - 0.06 * depth})`,
                zIndex: 10 - depth,
                opacity: isFront ? 1 : Math.max(0.3, 0.7 - 0.2 * depth),
              }}
            >
              <div
                className="preserve-3d relative h-full w-full transition-transform duration-700 ease-[cubic-bezier(.3,.7,.2,1)]"
                style={{ transform: `rotateY(${isFront && flipped ? 180 : 0}deg)` }}
              >
                {/* Front */}
                <div
                  className="backface-hidden absolute inset-0 flex flex-col justify-between rounded-[22px] px-5.5 py-5 shadow-[0_18px_40px_rgba(0,0,0,.55),inset_0_1px_0_rgba(255,255,255,.25)]"
                  style={{ background: theme.bg, color: theme.fg }}
                >
                  <div className="flex items-center justify-between">
                    <span className="num text-[15px] font-bold">Midas</span>
                    <Contactless size={20} />
                  </div>
                  <div>
                    <div className="text-xs opacity-85">{w.name}</div>
                    <div className="num mt-0.5 text-[26px] font-semibold">
                      {hidden ? "₱ ••••" : peso(w.balance).text}
                    </div>
                  </div>
                  <div className="flex justify-between text-[13px] opacity-90">
                    <span className="num">•••• {w.last4}</span>
                    <span>{w.type}</span>
                  </div>
                </div>
                {/* Back */}
                <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col gap-2.5 rounded-[22px] border border-[#2A2A31] bg-panel-2 px-5.5 py-5 text-[13px] shadow-[0_18px_40px_rgba(0,0,0,.55)]">
                  <div className="-mx-5.5 h-8 bg-[#0B0B0D]" />
                  <Row label="Wallet ID" value={w.walletNo ?? `MD-${w.last4}`} mono />
                  <Row label="Opened" value={new Date(w.openedAt).toLocaleDateString("en-PH", { month: "short", year: "numeric" })} />
                  <Row label="Ledger" value="Verified" accent />
                </div>
              </div>
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          {wallets.map((w, i) => (
            <button
              key={w.id}
              type="button"
              aria-label={`Show ${w.name}`}
              onClick={() => {
                setActive(i);
                setFlipped(false);
              }}
              className={cn("h-1.5 rounded-full transition-all", i === active ? "w-5 bg-fg" : "w-1.5 bg-[#3A3A42]")}
            />
          ))}
        </div>
        <span className="text-xs text-muted">Tap a card to switch · tap again to flip</span>
      </div>
    </div>
  );

  const balance = (
    <div className={compact ? "text-center" : ""}>
      <div className={cn("flex items-center gap-2.5 text-sm text-muted", compact && "justify-center")}>
        {current.name} balance
        <button
          type="button"
          onClick={() => setHidden((h) => !h)}
          aria-label={hidden ? "Show balances" : "Hide balances"}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-line text-fg"
        >
          {hidden ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>
      <div className={cn("num mt-2 font-semibold leading-none", compact ? "text-[46px]" : "text-[44px] sm:text-[60px]")}>
        {hidden ? (
          "₱••••••"
        ) : (
          <>
            ₱{bal.whole}
            <span className="text-dim">.{bal.cents}</span>
          </>
        )}
      </div>
      {!compact && (
        <div className="mt-3 text-sm text-muted">
          All wallets · <span className="num text-fg">{hidden ? "₱ ••••••" : total.text}</span>
        </div>
      )}
    </div>
  );

  const actions = (
    <div className={cn("grid gap-2 sm:gap-2.5", compact ? "grid-cols-3" : "grid-cols-4")}>
      <Link href="/send" className="flex h-[72px] flex-col items-center justify-center gap-1.5 rounded-[20px] bg-blue text-[13px] font-semibold text-white transition hover:bg-blue-soft">
        <ArrowUpRight size={20} strokeWidth={2.2} />
        Send
      </Link>
      <ActionButton icon={<ArrowDownLeft size={20} />} label={compact ? "Receive" : "Request"} />
      <ActionButton icon={<Plus size={20} />} label="Cash in" />
      {!compact && <ActionButton icon={<Minus size={20} />} label="Cash out" />}
    </div>
  );

  if (compact) {
    return (
      <div className="flex flex-col gap-5">
        {deck}
        {balance}
        {actions}
      </div>
    );
  }

  return (
    <section className="flex flex-wrap items-center gap-8 rounded-[28px] border border-line bg-panel p-5 sm:p-7">
      <div className="w-full max-w-[380px] flex-[1_1_300px]">{deck}</div>
      <div className="flex flex-[1_1_260px] flex-col gap-6">
        {balance}
        {actions}
      </div>
    </section>
  );
}

function Row({ label, value, mono, accent }: { label: string; value: string; mono?: boolean; accent?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted">{label}</span>
      <span className={cn(mono && "num", accent && "text-lime")}>{value}</span>
    </div>
  );
}

function ActionButton({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <button
      type="button"
      className="flex h-[72px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-[20px] border border-line-2 bg-panel-2 whitespace-nowrap text-xs font-medium transition hover:border-[#3A3A42] sm:text-[13px]"
    >
      {icon}
      {label}
    </button>
  );
}
