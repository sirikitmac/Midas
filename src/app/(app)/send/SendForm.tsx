"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Wallet } from "@/lib/mock-data";
import { cn, peso } from "@/lib/format";
import { HIGH_VALUE_SLIDER_THRESHOLD, parsePesoInputToCentavos } from "@/lib/wallet-logic";
import { triggerHaptic } from "@/lib/haptics";
import { useWalletStore } from "@/components/WalletStore";
import ContactAvatar from "@/components/ContactAvatar";
import SlideToPay from "@/components/SlideToPay";
import CelebratoryReceipt from "@/components/CelebratoryReceipt";
import { ArrowRight, Backspace, Check, ChevronDown, ChevronLeft, Snowflake } from "@/components/Icons";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"] as const;
const QUICK_CHIPS = [
  { label: "+100", addCentavos: 10000 },
  { label: "+500", addCentavos: 50000 },
  { label: "+1,000", addCentavos: 100000 },
] as const;

const WALLET_SWATCH: Record<Wallet["theme"], string> = {
  blue: "linear-gradient(135deg,#0D1A3A,#1E3A7A 55%,#345CB5)",
  graphite: "linear-gradient(135deg,#181B23,#262C3B 55%,#3A4356)",
  lime: "linear-gradient(135deg,#0C231D,#143B31 55%,#1F5747)",
};

type Props = { initialContactId: string; initialAmount: number };

