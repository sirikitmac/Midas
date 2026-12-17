"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { billers, type Wallet } from "@/lib/mock-data";
import { peso, cn, shortMonthYear } from "@/lib/format";
import { parsePesoInputToCentavos, type WalletOpKind } from "@/lib/wallet-logic";
import { triggerHaptic } from "@/lib/haptics";
import { useWalletStore } from "@/components/WalletStore";
import {
  ArrowUpRight,
  Contactless,
  Eye,
  EyeOff,
  Plus,
  Receipt,
  Scan,
  Snowflake,
} from "./Icons";

const CARD_THEMES: Record<Wallet["theme"], { bg: string; fg: string; border: string }> = {
  blue: {
    bg: "linear-gradient(135deg,#0D1A3A 0%,#1E3A7A 52%,#345CB5 100%)",
    fg: "#F5F7FA",
    border: "rgba(156,186,255,0.24)",
  },
  graphite: {
    bg: "linear-gradient(135deg,#181B23 0%,#262C3B 52%,#3A4356 100%)",
    fg: "#F5F7FA",
    border: "rgba(255,255,255,0.14)",
  },
  lime: {
    bg: "linear-gradient(135deg,#0C231D 0%,#143B31 52%,#1F5747 100%)",
    fg: "#F5F7FA",
    border: "rgba(52,211,153,0.24)",
  },
};

const OP_META: Record<WalletOpKind, { title: string; cta: string; counterpartyLabel: string; placeholder: string }> = {
  cash_in: { title: "Cash in", cta: "Confirm cash in", counterpartyLabel: "Channel / Cashier", placeholder: "Cashier 03" },
  cash_out: { title: "Cash out", cta: "Confirm cash out", counterpartyLabel: "Channel / Cashier", placeholder: "Cashier 01" },
  request: { title: "Request money", cta: "Send request", counterpartyLabel: "Request from", placeholder: "Mia Reyes" },
  bill: { title: "Pay bills", cta: "Pay bill now", counterpartyLabel: "Biller name", placeholder: "Lanao Power and Light" },
};

type Props = { wallets: Wallet[]; compact?: boolean };

/**
 * Tactile Hero Balance Card + 4-Icon Quick Action Dock (Send, Cash In, Scan QR, Bills).
 * - Tap a card behind the front one -> switches wallet with haptic pulse.
 * - Tap the front card -> flips to show Wallet ID and ledger verification.
 */
