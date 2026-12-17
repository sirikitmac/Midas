"use client";

import Link from "next/link";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 text-center" role="alert">
      <h1 className="num text-2xl font-semibold">Something went wrong</h1>
      <p className="text-sm text-muted">{error.message || "An unexpected error occurred while loading your wallet view."}</p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="h-10 rounded-lg bg-blue px-4 text-sm font-semibold text-white transition hover:bg-blue-soft"
        >
          Try again
        </button>
        <Link href="/dashboard" className="flex h-10 items-center rounded-lg border border-line-2 px-4 text-sm font-medium text-fg transition hover:border-muted">
          Back to home
        </Link>
      </div>
    </div>
  );
}
