"use server";
/**
 * Everything that changes data goes through these server actions. Each checks the
 * session's role, then calls a database function as the matching low-privilege role.
 * The database re-checks everything (role, ownership, balance, locks), so these are a
 * convenience layer, not the security boundary.
 */
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { num, userMessage, withUser } from "@/lib/db";
import { createSession, destroySession, homeFor, requireRole } from "@/lib/session";
import { MERCHANT_DOMAIN, customerSnapshot, toAppUser, type CustomerSnapshot } from "@/lib/queries";
import type { AppUser, Role } from "@/lib/mock-data";
import crypto from "node:crypto";

// A real bcrypt hash of a random string: when an email doesn't exist we still spend the
// same time comparing, so response time doesn't reveal which emails have accounts.
const DUMMY_HASH = "$2b$10$SvKXK792JTh3T03kP1eCbOWItTivywN21C6worham4oJ07Ym5jlES";  // pragma: allowlist secret (hash of a random throwaway string)

export async function login(email: string, password: string): Promise<{ error: string } | never> {
  email = email.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 8 || password.length > 200) {
    return { error: "Wrong email or password." };
  }
  let home: string;
  try {
    const user = await withUser("customer", null, async (db) => {
      const r = await db.query("SELECT user_id, password_hash, role, status FROM get_login($1)", [email]);
      return r.rows[0] as { user_id: string; password_hash: string; role: Role; status: string } | undefined;
    });
    const match = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
    if (!user) return { error: "Wrong email or password." };

    const ok = match && user.status === "active";
    // Records the attempt (5 failures in a row lock the account); the change to the
    // users row lands in the tamper-evident audit log.
    const status = await withUser("customer", num(user.user_id), async (db) => {
      const r = await db.query("SELECT record_login($1, $2) AS status", [email, ok]);
      return r.rows[0]?.status as string;
    });
    if (user.status !== "active" || status === "locked") {
      return { error: "This account is locked after too many failed sign-ins. An admin can unlock it." };
    }
    if (!match) return { error: "Wrong email or password." };

    const name = await withUser(user.role === "customer" ? "customer" : user.role === "cashier" ? "cashier" : "admin", num(user.user_id), async (db) => {
      const r = await db.query("SELECT full_name FROM users WHERE id = $1", [user.user_id]);
      return (r.rows[0]?.full_name as string) ?? email;
    });
    await createSession({ userId: num(user.user_id), role: user.role, name });
    home = homeFor(user.role);
  } catch (err) {
    console.error("login failed:", err);
    return { error: userMessage(err) };
  }
  redirect(home);
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

/* Customer ----------------------------------------------------------------------- */

export type SendResult = { ok: true; transactionId: number } | { ok: false; error: string };
export type PayResult = { ok: true; transactionId: number; snapshot: CustomerSnapshot } | { ok: false; error: string };

/**
 * Sends money from one of the customer's wallets.
 *   to = a wallet id (a person from "recent recipients"), or
 *        a merchant/biller id from the app's lists (qr_kapeng, biller_power, …), which is
 *        found by email among the synthetic merchant accounts (db/migrations/013).
 * idempotencyKey is made once per payment in the browser and sent again on a retry or
 * double-click, so the database posts the payment only once. note carries the category
 * ("food", "bills", …) so the history can show it.
 * Returns fresh balances and history, read from the database after the payment.
 */
export async function pay(input: {
  fromWalletId: string; to: string; amountCentavos: number; idempotencyKey: string; note?: string;
}): Promise<PayResult> {
  const s = await requireRole("customer");
  const amount = Math.round(input.amountCentavos);
  if (!Number.isSafeInteger(amount) || amount <= 0) return { ok: false, error: "Enter an amount greater than zero." };
  if (!/^[\w-]{8,100}$/.test(input.idempotencyKey)) return { ok: false, error: "Invalid request. Reload the page." };
  if (!/^\d+$/.test(input.fromWalletId)) return { ok: false, error: "Choose a wallet to pay from." };
  const isWallet = /^\d+$/.test(input.to);
  const isMerchant = /^(qr|biller)_[a-z0-9]+$/.test(input.to);
  if (!isWallet && !isMerchant) return { ok: false, error: "Choose who to pay." };
  try {
    const tx = await withUser("customer", s.userId, async (db) => {
      let toWallet = input.to;
      if (isMerchant) {
        const r = await db.query("SELECT wallet_id FROM lookup_recipient($1) LIMIT 1", [input.to + MERCHANT_DOMAIN]);
        if (!r.rows[0]) throw new Error("Merchant not found");
        toWallet = String(r.rows[0].wallet_id);
      }
      const r = await db.query("SELECT transfer($1, $2, $3, $4, $5) AS id", [
        input.fromWalletId, toWallet, amount, input.idempotencyKey, input.note?.slice(0, 140) || null,
      ]);
      return num(r.rows[0].id);
    });
    revalidatePath("/dashboard");
    return { ok: true, transactionId: tx, snapshot: await customerSnapshot(s) };
  } catch (err) {
    if (err instanceof Error && err.message === "Merchant not found") {
      return { ok: false, error: "That merchant isn't set up in the database. Run the latest migrations." };
    }
    return { ok: false, error: userMessage(err) };
  }
}

