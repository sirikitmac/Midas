"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { currentUser, qrMerchants, type QrMerchant } from "@/lib/mock-data";
import { cn, peso } from "@/lib/format";
import { HIGH_VALUE_SLIDER_THRESHOLD, parsePesoInputToCentavos } from "@/lib/wallet-logic";
import { triggerHaptic } from "@/lib/haptics";
import { useWalletStore } from "@/components/WalletStore";
import SlideToPay from "@/components/SlideToPay";
import CelebratoryReceipt from "@/components/CelebratoryReceipt";
import { ArrowRight, Check, ChevronLeft, Copy, QrCode, Scan, Share } from "@/components/Icons";

type Mode = "scan" | "my_qr";

// Deterministic decorative QR matrix pattern (15x15) for Andrea's scannable QR card
const QR_CELLS = [
  "111110101011111",
  "100010010010001",
  "101010111010101",
  "100010100010001",
  "111110010011111",
  "000000101100000",
  "101101011010110",
  "010010100101001",
  "110101110110101",
  "000000101001010",
  "111110011101101",
  "100010100010011",
  "101010111011010",
  "100010010100101",
  "111110101110111",
];

export default function QrPayClient() {
  const { wallets, sendTransfer } = useWalletStore();
  const [mode, setMode] = useState<Mode>("scan");
  const [scanned, setScanned] = useState<QrMerchant | null>(null);
  const [walletId, setWalletId] = useState(wallets[0].id);
  const [submitting, setSubmitting] = useState(false);
  const [payError, setPayError] = useState("");
  const [receipt, setReceipt] = useState<{ merchant: string; amount: number; refCode: string } | null>(null);

  // My QR state
  const [requestRaw, setRequestRaw] = useState("");
  const [copiedNote, setCopiedNote] = useState("");

  const wallet = wallets.find((w) => w.id === walletId) ?? wallets[0];
  const requestCentavos = useMemo(() => parsePesoInputToCentavos(requestRaw), [requestRaw]);

  function selectMode(next: Mode) {
    triggerHaptic("light");
    setMode(next);
    setPayError("");
  }

  function simulateScan(merchant: QrMerchant) {
    triggerHaptic("medium");
    setScanned(merchant);
    setPayError("");
  }

  async function confirmQrPayment() {
    if (!scanned || submitting) return;
    setSubmitting(true);
    setPayError("");
    try {
      const res = await sendTransfer({
        fromWalletId: wallet.id,
        contact: {
          id: scanned.id,
          name: scanned.name,
          handle: scanned.code,
          initials: scanned.name.slice(0, 2).toUpperCase(),
          tone: "blue",
        },
        amountCentavos: scanned.amount,
        category: scanned.category,
      });
      if (!res.ok) {
        triggerHaptic("error");
        setPayError(res.error);
        return;
      }
      triggerHaptic("success");
      setReceipt({ merchant: scanned.name, amount: scanned.amount, refCode: res.refCode ?? "MD-QR" });
      setScanned(null);
    } finally {
      setSubmitting(false);
    }
  }

  async function copyMyQr() {
    triggerHaptic("light");
    const payload = requestCentavos > 0
      ? `midas://pay/${currentUser.handle}?amount=${(requestCentavos / 100).toFixed(2)}`
      : `midas://pay/${currentUser.handle}`;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload);
      }
    } catch {
      // Clipboard fallback ignored
    }
    setCopiedNote("Payment QR link copied.");
    window.setTimeout(() => setCopiedNote(""), 2500);
  }

  if (receipt) {
    return (
      <CelebratoryReceipt
        recipientName={receipt.merchant}
        amountCentavos={receipt.amount}
        walletName={wallet.name}
        walletId={wallet.id}
        refCode={receipt.refCode}
        resetLabel="Scan another QR"
        onReset={() => setReceipt(null)}
      />
    );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-5">
      {/* Header */}
      <header className="flex items-center justify-between">
        <Link
          href="/dashboard"
          aria-label="Back to home"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-panel text-muted transition-colors hover:border-line-2 hover:text-fg"
        >
          <ChevronLeft size={18} />
        </Link>
        <h1 className="num text-[17px] font-semibold">QR Pay</h1>
        <div className="w-10" />
      </header>

      {/* Dual-Mode Segmented Toggle: Scan Code | My QR */}
      <div
        role="tablist"
        aria-label="QR mode"
        className="grid grid-cols-2 gap-1 rounded-full border border-line-2 bg-panel p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "scan"}
          onClick={() => selectMode("scan")}
          className={cn(
            "flex h-10 items-center justify-center gap-2 rounded-full text-xs font-semibold transition-colors",
            mode === "scan" ? "bg-blue text-white shadow-sm" : "text-muted hover:text-fg",
          )}
        >
          <Scan size={15} />
          Scan Code
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "my_qr"}
          onClick={() => selectMode("my_qr")}
          className={cn(
            "flex h-10 items-center justify-center gap-2 rounded-full text-xs font-semibold transition-colors",
            mode === "my_qr" ? "bg-blue text-white shadow-sm" : "text-muted hover:text-fg",
          )}
        >
          <QrCode size={15} />
          My QR
        </button>
      </div>

      {mode === "scan" ? (
        <div className="flex flex-col gap-4">
          {/* Tactile Viewfinder Frame */}
          <div className="relative overflow-hidden rounded-2xl border border-line-2 bg-[#0E1117] p-6">
            <div className="relative mx-auto flex h-56 w-56 flex-col items-center justify-center rounded-2xl bg-[#151923]/70">
              {/* Corner brackets */}
              <span className="absolute left-0 top-0 h-7 w-7 rounded-tl-xl border-l-3 border-t-3 border-blue-soft" />
              <span className="absolute right-0 top-0 h-7 w-7 rounded-tr-xl border-r-3 border-t-3 border-blue-soft" />
              <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-xl border-b-3 border-l-3 border-blue-soft" />
              <span className="absolute bottom-0 right-0 h-7 w-7 rounded-br-xl border-b-3 border-r-3 border-blue-soft" />

              {/* Animated scanline */}
              <span
                className="animate-qr-scanline pointer-events-none absolute inset-x-4 top-4 h-0.5 rounded-full bg-gradient-to-r from-transparent via-blue-soft to-transparent shadow-[0_0_12px_#3B6FF5]"
                aria-hidden="true"
              />

              <Scan size={34} className="text-blue-tint/70" />
              <span className="mt-3 text-xs font-medium text-fg">Align QR Ph code inside frame</span>
              <span className="mt-1 text-[11px] text-muted">Instant zero-fee merchant checkout</span>
            </div>
          </div>

          {/* Instant Scanned Checkout Sheet OR Quick-Scan Merchant Presets */}
          {scanned ? (
            <section className="flex flex-col gap-4 rounded-2xl border border-blue/40 bg-panel p-5 shadow-[0_18px_40px_rgba(0,0,0,0.45)]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-lime">QR Ph Merchant Detected</div>
                  <h2 className="num mt-0.5 text-lg font-semibold text-fg">{scanned.name}</h2>
                  <div className="mono-num mt-0.5 text-[11px] text-muted">
                    {scanned.location} · {scanned.code}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setScanned(null)}
                  className="rounded-lg border border-line-2 px-2.5 py-1 text-xs text-muted hover:text-fg"
                >
                  Clear
                </button>
              </div>

              <div className="flex items-baseline justify-between border-y border-line py-3">
                <span className="text-xs text-muted">Amount due</span>
                <span className="num text-2xl font-semibold text-fg">{peso(scanned.amount).text}</span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-muted">Pay from</span>
                <select
                  aria-label="Pay from wallet"
                  value={walletId}
                  onChange={(e) => setWalletId(e.target.value)}
                  className="h-9 rounded-lg border border-line-2 bg-panel-2 px-3 text-xs font-medium text-fg focus:border-blue-soft focus:outline-none"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({peso(w.balance).text})
                    </option>
                  ))}
                </select>
              </div>

              {payError && (
                <p role="alert" className="rounded-lg border border-danger/25 bg-danger/10 px-3 py-2 text-xs text-danger">
                  {payError}
                </p>
              )}

              {scanned.amount >= HIGH_VALUE_SLIDER_THRESHOLD ? (
                <SlideToPay
                  label={`Slide to pay ${peso(scanned.amount).text}`}
                  submitting={submitting}
                  onConfirm={confirmQrPayment}
                />
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={confirmQrPayment}
                  className="flex h-12 items-center justify-center gap-2 rounded-full bg-blue text-sm font-semibold text-white transition hover:bg-blue-soft disabled:opacity-50"
                >
                  {submitting ? "Paying merchant…" : `Pay ${peso(scanned.amount).text}`}
                  {!submitting && <ArrowRight size={16} />}
                </button>
              )}
            </section>
          ) : (
            <section className="rounded-2xl border border-line bg-panel p-5">
              <div className="flex items-baseline justify-between">
                <h2 className="num text-sm font-semibold text-fg">Simulate store scan</h2>
                <span className="text-[11px] text-muted">Tap any merchant QR</span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {qrMerchants.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => simulateScan(m)}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line-2 bg-panel-2 px-3.5 py-3 text-left transition hover:border-blue-soft"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-fg">{m.name}</div>
                      <div className="truncate text-[11px] text-muted">{m.location}</div>
                    </div>
                    <span className="num shrink-0 text-xs font-semibold text-blue-tint">
                      {peso(m.amount).text}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        /* My QR Mode */
        <section className="flex flex-col items-center rounded-2xl border border-line-2 bg-panel p-6 text-center">
          <div className="text-sm font-semibold text-fg">{currentUser.name}</div>
          <div className="mono-num mt-0.5 text-xs text-muted">{currentUser.handle} · MD-4821-0091</div>

          {/* High-contrast crisp QR card */}
          <div className="mt-5 rounded-2xl bg-[#F8F9FA] p-4 shadow-[0_14px_32px_rgba(0,0,0,0.45)]">
            <svg width="196" height="196" viewBox="0 0 15 15" shapeRendering="crispEdges" role="img" aria-label={`QR code for ${currentUser.name}`}>
              <rect width="15" height="15" fill="#F8F9FA" />
              {QR_CELLS.map((row, y) =>
                row.split("").map((cell, x) =>
                  cell === "1" ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#121212" /> : null,
                ),
              )}
              <rect x="6" y="6" width="3" height="3" rx="0.5" fill="#3B6FF5" />
            </svg>
          </div>

          {requestCentavos > 0 && (
            <div className="mt-3 text-xs font-medium text-lime">
              Requesting <span className="num font-semibold">{peso(requestCentavos).text}</span>
            </div>
          )}

          <div className="mt-5 w-full">
            <label htmlFor="my-qr-amount" className="block text-left text-xs font-medium text-muted">
              Optional request amount (PHP)
            </label>
            <input
              id="my-qr-amount"
              type="text"
              inputMode="decimal"
              value={requestRaw}
              onChange={(e) => setRequestRaw(e.target.value.replace(/[^0-9.]/g, ""))}
              placeholder="0.00 (let sender enter amount)"
              className="num mt-1.5 h-11 w-full rounded-xl border border-line-2 bg-panel-2 px-3.5 text-sm font-semibold text-fg outline-none placeholder:font-normal placeholder:text-dim focus:border-blue-soft"
            />
          </div>

          <div className="mt-4 grid w-full grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={copyMyQr}
              className="flex h-11 items-center justify-center gap-2 rounded-full bg-blue text-xs font-semibold text-white transition hover:bg-blue-soft"
            >
              {copiedNote ? <Check size={14} /> : <Copy size={14} />}
              {copiedNote ? "Copied" : "Copy QR link"}
            </button>
            <button
              type="button"
              onClick={copyMyQr}
              className="flex h-11 items-center justify-center gap-2 rounded-full border border-line-2 bg-panel-2 text-xs font-semibold text-fg transition hover:border-muted"
            >
              <Share size={14} />
              Share QR
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