export default function WalletHero({ wallets, compact = false }: Props) {
  const { runWalletOp } = useWalletStore();
  const [active, setActive] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [hidden, setHidden] = useState(false);

  const [activeOp, setActiveOp] = useState<WalletOpKind | null>(null);
  const [opAmount, setOpAmount] = useState("");
  const [opCounterparty, setOpCounterparty] = useState("");
  const [opError, setOpError] = useState("");
  const [opSubmitting, setOpSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  const n = wallets.length;
  const safeActive = active < n ? active : 0;
  const current = wallets[safeActive];
  const bal = useMemo(() => peso(current.balance), [current.balance]);
  const total = useMemo(() => peso(wallets.reduce((s, w) => s + w.balance, 0)), [wallets]);

  const step = compact ? 18 : 24;
  const cardH = compact ? 182 : 192;

  useEffect(() => {
    if (!activeOp) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !opSubmitting) setActiveOp(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeOp, opSubmitting]);

  function openOp(kind: WalletOpKind) {
    triggerHaptic("light");
    setActiveOp(kind);
    if (kind === "bill") {
      setOpCounterparty(billers[0].name);
      setOpAmount((billers[0].suggestedAmount / 100).toFixed(2));
    } else {
      setOpAmount("");
      setOpCounterparty("");
    }
    setOpError("");
    setStatusMessage("");
  }

  async function submitOp(e: React.FormEvent) {
    e.preventDefault();
    if (!activeOp || opSubmitting) return;
    setOpError("");
    const centavos = parsePesoInputToCentavos(opAmount);
    if (centavos <= 0) {
      triggerHaptic("error");
      setOpError("Enter a valid amount greater than ₱0.00.");
      return;
    }
    setOpSubmitting(true);
    try {
      const res = await runWalletOp({
        walletId: current.id,
        kind: activeOp,
        amountCentavos: centavos,
        counterparty: opCounterparty,
      });
      if (!res.ok) {
        triggerHaptic("error");
        setOpError(res.error);
        return;
      }
      triggerHaptic("success");
      setStatusMessage(
        `${activeOp === "bill" ? `Paid ${opCounterparty || "bill"}` : OP_META[activeOp].title} · ${peso(centavos).text} posted on ${current.name}.`,
      );
      setActiveOp(null);
    } finally {
      setOpSubmitting(false);
    }
  }

  function tap(i: number, depth: number) {
    triggerHaptic("light");
    if (depth === 0) setFlipped((f) => !f);
    else {
      setActive(i);
      setFlipped(false);
    }
  }

  function toggleHidden() {
    triggerHaptic("medium");
    setHidden((h) => !h);
  }

  const deck = (
    <div className="flex flex-col gap-3">
      <div className="relative" style={{ height: cardH + step * (n - 1) + 6 }}>
        {wallets.map((w, i) => {
          const depth = (i - safeActive + n) % n;
          const theme = CARD_THEMES[w.theme];
          const isFront = depth === 0;
          const scale = Number((1 - 0.055 * depth).toFixed(3));
          const opacity = isFront ? 1 : Number(Math.max(0.32, 0.72 - 0.2 * depth).toFixed(2));
          return (
            <button
              key={w.id}
              type="button"
              onClick={() => tap(i, depth)}
              aria-label={isFront ? (flipped ? "Flip card back" : `Flip ${w.name} card to see details`) : `Switch to ${w.name}`}
              className="perspective absolute inset-x-0 top-0 cursor-pointer rounded-2xl text-left outline-none transition-[transform,opacity] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] focus-visible:ring-2 focus-visible:ring-blue-tint"
              style={{
                height: cardH,
                transform: `translateY(${step * (n - 1) - step * depth}px) scale(${scale})`,
                zIndex: 10 - depth,
                opacity,
              }}
            >
              <span
                className="preserve-3d relative block h-full w-full transition-transform duration-700 ease-[cubic-bezier(.3,.7,.2,1)]"
                style={{ transform: `rotateY(${isFront && flipped ? 180 : 0}deg)` }}
              >
                {/* Front */}
                <span
                  className="backface-hidden absolute inset-0 flex flex-col justify-between overflow-hidden rounded-2xl border px-5 py-4.5 shadow-[0_16px_36px_rgba(0,0,0,.45),inset_0_1px_0_rgba(255,255,255,.16)]"
                  style={{ background: theme.bg, color: theme.fg, borderColor: theme.border }}
                >
                  {w.frozen && (
                    <span className="pointer-events-none absolute inset-0 bg-[#0B1628]/60 backdrop-blur-[1px]" aria-hidden="true" />
                  )}
                  <span className="relative z-10 flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <span className="num text-[14px] font-semibold tracking-tight">Midas</span>
                      {w.frozen && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-tint">
                          <Snowflake size={12} /> Frozen
                        </span>
                      )}
                    </span>
                    <Contactless size={18} className="opacity-80" />
                  </span>
                  <span className="relative z-10 block">
                    <span className="block text-xs opacity-75">{w.name}</span>
                    <span className="num mt-0.5 block text-[25px] font-semibold tracking-tight">
                      {hidden ? "₱ ••••••" : peso(w.balance).text}
                    </span>
                  </span>
                  <span className="relative z-10 flex justify-between text-xs opacity-80">
                    <span className="mono-num">•••• {w.last4}</span>
                    <span>{w.cardKind === "virtual" ? "Virtual · Dynamic CVV" : w.type}</span>
                  </span>
                </span>
                {/* Back */}
                <span className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col gap-2.5 rounded-2xl border border-line-2 bg-panel-2 px-5 py-4.5 text-[13px] shadow-[0_16px_36px_rgba(0,0,0,.45)]">
                  <span className="-mx-5 block h-7 bg-ink" />
                  <Row label="Wallet ID" value={`MD-${w.last4}-0091`} mono />
                  <Row label="Opened" value={shortMonthYear(w.openedAt)} />
                  <Row label="Ledger" value={w.frozen ? "Frozen" : "Verified"} accent={!w.frozen} />
                </span>
              </span>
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
              aria-pressed={i === safeActive}
              onClick={() => {
                triggerHaptic("light");
                setActive(i);
                setFlipped(false);
              }}
              className={cn(
                "h-1.5 rounded-full transition-[background-color,width] duration-150",
                i === safeActive ? "w-5 bg-fg" : "w-1.5 bg-line-2 hover:bg-muted",
              )}
            />
          ))}
        </div>
        <span className="text-xs text-muted">Tap card to switch or flip</span>
      </div>
    </div>
  );

  const balance = (
    <div className={compact ? "text-center" : ""}>
      <div className={cn("flex items-center gap-2 text-xs font-medium text-muted", compact && "justify-center")}>
        <span>{current.name} · PHP</span>
        <button
          type="button"
          onClick={toggleHidden}
          aria-label={hidden ? "Show balances" : "Hide balances"}
          className="flex h-7 w-7 items-center justify-center rounded-full border border-line-2 bg-panel-2 text-muted transition hover:border-muted hover:text-fg"
        >
          {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
        </button>
      </div>
      <div className={cn("num mt-2 font-semibold leading-none tracking-tight", compact ? "text-[42px]" : "text-[42px] sm:text-[52px]")}>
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
        <div className="mt-2.5 text-xs text-muted">
          Total across all pockets · <span className="num font-medium text-fg">{hidden ? "₱ ••••••" : total.text}</span>
        </div>
      )}
    </div>
  );

  // 4-Icon Quick Action Dock: Send, Cash In, Scan QR, Bills
  const actions = (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-4 gap-2">
        <Link
          href="/send"
          onClick={() => triggerHaptic("light")}
          className="flex h-[68px] flex-col items-center justify-center gap-1.5 rounded-full bg-blue text-xs font-semibold text-white shadow-[0_8px_20px_rgba(59,111,245,0.28)] transition hover:bg-blue-soft active:scale-[0.97]"
        >
          <ArrowUpRight size={18} strokeWidth={2.2} />
          <span>Send</span>
        </Link>
        <DockPill icon={<Plus size={18} />} label="Cash In" onClick={() => openOp("cash_in")} />
        <Link
          href="/qr"
          onClick={() => triggerHaptic("light")}
          className="flex h-[68px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-full border border-line-2 bg-panel-2 whitespace-nowrap text-xs font-medium text-fg transition hover:border-muted active:scale-[0.97]"
        >
          <Scan size={18} className="text-blue-tint" />
          <span>Scan QR</span>
        </Link>
        <DockPill icon={<Receipt size={18} />} label="Bills" onClick={() => openOp("bill")} />
      </div>
      {statusMessage && (
        <p role="status" aria-live="polite" className="rounded-lg border border-lime/25 bg-lime/10 px-3.5 py-2 text-xs font-medium text-lime">
          {statusMessage}
        </p>
      )}
    </div>
  );

  const modal = activeOp ? (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wallet-op-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !opSubmitting) setActiveOp(null);
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-line-2 bg-panel p-6 shadow-[0_24px_64px_rgba(0,0,0,.6)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="wallet-op-title" className="num text-lg font-semibold tracking-tight">{OP_META[activeOp].title}</h3>
            <p className="mt-0.5 text-xs text-muted">
              {current.name} · Available <span className="num text-fg">{peso(current.balance).text}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveOp(null)}
            disabled={opSubmitting}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-line-2 text-xs text-muted transition hover:border-muted hover:text-fg disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        {activeOp === "bill" && (
          <div className="mt-4 grid grid-cols-2 gap-2">
            {billers.map((b) => {
              const selected = opCounterparty === b.name;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    setOpCounterparty(b.name);
                    setOpAmount((b.suggestedAmount / 100).toFixed(2));
                    setOpError("");
                  }}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-left transition-colors",
                    selected
                      ? "border-blue-soft bg-[#172136]"
                      : "border-line-2 bg-panel-2 hover:border-muted",
                  )}
                >
                  <div className="truncate text-xs font-semibold text-fg">{b.name}</div>
                  <div className="mono-num mt-0.5 text-[11px] text-muted">{b.accountMask}</div>
                </button>
              );
            })}
          </div>
        )}

        <form onSubmit={submitOp} noValidate className="mt-5 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="op-amount" className="text-xs font-medium text-muted">Amount (PHP)</label>
            <input
              id="op-amount"
              type="text"
              inputMode="decimal"
              value={opAmount}
              onChange={(e) => setOpAmount(e.target.value.replace(/[^0-9.]/g, ""))}
              placeholder="500.00"
              autoFocus
              className="num h-11 rounded-lg border border-line-2 bg-panel-2 px-3.5 text-base font-semibold outline-none transition placeholder:text-dim focus:border-blue-soft"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="op-counterparty" className="text-xs font-medium text-muted">{OP_META[activeOp].counterpartyLabel}</label>
            <input
              id="op-counterparty"
              type="text"
              value={opCounterparty}
              onChange={(e) => setOpCounterparty(e.target.value)}
              placeholder={OP_META[activeOp].placeholder}
              className="h-11 rounded-lg border border-line-2 bg-panel-2 px-3.5 text-sm outline-none transition placeholder:text-dim focus:border-blue-soft"
            />
          </div>
          {opError && (
            <p role="alert" className="rounded-lg border border-danger/25 bg-danger/10 px-3.5 py-2 text-xs text-danger">
              {opError}
            </p>
          )}
          <div className="mt-1 flex gap-2.5">
            <button
              type="button"
              onClick={() => setActiveOp(null)}
              disabled={opSubmitting}
              className="h-10 flex-1 rounded-lg border border-line-2 text-sm font-medium text-muted transition hover:border-muted hover:text-fg disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={opSubmitting}
              className="h-10 flex-1 rounded-lg bg-blue text-sm font-semibold text-white transition hover:bg-blue-soft disabled:opacity-60"
            >
              {opSubmitting ? "Processing…" : OP_META[activeOp].cta}
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  if (compact) {
    return (
      <>
        <div className="flex flex-col gap-5">
          {deck}
          {balance}
          {actions}
        </div>
        {modal}
      </>
    );
  }

  return (
    <>
      <section className="flex flex-wrap items-center gap-7 rounded-2xl border border-line bg-gradient-to-br from-panel via-panel to-[#161B26] p-5 sm:p-7">
        <div className="w-full max-w-[360px] flex-[1_1_290px]">{deck}</div>
        <div className="flex flex-[1_1_260px] flex-col gap-6">
          {balance}
          {actions}
        </div>
      </section>
      {modal}
    </>
  );
}

function Row({ label, value, mono, accent }: { label: string; value: string; mono?: boolean; accent?: boolean }) {
  return (
    <span className="flex justify-between">
      <span className="text-muted">{label}</span>
      <span className={cn(mono && "mono-num text-xs", accent && "font-medium text-lime")}>{value}</span>
    </span>
  );
}

function DockPill({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-[68px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-full border border-line-2 bg-panel-2 whitespace-nowrap text-xs font-medium text-fg transition hover:border-muted active:scale-[0.97]"
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
