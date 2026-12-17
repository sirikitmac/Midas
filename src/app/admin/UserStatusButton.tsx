"use client";

import { useState, useTransition } from "react";
import { setUserStatus } from "@/app/actions";

/** Lock or unlock an account. The UPDATE runs as midas_admin and is written to the audit chain. */
export default function UserStatusButton({ userId, status }: { userId: number; status: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  if (status === "disabled") return null;
  const next = status === "locked" ? "active" : "locked";
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await setUserStatus(userId, next);
            setError(r && "error" in r ? String(r.error) : "");
          })
        }
        className="h-8 rounded-full border border-line-2 px-3 text-xs font-medium text-muted transition hover:border-muted hover:text-fg disabled:opacity-50"
      >
        {pending ? "…" : next === "active" ? "Unlock" : "Lock"}
      </button>
      {error && <span className="mt-1 text-[11px] text-danger">{error}</span>}
    </span>
  );
}
