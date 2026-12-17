"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import type { AuditLogEntry } from "@/lib/mock-data";
import { runIntegrityCheck } from "@/app/actions";
import { cn, formatInt, shortTime } from "@/lib/format";
import { paginate } from "@/lib/wallet-logic";
import { Alert, Check, Refresh, Search, Shield } from "@/components/Icons";

type Status = "never" | "running" | "ok" | "broken";
type Verification = { at: string; ok: boolean; rows: number; brokenAt: number | null; problem: string | null } | null;

const AUDIT_PAGE_SIZE = 5;

/**
 * Tamper-evident audit trail (innovation track T6).
 * "Run integrity check" calls verify_audit_chain() in PostgreSQL, which recomputes the
 * SHA-256 of every audit row, checks each row's link to the one before it, the head and
 * the hourly anchors, and returns the first broken row. The result is stored, so the
 * hourly pg_cron check and this button share one history.
 *
 * Live demo: as postgres in pgAdmin run db/tests/tamper-live.sql (edits one row with the
 * protection switched off), press the button: it names the broken row. Run
 * db/tests/untamper-live.sql and press it again: intact.
 */
export default function IntegrityPanel({
  entries,
  totalEntries,
  initial,
}: {
  entries: AuditLogEntry[];
  totalEntries: number;
  initial: Verification;
}) {
  const rows = entries;
  const [result, setResult] = useState<Verification>(initial);
  const [pending, start] = useTransition();
  const [checkError, setCheckError] = useState("");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);

  const status: Status = pending ? "running" : !result ? "never" : result.ok ? "ok" : "broken";
  const brokenId = result && !result.ok ? result.brokenAt : null;

  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 200);
    return () => clearTimeout(id);
  }, [query]);

  const filteredRows = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        String(r.id).includes(q) ||
        r.actor.toLowerCase().includes(q) ||
        r.action.toLowerCase().includes(q) ||
        r.target.toLowerCase().includes(q) ||
        r.ip.toLowerCase().includes(q) ||
        r.hash.toLowerCase().includes(q),
    );
  }, [rows, debouncedQuery]);

  const paged = useMemo(() => paginate(filteredRows, page, AUDIT_PAGE_SIZE), [filteredRows, page]);

  function runCheck() {
    if (pending) return;
    setCheckError("");
    start(async () => {
      try {
        const v = await runIntegrityCheck();
        setResult(v);
        if (!v.ok && v.brokenAt !== null) {
          // Jump to the broken row if it is among the rows shown.
          setQuery("");
          setDebouncedQuery("");
          const idx = rows.findIndex((r) => r.id === v.brokenAt);
          if (idx >= 0) setPage(Math.floor(idx / AUDIT_PAGE_SIZE) + 1);
        }
      } catch {
        setCheckError("The check could not run. Is the database reachable?");
      }
    });
  }

  return (
    <>
      <section id="integrity" className="scroll-mt-28 rounded-2xl border border-line bg-panel p-6 lg:scroll-mt-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className={cn(
                "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border",
                status === "broken"
                  ? "border-danger/25 bg-danger/10 text-danger"
                  : status === "ok"
                    ? "border-lime/25 bg-lime/10 text-lime"
                    : "border-line-2 bg-panel-2 text-muted",
              )}
            >
              {status === "broken" ? <Alert size={20} /> : <Shield size={20} />}
            </div>
            <div>
              <h2 className="num text-[17px] font-semibold tracking-tight">Audit chain integrity</h2>
              <p className="mt-0.5 text-xs text-muted" aria-live="polite">
                {status === "running" && "Recomputing every SHA-256 hash in the chain…"}
                {status === "never" && `${formatInt(totalEntries)} audit rows · not checked yet`}
                {status === "ok" && result && `Hash chain intact · ${formatInt(result.rows)} rows verified · ${shortTime(result.at)}`}
                {status === "broken" && result && <span className="text-danger">{result.problem}</span>}
              </p>
              {checkError && <p role="alert" className="mt-0.5 text-xs text-danger">{checkError}</p>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={runCheck}
              disabled={status === "running"}
              className="flex h-9 items-center gap-2 rounded-lg bg-blue px-4 text-xs font-semibold text-white transition hover:bg-blue-soft disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Refresh size={14} className={status === "running" ? "animate-spin" : ""} />
              Run integrity check
            </button>
          </div>
        </div>
      </section>

      <section id="audit" className="scroll-mt-28 rounded-2xl border border-line bg-panel p-6 lg:scroll-mt-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="num text-[17px] font-semibold tracking-tight">Audit log</h2>
            <span className="mono-num text-[11px] text-muted">Append-only · SHA-256 chained</span>
          </div>
          <label className="flex h-9 w-full items-center gap-2 rounded-lg border border-line-2 bg-panel-2 px-3 text-xs text-muted transition focus-within:border-blue-soft sm:w-64">
            <Search size={14} className="shrink-0" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter actor, action, IP, hash…"
              aria-label="Filter audit log"
              className="w-full bg-transparent text-xs text-fg placeholder:text-dim focus:outline-none"
            />
          </label>
        </div>

        {paged.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line-2 px-6 py-8 text-center">
            <p className="text-sm text-muted">No audit entries match &ldquo;{debouncedQuery}&rdquo;.</p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setDebouncedQuery("");
                setPage(1);
              }}
              className="mt-3 rounded-lg border border-line-2 px-3.5 py-1.5 text-xs font-medium text-fg transition hover:border-muted"
            >
              Clear filter
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] whitespace-nowrap text-left text-[13px]">
                <thead className="text-[11px] font-medium uppercase tracking-wider text-dim">
                  <tr>
                    <th className="px-2.5 pb-3 font-medium first:pl-0 last:pr-0">#</th>
                    <th className="px-2.5 pb-3 font-medium first:pl-0 last:pr-0">Time</th>
                    <th className="px-2.5 pb-3 font-medium first:pl-0 last:pr-0">Actor</th>
                    <th className="px-2.5 pb-3 font-medium first:pl-0 last:pr-0">Action</th>
                    <th className="px-2.5 pb-3 font-medium first:pl-0 last:pr-0">IP</th>
                    <th className="px-2.5 pb-3 font-medium first:pl-0 last:pr-0">Hash</th>
                    <th className="px-2.5 pb-3 text-right font-medium first:pl-0 last:pr-0">Chain</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.items.map((r) => {
                    const flagged = status === "broken" && r.id === brokenId;
                    return (
                      <tr
                        key={r.id}
                        className={cn(
                          "border-t border-line transition-colors",
                          flagged ? "bg-danger/10" : "hover:bg-panel-2/60",
                        )}
                      >
                        <td className="mono-num px-2.5 py-3 text-xs text-muted first:pl-0 last:pr-0">{r.id}</td>
                        <td className="mono-num px-2.5 py-3 text-xs text-muted first:pl-0 last:pr-0">{shortTime(r.at)}</td>
                        <td className="px-2.5 py-3 text-fg first:pl-0 last:pr-0">{r.actor}</td>
                        <td className="mono-num px-2.5 py-3 text-xs font-medium text-fg first:pl-0 last:pr-0">{r.action}</td>
                        <td className="mono-num px-2.5 py-3 text-xs text-muted first:pl-0 last:pr-0">{r.ip}</td>
                        <td className="mono-num px-2.5 py-3 text-xs text-dim first:pl-0 last:pr-0">{r.hash}</td>
                        <td className="px-2.5 py-3 text-right first:pl-0 last:pr-0">
                          {flagged ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-danger">
                              <Alert size={12} />
                              Mismatch
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-lime">
                              <Check size={12} strokeWidth={2.5} />
                              OK
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {paged.totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
                <span>
                  Showing {(paged.page - 1) * AUDIT_PAGE_SIZE + 1}–{Math.min(paged.page * AUDIT_PAGE_SIZE, paged.totalItems)} of {paged.totalItems} entries
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={paged.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-line-2 px-3 py-1 font-medium text-fg transition hover:border-muted disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <span className="mono-num text-xs">
                    {paged.page} / {paged.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={paged.page >= paged.totalPages}
                    onClick={() => setPage((p) => Math.min(paged.totalPages, p + 1))}
                    className="rounded-lg border border-line-2 px-3 py-1 font-medium text-fg transition hover:border-muted disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </>
  );
}
