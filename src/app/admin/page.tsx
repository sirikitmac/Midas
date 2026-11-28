import IntegrityPanel from "./IntegrityPanel";
import { Activity, Alert, Database, Users } from "@/components/Icons";
import { adminStats, auditLog, backups, recoveryObjectives, securityAlerts, users } from "@/lib/mock-data";
import { cn, peso, shortTime } from "@/lib/format";

const ROLE_STYLE = {
  admin: "bg-[#1C2208] text-lime",
  cashier: "bg-[#121A2E] text-blue-tint",
  customer: "bg-panel-2 text-muted",
} as const;

const STATUS_STYLE = {
  active: "text-lime",
  locked: "text-danger",
  disabled: "text-dim",
} as const;

const SEVERITY_STYLE = {
  high: "bg-[#2A1416] text-danger",
  medium: "bg-[#2A2010] text-warn",
  low: "bg-panel-2 text-muted",
} as const;

export default function AdminPage() {
  // TODO(db): replace with queries run as a read-only admin/auditor DB role.
  const funds = peso(adminStats.totalFunds);

  const kpis = [
    { label: "Users", value: adminStats.totalUsers.toLocaleString(), sub: `${adminStats.activeToday} active today`, icon: Users },
    { label: "Funds held", value: `₱${funds.whole}`, sub: "Across all wallets", icon: Database },
    { label: "Transactions today", value: adminStats.txToday.toLocaleString(), sub: "All posted, 0 pending", icon: Activity },
    { label: "Failed logins (24h)", value: String(adminStats.failedLogins24h), sub: "1 account auto-locked", icon: Alert, alert: true },
  ];

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-6">
      <header id="overview" className="flex flex-wrap items-end justify-between gap-4 scroll-mt-6">
        <div>
          <div className="text-sm text-muted">Signed in as admin@midas.test</div>
          <h1 className="num mt-1 text-[30px] font-semibold">Admin overview</h1>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-line bg-panel px-4 py-2 text-sm">
          <span className="h-2 w-2 rounded-full bg-lime" />
          PostgreSQL 16 · healthy
        </div>
      </header>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(({ label, value, sub, icon: Icon, alert }) => (
          <div key={label} className="rounded-[24px] border border-line bg-panel p-5">
            <div className="flex items-center justify-between text-sm text-muted">
              {label}
              <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl", alert ? "bg-[#2A1416] text-danger" : "bg-panel-2 text-fg")}>
                <Icon size={17} />
              </span>
            </div>
            <div className="num mt-3 text-[32px] font-semibold leading-none">{value}</div>
            <div className="mt-2 text-[13px] text-muted">{sub}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-6">
          <IntegrityPanel entries={auditLog} totalEntries={adminStats.ledgerEntries} />

          {/* Users & roles */}
          <section id="users" className="scroll-mt-6 rounded-[28px] border border-line bg-panel p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="num text-[19px] font-semibold">Users &amp; roles</h2>
              <button type="button" className="h-10 rounded-full bg-blue px-4 text-sm font-semibold text-white hover:bg-blue-soft">Add user</button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="text-xs text-muted">
                  <tr>
                    <th className="pb-3 font-medium">Name</th>
                    <th className="pb-3 font-medium">Role</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 font-medium">Last login</th>
                    <th className="pb-3 text-right font-medium">Failed (24h)</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} className="border-t border-line">
                      <td className="py-3">
                        <div className="font-medium">{u.name}</div>
                        <div className="text-xs text-muted">{u.email}</div>
                      </td>
                      <td className="py-3">
                        <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium capitalize", ROLE_STYLE[u.role])}>{u.role}</span>
                      </td>
                      <td className={cn("py-3 capitalize", STATUS_STYLE[u.status])}>{u.status}</td>
                      <td className="py-3 text-muted">{shortTime(u.lastLogin)}</td>
                      <td className={cn("num py-3 text-right", u.failedLogins24h >= 5 ? "font-semibold text-danger" : "text-muted")}>{u.failedLogins24h}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
          {/* Alerts */}
          <section className="rounded-[28px] border border-line bg-panel p-6">
            <h2 className="num text-[19px] font-semibold">Security alerts</h2>
            <ul className="mt-4 flex flex-col gap-3">
              {securityAlerts.map((a) => (
                <li key={a.id} className="rounded-[18px] bg-panel-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{a.title}</span>
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase", SEVERITY_STYLE[a.severity])}>{a.severity}</span>
                  </div>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{a.detail}</p>
                  <div className="mt-2 text-xs text-dim">{shortTime(a.at)}</div>
                </li>
              ))}
            </ul>
          </section>

          {/* Backups */}
          <section id="backups" className="scroll-mt-6 rounded-[28px] border border-line bg-panel p-6">
            <h2 className="num text-[19px] font-semibold">Backups &amp; recovery</h2>
            <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-2xl bg-panel-2 p-3">
                <div className="num text-xl font-semibold">{recoveryObjectives.rpoMinutes}m</div>
                <div className="text-[11px] text-muted">RPO target</div>
              </div>
              <div className="rounded-2xl bg-panel-2 p-3">
                <div className="num text-xl font-semibold">{recoveryObjectives.rtoMinutes}m</div>
                <div className="text-[11px] text-muted">RTO target</div>
              </div>
              <div className="rounded-2xl bg-[#1C2208] p-3">
                <div className="num text-xl font-semibold text-lime">{recoveryObjectives.lastMeasuredRestoreMinutes}m</div>
                <div className="text-[11px] text-muted">Last restore</div>
              </div>
            </div>
            <ul className="mt-4">
              {backups.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 border-t border-line py-3 first:border-t-0">
                  <div>
                    <div className="text-sm font-medium">{b.kind}</div>
                    <div className="text-xs text-muted">
                      {shortTime(b.at)} · {b.sizeMb.toLocaleString()} MB{b.restoreTested && " · restore tested"}
                    </div>
                  </div>
                  <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", b.status === "ok" ? "bg-[#1C2208] text-lime" : "bg-[#2A1416] text-danger")}>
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
