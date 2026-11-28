"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Contact, Wallet } from "@/lib/mock-data";
import { cn, peso } from "@/lib/format";
import { ArrowRight, Backspace, Check, ChevronDown, ChevronLeft } from "@/components/Icons";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"] as const;
const WALLET_SWATCH: Record<Wallet["theme"], string> = {
  blue: "linear-gradient(135deg,#132B6B,#3D7BFF 55%,#A9C2FF)",
  graphite: "linear-gradient(135deg,#1C1C21,#4A4A53 55%,#8A8A94)",
  lime: "linear-gradient(135deg,#8FC417,#C6F432 55%,#E6FF9C)",
};

type Props = { contacts: Contact[]; wallets: Wallet[]; initialContactId: string; initialAmount: number };

export default function SendForm({ contacts, wallets, initialContactId, initialAmount }: Props) {
  // Amount is typed as a string like "1500.5" and converted to centavos.
  const [raw, setRaw] = useState(initialAmount ? String(initialAmount / 100) : "");
  const [contactId, setContactId] = useState(initialContactId);
  const [walletId, setWalletId] = useState(wallets[0].id);
  const [done, setDone] = useState(false);

  const contact = contacts.find((c) => c.id === contactId)!;
  const wallet = wallets.find((w) => w.id === walletId)!;
  const centavos = useMemo(() => Math.round(Number(raw || "0") * 100), [raw]);
  const amt = peso(centavos);
  const tooMuch = centavos > wallet.balance;
  const canSend = centavos > 0 && !tooMuch;

  function press(k: (typeof KEYS)[number]) {
    setRaw((r) => {
      if (k === "del") return r.slice(0, -1);
      if (k === ".") return r.includes(".") ? r : (r || "0") + ".";
      const [whole, dec] = r.split(".");
      if (dec !== undefined && dec.length >= 2) return r; // max 2 decimals
      if (dec === undefined && whole.length >= 7) return r; // max ₱9,999,999
      if (r === "0") return k;
      return r + k;
    });
  }

  function cycleWallet() {
    const i = wallets.findIndex((w) => w.id === walletId);
    setWalletId(wallets[(i + 1) % wallets.length].id);
  }

  async function send() {
    if (!canSend) return;
    // TODO(db): POST /api/transfers with an Idempotency-Key header.
    // The server must lock both wallets (SELECT ... FOR UPDATE), check balance,
    // write balanced ledger entries in ONE transaction, then COMMIT.
    setDone(true);
  }

  if (done) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center gap-5 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-lime text-ink">
          <Check size={36} strokeWidth={2.6} />
        </div>
        <div>
          <div className="text-sm text-muted">Sent to {contact.name}</div>
          <div className="num mt-1 text-5xl font-semibold">{amt.text}</div>
          <div className="mt-2 text-sm text-muted">From {wallet.name} · Ref MD-{Date.now().toString().slice(-8)}</div>
        </div>
        <div className="flex w-full flex-col gap-2.5">
          <Link href="/dashboard" className="flex h-14 items-center justify-center rounded-full bg-blue font-semibold text-white">Back to home</Link>
          <button type="button" onClick={() => { setDone(false); setRaw(""); }} className="h-14 rounded-full border border-[#33333B] font-medium">
            Send again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-4.5">
      <header className="flex items-center justify-between">
        <Link href="/dashboard" aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-full border border-[#1E1E24] bg-[#141418]">
          <ChevronLeft size={18} />
        </Link>
        <h1 className="num text-lg font-semibold">Send money</h1>
        <div className="w-11" />
      </header>

      {/* Recipient */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {contacts.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setContactId(c.id)}
            aria-pressed={c.id === contactId}
            className={cn(
              "flex shrink-0 items-center gap-3 rounded-[20px] border px-3.5 py-2.5 text-left transition",
              c.id === contactId ? "border-blue-soft bg-[#121A2E]" : "border-line bg-panel hover:border-line-2",
            )}
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1E2A4A] text-sm font-semibold text-blue-tint">{c.initials}</span>
            <span>
              <span className="block text-sm font-semibold">{c.name}</span>
              <span className="block text-xs text-muted">{c.handle}</span>
            </span>
          </button>
        ))}
      </div>

      {/* Amount */}
      <div className="py-2 text-center">
        <div className="text-[13px] text-muted">You&apos;re sending</div>
        <div className="num mt-1 text-[56px] font-semibold leading-tight" aria-live="polite">
          ₱{amt.whole}
          <span className="text-dim">.{raw.includes(".") ? (raw.split(".")[1] + "00").slice(0, 2) : "00"}</span>
        </div>
        {tooMuch ? (
          <div className="mt-2 inline-flex rounded-full bg-[#2A1416] px-3 py-1.5 text-xs font-medium text-danger">Not enough balance in {wallet.name}</div>
        ) : (
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#1C2208] px-3 py-1.5 text-xs font-medium text-lime">
            <Check size={12} strokeWidth={2.5} />
            No fee · arrives instantly
          </div>
        )}
      </div>

      {/* Source wallet */}
      <button type="button" onClick={cycleWallet} className="flex items-center gap-3 rounded-[20px] border border-[#1E1E24] bg-[#141418] px-3.5 py-3 text-left">
        <span className="h-[30px] w-11 rounded-lg" style={{ background: WALLET_SWATCH[wallet.theme] }} aria-hidden="true" />
        <span className="flex-1">
          <span className="block text-sm font-medium">From {wallet.name}</span>
          <span className="num block text-[13px] text-muted">{peso(wallet.balance).text} available</span>
        </span>
        <ChevronDown size={16} className="text-muted" />
      </button>

      {/* Keypad */}
      <div className="grid grid-cols-3 gap-2">
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            aria-label={k === "del" ? "Delete" : k === "." ? "Decimal point" : k}
            className="num flex h-14 items-center justify-center rounded-[18px] text-[26px] font-medium transition hover:bg-panel active:bg-panel-2"
          >
            {k === "del" ? <Backspace size={22} /> : k}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={send}
        disabled={!canSend}
        className="flex h-14 items-center justify-center gap-2.5 rounded-full bg-blue text-base font-semibold text-white transition hover:bg-blue-soft disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-muted"
      >
        {centavos > 0 ? `Send ${amt.text}` : "Enter an amount"}
        <ArrowRight size={18} strokeWidth={2.2} />
      </button>
    </div>
  );
}
