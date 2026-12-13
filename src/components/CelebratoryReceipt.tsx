"use client";

import Link from "next/link";
import { useState } from "react";
import type { Contact } from "@/lib/mock-data";
import { cn, peso } from "@/lib/format";
import { triggerHaptic } from "@/lib/haptics";
import { useWalletStore } from "@/components/WalletStore";
import ContactAvatar from "./ContactAvatar";
import { Check, Copy, Share, Split } from "./Icons";

type Props = {
  recipientName: string;
  amountCentavos: number;
  walletName: string;
  walletId: string;
  refCode: string;
  onReset: () => void;
  resetLabel?: string;
};

/**
 * Celebratory digital paper receipt with animated SVG checkmark,
 * perforated ticket edge, and working Share Receipt / Split Bill actions.
 */
export default function CelebratoryReceipt({
  recipientName,
  amountCentavos,
  walletName,
  walletId,
  refCode,
  onReset,
  resetLabel = "Send again",
}: Props) {
  const { contacts, runWalletOp } = useWalletStore();
  const [shareNote, setShareNote] = useState("");
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitIds, setSplitIds] = useState<string[]>([contacts[0]?.id].filter(Boolean));
  const [splitSending, setSplitSending] = useState(false);
  const [splitDone, setSplitDone] = useState("");

  const amountText = peso(amountCentavos).text;
  const shareCount = splitIds.length + 1; // includes current user
  const perPersonCentavos = Math.max(1, Math.round(amountCentavos / shareCount));

  async function handleShare() {
    triggerHaptic("light");
    const summary = `Midas Receipt\nPaid: ${amountText}\nTo: ${recipientName}\nWallet: ${walletName}\nRef: ${refCode}\nFee: ₱0.00 · Verified`;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ title: `Midas Receipt ${refCode}`, text: summary });
        setShareNote("Receipt shared.");
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summary);
      }
      setShareNote("Receipt copied to clipboard.");
    } catch {
      setShareNote("Receipt ready to share.");
    }
  }

  function toggleSplitContact(id: string) {
    triggerHaptic("light");
    setSplitIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function sendSplitRequests() {
    if (splitIds.length === 0 || splitSending) return;
    setSplitSending(true);
    try {
      const selectedContacts = contacts.filter((c) => splitIds.includes(c.id));
      for (const c of selectedContacts) {
        await runWalletOp({
          walletId,
          kind: "request",
          amountCentavos: perPersonCentavos,
          counterparty: `${c.name} (Split · ${recipientName})`,
        });
      }
      triggerHaptic("success");
      setSplitDone(`Requested ${peso(perPersonCentavos).text} each from ${selectedContacts.length} contact${selectedContacts.length > 1 ? "s" : ""}.`);
      setSplitOpen(false);
    } finally {
      setSplitSending(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-4">
      <div className="relative overflow-hidden rounded-2xl border border-line-2 bg-panel shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
        {/* Top celebratory header */}
        <div className="flex flex-col items-center px-6 pb-6 pt-8 text-center">
          <div className="animate-receipt-pop flex h-16 w-16 items-center justify-center rounded-full border border-lime/30 bg-[#0D281F] text-lime shadow-[0_0_32px_rgba(52,211,153,0.2)]">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" className="animate-check-draw" />
            </svg>
          </div>
          <div className="mt-4 text-xs font-medium uppercase tracking-wider text-lime">Payment confirmed</div>
          <div className="num mt-1.5 text-4xl font-semibold tracking-tight text-fg">{amountText}</div>
          <div className="mt-1 text-sm text-muted">Sent to {recipientName}</div>
        </div>

        {/* Perforated digital paper divider */}
        <div className="relative flex items-center">
          <span className="-ml-3 h-6 w-6 rounded-full border border-line-2 bg-ink" aria-hidden="true" />
          <div className="mx-2 flex-1 border-t border-dashed border-line-2" />
          <span className="-mr-3 h-6 w-6 rounded-full border border-line-2 bg-ink" aria-hidden="true" />
        </div>

        {/* Receipt details */}
        <div className="flex flex-col gap-3 px-6 py-5 text-xs">
          <ReceiptRow label="Reference ID" value={refCode} mono />
          <ReceiptRow label="Source wallet" value={walletName} />
          <ReceiptRow label="Transfer fee" value="₱0.00" mono />
          <ReceiptRow label="Ledger hash" value="SHA-256 Verified" accent />
        </div>

        {/* One-tap Share Receipt & Split Bill */}
        <div className="grid grid-cols-2 gap-2.5 border-t border-line bg-panel-2/40 px-6 py-4">
          <button
            type="button"
            onClick={handleShare}
            className="flex h-10 items-center justify-center gap-2 rounded-xl border border-line-2 bg-panel text-xs font-semibold text-fg transition hover:border-muted"
          >
            {shareNote ? <Copy size={14} className="text-lime" /> : <Share size={14} className="text-blue-tint" />}
            Share receipt
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              setSplitOpen((o) => !o);
            }}
            aria-expanded={splitOpen}
            className={cn(
              "flex h-10 items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition",
              splitOpen
                ? "border-blue-soft bg-[#172136] text-blue-tint"
                : "border-line-2 bg-panel text-fg hover:border-muted",
            )}
          >
            <Split size={14} className="text-blue-tint" />
            Split bill
          </button>
        </div>

        {shareNote && (
          <p role="status" className="border-t border-line bg-lime/10 px-6 py-2 text-center text-xs font-medium text-lime">
            {shareNote}
          </p>
        )}

        {splitDone && (
          <p role="status" className="border-t border-line bg-lime/10 px-6 py-2.5 text-center text-xs font-medium text-lime">
            <Check size={13} className="mr-1 inline" />
            {splitDone}
          </p>
        )}

        {/* Inline Split Bill Drawer */}
        {splitOpen && (
          <div className="border-t border-line bg-panel-2/60 px-6 py-4">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-semibold text-fg">Split equally ({shareCount} people)</span>
              <span className="num font-semibold text-blue-tint">{peso(perPersonCentavos).text} / person</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {contacts.map((c: Contact) => {
                const picked = splitIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleSplitContact(c.id)}
                    aria-pressed={picked}
                    className={cn(
                      "flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs transition",
                      picked
                        ? "border-blue-soft bg-[#172136] text-fg"
                        : "border-line-2 bg-panel text-muted hover:text-fg",
                    )}
                  >
                    <ContactAvatar contact={c} size="sm" className="h-6 w-6 text-[10px]" />
                    <span>{c.name.split(" ")[0]}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={splitIds.length === 0 || splitSending}
              onClick={sendSplitRequests}
              className="mt-3.5 h-10 w-full rounded-xl bg-blue text-xs font-semibold text-white transition hover:bg-blue-soft disabled:opacity-50"
            >
              {splitSending
                ? "Sending split requests…"
                : `Request ${peso(perPersonCentavos).text} from ${splitIds.length} friend${splitIds.length === 1 ? "" : "s"}`}
            </button>
          </div>
        )}
      </div>

      <div className="flex gap-2.5">
        <Link
          href="/dashboard"
          className="flex h-11 flex-1 items-center justify-center rounded-xl bg-blue text-sm font-semibold text-white transition hover:bg-blue-soft"
        >
          Back to home
        </Link>
        <button
          type="button"
          onClick={onReset}
          className="h-11 flex-1 rounded-xl border border-line-2 bg-panel text-sm font-medium text-fg transition hover:border-muted"
        >
          {resetLabel}
        </button>
      </div>
    </div>
  );
}

function ReceiptRow({ label, value, mono, accent }: { label: string; value: string; mono?: boolean; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-muted">{label}</span>
      <span className={cn("font-medium text-fg", mono && "mono-num", accent && "text-lime")}>{value}</span>
    </div>
  );
}
