import IntegrityPanel from "./IntegrityPanel";
import UserStatusButton from "./UserStatusButton";
import { Activity, Alert, Database, Users } from "@/components/Icons";
import { cn, peso, shortTime } from "@/lib/format";
import { adminOverview } from "@/lib/queries";
import { requireRole } from "@/lib/session";

// Targets from docs/backup-recovery.md; the measured restore time is in docs/evidence/restore-drill.txt.
const recoveryObjectives = { rpoMinutes: 15, rtoMinutes: 30 };

const ROLE_STYLE = {
  admin: "bg-[#1C2208] text-lime",
  cashier: "bg-[#121A2E] text-blue-tint",
  customer: "bg-panel-2 text-muted",
} as Record<string, string>;

const STATUS_STYLE = {
  active: "text-lime",
  locked: "text-danger",
  disabled: "text-dim",
} as Record<string, string>;

const SEVERITY_STYLE = {
  high: "bg-[#2A1416] text-danger",
  medium: "bg-[#2A2010] text-warn",
  low: "bg-panel-2 text-muted",
} as const;

export default async function AdminPage() {
  const session = await requireRole("admin");
  const { kpi, audit, verification, integrity, users, alerts, archiver } = await adminOverview(session);
  const funds = peso(kpi.fundsHeld);

  const kpis = [
    { label: "Users", value: kpi.users.toLocaleString(), sub: `${kpi.locked} locked`, icon: Users },
    { label: "Funds held", value: `₱${funds.whole}`, sub: "Across all customer wallets", icon: Database },
    { label: "Transactions today", value: kpi.txToday.toLocaleString(), sub: `${kpi.ledgerEntries.toLocaleString()} ledger entries in total`, icon: Activity },
    { label: "Failed logins", value: String(kpi.failedLogins), sub: `${kpi.withFailures} ${kpi.withFailures === 1 ? "account" : "accounts"} · ${kpi.locked} locked`, icon: Alert, alert: kpi.locked > 0 },
  ];

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-6">
      <header id="overview" className="flex flex-wrap items-end justify-between gap-4 scroll-mt-6">
        <div>
          <div className="text-sm text-muted">Signed in as {session.name}</div>
          <h1 className="num mt-1 text-[30px] font-semibold">Admin overview</h1>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-line bg-panel px-4 py-2 text-sm">
          <span className={cn("h-2 w-2 rounded-full", integrity && !integrity.ok ? "bg-danger" : "bg-lime")} />
          {integrity
            ? integrity.ok ? `Ledger balanced · checked ${shortTime(integrity.at)}` : "Ledger integrity check FAILED"
            : "PostgreSQL 16 · nightly ledger check not run yet"}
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
          <IntegrityPanel entries={audit} total={kpi.auditRows} initial={verification} />

          {/* Users & roles */}
          <section id="users" className="scroll-mt-6 rounded-[28px] border border-line bg-panel p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="num text-[19px] font-semibold">Users &amp; roles</h2>
              <span className="text-xs text-muted">Locked and staff accounts first</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="text-xs text-muted">
                  <tr>
                    <th className="pb-3 font-medium">Name</th>
                    <th className="pb-3 font-medium">Role</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 font-medium">Joined</th>
                    <th className="pb-3 text-right font-medium">Failed logins</th>
                    <th className="pb-3 text-right font-medium"><span className="sr-only">Action</span></th>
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
                        <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium capitalize", ROLE_STYLE[u.role] ?? ROLE_STYLE.customer)}>{u.role}</span>
                      </td>
                      <td className={cn("py-3 capitalize", STATUS_STYLE[u.status])}>{u.status}</td>
                      <td className="py-3 text-muted">{new Date(u.createdAt).toLocaleDateString("en-PH", { month: "short", year: "numeric" })}</td>
                      <td className={cn("num py-3 text-right", u.failedLogins >= 5 ? "font-semibold text-danger" : "text-muted")}>{u.failedLogins}</td>
                      <td className="py-3 text-right">{u.id !== session.userId && <UserStatusButton userId={u.id} status={u.status} />}</td>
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
              {!alerts.length && <li className="rounded-[18px] bg-panel-2 p-4 text-sm text-muted">No alerts. No locked accounts, no personal-data reveals, audit chain intact.</li>}
              {alerts.map((a) => (
                <li key={a.id} className="rounded-[18px] bg-panel-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{a.title}</span>
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase", SEVERITY_STYLE[a.severity])}>{a.severity}</span>
                  </div>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{a.detail}</p>
                  {a.at && <div className="mt-2 text-xs text-dim">{shortTime(a.at)}</div>}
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
              <div className={cn("rounded-2xl p-3", archiver.failed ? "bg-[#2A1416]" : "bg-[#1C2208]")}>
                <div className={cn("num text-xl font-semibold", archiver.failed ? "text-danger" : "text-lime")}>{archiver.archived}</div>
                <div className="text-[11px] text-muted">WAL archived</div>
              </div>
            </div>
            <ul className="mt-4 text-sm">
              <li className="flex items-center justify-between gap-3 border-t border-line py-3 first:border-t-0">
                <div>
                  <div className="font-medium">Continuous WAL archive</div>
                  <div className="text-xs text-muted">
                    {archiver.lastArchived ? `Last file ${shortTime(archiver.lastArchived)}` : "No file archived yet"} · at least every {archiver.timeout}
                  </div>
                </div>
                <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", archiver.failed ? "bg-[#2A1416] text-danger" : "bg-[#1C2208] text-lime")}>
                  {archiver.failed ? `${archiver.failed} failed` : "OK"}
                </span>
              </li>
              <li className="border-t border-line py-3">
                <div className="font-medium">Base backup + logical dump</div>
                <div className="text-xs text-muted">Encrypted (AES-256), daily via backup.sh, newest 7 kept</div>
              </li>
              <li className="border-t border-line py-3">
                <div className="font-medium">Restore drill</div>
                <div className="text-xs text-muted">restore-drill.sh restores into a separate server and compares; point-in-time tested with --pitr</div>
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
