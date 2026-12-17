"use client";

import { useState, useTransition } from "react";
import { runIntegrityCheck } from "@/app/actions";
import type { AuditRow } from "@/lib/queries";
import { cn, shortTime } from "@/lib/format";
import { Alert, Check, Refresh, Shield } from "@/components/Icons";

type Verification = { at: string; ok: boolean; rows: number; brokenAt: number | null; problem: string | null } | null;

/**
 * Tamper-evident audit trail (track T6). "Run integrity check" calls the database's
 * verify_audit_chain(), which recomputes the SHA-256 of every audit row and checks each
 * row's link to the one before it and to the hourly anchors. The result is stored, so the
 * hourly pg_cron check and this button share one history.
 *
 * Live demo: as postgres in pgAdmin, run db/tests/tamper-live.sql (edits one row with
 * the protection switched off), press the button: it reports the broken row. Then run
 * db/tests/untamper-live.sql and press it again: intact.
 */
export default function IntegrityPanel({ entries, total, initial }: { entries: AuditRow[]; total: number; initial: Verification }) {
  const [result, setResult] = useState<Verification>(initial);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  function check() {
    setError("");
    start(async () => {
      try {
        setResult(await runIntegrityCheck());
      } catch {
        setError("The check could not run. Is the database reachable?");
      }
    });
  }

  const status = pending ? "running" : !result ? "never" : result.ok ? "ok" : "broken";

  return (
    <>
      <section id="integrity" className="scroll-mt-6 rounded-[28px] border border-line bg-panel p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className={cn(
                "flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl",
                status === "broken" ? "bg-[#2A1416] text-danger" : status === "ok" ? "bg-[#1C2208] text-lime" : "bg-panel-2 text-muted",
              )}
            >
              {status === "broken" ? <Alert size={26} /> : <Shield size={26} />}
            </div>
            <div>
              <h2 className="num text-[19px] font-semibold">Audit chain integrity</h2>
              <p className="mt-0.5 text-sm text-muted" aria-live="polite">
                {status === "running" && "Recomputing every SHA-256 hash in the chain…"}
                {status === "never" && `${total.toLocaleString()} audit rows · not checked yet`}
                {status === "ok" && result && `Intact · ${result.rows.toLocaleString()} rows verified · ${shortTime(result.at)}`}
                {status === "broken" && result && <span className="text-danger">{result.problem}</span>}
              </p>
              {error && <p role="alert" className="mt-1 text-sm text-danger">{error}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={check}
            disabled={pending}
            className="flex h-11 items-center gap-2 rounded-full bg-blue px-5 text-sm font-semibold text-white transition hover:bg-blue-soft disabled:opacity-60"
          >
            <Refresh size={16} className={pending ? "animate-spin" : ""} />
            Run integrity check
          </button>
        </div>
        <p className="mt-4 text-xs leading-relaxed text-dim">
          Each row stores sha256(previous row&apos;s hash + its own contents). Editing, deleting or inserting any row breaks every
          hash after it. Rewriting the whole chain is caught by hourly anchors, also copied outside the database. Checked
          automatically every hour by pg_cron.
        </p>
      </section>

      <section id="audit" className="scroll-mt-6 rounded-[28px] border border-line bg-panel p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="num text-[19px] font-semibold">Audit log</h2>
          <span className="text-xs text-muted">Latest {entries.length} · append-only · SHA-256 chained</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] whitespace-nowrap text-left text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="pb-3 pr-4 font-medium">#</th>
                <th className="pb-3 pr-4 font-medium">Time</th>
                <th className="pb-3 pr-4 font-medium">By</th>
                <th className="pb-3 pr-4 font-medium">Change</th>
                <th className="pb-3 pr-4 font-medium">Detail</th>
                <th className="pb-3 pr-4 font-medium">Hash</th>
                <th className="pb-3 text-right font-medium">Chain</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((r) => {
                const flagged = status === "broken" && result?.brokenAt === r.id;
                const after = status === "broken" && result?.brokenAt !== null && result?.brokenAt !== undefined && r.id > result.brokenAt;
                return (
                  <tr key={r.id} className={cn("border-t border-line", flagged && "bg-[#2A1416]/60")}>
                    <td className="num py-3 pr-4 text-muted">{r.id}</td>
                    <td className="py-3 pr-4 text-muted">{shortTime(r.at)}</td>
                    <td className="py-3 pr-4">{r.actor}</td>
                    <td className="py-3 pr-4 font-medium">{r.action}</td>
                    <td className="max-w-[240px] truncate py-3 pr-4 text-muted" title={r.detail}>{r.detail}</td>
                    <td className="num py-3 pr-4 text-muted" title={`previous: ${r.prevHash}`}>{r.hash}</td>
                    <td className="py-3 text-right">
                      {flagged ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#2A1416] px-2.5 py-1 text-xs font-medium text-danger"><Alert size={12} />Mismatch</span>
                      ) : after ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#2A2010] px-2.5 py-1 text-xs font-medium text-warn">Unverified</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#1C2208] px-2.5 py-1 text-xs font-medium text-lime"><Check size={12} strokeWidth={2.5} />OK</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!entries.length && (
                <tr><td colSpan={7} className="py-6 text-center text-muted">No changes recorded yet. Send money or lock a user to see rows appear.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
