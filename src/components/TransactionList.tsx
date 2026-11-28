import type { Transaction } from "@/lib/mock-data";
import { cn, shortTime, signedPeso } from "@/lib/format";

const KIND_LABEL: Record<Transaction["kind"], string> = {
  sent: "Sent",
  received: "Received",
  cash_in: "Cash in",
  cash_out: "Cash out",
  transfer: "Transfer",
};

export default function TransactionList({ items, showWallet = true }: { items: Transaction[]; showWallet?: boolean }) {
  return (
    <ul>
      {items.map((t) => {
        const positive = t.amount > 0 && t.kind !== "transfer";
        return (
          <li key={t.id} className="flex items-center gap-3.5 border-t border-line py-3.5 first:border-t-0">
            <div className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-line text-[15px] font-semibold">
              {t.initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px] font-medium">{t.counterparty}</div>
              <div className="mt-0.5 text-[13px] text-muted">
                {KIND_LABEL[t.kind]} · {shortTime(t.createdAt)}
                {t.status === "reversed" && <span className="ml-1.5 text-warn">· Reversed</span>}
              </div>
            </div>
            {showWallet && (
              <span className="hidden rounded-full bg-panel-2 px-2.5 py-1 text-xs text-muted sm:inline">{t.walletName}</span>
            )}
            <div
              className={cn(
                "num w-28 text-right text-base font-semibold",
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
  );
}
