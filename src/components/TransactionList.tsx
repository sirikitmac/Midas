"use client";

import { useEffect, useState } from "react";
import type { Transaction, TxCategory } from "@/lib/mock-data";
import { cn, shortTime, signedPeso } from "@/lib/format";
import { paginate } from "@/lib/wallet-logic";
import { ArrowDownLeft, Car, Plus, ShoppingBag, Transfer, Utensils, Zap } from "./Icons";

const KIND_LABEL: Record<Transaction["kind"], string> = {
  sent: "Sent",
  received: "Received",
  cash_in: "Cash in",
  cash_out: "Cash out",
  transfer: "Transfer",
  bill: "Bill paid",
};

const CATEGORY_META: Record<TxCategory, { label: string; bg: string; fg: string; icon: typeof Utensils }> = {
  food: { label: "Food", bg: "bg-[#0F241D] border-[#34D399]/20", fg: "text-lime", icon: Utensils },
  transport: { label: "Transport", bg: "bg-[#261E0F] border-[#F59E0B]/20", fg: "text-warn", icon: Car },
  shopping: { label: "Shopping", bg: "bg-[#1E1930] border-[#8B5CF6]/25", fg: "text-[#C4B5FD]", icon: ShoppingBag },
  bills: { label: "Bills", bg: "bg-[#142038] border-[#3B6FF5]/25", fg: "text-blue-tint", icon: Zap },
  income: { label: "Deposit", bg: "bg-[#0F241D] border-[#34D399]/20", fg: "text-lime", icon: Plus },
  transfer: { label: "Transfer", bg: "bg-panel-2 border-line-2", fg: "text-muted", icon: Transfer },
};

type Props = {
  items: Transaction[];
  showWallet?: boolean;
  pageSize?: number;
  emptyMessage?: string;
  onClearFilter?: () => void;
};

export default function TransactionList({
  items,
  showWallet = true,
  pageSize,
  emptyMessage = "No transactions found.",
  onClearFilter,
}: Props) {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [items.length, pageSize]);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
        <p className="text-sm text-muted">{emptyMessage}</p>
        {onClearFilter && (
          <button
            type="button"
            onClick={onClearFilter}
            className="h-9 rounded-lg border border-line-2 px-4 text-xs font-medium text-fg transition-colors hover:border-muted"
          >
            Clear filter
          </button>
        )}
      </div>
    );
  }

  const paged = pageSize ? paginate(items, page, pageSize) : { items, page: 1, totalPages: 1, totalItems: items.length };

  return (
    <div>
      <ul>
        {paged.items.map((t) => {
          const positive = t.amount > 0 && t.kind !== "transfer";
          const catMeta = t.category ? CATEGORY_META[t.category] : null;
          const Icon = t.kind === "received" ? ArrowDownLeft : catMeta?.icon ?? Transfer;

          return (
            <li
              key={t.id}
              className="flex items-center gap-3.5 border-t border-line py-3.5 transition-colors first:border-t-0 hover:bg-panel-2/40 sm:-mx-2 sm:rounded-xl sm:px-2"
            >
              <div
                className={cn(
                  "flex h-10 w-10 flex-none items-center justify-center rounded-xl border",
                  catMeta ? `${catMeta.bg} ${catMeta.fg}` : "border-line-2 bg-panel-2 text-muted",
                )}
              >
                <Icon size={17} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-medium text-fg">{t.counterparty}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                  <span>{catMeta && t.kind === "sent" ? catMeta.label : KIND_LABEL[t.kind]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="mono-num">{shortTime(t.createdAt)}</span>
                  {showWallet && (
                    <>
                      <span aria-hidden="true" className="hidden sm:inline">·</span>
                      <span className="hidden text-dim sm:inline">{t.walletName}</span>
                    </>
                  )}
                  {t.status === "reversed" && <span className="text-warn">· Reversed</span>}
                  {t.status === "pending" && <span className="text-blue-tint">· Pending</span>}
                </div>
              </div>
              <div
                className={cn(
                  "num w-28 shrink-0 text-right text-[15px] font-semibold",
                  positive ? "text-lime" : t.kind === "transfer" ? "text-muted" : "text-fg",
                  t.status === "reversed" && "line-through opacity-60",
                )}
              >
                {t.kind === "transfer" ? signedPeso(t.amount).replace("+", "") : signedPeso(t.amount)}
              </div>
            </li>
          );
        })}
      </ul>

      {pageSize && paged.totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between border-t border-line pt-4 text-xs text-muted">
          <span className="mono-num">
            Page {paged.page} of {paged.totalPages} ({paged.totalItems} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={paged.page <= 1}
              className="h-8 rounded-lg border border-line-2 px-3 text-xs font-medium text-fg transition-colors hover:border-muted disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(paged.totalPages, p + 1))}
              disabled={paged.page >= paged.totalPages}
              className="h-8 rounded-lg border border-line-2 px-3 text-xs font-medium text-fg transition-colors hover:border-muted disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
