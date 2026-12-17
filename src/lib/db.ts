/**
 * Database access for the server side of the app. Never imported by client components.
 *
 * Least privilege: one connection pool per database role, each logging in as that role's
 * own login user (created by db/migrations/004 with passwords from db/.env):
 *   customer screens -> midas_customer_app   (row-level security: own rows only)
 *   cashier screen   -> midas_cashier_app
 *   admin screens    -> midas_admin_app
 * The app never connects as postgres or as the table owner.
 *
 * Every request runs in one transaction that first sets app.user_id, which row-level
 * security and the money functions read. TLS is required (verify-full against our CA).
 * All SQL uses $1-style parameters; user input is never put into SQL text.
 */
import fs from "node:fs";
import { Pool, type PoolClient } from "pg";

export type DbRole = "customer" | "cashier" | "admin";

const LOGINS: Record<DbRole, { user: string; passwordEnv: string }> = {
  customer: { user: "midas_customer_app", passwordEnv: "PG_CUSTOMER_PASSWORD" },  // pragma: allowlist secret (env var name)
  cashier: { user: "midas_cashier_app", passwordEnv: "PG_CASHIER_PASSWORD" },  // pragma: allowlist secret (env var name)
  admin: { user: "midas_admin_app", passwordEnv: "PG_ADMIN_PASSWORD" },  // pragma: allowlist secret (env var name)
};

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Copy .env.example to .env.local and fill it in.`);
  return value;
}

function makePool(role: DbRole) {
  const caFile = required("PG_CA_FILE");
  return new Pool({
    host: process.env.PG_HOST ?? "127.0.0.1",
    port: Number(process.env.PG_PORT ?? 5432),
    database: process.env.PG_DATABASE ?? "midas",
    user: LOGINS[role].user,
    password: required(LOGINS[role].passwordEnv),
    // verify-full: the server must present a certificate signed by our CA for this host.
    ssl: { ca: fs.readFileSync(caFile, "utf8"), rejectUnauthorized: true },
    application_name: `midas-web-${role}`,
    max: role === "customer" ? 10 : 3, // under each login's CONNECTION LIMIT
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });
}

// Reuse pools across hot reloads in development.
const globalPools = globalThis as unknown as { __midasPools?: Map<DbRole, Pool> };
const pools = (globalPools.__midasPools ??= new Map());

function pool(role: DbRole): Pool {
  let p = pools.get(role);
  if (!p) {
    p = makePool(role);
    pools.set(role, p);
  }
  return p;
}

/** Runs fn in one transaction as the given role, with app.user_id set to userId. */
export async function withUser<T>(role: DbRole, userId: number | null, fn: (db: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool(role).connect();
  try {
    await client.query("BEGIN");
    if (userId !== null) {
      await client.query("SELECT set_config('app.user_id', $1, true)", [String(userId)]);
    }
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** PostgreSQL returns BIGINT as a string; money and ids here stay well below 2^53. */
export const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));

/** Turns a database error into a message that is safe to show the user. */
export function userMessage(err: unknown): string {
  const e = err as { code?: string; message?: string };
  const msg = e?.message ?? "";
  if (msg.startsWith("Insufficient balance")) return "Not enough balance in that wallet.";
  if (msg.includes("only send from your own wallet")) return "You can only send from your own wallet.";
  if (msg.includes("same wallet")) return "Choose a different wallet to send to.";
  if (msg.includes("must be active") || msg.includes(" is frozen") || msg.includes(" is closed")) return "One of the wallets isn't active.";
  if (msg.includes("Wallet not found") || msg.includes("Customer wallet not found")) return "That wallet doesn't exist.";
  if (msg.startsWith("Amount must be")) return "Enter an amount greater than zero.";
  if (msg.includes("cannot be reversed")) return "That transaction can't be reversed.";
  if (e?.code === "57014") return "The database took too long. Try again.";
  if (e?.code === "ECONNREFUSED" || e?.code === "ETIMEDOUT") return "Can't reach the database. Is the midas-db container running?";
  return "Something went wrong. Nothing was charged; try again.";
}
