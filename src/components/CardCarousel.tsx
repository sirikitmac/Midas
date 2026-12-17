"use client";

import { useEffect, useRef, useState } from "react";
import type { Wallet } from "@/lib/mock-data";
import { cn, peso, shortMonthYear } from "@/lib/format";
import { triggerHaptic } from "@/lib/haptics";
import { useWalletStore } from "@/components/WalletStore";
import {
  ChevronLeft,
  ChevronRight,
  Contactless,
  Eye,
  EyeOff,
  KeyRound,
  Refresh,
  Sliders,
  Snowflake,
} from "./Icons";

const CARD_FINISH: Record<Wallet["theme"], { bg: string; border: string; badge: string }> = {
  blue: {
    bg: "linear-gradient(135deg,#0C1A3D 0%,#1E3F8A 55%,#3563CC 100%)",
    border: "rgba(156,186,255,0.28)",
    badge: "Physical Metal",
  },
  graphite: {
    bg: "linear-gradient(135deg,#181B24 0%,#262D3D 55%,#3A4458 100%)",
    border: "rgba(255,255,255,0.16)",
    badge: "Disposable Virtual",
  },
  lime: {
    bg: "linear-gradient(135deg,#0B241D 0%,#143E32 55%,#1E5B4A 100%)",
    border: "rgba(52,211,153,0.28)",
    badge: "Savings Pocket",
  },
};

const LIMIT_PRESETS = [500000, 1500000, 5000000, 10000000]; // ₱5k, ₱15k, ₱50k, ₱100k

