"use client";

import type { Contact } from "@/lib/mock-data";
import { cn } from "@/lib/format";

const AVATAR_GRADIENT: Record<Contact["tone"], string> = {
  blue: "from-[#2563EB] via-[#1D4ED8] to-[#1E3A8A] text-white",
  violet: "from-[#7C3AED] via-[#6D28D9] to-[#4C1D95] text-white",
  green: "from-[#059669] via-[#047857] to-[#064E3B] text-white",
  amber: "from-[#D97706] via-[#B45309] to-[#78350F] text-white",
  rose: "from-[#E11D48] via-[#BE123C] to-[#881337] text-white",
};

type Props = {
  contact: Pick<Contact, "initials" | "tone" | "name">;
  size?: "sm" | "md" | "lg";
  selected?: boolean;
  className?: string;
};

export default function ContactAvatar({ contact, size = "md", selected = false, className }: Props) {
  const dims =
    size === "sm"
      ? "h-9 w-9 text-xs"
      : size === "lg"
        ? "h-14 w-14 text-base"
        : "h-12 w-12 text-[13px]";

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br font-semibold tracking-tight shadow-[inset_0_1px_1px_rgba(255,255,255,0.3)] transition-transform duration-150",
        dims,
        AVATAR_GRADIENT[contact.tone],
        selected && "ring-2 ring-blue-soft ring-offset-2 ring-offset-panel",
        className,
      )}
      aria-hidden="true"
    >
      {/* Subtle portrait ambient highlight */}
      <span className="pointer-events-none absolute -top-2.5 h-6 w-6 rounded-full bg-white/15 blur-[2px]" />
      <span className="relative z-10">{contact.initials}</span>
    </span>
  );
}
