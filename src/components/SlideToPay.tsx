"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/format";
import { triggerHaptic } from "@/lib/haptics";
import { ArrowRight, Check } from "./Icons";

type Props = {
  label: string;
  disabled?: boolean;
  submitting?: boolean;
  onConfirm: () => void;
};

/**
 * Tactile Slide-to-Pay confirmation bar for high-value transfers.
 * Supports pointer drag (mouse & touch) and keyboard activation (Enter / Space / ArrowRight).
 */
export default function SlideToPay({ label, disabled = false, submitting = false, onConfirm }: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0); // 0..1
  const [dragging, setDragging] = useState(false);
  const [locked, setLocked] = useState(false);

  const THUMB_SIZE = 44;
  const PADDING = 4;

  useEffect(() => {
    if (!submitting && locked) {
      setLocked(false);
      setProgress(0);
    }
  }, [submitting, locked]);

  const computeProgress = useCallback((clientX: number) => {
    const track = trackRef.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    const maxTravel = Math.max(1, rect.width - THUMB_SIZE - PADDING * 2);
    const offset = clientX - rect.left - PADDING - THUMB_SIZE / 2;
    return Math.min(1, Math.max(0, offset / maxTravel));
  }, []);

  const triggerConfirm = useCallback(() => {
    if (disabled || submitting || locked) return;
    setLocked(true);
    setProgress(1);
    triggerHaptic("medium");
    onConfirm();
  }, [disabled, submitting, locked, onConfirm]);

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (disabled || submitting || locked) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    triggerHaptic("light");
    const next = computeProgress(e.clientX);
    setProgress(next);
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging || disabled || submitting || locked) return;
    const next = computeProgress(e.clientX);
    setProgress(next);
    if (next >= 0.86) {
      setDragging(false);
      triggerConfirm();
    }
  }

  function onPointerUp() {
    if (!dragging) return;
    setDragging(false);
    if (progress >= 0.82) {
      triggerConfirm();
    } else {
      setProgress(0);
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (disabled || submitting || locked) return;
    if (e.key === "Enter" || e.key === " " || e.key === "ArrowRight") {
      e.preventDefault();
      triggerConfirm();
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div
        ref={trackRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        aria-disabled={disabled || submitting}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        className={cn(
          "relative flex h-[52px] w-full select-none items-center overflow-hidden rounded-full border p-1 transition-colors touch-none",
          disabled
            ? "cursor-not-allowed border-line bg-panel-2 opacity-60"
            : "cursor-grab border-blue/40 bg-[#152039] active:cursor-grabbing",
        )}
      >
        {/* Dynamic fill track */}
        <div
          className={cn(
            "pointer-events-none absolute inset-y-0 left-0 rounded-full bg-blue/85",
            !dragging && "transition-[width] duration-200 ease-out",
          )}
          style={{ width: `calc(${Math.round(progress * 100)}% + ${progress > 0 ? "26px" : "0px"})` }}
        />

        {/* Centered prompt label */}
        <span
          className="pointer-events-none relative z-10 w-full text-center text-sm font-semibold text-fg transition-opacity"
          style={{ opacity: Math.max(0.25, 1 - progress * 0.9) }}
        >
          {submitting || locked ? "Confirming transfer…" : label}
        </span>

        {/* Draggable thumb */}
        <div
          className={cn(
            "absolute top-1 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-blue text-white shadow-[0_4px_16px_rgba(59,111,245,0.5)]",
            !dragging && "transition-[left,background-color] duration-200 ease-out",
            locked && "bg-lime text-ink",
          )}
          style={{
            left: `calc(4px + ${progress} * (100% - 52px))`,
          }}
        >
          {locked ? <Check size={18} strokeWidth={2.6} /> : <ArrowRight size={18} strokeWidth={2.4} />}
        </div>
      </div>
      <span className="text-center text-[11px] text-dim">
        High-value protection · Drag handle or press Enter to confirm
      </span>
    </div>
  );
}