export default function CardCarousel() {
  const { wallets, toggleCardFreeze, updateCardLimit, regenerateVirtualCard } = useWalletStore();
  const [activeIndex, setActiveIndex] = useState(0);
  const [hidden, setHidden] = useState(false);
  const [pinVisible, setPinVisible] = useState(false);
  const [limitOpen, setLimitOpen] = useState(false);
  const [toast, setToast] = useState("");
  const trackRef = useRef<HTMLDivElement>(null);

  const safeIdx = Math.min(activeIndex, Math.max(0, wallets.length - 1));
  const current = wallets[safeIdx];

  // Auto-hide revealed PIN after 8 seconds
  useEffect(() => {
    if (!pinVisible) return;
    const id = window.setTimeout(() => setPinVisible(false), 8000);
    return () => window.clearTimeout(id);
  }, [pinVisible, safeIdx]);

  // Clear PIN when switching cards
  useEffect(() => {
    setPinVisible(false);
  }, [safeIdx]);

  function selectCard(idx: number) {
    const clamped = Math.max(0, Math.min(wallets.length - 1, idx));
    triggerHaptic("light");
    setActiveIndex(clamped);
    const el = trackRef.current;
    if (el) {
      const child = el.children[clamped] as HTMLElement | undefined;
      child?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }

  function flash(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? "" : cur)), 2800);
  }

  function handleFreeze() {
    triggerHaptic("medium");
    const willFreeze = !current.frozen;
    toggleCardFreeze(current.id);
    flash(willFreeze ? `${current.name} frozen — outgoing payments paused.` : `${current.name} unfrozen and active.`);
  }

  function handlePinToggle() {
    triggerHaptic("medium");
    setPinVisible((v) => !v);
  }

  function handleLimitChange(centavos: number) {
    triggerHaptic("light");
    updateCardLimit(current.id, centavos);
    flash(`Daily limit updated to ${peso(centavos).text}.`);
  }

  function handleRegenerate() {
    triggerHaptic("medium");
    regenerateVirtualCard(current.id);
    flash("Disposable card number & CVV rotated.");
  }

  return (
    <section className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="num text-[17px] font-semibold">Cards &amp; Pockets</h2>
          <p className="text-xs text-muted">Swipe between physical, disposable virtual, and savings pocket cards</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("medium");
              setHidden((h) => !h);
            }}
            aria-label={hidden ? "Show balances" : "Hide balances"}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-line-2 bg-panel-2 text-muted transition hover:border-muted hover:text-fg"
          >
            {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
          <button
            type="button"
            onClick={() => selectCard(safeIdx - 1)}
            disabled={safeIdx === 0}
            aria-label="Previous card"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-line-2 bg-panel-2 text-fg transition hover:border-muted disabled:opacity-35"
          >
            <ChevronLeft size={15} />
          </button>
          <button
            type="button"
            onClick={() => selectCard(safeIdx + 1)}
            disabled={safeIdx === wallets.length - 1}
            aria-label="Next card"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-line-2 bg-panel-2 text-fg transition hover:border-muted disabled:opacity-35"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      {/* Horizontal Swipeable Card Carousel */}
      <div
        ref={trackRef}
        className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto p-1.5 pb-2.5"
      >
        {wallets.map((w, idx) => {
          const finish = CARD_FINISH[w.theme];
          const isCurrent = idx === safeIdx;
          return (
            <button
              key={w.id}
              type="button"
              onClick={() => selectCard(idx)}
              className={cn(
                "relative flex h-[204px] w-[308px] shrink-0 snap-center flex-col justify-between overflow-hidden rounded-2xl border p-5 text-left transition-[transform,opacity] duration-200 sm:w-[348px]",
                isCurrent ? "opacity-100 ring-2 ring-blue-soft/70 ring-offset-2 ring-offset-panel" : "opacity-65 hover:opacity-90",
              )}
              style={{ background: finish.bg, borderColor: finish.border }}
            >
              {w.frozen && (
                <div className="pointer-events-none absolute inset-0 bg-[#0B1628]/65 backdrop-blur-[1.5px]" aria-hidden="true" />
              )}

              <div className="relative z-10 flex items-center justify-between text-white">
                <div className="flex items-center gap-2">
                  <span className="num text-sm font-semibold">Midas</span>
                  <span className="text-[11px] opacity-75">· {finish.badge}</span>
                </div>
                {w.frozen ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-tint">
                    <Snowflake size={14} /> Frozen
                  </span>
                ) : (
                  <Contactless size={18} className="opacity-80" />
                )}
              </div>

              <div className="relative z-10 text-white">
                <div className="text-xs opacity-75">{w.name}</div>
                <div className="num mt-0.5 text-[28px] font-semibold tracking-tight">
                  {hidden ? "₱ ••••••" : peso(w.balance).text}
                </div>
              </div>

              <div className="relative z-10 flex items-center justify-between text-xs text-white/85">
                <span className="mono-num">•••• •••• •••• {w.last4}</span>
                <span className="mono-num">
                  {w.cardKind === "virtual" && w.cvv ? `CVV ${w.cvv}` : `Opened ${shortMonthYear(w.openedAt)}`}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Dot indicators */}
      <div className="mt-3 flex items-center justify-center gap-1.5">
        {wallets.map((w, idx) => (
          <button
            key={w.id}
            type="button"
            aria-label={`Select ${w.name}`}
            onClick={() => selectCard(idx)}
            className={cn(
              "h-1.5 rounded-full transition-[width,background-color] duration-200",
              idx === safeIdx ? "w-6 bg-blue" : "w-1.5 bg-line-2 hover:bg-muted",
            )}
          />
        ))}
      </div>

      {/* Instant Card Control Toggles: Freeze Card | View PIN | Set Limits */}
      <div className="mt-5 grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={handleFreeze}
          aria-pressed={Boolean(current.frozen)}
          className={cn(
            "flex h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl border text-xs font-semibold transition active:scale-[0.98]",
            current.frozen
              ? "border-blue-soft bg-[#17233A] text-blue-tint"
              : "border-line-2 bg-panel-2 text-fg hover:border-muted",
          )}
        >
          <Snowflake size={18} />
          <span>{current.frozen ? "Unfreeze" : "Freeze Card"}</span>
        </button>

        <button
          type="button"
          onClick={handlePinToggle}
          aria-pressed={pinVisible}
          className={cn(
            "flex h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl border text-xs font-semibold transition active:scale-[0.98]",
            pinVisible
              ? "border-lime/40 bg-[#0D281F] text-lime"
              : "border-line-2 bg-panel-2 text-fg hover:border-muted",
          )}
        >
          <KeyRound size={18} />
          <span>{pinVisible ? `PIN: ${current.pin}` : "View PIN"}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic("light");
            setLimitOpen((o) => !o);
          }}
          aria-expanded={limitOpen}
          className={cn(
            "flex h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl border text-xs font-semibold transition active:scale-[0.98]",
            limitOpen
              ? "border-blue-soft bg-[#17233A] text-blue-tint"
              : "border-line-2 bg-panel-2 text-fg hover:border-muted",
          )}
        >
          <Sliders size={18} />
          <span>Set Limits</span>
        </button>
      </div>

      {/* Disposable virtual card quick rotation bar */}
      {current.cardKind === "virtual" && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-panel-2/60 px-4 py-3 text-xs">
          <span className="text-muted">
            Disposable protection · <span className="mono-num text-fg">•••• {current.last4} · CVV {current.cvv}</span>
          </span>
          <button
            type="button"
            onClick={handleRegenerate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line-2 bg-panel px-3 py-1.5 font-semibold text-blue-tint transition hover:border-blue-soft"
          >
            <Refresh size={13} />
            Rotate number
          </button>
        </div>
      )}

      {/* Inline Daily Limit Drawer */}
      {limitOpen && (
        <div className="mt-4 rounded-xl border border-line-2 bg-panel-2/60 p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-muted">Daily spending limit ({current.name})</span>
            <span className="num text-base font-semibold text-fg">{peso(current.dailyLimit).text}</span>
          </div>
          <input
            type="range"
            aria-label="Daily spending limit"
            min={500000}
            max={10000000}
            step={500000}
            value={current.dailyLimit}
            onChange={(e) => handleLimitChange(Number(e.target.value))}
            className="mt-3 w-full accent-blue"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {LIMIT_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleLimitChange(preset)}
                className={cn(
                  "num h-8 rounded-full border px-3 text-xs font-medium transition",
                  current.dailyLimit === preset
                    ? "border-blue-soft bg-blue text-white"
                    : "border-line-2 bg-panel text-muted hover:text-fg",
                )}
              >
                {peso(preset).text.replace(/\.\d+$/, "")}
              </button>
            ))}
          </div>
        </div>
      )}

      {toast && (
        <p role="status" aria-live="polite" className="mt-3 rounded-lg border border-lime/25 bg-lime/10 px-3.5 py-2 text-xs font-medium text-lime">
          {toast}
        </p>
      )}
    </section>
  );
}
