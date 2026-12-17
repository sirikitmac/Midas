import IntegrityPanel from "./IntegrityPanel";
import AdminUsersSection from "./AdminUsersSection";
import { Activity, Alert, Database, Users } from "@/components/Icons";
import { cn, formatInt, peso, shortTime } from "@/lib/format";
import { adminOverview } from "@/lib/queries";
import { requireRole } from "@/lib/session";

// Targets from docs/backup-recovery.md; the measured restore time is in docs/evidence/restore-drill.txt.
const recoveryObjectives = { rpoMinutes: 15, rtoMinutes: 30 };

const SEVERITY_TEXT = {
  high: "text-danger",
  medium: "text-warn",
  low: "text-muted",
} as const;

export default async function AdminPage() {
  const session = await requireRole("admin");
  const { kpi, audit, verification, integrity, alerts, archiver } = await adminOverview(session);
  const funds = peso(kpi.fundsHeld);

  const kpis = [
    { label: "Users", value: formatInt(kpi.users), sub: `${kpi.locked} locked`, icon: Users },
    { label: "Funds held", value: `₱${funds.whole}`, sub: "Across all customer wallets", icon: Database },
    { label: "Transactions today", value: formatInt(kpi.txToday), sub: `${formatInt(kpi.ledgerEntries)} ledger entries`, icon: Activity },
    {
      label: "Failed logins",
      value: String(kpi.failedLogins),
      sub: `${kpi.withFailures} ${kpi.withFailures === 1 ? "account" : "accounts"} · ${kpi.locked} locked`,
      icon: Alert,
      alert: kpi.locked > 0,
    },
  ];

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-6">
      <header id="overview" className="scroll-mt-28 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5 lg:scroll-mt-6">
        <div>
          <div className="mono-num text-xs text-muted">{session.name}</div>
          <h1 className="num mt-1 text-[26px] font-semibold tracking-tight sm:text-[28px]">Admin overview</h1>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted">
          <span className="mono-num">PostgreSQL 16</span>
          <span className="text-dim">·</span>
          {integrity ? (
            <span className={cn("font-medium", integrity.ok ? "text-lime" : "text-danger")}>
              {integrity.ok ? `Ledger balanced · ${shortTime(integrity.at)}` : "Ledger check FAILED"}
            </span>
          ) : (
            <span className="font-medium text-muted">Nightly ledger check not run yet</span>
          )}
        </div>
      </header>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(({ label, value, sub, icon: Icon, alert }) => (
          <div key={label} className="rounded-2xl border border-line bg-panel p-5">
            <div className="flex items-center justify-between text-xs font-medium text-muted">
              <span>{label}</span>
              <Icon size={15} className={alert ? "text-danger" : "text-dim"} />
            </div>
            <div className="num mt-3 text-[28px] font-semibold leading-none tracking-tight">{value}</div>
            <div className="mt-2 text-xs text-muted">{sub}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-6">
          <IntegrityPanel entries={audit} totalEntries={kpi.auditRows} initial={verification} />
          <AdminUsersSection />
        </div>

        <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
          {/* Alerts */}
          <section className="rounded-2xl border border-line bg-panel p-6">
            <div className="flex items-baseline justify-between">
              <h2 className="num text-[17px] font-semibold tracking-tight">Security alerts</h2>
              <span className="mono-num text-xs text-dim">{alerts.length} recent</span>
            </div>
            <ul className="mt-4 divide-y divide-line">
              {!alerts.length && (
                <li className="py-1 text-xs text-muted">No locked accounts, no personal-data reveals, audit chain intact.</li>
              )}
              {alerts.map((a) => (
                <li key={a.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium text-fg">{a.title}</span>
                    <span className={cn("shrink-0 text-xs font-medium capitalize", SEVERITY_TEXT[a.severity])}>
                      {a.severity}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{a.detail}</p>
                  {a.at && <div className="mono-num mt-1.5 text-[11px] text-dim">{shortTime(a.at)}</div>}
                </li>
              ))}
            </ul>
          </section>

          {/* Backups */}
          <section id="backups" className="scroll-mt-28 rounded-2xl border border-line bg-panel p-6 lg:scroll-mt-6">
            <h2 className="num text-[17px] font-semibold tracking-tight">Backups &amp; recovery</h2>
            <div className="mt-4 grid grid-cols-3 divide-x divide-line border-y border-line py-3.5 text-center">
              <div className="px-2">
                <div className="num text-lg font-semibold">{recoveryObjectives.rpoMinutes}m</div>
                <div className="mt-0.5 text-[11px] text-muted">RPO target</div>
              </div>
              <div className="px-2">
                <div className="num text-lg font-semibold">{recoveryObjectives.rtoMinutes}m</div>
                <div className="mt-0.5 text-[11px] text-muted">RTO target</div>
              </div>
              <div className="px-2">
                <div className={cn("num text-lg font-semibold", archiver.failed ? "text-danger" : "text-lime")}>{formatInt(archiver.archived)}</div>
                <div className="mt-0.5 text-[11px] text-muted">WAL archived</div>
              </div>
            </div>
            <ul className="mt-2 divide-y divide-line">
              <li className="flex items-center justify-between gap-3 py-3">
                <div>
                  <div className="text-sm font-medium text-fg">WAL archive (continuous)</div>
                  <div className="mono-num mt-0.5 text-[11px] text-muted">
                    {archiver.lastArchived ? `Last file ${shortTime(archiver.lastArchived)}` : "Nothing archived yet"} · at least every {archiver.timeout}
                  </div>
                </div>
                <span className={cn("text-xs font-medium", archiver.failed ? "text-danger" : "text-lime")}>
                  {archiver.failed ? `${archiver.failed} failed` : "OK"}
                </span>
              </li>
              <li className="py-3">
                <div className="text-sm font-medium text-fg">Full (pg_basebackup) + logical (pg_dump)</div>
                <div className="mono-num mt-0.5 text-[11px] text-muted">Daily via backup.sh · AES-256 encrypted · newest 7 kept</div>
              </li>
              <li className="py-3 last:pb-0">
                <div className="text-sm font-medium text-fg">Restore drill</div>
                <div className="mono-num mt-0.5 text-[11px] text-muted">restore-drill.sh · full and point-in-time, compared to live</div>
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
