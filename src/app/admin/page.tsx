import IntegrityPanel from "./IntegrityPanel";
import AdminUsersSection from "./AdminUsersSection";
import { Activity, Alert, Database, Users } from "@/components/Icons";
import { adminStats, auditLog, backups, recoveryObjectives, securityAlerts } from "@/lib/mock-data";
import { cn, formatInt, peso, shortTime } from "@/lib/format";

const SEVERITY_TEXT = {
  high: "text-danger",
  medium: "text-warn",
  low: "text-muted",
} as const;

export default function AdminPage() {
  // TODO(db): replace with queries run as a read-only admin/auditor DB role.
  const funds = peso(adminStats.totalFunds);

  const kpis = [
    { label: "Users", value: formatInt(adminStats.totalUsers), sub: `${adminStats.activeToday} active today`, icon: Users },
    { label: "Funds held", value: `₱${funds.whole}`, sub: "Across all wallets", icon: Database },
    { label: "Transactions today", value: formatInt(adminStats.txToday), sub: "All posted, 0 pending", icon: Activity },
    { label: "Failed logins (24h)", value: String(adminStats.failedLogins24h), sub: "1 account auto-locked", icon: Alert, alert: true },
  ];

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-6">
      <header id="overview" className="scroll-mt-28 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5 lg:scroll-mt-6">
        <div>
          <div className="mono-num text-xs text-muted">admin@midas.test</div>
          <h1 className="num mt-1 text-[26px] font-semibold tracking-tight sm:text-[28px]">Admin overview</h1>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted">
          <span className="mono-num">PostgreSQL 16</span>
          <span className="text-dim">·</span>
          <span className="font-medium text-lime">Healthy</span>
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
          <IntegrityPanel entries={auditLog} totalEntries={adminStats.ledgerEntries} />
          <AdminUsersSection />
        </div>

        <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
          {/* Alerts */}
          <section className="rounded-2xl border border-line bg-panel p-6">
            <div className="flex items-baseline justify-between">
              <h2 className="num text-[17px] font-semibold tracking-tight">Security alerts</h2>
              <span className="mono-num text-xs text-dim">{securityAlerts.length} recent</span>
            </div>
            <ul className="mt-4 divide-y divide-line">
              {securityAlerts.map((a) => (
                <li key={a.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium text-fg">{a.title}</span>
                    <span className={cn("shrink-0 text-xs font-medium capitalize", SEVERITY_TEXT[a.severity])}>
                      {a.severity}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{a.detail}</p>
                  <div className="mono-num mt-1.5 text-[11px] text-dim">{shortTime(a.at)}</div>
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
                <div className="num text-lg font-semibold text-lime">{recoveryObjectives.lastMeasuredRestoreMinutes}m</div>
                <div className="mt-0.5 text-[11px] text-muted">Last restore</div>
              </div>
            </div>
            <ul className="mt-2 divide-y divide-line">
              {backups.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 py-3 last:pb-0">
                  <div>
                    <div className="text-sm font-medium text-fg">{b.kind}</div>
                    <div className="mono-num mt-0.5 text-[11px] text-muted">
                      {shortTime(b.at)} · {formatInt(b.sizeMb)} MB{b.restoreTested && " · tested"}
                    </div>
                  </div>
                  <span className={cn("text-xs font-medium", b.status === "ok" ? "text-lime" : "text-danger")}>
                    {b.status === "ok" ? "OK" : b.status}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
