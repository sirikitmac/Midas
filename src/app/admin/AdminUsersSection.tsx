"use client";

import { useEffect, useState } from "react";
import { useWalletStore } from "@/components/WalletStore";
import type { Role } from "@/lib/mock-data";
import { cn, shortTime } from "@/lib/format";

const ROLE_TEXT = {
  admin: "font-medium text-lime",
  cashier: "font-medium text-blue-tint",
  customer: "text-muted",
} as const;

const STATUS_STYLE = {
  active: "text-lime",
  locked: "text-danger",
  disabled: "text-dim",
} as const;

export default function AdminUsersSection() {
  const { users, addAdminUser, toggleUserStatus } = useWalletStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("customer");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Shown once after "Add user": the temporary password (only its hash is stored).
  const [created, setCreated] = useState<{ email: string; tempPassword: string } | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !submitting) {
        setModalOpen(false);
        setError(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, submitting]);

  function openModal() {
    setName("");
    setEmail("");
    setRole("customer");
    setError(null);
    setModalOpen(true);
  }

  function closeModal() {
    if (submitting) return;
    setModalOpen(false);
    setError(null);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    const res = await addAdminUser({ name, email, role });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setCreated({ email: res.user.email, tempPassword: res.tempPassword });
    setModalOpen(false);
  }

  return (
    <section id="users" className="scroll-mt-28 rounded-2xl border border-line bg-panel p-6 lg:scroll-mt-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="num text-[17px] font-semibold tracking-tight">Users &amp; roles</h2>
          <span className="mono-num text-[11px] text-muted">{users.length} accounts</span>
        </div>
        <button
          type="button"
          onClick={openModal}
          className="h-9 rounded-lg bg-blue px-3.5 text-xs font-semibold text-white transition hover:bg-blue-soft"
        >
          Add user
        </button>
      </div>

      {created && (
        <div role="status" className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-line-2 bg-panel-2 px-4 py-3 text-xs text-muted">
          <span>
            Created <span className="text-fg">{created.email}</span>. Temporary password (shown once, only its bcrypt hash is stored):{" "}
            <span className="mono-num select-all text-fg">{created.tempPassword}</span>
          </span>
          <button type="button" onClick={() => setCreated(null)} className="shrink-0 text-dim hover:text-fg">Dismiss</button>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[600px] whitespace-nowrap text-left text-[13px]">
          <thead className="text-[11px] font-medium uppercase tracking-wider text-dim">
            <tr>
              <th className="px-2.5 pb-3 font-medium first:pl-0 last:pr-0">Name</th>
              <th className="px-2.5 pb-3 font-medium first:pl-0 last:pr-0">Role</th>
              <th className="px-2.5 pb-3 font-medium first:pl-0 last:pr-0">Status</th>
              <th className="px-2.5 pb-3 font-medium first:pl-0 last:pr-0">Last login</th>
              <th className="px-2.5 pb-3 text-right font-medium first:pl-0 last:pr-0">Failed</th>
              <th className="px-2.5 pb-3 text-right font-medium first:pl-0 last:pr-0">Action</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-line transition-colors hover:bg-panel-2/60">
                <td className="px-2.5 py-3 first:pl-0 last:pr-0">
                  <div className="font-medium text-fg">{u.name}</div>
                  <div className="mono-num text-[11px] text-muted">{u.email}</div>
                </td>
                <td className="px-2.5 py-3 first:pl-0 last:pr-0">
                  <span className={cn("text-xs capitalize", ROLE_TEXT[u.role])}>{u.role}</span>
                </td>
                <td className={cn("px-2.5 py-3 text-xs font-medium capitalize first:pl-0 last:pr-0", STATUS_STYLE[u.status])}>
                  {u.status}
                </td>
                <td className="mono-num px-2.5 py-3 text-xs text-muted first:pl-0 last:pr-0">{u.lastLogin ? shortTime(u.lastLogin) : "Never"}</td>
                <td className={cn("mono-num px-2.5 py-3 text-right text-xs first:pl-0 last:pr-0", u.failedLogins24h >= 5 ? "font-semibold text-danger" : "text-muted")}>
                  {u.failedLogins24h}
                </td>
                <td className="px-2.5 py-3 text-right first:pl-0 last:pr-0">
                  <button
                    type="button"
                    onClick={() => toggleUserStatus(u.id)}
                    className="rounded-lg border border-line-2 px-2.5 py-1 text-xs font-medium text-fg transition hover:border-muted"
                  >
                    {u.status === "active" ? "Disable" : u.status === "locked" ? "Unlock" : "Enable"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-user-title"
            className="w-full max-w-md rounded-2xl border border-line-2 bg-panel p-6 shadow-[0_24px_64px_rgba(0,0,0,.6)]"
          >
            <div className="flex items-center justify-between">
              <h3 id="add-user-title" className="num text-lg font-semibold tracking-tight">Add user</h3>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close dialog"
                className="mono-num rounded-lg border border-line-2 px-2.5 py-1 text-[11px] text-muted transition hover:border-muted hover:text-fg"
              >
                Esc
              </button>
            </div>
            <p className="mt-1 text-xs text-muted">Provision a new account with a least-privilege role.</p>

            <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">Full name</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Elena Cruz"
                  aria-invalid={Boolean(error)}
                  className="h-11 w-full rounded-lg border border-line-2 bg-panel-2 px-3.5 text-sm text-fg transition placeholder:text-dim focus:border-blue-soft focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">Email address</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="elena@midas.test"
                  aria-invalid={Boolean(error)}
                  className="h-11 w-full rounded-lg border border-line-2 bg-panel-2 px-3.5 text-sm text-fg transition placeholder:text-dim focus:border-blue-soft focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">Role</span>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as Role)}
                  className="h-11 w-full rounded-lg border border-line-2 bg-panel-2 px-3.5 text-sm text-fg transition focus:border-blue-soft focus:outline-none"
                >
                  <option value="customer">Customer</option>
                  <option value="cashier">Cashier</option>
                  <option value="admin">Admin</option>
                </select>
              </label>

              {error && (
                <p role="alert" className="rounded-lg border border-danger/25 bg-danger/10 px-3.5 py-2 text-xs text-danger">
                  {error}
                </p>
              )}

              <div className="mt-1 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="h-10 rounded-lg border border-line-2 px-4 text-sm font-medium text-muted transition hover:border-muted hover:text-fg disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 rounded-lg bg-blue px-4 text-sm font-semibold text-white transition hover:bg-blue-soft disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? "Adding…" : "Create user"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
