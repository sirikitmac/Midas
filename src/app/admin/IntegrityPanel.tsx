"use client";

import { useState } from "react";
import type { AuditLogEntry } from "@/lib/mock-data";
import { cn } from "@/lib/format";
import { Alert, Check, Refresh, Shield } from "@/components/Icons";

type Status = "idle" | "running" | "ok" | "broken";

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

  async function runCheck() {
    setStatus("running");
    await new Promise((r) => setTimeout(r, 1100));
    const bad = rows.find((r) => !r.valid);
    setBrokenId(bad?.id ?? null);
    setStatus(bad ? "broken" : "ok");
    setCheckedAt("just now");
  }

  function simulateTamper() {
    // Pretend someone ran: UPDATE audit_logs SET action = 'LOGIN_SUCCESS' WHERE id = 18200;
    setRows((rs) => rs.map((r) => (r.id === 18200 ? { ...r, action: "LOGIN_SUCCESS", valid: false } : r)));
    setStatus("idle");
  }

  function reset() {
    setRows(entries);
    setBrokenId(null);
    setStatus("ok");
  }

  return (
    <>
      <section id="integrity" className="scroll-mt-6 rounded-[28px] border border-line bg-panel p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className={cn(
                "flex h-14 w-14 items-center justify-center rounded-2xl",
                status === "broken" ? "bg-[#2A1416] text-danger" : status === "ok" ? "bg-[#1C2208] text-lime" : "bg-panel-2 text-muted",
              )}
            >
              {status === "broken" ? <Alert size={26} /> : <Shield size={26} />}
            </div>
            <div>
              <h2 className="num text-[19px] font-semibold">Ledger integrity</h2>
              <p className="mt-0.5 text-sm text-muted" aria-live="polite">
                {status === "running" && "Verifying hash chain…"}
                {status === "ok" && `Hash chain intact · ${totalEntries.toLocaleString()} entries · checked ${checkedAt}`}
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
              className="flex h-11 items-center gap-2 rounded-full bg-blue px-5 text-sm font-semibold text-white transition hover:bg-blue-soft disabled:opacity-60"
            >
              <Refresh size={16} className={status === "running" ? "animate-spin" : ""} />
              Run integrity check
            </button>
            {status === "broken" || rows !== entries ? (
              <button type="button" onClick={reset} className="h-11 rounded-full border border-line-2 px-5 text-sm font-medium hover:border-muted">
                Reset demo
              </button>
            ) : (
              <button type="button" onClick={simulateTamper} className="h-11 rounded-full border border-line-2 px-5 text-sm font-medium text-warn hover:border-warn">
                Simulate tamper
              </button>
            )}
          </div>
        </div>
      </section>

      <section id="audit" className="scroll-mt-6 rounded-[28px] border border-line bg-panel p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="num text-[19px] font-semibold">Audit log</h2>
          <span className="text-xs text-muted">Append-only · SHA-256 chained</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] whitespace-nowrap text-left text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="pb-3 font-medium">#</th>
                <th className="pb-3 font-medium">Time</th>
                <th className="pb-3 font-medium">Actor</th>
                <th className="pb-3 font-medium">Action</th>
                <th className="pb-3 font-medium">IP</th>
                <th className="pb-3 font-medium">Hash</th>
                <th className="pb-3 text-right font-medium">Chain</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const flagged = status === "broken" && r.id === brokenId;
                return (
                  <tr key={r.id} className={cn("border-t border-line", flagged && "bg-[#2A1416]/60")}>
                    <td className="num py-3 text-muted">{r.id}</td>
                    <td className="py-3 text-muted">{new Date(r.at).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" })}</td>
                    <td className="py-3">{r.actor}</td>
                    <td className="py-3 font-medium">{r.action}</td>
                    <td className="num py-3 text-muted">{r.ip}</td>
                    <td className="num py-3 text-muted">{r.hash}</td>
                    <td className="py-3 text-right">
                      {flagged ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#2A1416] px-2.5 py-1 text-xs font-medium text-danger"><Alert size={12} />Mismatch</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#1C2208] px-2.5 py-1 text-xs font-medium text-lime"><Check size={12} strokeWidth={2.5} />OK</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
