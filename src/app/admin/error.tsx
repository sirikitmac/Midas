"use client";

import Link from "next/link";

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 text-center" role="alert">
      <h1 className="num text-2xl font-semibold">Admin view failed to load</h1>
      <p className="text-sm text-muted">{error.message || "Unable to load audit or ledger telemetry."}</p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="h-10 rounded-lg bg-blue px-4 text-sm font-semibold text-white transition hover:bg-blue-soft"
        >
          Retry
        </button>
        <Link href="/login" className="flex h-10 items-center rounded-lg border border-line-2 px-4 text-sm font-medium text-fg transition hover:border-muted">
          Sign in
        </Link>
      </div>
    </div>
  );
}
