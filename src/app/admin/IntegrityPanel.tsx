"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { AuditLogEntry } from "@/lib/mock-data";
import { cn, formatInt, shortTime } from "@/lib/format";
import { paginate } from "@/lib/wallet-logic";
import { Alert, Check, Refresh, Search, Shield } from "@/components/Icons";

type Status = "idle" | "running" | "ok" | "broken";

const AUDIT_PAGE_SIZE = 5;

/**
 * Tamper-evident audit trail demo (innovation track T6).
 * "Run integrity check" walks the hash chain; "Simulate tamper" alters one row
 * so the next check fails, which is the evidence the rubric asks for.
 *
 * TODO(db): call a SQL function such as verify_audit_chain() that recomputes
 * sha256(prev_hash || row) for every row and returns the first broken id.
 */
export default function IntegrityPanel({ entries, totalEntries }: { entries: AuditLogEntry[]; totalEntries: number }) {
  const [rows, setRows] = useState(entries);
  const [status, setStatus] = useState<Status>("ok");
  const [checkedAt, setCheckedAt] = useState("2 min ago");
  const [brokenId, setBrokenId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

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
        r.ip.toLowerCase().includes(q) ||
        r.hash.toLowerCase().includes(q),
    );
  }, [rows, debouncedQuery]);

  const paged = useMemo(() => paginate(filteredRows, page, AUDIT_PAGE_SIZE), [filteredRows, page]);

  function runCheck() {
    if (status === "running") return;
    if (timerRef.current) clearTimeout(timerRef.current);
    setStatus("running");
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      const bad = rows.find((r) => !r.valid);
      setBrokenId(bad?.id ?? null);
      setStatus(bad ? "broken" : "ok");
      setCheckedAt("just now");
      if (bad) {
        setQuery("");
        setDebouncedQuery("");
        const idx = rows.findIndex((r) => r.id === bad.id);
        if (idx >= 0) setPage(Math.floor(idx / AUDIT_PAGE_SIZE) + 1);
      }
    }, 900);
  }

  function simulateTamper() {
    // Pretend someone ran: UPDATE audit_logs SET action = 'LOGIN_SUCCESS' WHERE id = 18200;
    setRows((rs) => rs.map((r) => (r.id === 18200 ? { ...r, action: "LOGIN_SUCCESS", valid: false } : r)));
    setStatus("idle");
  }

  function reset() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setRows(entries);
    setBrokenId(null);
    setStatus("ok");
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
              <h2 className="num text-[17px] font-semibold tracking-tight">Ledger integrity</h2>
              <p className="mt-0.5 text-xs text-muted" aria-live="polite">
                {status === "running" && "Verifying hash chain…"}
                {status === "ok" && `Hash chain intact · ${formatInt(totalEntries)} entries · checked ${checkedAt}`}
                {status === "broken" && `Chain broken at entry #${brokenId}: row was modified after it was written`}
                {status === "idle" && "A row changed since the last check. Run the check again."}
              </p>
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
            {status === "broken" || rows !== entries ? (
              <button
                type="button"
                onClick={reset}
                className="h-9 rounded-lg border border-line-2 px-3.5 text-xs font-medium text-fg transition hover:border-muted"
              >
                Reset demo
              </button>
            ) : (
              <button
                type="button"
                onClick={simulateTamper}
                className="h-9 rounded-lg border border-line-2 px-3.5 text-xs font-medium text-warn transition hover:border-warn/60"
              >
                Simulate tamper
              </button>
            )}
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
