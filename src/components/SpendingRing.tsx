"use client";

import { useMemo, useState } from "react";
import type { Transaction } from "@/lib/mock-data";
import { computeCategoryBreakdown, type CategorySlice } from "@/lib/wallet-logic";
import { cn, peso } from "@/lib/format";
import { triggerHaptic } from "@/lib/haptics";
import { Car, ShoppingBag, Utensils, Zap } from "./Icons";

const CATEGORY_ICON: Record<CategorySlice["category"], typeof Utensils> = {
  food: Utensils,
  transport: Car,
  shopping: ShoppingBag,
  bills: Zap,
};

type Props = {
  transactions: Transaction[];
  compact?: boolean;
};

export default function SpendingRing({ transactions, compact = false }: Props) {
  const { total, slices } = useMemo(() => computeCategoryBreakdown(transactions), [transactions]);
  const [selected, setSelected] = useState<CategorySlice["category"] | null>(null);

  const activeSlice = slices.find((s) => s.category === selected) ?? null;

  const size = compact ? 136 : 168;
  const stroke = compact ? 13 : 16;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  const arcs = useMemo(() => {
    const gap = 4;
    let offset = 0;
    return slices.map((s) => {
      const share = total > 0 ? s.amount / total : 0;
      const rawLength = share * circumference;
      const length = Math.max(0, rawLength - (rawLength > gap ? gap : 0));
      const dashOffset = -offset;
      offset += rawLength;
      return { ...s, length, dashOffset };
    });
  }, [slices, total, circumference]);

  return (
    <div className={cn("flex flex-col gap-5", !compact && "md:flex-row md:items-center md:gap-8")}>
      {/* SVG Donut Ring */}
      <div className="relative mx-auto flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="img" aria-label="Monthly spending by category">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--color-panel-2)"
            strokeWidth={stroke}
          />
          {arcs.map((arc) => {
            const isDimmed = selected !== null && selected !== arc.category;
            return (
              <circle
                key={arc.category}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={arc.color}
                strokeWidth={selected === arc.category ? stroke + 2.5 : stroke}
                strokeDasharray={`${arc.length} ${circumference}`}
                strokeDashoffset={arc.dashOffset}
                strokeLinecap="round"
                onClick={() => {
                  triggerHaptic("light");
                  setSelected((cur) => (cur === arc.category ? null : arc.category));
                }}
                className="cursor-pointer transition-[opacity,stroke-width] duration-200"
                style={{ opacity: isDimmed ? 0.28 : 1 }}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
          <span className="text-[11px] font-medium text-muted">
            {activeSlice ? activeSlice.label.split(" ")[0] : "This month"}
          </span>
          <span className={cn("num mt-0.5 font-semibold tracking-tight text-fg", compact ? "text-base" : "text-lg")}>
            {peso(activeSlice ? activeSlice.amount : total).text.replace(/\.\d+$/, "")}
          </span>
          {activeSlice && (
            <span className="mono-num text-[11px] font-medium text-blue-tint">{activeSlice.percent}%</span>
          )}
        </div>
      </div>

      {/* Category Progress Bars */}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {slices.map((s) => {
          const Icon = CATEGORY_ICON[s.category];
          const isSelected = selected === s.category;
          return (
            <button
              key={s.category}
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setSelected((cur) => (cur === s.category ? null : s.category));
              }}
              aria-pressed={isSelected}
              className={cn(
                "group flex flex-col gap-1.5 rounded-xl border px-3 py-2 text-left transition-colors",
                isSelected
                  ? "border-line-2 bg-panel-2"
                  : "border-transparent hover:bg-panel-2/60",
              )}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 font-medium text-fg">
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
                    style={{ backgroundColor: `${s.color}20`, color: s.color }}
                  >
                    <Icon size={13} />
                  </span>
                  <span className="truncate">{s.label}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="num font-semibold text-fg">{peso(s.amount).text.replace(/\.\d+$/, "")}</span>
                  <span className="mono-num w-8 text-right text-[11px] text-muted">{s.percent}%</span>
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-panel-2">
                <div
                  className="h-full rounded-full transition-[width] duration-500 ease-out"
                  style={{ width: `${Math.max(4, s.percent)}%`, backgroundColor: s.color }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