export default function SendForm({ initialContactId, initialAmount }: Props) {
  const { contacts, wallets, sendTransfer } = useWalletStore();

  const [raw, setRaw] = useState(initialAmount ? (initialAmount / 100).toFixed(initialAmount % 100 === 0 ? 0 : 2) : "");
  const [contactId, setContactId] = useState(initialContactId);
  const [walletId, setWalletId] = useState(wallets[0].id);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [refCode, setRefCode] = useState("");
  const [sentCentavos, setSentCentavos] = useState(0);

  const contact = contacts.find((c) => c.id === contactId) ?? contacts[0];
  const wallet = wallets.find((w) => w.id === walletId) ?? wallets[0];
  const centavos = useMemo(() => parsePesoInputToCentavos(raw), [raw]);
  const amt = useMemo(() => peso(centavos), [centavos]);
  const tooMuch = centavos > wallet.balance;
  const overLimit = centavos > wallet.dailyLimit;
  const isHighValue = centavos >= HIGH_VALUE_SLIDER_THRESHOLD;
  const canSend = centavos > 0 && !tooMuch && !overLimit && !wallet.frozen && !submitting;

  const press = useCallback((k: (typeof KEYS)[number]) => {
    triggerHaptic("light");
    setError("");
    setRaw((r) => {
      if (k === "del") return r.slice(0, -1);
      if (k === ".") return r.includes(".") ? r : (r || "0") + ".";
      const [whole, dec] = r.split(".");
      if (dec !== undefined && dec.length >= 2) return r;
      if (dec === undefined && whole.length >= 7) return r;
      if (r === "0") return k;
      return r + k;
    });
  }, []);

  const addQuickChip = useCallback((addCentavos: number) => {
    triggerHaptic("medium");
    setError("");
    setRaw((r) => {
      const current = parsePesoInputToCentavos(r);
      const next = Math.min(999999900, current + addCentavos);
      return next % 100 === 0 ? String(next / 100) : (next / 100).toFixed(2);
    });
  }, []);

  const send = useCallback(async () => {
    if (!canSend) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await sendTransfer({ fromWalletId: wallet.id, contact, amountCentavos: centavos });
      if (!res.ok) {
        triggerHaptic("error");
        setError(res.error);
        return;
      }
      triggerHaptic("success");
      setSentCentavos(centavos);
      setRefCode(res.refCode ?? "");
      setDone(true);
    } finally {
      setSubmitting(false);
    }
  }, [canSend, sendTransfer, wallet.id, contact, centavos]);

  // Enable desktop keyboard number entry (0-9, ., Backspace, Enter)
  useEffect(() => {
    if (done) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      if (e.key >= "0" && e.key <= "9") {
        e.preventDefault();
        press(e.key as (typeof KEYS)[number]);
      } else if (e.key === ".") {
        e.preventDefault();
        press(".");
      } else if (e.key === "Backspace") {
        e.preventDefault();
        press("del");
      } else if (e.key === "Enter" && canSend) {
        e.preventDefault();
        void send();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [done, press, canSend, send]);

  function cycleWallet() {
    if (submitting) return;
    triggerHaptic("light");
    const i = wallets.findIndex((w) => w.id === wallet.id);
    setWalletId(wallets[(i + 1) % wallets.length].id);
  }

  if (done) {
    return (
      <CelebratoryReceipt
        recipientName={contact.name}
        amountCentavos={sentCentavos}
        walletName={wallet.name}
        walletId={wallet.id}
        refCode={refCode}
        onReset={() => {
          setDone(false);
          setRaw("");
          setError("");
        }}
      />
    );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-3.5">
      <header className="flex items-center justify-between">
        <Link
          href="/dashboard"
          aria-label="Back"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-panel text-muted transition-colors hover:border-line-2 hover:text-fg"
        >
          <ChevronLeft size={18} />
        </Link>
        <div className="flex flex-col items-center">
          <h1 className="num text-[16px] font-semibold">Send to {contact.name.split(" ")[0]}</h1>
          <span className="mono-num text-[11px] text-muted">{contact.handle}</span>
        </div>
        <ContactAvatar contact={contact} size="sm" />
      </header>

      {/* Horizontal Circular Recipient Avatar Strip */}
      <div className="no-scrollbar flex items-center gap-3 overflow-x-auto px-1.5 py-1.5">
        {contacts.map((c) => {
          const selected = c.id === contact.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setContactId(c.id);
              }}
              disabled={submitting}
              aria-pressed={selected}
              className="flex shrink-0 flex-col items-center gap-1 text-center disabled:opacity-60"
            >
              <ContactAvatar contact={c} size="sm" selected={selected} className="h-10 w-10" />
              <span className={cn("w-12 truncate text-[11px]", selected ? "font-semibold text-fg" : "text-muted")}>
                {c.name.split(" ")[0]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Amount Display + Soft Available Balance + Quick-Amount Chips */}
      <div className="py-1 text-center">
        <div className="num text-[48px] font-semibold leading-tight tracking-[-0.03em]" aria-live="polite">
          ₱{amt.whole}
          <span className="text-dim">.{raw.includes(".") ? (raw.split(".")[1] + "00").slice(0, 2) : "00"}</span>
        </div>

        {/* Soft available balance beneath input */}
        <button
          type="button"
          onClick={cycleWallet}
          disabled={submitting}
          className="mt-1 inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1 text-xs text-muted transition hover:border-line-2 hover:text-fg"
        >
          <span className="h-3.5 w-5 rounded-sm border border-white/10" style={{ background: WALLET_SWATCH[wallet.theme] }} aria-hidden="true" />
          <span>
            {wallet.name} · <span className="num font-medium text-fg">{peso(wallet.balance).text}</span> available
          </span>
          <ChevronDown size={13} />
        </button>

        {/* Status or validation line */}
        <div className="mt-2 min-h-[18px]">
          {error ? (
            <div role="alert" className="text-xs font-medium text-danger">{error}</div>
          ) : wallet.frozen ? (
            <div role="alert" className="inline-flex items-center gap-1 text-xs font-medium text-blue-tint">
              <Snowflake size={12} /> {wallet.name} is frozen — tap balance above to switch
            </div>
          ) : tooMuch ? (
            <div role="alert" className="text-xs font-medium text-danger">
              Not enough balance in {wallet.name}
            </div>
          ) : overLimit ? (
            <div role="alert" className="text-xs font-medium text-warn">
              Exceeds daily limit ({peso(wallet.dailyLimit).text})
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-lime">
              <Check size={13} strokeWidth={2.5} />
              No fee · arrives instantly
            </div>
          )}
        </div>

        {/* Quick-amount chips (+100, +500, +1,000) */}
        <div className="mt-3 flex items-center justify-center gap-2">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              disabled={submitting}
              onClick={() => addQuickChip(chip.addCentavos)}
              className="num h-8 rounded-full border border-line-2 bg-panel px-3.5 text-xs font-semibold text-fg transition hover:border-blue-soft hover:bg-[#172136] active:scale-95 disabled:opacity-50"
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Keypad */}
      <div className="grid grid-cols-3 gap-1">
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            disabled={submitting}
            onClick={() => press(k)}
            aria-label={k === "del" ? "Delete" : k === "." ? "Decimal point" : k}
            className="num flex h-12 items-center justify-center rounded-xl text-[22px] font-medium text-fg transition-colors hover:bg-panel active:scale-95 active:bg-panel-2 disabled:opacity-50"
          >
            {k === "del" ? <Backspace size={20} /> : k}
          </button>
        ))}
      </div>

      {/* Confirmation: Tactile Slide-to-Pay on high-value transfers (>= ₱1,000), instant button below */}
      {isHighValue && canSend ? (
        <SlideToPay
          label={`Slide to send ${amt.text}`}
          disabled={!canSend}
          submitting={submitting}
          onConfirm={send}
        />
      ) : (
        <button
          type="button"
          onClick={send}
          disabled={!canSend}
          className="flex h-12 items-center justify-center gap-2 rounded-full bg-blue text-sm font-semibold text-white shadow-[0_8px_20px_rgba(59,111,245,0.28)] transition hover:bg-blue-soft active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-panel-2 disabled:text-dim disabled:shadow-none"
        >
          {submitting ? "Sending…" : centavos > 0 ? `Send ${amt.text}` : "Enter an amount"}
          {!submitting && <ArrowRight size={16} strokeWidth={2.2} />}
        </button>
      )}
    </div>
  );
}