/** Fresh balances and history for the logged-in customer. */
export async function refreshCustomer(): Promise<CustomerSnapshot> {
  const s = await requireRole("customer");
  return customerSnapshot(s);
}

export async function findRecipient(email: string): Promise<{ walletId: string; name: string } | { error: string }> {
  const s = await requireRole("customer");
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) return { error: "Enter a valid email address." };
  try {
    const r = await withUser("customer", s.userId, (db) =>
      db.query("SELECT wallet_id, full_name FROM lookup_recipient($1) LIMIT 1", [email.trim()]),
    );
    const row = r.rows[0];
    if (!row) return { error: "No active Midas customer with that email." };
    return { walletId: String(row.wallet_id), name: String(row.full_name) };
  } catch (err) {
    return { error: userMessage(err) };
  }
}

/* Admin ---------------------------------------------------------------------------- */

export async function runIntegrityCheck() {
  const s = await requireRole("admin");
  const r = await withUser("admin", s.userId, (db) =>
    db.query("SELECT checked_at, ok, rows_checked, broken_at_id, problem FROM record_audit_verification()"),
  );
  revalidatePath("/admin");
  const v = r.rows[0];
  return {
    at: new Date(v.checked_at).toISOString(), ok: v.ok as boolean, rows: num(v.rows_checked),
    brokenAt: v.broken_at_id === null ? null : num(v.broken_at_id), problem: v.problem as string | null,
  };
}

export async function setUserStatus(userId: number, status: "active" | "locked" | "disabled") {
  const s = await requireRole("admin");
  if (userId === s.userId) return { error: "You can't change your own account." };
  try {
    await withUser("admin", s.userId, (db) =>
      db.query("UPDATE users SET status = $1, failed_logins = 0 WHERE id = $2 AND role <> 'system'", [status, userId]),
    );
  } catch (err) {
    return { error: userMessage(err) };
  }
  revalidatePath("/admin");
  return { ok: true };
}

/**
 * Admin adds a user. A one-time temporary password is generated here, only its bcrypt
 * hash goes to the database (admin_create_user, migration 013), and the plain password
 * is returned once so the admin can hand it over.
 */
export async function adminCreateUser(input: { name: string; email: string; role: Role }):
  Promise<{ ok: true; user: AppUser; tempPassword: string } | { ok: false; error: string }> {
  const s = await requireRole("admin");
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (name.length < 2 || name.length > 100) return { ok: false, error: "Enter a full name (at least 2 characters)." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "Enter a valid email address." };
  if (!["customer", "cashier", "admin"].includes(input.role)) return { ok: false, error: "Choose a role." };
  const tempPassword = `Midas-${crypto.randomBytes(6).toString("base64url")}`;
  const hash = await bcrypt.hash(tempPassword, 10);
  try {
    const user = await withUser("admin", s.userId, async (db) => {
      const r = await db.query("SELECT admin_create_user($1, $2, $3, $4) AS id", [email, name, input.role, hash]);
      const u = await db.query(
        "SELECT id, full_name, email, role, status, failed_logins, created_at, last_login_at FROM users WHERE id = $1",
        [r.rows[0].id],
      );
      return toAppUser(u.rows[0]);
    });
    revalidatePath("/admin");
    return { ok: true, user, tempPassword };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("already exists")) return { ok: false, error: "A user with that email already exists." };
    return { ok: false, error: userMessage(err) };
  }
}

/* Cashier -------------------------------------------------------------------------- */

export async function cashierMovement(input: {
  kind: "cash_in" | "cash_out"; walletId: number; amountCentavos: number; idempotencyKey: string;
}): Promise<SendResult> {
  const s = await requireRole("cashier");
  const amount = Math.round(input.amountCentavos);
  if (!Number.isSafeInteger(amount) || amount <= 0) return { ok: false, error: "Enter an amount greater than zero." };
  if (!/^[\w-]{8,100}$/.test(input.idempotencyKey)) return { ok: false, error: "Invalid request. Reload the page." };
  try {
    const fn = input.kind === "cash_in" ? "cash_in" : "cash_out";
    const tx = await withUser("cashier", s.userId, async (db) => {
      const r = await db.query(`SELECT ${fn}($1, $2, $3) AS id`, [input.walletId, amount, input.idempotencyKey]);
      return num(r.rows[0].id);
    });
    revalidatePath("/cashier");
    return { ok: true, transactionId: tx };
  } catch (err) {
    return { ok: false, error: err instanceof Error && err.message.startsWith("Insufficient balance") ? "Not enough balance for this cash out." : userMessage(err) };
  }
}
