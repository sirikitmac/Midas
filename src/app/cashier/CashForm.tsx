"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cashierMovement } from "@/app/actions";
import { peso } from "@/lib/format";

const newKey = () => `cash-${crypto.randomUUID()}`;

export default function CashForm({ walletId }: { walletId: number }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const key = useRef(newKey());
  const centavos = Math.round(Number(amount || "0") * 100);

  function submit(kind: "cash_in" | "cash_out") {
    if (!(centavos > 0)) return setMessage({ ok: false, text: "Enter an amount." });
    start(async () => {
      const r = await cashierMovement({ kind, walletId, amountCentavos: centavos, idempotencyKey: key.current });
      if (r.ok) {
        setMessage({ ok: true, text: `${kind === "cash_in" ? "Cash in" : "Cash out"} of ${peso(centavos).text} posted · transaction #${r.transactionId}` });
        setAmount("");
        key.current = newKey();
        router.refresh();
      } else {
        setMessage({ ok: false, text: r.error });
      }
    });
  }

  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-2">
        <label className="sr-only" htmlFor={`amt-${walletId}`}>Amount in pesos</label>
        <input
          id={`amt-${walletId}`}
          inputMode="decimal"
          value={amount}
          onChange={(e) => /^\d{0,7}(\.\d{0,2})?$/.test(e.target.value) && setAmount(e.target.value)}
          placeholder="₱ amount"
          className="num h-11 w-36 rounded-full border border-line-2 bg-panel px-4 outline-none focus:border-blue-soft"
        />
        <button type="button" disabled={pending} onClick={() => submit("cash_in")} className="h-11 rounded-full bg-lime px-4 text-sm font-semibold text-ink disabled:opacity-50">Cash in</button>
        <button type="button" disabled={pending} onClick={() => submit("cash_out")} className="h-11 rounded-full border border-line-2 px-4 text-sm font-medium disabled:opacity-50">Cash out</button>
      </div>
      {message && <p role="status" className={`mt-2 text-sm ${message.ok ? "text-lime" : "text-danger"}`}>{message.text}</p>}
    </div>
  );
}
