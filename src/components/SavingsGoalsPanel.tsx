"use client";

import { useState } from "react";
import type { SavingsGoal } from "@/lib/mock-data";
import { cn, peso } from "@/lib/format";
import { triggerHaptic } from "@/lib/haptics";
import { useWalletStore } from "@/components/WalletStore";
import { Laptop, Plane, Plus, Shield, Sparkles } from "./Icons";

const GOAL_ICON: Record<SavingsGoal["icon"], typeof Shield> = {
  shield: Shield,
  plane: Plane,
  laptop: Laptop,
};

const GOAL_ACCENT: Record<SavingsGoal["accent"], { bar: string; iconBg: string; text: string }> = {
  emerald: { bar: "bg-lime", iconBg: "bg-[#0F241D] border-lime/25 text-lime", text: "text-lime" },
  blue: { bar: "bg-blue", iconBg: "bg-[#142038] border-blue/30 text-blue-tint", text: "text-blue-tint" },
  violet: { bar: "bg-[#8B5CF6]", iconBg: "bg-[#1E1930] border-[#8B5CF6]/30 text-[#C4B5FD]", text: "text-[#C4B5FD]" },
};

const TOPUP_PRESETS = [
  { label: "+₱500", centavos: 50000 },
  { label: "+₱2,000", centavos: 200000 },
  { label: "+₱6,000", centavos: 600000 },
];

export default function SavingsGoalsPanel() {
  const { savingsGoals, wallets, topUpGoal } = useWalletStore();
  const [activeGoalId, setActiveGoalId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [celebration, setCelebration] = useState<string>("");
  const [error, setError] = useState("");

  const mainWallet = wallets[0];

  async function handleTopUp(goal: SavingsGoal, amountCentavos: number) {
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await topUpGoal({ goalId: goal.id, fromWalletId: mainWallet.id, amountCentavos });
      if (!res.ok) {
        triggerHaptic("error");
        setError(res.error);
        return;
      }
      triggerHaptic("success");
      if (res.milestoneReached) {
        setCelebration(`Milestone unlocked! ${goal.name} crossed ${res.milestoneReached}% of your goal.`);
      } else {
        setCelebration(`Added ${peso(amountCentavos).text} to ${goal.name}.`);
      }
      setActiveGoalId(null);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section id="goals" className="scroll-mt-24 rounded-2xl border border-line bg-panel p-6">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h2 className="num text-[17px] font-semibold">Savings Pockets &amp; Goals</h2>
          <p className="mt-0.5 text-xs text-muted">Top up from {mainWallet.name} · {peso(mainWallet.balance).text} available</p>
        </div>
      </div>

      {celebration && (
        <div
          role="status"
          aria-live="polite"
          className="animate-receipt-pop mt-4 flex items-center gap-2 rounded-xl border border-lime/30 bg-[#0D281F] px-3.5 py-2.5 text-xs font-medium text-lime"
        >
          <Sparkles size={15} className="shrink-0" />
          <span>{celebration}</span>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2 text-xs text-danger">
          {error}
        </p>
      )}

      <div className="mt-5 flex flex-col divide-y divide-line">
        {savingsGoals.map((goal) => {
          const Icon = GOAL_ICON[goal.icon];
          const style = GOAL_ACCENT[goal.accent];
          const pct = Math.min(100, Math.round((goal.saved / Math.max(1, goal.target)) * 100));
          const isOpen = activeGoalId === goal.id;

          return (
            <div key={goal.id} className="py-4 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border", style.iconBg)}>
                    <Icon size={18} />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-fg">{goal.name}</div>
                    <div className="mt-0.5 text-xs text-muted">
                      <span className="num font-medium text-fg">{peso(goal.saved).text.replace(/\.\d+$/, "")}</span>
                      {" "}of{" "}
                      <span className="num">{peso(goal.target).text.replace(/\.\d+$/, "")}</span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className={cn("mono-num text-xs font-semibold", style.text)}>{pct}%</span>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setError("");
                      setActiveGoalId(isOpen ? null : goal.id);
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-line-2 bg-panel-2 px-3 text-xs font-semibold text-fg transition hover:border-blue-soft"
                  >
                    <Plus size={13} />
                    Top up
                  </button>
                </div>
              </div>

              {/* Animated Goal Fill Bar */}
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-panel-2">
                <div
                  className={cn("h-full rounded-full transition-[width] duration-500 ease-out", style.bar)}
                  style={{ width: `${pct}%` }}
                />
              </div>

              {isOpen && (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel-2/60 p-3">
                  <span className="text-xs text-muted">Quick top-up:</span>
                  {TOPUP_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleTopUp(goal, preset.centavos)}
                      className="num h-8 rounded-full bg-blue px-3.5 text-xs font-semibold text-white transition hover:bg-blue-soft disabled:opacity-50"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
